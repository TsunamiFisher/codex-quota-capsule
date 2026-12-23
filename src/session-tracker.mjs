import fs from 'node:fs';
import path from 'node:path';
import { getCodexHomeDir, getRuntimePaths } from './config.mjs';
import { formatWindowLabel } from './app-server-client.mjs';

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * Pure helper: splits a Codex token usage record into non-overlapping categories.
 * Verified on live Codex JSONL:
 * - `input_tokens` INCLUDES `cached_input_tokens`
 * - `output_tokens` INCLUDES `reasoning_output_tokens` when `includesReasoning !== false`
 * - `total_tokens === input_tokens + output_tokens`
 */
export function splitTokenUsage(usage, includesReasoning = true) {
  if (!usage || typeof usage !== 'object') {
    return {
      inputTokens: 0,
      cachedInputTokens: 0,
      uncachedInputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      visibleOutputTokens: 0,
      totalTokens: 0,
      cacheHitRate: null,
    };
  }
  const inputTokens = Math.max(0, Number(usage.input_tokens) || 0);
  const cachedInputTokens = Math.min(inputTokens, Math.max(0, Number(usage.cached_input_tokens) || 0));
  const uncachedInputTokens = Math.max(0, inputTokens - cachedInputTokens);

  const rawOutput = Math.max(0, Number(usage.output_tokens) || 0);
  const rawReasoning = Math.max(0, Number(usage.reasoning_output_tokens) || 0);

  let outputTokens;
  let reasoningTokens;
  let visibleOutputTokens;
  if (includesReasoning !== false) {
    outputTokens = rawOutput;
    reasoningTokens = Math.min(rawOutput, rawReasoning);
    visibleOutputTokens = Math.max(0, rawOutput - reasoningTokens);
  } else {
    reasoningTokens = rawReasoning;
    visibleOutputTokens = rawOutput;
    outputTokens = rawOutput + rawReasoning;
  }

  const totalTokens = Number(usage.total_tokens) > 0 ? Number(usage.total_tokens) : inputTokens + outputTokens;
  const cacheHitRate = inputTokens > 0 ? cachedInputTokens / inputTokens : null;

  return {
    inputTokens,
    cachedInputTokens,
    uncachedInputTokens,
    outputTokens,
    reasoningTokens,
    visibleOutputTokens,
    totalTokens,
    cacheHitRate,
  };
}

/**
 * Extracts local YYYY-MM-DD date string from an ISO timestamp.
 */
function toLocalDateKey(isoTs) {
  const d = isoTs ? new Date(isoTs) : new Date();
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeRateLimitsFromJsonl(rl, timestampMs) {
  if (!rl || typeof rl !== 'object') return null;
  const windows = [];
  for (const [role, raw] of [
    ['primary', rl.primary],
    ['secondary', rl.secondary],
  ]) {
    if (!raw || typeof raw !== 'object') continue;
    const used = Number(raw.used_percent);
    if (!Number.isFinite(used)) continue;
    const clamped = Math.max(0, Math.min(100, used));
    const windowMins = Number(raw.window_minutes) || null;
    const resetsRaw = Number(raw.resets_at);
    const resetsAtMs = Number.isFinite(resetsRaw) ? (resetsRaw > 1e12 ? resetsRaw : resetsRaw * 1000) : null;
    windows.push({
      role,
      label: formatWindowLabel(windowMins),
      windowMins,
      usedPercent: Math.round(clamped * 10) / 10,
      remainingPercent: Math.round((100 - clamped) * 10) / 10,
      resetsAtMs,
    });
  }
  if (!windows.length) return null;
  return {
    source: 'jsonl-fallback',
    planType: rl.plan_type || null,
    windows,
    fetchedAt: timestampMs || Date.now(),
  };
}

function createEmptyThreadState(threadId, filePath) {
  return {
    threadId,
    filePath,
    offset: 0,
    mtimeMs: 0,
    size: 0,
    partialLine: '',
    cwd: null,
    parentThreadId: null,
    model: null,
    effort: null,
    modelContextWindow: null,
    compactionCount: 0,
    compactedPendingSample: false,
    lastEventAtMs: 0,
    lastTokenEventAtMs: 0,
    lastTokenUsage: null,
    totalTokenUsage: null,
    lastRateLimits: null,
    // Turn timing state for honest end-to-end effective output speed estimation
    activeAnchorAtMs: null,
    lastTotalOutputTokens: 0,
    recentTurns: [], // { atMs, outputTokens, reasoningTokens, inputTokens, cachedInputTokens, durationSec, estTokPerSec, cacheHitRate }
    isRunning: false,
  };
}

/**
 * Feeds one parsed JSONL object into a thread state (pure, deterministic, testable).
 */
export function applyJsonlEvent(state, obj) {
  if (!obj || typeof obj !== 'object') return false;
  const tsMs = obj.timestamp ? Date.parse(obj.timestamp) : NaN;
  const validTs = Number.isFinite(tsMs) ? tsMs : null;
  if (validTs && validTs > state.lastEventAtMs) state.lastEventAtMs = validTs;

  if (obj.type === 'session_meta' && obj.payload) {
    if (typeof obj.payload.cwd === 'string' && obj.payload.cwd) {
      state.cwd = obj.payload.cwd;
    }
    if (typeof obj.payload.parent_thread_id === 'string' && obj.payload.parent_thread_id) {
      state.parentThreadId = obj.payload.parent_thread_id;
    }
    if (Number(obj.payload.context_window) > 0 && !state.modelContextWindow) {
      state.modelContextWindow = Number(obj.payload.context_window);
    }
    return false;
  }

  if (obj.type === 'turn_context' && obj.payload) {
    if (typeof obj.payload.model === 'string' && obj.payload.model) state.model = obj.payload.model;
    if (typeof obj.payload.effort === 'string' && obj.payload.effort) state.effort = obj.payload.effort;
    if (typeof obj.payload.cwd === 'string' && obj.payload.cwd) state.cwd = obj.payload.cwd;
    return false;
  }

  if (obj.type === 'compacted' || (obj.type === 'response_item' && obj.payload?.type === 'compaction')) {
    state.compactionCount += 1;
    state.compactedPendingSample = true;
    return true;
  }

  if (obj.type === 'response_item' && obj.payload) {
    const pType = obj.payload.type;
    // Anchor start time of a model generation step right after user input or tool output
    if (
      (pType === 'message' && obj.payload.role === 'user') ||
      pType === 'custom_tool_call_output' ||
      pType === 'function_call_output'
    ) {
      if (validTs) state.activeAnchorAtMs = validTs;
    }
    return false;
  }

  if (obj.type === 'event_msg' && obj.payload) {
    const p = obj.payload;
    if (p.type === 'task_started') {
      state.isRunning = true;
      if (validTs) state.activeAnchorAtMs = validTs;
      return false;
    }
    if (p.type === 'task_complete' || p.type === 'turn_aborted') {
      state.isRunning = false;
      state.activeAnchorAtMs = null;
      return false;
    }
    if (p.type === 'token_count' && p.info) {
      const info = p.info;
      const includesReasoning = info.last_usage_includes_reasoning !== false;
      const lastSplit = splitTokenUsage(info.last_token_usage, includesReasoning);
      const totalSplit = splitTokenUsage(info.total_token_usage, includesReasoning);

      if (Number(info.model_context_window) > 0) {
        state.modelContextWindow = Number(info.model_context_window);
      }

      const prevTotalOut = state.lastTotalOutputTokens;
      const deltaOut = Math.max(0, totalSplit.outputTokens - prevTotalOut);
      const stepOut = deltaOut > 0 ? deltaOut : lastSplit.outputTokens;
      state.lastTotalOutputTokens = totalSplit.outputTokens;

      // Compute honest end-to-end output speed only when we have a tight, sane anchor
      let durationSec = null;
      let estTokPerSec = null;
      if (validTs && state.activeAnchorAtMs && validTs > state.activeAnchorAtMs) {
        const diffSec = (validTs - state.activeAnchorAtMs) / 1000;
        if (diffSec >= 0.25 && diffSec <= 300 && stepOut >= 8) {
          durationSec = Math.round(diffSec * 10) / 10;
          estTokPerSec = Math.round((stepOut / diffSec) * 10) / 10;
        }
      }

      // Only push a turn record if total tokens actually advanced (avoid duplicate token_count emissions)
      const isDuplicate =
        state.totalTokenUsage &&
        state.totalTokenUsage.totalTokens === totalSplit.totalTokens &&
        state.lastTokenUsage?.totalTokens === lastSplit.totalTokens;

      state.lastTokenUsage = lastSplit;
      state.totalTokenUsage = totalSplit;
      state.compactedPendingSample = false;
      if (validTs) state.lastTokenEventAtMs = validTs;

      if (!isDuplicate && stepOut > 0) {
        state.recentTurns.push({
          atMs: validTs || Date.now(),
          outputTokens: stepOut,
          reasoningTokens: lastSplit.reasoningTokens,
          inputTokens: lastSplit.inputTokens,
          cachedInputTokens: lastSplit.cachedInputTokens,
          durationSec,
          estTokPerSec,
          cacheHitRate: lastSplit.cacheHitRate,
        });
        if (state.recentTurns.length > 20) state.recentTurns.shift();
      }

      // Reset anchor after a step completes so tool wait time isn't attributed to next step
      state.activeAnchorAtMs = null;

      if (p.rate_limits) {
        const parsedRl = normalizeRateLimitsFromJsonl(p.rate_limits, validTs);
        if (parsedRl) state.lastRateLimits = parsedRl;
      }
      return true;
    }
  }
  return false;
}

/**
 * Incremental JSONL session tracker + local persistent history cache.
 * - Matches active thread strictly by Thread ID (never guesses from mtime)
 * - Reads only appended bytes via tracked file offsets
 * - Aggregates child subagent threads (`parent_thread_id === activeThreadId`)
 */
export class SessionTracker {
  constructor({ log = () => {} } = {}) {
    this.log = log;
    this.codexHome = getCodexHomeDir();
    this.sessionsDir = path.join(this.codexHome, 'sessions');
    this.archivedDir = path.join(this.codexHome, 'archived_sessions');
    this.fileByThreadId = new Map(); // threadId -> full file path
    this.childThreadsByParent = new Map(); // parentThreadId -> Set<childThreadId>
    this.threadStates = new Map(); // threadId -> state
    this.lastIndexScanMs = 0;

    // Persistent per-file summary cache for fast local model/project/daily aggregation
    this.historyCache = this._loadHistoryCache();
    this.historyDirty = false;
  }

  _loadHistoryCache() {
    const { historyCacheFile } = getRuntimePaths();
    try {
      const parsed = JSON.parse(fs.readFileSync(historyCacheFile, 'utf8'));
      if (parsed && parsed.version === 1 && parsed.files && typeof parsed.files === 'object') {
        return parsed;
      }
    } catch {}
    return { version: 1, files: {} };
  }

  _saveHistoryCache() {
    if (!this.historyDirty) return;
    const { historyCacheFile } = getRuntimePaths();
    try {
      const tmp = `${historyCacheFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.historyCache), 'utf8');
      fs.renameSync(tmp, historyCacheFile);
      this.historyDirty = false;
    } catch {}
  }

  /**
   * Walks session directories to map `threadId -> filePath` (fast directory listing only;
   * does NOT read file contents). Throttled to avoid redundant walks.
   */
  refreshFileIndex(force = false) {
    const now = Date.now();
    if (!force && now - this.lastIndexScanMs < 15000 && this.fileByThreadId.size > 0) {
      return;
    }
    this.lastIndexScanMs = now;

    const scanDir = (dir) => {
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const ent of entries) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          scanDir(full);
        } else if (ent.isFile() && ent.name.endsWith('.jsonl')) {
          const match = ent.name.match(UUID_RE);
          if (match) {
            this.fileByThreadId.set(match[0].toLowerCase(), full);
          }
        }
      }
    };

    scanDir(this.sessionsDir);
    scanDir(this.archivedDir);
  }

  findFileForThread(threadId) {
    if (!threadId || typeof threadId !== 'string') return null;
    const cleanId = threadId.replace(/^local:/i, '').trim().toLowerCase();
    if (!UUID_RE.test(cleanId)) return null;
    let found = this.fileByThreadId.get(cleanId);
    if (found && fs.existsSync(found)) return found;
    this.refreshFileIndex(true);
    found = this.fileByThreadId.get(cleanId);
    return found && fs.existsSync(found) ? found : null;
  }

  /**
   * Incrementally tails newly appended bytes from a JSONL file.
   * Returns `{ state, hasNewTokenEvent }`.
   */
  updateThreadIncremental(threadId) {
    const cleanId = threadId?.replace(/^local:/i, '').trim().toLowerCase();
    if (!cleanId) return { state: null, hasNewTokenEvent: false };
    const filePath = this.findFileForThread(cleanId);
    if (!filePath) return { state: null, hasNewTokenEvent: false };

    let st;
    try {
      st = fs.statSync(filePath);
    } catch {
      return { state: null, hasNewTokenEvent: false };
    }

    let state = this.threadStates.get(cleanId);
    // Reset state if file was truncated/rotated or switched path
    if (!state || state.filePath !== filePath || st.size < state.offset) {
      state = createEmptyThreadState(cleanId, filePath);
      this.threadStates.set(cleanId, state);
    }

    if (st.size === state.offset) {
      return { state, hasNewTokenEvent: false };
    }

    let hasNewTokenEvent = false;
    const toRead = st.size - state.offset;
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.allocUnsafe(toRead);
      const bytesRead = fs.readSync(fd, buf, 0, toRead, state.offset);
      state.offset += bytesRead;
      state.size = st.size;
      state.mtimeMs = st.mtimeMs;

      const chunkText = state.partialLine + buf.subarray(0, bytesRead).toString('utf8');
      const lines = chunkText.split('\n');
      state.partialLine = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        let obj;
        try {
          obj = JSON.parse(line);
        } catch {
          continue;
        }
        if (applyJsonlEvent(state, obj)) {
          hasNewTokenEvent = true;
        }
      }
    } finally {
      fs.closeSync(fd);
    }

    if (state.parentThreadId) {
      const pid = state.parentThreadId.toLowerCase();
      if (!this.childThreadsByParent.has(pid)) this.childThreadsByParent.set(pid, new Set());
      this.childThreadsByParent.get(pid).add(cleanId);
    }

    return { state, hasNewTokenEvent };
  }

  /**
   * Builds a clean telemetry snapshot for the exact active Thread ID (never guesses).
   */
  getThreadSnapshot(threadId) {
    if (!threadId) {
      return {
        matched: false,
        threadId: null,
        hasNewTokenEvent: false,
        cwd: null,
        model: null,
        effort: null,
        context: null,
        sessionTotals: null,
        speed: null,
        subagents: { count: 0, totalTokens: 0 },
        isRunning: false,
        compactionCount: 0,
        compactedPendingSample: false,
        fallbackRateLimits: null,
      };
    }

    const cleanId = threadId.replace(/^local:/i, '').trim().toLowerCase();
    const { state, hasNewTokenEvent } = this.updateThreadIncremental(cleanId);
    if (!state) {
      return {
        matched: false,
        threadId: cleanId,
        hasNewTokenEvent: false,
        cwd: null,
        model: null,
        effort: null,
        context: null,
        sessionTotals: null,
        speed: null,
        subagents: { count: 0, totalTokens: 0 },
        isRunning: false,
        compactionCount: 0,
        compactedPendingSample: false,
        fallbackRateLimits: null,
      };
    }

    // Check any known subagent child threads for this parent thread
    const childIds = this.childThreadsByParent.get(cleanId);
    let subagentTokens = 0;
    let subagentCount = 0;
    if (childIds) {
      for (const cid of childIds) {
        const child = this.updateThreadIncremental(cid).state;
        if (child?.totalTokenUsage?.totalTokens) {
          subagentTokens += child.totalTokenUsage.totalTokens;
          subagentCount += 1;
        }
      }
    }

    const last = state.lastTokenUsage;
    const total = state.totalTokenUsage;
    const ctxWindow = state.modelContextWindow || null;
    // Current context window footprint = last turn's total input tokens (+ last output tokens for upcoming prompt)
    const contextUsedTokens = last ? last.inputTokens : null;
    const contextPercent =
      contextUsedTokens != null && ctxWindow > 0
        ? Math.round((contextUsedTokens / ctxWindow) * 1000) / 10
        : null;

    // Honest end-to-end effective output speed from turns that have valid anchor timestamps
    const speedTurns = state.recentTurns.filter((t) => Number.isFinite(t.estTokPerSec));
    const latestSpeedTurn = speedTurns.length > 0 ? speedTurns[speedTurns.length - 1] : null;
    const totalSpeedOut = speedTurns.reduce((a, t) => a + t.outputTokens, 0);
    const totalSpeedDur = speedTurns.reduce((a, t) => a + (t.durationSec || 0), 0);
    const avgEstTokPerSec = totalSpeedDur > 0 ? Math.round((totalSpeedOut / totalSpeedDur) * 10) / 10 : null;

    return {
      matched: true,
      threadId: cleanId,
      hasNewTokenEvent,
      cwd: state.cwd,
      model: state.model,
      effort: state.effort,
      isRunning: state.isRunning,
      compactionCount: state.compactionCount,
      compactedPendingSample: state.compactedPendingSample,
      lastTokenEventAtMs: state.lastTokenEventAtMs || null,
      context:
        last && ctxWindow
          ? {
              usedTokens: contextUsedTokens,
              maxTokens: ctxWindow,
              usedPercent: contextPercent,
              remainingTokens: Math.max(0, ctxWindow - contextUsedTokens),
              lastTurn: last,
            }
          : null,
      sessionTotals: total,
      speed: {
        isEstimate: true,
        basis: 'end-to-end',
        latestEstTokPerSec: latestSpeedTurn?.estTokPerSec ?? null,
        latestDurationSec: latestSpeedTurn?.durationSec ?? null,
        avgEstTokPerSec,
        latestCacheHitRate: last?.cacheHitRate ?? null,
        avgCacheHitRate: total?.cacheHitRate ?? null,
        recentTurns: state.recentTurns.slice(-8),
      },
      subagents: {
        count: subagentCount,
        totalTokens: subagentTokens,
      },
      fallbackRateLimits: state.lastRateLimits,
    };
  }

  /**
   * Incrementally updates local model/project/today breakdown from JSONL files
   * using the persistent `history-cache-v1.json` (only parses files whose mtime/size changed).
   */
  getLocalHistoryBreakdown() {
    this.refreshFileIndex(false);

    const existingPaths = new Set(this.fileByThreadId.values());
    for (const cachedPath of Object.keys(this.historyCache.files)) {
      if (!existingPaths.has(cachedPath)) {
        delete this.historyCache.files[cachedPath];
        this.historyDirty = true;
      }
    }

    for (const filePath of existingPaths) {
      let st;
      try {
        st = fs.statSync(filePath);
      } catch {
        continue;
      }
      const prev = this.historyCache.files[filePath];
      if (prev && prev.mtimeMs === st.mtimeMs && prev.size === st.size) {
        if (prev.parentThreadId && prev.threadId) {
          const pid = prev.parentThreadId.toLowerCase();
          if (!this.childThreadsByParent.has(pid)) this.childThreadsByParent.set(pid, new Set());
          this.childThreadsByParent.get(pid).add(prev.threadId.toLowerCase());
        }
        continue;
      }
      const summary = this._summarizeSingleFile(filePath, st);
      if (summary) {
        this.historyCache.files[filePath] = summary;
        this.historyDirty = true;
        if (summary.parentThreadId && summary.threadId) {
          const pid = summary.parentThreadId.toLowerCase();
          if (!this.childThreadsByParent.has(pid)) this.childThreadsByParent.set(pid, new Set());
          this.childThreadsByParent.get(pid).add(summary.threadId.toLowerCase());
        }
      }
    }

    this._saveHistoryCache();

    const byModel = new Map();
    const byProject = new Map();
    const byDate = new Map();
    const todayKey = toLocalDateKey(new Date().toISOString());
    let todayTokens = 0;
    let totalLocalTokens = 0;
    let totalCached = 0;
    let totalInput = 0;

    for (const entry of Object.values(this.historyCache.files)) {
      if (!entry || !entry.totalTokens) continue;
      totalLocalTokens += entry.totalTokens;
      totalCached += entry.cachedInputTokens || 0;
      totalInput += entry.inputTokens || 0;

      const modelName = entry.model || 'unknown';
      byModel.set(modelName, (byModel.get(modelName) || 0) + entry.totalTokens);

      const projName = entry.projectName || 'Other';
      byProject.set(projName, (byProject.get(projName) || 0) + entry.totalTokens);

      if (entry.daily && typeof entry.daily === 'object') {
        for (const [dKey, tok] of Object.entries(entry.daily)) {
          byDate.set(dKey, (byDate.get(dKey) || 0) + tok);
          if (dKey === todayKey) todayTokens += tok;
        }
      }
    }

    const topModels = [...byModel.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, tokens]) => ({ name, tokens }));
    const topProjects = [...byProject.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, tokens]) => ({ name, tokens }));
    const daily = [...byDate.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, tokens]) => ({ date, tokens }));

    return {
      sessionCount: Object.keys(this.historyCache.files).length,
      todayKey,
      todayTokens,
      totalLocalTokens,
      overallCacheHitRate: totalInput > 0 ? totalCached / totalInput : null,
      topModels,
      topProjects,
      daily,
    };
  }

  _summarizeSingleFile(filePath, st) {
    let text;
    try {
      text = fs.readFileSync(filePath, 'utf8');
    } catch {
      return null;
    }
    const lines = text.split('\n');
    let threadId = null;
    let parentThreadId = null;
    let model = null;
    let projectName = null;
    let totalTokens = 0;
    let inputTokens = 0;
    let cachedInputTokens = 0;
    let prevCumulative = 0;
    const daily = {};

    for (const raw of lines) {
      if (!raw) continue;
      // Fast substring pre-filter avoids JSON.parse on irrelevant response payloads
      if (
        !raw.includes('"token_count"') &&
        !raw.includes('"session_meta"') &&
        !raw.includes('"turn_context"')
      ) {
        continue;
      }
      let obj;
      try {
        obj = JSON.parse(raw);
      } catch {
        continue;
      }
      if (obj.type === 'session_meta' && obj.payload) {
        threadId = obj.payload.id || threadId;
        parentThreadId = obj.payload.parent_thread_id || parentThreadId;
        if (typeof obj.payload.cwd === 'string' && obj.payload.cwd) {
          // Store only workspace folder basename in cache, never full user path
          projectName = path.basename(obj.payload.cwd) || 'Workspace';
        }
      } else if (obj.type === 'turn_context' && obj.payload) {
        if (obj.payload.model) model = obj.payload.model;
        if (!projectName && typeof obj.payload.cwd === 'string' && obj.payload.cwd) {
          projectName = path.basename(obj.payload.cwd) || 'Workspace';
        }
      } else if (obj.type === 'event_msg' && obj.payload?.type === 'token_count' && obj.payload.info) {
        const tot = splitTokenUsage(obj.payload.info.total_token_usage, obj.payload.info.last_usage_includes_reasoning);
        if (tot.totalTokens > prevCumulative) {
          const delta = tot.totalTokens - prevCumulative;
          prevCumulative = tot.totalTokens;
          const dKey = toLocalDateKey(obj.timestamp);
          if (dKey) daily[dKey] = (daily[dKey] || 0) + delta;
        }
        totalTokens = Math.max(totalTokens, tot.totalTokens);
        inputTokens = Math.max(inputTokens, tot.inputTokens);
        cachedInputTokens = Math.max(cachedInputTokens, tot.cachedInputTokens);
      }
    }

    return {
      mtimeMs: st.mtimeMs,
      size: st.size,
      threadId,
      parentThreadId,
      model,
      projectName,
      totalTokens,
      inputTokens,
      cachedInputTokens,
      daily,
    };
  }
}
