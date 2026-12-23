import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const APP_NAME = 'CodexContextViewer';
export const APP_VERSION = '0.1.0-beta.1';
export const HOST_DOM_ID = 'ccv-toolbar-host';
export const RUNTIME_GLOBAL_KEY = '__ccvRuntimeV1';
export const BINDING_NAME = '__ccvHostRpc';

/**
 * Runtime data directory is strictly outside the repository so local caches,
 * PID files, and user preferences are never committed to source control.
 */
export function getRuntimeDir() {
  if (process.env.CCV_DATA_DIR) {
    return path.resolve(process.env.CCV_DATA_DIR);
  }
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, APP_NAME);
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', APP_NAME);
  }
  const xdg = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(xdg, 'codex-context-viewer');
}

export function getCodexHomeDir() {
  if (process.env.CODEX_HOME) {
    return path.resolve(process.env.CODEX_HOME);
  }
  return path.join(os.homedir(), '.codex');
}

export function getPrismStatePath() {
  return path.join(os.homedir(), '.codex-prism', 'state.json');
}

export function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}

export function getRuntimePaths() {
  const dir = ensureDir(getRuntimeDir());
  return {
    dir,
    pidFile: path.join(dir, 'daemon.pid'),
    stateFile: path.join(dir, 'state.json'),
    cdpFile: path.join(dir, 'cdp.json'),
    logFile: path.join(dir, 'daemon.log'),
    prefsFile: path.join(dir, 'preferences.json'),
    historyCacheFile: path.join(dir, 'history-cache-v1.json'),
  };
}

export const DEFAULT_PREFS = Object.freeze({
  lang: 'zh-CN', // 'zh-CN' | 'en'
  placement: 'titlebar', // 'titlebar' | 'toolbar'
  quotaDisplay: 'remaining', // 'remaining' | 'used'
  showQuota: true,
  showContext: true,
  showSpeed: true,
  showUsage: true,
  showCli: true,
  compactMode: false,
});

export function loadPreferences() {
  const { prefsFile } = getRuntimePaths();
  try {
    const raw = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    if (raw && typeof raw === 'object') {
      return {
        ...DEFAULT_PREFS,
        lang: raw.lang === 'en' ? 'en' : 'zh-CN',
        placement: raw.placement === 'toolbar' ? 'toolbar' : 'titlebar',
        quotaDisplay: raw.quotaDisplay === 'used' ? 'used' : 'remaining',
        showQuota: typeof raw.showQuota === 'boolean' ? raw.showQuota : DEFAULT_PREFS.showQuota,
        showContext: typeof raw.showContext === 'boolean' ? raw.showContext : DEFAULT_PREFS.showContext,
        showSpeed: typeof raw.showSpeed === 'boolean' ? raw.showSpeed : DEFAULT_PREFS.showSpeed,
        showUsage: typeof raw.showUsage === 'boolean' ? raw.showUsage : DEFAULT_PREFS.showUsage,
        showCli: typeof raw.showCli === 'boolean' ? raw.showCli : DEFAULT_PREFS.showCli,
        compactMode: typeof raw.compactMode === 'boolean' ? raw.compactMode : DEFAULT_PREFS.compactMode,
      };
    }
  } catch {}
  return { ...DEFAULT_PREFS };
}

export function savePreferences(nextPrefs) {
  const { prefsFile } = getRuntimePaths();
  const merged = {
    ...loadPreferences(),
    ...nextPrefs,
  };
  const sanitized = {
    lang: merged.lang === 'en' ? 'en' : 'zh-CN',
    placement: merged.placement === 'toolbar' ? 'toolbar' : 'titlebar',
    quotaDisplay: merged.quotaDisplay === 'used' ? 'used' : 'remaining',
    showQuota: Boolean(merged.showQuota),
    showContext: Boolean(merged.showContext),
    showSpeed: Boolean(merged.showSpeed),
    showUsage: Boolean(merged.showUsage),
    showCli: Boolean(merged.showCli),
    compactMode: Boolean(merged.compactMode),
  };
  const tmp = `${prefsFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(sanitized, null, 2), 'utf8');
  fs.renameSync(tmp, prefsFile);
  return sanitized;
}
