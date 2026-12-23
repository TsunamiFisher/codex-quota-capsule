#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { APP_VERSION, RUNTIME_GLOBAL_KEY, getRuntimePaths } from '../src/config.mjs';
import { CodexContextViewerDaemon } from '../src/daemon.mjs';
import { CdpSession, discoverCdpCandidates, isTargetCodexPage, listLocalCdpPages, parsePort } from '../src/cdp-client.mjs';
import { installEntrypoints, launchCodexDesktop, uninstallEntrypoints } from '../src/launcher.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseArgs(argv) {
  const cmd = argv[0] || 'status';
  let port = null;
  const flags = new Set();
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--port' && argv[i + 1]) {
      port = parsePort(argv[++i]);
    } else if (argv[i].startsWith('--port=')) {
      port = parsePort(argv[i].slice('--port='.length));
    } else if (argv[i].startsWith('--')) {
      flags.add(argv[i]);
    }
  }
  return { cmd, port, flags };
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readExistingPid() {
  const { pidFile } = getRuntimePaths();
  try {
    const pid = Number(fs.readFileSync(pidFile, 'utf8').trim());
    return isPidAlive(pid) ? pid : null;
  } catch {
    return null;
  }
}

async function detachDirectly(explicitPort) {
  const candidates = discoverCdpCandidates(explicitPort);
  if (candidates.length === 0) return 0;
  let detached = 0;
  for (const found of candidates) {
    const targets = (await listLocalCdpPages(found.port)).filter(isTargetCodexPage);
    for (const t of targets) {
      const s = new CdpSession(t.webSocketDebuggerUrl);
      try {
        await s.connect(3000);
        await s.send('Runtime.evaluate', {
          expression: `window[${JSON.stringify(RUNTIME_GLOBAL_KEY)}]?.destroy?.()`,
          silent: true,
        });
        detached += 1;
      } catch {} finally {
        s.close();
      }
    }
  }
  return detached;
}

async function stopDaemonAndDetach(paths, port) {
  const pid = readExistingPid();
  if (pid) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {}
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && isPidAlive(pid)) {
      await new Promise((r) => setTimeout(r, 150));
    }
    if (isPidAlive(pid)) {
      try { process.kill(pid, 'SIGKILL'); } catch {}
    }
  }
  const cleaned = await detachDirectly(port);
  try { fs.unlinkSync(paths.pidFile); } catch {}
  return { pid, cleaned };
}

async function startDetachedDaemon(paths, port) {
  const args = [__filename, 'daemon'];
  if (port) args.push('--port', String(port));
  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    cwd: path.resolve(__dirname, '..'),
  });
  child.unref();

  const deadline = Date.now() + 6000;
  let state = null;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 400));
    try {
      const s = JSON.parse(fs.readFileSync(paths.stateFile, 'utf8'));
      if (s.pid === child.pid) {
        state = s;
        if (s.attachedWindows > 0) break;
      }
    } catch {}
  }
  return { child, state };
}

async function main() {
  const { cmd, port, flags } = parseArgs(process.argv.slice(2));
  const paths = getRuntimePaths();

  if (cmd === 'launch') {
    const launchRes = await launchCodexDesktop({ port });
    if (!launchRes.ok) {
      console.error(JSON.stringify(launchRes, null, 2));
      process.exitCode = 1;
      return;
    }
    const existing = readExistingPid();
    let daemonInfo = { alreadyRunning: Boolean(existing), pid: existing || null };
    if (!existing) {
      const { child, state } = await startDetachedDaemon(paths, launchRes.port);
      daemonInfo = {
        alreadyRunning: false,
        pid: child.pid,
        status: state?.status || 'starting',
        attachedWindows: state?.attachedWindows ?? 0,
      };
    }
    console.log(JSON.stringify({ ok: true, codex: launchRes, daemon: daemonInfo }, null, 2));
    return;
  }

  if (cmd === 'install') {
    const desktop = flags.has('--desktop') ? true : flags.has('--no-desktop') ? false : null;
    const startup = !flags.has('--no-startup');
    const entry = installEntrypoints({ desktop, startup });
    const existing = readExistingPid();
    let daemonInfo = { alreadyRunning: Boolean(existing), pid: existing || null };
    if (!existing && !flags.has('--no-start')) {
      const { child, state } = await startDetachedDaemon(paths, port);
      daemonInfo = {
        alreadyRunning: false,
        pid: child.pid,
        status: state?.status || 'starting',
        attachedWindows: state?.attachedWindows ?? 0,
      };
    }
    console.log(JSON.stringify({ ok: true, ...entry, daemon: daemonInfo }, null, 2));
    return;
  }

  if (cmd === 'uninstall') {
    const purge = flags.has('--purge');
    const stopped = await stopDaemonAndDetach(paths, port);
    const cleaned = uninstallEntrypoints({ purge });
    console.log(JSON.stringify({ ok: true, stopped, ...cleaned }, null, 2));
    return;
  }

  if (cmd === 'daemon') {
    const daemon = new CodexContextViewerDaemon({ port });
    const shutdown = async () => {
      await daemon.stop();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    process.on('uncaughtException', (err) => {
      daemon.log(`[fatal] uncaughtException: ${err?.stack || err}`);
    });
    process.on('unhandledRejection', (err) => {
      daemon.log(`[fatal] unhandledRejection: ${err?.stack || err}`);
    });
    await daemon.start();
    return;
  }

  if (cmd === 'start') {
    const existing = readExistingPid();
    if (existing) {
      console.log(`Codex Quota Capsule is already running (pid=${existing}).`);
      return;
    }
    const { child, state } = await startDetachedDaemon(paths, port);
    console.log(
      JSON.stringify(
        {
          started: true,
          version: APP_VERSION,
          pid: child.pid,
          status: state?.status || 'starting',
          port: state?.port ?? port ?? null,
          attachedWindows: state?.attachedWindows ?? 0,
          runtimeDir: paths.dir,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'restart') {
    const stopped = await stopDaemonAndDetach(paths, port);
    const { child, state } = await startDetachedDaemon(paths, port);
    console.log(
      JSON.stringify(
        {
          restarted: true,
          previousPid: stopped.pid || null,
          version: APP_VERSION,
          pid: child.pid,
          status: state?.status || 'starting',
          port: state?.port ?? port ?? null,
          attachedWindows: state?.attachedWindows ?? 0,
          runtimeDir: paths.dir,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'stop') {
    const { pid, cleaned } = await stopDaemonAndDetach(paths, port);
    console.log(`Stopped Codex Quota Capsule (wasPid=${pid || 'none'}, detachedWindows=${cleaned}).`);
    return;
  }

  if (cmd === 'detach') {
    const cleaned = await detachDirectly(port);
    console.log(`Detached UI from ${cleaned} Codex window(s).`);
    return;
  }

  if (cmd === 'status') {
    const pid = readExistingPid();
    let state = null;
    try { state = JSON.parse(fs.readFileSync(paths.stateFile, 'utf8')); } catch {}
    console.log(
      JSON.stringify(
        {
          version: APP_VERSION,
          running: Boolean(pid),
          pid,
          state,
          runtimeDir: paths.dir,
        },
        null,
        2
      )
    );
    return;
  }

  console.log(`Codex Quota Capsule v${APP_VERSION}

Usage:
  node bin/codex-context-viewer.mjs install [--desktop|--no-desktop] [--no-startup] [--no-start]
  node bin/codex-context-viewer.mjs launch [--port <cdpPort>]
  node bin/codex-context-viewer.mjs start [--port <cdpPort>]
  node bin/codex-context-viewer.mjs restart [--port <cdpPort>]
  node bin/codex-context-viewer.mjs daemon [--port <cdpPort>]
  node bin/codex-context-viewer.mjs status
  node bin/codex-context-viewer.mjs detach [--port <cdpPort>]
  node bin/codex-context-viewer.mjs stop
  node bin/codex-context-viewer.mjs uninstall [--purge]
`);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
