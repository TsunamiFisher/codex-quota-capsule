import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getPrismStatePath, getRuntimePaths } from './config.mjs';
import { isTargetCodexPage, listLocalCdpPages, parsePort } from './cdp-client.mjs';

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(__filename), '..');
const CLI_ENTRY = path.join(REPO_ROOT, 'bin', 'codex-context-viewer.mjs');

/**
 * Quotes a single Windows CreateProcessW / CommandLineToArgvW argument safely.
 */
export function quoteWindowsArg(arg) {
  const s = String(arg ?? '');
  if (s.length > 0 && !/[\s"]/.test(s)) return s;
  let out = '"';
  let backslashes = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\') {
      backslashes += 1;
    } else if (ch === '"') {
      out += '\\'.repeat(backslashes * 2 + 1) + '"';
      backslashes = 0;
    } else {
      if (backslashes > 0) {
        out += '\\'.repeat(backslashes);
        backslashes = 0;
      }
      out += ch;
    }
  }
  if (backslashes > 0) out += '\\'.repeat(backslashes * 2);
  out += '"';
  return out;
}

/**
 * Builds a Windows CommandLine string suitable for CreateProcessW / Win32_Process.Create.
 */
export function buildWindowsCommandLine(executable, args = []) {
  const exe = String(executable ?? '').replace(/"/g, '');
  const parts = [`"${exe}"`, ...args.map((a) => quoteWindowsArg(a))];
  return parts.join(' ');
}

/**
 * Spawns a detached background/GUI process that survives parent terminal Job Object teardown
 * on Windows (e.g. when launched by AI coding assistants), falling back to standard detached spawn.
 */
export function spawnDetachedProcess(executable, args = [], { cwd = undefined, windowsHide = true } = {}) {
  const hasCustomEnvOverride = Boolean(
    process.env.CCV_DATA_DIR || process.env.CODEX_BIN || process.env.CODEX_DESKTOP_BIN
  );

  if (process.platform === 'win32' && !hasCustomEnvOverride) {
    try {
      const cmdLine = buildWindowsCommandLine(executable, args);
      const psScript = [
        '$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]$env:CCV_DETACH_SHOW }',
        '$a = @{ CommandLine = $env:CCV_DETACH_CMD; ProcessStartupInformation = $si }',
        'if ($env:CCV_DETACH_CWD) { $a.CurrentDirectory = $env:CCV_DETACH_CWD }',
        '$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments $a',
        'Write-Output "$($r.ReturnValue):$($r.ProcessId)"',
      ].join('; ');
      const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
        encoding: 'utf8',
        timeout: 5000,
        windowsHide: true,
        env: {
          ...process.env,
          CCV_DETACH_CMD: cmdLine,
          CCV_DETACH_CWD: cwd || '',
          CCV_DETACH_SHOW: windowsHide ? '0' : '1',
        },
      }).trim();
      const match = out.match(/(?:^|\r?\n)0:(\d+)$/);
      if (match) {
        const pid = Number(match[1]);
        if (Number.isInteger(pid) && pid > 0) {
          return { pid, mode: 'win32-cim' };
        }
      }
    } catch {}
  }

  const child = spawn(executable, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide,
    ...(cwd ? { cwd } : {}),
  });
  child.unref();
  return { pid: child.pid ?? null, mode: 'spawn' };
}

/**
 * Finds an available ephemeral TCP port strictly bound to 127.0.0.1.
 */
export function findFreeLoopbackPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => {
        if (port >= 1024 && port <= 65535) resolve(port);
        else reject(new Error('Unable to allocate loopback port'));
      });
    });
  });
}

/**
 * Locates the installed OpenAI Codex Desktop GUI executable without hardcoding user paths.
 */
export function resolveCodexDesktopBinary() {
  if (process.env.CODEX_DESKTOP_BIN && fs.existsSync(process.env.CODEX_DESKTOP_BIN)) {
    return { exe: process.env.CODEX_DESKTOP_BIN, icon: process.env.CODEX_DESKTOP_BIN, source: 'env' };
  }

  if (process.platform === 'win32') {
    // 1. Official Microsoft Store MSIX package (OpenAI.Codex)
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
        const chatgptExe = path.join(installLoc, 'app', 'ChatGPT.exe');
        const codexExe = path.join(installLoc, 'app', 'Codex.exe');
        const exe = fs.existsSync(chatgptExe) ? chatgptExe : fs.existsSync(codexExe) ? codexExe : null;
        const icon = fs.existsSync(codexExe) ? codexExe : exe;
        if (exe) return { exe, icon, source: 'msix' };
      }
    } catch {}

    // 2. Non-Store Windows install fallbacks
    const localPrograms = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Programs');
    const candidates = [
      path.join(localPrograms, 'Codex', 'Codex.exe'),
      path.join(localPrograms, 'OpenAI Codex', 'Codex.exe'),
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Codex', 'Codex.exe'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return { exe: c, icon: c, source: 'standalone' };
    }
    return null;
  }

  if (process.platform === 'darwin') {
    const candidates = [
      '/Applications/Codex.app/Contents/MacOS/Codex',
      '/Applications/Codex.app/Contents/MacOS/ChatGPT',
      path.join(os.homedir(), 'Applications', 'Codex.app', 'Contents', 'MacOS', 'Codex'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return { exe: c, icon: c, source: 'app-bundle' };
    }
    return null;
  }

  // Linux
  const candidates = ['/usr/bin/codex-desktop', '/opt/Codex/codex', '/usr/lib/codex/codex'];
  for (const c of candidates) {
    if (fs.existsSync(c)) return { exe: c, icon: c, source: 'linux' };
  }
  return null;
}

export function writeLauncherCdpState(port, pid = null) {
  const { cdpFile } = getRuntimePaths();
  const payload = {
    port,
    pid,
    host: '127.0.0.1',
    startedAt: new Date().toISOString(),
  };
  const tmp = `${cdpFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmp, cdpFile);
}

/**
 * Probes whether a local CDP port is currently serving a Codex Desktop renderer page.
 */
export async function isCodexCdpReachable(port) {
  const valid = parsePort(port);
  if (!valid) return false;
  const pages = await listLocalCdpPages(valid);
  return pages.some(isTargetCodexPage);
}

/**
 * Checks if Codex Desktop already has an active loopback CDP endpoint (explicit, own launcher, or Codex-Prism).
 */
export async function findActiveReachablePort(explicitPort = null) {
  const candidates = [];
  const pDirect = parsePort(explicitPort ?? process.env.CCV_CDP_PORT);
  if (pDirect) candidates.push({ port: pDirect, source: 'explicit' });

  try {
    const own = JSON.parse(fs.readFileSync(getRuntimePaths().cdpFile, 'utf8'));
    const pOwn = parsePort(own?.port);
    if (pOwn) candidates.push({ port: pOwn, source: 'ccv-launcher' });
  } catch {}

  try {
    const prism = JSON.parse(fs.readFileSync(getPrismStatePath(), 'utf8'));
    const pPrism = parsePort(prism?.port);
    if (pPrism) candidates.push({ port: pPrism, source: 'codex-prism' });
  } catch {}

  const seen = new Set();
  for (const c of candidates) {
    if (seen.has(c.port)) continue;
    seen.add(c.port);
    if (await isCodexCdpReachable(c.port)) {
      return c;
    }
  }
  return null;
}

/**
 * Launches stock Codex Desktop with a loopback-only CDP debugging port if no active
 * CDP-enabled Codex instance is already reachable.
 */
export async function launchCodexDesktop({ port = null } = {}) {
  const existing = await findActiveReachablePort(port);
  if (existing) {
    return { ok: true, reused: true, port: existing.port, source: existing.source };
  }

  const bin = resolveCodexDesktopBinary();
  if (!bin) {
    return {
      ok: false,
      reused: false,
      error: 'Codex Desktop executable not found. Set CODEX_DESKTOP_BIN or launch Codex with --remote-debugging-port=<port>.',
    };
  }

  const chosenPort = parsePort(port) || (await findFreeLoopbackPort());
  const spawned = spawnDetachedProcess(
    bin.exe,
    [`--remote-debugging-port=${chosenPort}`, '--remote-debugging-address=127.0.0.1'],
    { windowsHide: false }
  );
  writeLauncherCdpState(chosenPort, spawned.pid);

  // Wait up to 8s for Electron renderer target to appear on loopback CDP
  const deadline = Date.now() + 8000;
  let reachable = false;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 400));
    if (await isCodexCdpReachable(chosenPort)) {
      reachable = true;
      break;
    }
  }

  return {
    ok: true,
    reused: false,
    port: chosenPort,
    pid: spawned.pid,
    source: bin.source,
    reachable,
  };
}

function escapeVbsString(s) {
  return String(s).replace(/"/g, '""');
}

function createWindowsShortcut({ shortcutPath, targetPath, args = '', workingDir = '', iconPath = '', description = '' }) {
  const psLines = [
    '$ws = New-Object -ComObject WScript.Shell',
    '$sc = $ws.CreateShortcut($env:CCV_SC_PATH)',
    '$sc.TargetPath = $env:CCV_SC_TARGET',
    'if ($env:CCV_SC_ARGS) { $sc.Arguments = $env:CCV_SC_ARGS }',
    'if ($env:CCV_SC_WORKDIR) { $sc.WorkingDirectory = $env:CCV_SC_WORKDIR }',
    'if ($env:CCV_SC_ICON) { $sc.IconLocation = $env:CCV_SC_ICON }',
    'if ($env:CCV_SC_DESC) { $sc.Description = $env:CCV_SC_DESC }',
    '$sc.Save()',
  ];
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psLines.join('; ')], {
    timeout: 5000,
    windowsHide: true,
    env: {
      ...process.env,
      CCV_SC_PATH: shortcutPath,
      CCV_SC_TARGET: targetPath,
      CCV_SC_ARGS: args,
      CCV_SC_WORKDIR: workingDir,
      CCV_SC_ICON: iconPath,
      CCV_SC_DESC: description,
    },
  });
}

function getWindowsInstallPaths() {
  const { dir } = getRuntimePaths();
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const startMenu = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs');
  const startup = path.join(startMenu, 'Startup');
  const desktop = path.join(os.homedir(), 'Desktop');
  return {
    launchVbs: path.join(dir, 'launch-codex-viewer.vbs'),
    daemonVbs: path.join(dir, 'start-daemon.vbs'),
    startMenuShortcut: path.join(startMenu, 'Codex (Context Viewer).lnk'),
    desktopShortcut: path.join(desktop, 'Codex (Context Viewer).lnk'),
    startupShortcut: path.join(startup, 'Codex Context Viewer.lnk'),
  };
}

function getMacLaunchAgentPath() {
  return path.join(os.homedir(), 'Library', 'LaunchAgents', 'com.codex-context-viewer.daemon.plist');
}

function getLinuxAutostartPath() {
  const cfg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(cfg, 'autostart', 'codex-context-viewer.desktop');
}

/**
 * Installs platform shortcuts and login auto-start entries without modifying Codex binaries.
 */
export function installEntrypoints({ desktop = null, startup = true } = {}) {
  const nodeExe = process.execPath;
  const hasPrism = fs.existsSync(getPrismStatePath());
  const desktopBin = resolveCodexDesktopBinary();

  if (process.platform === 'win32') {
    const p = getWindowsInstallPaths();
    const wscript = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wscript.exe');

    const launchCmd = `"${escapeVbsString(nodeExe)}" "${escapeVbsString(CLI_ENTRY)}" launch`;
    const daemonCmd = `"${escapeVbsString(nodeExe)}" "${escapeVbsString(CLI_ENTRY)}" daemon`;
    fs.writeFileSync(
      p.launchVbs,
      `Set sh = CreateObject("WScript.Shell")\r\nsh.CurrentDirectory = "${escapeVbsString(REPO_ROOT)}"\r\nsh.Run "${escapeVbsString(launchCmd)}", 0, False\r\n`,
      'utf8'
    );
    fs.writeFileSync(
      p.daemonVbs,
      `Set sh = CreateObject("WScript.Shell")\r\nsh.CurrentDirectory = "${escapeVbsString(REPO_ROOT)}"\r\nsh.Run "${escapeVbsString(daemonCmd)}", 0, False\r\n`,
      'utf8'
    );

    const iconLoc = desktopBin?.icon ? `${desktopBin.icon},0` : '';
    const created = [p.launchVbs, p.daemonVbs];

    createWindowsShortcut({
      shortcutPath: p.startMenuShortcut,
      targetPath: wscript,
      args: `"${p.launchVbs}"`,
      workingDir: REPO_ROOT,
      iconPath: iconLoc,
      description: 'Launch OpenAI Codex Desktop with Codex Context Viewer',
    });
    created.push(p.startMenuShortcut);

    // Avoid cluttering desktop if Codex-Prism is already installed unless explicitly requested via --desktop
    const wantDesktop = desktop === null ? !hasPrism : Boolean(desktop);
    if (wantDesktop && fs.existsSync(path.dirname(p.desktopShortcut))) {
      createWindowsShortcut({
        shortcutPath: p.desktopShortcut,
        targetPath: wscript,
        args: `"${p.launchVbs}"`,
        workingDir: REPO_ROOT,
        iconPath: iconLoc,
        description: 'Launch OpenAI Codex Desktop with Codex Context Viewer',
      });
      created.push(p.desktopShortcut);
    }

    if (startup && fs.existsSync(path.dirname(p.startupShortcut))) {
      createWindowsShortcut({
        shortcutPath: p.startupShortcut,
        targetPath: wscript,
        args: `"${p.daemonVbs}"`,
        workingDir: REPO_ROOT,
        iconPath: iconLoc,
        description: 'Codex Context Viewer background daemon',
      });
      created.push(p.startupShortcut);
    }

    return {
      platform: 'win32',
      prismDetected: hasPrism,
      codexDesktopFound: Boolean(desktopBin),
      created,
    };
  }

  if (process.platform === 'darwin') {
    const plistPath = getMacLaunchAgentPath();
    if (startup) {
      fs.mkdirSync(path.dirname(plistPath), { recursive: true });
      const escXml = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.codex-context-viewer.daemon</string>
  <key>ProgramArguments</key>
  <array>
    <string>${escXml(nodeExe)}</string>
    <string>${escXml(CLI_ENTRY)}</string>
    <string>daemon</string>
  </array>
  <key>WorkingDirectory</key><string>${escXml(REPO_ROOT)}</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><false/>
</dict>
</plist>
`;
      fs.writeFileSync(plistPath, plist, 'utf8');
    }
    return {
      platform: 'darwin',
      prismDetected: hasPrism,
      codexDesktopFound: Boolean(desktopBin),
      created: startup ? [plistPath] : [],
    };
  }

  // Linux XDG autostart
  const desktopFile = getLinuxAutostartPath();
  if (startup) {
    fs.mkdirSync(path.dirname(desktopFile), { recursive: true });
    const content = `[Desktop Entry]
Type=Application
Name=Codex Context Viewer
Comment=Quota, context & telemetry bar for OpenAI Codex Desktop
Exec="${nodeExe}" "${CLI_ENTRY}" daemon
Path=${REPO_ROOT}
Terminal=false
X-GNOME-Autostart-enabled=true
`;
    fs.writeFileSync(desktopFile, content, 'utf8');
  }
  return {
    platform: process.platform,
    prismDetected: hasPrism,
    codexDesktopFound: Boolean(desktopBin),
    created: startup ? [desktopFile] : [],
  };
}

/**
 * Cleanly removes all installed shortcuts, autostart entries, and (with purge) runtime data.
 */
export function uninstallEntrypoints({ purge = false } = {}) {
  const removed = [];
  const removeIfExists = (filePath) => {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        removed.push(filePath);
      }
    } catch {}
  };

  if (process.platform === 'win32') {
    const p = getWindowsInstallPaths();
    for (const f of [p.desktopShortcut, p.startMenuShortcut, p.startupShortcut, p.launchVbs, p.daemonVbs]) {
      removeIfExists(f);
    }
  } else if (process.platform === 'darwin') {
    removeIfExists(getMacLaunchAgentPath());
  } else {
    removeIfExists(getLinuxAutostartPath());
  }

  const runtimeDir = getRuntimePaths().dir;
  if (purge && fs.existsSync(runtimeDir)) {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
    removed.push(runtimeDir);
  }
  return { removed, purged: Boolean(purge) };
}
