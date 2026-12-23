import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  APP_VERSION,
  BINDING_NAME,
  RUNTIME_GLOBAL_KEY,
  getRuntimePaths,
  loadPreferences,
  savePreferences,
} from './config.mjs';
import { CodexAppServerClient } from './app-server-client.mjs';
import { SessionTracker } from './session-tracker.mjs';
import { CdpSession, discoverCdpCandidates, isTargetCodexPage, listLocalCdpPages } from './cdp-client.mjs';
import { buildInjectedUiScript } from './ui-bundle.mjs';
import { launchCodexCli } from './cli-launcher.mjs';

const UI_BUNDLE_URL = new URL('./ui-bundle.mjs', import.meta.url);
const UI_BUNDLE_PATH = fileURLToPath(UI_BUNDLE_URL);
const UI_BUNDLE_DIR = path.dirname(UI_BUNDLE_PATH);
const UI_BUNDLE_NAME = path.basename(UI_BUNDLE_PATH);

export class CodexContextViewerDaemon {
  constructor({ port = null } = {}) {
    this.explicitPort = port;
    this.paths = getRuntimePaths();
    this.prefs = loadPreferences();
    this.uiScript = buildInjectedUiScript();
    this.appServer = new CodexAppServerClient({ log: (m) => this.log(m) });
    this.tracker = new SessionTracker({ log: (m) => this.log(m) });

    this.activePort = null;
    this.portSource = null;
    this.pages = new Map(); // pageId -> { id, session, activeThreadId, visible, preloadId }
    this.rateLimits = null;
    this.usage = null;
    this.localHistory = null;

    this.lastRateFetchMs = 0;
    this.lastUsageFetchMs = 0;
    this.rateLimitDebounceTimer = null;
    this.scanTimer = null;
    this.pollTimer = null;
    this.uiWatcher = null;
    this.uiReloadTimer = null;
    this.lastUiStatKey = null;
    this.stopping = false;
    this.scanning = false;
    this.polling = false;

    this.appServer.on('rateLimitsUpdated', (rl) => {
      this.rateLimits = { ...rl, stale: false, error: null };
      this.lastRateFetchMs = Date.now();
      this._pushToAllPages();
    });
  }

  log(msg) {
    const line = `[${new Date().toISOString()}] ${msg}\n`;
    try {
      // Simple log rotation at 512 KB to keep disk usage bounded
      if (fs.existsSync(this.paths.logFile) && fs.statSync(this.paths.logFile).size > 512 * 1024) {
        fs.writeFileSync(this.paths.logFile, '');
      }
      fs.appendFileSync(this.paths.logFile, line, 'utf8');
    } catch {}
  }

  _writeState() {
    const snapshot = {
      version: APP_VERSION,
      pid: process.pid,
      status: this.stopping ? 'stopped' : this.pages.size > 0 ? 'attached' : 'waiting',
      port: this.activePort,
      portSource: this.portSource,
      attachedWindows: this.pages.size,
      rateLimitsSource: this.rateLimits?.source || null,
      rateLimitsUpdatedAt: this.rateLimits?.fetchedAt || null,
      updatedAt: new Date().toISOString(),
    };
    try {
      const tmp = `${this.paths.stateFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), 'utf8');
      fs.renameSync(tmp, this.paths.stateFile);
    } catch {}
  }

  _anyWindowVisible() {
    if (this.pages.size === 0) return false;
    for (const p of this.pages.values()) {
      if (p.visible) return true;
    }
    return false;
  }

  async start() {
    fs.writeFileSync(this.paths.pidFile, String(process.pid), 'utf8');
    this.log(`Daemon starting (v${APP_VERSION}, pid=${process.pid})`);
    this._writeState();

    // Warm up official data + incremental local history cache concurrently
    this.localHistory = this.tracker.getLocalHistoryBreakdown();
    await Promise.allSettled([this._refreshRateLimits(true), this._refreshUsage(true)]);
    await this._scanAndAttach();

    this.scanTimer = setInterval(() => {
      this._scanAndAttach().catch((e) => this.log(`[scan] ${e.message}`));
    }, 3500);

    this._startUiHotReloadWatcher();
    this._schedulePoll();
  }

  _readUiStatKey() {
    try {
      const st = fs.statSync(UI_BUNDLE_PATH);
      return `${st.mtimeMs}:${st.size}`;
    } catch {
      return null;
    }
  }

  _startUiHotReloadWatcher() {
    this.lastUiStatKey = this._readUiStatKey();
    try {
      this.uiWatcher = fs.watch(UI_BUNDLE_DIR, (_eventType, filename) => {
        if (this.stopping) return;
        if (filename && String(filename).toLowerCase() !== UI_BUNDLE_NAME.toLowerCase()) return;
        clearTimeout(this.uiReloadTimer);
        this.uiReloadTimer = setTimeout(() => {
          this._reloadUiBundle().catch((e) => this.log(`[hot-reload] ${e.message}`));
        }, 350);
        this.uiReloadTimer.unref?.();
      });
      this.uiWatcher.on('error', (err) => {
        this.log(`[hot-reload] watcher error: ${err.message}`);
      });
    } catch (err) {
      this.log(`[hot-reload] watcher unavailable: ${err.message}`);
    }
  }

  async _reloadUiBundle() {
    if (this.stopping) return;
    const statKey = this._readUiStatKey();
    if (!statKey || statKey === this.lastUiStatKey) return;

    const mod = await import(`${UI_BUNDLE_URL.href}?t=${Date.now()}`);
    if (typeof mod?.buildInjectedUiScript !== 'function') {
      throw new Error('ui-bundle.mjs missing buildInjectedUiScript export');
    }
    const nextScript = mod.buildInjectedUiScript();
    if (typeof nextScript !== 'string' || nextScript.length < 100) {
      throw new Error('ui-bundle.mjs produced empty script');
    }
    // Parse-only syntax check before touching live Codex pages
    new Function(nextScript);

    this.lastUiStatKey = statKey;
    this.uiScript = nextScript;

    let reloaded = 0;
    for (const entry of this.pages.values()) {
      if (entry.session.closed) continue;
      try {
        if (entry.preloadId) {
          await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', {
            identifier: entry.preloadId,
          }).catch(() => {});
        }
        const preloadRes = await entry.session.send('Page.addScriptToEvaluateOnNewDocument', {
          source: this.uiScript,
        });
        entry.preloadId = preloadRes?.identifier || null;
        await this._injectNow(entry);
        reloaded += 1;
      } catch (err) {
        this.log(`[hot-reload] failed for page ${entry.id.slice(0, 8)}: ${err.message}`);
      }
    }
    this.log(`[hot-reload] reloaded ${UI_BUNDLE_NAME} into ${reloaded} page(s)`);
  }

  _schedulePoll() {
    if (this.stopping) return;
    clearTimeout(this.pollTimer);
    const delayMs = this._anyWindowVisible() ? 1800 : 8000;
    // Keep poll timer ref'd while daemon is active so event loop stays alive reliably
    this.pollTimer = setTimeout(async () => {
      try {
        await this._pollTick();
      } catch (e) {
        this.log(`[poll] ${e.message}`);
      } finally {
        this._schedulePoll();
      }
    }, delayMs);
  }

  async _pollTick() {
    if (this.polling || this.stopping) return;
    this.polling = true;
    try {
      const now = Date.now();
      const visible = this._anyWindowVisible();
      const rateInterval = visible ? 60000 : 180000;
      const usageInterval = visible ? 180000 : 600000;

      let anyNewTokenEvent = false;
      for (const pageEntry of this.pages.values()) {
        if (!pageEntry.activeThreadId) continue;
        const snap = this.tracker.getThreadSnapshot(pageEntry.activeThreadId);
        const changed =
          snap.hasNewTokenEvent ||
          snap.lastTokenEventAtMs !== pageEntry.lastPushedTokenAtMs ||
          snap.isRunning !== pageEntry.lastPushedRunning ||
          snap.compactedPendingSample !== pageEntry.lastPushedCompacted;

        if (snap.hasNewTokenEvent) anyNewTokenEvent = true;

        if (changed) {
          pageEntry.lastPushedTokenAtMs = snap.lastTokenEventAtMs;
          pageEntry.lastPushedRunning = snap.isRunning;
          pageEntry.lastPushedCompacted = snap.compactedPendingSample;
          await this._pushToPage(pageEntry, snap);
        }
      }

      // Event-driven: when a new token_count lands in the active JSONL, refresh official rate limits after short debounce
      if (anyNewTokenEvent) {
        this._scheduleDebouncedRateRefresh();
      } else if (now - this.lastRateFetchMs >= rateInterval) {
        await this._refreshRateLimits(false);
      }

      if (now - this.lastUsageFetchMs >= usageInterval) {
        await this._refreshUsage(false);
      }
    } finally {
      this.polling = false;
    }
  }

  _scheduleDebouncedRateRefresh() {
    clearTimeout(this.rateLimitDebounceTimer);
    this.rateLimitDebounceTimer = setTimeout(() => {
      this._refreshRateLimits(true).catch(() => {});
      this.localHistory = this.tracker.getLocalHistoryBreakdown();
      this._pushToAllPages();
    }, 2000);
    this.rateLimitDebounceTimer.unref?.();
  }

  async _refreshRateLimits(pushNow = false) {
    this.lastRateFetchMs = Date.now();
    const rl = await this.appServer.readRateLimits();
    if (rl && rl.windows && rl.windows.length > 0) {
      this.rateLimits = rl;
    } else if (!this.rateLimits) {
      // Fallback to JSONL rate limits from any active thread if app-server failed on cold start
      for (const p of this.pages.values()) {
        if (!p.activeThreadId) continue;
        const snap = this.tracker.getThreadSnapshot(p.activeThreadId);
        if (snap.fallbackRateLimits) {
          this.rateLimits = { ...snap.fallbackRateLimits, stale: true, error: rl?.error || null };
          break;
        }
      }
      if (!this.rateLimits) this.rateLimits = rl;
    } else {
      this.rateLimits = { ...this.rateLimits, stale: true, error: rl?.error || null };
    }
    this._writeState();
    if (pushNow) await this._pushToAllPages();
  }

  async _refreshUsage(pushNow = false) {
    this.lastUsageFetchMs = Date.now();
    const [usage] = await Promise.all([this.appServer.readUsage()]);
    if (usage) this.usage = usage;
    this.localHistory = this.tracker.getLocalHistoryBreakdown();
    if (pushNow) await this._pushToAllPages();
  }

  async _scanAndAttach() {
    if (this.scanning || this.stopping) return;
    this.scanning = true;
    try {
      const candidates = discoverCdpCandidates(this.explicitPort);
      if (candidates.length === 0) {
        this.activePort = null;
        this.portSource = null;
        this._writeState();
        return;
      }

      let found = null;
      let codexPages = [];
      for (const c of candidates) {
        const targets = await listLocalCdpPages(c.port);
        const matched = targets.filter(isTargetCodexPage);
        if (matched.length > 0) {
          found = c;
          codexPages = matched;
          break;
        }
      }

      if (!found) {
        this.activePort = null;
        this.portSource = null;
        for (const [id, entry] of this.pages.entries()) {
          entry.session.close();
          this.pages.delete(id);
        }
        this._writeState();
        return;
      }

      if (this.activePort !== found.port) {
        this.log(`[cdp] discovered port ${found.port} (${found.source})`);
        this.activePort = found.port;
        this.portSource = found.source;
      }

      const liveIds = new Set(codexPages.map((p) => p.id));

      // Cleanup closed targets
      for (const [id, entry] of this.pages.entries()) {
        if (!liveIds.has(id)) {
          entry.session.close();
          this.pages.delete(id);
        }
      }

      for (const target of codexPages) {
        if (this.pages.has(target.id)) continue;
        await this._attachPage(target);
      }
      this._writeState();
    } finally {
      this.scanning = false;
    }
  }

  async _attachPage(target) {
    const session = new CdpSession(target.webSocketDebuggerUrl);
    const entry = {
      id: target.id,
      session,
      activeThreadId: null,
      visible: true,
      preloadId: null,
      lastPushedTokenAtMs: 0,
      lastPushedRunning: false,
      lastPushedCompacted: false,
    };

    try {
      await session.connect(5000);
      await session.send('Runtime.enable');
      await session.send('Page.enable');
      await session.send('Runtime.addBinding', { name: BINDING_NAME });

      const preloadRes = await session.send('Page.addScriptToEvaluateOnNewDocument', {
        source: this.uiScript,
      });
      entry.preloadId = preloadRes?.identifier || null;

      session.on('Runtime.bindingCalled', (params) => {
        if (params?.name === BINDING_NAME && typeof params.payload === 'string') {
          this._handleRpc(entry, params.payload).catch((e) => this.log(`[rpc] ${e.message}`));
        }
      });

      session.on('Page.loadEventFired', () => {
        if (this.stopping) return;
        setTimeout(() => {
          this._injectNow(entry).catch(() => {});
        }, 400).unref?.();
      });

      session.on('__close__', () => {
        this.pages.delete(entry.id);
        this._writeState();
      });

      this.pages.set(entry.id, entry);
      await this._injectNow(entry);
      this.log(`[cdp] attached to page ${entry.id.slice(0, 8)}`);
    } catch (err) {
      session.close();
      this.pages.delete(entry.id);
      this.log(`[cdp] attach failed (${target.id.slice(0, 8)}): ${err.message}`);
    }
  }

  async _injectNow(entry) {
    await entry.session.send('Runtime.evaluate', {
      expression: this.uiScript,
      silent: true,
    });
    await this._pushToPage(entry);
  }

  async _handleRpc(entry, rawPayload) {
    let msg;
    try {
      msg = JSON.parse(rawPayload);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'contextUpdate') {
      const nextThreadId = typeof msg.threadId === 'string' && msg.threadId ? msg.threadId : null;
      const nextVisible = msg.visible !== false;
      const changedThread = nextThreadId !== entry.activeThreadId;
      entry.activeThreadId = nextThreadId;
      entry.visible = nextVisible;
      if (changedThread) {
        const snap = this.tracker.getThreadSnapshot(nextThreadId);
        entry.lastPushedTokenAtMs = snap.lastTokenEventAtMs;
        entry.lastPushedRunning = snap.isRunning;
        entry.lastPushedCompacted = snap.compactedPendingSample;
        await this._pushToPage(entry, snap);
      }
      return;
    }

    if (msg.type === 'refreshAll') {
      await Promise.allSettled([this._refreshRateLimits(false), this._refreshUsage(false)]);
      await this._pushToAllPages();
      return;
    }

    if (msg.type === 'refreshUsage') {
      await this._refreshUsage(true);
      return;
    }

    if (msg.type === 'setPrefs' && msg.prefs && typeof msg.prefs === 'object') {
      this.prefs = savePreferences(msg.prefs);
      await this._pushToAllPages();
      return;
    }

    if (msg.type === 'openCli') {
      const tid = msg.threadId || entry.activeThreadId;
      const snap = tid ? this.tracker.getThreadSnapshot(tid) : null;
      const res = launchCodexCli(snap?.cwd || null);
      const toastKind = res.ok ? 'cli-ok' : 'cli-fail';
      await entry.session.send('Runtime.evaluate', {
        expression: `window[${JSON.stringify(RUNTIME_GLOBAL_KEY)}]?.notifyToast?.(${JSON.stringify(toastKind)})`,
        silent: true,
      }).catch(() => {});
    }
  }

  async _pushToPage(entry, precomputedThreadSnap = null) {
    if (this.stopping || entry.session.closed) return;
    const threadSnap = precomputedThreadSnap || this.tracker.getThreadSnapshot(entry.activeThreadId);
    // Strip raw local file paths from payload sent to UI (pass only folder basename for privacy)
    const workspaceName =
      typeof threadSnap?.cwd === 'string' && threadSnap.cwd
        ? path.basename(threadSnap.cwd.replace(/[\\/]+$/, '')) || null
        : null;
    const cleanThread = threadSnap
      ? { ...threadSnap, cwd: undefined, workspaceName, fallbackRateLimits: undefined }
      : null;

    const payload = {
      prefs: this.prefs,
      rateLimits: this.rateLimits,
      thread: cleanThread,
      usage: this.usage,
      localHistory: this.localHistory,
      activeThreadId: entry.activeThreadId,
    };

    const expr = `window[${JSON.stringify(RUNTIME_GLOBAL_KEY)}]?.applyState?.(${JSON.stringify(payload)})`;
    try {
      await entry.session.send('Runtime.evaluate', { expression: expr, silent: true });
    } catch {}
  }

  async _pushToAllPages() {
    await Promise.allSettled([...this.pages.values()].map((p) => this._pushToPage(p)));
  }

  async detachAllPages() {
    for (const entry of this.pages.values()) {
      try {
        if (entry.preloadId) {
          await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', {
            identifier: entry.preloadId,
          });
        }
        await entry.session.send('Runtime.evaluate', {
          expression: `window[${JSON.stringify(RUNTIME_GLOBAL_KEY)}]?.destroy?.()`,
          silent: true,
        });
      } catch {}
      entry.session.close();
    }
    this.pages.clear();
  }

  async stop() {
    if (this.stopping) return;
    this.stopping = true;
    clearInterval(this.scanTimer);
    clearTimeout(this.pollTimer);
    clearTimeout(this.rateLimitDebounceTimer);
    clearTimeout(this.uiReloadTimer);
    if (this.uiWatcher) {
      try { this.uiWatcher.close(); } catch {}
      this.uiWatcher = null;
    }
    await this.detachAllPages();
    this.appServer.dispose();
    this._writeState();
    try {
      if (fs.existsSync(this.paths.pidFile) && fs.readFileSync(this.paths.pidFile, 'utf8').trim() === String(process.pid)) {
        fs.unlinkSync(this.paths.pidFile);
      }
    } catch {}
    this.log('Daemon stopped cleanly');
  }
}
