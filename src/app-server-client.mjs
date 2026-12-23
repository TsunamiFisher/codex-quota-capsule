import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { APP_VERSION } from './config.mjs';

/**
 * Resolves the local `codex` executable across Windows Store MSIX, PATH,
 * macOS app bundle, or Linux installations without hardcoding user-specific paths.
 */
export function resolveCodexExecutable() {
  if (process.env.CODEX_BIN && fs.existsSync(process.env.CODEX_BIN)) {
    return process.env.CODEX_BIN;
  }

  if (process.platform === 'win32') {
    // 1. Official Windows Store MSIX package (OpenAI.Codex)
    try {
      const installLoc = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          "(Get-AppxPackage -Name 'OpenAI.Codex' | Sort-Object Version -Descending | Select-Object -First 1 -ExpandProperty InstallLocation)",
        ],
        { encoding: 'utf8', timeout: 4000, windowsHide: true }
      ).trim();
      if (installLoc) {
        const bundled = path.join(installLoc, 'app', 'resources', 'codex.exe');
        if (fs.existsSync(bundled)) return bundled;
      }
    } catch {}

    // 2. PATH fallback (`where.exe codex`)
    try {
      const whereOut = execFileSync('where.exe', ['codex'], {
        encoding: 'utf8',
        timeout: 3000,
        windowsHide: true,
      });
      for (const line of whereOut.split(/\r?\n/)) {
        const p = line.trim();
        if (p && fs.existsSync(p)) return p;
      }
    } catch {}
    return null;
  }

  // macOS & Linux
  const candidates =
    process.platform === 'darwin'
      ? [
          '/Applications/Codex.app/Contents/Resources/codex',
          '/Applications/ChatGPT.app/Contents/Resources/codex',
          '/opt/homebrew/bin/codex',
          '/usr/local/bin/codex',
        ]
      : ['/usr/lib/codex/resources/codex', '/usr/lib/chatgpt/resources/codex', '/usr/local/bin/codex', '/usr/bin/codex'];

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  try {
    const found = execFileSync('which', ['codex'], { encoding: 'utf8', timeout: 2500 }).trim();
    if (found && fs.existsSync(found)) return found;
  } catch {}
  return null;
}

/**
 * Formats a window duration in minutes into a concise dynamic label (never hardcoded to 5H/7D).
 */
export function formatWindowLabel(windowDurationMins) {
  const mins = Number(windowDurationMins);
  if (!Number.isFinite(mins) || mins <= 0) return 'WIN';
  if (mins % 1440 === 0) return `${mins / 1440}D`;
  if (mins % 60 === 0) return `${mins / 60}H`;
  return `${Math.round(mins)}M`;
}

/**
 * Normalizes `account/rateLimits/read` or `account/rateLimits/updated` payload
 * into a clean, privacy-safe structure (strips accountId/emails).
 */
export function normalizeRateLimitsPayload(result) {
  if (!result || typeof result !== 'object') return null;
  const primaryBucket = result.rateLimits || result.rate_limits || null;
  const mapSource = result.rateLimitsByLimitId || result.rate_limits_by_limit_id || null;

  const parseWindow = (w, fallbackRole) => {
    if (!w || typeof w !== 'object') return null;
    const usedPercent = Number(w.usedPercent ?? w.used_percent);
    if (!Number.isFinite(usedPercent)) return null;
    const clampedUsed = Math.max(0, Math.min(100, usedPercent));
    const windowMins = Number(w.windowDurationMins ?? w.window_minutes ?? w.window_duration_mins) || null;
    const resetsRaw = w.resetsAt ?? w.resets_at ?? null;
    const resetsAtMs =
      typeof resetsRaw === 'number' && Number.isFinite(resetsRaw)
        ? resetsRaw > 1e12
          ? resetsRaw
          : resetsRaw * 1000
        : typeof resetsRaw === 'string' && Number.isFinite(Date.parse(resetsRaw))
          ? Date.parse(resetsRaw)
          : null;

    return {
      role: fallbackRole,
      label: formatWindowLabel(windowMins),
      windowMins,
      usedPercent: Math.round(clampedUsed * 10) / 10,
      remainingPercent: Math.round((100 - clampedUsed) * 10) / 10,
      resetsAtMs,
    };
  };

  const parseBucket = (bucket, idHint) => {
    if (!bucket || typeof bucket !== 'object') return null;
    const windows = [];
    const p = parseWindow(bucket.primary, 'primary');
    const s = parseWindow(bucket.secondary, 'secondary');
    if (p) windows.push(p);
    if (s) windows.push(s);
    const creditsRaw = bucket.credits;
    const credits =
      creditsRaw && typeof creditsRaw === 'object'
        ? {
            hasCredits: Boolean(creditsRaw.hasCredits ?? creditsRaw.has_credits),
            unlimited: Boolean(creditsRaw.unlimited),
            balance: creditsRaw.balance != null ? String(creditsRaw.balance) : null,
          }
        : null;
    return {
      limitId: bucket.limitId || bucket.limit_id || idHint || 'codex',
      limitName: bucket.limitName || bucket.limit_name || null,
      planType: bucket.planType || bucket.plan_type || null,
      rateLimitReachedType: bucket.rateLimitReachedType || bucket.rate_limit_reached_type || null,
      credits,
      windows,
    };
  };

  const buckets = [];
  if (mapSource && typeof mapSource === 'object') {
    for (const [k, v] of Object.entries(mapSource)) {
      const parsed = parseBucket(v, k);
      if (parsed && parsed.windows.length > 0) buckets.push(parsed);
    }
  }
  if (buckets.length === 0 && primaryBucket) {
    const parsed = parseBucket(primaryBucket, 'codex');
    if (parsed && parsed.windows.length > 0) buckets.push(parsed);
  }

  const mainBucket = buckets.find((b) => b.limitId === 'codex') || buckets[0] || null;
  const resetCreditsRaw = result.rateLimitResetCredits || result.rate_limit_reset_credits;

  return {
    source: 'app-server',
    ordinaryUsageAllowed: result.ordinaryUsageAllowed !== false,
    planType: mainBucket?.planType || null,
    windows: mainBucket?.windows || [],
    buckets,
    credits: mainBucket?.credits || null,
    resetCreditsCount: Number(resetCreditsRaw?.availableCount ?? resetCreditsRaw?.available_count ?? 0) || 0,
    fetchedAt: Date.now(),
  };
}

/**
 * Normalizes `account/usage/read` response into clean summary + daily buckets.
 */
export function normalizeUsagePayload(result) {
  if (!result || typeof result !== 'object') return null;
  const summary = result.summary || {};
  const rawBuckets = Array.isArray(result.dailyUsageBuckets) ? result.dailyUsageBuckets : [];
  const daily = rawBuckets
    .filter((b) => b && typeof b.startDate === 'string' && Number.isFinite(Number(b.tokens)))
    .map((b) => ({
      date: b.startDate,
      tokens: Number(b.tokens),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    source: 'app-server',
    lifetimeTokens: Number(summary.lifetimeTokens) || 0,
    peakDailyTokens: Number(summary.peakDailyTokens) || 0,
    longestRunningTurnSec: Number(summary.longestRunningTurnSec) || 0,
    currentStreakDays: Number(summary.currentStreakDays) || 0,
    longestStreakDays: Number(summary.longestStreakDays) || 0,
    daily,
    fetchedAt: Date.now(),
  };
}

/**
 * Persistent single-process stdio JSON-RPC client for official `codex app-server`.
 * - Avoids spawning short-lived processes on every poll
 * - Listens to server notifications (`account/rateLimits/updated`)
 * - Preserves last-known-good snapshots with `stale` flags on transient errors
 */
export class CodexAppServerClient extends EventEmitter {
  constructor({ log = () => {} } = {}) {
    super();
    this.log = log;
    this.codexExe = null;
    this.proc = null;
    this.ready = false;
    this.starting = null;
    this.nextId = 1;
    this.pending = new Map();
    this.stdoutBuf = '';
    this.disposed = false;

    this.lastRateLimits = null;
    this.lastRateLimitsError = null;
    this.lastUsage = null;
    this.lastUsageError = null;
  }

  async ensureStarted() {
    if (this.disposed) throw new Error('AppServerClient disposed');
    if (this.proc && this.ready) return;
    if (this.starting) return this.starting;

    this.starting = this._startInternal().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  async _startInternal() {
    if (!this.codexExe) {
      this.codexExe = resolveCodexExecutable();
    }
    if (!this.codexExe) {
      throw new Error('Codex executable not found');
    }

    const proc = spawn(this.codexExe, ['app-server', '--listen', 'stdio://'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.proc = proc;
    this.ready = false;
    this.stdoutBuf = '';

    proc.stdout.on('data', (chunk) => this._onStdout(chunk));
    proc.stderr.on('data', () => {
      // Suppress noisy stderr unless explicitly needed
    });
    proc.on('error', (err) => {
      this.log(`[app-server] spawn error: ${err.message}`);
      this._rejectAllPending(err);
      this._cleanupProc(proc);
    });
    proc.on('exit', (code, signal) => {
      this.log(`[app-server] exited (code=${code}, signal=${signal})`);
      this._rejectAllPending(new Error(`app-server exited (${code ?? signal})`));
      this._cleanupProc(proc);
    });

    await this._rpcRaw('initialize', {
      clientInfo: { name: 'codex-context-viewer', version: APP_VERSION },
    }, 8000);
    this._notifyRaw('initialized', {});
    this.ready = true;
    this.log('[app-server] persistent stdio session initialized');
  }

  _cleanupProc(proc) {
    if (this.proc === proc) {
      this.proc = null;
      this.ready = false;
    }
  }

  _rejectAllPending(err) {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
  }

  _onStdout(chunk) {
    this.stdoutBuf += chunk.toString('utf8');
    let nl;
    while ((nl = this.stdoutBuf.indexOf('\n')) >= 0) {
      const line = this.stdoutBuf.slice(0, nl).trim();
      this.stdoutBuf = this.stdoutBuf.slice(nl + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.id != null && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        clearTimeout(entry.timer);
        if (msg.error) {
          entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        } else {
          entry.resolve(msg.result);
        }
      } else if (msg.method) {
        this._handleNotification(msg.method, msg.params);
      }
    }
  }

  _handleNotification(method, params) {
    if (method === 'account/rateLimits/updated') {
      const normalized = normalizeRateLimitsPayload(params);
      if (normalized) {
        normalized.source = 'app-server:push';
        this.lastRateLimits = normalized;
        this.lastRateLimitsError = null;
        this.emit('rateLimitsUpdated', normalized);
      }
    }
  }

  _notifyRaw(method, params) {
    if (!this.proc?.stdin?.writable) return;
    this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }

  _rpcRaw(method, params, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      if (!this.proc?.stdin?.writable) {
        reject(new Error('app-server stdin not writable'));
        return;
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`RPC timeout: ${method}`));
        }
      }, timeoutMs);
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  async readRateLimits() {
    try {
      await this.ensureStarted();
      const result = await this._rpcRaw('account/rateLimits/read', {}, 10000);
      const normalized = normalizeRateLimitsPayload(result);
      if (normalized) {
        this.lastRateLimits = normalized;
        this.lastRateLimitsError = null;
        return { ...normalized, stale: false, error: null };
      }
      throw new Error('Empty rateLimits response');
    } catch (err) {
      this.lastRateLimitsError = err.message;
      if (this.lastRateLimits) {
        return { ...this.lastRateLimits, stale: true, error: err.message };
      }
      return {
        source: 'app-server',
        ordinaryUsageAllowed: true,
        planType: null,
        windows: [],
        buckets: [],
        credits: null,
        resetCreditsCount: 0,
        fetchedAt: null,
        stale: true,
        error: err.message,
      };
    }
  }

  async readUsage() {
    try {
      await this.ensureStarted();
      const result = await this._rpcRaw('account/usage/read', {}, 10000);
      const normalized = normalizeUsagePayload(result);
      if (normalized) {
        this.lastUsage = normalized;
        this.lastUsageError = null;
        return { ...normalized, stale: false, error: null };
      }
      throw new Error('Empty usage response');
    } catch (err) {
      this.lastUsageError = err.message;
      if (this.lastUsage) {
        return { ...this.lastUsage, stale: true, error: err.message };
      }
      return {
        source: 'app-server',
        lifetimeTokens: 0,
        peakDailyTokens: 0,
        longestRunningTurnSec: 0,
        currentStreakDays: 0,
        longestStreakDays: 0,
        daily: [],
        fetchedAt: null,
        stale: true,
        error: err.message,
      };
    }
  }

  dispose() {
    this.disposed = true;
    this._rejectAllPending(new Error('AppServerClient disposed'));
    if (this.proc) {
      try {
        this.proc.kill();
      } catch {}
      this.proc = null;
      this.ready = false;
    }
  }
}
