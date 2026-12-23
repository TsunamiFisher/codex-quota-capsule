import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { resolveCodexExecutable } from './app-server-client.mjs';

/**
 * Validates that a workspace path is an existing local directory (blocks UNC/device paths
 * and prevents shell injection).
 */
export function sanitizeWorkingDirectory(candidateDir) {
  const fallback = os.homedir();
  if (!candidateDir || typeof candidateDir !== 'string') return fallback;
  const trimmed = candidateDir.trim();
  if (!trimmed || trimmed.startsWith('\\\\') || trimmed.startsWith('//')) return fallback;
  const resolved = path.resolve(trimmed);
  try {
    const st = fs.statSync(resolved);
    if (st.isDirectory()) return resolved;
  } catch {}
  return fallback;
}

function hasExecutableOnPath(cmd) {
  try {
    const finder = process.platform === 'win32' ? 'where.exe' : 'which';
    execFileSync(finder, [cmd], { stdio: 'ignore', timeout: 2000, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Launches a local interactive terminal in the validated workspace directory
 * running `codex` (or falling back to a shell in that directory if CLI binary is missing).
 * Uses strict argument arrays (zero shell string concatenation).
 */
export function launchCodexCli(candidateCwd) {
  const cwd = sanitizeWorkingDirectory(candidateCwd);
  const codexBin = resolveCodexExecutable();

  if (process.platform === 'win32') {
    const hasWt = hasExecutableOnPath('wt.exe');
    const shellExe = hasExecutableOnPath('pwsh.exe') ? 'pwsh.exe' : 'powershell.exe';

    if (hasWt) {
      const args = codexBin
        ? ['-d', cwd, '--title', 'Codex CLI', codexBin]
        : ['-d', cwd, '--title', 'Codex CLI', shellExe, '-NoLogo'];
      const child = spawn('wt.exe', args, { detached: true, stdio: 'ignore', windowsHide: false });
      child.unref();
      return { ok: true, launched: 'windows-terminal', cwd, hasCodexBin: Boolean(codexBin) };
    }

    const args = codexBin
      ? ['-NoLogo', '-NoExit', '-Command', '& $env:CCV_CODEX_BIN']
      : ['-NoLogo', '-NoExit'];
    const child = spawn(shellExe, args, {
      cwd,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      env: codexBin ? { ...process.env, CCV_CODEX_BIN: codexBin } : process.env,
    });
    child.unref();
    return { ok: true, launched: shellExe, cwd, hasCodexBin: Boolean(codexBin) };
  }

  if (process.platform === 'darwin') {
    // Open Terminal.app safely via open -a
    const child = spawn('open', ['-a', 'Terminal', cwd], { detached: true, stdio: 'ignore' });
    child.unref();
    return { ok: true, launched: 'Terminal.app', cwd, hasCodexBin: Boolean(codexBin) };
  }

  // Linux fallback
  for (const term of ['x-terminal-emulator', 'gnome-terminal', 'konsole', 'alacritty']) {
    if (hasExecutableOnPath(term)) {
      const child = spawn(term, [], { cwd, detached: true, stdio: 'ignore' });
      child.unref();
      return { ok: true, launched: term, cwd, hasCodexBin: Boolean(codexBin) };
    }
  }
  return { ok: false, error: 'No supported terminal emulator found', cwd };
}
