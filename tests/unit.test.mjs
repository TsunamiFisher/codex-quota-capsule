import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatWindowLabel, normalizeRateLimitsPayload, normalizeUsagePayload } from '../src/app-server-client.mjs';
import { applyJsonlEvent, splitTokenUsage } from '../src/session-tracker.mjs';
import { discoverCdpCandidates, isTargetCodexPage, parsePort } from '../src/cdp-client.mjs';
import { buildWindowsCommandLine, findFreeLoopbackPort, quoteWindowsArg } from '../src/launcher.mjs';
import { buildInjectedUiScript } from '../src/ui-bundle.mjs';

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(__filename), '..');

test('formatWindowLabel formats dynamic window durations without hardcoding', () => {
  assert.equal(formatWindowLabel(300), '5H');
  assert.equal(formatWindowLabel(10080), '7D');
  assert.equal(formatWindowLabel(1440), '1D');
  assert.equal(formatWindowLabel(90), '90M');
  assert.equal(formatWindowLabel(null), 'WIN');
});

test('splitTokenUsage avoids double counting cached input and reasoning output', () => {
  const split = splitTokenUsage(
    {
      input_tokens: 50006,
      cached_input_tokens: 49776,
      output_tokens: 106,
      reasoning_output_tokens: 40,
      total_tokens: 50112,
    },
    true
  );
  assert.equal(split.cachedInputTokens, 49776);
  assert.equal(split.uncachedInputTokens, 230);
  assert.equal(split.cachedInputTokens + split.uncachedInputTokens, split.inputTokens);
  assert.equal(split.reasoningTokens, 40);
  assert.equal(split.visibleOutputTokens, 66);
  assert.equal(split.reasoningTokens + split.visibleOutputTokens, split.outputTokens);
  assert.equal(split.totalTokens, 50112);
  assert.ok(split.cacheHitRate > 0.99 && split.cacheHitRate < 1);
});

test('applyJsonlEvent handles compaction and recovers on next token_count', () => {
  const state = {
    threadId: '00000000-0000-0000-0000-000000000001',
    filePath: 'mem',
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
    activeAnchorAtMs: null,
    lastTotalOutputTokens: 0,
    recentTurns: [],
    isRunning: false,
  };

  applyJsonlEvent(state, {
    timestamp: '2026-01-01T00:00:00.000Z',
    type: 'event_msg',
    payload: { type: 'task_started' },
  });
  applyJsonlEvent(state, {
    timestamp: '2026-01-01T00:00:05.000Z',
    type: 'event_msg',
    payload: {
      type: 'token_count',
      info: {
        model_context_window: 200000,
        last_usage_includes_reasoning: true,
        last_token_usage: { input_tokens: 180000, cached_input_tokens: 160000, output_tokens: 200, reasoning_output_tokens: 50, total_tokens: 180200 },
        total_token_usage: { input_tokens: 180000, cached_input_tokens: 160000, output_tokens: 200, reasoning_output_tokens: 50, total_tokens: 180200 },
      },
    },
  });
  assert.equal(state.lastTokenUsage.inputTokens, 180000);
  assert.equal(state.recentTurns.length, 1);
  assert.equal(state.recentTurns[0].estTokPerSec, 40);

  applyJsonlEvent(state, { timestamp: '2026-01-01T00:00:10.000Z', type: 'compacted', payload: {} });
  assert.equal(state.compactionCount, 1);
  assert.equal(state.compactedPendingSample, true);

  applyJsonlEvent(state, {
    timestamp: '2026-01-01T00:00:20.000Z',
    type: 'event_msg',
    payload: {
      type: 'token_count',
      info: {
        model_context_window: 200000,
        last_usage_includes_reasoning: true,
        last_token_usage: { input_tokens: 32000, cached_input_tokens: 28000, output_tokens: 100, reasoning_output_tokens: 0, total_tokens: 32100 },
        total_token_usage: { input_tokens: 212000, cached_input_tokens: 188000, output_tokens: 300, reasoning_output_tokens: 50, total_tokens: 212300 },
      },
    },
  });
  assert.equal(state.compactedPendingSample, false);
  assert.equal(state.lastTokenUsage.inputTokens, 32000);
  assert.equal(state.totalTokenUsage.totalTokens, 212300);
});

test('normalizeRateLimitsPayload strips account IDs and normalizes windows', () => {
  const norm = normalizeRateLimitsPayload({
    ordinaryUsageAllowed: true,
    accountId: 'sensitive-account-id-should-not-leak',
    rateLimits: {
      limitId: 'codex',
      planType: 'plus',
      primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: 1800000000 },
      secondary: { usedPercent: 80, windowDurationMins: 10080, resetsAt: 1800500000 },
    },
  });
  assert.equal(norm.planType, 'plus');
  assert.equal(norm.windows.length, 2);
  assert.equal(norm.windows[0].label, '5H');
  assert.equal(norm.windows[0].remainingPercent, 88);
  assert.equal(norm.windows[1].label, '7D');
  assert.equal(norm.windows[1].remainingPercent, 20);
  assert.equal(JSON.stringify(norm).includes('sensitive-account-id'), false);
});

test('normalizeUsagePayload extracts summary and sorted daily buckets', () => {
  const u = normalizeUsagePayload({
    summary: { lifetimeTokens: 123456, peakDailyTokens: 50000, currentStreakDays: 3 },
    dailyUsageBuckets: [
      { startDate: '2026-12-02', tokens: 20000 },
      { startDate: '2026-12-01', tokens: 10000 },
    ],
  });
  assert.equal(u.lifetimeTokens, 123456);
  assert.equal(u.daily[0].date, '2026-12-01');
  assert.equal(u.daily[1].date, '2026-12-02');
});

test('CDP security guards enforce loopback host and valid ports', () => {
  assert.equal(parsePort(80), null);
  assert.equal(parsePort(9222), 9222);
  assert.equal(
    isTargetCodexPage({ type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/1' }),
    true
  );
  assert.equal(
    isTargetCodexPage({ type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://192.168.1.2:9222/devtools/page/1' }),
    false
  );
  assert.equal(
    isTargetCodexPage({ type: 'page', url: 'app://-/index.html?initialRoute=%2Favatar-overlay', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/2' }),
    false
  );
});

test('Privacy self-audit: repo contains zero hardcoded emails, user paths, or personal IDs', () => {
  const files = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === '.git' || ent.name === 'node_modules') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (/\.(mjs|js|json|md)$/i.test(ent.name)) files.push(full);
    }
  }
  walk(REPO_ROOT);

  const forbidden = [
    /[a-zA-Z0-9._%+-]+@gmail\.com/i,
    /C:\\Users\\[^\\]+/i,
    /C:\/Users\/[^/]+/i,
    /user-[A-Za-z0-9]{16,}/,
  ];

  for (const f of files) {
    if (f === __filename) continue;
    const text = fs.readFileSync(f, 'utf8');
    for (const re of forbidden) {
      assert.equal(re.test(text), false, `Privacy pattern ${re} matched in ${path.relative(REPO_ROOT, f)}`);
    }
  }
});

test('UI bundle isolates portal host from no-drag and full-window inset:0', () => {
  const script = buildInjectedUiScript();
  assert.equal(script.includes('inset:0'), false, 'Portal host must not cover full viewport via inset:0');
  assert.ok(script.includes('width:0;height:0;overflow:visible;pointer-events:none;'), 'Portal host should be a 0x0 anchor');
  assert.ok(script.includes('const BAR_CSS = THEME_CSS'), 'Bar host must have dedicated stylesheet');
  assert.ok(script.includes('const PORTAL_CSS = THEME_CSS'), 'Portal host must have dedicated stylesheet');
  // Ensure :host rule itself never declares -webkit-app-region: no-drag
  const hostBlocks = script.match(/:host(?:\[[^\]]+\])?\s*\{[^}]*\}/g) || [];
  for (const blk of hostBlocks) {
    assert.equal(blk.includes('no-drag'), false, `Unexpected no-drag inside :host block: ${blk}`);
  }
  assert.ok(script.includes('costEstTip'), 'API cost tags should expose transparent estimation tooltip');
  assert.ok(script.includes('th?.workspaceName'), 'Context tab should read privacy-safe workspaceName basename');
});

test('Standalone launcher allocates valid loopback port and prioritizes explicit CDP ports', async () => {
  const port = await findFreeLoopbackPort();
  assert.equal(Number.isInteger(port), true);
  assert.ok(port >= 1024 && port <= 65535);

  const candidates = discoverCdpCandidates(9333);
  assert.ok(candidates.length >= 1);
  assert.equal(candidates[0].port, 9333);
  assert.equal(candidates[0].source, 'explicit');
});

test('Windows detached command-line quoting preserves spaces, quotes, and backslashes', () => {
  assert.equal(quoteWindowsArg('daemon'), 'daemon');
  assert.equal(quoteWindowsArg('C:\\Program Files\\Codex App\\cli.mjs'), '"C:\\Program Files\\Codex App\\cli.mjs"');
  assert.equal(quoteWindowsArg('a "quoted" path\\'), '"a \\"quoted\\" path\\\\"');
  assert.equal(
    buildWindowsCommandLine('C:\\Program Files\\nodejs\\node.exe', ['D:\\My Tools\\bin\\codex-context-viewer.mjs', 'daemon', '--port', '9222']),
    '"C:\\Program Files\\nodejs\\node.exe" "D:\\My Tools\\bin\\codex-context-viewer.mjs" daemon --port 9222'
  );
});
