import { BINDING_NAME, HOST_DOM_ID, RUNTIME_GLOBAL_KEY } from './config.mjs';

/**
 * Generates the self-contained browser-side runtime injected via CDP into Codex Desktop.
 * - Zero external dependencies; 100% isolated inside Shadow DOM
 * - Semantic mount inside `[role="toolbar"]` right action container (with safe fallback)
 * - Auto Light/Dark theme tracking, ResizeObserver responsive collapse, zero MutationObserver loops
 */
export function buildInjectedUiScript() {
  const hostId = JSON.stringify(HOST_DOM_ID);
  const globalKey = JSON.stringify(RUNTIME_GLOBAL_KEY);
  const bindingName = JSON.stringify(BINDING_NAME);

  return `(function () {
  'use strict';
  const HOST_ID = ${hostId};
  const GLOBAL_KEY = ${globalKey};
  const BINDING = ${bindingName};
  const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

  if (window[GLOBAL_KEY] && typeof window[GLOBAL_KEY].destroy === 'function') {
    try { window[GLOBAL_KEY].destroy(); } catch {}
  }

  const I18N = {
    'zh-CN': {
      quota: '额度', context: '上下文', speed: '速率', usage: '总览', settings: '设置', cli: 'CLI',
      remaining: '剩余', used: '已用', resetsIn: '重置', resetsAt: '重置时间', resetting: '即将重置',
      stale: '缓存', live: '实时', limited: '已限额', refresh: '刷新', refreshing: '刷新中...',
      updatedAt: '更新于', noQuota: '暂无额度数据', plan: '订阅', credits: '额外额度', resetCredits: '重置次数',
      winElapsed: '已过', paceRatio: '配速', budgetRate: '建议节奏', estExhaust: '预计耗尽',
      perHour: '/时', perDay: '/天', linearRef: '线性时间基准线', todayWord: '今天', tomorrowWord: '明天',
      cacheShort: '缓存', todayShort: '今日', extraBuckets: '其他额度',
      ctxTitle: '上下文', noThread: '未匹配活跃对话', noCtx: '等待首轮采样',
      ctxLeft: '剩余', compactedWait: '已压缩，等待下轮采样', compactions: '压缩', times: '次',
      cachedIn: '缓存输入', uncachedIn: '新增输入', visibleOut: '正文输出', reasoningOut: '推理输出',
      sessionTotal: '会话累计', sessionOut: '会话输出', subagents: '子代理', model: '模型', effort: '推理深度',
      speedTitle: '速率与缓存', estNote: '端到端估算（含思考与网络耗时）',
      latestRate: '上轮速率', avgRate: '近期均速', lastDuration: '耗时',
      latestCache: '上轮缓存', avgCache: '会话缓存', recentTurns: '近期轮次', speedTrend: '速率趋势',
      noTurns: '暂无已完成轮次',
      usageTitle: '用量总览', lifetime: '累计', today: '今日', peakDay: '峰值',
      streak: '连续', longestStreak: '最长', globalCache: '缓存率', sessions: '会话数', longestTurn: '最长单轮',
      activeDays: '活跃', dailyAvg: '日均', days: '天', heatmap: '16 周热力图',
      topModels: '常用模型', topProjects: '活跃工作区',
      settingsTitle: '设置', language: '语言', placement: '位置', placeTop: '标题栏', placeBar: '对话栏',
      quotaMode: '额度显示',
      modeRemain: '剩余 %', modeUsed: '已用 %', compactMode: '极简胶囊',
      visiblePills: '顶部显示', openCliTip: '打开 Codex CLI',
      cliOk: '已启动终端', cliFail: '启动失败',
      paceSafe: '充裕', paceSteady: '稳健', paceTight: '偏快', paceHot: '透支',
      surplus: '盈余', deficit: '透支', onTrack: '持平', vsLinear: '相对基准',
      timeLeft: '剩余时间', timeElapsed: '已过时间', quotaBarTip: '额度进度', timeBarTip: '时间进度',
      projRemain: '预计余量', availRate: '可用', exhausted: '已耗尽',
      costEstTip: '按公开 API 参考单价折算的等效估算，非实际账单',
      tokens: 'Tokens', less: '少', more: '多', source: '数据源'
    },
    en: {
      quota: 'Quota', context: 'Context', speed: 'Speed', usage: 'Usage', settings: 'Settings', cli: 'CLI',
      remaining: 'left', used: 'used', resetsIn: 'Resets', resetsAt: 'Resets', resetting: 'Resetting',
      stale: 'Cached', live: 'Live', limited: 'Limited', refresh: 'Refresh', refreshing: 'Refreshing...',
      updatedAt: 'Updated', noQuota: 'No quota data', plan: 'Plan', credits: 'Credits', resetCredits: 'Resets',
      winElapsed: 'Elapsed', paceRatio: 'Pace', budgetRate: 'Budget', estExhaust: 'Exhausts',
      perHour: '/hr', perDay: '/day', linearRef: 'Linear time benchmark', todayWord: 'Today', tomorrowWord: 'Tomorrow',
      cacheShort: 'Cache', todayShort: 'Today', extraBuckets: 'Extra',
      ctxTitle: 'Context', noThread: 'No active thread', noCtx: 'Awaiting sample',
      ctxLeft: 'Left', compactedWait: 'Compacted — awaiting turn', compactions: 'Compacts', times: 'x',
      cachedIn: 'Cached', uncachedIn: 'New In', visibleOut: 'Output', reasoningOut: 'Reason',
      sessionTotal: 'Session', sessionOut: 'Output', subagents: 'Subagents', model: 'Model', effort: 'Effort',
      speedTitle: 'Speed & Cache', estNote: 'End-to-end estimate (incl. thinking & network)',
      latestRate: 'Last Rate', avgRate: 'Avg Rate', lastDuration: 'Time',
      latestCache: 'Last Cache', avgCache: 'Avg Cache', recentTurns: 'Recent Turns', speedTrend: 'Speed Trend',
      noTurns: 'No completed turns yet',
      usageTitle: 'Usage', lifetime: 'Total', today: 'Today', peakDay: 'Peak',
      streak: 'Streak', longestStreak: 'Best', globalCache: 'Cache', sessions: 'Sessions', longestTurn: 'Max Turn',
      activeDays: 'Active', dailyAvg: 'Avg', days: 'd', heatmap: '16W Heatmap',
      topModels: 'Models', topProjects: 'Workspaces',
      settingsTitle: 'Settings', language: 'Language', placement: 'Position', placeTop: 'Titlebar', placeBar: 'Toolbar',
      quotaMode: 'Quota',
      modeRemain: 'Left %', modeUsed: 'Used %', compactMode: 'Compact',
      visiblePills: 'Visible Pills', openCliTip: 'Open Codex CLI',
      cliOk: 'CLI launched', cliFail: 'Launch failed',
      paceSafe: 'Plenty', paceSteady: 'Steady', paceTight: 'Fast', paceHot: 'Overrun',
      surplus: 'ahead', deficit: 'behind', onTrack: 'On pace', vsLinear: 'Vs Pace',
      timeLeft: 'Time left', timeElapsed: 'Elapsed', quotaBarTip: 'Quota bar', timeBarTip: 'Time bar',
      projRemain: 'Est. left', availRate: 'Budget', exhausted: 'Depleted',
      costEstTip: 'Estimated OpenAI API equivalent using reference rates (not actual billing)',
      tokens: 'Tokens', less: 'Less', more: 'More', source: 'Source'
    }
  };

  const THEME_CSS = \`
:host {
  --ccv-font: "Inter", "Segoe UI Variable", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif;
  --ccv-mono: "JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Consolas, monospace;
  --ccv-bg: rgba(255, 255, 255, 0.72);
  --ccv-bg-hover: rgba(255, 255, 255, 0.94);
  --ccv-bg-active: rgba(37, 99, 235, 0.10);
  --ccv-panel: rgba(252, 253, 255, 0.94);
  --ccv-card: rgba(15, 23, 42, 0.035);
  --ccv-border: rgba(15, 23, 42, 0.11);
  --ccv-border-strong: rgba(15, 23, 42, 0.18);
  --ccv-fg: #111827;
  --ccv-muted: #5b6476;
  --ccv-subtle: #8b95a7;
  --ccv-track: rgba(15, 23, 42, 0.10);
  --ccv-accent: #2563eb;
  --ccv-ok: #10b981;
  --ccv-warn: #f59e0b;
  --ccv-danger: #ef4444;
  --ccv-violet: #7c3aed;
  --ccv-cyan: #06b6d4;
  --ccv-shadow: 0 14px 36px -8px rgba(15, 23, 42, 0.22), 0 4px 12px -4px rgba(15, 23, 42, 0.08);
  font-family: var(--ccv-font);
  user-select: none;
}
:host([data-theme="dark"]) {
  --ccv-bg: rgba(24, 27, 36, 0.72);
  --ccv-bg-hover: rgba(36, 41, 54, 0.92);
  --ccv-bg-active: rgba(59, 130, 246, 0.18);
  --ccv-panel: rgba(18, 21, 30, 0.95);
  --ccv-card: rgba(255, 255, 255, 0.045);
  --ccv-border: rgba(255, 255, 255, 0.11);
  --ccv-border-strong: rgba(255, 255, 255, 0.19);
  --ccv-fg: #f3f6fc;
  --ccv-muted: #a1acc0;
  --ccv-subtle: #6e7990;
  --ccv-track: rgba(255, 255, 255, 0.12);
  --ccv-accent: #60a5fa;
  --ccv-ok: #34d399;
  --ccv-warn: #fbbf24;
  --ccv-danger: #f87171;
  --ccv-violet: #a78bfa;
  --ccv-cyan: #22d3ee;
  --ccv-shadow: 0 18px 44px -8px rgba(0, 0, 0, 0.62), 0 4px 14px -4px rgba(0, 0, 0, 0.36);
}
* { box-sizing: border-box; }
\`;

  const BAR_CSS = THEME_CSS + \`
:host {
  display: inline-flex;
  align-items: center;
  position: relative;
  z-index: 40;
  flex-shrink: 0;
  margin-right: 4px;
}
:host([data-placement="titlebar"]) {
  position: fixed;
  top: 0;
  right: 186px;
  height: 36px;
  z-index: 9990;
  margin-right: 0;
  display: inline-flex;
  align-items: center;
}
:host([data-placement="titlebar"]) .bar {
  height: 32px;
  padding: 0 2px;
  gap: 6px;
  border-radius: 0;
  background: transparent;
  border: 0;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
:host([data-placement="titlebar"]) .bar:hover {
  border-color: transparent;
}
:host([data-placement="titlebar"]) .sep {
  display: none !important;
}
:host([data-placement="titlebar"]) .pill {
  height: 28px;
  font-size: 12.5px;
  padding: 0 8px;
  gap: 6px;
  border-radius: 7px;
}
:host([data-placement="titlebar"]) .pill:hover {
  background: var(--ccv-card);
}
:host([data-placement="titlebar"]) .ring {
  width: 16px;
  height: 16px;
}
:host([data-placement="titlebar"]) .ic {
  width: 15px;
  height: 15px;
}
:host([data-placement="titlebar"]) .lbl {
  font-size: 11.5px;
}
:host([data-placement="titlebar"]) .val.mono {
  font-size: 12.5px;
}
:host([data-placement="titlebar"]) .pulse-dot {
  width: 7px;
  height: 7px;
}
:host([data-floating="1"]) {
  position: fixed;
  top: 44px;
  right: 16px;
  z-index: 9990;
  margin-right: 0;
}
.bar {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 28px;
  padding: 2px 4px;
  border-radius: 999px;
  background: var(--ccv-bg);
  border: 1px solid var(--ccv-border);
  backdrop-filter: blur(14px) saturate(145%);
  -webkit-backdrop-filter: blur(14px) saturate(145%);
  -webkit-app-region: no-drag;
  pointer-events: auto;
  transition: border-color .16s ease, background .16s ease;
}
.bar:hover { border-color: var(--ccv-border-strong); }
.pill {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ccv-fg);
  font: 500 11.5px/1 var(--ccv-font);
  font-variant-numeric: tabular-nums;
  height: 22px;
  padding: 0 7px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  white-space: nowrap;
  -webkit-app-region: no-drag;
  transition: background .14s ease, color .14s ease, transform .12s ease;
}
.pill:hover { background: var(--ccv-bg-hover); }
.pill[data-open="1"] { background: var(--ccv-bg-active); color: var(--ccv-accent); }
.pill:active { transform: scale(0.97); }
.pill[hidden] { display: none !important; }
.sep {
  width: 1px;
  height: 12px;
  background: var(--ccv-border);
  flex-shrink: 0;
}
.sep[hidden] { display: none !important; }
.ring {
  width: 14px;
  height: 14px;
  transform: rotate(-90deg);
  flex-shrink: 0;
}
.ring circle { fill: none; stroke-width: 2.3; }
.ring .bg { stroke: var(--ccv-track); }
.ring .fg { stroke-linecap: round; transition: stroke-dashoffset .35s cubic-bezier(.22,1,.36,1), stroke .2s ease; }
.lbl { color: var(--ccv-muted); font-size: 10.5px; font-weight: 500; }
.val { font-weight: 600; letter-spacing: -0.01em; }
.val.mono { font-family: var(--ccv-mono); font-size: 11px; }
.stale-dot {
  width: 5px; height: 5px; border-radius: 50%;
  background: var(--ccv-warn);
  flex-shrink: 0;
}
.pulse-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: var(--ccv-violet);
  flex-shrink: 0;
}
.pulse-dot[data-live="1"] {
  animation: ccv-pulse 1.4s ease-in-out infinite;
}
@keyframes ccv-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.75); }
}
.ic { width: 13px; height: 13px; flex-shrink: 0; opacity: 0.84; }

/* Responsive collapse tiers */
:host([data-compact="1"]) .lbl,
:host([data-tier="medium"]) .cli-txt { display: none; }
:host([data-tier="compact"]) .pill[data-k="usage"],
:host([data-tier="compact"]) .pill[data-k="speed"],
:host([data-tier="compact"]) .sep[data-k="usage"],
:host([data-tier="compact"]) .sep[data-k="speed"] { display: none !important; }
:host([data-tier="minimal"]) .pill[data-k="usage"],
:host([data-tier="minimal"]) .pill[data-k="speed"],
:host([data-tier="minimal"]) .pill[data-k="cli"],
:host([data-tier="minimal"]) .sep[data-k="usage"],
:host([data-tier="minimal"]) .sep[data-k="speed"],
:host([data-tier="minimal"]) .sep[data-k="cli"] { display: none !important; }
\`;

  const PORTAL_CSS = THEME_CSS + \`
:host {
  display: block;
  position: fixed;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  overflow: visible;
  pointer-events: none;
  z-index: 2147483640;
}
/* Popover Panel: only the visible interactive card sets no-drag */
.pop {
  position: fixed;
  width: 410px;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 76px);
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  background: var(--ccv-panel);
  border: 1px solid var(--ccv-border-strong);
  box-shadow: var(--ccv-shadow);
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  color: var(--ccv-fg);
  z-index: 2147483640;
  overflow: hidden;
  pointer-events: auto;
  -webkit-app-region: no-drag;
  animation: ccv-pop-in .16s cubic-bezier(.22,1,.36,1);
}
.pop[hidden] { display: none !important; }
@keyframes ccv-pop-in {
  from { opacity: 0; transform: translateY(-5px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 11px;
  border-bottom: 1px solid var(--ccv-border);
}
.tabs {
  display: flex;
  align-items: center;
  gap: 3px;
  flex: 1;
  min-width: 0;
}
.tab {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ccv-muted);
  font: 600 12.5px/1 var(--ccv-font);
  padding: 6px 9px;
  border-radius: 7px;
  cursor: pointer;
  transition: background .12s, color .12s;
}
.tab:hover { background: var(--ccv-card); color: var(--ccv-fg); }
.tab[data-active="1"] { background: var(--ccv-bg-active); color: var(--ccv-accent); font-weight: 700; }
.head-acts { display: flex; align-items: center; gap: 5px; }
.icon-btn {
  appearance: none;
  border: 1px solid var(--ccv-border);
  background: var(--ccv-card);
  color: var(--ccv-muted);
  width: 26px; height: 26px;
  border-radius: 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: color .12s, border-color .12s;
}
.icon-btn:hover { color: var(--ccv-fg); border-color: var(--ccv-border-strong); }
.pop-body {
  padding: 12px 14px 14px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pop-body::-webkit-scrollbar { width: 5px; }
.pop-body::-webkit-scrollbar-thumb { background: var(--ccv-border-strong); border-radius: 99px; }

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.title { font-size: 14px; font-weight: 700; letter-spacing: -0.01em; }
.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2.5px 8px;
  border-radius: 999px;
  font: 700 11px/1.3 var(--ccv-font);
  background: var(--ccv-card);
  border: 1px solid var(--ccv-border);
  color: var(--ccv-muted);
}
.badge.ok { color: var(--ccv-ok); border-color: color-mix(in srgb, var(--ccv-ok) 35%, transparent); }
.badge.warn { color: var(--ccv-warn); border-color: color-mix(in srgb, var(--ccv-warn) 38%, transparent); }
.badge.danger { color: var(--ccv-danger); border-color: color-mix(in srgb, var(--ccv-danger) 38%, transparent); }
.badge.accent { color: var(--ccv-accent); border-color: color-mix(in srgb, var(--ccv-accent) 35%, transparent); }

.card {
  background: var(--ccv-card);
  border: 1px solid var(--ccv-border);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.muted { color: var(--ccv-muted); font-size: 12px; font-weight: 500; }
.subtle { color: var(--ccv-subtle); font-size: 11.5px; font-weight: 500; }
.big { font: 800 24px/1.05 var(--ccv-font); font-variant-numeric: tabular-nums; letter-spacing: -0.03em; }
.mono { font-family: var(--ccv-mono); font-variant-numeric: tabular-nums; }
.price-tag {
  font: 700 11.5px/1.2 var(--ccv-mono);
  color: var(--ccv-warn);
  white-space: nowrap;
}

.dual-bars {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 2px 0;
}
.meter-wrap {
  position: relative;
}
.meter {
  position: relative;
  width: 100%;
  height: 10px;
  border-radius: 5px;
  background: var(--ccv-track);
  overflow: hidden;
  display: flex;
}
.meter > i {
  display: block;
  height: 100%;
  border-radius: 5px;
  transition: width .35s cubic-bezier(.22,1,.36,1);
}
.meter.meter-seg::after {
  content: "";
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  pointer-events: none;
  background-image: repeating-linear-gradient(90deg, transparent 0, transparent calc(10% - 1px), var(--ccv-panel) calc(10% - 1px), var(--ccv-panel) 10%);
  opacity: 0.65;
}
.time-track-wrap {
  position: relative;
  display: flex;
  align-items: center;
  height: 10px;
}
.time-track {
  width: 100%;
  height: 5.5px;
  border-radius: 999px;
  background: var(--ccv-track);
  overflow: hidden;
}
.time-track > i {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width .35s cubic-bezier(.22,1,.36,1);
}
.time-needle {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  border-radius: 2px;
  background: var(--ccv-fg);
  opacity: 0.72;
  box-shadow: 0 0 0 1px var(--ccv-panel);
  transform: translateX(-1px);
  pointer-events: none;
}
.dual-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 1px;
}
.dual-time-lbl {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ccv-muted);
}
.time-swatch {
  width: 8px;
  height: 3.5px;
  border-radius: 999px;
  flex-shrink: 0;
}
.delta-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  font: 700 11px/1.25 var(--ccv-mono);
  border: 1px solid transparent;
  white-space: nowrap;
}
.delta-pill.ok {
  color: var(--ccv-ok);
  background: color-mix(in srgb, var(--ccv-ok) 12%, transparent);
  border-color: color-mix(in srgb, var(--ccv-ok) 28%, transparent);
}
.delta-pill.accent {
  color: var(--ccv-accent);
  background: color-mix(in srgb, var(--ccv-accent) 11%, transparent);
  border-color: color-mix(in srgb, var(--ccv-accent) 26%, transparent);
}
.delta-pill.warn {
  color: var(--ccv-warn);
  background: color-mix(in srgb, var(--ccv-warn) 13%, transparent);
  border-color: color-mix(in srgb, var(--ccv-warn) 30%, transparent);
}
.delta-pill.danger {
  color: var(--ccv-danger);
  background: color-mix(in srgb, var(--ccv-danger) 13%, transparent);
  border-color: color-mix(in srgb, var(--ccv-danger) 32%, transparent);
}
.pace-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font: 700 11.5px/1.25 var(--ccv-font);
  border: 1px solid transparent;
  letter-spacing: -0.01em;
}
.pace-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}
.pace-pill.ok {
  color: var(--ccv-ok);
  background: color-mix(in srgb, var(--ccv-ok) 13%, transparent);
  border-color: color-mix(in srgb, var(--ccv-ok) 32%, transparent);
}
.pace-pill.accent {
  color: var(--ccv-accent);
  background: color-mix(in srgb, var(--ccv-accent) 12%, transparent);
  border-color: color-mix(in srgb, var(--ccv-accent) 30%, transparent);
}
.pace-pill.warn {
  color: var(--ccv-warn);
  background: color-mix(in srgb, var(--ccv-warn) 14%, transparent);
  border-color: color-mix(in srgb, var(--ccv-warn) 34%, transparent);
}
.pace-pill.danger {
  color: var(--ccv-danger);
  background: color-mix(in srgb, var(--ccv-danger) 14%, transparent);
  border-color: color-mix(in srgb, var(--ccv-danger) 35%, transparent);
}
.pace-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 700;
  border: 1px solid transparent;
}
.pace-b-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.pace-b-sub {
  font-size: 11px;
  font-weight: 700;
  opacity: 0.9;
  white-space: nowrap;
}
.pace-banner.ok {
  color: var(--ccv-ok);
  background: color-mix(in srgb, var(--ccv-ok) 10%, transparent);
  border-color: color-mix(in srgb, var(--ccv-ok) 24%, transparent);
}
.pace-banner.accent {
  color: var(--ccv-accent);
  background: color-mix(in srgb, var(--ccv-accent) 10%, transparent);
  border-color: color-mix(in srgb, var(--ccv-accent) 24%, transparent);
}
.pace-banner.warn {
  color: var(--ccv-warn);
  background: color-mix(in srgb, var(--ccv-warn) 11%, transparent);
  border-color: color-mix(in srgb, var(--ccv-warn) 26%, transparent);
}
.pace-banner.danger {
  color: var(--ccv-danger);
  background: color-mix(in srgb, var(--ccv-danger) 11%, transparent);
  border-color: color-mix(in srgb, var(--ccv-danger) 28%, transparent);
}
.quick-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}
.q-tile {
  appearance: none;
  text-align: left;
  background: var(--ccv-card);
  border: 1px solid var(--ccv-border);
  border-radius: 8px;
  padding: 7px 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  cursor: pointer;
  color: var(--ccv-fg);
  transition: border-color .14s ease, background .14s ease;
}
.q-tile:hover {
  border-color: var(--ccv-border-strong);
  background: var(--ccv-bg-hover);
}
.q-tile-l { font-size: 11px; font-weight: 600; color: var(--ccv-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.q-tile-v { font: 700 13.5px/1.2 var(--ccv-mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
.win-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  padding-top: 6px;
  margin-top: 2px;
  border-top: 1px dashed var(--ccv-border);
}
.win-stat { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.win-stat-l { font-size: 10.5px; font-weight: 600; color: var(--ccv-subtle); }
.win-stat-v { font: 700 12px/1.25 var(--ccv-mono); color: var(--ccv-fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.reset-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; text-align: right; }
.mini-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.mini-stat {
  background: var(--ccv-card);
  border: 1px solid var(--ccv-border);
  border-radius: 8px;
  padding: 7px 9px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mini-stat-l { font-size: 11px; font-weight: 600; color: var(--ccv-subtle); }
.mini-stat-v { font: 700 13.5px/1.2 var(--ccv-mono); color: var(--ccv-fg); }
.spark {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 36px;
  padding: 4px 2px 0;
}
.spark-bar {
  flex: 1;
  min-height: 4px;
  border-radius: 3px 3px 1px 1px;
  background: var(--ccv-accent);
  opacity: 0.85;
  transition: height .25s ease, opacity .15s ease;
}
.spark-bar:hover { opacity: 1; }
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.kpi {
  background: var(--ccv-card);
  border: 1px solid var(--ccv-border);
  border-radius: 9px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.kpi-l { font-size: 11.5px; font-weight: 600; color: var(--ccv-muted); }
.kpi-v { font: 700 16px/1.15 var(--ccv-font); font-variant-numeric: tabular-nums; }

.legend {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 10px;
  margin-top: 2px;
}
.leg-item { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12px; font-weight: 600; }
.leg-l { display: inline-flex; align-items: center; gap: 5px; color: var(--ccv-muted); }
.dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }

.turns-list { display: flex; flex-direction: column; gap: 4px; }
.turn-row {
  display: grid;
  grid-template-columns: 46px 1fr 66px 48px;
  gap: 6px;
  align-items: center;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 8px;
  border-radius: 6px;
  background: var(--ccv-card);
  font-variant-numeric: tabular-nums;
}

/* 16-week GitHub style heatmap */
.heat-wrap { display: flex; flex-direction: column; gap: 7px; position: relative; }
.heat-grid {
  display: grid;
  grid-template-columns: repeat(16, 1fr);
  gap: 3px;
}
.heat-col { display: flex; flex-direction: column; gap: 3px; }
.heat-cell {
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 3px;
  background: var(--ccv-track);
  cursor: pointer;
  transition: transform .1s ease, outline-color .1s ease;
}
.heat-cell:hover { transform: scale(1.22); z-index: 2; }
.heat-cell[data-sel="1"] {
  outline: 1.5px solid var(--ccv-fg);
  outline-offset: 1px;
  transform: scale(1.18);
  z-index: 3;
}
.heat-cell[data-lv="1"] { background: rgba(16, 185, 129, 0.28); }
.heat-cell[data-lv="2"] { background: rgba(16, 185, 129, 0.50); }
.heat-cell[data-lv="3"] { background: rgba(16, 185, 129, 0.74); }
.heat-cell[data-lv="4"] { background: #10b981; }
.heat-tip {
  position: absolute;
  padding: 5px 9px;
  border-radius: 7px;
  background: var(--ccv-panel);
  color: var(--ccv-fg);
  border: 1px solid var(--ccv-border-strong);
  box-shadow: var(--ccv-shadow);
  font: 700 12px/1.2 var(--ccv-mono);
  white-space: nowrap;
  pointer-events: none;
  z-index: 10;
}
.heat-tip[hidden] { display: none !important; }
.heat-detail {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 8px;
  border-radius: 7px;
  background: var(--ccv-bg);
  border: 1px solid var(--ccv-border);
  min-height: 28px;
}
.heat-foot { display: flex; align-items: center; justify-content: space-between; font-size: 11px; font-weight: 600; color: var(--ccv-subtle); }
.heat-scale { display: inline-flex; align-items: center; gap: 3px; }
.heat-scale i { width: 9px; height: 9px; border-radius: 2px; display: inline-block; }

.rank-list { display: flex; flex-direction: column; gap: 6px; }
.rank-item { display: flex; flex-direction: column; gap: 3px; }
.rank-name { font-size: 12px; font-weight: 600; }
.rank-val { font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; }
.rank-bar { height: 5px; border-radius: 99px; background: var(--ccv-track); overflow: hidden; }
.rank-bar > i { display: block; height: 100%; background: var(--ccv-accent); border-radius: 99px; }

/* Settings */
.set-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 2px;
  font-size: 12px;
}
.seg {
  display: inline-flex;
  background: var(--ccv-card);
  border: 1px solid var(--ccv-border);
  border-radius: 7px;
  padding: 2px;
  gap: 2px;
}
.seg button {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ccv-muted);
  font: 500 11px/1 var(--ccv-font);
  padding: 4px 8px;
  border-radius: 5px;
  cursor: pointer;
}
.seg button[data-on="1"] { background: var(--ccv-bg-active); color: var(--ccv-accent); font-weight: 600; }
.chk { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; padding: 3px 0; cursor: pointer; }
.chk input { accent-color: var(--ccv-accent); cursor: pointer; }

.toast {
  position: fixed;
  top: 78px;
  right: 20px;
  padding: 6px 11px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 500;
  background: var(--ccv-panel);
  color: var(--ccv-fg);
  border: 1px solid var(--ccv-border-strong);
  box-shadow: var(--ccv-shadow);
  z-index: 2147483645;
  pointer-events: none;
}
.toast[hidden] { display: none !important; }
\`;

  function fmtTokens(n) {
    const v = Number(n);
    if (!Number.isFinite(v) || v < 0) return '—';
    if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1) + 'k';
    return String(Math.round(v));
  }

  // Reference OpenAI API pricing tiers ($ per 1M tokens) for equivalent cost estimation
  function getApiRates(modelName) {
    const m = String(modelName || '').toLowerCase();
    if (/(mini|nano|fast|flash|spark|review|lite)/.test(m)) {
      return { inRate: 0.25, cachedInRate: 0.025, outRate: 2.0 };
    }
    if (/\\bpro\\b|-pro/.test(m)) {
      return { inRate: 15.0, cachedInRate: 1.5, outRate: 120.0 };
    }
    return { inRate: 1.25, cachedInRate: 0.125, outRate: 10.0 };
  }

  function estimateApiCost(tokens, modelName, cacheHitRate, exactSplit) {
    const r = getApiRates(modelName);
    if (exactSplit && (exactSplit.inputTokens > 0 || exactSplit.outputTokens > 0)) {
      const cached = Math.max(0, Number(exactSplit.cachedInputTokens) || 0);
      const uncached = Math.max(0, Number(exactSplit.uncachedInputTokens) || 0);
      const out = Math.max(0, Number(exactSplit.outputTokens) || 0);
      return (uncached * r.inRate + cached * r.cachedInRate + out * r.outRate) / 1e6;
    }
    const total = Number(tokens);
    if (!Number.isFinite(total) || total <= 0) return 0;
    const hit = Number.isFinite(cacheHitRate) ? Math.max(0, Math.min(0.995, cacheHitRate)) : 0.85;
    const inTok = total * 0.96;
    const outTok = total * 0.04;
    const cachedIn = inTok * hit;
    const uncachedIn = inTok - cachedIn;
    return (uncachedIn * r.inRate + cachedIn * r.cachedInRate + outTok * r.outRate) / 1e6;
  }

  function fmtUsd(usd) {
    const v = Number(usd);
    if (!Number.isFinite(v) || v <= 0) return '$0';
    if (v < 0.01) return '<$0.01';
    if (v >= 100) return '~$' + Math.round(v);
    if (v >= 10) return '~$' + v.toFixed(1);
    return '~$' + v.toFixed(2);
  }

  function fmtDurationMs(ms, lang) {
    if (!Number.isFinite(ms) || ms <= 0) return lang === 'en' ? 'now' : '即将';
    const totalSec = Math.max(1, Math.round(ms / 1000));
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + m + 'm';
    return Math.max(1, m) + 'm';
  }

  function fmtResetClock(tsMs, lang) {
    if (!Number.isFinite(tsMs) || tsMs <= 0) return '';
    const target = new Date(tsMs);
    if (Number.isNaN(target.getTime())) return '';
    const now = new Date();
    const hm = String(target.getHours()).padStart(2, '0') + ':' + String(target.getMinutes()).padStart(2, '0');
    const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((dayStart(target) - dayStart(now)) / 86400000);
    if (diffDays === 0) return (lang === 'en' ? 'Today ' : '今天 ') + hm;
    if (diffDays === 1) return (lang === 'en' ? 'Tomorrow ' : '明天 ') + hm;
    const wkZh = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const wkEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const md = String(target.getMonth() + 1).padStart(2, '0') + '-' + String(target.getDate()).padStart(2, '0');
    const wk = lang === 'en' ? wkEn[target.getDay()] : wkZh[target.getDay()];
    return md + ' ' + wk + ' ' + hm;
  }

  function fmtSecShort(sec) {
    const s = Number(sec);
    if (!Number.isFinite(s) || s <= 0) return '—';
    if (s < 60) return (s < 10 ? s.toFixed(1) : Math.round(s)) + 's';
    const m = Math.floor(s / 60);
    const rem = Math.round(s % 60);
    return m + 'm' + (rem > 0 ? rem + 's' : '');
  }

  function shortCwdName(cwd) {
    if (!cwd || typeof cwd !== 'string') return '';
    const parts = cwd.replace(/[\\\\/]+$/, '').split(/[\\\\/]/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  }

  function fmtTimeAgo(tsMs, lang) {
    if (!tsMs) return '—';
    const sec = Math.max(0, Math.round((Date.now() - tsMs) / 1000));
    if (sec < 5) return lang === 'en' ? 'just now' : '刚刚';
    if (sec < 60) return sec + (lang === 'en' ? 's ago' : ' 秒前');
    const min = Math.floor(sec / 60);
    if (min < 60) return min + (lang === 'en' ? 'm ago' : ' 分钟前');
    return Math.floor(min / 60) + (lang === 'en' ? 'h ago' : ' 小时前');
  }

  function quotaColor(remainingPct) {
    if (!Number.isFinite(remainingPct)) return 'var(--ccv-muted)';
    if (remainingPct <= 15) return 'var(--ccv-danger)';
    if (remainingPct <= 35) return 'var(--ccv-warn)';
    return 'var(--ccv-ok)';
  }

  function ctxColor(usedPct) {
    if (!Number.isFinite(usedPct)) return 'var(--ccv-muted)';
    if (usedPct >= 85) return 'var(--ccv-danger)';
    if (usedPct >= 65) return 'var(--ccv-warn)';
    return 'var(--ccv-accent)';
  }

  function ringSvg(percent, color, radius = 5.5) {
    const c = 2 * Math.PI * radius;
    const clamped = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
    const offset = c * (1 - clamped / 100);
    return '<svg class="ring" viewBox="0 0 16 16"><circle class="bg" cx="8" cy="8" r="' + radius + '"/>' +
      '<circle class="fg" cx="8" cy="8" r="' + radius + '" stroke="' + color + '" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '"/></svg>';
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function detectTheme() {
    const de = document.documentElement;
    const dt = (de.getAttribute('data-theme') || '').toLowerCase();
    const cs = (de.style.colorScheme || getComputedStyle(de).colorScheme || '').toLowerCase();
    if (dt.includes('dark') || de.classList.contains('dark')) return 'dark';
    if (dt.includes('light') || de.classList.contains('light')) return 'light';
    if (cs.includes('dark') && !cs.includes('light')) return 'dark';
    if (cs.includes('light') && !cs.includes('dark')) return 'light';
    // Fallback: inspect primary text color luminance (light text -> dark theme)
    const txt = getComputedStyle(document.body).color || '';
    const m = txt.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
    if (m) {
      const lum = 0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3];
      return lum > 140 ? 'dark' : 'light';
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light';
  }

  function detectActiveThreadId() {
    // 1. Semantic sidebar attribute (most stable)
    const activeRow = document.querySelector('[data-app-action-sidebar-thread-active="true"]');
    if (activeRow) {
      const raw = activeRow.getAttribute('data-sidebar-archive-thread-id') || activeRow.getAttribute('data-app-action-sidebar-thread-id') || '';
      const m = raw.match(UUID_RE);
      if (m) return m[0].toLowerCase();
    }
    // 2. React fiber on toolbar header button (works even when sidebar is collapsed)
    const toolbar = document.querySelector('[role="toolbar"]');
    if (toolbar) {
      const titleBtn = Array.from(toolbar.querySelectorAll('button')).find((b) => !b.closest('#' + HOST_ID) && (b.textContent || '').trim().length > 0);
      const startEl = titleBtn || toolbar;
      const fk = Object.keys(startEl).find((k) => k.startsWith('__reactFiber'));
      let f = fk ? startEl[fk] : null;
      for (let i = 0; i < 40 && f; i++, f = f.return) {
        const p = f.memoizedProps;
        if (!p || typeof p !== 'object') continue;
        for (const key of ['threadId', 'conversationId', 'localThreadId', 'sessionId']) {
          const val = p[key];
          if (typeof val === 'string') {
            const m = val.match(UUID_RE);
            if (m) return m[0].toLowerCase();
          }
        }
      }
    }
    return null;
  }

  /**
   * Locates the right-aligned action group inside Codex's semantic [role="toolbar"]
   * without relying on hashed CSS class names.
   */
  function findToolbarRightGroup() {
    const toolbar = document.querySelector('[role="toolbar"]');
    if (!toolbar) return null;
    const rect = toolbar.getBoundingClientRect();
    if (rect.width < 200 || rect.height < 24) return null;

    // Look for the right-aligned flex container inside the toolbar header row
    const candidates = Array.from(toolbar.querySelectorAll('div')).filter((div) => {
      if (div.closest('#' + HOST_ID)) return false;
      const cs = getComputedStyle(div);
      if (cs.display !== 'flex' && cs.display !== 'inline-flex') return false;
      const r = div.getBoundingClientRect();
      return r.width > 20 && r.height >= 24 && r.height <= 48 && r.right >= rect.right - 24 && r.left > rect.left + rect.width * 0.35;
    });

    // Prefer the direct flex child of the toolbar row that holds the right-hand controls
    candidates.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    for (const c of candidates) {
      const hasNativeBtn = Array.from(c.querySelectorAll('button')).some((b) => !b.closest('#' + HOST_ID));
      if (hasNativeBtn) return { toolbar, container: c };
    }
    return null;
  }

  // Runtime state
  let destroyed = false;
  let state = {
    prefs: { lang: 'zh-CN', placement: 'titlebar', quotaDisplay: 'remaining', showQuota: true, showContext: true, showSpeed: true, showUsage: true, showCli: true, compactMode: false },
    rateLimits: null,
    thread: null,
    usage: null,
    localHistory: null,
    activeThreadId: null
  };
  let activeTab = null; // null | 'quota' | 'context' | 'speed' | 'usage' | 'settings'
  let selectedHeatDate = null;
  let lastReportedThread = undefined;
  let lastReportedVis = undefined;
  let toastTimer = null;
  let mountTimer = null;
  let tickTimer = null;
  let currentToolbar = null;
  let toolbarRO = null;
  let domObserver = null;

  // Build Shadow DOM toolbar host + dedicated top-level body portal (avoids @container/backdrop-filter fixed-position trapping)
  const PORTAL_ID = HOST_ID + '-portal';
  try { document.getElementById(PORTAL_ID)?.remove(); } catch {}

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.setAttribute('data-ccv-owned', '1');
  host.setAttribute('data-no-translate', 'true');
  host.setAttribute('translate', 'no');
  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = BAR_CSS;
  shadow.appendChild(styleEl);

  const barEl = document.createElement('div');
  barEl.className = 'bar';
  shadow.appendChild(barEl);

  const portalHost = document.createElement('div');
  portalHost.id = PORTAL_ID;
  portalHost.setAttribute('data-ccv-owned', '1');
  portalHost.setAttribute('data-no-translate', 'true');
  portalHost.setAttribute('translate', 'no');
  portalHost.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2147483640;';
  const portalShadow = portalHost.attachShadow({ mode: 'open' });

  const portalStyleEl = document.createElement('style');
  portalStyleEl.textContent = PORTAL_CSS;
  portalShadow.appendChild(portalStyleEl);

  const popEl = document.createElement('div');
  popEl.className = 'pop';
  popEl.hidden = true;
  portalShadow.appendChild(popEl);

  const toastEl = document.createElement('div');
  toastEl.className = 'toast';
  toastEl.hidden = true;
  portalShadow.appendChild(toastEl);

  function t(key) {
    const lang = state.prefs?.lang === 'en' ? 'en' : 'zh-CN';
    return (I18N[lang] && I18N[lang][key]) || I18N['zh-CN'][key] || key;
  }

  function sendRpc(payload) {
    try {
      const fn = window[BINDING];
      if (typeof fn === 'function') fn(JSON.stringify(payload));
    } catch {}
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function measureTopTitlebarGeometry() {
    const vw = window.innerWidth || 1280;
    let barHeight = 36;
    let leftStop = 320;
    const fileMenu = document.getElementById('application-menu-trigger-file-menu');
    if (fileMenu) {
      const menuGroup = fileMenu.parentElement;
      const topRow = menuGroup?.parentElement;
      if (topRow) {
        const tr = topRow.getBoundingClientRect();
        if (tr.height >= 26 && tr.height <= 48) barHeight = Math.round(tr.height);
      }
      if (menuGroup) {
        const mr = menuGroup.getBoundingClientRect();
        if (mr.right > 0) leftStop = Math.round(mr.right) + 16;
      }
    }

    // Reserve clearance on the right for native Windows caption buttons AND Codex-Prism dock icon
    let rightClearance = /Mac/i.test(navigator.platform || '') ? 14 : 146;
    try {
      const wco = navigator.windowControlsOverlay?.getTitlebarAreaRect?.();
      if (wco && wco.width > 0) {
        const overlayRight = Math.max(0, Math.round(vw - (wco.x + wco.width)));
        if (overlayRight > 0) rightClearance = Math.max(rightClearance, overlayRight + 8);
      }
    } catch {}

    // Detect Codex-Prism dock trigger or any other small fixed widget already sitting in the top-right titlebar band
    const prismHost = document.getElementById('codex-prism-dock-host');
    if (prismHost) {
      const pr = prismHost.getBoundingClientRect();
      if (pr.width > 0 && pr.height > 0 && pr.top <= barHeight && pr.left > vw * 0.5) {
        rightClearance = Math.max(rightClearance, Math.round(vw - pr.left) + 12);
      }
    }

    return { vw, barHeight, leftStop, rightClearance };
  }

  function computeResponsiveTier() {
    const vw = window.innerWidth || 1280;
    const placement = state.prefs?.placement === 'toolbar' ? 'toolbar' : 'titlebar';
    let avail = vw * 0.45;
    if (placement === 'titlebar') {
      const g = measureTopTitlebarGeometry();
      // Keep at least 120px of unobstructed draggable titlebar space between menus and our capsules
      avail = Math.max(0, g.vw - g.rightClearance - g.leftStop - 120);
    } else if (currentToolbar) {
      const tr = currentToolbar.getBoundingClientRect();
      const titleBtn = Array.from(currentToolbar.querySelectorAll('button')).find((b) => !b.closest('#' + HOST_ID) && b.getBoundingClientRect().left < tr.left + tr.width * 0.5);
      const rightStart = titleBtn ? titleBtn.getBoundingClientRect().right : tr.left + 260;
      const rightCtrlW = 240;
      avail = Math.max(0, tr.right - rightCtrlW - rightStart);
    }
    let tier = 'full';
    if (avail < 220 || vw < 760) tier = 'minimal';
    else if (avail < 360 || vw < 980) tier = 'compact';
    else if (avail < 460 || vw < 1140) tier = 'medium';
    if (host.getAttribute('data-tier') !== tier) host.setAttribute('data-tier', tier);
  }

  function avoidForeignFixedOverlays() {
    if (destroyed || host.getAttribute('data-floating') === '1') {
      host.style.marginRight = '';
      return;
    }
    host.style.marginRight = '4px';
    const hr = host.getBoundingClientRect();
    if (hr.width <= 0 || hr.height <= 0) return;

    // Sample points along our bar's right half via elementsFromPoint to detect any overlapping fixed/absolute overlay
    const midY = hr.top + hr.height / 2;
    const seen = new Set();
    let extraMargin = 0;
    const checkBox = (br) => {
      if (!br || br.width < 24 || br.width > 420 || br.height < 14 || br.height > 64) return;
      const yOverlap = Math.min(hr.bottom, br.bottom) - Math.max(hr.top, br.top);
      const xOverlap = Math.min(hr.right, br.right) - Math.max(hr.left, br.left);
      if (yOverlap > 4 && xOverlap > 2) {
        const needed = Math.ceil(hr.right - br.left) + 8;
        if (needed > extraMargin && needed < 420) extraMargin = needed;
      }
    };

    // Fast O(1) sample along our bar via elementsFromPoint (zero full-DOM traversal)
    const sampleXs = [hr.right - 12, hr.right - 56, hr.right - 110, hr.right - 168, hr.right - 224];
    for (const sx of sampleXs) {
      if (sx < hr.left) continue;
      const stack = document.elementsFromPoint ? document.elementsFromPoint(sx, midY) : [];
      for (const el of stack) {
        if (!el || seen.has(el)) continue;
        seen.add(el);
        if (el === host || el === portalHost || el.closest?.('#' + HOST_ID) || el.closest?.('#' + PORTAL_ID)) continue;
        if (currentToolbar && (el === currentToolbar || el.contains(host))) continue;
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.position === 'absolute') {
          checkBox(el.getBoundingClientRect());
        }
      }
    }

    if (extraMargin > 0) {
      host.style.marginRight = (4 + extraMargin) + 'px';
    }
  }

  function ensureMounted() {
    if (destroyed) return;
    const theme = detectTheme();
    if (host.getAttribute('data-theme') !== theme) host.setAttribute('data-theme', theme);
    if (portalHost.getAttribute('data-theme') !== theme) portalHost.setAttribute('data-theme', theme);

    if (portalHost.parentElement !== document.body && document.body) {
      document.body.appendChild(portalHost);
    }

    const placement = state.prefs?.placement === 'toolbar' ? 'toolbar' : 'titlebar';
    if (placement === 'titlebar') {
      currentToolbar = null;
      if (toolbarRO) { try { toolbarRO.disconnect(); } catch {} toolbarRO = null; }
      host.removeAttribute('data-floating');
      host.setAttribute('data-placement', 'titlebar');
      host.style.marginRight = '';
      const g = measureTopTitlebarGeometry();
      host.style.right = g.rightClearance + 'px';
      host.style.height = g.barHeight + 'px';
      if (host.parentElement !== document.body && document.body) {
        document.body.appendChild(host);
      }
      computeResponsiveTier();
      return;
    }

    host.removeAttribute('data-placement');
    host.style.right = '';
    host.style.height = '';
    const found = findToolbarRightGroup();
    if (found) {
      host.removeAttribute('data-floating');
      if (host.parentElement !== found.container) {
        found.container.insertBefore(host, found.container.firstChild);
      }
      if (currentToolbar !== found.toolbar) {
        if (toolbarRO) { try { toolbarRO.disconnect(); } catch {} }
        currentToolbar = found.toolbar;
        if (typeof ResizeObserver === 'function') {
          toolbarRO = new ResizeObserver(() => {
            avoidForeignFixedOverlays();
            computeResponsiveTier();
          });
          toolbarRO.observe(currentToolbar);
        }
      }
      avoidForeignFixedOverlays();
    } else {
      currentToolbar = null;
      host.style.marginRight = '';
      host.setAttribute('data-floating', '1');
      if (host.parentElement !== document.body && document.body) {
        document.body.appendChild(host);
      }
    }
    computeResponsiveTier();
  }

  function syncActiveContext(force = false) {
    if (destroyed) return;
    const tid = detectActiveThreadId();
    const vis = document.visibilityState !== 'hidden';
    if (force || tid !== lastReportedThread || vis !== lastReportedVis) {
      lastReportedThread = tid;
      lastReportedVis = vis;
      sendRpc({ type: 'contextUpdate', threadId: tid, visible: vis });
    }
  }

  function positionPopover() {
    if (!activeTab || popEl.hidden) return;
    const r = barEl.getBoundingClientRect();
    const popW = Math.min(410, window.innerWidth - 24);
    let left = r.right - popW;
    if (left < 12) left = 12;
    if (left + popW > window.innerWidth - 12) left = window.innerWidth - popW - 12;
    const top = Math.min(window.innerHeight - 160, Math.max(40, r.bottom + 8));
    popEl.style.left = Math.round(left) + 'px';
    popEl.style.top = Math.round(top) + 'px';
  }

  function renderBar() {
    const p = state.prefs || {};
    const lang = p.lang === 'en' ? 'en' : 'zh-CN';
    host.setAttribute('data-compact', p.compactMode ? '1' : '0');

    const rl = state.rateLimits;
    const wins = rl?.windows || [];
    const showUsed = p.quotaDisplay === 'used';

    // 1. Quota capsule
    let quotaHtml = '';
    let quotaTip = t('quota');
    if (wins.length > 0) {
      quotaHtml = wins.slice(0, 2).map((w) => {
        const val = showUsed ? w.usedPercent : w.remainingPercent;
        const col = quotaColor(w.remainingPercent);
        return ringSvg(val, col) + '<span class="lbl">' + esc(w.label) + '</span><span class="val">' + Math.round(val) + '%</span>';
      }).join('<span style="opacity:.35;margin:0 1px">·</span>');
      if (rl?.stale) quotaHtml += '<span class="stale-dot" title="' + esc(t('stale')) + '"></span>';
      quotaTip = wins.slice(0, 2).map((w) => {
        const remStr = w.resetsAtMs ? ' · ' + t('resetsIn') + ' ' + fmtDurationMs(w.resetsAtMs - Date.now(), lang) : '';
        return w.label + ': ' + t('remaining') + ' ' + Math.round(w.remainingPercent) + '%' + remStr;
      }).join(' | ');
    } else {
      quotaHtml = ringSvg(0, 'var(--ccv-muted)') + '<span class="lbl">' + esc(t('quota')) + '</span><span class="val">—</span>';
    }

    // 2. Context capsule
    const th = state.thread;
    const ctx = th?.context;
    const ctxPct = ctx?.usedPercent;
    const ctxColorVal = th?.compactedPendingSample ? 'var(--ccv-ok)' : ctxColor(ctxPct);
    const ctxLabel = th?.compactedPendingSample
      ? '<span class="val" style="color:var(--ccv-ok)">' + esc(p.lang === 'en' ? 'Compacted' : '已压缩') + '</span>'
      : '<span class="val">' + (Number.isFinite(ctxPct) ? Math.round(ctxPct) + '%' : '—') + '</span>';
    const ctxHtml = ringSvg(Number.isFinite(ctxPct) ? ctxPct : 0, ctxColorVal) + ctxLabel;
    const ctxTip = ctx
      ? t('ctxTitle') + ': ' + (Number.isFinite(ctxPct) ? ctxPct.toFixed(1) + '%' : '—') + ' (' + fmtTokens(ctx.usedTokens) + ' / ' + fmtTokens(ctx.maxTokens) + ')'
      : t('ctxTitle');

    // 3. Speed & Cache capsule
    const sp = th?.speed;
    const rateVal = sp?.latestEstTokPerSec ?? sp?.avgEstTokPerSec;
    const cacheVal = sp?.latestCacheHitRate ?? sp?.avgCacheHitRate;
    let speedText = '—';
    if (Number.isFinite(rateVal)) {
      speedText = '~' + rateVal.toFixed(0) + ' tok/s';
    } else if (Number.isFinite(cacheVal)) {
      speedText = Math.round(cacheVal * 100) + '%';
    }
    const speedHtml = '<span class="pulse-dot" data-live="' + (th?.isRunning ? '1' : '0') + '"></span><span class="val mono">' + esc(speedText) + '</span>';
    const speedTip = t('speedTitle') + (Number.isFinite(cacheVal) ? ' · ' + t('cacheShort') + ' ' + Math.round(cacheVal * 100) + '%' : '') + ' · ' + t('estNote');

    // 4. Usage overview capsule
    const lifetime = state.usage?.lifetimeTokens || state.localHistory?.totalLocalTokens || 0;
    const usageHtml = '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2.5 13V8.5M6.2 13V5.5M9.8 13V7M13.5 13V3" stroke-linecap="round"/></svg><span class="val mono">' + (lifetime > 0 ? esc(fmtTokens(lifetime)) : '—') + '</span>';
    const usageTip = t('usageTitle') + (state.localHistory?.todayTokens ? ' · ' + t('today') + ' ' + fmtTokens(state.localHistory.todayTokens) : '');

    // 5. CLI capsule
    const cliHtml = '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 4.5L6.5 8L3 11.5M8.2 11.5H13" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="cli-txt val">' + esc(t('cli')) + '</span>';

    const items = [
      { k: 'quota', show: p.showQuota !== false, html: quotaHtml, tip: quotaTip },
      { k: 'context', show: p.showContext !== false, html: ctxHtml, tip: ctxTip },
      { k: 'speed', show: p.showSpeed !== false, html: speedHtml, tip: speedTip },
      { k: 'usage', show: p.showUsage !== false, html: usageHtml, tip: usageTip },
      { k: 'cli', show: p.showCli !== false, html: cliHtml, tip: t('openCliTip') }
    ];

    let out = '';
    let firstVisible = true;
    for (const it of items) {
      if (it.show && !firstVisible) {
        out += '<span class="sep" data-k="' + it.k + '"></span>';
      }
      if (it.show) firstVisible = false;
      out += '<button type="button" class="pill" data-k="' + it.k + '" data-open="' + (activeTab === it.k ? '1' : '0') + '" title="' + esc(it.tip) + '"' + (it.show ? '' : ' hidden') + '>' + it.html + '</button>';
    }
    barEl.innerHTML = out;
  }

  function renderQuotaWindowCard(w, showUsed, lang, bucketTag) {
    const displayPct = showUsed ? w.usedPercent : w.remainingPercent;
    const barColor = quotaColor(w.remainingPercent);
    const barGrad = w.remainingPercent <= 15
      ? 'linear-gradient(90deg, #f87171, #ef4444)'
      : w.remainingPercent <= 35
        ? 'linear-gradient(90deg, #fbbf24, #f59e0b)'
        : 'linear-gradient(90deg, #34d399, #10b981)';
    const remainMs = w.resetsAtMs ? w.resetsAtMs - Date.now() : null;
    const resetStr = remainMs != null ? fmtDurationMs(remainMs, lang) : '—';
    const resetClock = w.resetsAtMs ? fmtResetClock(w.resetsAtMs, lang) : '';

    let paceTone = 'ok';
    let paceText = t('paceSafe');
    let paceBadge = '';
    let elapsedPct = null;
    let timeRemainPct = null;
    let timeBarPct = null;
    let ratioVal = null;
    let deltaPillHtml = '';
    let bannerHtml = '';

    if (w.windowMins && w.resetsAtMs && remainMs > 0) {
      const totalMs = w.windowMins * 60000;
      const elapsedFrac = Math.max(0.005, Math.min(1, 1 - remainMs / totalMs));
      elapsedPct = Math.round(elapsedFrac * 100);
      timeRemainPct = Math.max(0, Math.min(100, 100 - elapsedPct));
      timeBarPct = showUsed ? elapsedPct : timeRemainPct;
      const usedFrac = w.usedPercent / 100;
      ratioVal = usedFrac / elapsedFrac;

      const hasStablePace = elapsedFrac >= 0.03;
      const ratioTag = hasStablePace && ratioVal > 0 ? ' · ' + (ratioVal >= 10 ? '>9.9×' : ratioVal.toFixed(2) + '×') : '';

      if (w.remainingPercent <= 10 || (hasStablePace && ratioVal > 1.35)) {
        paceTone = 'danger';
        paceText = t('paceHot');
      } else if (hasStablePace && ratioVal > 1.05) {
        paceTone = 'warn';
        paceText = t('paceTight');
      } else if (hasStablePace && ratioVal >= 0.75) {
        paceTone = 'accent';
        paceText = t('paceSteady');
      } else {
        paceTone = 'ok';
        paceText = t('paceSafe');
      }

      paceBadge = '<span class="pace-pill ' + paceTone + '"><i class="pace-dot"></i>' + esc(paceText + ratioTag) + '</span>';

      // Surplus vs deficit: remaining quota % minus remaining time %
      const deltaPct = Math.round(w.remainingPercent - timeRemainPct);
      let deltaLabel = t('onTrack');
      let deltaTone = 'accent';
      if (deltaPct >= 3) {
        deltaLabel = t('surplus') + ' +' + deltaPct + '%';
        deltaTone = 'ok';
      } else if (deltaPct <= -3) {
        deltaLabel = (deltaPct <= -15 || w.remainingPercent <= 15 ? t('paceHot') : t('paceTight')) + ' ' + deltaPct + '%';
        deltaTone = deltaPct <= -15 || w.remainingPercent <= 15 ? 'danger' : 'warn';
      }
      deltaPillHtml = '<span class="delta-pill ' + deltaTone + '">' + esc(deltaLabel) + '</span>';

      // Compute safe remaining budget rate
      const remainHours = Math.max(0.1, remainMs / 3600000);
      let budgetStr = '0%';
      if (w.remainingPercent > 0) {
        if (w.windowMins >= 2880) {
          const perDay = w.remainingPercent / Math.max(0.2, remainHours / 24);
          budgetStr = '≤' + (perDay >= 10 ? Math.round(perDay) : perDay.toFixed(1)) + '%' + t('perDay');
        } else {
          const perHour = w.remainingPercent / remainHours;
          budgetStr = '≤' + (perHour >= 10 ? Math.round(perHour) : perHour.toFixed(1)) + '%' + t('perHour');
        }
      }

      // Build Antigravity-style tinted forecast callout banner
      const elapsedMs = totalMs * elapsedFrac;
      const burnPctPerMs = w.usedPercent > 0 && elapsedMs > 60000 ? w.usedPercent / elapsedMs : 0;
      const estExhaustMs = burnPctPerMs > 0 && w.remainingPercent > 0 ? w.remainingPercent / burnPctPerMs : Infinity;
      const projEndRemain = Math.max(0, Math.min(100, Math.round(100 - ratioVal * 100)));

      let msgLeft = '';
      let msgRight = '';
      if (w.remainingPercent <= 0) {
        msgLeft = t('exhausted');
        msgRight = t('resetsIn') + ' ' + resetStr;
      } else if (hasStablePace && ratioVal > 1.05 && Number.isFinite(estExhaustMs) && estExhaustMs < remainMs) {
        msgLeft = t('estExhaust') + ' ~' + fmtDurationMs(estExhaustMs, lang);
        msgRight = t('budgetRate') + ' ' + budgetStr;
      } else if (hasStablePace) {
        msgLeft = t('projRemain') + ' ~' + projEndRemain + '%';
        msgRight = t('availRate') + ' ' + budgetStr;
      } else {
        msgLeft = t('paceSafe');
        msgRight = t('availRate') + ' ' + budgetStr;
      }

      bannerHtml = '<div class="pace-banner ' + paceTone + '">' +
        '<span class="pace-b-main"><i class="pace-dot"></i>' + esc(msgLeft) + '</span>' +
        '<span class="pace-b-sub mono">' + esc(msgRight) + '</span>' +
      '</div>';
    }

    const winDesc = bucketTag ? esc(bucketTag) + ' · ' + esc(w.label) : esc(w.label);
    const timeBarColor = paceTone === 'danger'
      ? 'rgba(220, 38, 38, 0.42)'
      : paceTone === 'warn'
        ? 'rgba(217, 119, 6, 0.44)'
        : 'rgba(100, 116, 139, 0.48)';
    const timeTrackHtml = timeBarPct != null
      ? '<div class="time-track-wrap" title="' + esc(t('timeBarTip') + ': ' + (showUsed ? t('timeElapsed') + ' ' + elapsedPct + '%' : t('timeLeft') + ' ' + timeRemainPct + '%')) + '">' +
          '<div class="time-track"><i style="width:' + timeBarPct + '%;background:' + timeBarColor + '"></i></div>' +
          '<span class="time-needle" style="left:' + timeBarPct + '%"></span>' +
        '</div>' +
        '<div class="dual-meta">' +
          '<span class="dual-time-lbl"><i class="time-swatch" style="background:' + timeBarColor + '"></i>' + esc(showUsed ? t('timeElapsed') + ' ' + elapsedPct + '%' : t('timeLeft') + ' ' + timeRemainPct + '%') + ' · ' + esc(showUsed ? t('timeLeft') + ' ' + timeRemainPct + '%' : t('winElapsed') + ' ' + elapsedPct + '%') + '</span>' +
          deltaPillHtml +
        '</div>'
      : '';
    const altPctLabel = showUsed ? t('remaining') + ' ' + w.remainingPercent + '%' : t('used') + ' ' + w.usedPercent + '%';

    return '<div class="card">' +
      '<div class="row"><span class="title">' + winDesc + '</span>' + paceBadge + '</div>' +
      '<div class="row">' +
        '<div style="display:flex;align-items:baseline;gap:6px">' +
          '<span class="big" style="color:' + barColor + '">' + displayPct.toFixed(0) + '%</span>' +
          '<span class="subtle" style="font-weight:600">' + esc(showUsed ? t('used') : t('remaining')) + ' · ' + esc(altPctLabel) + '</span>' +
        '</div>' +
        '<div class="reset-meta">' +
          '<span class="muted">' + esc(t('resetsIn')) + ' <b style="color:var(--ccv-fg)">' + esc(resetStr) + '</b></span>' +
          (resetClock ? '<span class="subtle mono">' + esc(resetClock) + '</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="dual-bars">' +
        '<div class="meter-wrap" title="' + esc(t('quotaBarTip') + ': ' + displayPct.toFixed(0) + '%') + '"><div class="meter meter-seg"><i style="width:' + Math.max(0, Math.min(100, displayPct)) + '%;background:' + barGrad + '"></i></div></div>' +
        timeTrackHtml +
      '</div>' +
      bannerHtml +
    '</div>';
  }

  function renderQuotaTab() {
    const rl = state.rateLimits;
    const lang = state.prefs?.lang === 'en' ? 'en' : 'zh-CN';
    const showUsed = state.prefs?.quotaDisplay === 'used';
    const wins = rl?.windows || [];
    const planLabel = rl?.planType ? rl.planType.toUpperCase() : '';

    let html = '<div class="section-head"><span class="title">' + esc(t('quota')) + (planLabel ? ' · ' + esc(planLabel) : '') + '</span><div class="head-acts">';
    if (rl && rl.ordinaryUsageAllowed === false) {
      html += '<span class="badge danger">' + esc(t('limited')) + '</span>';
    }
    html += '<span class="badge ' + (rl?.stale ? 'warn' : 'ok') + '">' + esc(rl?.stale ? t('stale') : t('live')) + '</span></div></div>';

    // Cockpit quick-glance strip (click any tile to jump to its detailed tab)
    const th = state.thread;
    const ctxPct = th?.context?.usedPercent;
    const rateVal = th?.speed?.latestEstTokPerSec ?? th?.speed?.avgEstTokPerSec;
    const cacheVal = th?.speed?.latestCacheHitRate ?? th?.speed?.avgCacheHitRate ?? state.localHistory?.overallCacheHitRate;
    const todayTok = state.localHistory?.todayTokens;
    html += '<div class="quick-strip">' +
      '<button type="button" class="q-tile" data-jump="context"><span class="q-tile-l">' + esc(t('context')) + '</span><span class="q-tile-v" style="color:' + ctxColor(ctxPct) + '">' + (Number.isFinite(ctxPct) ? Math.round(ctxPct) + '%' : '—') + '</span></button>' +
      '<button type="button" class="q-tile" data-jump="speed"><span class="q-tile-l">' + esc(t('speed')) + '</span><span class="q-tile-v">' + (Number.isFinite(rateVal) ? '~' + Math.round(rateVal) + ' t/s' : '—') + '</span></button>' +
      '<button type="button" class="q-tile" data-jump="speed"><span class="q-tile-l">' + esc(t('cacheShort')) + '</span><span class="q-tile-v" style="color:var(--ccv-ok)">' + (Number.isFinite(cacheVal) ? Math.round(cacheVal * 100) + '%' : '—') + '</span></button>' +
      '<button type="button" class="q-tile" data-jump="usage"><span class="q-tile-l">' + esc(t('todayShort')) + '</span><span class="q-tile-v">' + (todayTok > 0 ? esc(fmtTokens(todayTok)) : '—') + '</span></button>' +
      '</div>';

    if (!wins.length) {
      html += '<div class="card"><div class="muted">' + esc(rl?.error || t('noQuota')) + '</div></div>';
    } else {
      for (const w of wins) {
        html += renderQuotaWindowCard(w, showUsed, lang, '');
      }
    }

    // Render any additional non-primary buckets if server returns multiple limit buckets
    const extraBuckets = Array.isArray(rl?.buckets) ? rl.buckets.slice(1).filter((b) => Array.isArray(b.windows) && b.windows.length > 0) : [];
    if (extraBuckets.length > 0) {
      for (const b of extraBuckets.slice(0, 2)) {
        const bName = b.limitName || b.limitId || t('extraBuckets');
        for (const bw of b.windows.slice(0, 2)) {
          html += renderQuotaWindowCard(bw, showUsed, lang, bName);
        }
      }
    }

    if ((rl?.credits && (rl.credits.hasCredits || rl.credits.unlimited)) || (rl?.resetCreditsCount > 0)) {
      html += '<div class="card">';
      if (rl?.credits && (rl.credits.hasCredits || rl.credits.unlimited)) {
        html += '<div class="row"><span class="muted">' + esc(t('credits')) + '</span><span class="val mono">' +
          esc(rl.credits.unlimited ? 'Unlimited' : (rl.credits.balance || '0')) + '</span></div>';
      }
      if (rl?.resetCreditsCount > 0) {
        html += '<div class="row"><span class="muted">' + esc(t('resetCredits')) + '</span><span class="val mono">' + rl.resetCreditsCount + '</span></div>';
      }
      html += '</div>';
    }

    html += '<div class="row subtle"><span>' + esc(t('source')) + ': ' + esc(rl?.source || '—') + '</span><span>' + esc(t('updatedAt')) + ' ' + esc(fmtTimeAgo(rl?.fetchedAt, lang)) + '</span></div>';
    return html;
  }

  function renderContextTab() {
    const th = state.thread;
    const cwdShort = th?.workspaceName || shortCwdName(th?.cwd);
    let html = '<div class="section-head"><span class="title">' + esc(t('ctxTitle')) + '</span><div class="head-acts">';
    if (th?.model) {
      html += '<span class="badge accent">' + esc(th.model) + (th.effort ? ' · ' + esc(th.effort) : '') + '</span>';
    }
    html += '</div></div>';

    if (!th || !th.matched) {
      html += '<div class="card"><div class="muted">' + esc(t('noThread')) + '</div></div>';
      return html;
    }

    if (!th.context) {
      html += '<div class="card"><div class="muted">' + esc(t('noCtx')) + '</div></div>';
      return html;
    }

    const c = th.context;
    const lt = c.lastTurn || {};
    const col = ctxColor(c.usedPercent);
    const remTok = c.remainingTokens != null ? c.remainingTokens : (c.maxTokens && c.usedTokens != null ? Math.max(0, c.maxTokens - c.usedTokens) : null);

    html += '<div class="card">';
    if (th.compactedPendingSample) {
      html += '<div class="badge ok" style="align-self:flex-start">' + esc(t('compactedWait')) + '</div>';
    }
    html += '<div class="row">' +
      '<span class="big" style="color:' + col + '">' + (c.usedPercent != null ? c.usedPercent.toFixed(1) + '%' : '—') + '</span>' +
      '<div class="reset-meta">' +
        '<span class="mono muted">' + esc(fmtTokens(c.usedTokens)) + ' / ' + esc(fmtTokens(c.maxTokens)) + '</span>' +
        (remTok != null ? '<span class="subtle mono">' + esc(t('ctxLeft')) + ' ' + esc(fmtTokens(remTok)) + '</span>' : '') +
      '</div>' +
    '</div>';

    // Non-overlapping 4-slice composition of last turn
    const denom = Math.max(1, (lt.cachedInputTokens || 0) + (lt.uncachedInputTokens || 0) + (lt.visibleOutputTokens || 0) + (lt.reasoningTokens || 0));
    const pCached = ((lt.cachedInputTokens || 0) / denom) * 100;
    const pUncached = ((lt.uncachedInputTokens || 0) / denom) * 100;
    const pVisOut = ((lt.visibleOutputTokens || 0) / denom) * 100;
    const pReason = ((lt.reasoningTokens || 0) / denom) * 100;

    html += '<div class="meter">' +
      '<i style="width:' + pCached.toFixed(2) + '%;background:var(--ccv-ok)"></i>' +
      '<i style="width:' + pUncached.toFixed(2) + '%;background:var(--ccv-accent)"></i>' +
      '<i style="width:' + pVisOut.toFixed(2) + '%;background:var(--ccv-violet)"></i>' +
      '<i style="width:' + pReason.toFixed(2) + '%;background:var(--ccv-warn)"></i>' +
      '</div>';

    const pctFmt = (p) => (p >= 1 || p === 0 ? Math.round(p) + '%' : '<1%');
    html += '<div class="legend">' +
      '<div class="leg-item"><span class="leg-l"><i class="dot" style="background:var(--ccv-ok)"></i>' + esc(t('cachedIn')) + '</span><span class="mono">' + esc(fmtTokens(lt.cachedInputTokens)) + ' <span class="subtle">' + pctFmt(pCached) + '</span></span></div>' +
      '<div class="leg-item"><span class="leg-l"><i class="dot" style="background:var(--ccv-accent)"></i>' + esc(t('uncachedIn')) + '</span><span class="mono">' + esc(fmtTokens(lt.uncachedInputTokens)) + ' <span class="subtle">' + pctFmt(pUncached) + '</span></span></div>' +
      '<div class="leg-item"><span class="leg-l"><i class="dot" style="background:var(--ccv-violet)"></i>' + esc(t('visibleOut')) + '</span><span class="mono">' + esc(fmtTokens(lt.visibleOutputTokens)) + ' <span class="subtle">' + pctFmt(pVisOut) + '</span></span></div>' +
      '<div class="leg-item"><span class="leg-l"><i class="dot" style="background:var(--ccv-warn)"></i>' + esc(t('reasoningOut')) + '</span><span class="mono">' + esc(fmtTokens(lt.reasoningTokens)) + ' <span class="subtle">' + pctFmt(pReason) + '</span></span></div>' +
      '</div></div>';

    // Session cumulative totals vs context window (clearly distinguished!)
    const tot = th.sessionTotals;
    const lastHit = lt.cacheHitRate != null ? (lt.cacheHitRate * 100).toFixed(1) + '%' : '—';
    const sessUsd = tot?.totalTokens > 0 ? fmtUsd(estimateApiCost(tot.totalTokens, th.model, tot.cacheHitRate ?? 0.85, tot)) : '';
    const costTip = esc(t('costEstTip'));
    html += '<div class="kpi-grid">' +
      '<div class="kpi"><div class="row"><span class="kpi-l">' + esc(t('sessionTotal')) + '</span>' + (sessUsd ? '<span class="price-tag" title="' + costTip + '">' + esc(sessUsd) + '</span>' : '') + '</div><span class="kpi-v mono">' + esc(fmtTokens(tot?.totalTokens)) + '</span></div>' +
      '<div class="kpi"><span class="kpi-l">' + esc(t('latestCache')) + '</span><span class="kpi-v mono" style="color:var(--ccv-ok)">' + esc(lastHit) + '</span></div>' +
      '<div class="kpi"><span class="kpi-l">' + esc(t('compactions')) + '</span><span class="kpi-v mono">' + (th.compactionCount || 0) + ' ' + esc(t('times')) + '</span></div>' +
      '<div class="kpi"><span class="kpi-l">' + esc(th.subagents?.count > 0 ? t('subagents') + ' (' + th.subagents.count + ')' : t('sessionOut')) + '</span><span class="kpi-v mono">' + esc(fmtTokens(th.subagents?.count > 0 ? th.subagents.totalTokens : tot?.outputTokens)) + '</span></div>' +
      '</div>';

    if (cwdShort || state.activeThreadId) {
      const tidShort = state.activeThreadId ? state.activeThreadId.slice(0, 8) + '…' : '—';
      html += '<div class="row subtle"><span>' + (cwdShort ? esc(cwdShort) : '') + '</span><span class="mono">#' + esc(tidShort) + '</span></div>';
    }
    return html;
  }

  function renderSpeedTab() {
    const th = state.thread;
    const sp = th?.speed;
    let html = '<div class="section-head"><span class="title">' + esc(t('speedTitle')) + '</span><div class="head-acts">';
    if (sp?.latestDurationSec != null) {
      html += '<span class="badge">' + esc(t('lastDuration') + ' ' + fmtSecShort(sp.latestDurationSec)) + '</span>';
    }
    html += '<span class="badge warn">~EST</span></div></div>';
    html += '<div class="subtle">' + esc(t('estNote')) + '</div>';

    if (!th || !th.matched || !sp) {
      html += '<div class="card"><div class="muted">' + esc(t('noTurns')) + '</div></div>';
      return html;
    }

    html += '<div class="kpi-grid">' +
      '<div class="kpi"><span class="kpi-l">' + esc(t('latestRate')) + '</span><span class="kpi-v mono">' + (sp.latestEstTokPerSec != null ? '~' + sp.latestEstTokPerSec + ' t/s' : '—') + '</span></div>' +
      '<div class="kpi"><span class="kpi-l">' + esc(t('avgRate')) + '</span><span class="kpi-v mono">' + (sp.avgEstTokPerSec != null ? '~' + sp.avgEstTokPerSec + ' t/s' : '—') + '</span></div>' +
      '<div class="kpi"><span class="kpi-l">' + esc(t('latestCache')) + '</span><span class="kpi-v mono" style="color:var(--ccv-ok)">' + (sp.latestCacheHitRate != null ? (sp.latestCacheHitRate * 100).toFixed(1) + '%' : '—') + '</span></div>' +
      '<div class="kpi"><span class="kpi-l">' + esc(t('avgCache')) + '</span><span class="kpi-v mono">' + (sp.avgCacheHitRate != null ? (sp.avgCacheHitRate * 100).toFixed(1) + '%' : '—') + '</span></div>' +
      '</div>';

    const rawTurns = (sp.recentTurns || []).slice(-8);
    const rateTurns = rawTurns.filter((tr) => Number.isFinite(tr.estTokPerSec));
    if (rateTurns.length >= 2) {
      const maxRate = Math.max(1, ...rateTurns.map((tr) => tr.estTokPerSec));
      html += '<div class="card"><div class="row"><span class="muted">' + esc(t('speedTrend')) + '</span><span class="subtle mono">max ~' + maxRate.toFixed(0) + ' t/s</span></div><div class="spark">';
      for (const tr of rateTurns) {
        const hPct = Math.max(12, Math.round((tr.estTokPerSec / maxRate) * 100));
        const col = tr.estTokPerSec >= (sp.avgEstTokPerSec || 0) ? 'var(--ccv-ok)' : 'var(--ccv-accent)';
        html += '<div class="spark-bar" style="height:' + hPct + '%;background:' + col + '" title="~' + tr.estTokPerSec + ' t/s · ' + fmtTokens(tr.outputTokens) + ' out' + (tr.durationSec ? ' · ' + tr.durationSec + 's' : '') + '"></div>';
      }
      html += '</div></div>';
    }

    const turns = rawTurns.slice(-6).reverse();
    if (turns.length > 0) {
      html += '<div class="title" style="font-size:11.5px;margin-top:2px">' + esc(t('recentTurns')) + '</div><div class="turns-list">';
      for (const tr of turns) {
        const dt = new Date(tr.atMs);
        const hm = String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
        const rateStr = tr.estTokPerSec != null ? '~' + tr.estTokPerSec + ' t/s' : (tr.durationSec != null ? tr.durationSec + 's' : '—');
        const cacheStr = tr.cacheHitRate != null ? Math.round(tr.cacheHitRate * 100) + '%' : '—';
        const outDetail = fmtTokens(tr.outputTokens) + ' out' + (tr.durationSec ? ' · ' + tr.durationSec + 's' : '');
        html += '<div class="turn-row">' +
          '<span class="subtle mono">' + hm + '</span>' +
          '<span class="mono">' + esc(outDetail) + '</span>' +
          '<span class="mono" style="text-align:right">' + esc(rateStr) + '</span>' +
          '<span class="mono" style="text-align:right;color:var(--ccv-ok)">' + esc(cacheStr) + '</span>' +
          '</div>';
      }
      html += '</div>';
    } else {
      html += '<div class="card"><div class="muted">' + esc(t('noTurns')) + '</div></div>';
    }
    return html;
  }

  function renderUsageTab() {
    const u = state.usage;
    const h = state.localHistory;
    const cacheRate = h?.overallCacheHitRate ?? 0.85;
    const primaryModel = h?.topModels?.[0]?.name || state.thread?.model || '';
    const totalTok = u?.lifetimeTokens || h?.totalLocalTokens || 0;
    const todayTok = h?.todayTokens ?? 0;
    const peakTok = u?.peakDailyTokens || 0;
    const totalUsd = totalTok > 0 ? fmtUsd(estimateApiCost(totalTok, primaryModel, cacheRate, null)) : '';
    const todayUsd = todayTok > 0 ? fmtUsd(estimateApiCost(todayTok, primaryModel, cacheRate, null)) : '';
    const peakUsd = peakTok > 0 ? fmtUsd(estimateApiCost(peakTok, primaryModel, cacheRate, null)) : '';
    const costTip = esc(t('costEstTip'));

    let html = '<div class="section-head"><span class="title">' + esc(t('usageTitle')) + '</span><span class="badge accent">' + esc(u?.source || 'local') + '</span></div>';

    html += '<div class="kpi-grid">' +
      '<div class="kpi"><div class="row"><span class="kpi-l">' + esc(t('lifetime')) + '</span>' + (totalUsd ? '<span class="price-tag" title="' + costTip + '">' + esc(totalUsd) + '</span>' : '') + '</div><span class="kpi-v mono">' + esc(fmtTokens(totalTok)) + '</span></div>' +
      '<div class="kpi"><div class="row"><span class="kpi-l">' + esc(t('today')) + '</span>' + (todayUsd ? '<span class="price-tag" title="' + costTip + '">' + esc(todayUsd) + '</span>' : '') + '</div><span class="kpi-v mono">' + esc(fmtTokens(todayTok)) + '</span></div>' +
      '<div class="kpi"><div class="row"><span class="kpi-l">' + esc(t('peakDay')) + '</span>' + (peakUsd ? '<span class="price-tag" title="' + costTip + '">' + esc(peakUsd) + '</span>' : '') + '</div><span class="kpi-v mono">' + esc(fmtTokens(peakTok)) + '</span></div>' +
      '<div class="kpi"><span class="kpi-l">' + esc(t('streak')) + '</span><span class="kpi-v mono">' + (u?.currentStreakDays || 0) + ' ' + esc(t('days')) + '</span></div>' +
      '</div>';

    // Secondary insight strip (longest streak, global cache hit rate, sessions/longest turn)
    const bestStreak = u?.longestStreakDays ? u.longestStreakDays + ' ' + t('days') : '—';
    const globalCache = h?.overallCacheHitRate != null ? (h.overallCacheHitRate * 100).toFixed(1) + '%' : '—';
    const thirdLabel = u?.longestRunningTurnSec > 0 ? t('longestTurn') : t('sessions');
    const thirdVal = u?.longestRunningTurnSec > 0 ? fmtSecShort(u.longestRunningTurnSec) : (h?.sessionCount != null ? String(h.sessionCount) : '—');
    html += '<div class="mini-strip">' +
      '<div class="mini-stat"><span class="mini-stat-l">' + esc(t('longestStreak')) + '</span><span class="mini-stat-v">' + esc(bestStreak) + '</span></div>' +
      '<div class="mini-stat"><span class="mini-stat-l">' + esc(t('globalCache')) + '</span><span class="mini-stat-v" style="color:var(--ccv-ok)">' + esc(globalCache) + '</span></div>' +
      '<div class="mini-stat"><span class="mini-stat-l">' + esc(thirdLabel) + '</span><span class="mini-stat-v">' + esc(thirdVal) + '</span></div>' +
      '</div>';

    // Merge official dailyUsageBuckets + local daily breakdown for 16-week (112-day) heatmap
    const dayMap = new Map();
    if (Array.isArray(h?.daily)) {
      for (const d of h.daily) dayMap.set(d.date, Math.max(dayMap.get(d.date) || 0, d.tokens || 0));
    }
    if (Array.isArray(u?.daily)) {
      for (const d of u.daily) dayMap.set(d.date, Math.max(dayMap.get(d.date) || 0, d.tokens || 0));
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // Align end to Saturday so columns are Sun..Sat (16 weeks)
    const endDay = new Date(today);
    const totalDays = 16 * 7;
    const startDay = new Date(endDay);
    startDay.setDate(endDay.getDate() - (totalDays - 1));

    const lang = state.prefs?.lang === 'en' ? 'en' : 'zh-CN';
    const wkZh = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const wkEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const vals = [];
    const cells = [];
    let sum16w = 0;
    let selectedCell = null;
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(startDay);
      d.setDate(startDay.getDate() + i);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const wk = lang === 'en' ? wkEn[d.getDay()] : wkZh[d.getDay()];
      const v = dayMap.get(key) || 0;
      if (v > 0) { vals.push(v); sum16w += v; }
      const item = { key, wk, v };
      if (selectedHeatDate === key) selectedCell = item;
      cells.push(item);
    }
    const maxV = vals.length ? Math.max(...vals) : 0;
    const avgActive = vals.length ? sum16w / vals.length : 0;

    html += '<div class="card heat-wrap"><div class="row"><span class="muted" style="font-weight:700">' + esc(t('heatmap')) + '</span><span class="subtle mono" style="font-weight:600">' + esc(t('activeDays')) + ' ' + vals.length + '/' + totalDays + (avgActive > 0 ? ' · ' + esc(t('dailyAvg')) + ' ' + esc(fmtTokens(avgActive)) : '') + '</span></div><div class="heat-grid">';
    for (let col = 0; col < 16; col++) {
      html += '<div class="heat-col">';
      for (let row = 0; row < 7; row++) {
        const c = cells[col * 7 + row];
        let lv = 0;
        if (c.v > 0 && maxV > 0) {
          const r = c.v / maxV;
          lv = r >= 0.72 ? 4 : r >= 0.42 ? 3 : r >= 0.16 ? 2 : 1;
        }
        const isSel = selectedHeatDate === c.key ? ' data-sel="1"' : '';
        html += '<div class="heat-cell" data-lv="' + lv + '" data-date="' + esc(c.key) + '" data-wk="' + esc(c.wk) + '" data-tokens="' + c.v + '"' + isSel + '></div>';
      }
      html += '</div>';
    }
    html += '</div><div class="heat-tip" hidden></div>';
    if (selectedCell) {
      const info = formatHeatDayText(selectedCell.key, selectedCell.wk, selectedCell.v);
      html += '<div class="heat-detail">' + renderHeatDetailHtml(info) + '</div>';
    } else {
      html += '<div class="heat-detail"><span class="subtle">' + esc(lang === 'en' ? 'Click or hover a day for tokens & API est.' : '点击或悬停查看当日用量与 API 折算') + '</span></div>';
    }
    html += '<div class="heat-foot"><span>' + esc(cells[0].key.slice(5)) + '</span>' +
      '<span class="heat-scale">' + esc(t('less')) +
      '<i style="background:var(--ccv-track)"></i>' +
      '<i style="background:rgba(16,185,129,.28)"></i>' +
      '<i style="background:rgba(16,185,129,.50)"></i>' +
      '<i style="background:rgba(16,185,129,.74)"></i>' +
      '<i style="background:#10b981"></i>' + esc(t('more')) + '</span></div></div>';

    // Top models
    const models = (h?.topModels || []).slice(0, 4);
    if (models.length) {
      const mMax = Math.max(1, models[0].tokens);
      const mSum = Math.max(1, h?.totalLocalTokens || models.reduce((a, x) => a + x.tokens, 0));
      html += '<div class="card"><span class="muted" style="font-weight:700">' + esc(t('topModels')) + '</span><div class="rank-list">';
      for (const m of models) {
        const share = Math.round((m.tokens / mSum) * 100);
        const mUsd = fmtUsd(estimateApiCost(m.tokens, m.name, cacheRate, null));
        html += '<div class="rank-item"><div class="row"><span class="rank-name">' + esc(m.name) + '</span><span class="mono rank-val">' + esc(fmtTokens(m.tokens)) + ' <span class="subtle">' + share + '%</span> <span class="price-tag" title="' + costTip + '">' + esc(mUsd) + '</span></span></div>' +
          '<div class="rank-bar"><i style="width:' + Math.max(4, Math.round((m.tokens / mMax) * 100)) + '%"></i></div></div>';
      }
      html += '</div></div>';
    }

    // Top workspaces
    const projects = (h?.topProjects || []).slice(0, 4);
    if (projects.length) {
      const pMax = Math.max(1, projects[0].tokens);
      html += '<div class="card"><span class="muted" style="font-weight:700">' + esc(t('topProjects')) + '</span><div class="rank-list">';
      for (const pr of projects) {
        const pUsd = fmtUsd(estimateApiCost(pr.tokens, primaryModel, cacheRate, null));
        html += '<div class="rank-item"><div class="row"><span class="rank-name">' + esc(pr.name) + '</span><span class="mono rank-val">' + esc(fmtTokens(pr.tokens)) + ' <span class="price-tag" title="' + costTip + '">' + esc(pUsd) + '</span></span></div>' +
          '<div class="rank-bar"><i style="width:' + Math.max(4, Math.round((pr.tokens / pMax) * 100)) + '%;background:var(--ccv-violet)"></i></div></div>';
      }
      html += '</div></div>';
    }
    return html;
  }

  function renderSettingsTab() {
    const p = state.prefs || {};
    let html = '<div class="section-head"><span class="title">' + esc(t('settingsTitle')) + '</span><span class="badge">v0.1.0 Beta</span></div>';

    html += '<div class="card">' +
      '<div class="set-row"><span>' + esc(t('language')) + '</span><div class="seg">' +
      '<button type="button" data-pref="lang" data-val="zh-CN" data-on="' + (p.lang !== 'en' ? '1' : '0') + '">中文</button>' +
      '<button type="button" data-pref="lang" data-val="en" data-on="' + (p.lang === 'en' ? '1' : '0') + '">EN</button>' +
      '</div></div>' +
      '<div class="set-row"><span>' + esc(t('placement')) + '</span><div class="seg">' +
      '<button type="button" data-pref="placement" data-val="titlebar" data-on="' + (p.placement !== 'toolbar' ? '1' : '0') + '">' + esc(t('placeTop')) + '</button>' +
      '<button type="button" data-pref="placement" data-val="toolbar" data-on="' + (p.placement === 'toolbar' ? '1' : '0') + '">' + esc(t('placeBar')) + '</button>' +
      '</div></div>' +
      '<div class="set-row"><span>' + esc(t('quotaMode')) + '</span><div class="seg">' +
      '<button type="button" data-pref="quotaDisplay" data-val="remaining" data-on="' + (p.quotaDisplay !== 'used' ? '1' : '0') + '">' + esc(t('modeRemain')) + '</button>' +
      '<button type="button" data-pref="quotaDisplay" data-val="used" data-on="' + (p.quotaDisplay === 'used' ? '1' : '0') + '">' + esc(t('modeUsed')) + '</button>' +
      '</div></div>' +
      '<label class="chk"><span>' + esc(t('compactMode')) + '</span><input type="checkbox" data-toggle="compactMode"' + (p.compactMode ? ' checked' : '') + '></label>' +
      '</div>';

    html += '<div class="card"><span class="muted">' + esc(t('visiblePills')) + '</span>' +
      '<label class="chk"><span>' + esc(t('quota')) + '</span><input type="checkbox" data-toggle="showQuota"' + (p.showQuota !== false ? ' checked' : '') + '></label>' +
      '<label class="chk"><span>' + esc(t('context')) + '</span><input type="checkbox" data-toggle="showContext"' + (p.showContext !== false ? ' checked' : '') + '></label>' +
      '<label class="chk"><span>' + esc(t('speed')) + '</span><input type="checkbox" data-toggle="showSpeed"' + (p.showSpeed !== false ? ' checked' : '') + '></label>' +
      '<label class="chk"><span>' + esc(t('usage')) + '</span><input type="checkbox" data-toggle="showUsage"' + (p.showUsage !== false ? ' checked' : '') + '></label>' +
      '<label class="chk"><span>' + esc(t('cli')) + '</span><input type="checkbox" data-toggle="showCli"' + (p.showCli !== false ? ' checked' : '') + '></label>' +
      '</div>';

    const tidShort = state.activeThreadId ? state.activeThreadId.slice(0, 8) + '…' : '—';
    html += '<div class="row subtle"><span>Thread: ' + esc(tidShort) + '</span><span>Zero-ASAR · CDP</span></div>';
    return html;
  }

  function renderPopover() {
    if (!activeTab) {
      popEl.hidden = true;
      return;
    }
    popEl.hidden = false;
    const tabs = ['quota', 'context', 'speed', 'usage', 'settings'];
    let head = '<div class="pop-head"><div class="tabs">';
    for (const k of tabs) {
      head += '<button type="button" class="tab" data-tab="' + k + '" data-active="' + (activeTab === k ? '1' : '0') + '">' + esc(t(k)) + '</button>';
    }
    head += '</div><div class="head-acts">' +
      '<button type="button" class="icon-btn" data-act="refresh" title="' + esc(t('refresh')) + '">' +
      '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7M13.5 2.5v2.6h-2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</button></div></div>';

    let body = '<div class="pop-body">';
    if (activeTab === 'quota') body += renderQuotaTab();
    else if (activeTab === 'context') body += renderContextTab();
    else if (activeTab === 'speed') body += renderSpeedTab();
    else if (activeTab === 'usage') body += renderUsageTab();
    else if (activeTab === 'settings') body += renderSettingsTab();
    body += '</div>';

    popEl.innerHTML = head + body;
    positionPopover();
  }

  function renderAll() {
    if (destroyed) return;
    renderBar();
    renderPopover();
  }

  // Event delegation inside Shadow DOM
  barEl.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button.pill');
    if (!btn) return;
    ev.stopPropagation();
    const k = btn.getAttribute('data-k');
    if (k === 'cli') {
      sendRpc({ type: 'openCli', threadId: state.activeThreadId });
      return;
    }
    activeTab = activeTab === k ? null : k;
    if (activeTab === 'usage') sendRpc({ type: 'refreshUsage' });
    renderAll();
  });

  function formatHeatDayText(dateStr, wkStr, tokNum) {
    const lang = state.prefs?.lang === 'en' ? 'en' : 'zh-CN';
    const n = Number(tokNum) || 0;
    const cacheRate = state.localHistory?.overallCacheHitRate ?? 0.85;
    const topModel = state.localHistory?.topModels?.[0]?.name || state.thread?.model || '';
    const usd = n > 0 ? estimateApiCost(n, topModel, cacheRate, null) : 0;
    const usdStr = n > 0 ? fmtUsd(usd) : '';
    const shortDate = dateStr.length >= 10 ? dateStr.slice(5) : dateStr;
    return {
      label: dateStr + (wkStr ? ' ' + wkStr : ''),
      shortLabel: shortDate + (wkStr ? ' ' + wkStr : ''),
      tokStr: n > 0 ? fmtTokens(n) : (lang === 'en' ? '0' : '0'),
      usdStr,
      hasVal: n > 0
    };
  }

  function renderHeatDetailHtml(info) {
    return '<span class="mono" style="font-weight:700">' + esc(info.label) + '</span>' +
      '<span class="mono" style="display:inline-flex;align-items:center;gap:6px">' +
        '<b style="color:' + (info.hasVal ? 'var(--ccv-ok)' : 'var(--ccv-subtle)') + '">' + esc(info.tokStr) + '</b>' +
        (info.usdStr ? '<span class="price-tag" title="' + esc(t('costEstTip')) + '">' + esc(info.usdStr) + '</span>' : '') +
      '</span>';
  }

  function showHeatTooltip(cellEl) {
    const wrap = cellEl.closest('.heat-wrap');
    if (!wrap) return;
    const tip = wrap.querySelector('.heat-tip');
    const detail = wrap.querySelector('.heat-detail');
    const info = formatHeatDayText(cellEl.getAttribute('data-date') || '', cellEl.getAttribute('data-wk') || '', cellEl.getAttribute('data-tokens'));
    if (detail) {
      detail.innerHTML = renderHeatDetailHtml(info);
    }
    if (tip) {
      tip.innerHTML = '<span>' + esc(info.shortLabel) + '</span> · <b style="color:' + (info.hasVal ? 'var(--ccv-ok)' : 'var(--ccv-muted)') + '">' + esc(info.tokStr) + '</b>' + (info.usdStr ? ' · <b style="color:var(--ccv-warn)">' + esc(info.usdStr) + '</b>' : '');
      tip.hidden = false;
      const wr = wrap.getBoundingClientRect();
      const cr = cellEl.getBoundingClientRect();
      const tr = tip.getBoundingClientRect();
      let left = (cr.left - wr.left) + (cr.width / 2) - (tr.width / 2);
      left = Math.max(6, Math.min(wr.width - tr.width - 6, left));
      let top = (cr.top - wr.top) - tr.height - 6;
      if (top < 4) top = (cr.bottom - wr.top) + 6;
      tip.style.left = Math.round(left) + 'px';
      tip.style.top = Math.round(top) + 'px';
    }
  }

  function restoreHeatDetail(wrap) {
    if (!wrap) return;
    const tip = wrap.querySelector('.heat-tip');
    if (tip) tip.hidden = true;
    const detail = wrap.querySelector('.heat-detail');
    if (!detail) return;
    const sel = selectedHeatDate ? wrap.querySelector('.heat-cell[data-date="' + selectedHeatDate + '"]') : null;
    if (sel) {
      const info = formatHeatDayText(sel.getAttribute('data-date') || '', sel.getAttribute('data-wk') || '', sel.getAttribute('data-tokens'));
      detail.innerHTML = renderHeatDetailHtml(info);
    } else {
      const lang = state.prefs?.lang === 'en' ? 'en' : 'zh-CN';
      detail.innerHTML = '<span class="subtle">' + esc(lang === 'en' ? 'Click or hover a day for tokens & API est.' : '点击或悬停查看当日用量与 API 折算') + '</span>';
    }
  }

  popEl.addEventListener('pointerover', (ev) => {
    const cell = ev.target.closest('.heat-cell');
    if (cell) showHeatTooltip(cell);
  });

  popEl.addEventListener('pointerout', (ev) => {
    const fromCell = ev.target.closest('.heat-cell');
    if (!fromCell) return;
    const toCell = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest('.heat-cell') : null;
    if (!toCell) restoreHeatDetail(fromCell.closest('.heat-wrap'));
  });

  popEl.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const heatCell = ev.target.closest('.heat-cell');
    if (heatCell) {
      const dKey = heatCell.getAttribute('data-date');
      selectedHeatDate = selectedHeatDate === dKey ? null : dKey;
      const wrap = heatCell.closest('.heat-wrap');
      if (wrap) {
        wrap.querySelectorAll('.heat-cell[data-sel="1"]').forEach((el) => el.removeAttribute('data-sel'));
        if (selectedHeatDate) {
          heatCell.setAttribute('data-sel', '1');
          showHeatTooltip(heatCell);
        } else {
          restoreHeatDetail(wrap);
        }
      }
      return;
    }
    const jumpBtn = ev.target.closest('button[data-jump]');
    if (jumpBtn) {
      activeTab = jumpBtn.getAttribute('data-jump');
      if (activeTab === 'usage') sendRpc({ type: 'refreshUsage' });
      renderAll();
      return;
    }
    const tabBtn = ev.target.closest('button.tab');
    if (tabBtn) {
      activeTab = tabBtn.getAttribute('data-tab');
      if (activeTab === 'usage') sendRpc({ type: 'refreshUsage' });
      renderAll();
      return;
    }
    const actBtn = ev.target.closest('button[data-act="refresh"]');
    if (actBtn) {
      sendRpc({ type: 'refreshAll', threadId: state.activeThreadId });
      showToast(t('refreshing'));
      return;
    }
    const prefBtn = ev.target.closest('button[data-pref]');
    if (prefBtn) {
      const k = prefBtn.getAttribute('data-pref');
      const v = prefBtn.getAttribute('data-val');
      state.prefs = { ...state.prefs, [k]: v };
      sendRpc({ type: 'setPrefs', prefs: { [k]: v } });
      renderAll();
    }
  });

  popEl.addEventListener('change', (ev) => {
    const inp = ev.target.closest('input[data-toggle]');
    if (!inp) return;
    const k = inp.getAttribute('data-toggle');
    const v = Boolean(inp.checked);
    state.prefs = { ...state.prefs, [k]: v };
    sendRpc({ type: 'setPrefs', prefs: { [k]: v } });
    renderAll();
  });

  function onDocPointerDown(ev) {
    if (!activeTab) return;
    const path = ev.composedPath ? ev.composedPath() : [];
    if (path.includes(host) || path.includes(portalHost)) return;
    activeTab = null;
    renderAll();
  }

  function onDocKeyDown(ev) {
    if (ev.key === 'Escape' && activeTab) {
      activeTab = null;
      renderAll();
    }
  }

  function onWinResize() {
    if (state.prefs?.placement !== 'toolbar') ensureMounted();
    else computeResponsiveTier();
    positionPopover();
  }

  function onVisChange() {
    syncActiveContext(true);
  }

  document.addEventListener('pointerdown', onDocPointerDown, true);
  document.addEventListener('keydown', onDocKeyDown, true);
  window.addEventListener('resize', onWinResize, { passive: true });
  document.addEventListener('visibilitychange', onVisChange);

  // Throttled MutationObserver (strictly ignores mutations inside our own host to prevent loops)
  if (typeof MutationObserver === 'function') {
    domObserver = new MutationObserver((mutations) => {
      if (destroyed) return;
      let relevant = false;
      for (const m of mutations) {
        if (m.target && (m.target === host || m.target === portalHost || (m.target.closest && (m.target.closest('#' + HOST_ID) || m.target.closest('#' + PORTAL_ID))))) continue;
        relevant = true;
        break;
      }
      if (!relevant) return;
      if (mountTimer) return;
      mountTimer = setTimeout(() => {
        mountTimer = null;
        ensureMounted();
        syncActiveContext(false);
      }, 260);
    });
    domObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-theme', 'class', 'style', 'data-app-action-sidebar-thread-active']
    });
  }

  // Lightweight 15s tick for countdown freshness while popover is open
  tickTimer = setInterval(() => {
    if (destroyed || document.visibilityState === 'hidden') return;
    ensureMounted();
    syncActiveContext(false);
    if (activeTab === 'quota') renderPopover();
  }, 15000);

  ensureMounted();
  renderAll();
  syncActiveContext(true);

  window[GLOBAL_KEY] = {
    version: '0.1.0-beta.1',
    applyState(next) {
      if (destroyed || !next || typeof next !== 'object') return;
      state = { ...state, ...next };
      ensureMounted();
      renderAll();
    },
    notifyToast(kind) {
      if (destroyed) return;
      if (kind === 'cli-ok') showToast(t('cliOk'));
      else if (kind === 'cli-fail') showToast(t('cliFail'));
    },
    getDebugInfo() {
      return {
        mounted: host.isConnected,
        floating: host.getAttribute('data-floating') === '1',
        theme: host.getAttribute('data-theme'),
        tier: host.getAttribute('data-tier'),
        activeThreadId: state.activeThreadId,
        rect: barEl.getBoundingClientRect()
      };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(mountTimer);
      clearTimeout(toastTimer);
      clearInterval(tickTimer);
      if (domObserver) { try { domObserver.disconnect(); } catch {} domObserver = null; }
      if (toolbarRO) { try { toolbarRO.disconnect(); } catch {} toolbarRO = null; }
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      document.removeEventListener('keydown', onDocKeyDown, true);
      window.removeEventListener('resize', onWinResize);
      document.removeEventListener('visibilitychange', onVisChange);
      try { host.remove(); } catch {}
      try { portalHost.remove(); } catch {}
      try { delete window[GLOBAL_KEY]; } catch {}
    }
  };
})();`;
}
