import fs from 'node:fs';
import { getPrismStatePath, getRuntimePaths } from './config.mjs';

/**
 * Validates that a CDP port is a valid unprivileged local TCP port.
 */
export function parsePort(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1024 || n > 65535) return null;
  return n;
}

/**
 * Returns candidate local CDP debugging ports in priority order (strictly loopback 127.0.0.1).
 * Priority: explicit CLI/env port -> CCV standalone launcher cdp.json -> Codex-Prism state.json.
 */
export function discoverCdpCandidates(explicitPort = null) {
  const out = [];
  const seen = new Set();
  const push = (port, source) => {
    const valid = parsePort(port);
    if (valid && !seen.has(valid)) {
      seen.add(valid);
      out.push({ port: valid, source });
    }
  };

  push(explicitPort ?? process.env.CCV_CDP_PORT, 'explicit');

  try {
    const own = JSON.parse(fs.readFileSync(getRuntimePaths().cdpFile, 'utf8'));
    push(own?.port, 'ccv-launcher');
  } catch {}

  try {
    const raw = JSON.parse(fs.readFileSync(getPrismStatePath(), 'utf8'));
    push(raw?.port, 'codex-prism');
  } catch {}

  return out;
}

/**
 * Discovers the highest-priority configured local CDP debugging port (strictly loopback 127.0.0.1).
 */
export function discoverCdpPort(explicitPort = null) {
  return discoverCdpCandidates(explicitPort)[0] || null;
}

/**
 * Lists local CDP targets strictly on 127.0.0.1.
 */
export async function listLocalCdpPages(port) {
  const validPort = parsePort(port);
  if (!validPort) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  timer.unref?.();
  try {
    const res = await fetch(`http://127.0.0.1:${validPort}/json/list`, {
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Selects only primary Codex Desktop conversation renderer pages
 * (ignores avatar-overlay, detached mini-windows, iframes, webviews, external URLs).
 */
export function isTargetCodexPage(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  // Security: ensure WebSocket target strictly points to loopback
  try {
    const wsUrl = new URL(target.webSocketDebuggerUrl);
    if (wsUrl.hostname !== '127.0.0.1' && wsUrl.hostname !== 'localhost') return false;
  } catch {
    return false;
  }
  const url = String(target.url || '');
  if (!url.startsWith('app://-/index.html')) return false;
  if (url.includes('avatar-overlay') || url.includes('detached-window')) return false;
  return true;
}

/**
 * Minimal zero-dependency Chrome DevTools Protocol WebSocket session.
 */
export class CdpSession {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
  }

  connect(timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { ws.close(); } catch {}
          reject(new Error('CDP WebSocket connect timeout'));
        }
      }, timeoutMs);
      timer.unref?.();

      ws.addEventListener('open', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve();
        }
      });

      ws.addEventListener('error', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('CDP WebSocket connect error'));
        }
      });

      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
        } catch {
          return;
        }
        if (msg.id != null && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          clearTimeout(p.timer);
          if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else p.resolve(msg.result);
        } else if (msg.method) {
          const handlers = this.listeners.get(msg.method);
          if (handlers) {
            for (const fn of handlers) {
              try { fn(msg.params); } catch {}
            }
          }
        }
      });

      ws.addEventListener('close', () => {
        this.closed = true;
        for (const p of this.pending.values()) {
          clearTimeout(p.timer);
          p.reject(new Error('CDP WebSocket closed'));
        }
        this.pending.clear();
        const closeHandlers = this.listeners.get('__close__');
        if (closeHandlers) {
          for (const fn of closeHandlers) {
            try { fn(); } catch {}
          }
        }
      });
    });
  }

  on(method, handler) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(handler);
    return () => this.listeners.get(method)?.delete(handler);
  }

  send(method, params = {}, timeoutMs = 6000) {
    return new Promise((resolve, reject) => {
      if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error(`CDP session not open (${method})`));
        return;
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, timeoutMs);
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.closed = true;
    try { this.ws?.close(); } catch {}
  }
}
