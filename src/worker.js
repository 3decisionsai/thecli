/*
 * thecli.ai relay: the site's one small Worker.
 *
 * Why it exists: a browser tab can read another site only when that site allows it.
 * curl and http need to reach any https address, including APIs that take a key,
 * so the page hands those requests to this relay.
 *
 * What it does: takes one request description from the terminal page, sends it,
 * and returns the answer. It keeps nothing: no storage, no logs, no cookies.
 * Keys pass through in memory over TLS and are gone when the request ends.
 *
 * Protection: a one-minute request count for each connection and for the whole
 * site, held in memory only (the Limiter below) and dropped every minute.
 */
import { DurableObject } from 'cloudflare:workers';

/* Limiter: one in-memory counter. Nothing is written to storage. */
export class Limiter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.window = 0;
    this.total = 0;
    this.per = new Map();
  }
  check(key, perKey, total) {
    const w = Math.floor(Date.now() / 60000);
    if (w !== this.window) { this.window = w; this.total = 0; this.per.clear(); }
    if (this.total >= total) return 'busy';
    const n = this.per.get(key) || 0;
    if (n >= perKey) return 'limit';
    if (!n && this.per.size >= 20000) return 'busy';
    this.per.set(key, n + 1);
    this.total++;
    return 'ok';
  }
}

const PER_CONNECTION = 30;          // relay requests a minute for one connection
const PER_MINUTE_TOTAL = 900;       // relay requests a minute for the whole site
const MAX_REQUEST = 1024 * 1024;      // bytes accepted from the page
const MAX_RESPONSE = 1024 * 1024;   // bytes read from the target
const MAX_RAW = 48 * 1024 * 1024;   // bytes passed through when the caller asks for the bytes as they are (the Linux machine)
const RAW_TIMEOUT_MS = 120000;
const TIMEOUT_MS = 12000;
const METHODS = new Set(['GET', 'HEAD', 'POST']);
const BLOCKED_HOST = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|test|invalid|example|onion)$/i;
const DROP_REQUEST = /^(host|connection|content-length|transfer-encoding|upgrade|keep-alive|te|trailer|expect|origin|referer|forwarded|via|x-real-ip|true-client-ip|cdn-loop)$|^(cf-|x-forwarded-|proxy-|sec-)/i;
const DROP_RESPONSE = /^(set-cookie|set-cookie2|alt-svc|nel|report-to|cf-ray|cf-cache-status)$/i;
const TEXTUAL = /text|json|xml|javascript|html|csv|yaml|form|svg|event-stream/i;

const reply = (status, error, extra = {}) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra },
  });

function checkTarget(raw, self) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  if (u.port && u.port !== '443') return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || h.includes(':') || h.startsWith('[')) return null;   // names only
  if (/^[\d.]+$/.test(h) || /^0x/i.test(h)) return null;                       // no address literals
  if (BLOCKED_HOST.test(h)) return null;
  if (h === self || h.endsWith('.' + self)) return null;                       // no loops
  return u;
}

/* A binary request body arrives as base64 text and is sent on as the same bytes. */
function bytes64(t) { try { const b = atob(t); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } catch { return undefined; } }

async function relay(request, env, site) {
  if (request.method !== 'POST') return reply(405, 'the relay takes requests from the terminal page.', { allow: 'POST' });
  const fetchSite = request.headers.get('sec-fetch-site');
  if (request.headers.get('origin') !== site.origin || (fetchSite && fetchSite !== 'same-origin')) {
    return reply(403, 'the relay takes requests from the terminal page.');
  }
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LIMITER) {
    const verdict = await env.LIMITER.get(env.LIMITER.idFromName('relay')).check(ip, PER_CONNECTION, PER_MINUTE_TOTAL);
    if (verdict === 'limit') return reply(429, 'too many requests from this connection. Wait one minute.', { 'retry-after': '60' });
    if (verdict === 'busy') return reply(429, 'the relay is busy. Try again in a minute.', { 'retry-after': '60' });
  }
  if (Number(request.headers.get('content-length') || 0) > MAX_REQUEST) return reply(413, 'the request is larger than 1 MB.');
  let q;
  try {
    const text = await request.text();
    if (text.length > MAX_REQUEST) return reply(413, 'the request is larger than 1 MB.');
    q = JSON.parse(text);
  } catch { return reply(400, 'the request could not be read.'); }

  const method = String(q.method || 'GET').toUpperCase();
  if (!METHODS.has(method)) return reply(405, 'the relay sends GET, HEAD and POST.');
  const target = checkTarget(String(q.url || ''), site.hostname);
  if (!target) return reply(400, 'the relay reaches public https addresses on port 443.');

  const headers = new Headers();
  let count = 0;
  for (const [k, v] of Object.entries(q.headers && typeof q.headers === 'object' ? q.headers : {})) {
    if (++count > 30) break;
    if (typeof v !== 'string' || v.length > 4096 || DROP_REQUEST.test(k)) continue;
    try { headers.set(k, v); } catch { /* skip a malformed header */ }
  }
  if (!headers.has('user-agent')) headers.set('user-agent', 'thecli.ai/1.0 (+https://thecli.ai)');
  if (!headers.has('accept')) headers.set('accept', '*/*');

  let upstream;
  try {
    upstream = await fetch(target.href, {
      method,
      headers,
      body: method !== 'POST' ? undefined : typeof q.body64 === 'string' ? bytes64(q.body64) : typeof q.body === 'string' ? q.body : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(q.raw === true ? RAW_TIMEOUT_MS : TIMEOUT_MS),
    });
  } catch (e) {
    return reply(502, e && e.name === 'TimeoutError' ? 'the address took longer than 12 seconds.' : 'the address did not answer.');
  }

  const shown = {};
  let size = 0;
  for (const [k, v] of upstream.headers) {
    if (DROP_RESPONSE.test(k)) continue;
    size += k.length + v.length;
    if (size > 6000) break;
    shown[k] = v.slice(0, 1000);
  }
  const type = upstream.headers.get('content-type') || '';
  let body = null;
  if (method !== 'HEAD' && upstream.body) {
    const raw = q.raw === true;
    const limit = raw ? MAX_RAW : MAX_RESPONSE;
    if (raw) {
      /* Bytes pass straight through, counted, and the stream ends at the cap. Nothing is kept. */
      let seen = 0;
      body = upstream.body.pipeThrough(new TransformStream({
        transform(chunk, ctl) {
          seen += chunk.length;
          if (seen > MAX_RAW) { ctl.enqueue(chunk.subarray(0, chunk.length - (seen - MAX_RAW))); ctl.terminate(); return; }
          ctl.enqueue(chunk);
        },
      }));
    } else if (type && !TEXTUAL.test(type)) {
      try { await upstream.body.cancel(); } catch { /* already closed */ }
      body = '[binary data, ' + (upstream.headers.get('content-length') || 'unknown') + ' bytes, ' + type + ']';
    } else {
      const reader = upstream.body.getReader();
      const chunks = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > limit) { chunks.push(value.subarray(0, value.length - (total - limit))); try { await reader.cancel(); } catch { /* closed */ } break; }
        chunks.push(value);
      }
      body = new Blob(chunks);
    }
  }
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': q.raw === true ? 'application/octet-stream' : 'text/plain; charset=utf-8',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      'x-relay-status': String(upstream.status),
      'x-relay-headers': encodeURIComponent(JSON.stringify(shown)),
    },
  });
}

/*
 * The v2 Node box (site/node/). Its files are loaded only inside a sandboxed frame with an
 * empty origin, so they need their own headers: scripts may be read from that empty origin,
 * the runtime may evaluate package code, and only this site may frame the box.
 * The runtime fetches its code transformer (esbuild-wasm) from esm.sh, so that one host is
 * allowed here, inside the sandboxed frame only. The terminal page allows no outside script.
 */
/* Safari does not match 'self' inside a sandboxed frame with an empty origin, so each policy also names the site's own address. */
const boxCsp = o => `default-src 'none'; script-src 'self' ${o} https://esm.sh 'unsafe-eval' 'wasm-unsafe-eval' blob:; connect-src https:; worker-src 'self' ${o} blob:; style-src 'unsafe-inline'; img-src data: blob:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`;
/*
 * The Linux machine (site/vm/) is loaded the same way: only inside a sandboxed frame.
 * It runs the v86 emulator, which compiles machine code to WebAssembly, and reads its own files.
 * It allows no outside host at all, so the machine has no network.
 */
/*
 * The Python box (site/py/) runs Pyodide in a Worker inside its sandboxed frame. The Worker is
 * started from a data address, so the site's own address is named in the policy. It may fetch
 * its own files and pure Python packages from PyPI.
 */
const pyCsp = o => `default-src 'none'; script-src 'self' ${o} 'wasm-unsafe-eval' 'unsafe-eval' data: blob:; worker-src data: blob:; connect-src 'self' ${o} https://pypi.org https://files.pythonhosted.org; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`;
const vmCsp = o => `default-src 'none'; script-src 'self' ${o} 'wasm-unsafe-eval'; worker-src blob:; connect-src 'self' ${o}; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`;
async function framed(request, env, csp, maxAge) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'these files are read with GET.', { allow: 'GET, HEAD' });
  const r = await env.ASSETS.fetch(request);
  const h = new Headers(r.headers);
  h.set('content-security-policy', csp);
  h.delete('x-frame-options');
  h.delete('cross-origin-opener-policy');
  h.set('access-control-allow-origin', '*');
  h.set('cross-origin-resource-policy', 'cross-origin');
  h.set('x-content-type-options', 'nosniff');
  h.set('referrer-policy', 'no-referrer');
  if (r.ok) h.set('cache-control', 'public, max-age=' + maxAge);
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}

export default {
  async fetch(request, env) {
    const site = new URL(request.url);
    if (site.pathname === '/relay') {
      try { return await relay(request, env, site); } catch { return reply(500, 'the relay could not finish this request.'); }
    }
    if (site.pathname.startsWith('/node/')) return framed(request, env, boxCsp(site.origin), 3600);
    if (site.pathname.startsWith('/vm/')) return framed(request, env, vmCsp(site.origin), 86400);
    if (site.pathname.startsWith('/py/')) return framed(request, env, pyCsp(site.origin), 86400);
    return env.ASSETS.fetch(request);
  },
};
