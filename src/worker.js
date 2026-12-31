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
import { load } from './cli-server.js';
import { OG_CHARS, OG_FONTS } from './og-font.js';
import { RE2JS } from 're2js';

/* Limiter: one in-memory counter. Nothing is written to storage. */
export class Limiter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.window = 0;
    this.total = 0;
    this.per = new Map();
    /* The day's counts: one pair for each connection, kept in memory, and one pair for the whole site, kept in storage. */
    this.day = null;
    this.perDay = new Map();
    this.unsaved = 0;
  }
  async today() {
    const d = new Date().toISOString().slice(0, 10);
    if (!this.day) this.day = (await this.ctx.storage.get('day')) || { d, n: 0, b: 0, h: 0, off: false };
    if (this.day.d !== d) { this.day = { d, n: 0, b: 0, h: 0, off: false }; this.perDay.clear(); await this.ctx.storage.put('day', this.day); }
    return this.day;
  }
  async save(force) { if (force || ++this.unsaved >= 25) { this.unsaved = 0; await this.ctx.storage.put('day', this.day); } }
  /* One relay request asks here first. The answers: ok, limit and busy (this minute), mine (this connection's day),
     and rest (the whole site has reached its day's ceiling, so the relay is off until the next UTC day). */
  async check(key, perKey, total, lim, hosted) {
    const day = await this.today();
    if (day.off) return 'rest';
    /* Agent mode and embed mode share a smaller day's count, so they can never use up the main page's. */
    if (hosted && (day.h || 0) >= lim.hostReq) return 'hosted';
    if (day.n >= lim.siteReq || day.b >= lim.siteBytes) { day.off = true; await this.save(true); return 'rest'; }
    const mine = this.perDay.get(key) || { n: 0, b: 0 };
    if (mine.n >= (hosted ? lim.hostIpReq : lim.ipReq) || mine.b >= lim.ipBytes) return 'mine';
    const w = Math.floor(Date.now() / 60000);
    if (w !== this.window) { this.window = w; this.total = 0; this.per.clear(); }
    if (this.total >= total) return 'busy';
    const n = this.per.get(key) || 0;
    if (n >= perKey) return 'limit';
    if (!n && this.per.size >= 20000) return 'busy';
    if (!this.perDay.has(key) && this.perDay.size >= 200000) return 'busy';
    this.per.set(key, n + 1);
    this.total++;
    mine.n++; this.perDay.set(key, mine);
    day.n++; if (hosted) day.h = (day.h || 0) + 1; await this.save(false);
    return 'ok';
  }
  /* After a response, the bytes it carried are added to both counts. */
  async add(key, bytes) {
    const day = await this.today(), b = Math.max(0, Number(bytes) || 0);
    const mine = this.perDay.get(key); if (mine) mine.b += b;
    day.b += b; await this.save(b > 8 * 1024 * 1024);
  }
  async status() { const day = await this.today(); return { day: day.d, requests: day.n, hosted: day.h || 0, bytes: day.b, off: day.off }; }
}

const PER_CONNECTION = 30;          // relay requests a minute for one connection
const PER_MINUTE_TOTAL = 900;       // relay requests a minute for the whole site
const MAX_REQUEST = 1024 * 1024;      // bytes accepted from the page
const MAX_RESPONSE = 1024 * 1024;   // bytes read from the target
const MAX_RAW = 48 * 1024 * 1024;   // bytes passed through for a package or source host, as they are (the Linux machine)
const MAX_RAW_OTHER = 4 * 1024 * 1024; // the same for every other host
/* Large downloads are for installing software: Alpine packages, source from GitHub, Python and JavaScript packages. */
const BIG_HOSTS = /(^|\.)(alpinelinux\.org|github\.com|githubusercontent\.com|pythonhosted\.org|pypi\.org|npmjs\.org|esm\.sh)$/;
/* A day's ceilings, counted in UTC days. One connection: requests and bytes. The whole site: requests and bytes.
   When the site reaches a ceiling the relay turns itself off until the next day. RELAY = "off" in the Worker's
   settings turns it off by hand. */
const DAY = { ipReq: 3000, ipBytes: 300 * 1024 * 1024, siteReq: 40000, siteBytes: 20 * 1024 * 1024 * 1024, hostReq: 4000, hostIpReq: 300 };
const PER_CONNECTION_HOSTED = 10;   // the same count for agent mode and embed mode (/agent, /embed)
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

async function relay(request, env, site, ctx) {
  if (request.method !== 'POST') return reply(405, 'the relay takes requests from the terminal page.', { allow: 'POST' });
  const fetchSite = request.headers.get('sec-fetch-site');
  if (request.headers.get('origin') !== site.origin || (fetchSite && fetchSite !== 'same-origin')) {
    return reply(403, 'the relay takes requests from the terminal page.');
  }
  if (String(env.RELAY || '').toLowerCase() === 'off') return reply(503, 'the relay is switched off for now.', { 'retry-after': '3600' });
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const meter = env.LIMITER ? env.LIMITER.get(env.LIMITER.idFromName('relay')) : null;
  const spent = n => { if (meter && n > 0) ctx.waitUntil(meter.add(ip, n).catch(() => {})); };
  if (meter) {
    const hosted = request.headers.get('x-thecli-mode') === 'hosted';
    const verdict = await meter.check(ip, hosted ? PER_CONNECTION_HOSTED : PER_CONNECTION, PER_MINUTE_TOTAL, DAY, hosted);
    if (verdict === 'hosted') return reply(429, 'agent mode and embed mode have reached their limit for today. The main page still works.', { 'retry-after': '3600' });
    if (verdict === 'rest') return reply(503, 'the relay has reached its limit for today. It returns at midnight UTC.', { 'retry-after': '3600' });
    if (verdict === 'mine') return reply(429, 'this connection has reached its limit for today. It resets at midnight UTC.', { 'retry-after': '3600' });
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
    const rawCap = BIG_HOSTS.test(target.hostname) ? MAX_RAW : MAX_RAW_OTHER;
    const limit = raw ? rawCap : MAX_RESPONSE;
    if (raw) {
      /* Bytes pass straight through, counted, and the stream ends at the cap. Nothing is kept. */
      let seen = 0;
      body = upstream.body.pipeThrough(new TransformStream({
        transform(chunk, ctl) {
          seen += chunk.length;
          if (seen > rawCap) { ctl.enqueue(chunk.subarray(0, chunk.length - (seen - rawCap))); spent(rawCap); seen = -Infinity; ctl.terminate(); return; }
          ctl.enqueue(chunk);
        },
        flush() { if (seen > 0) spent(seen); },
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
      spent(Math.min(total, limit));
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
 * The Node box (site/node/). Its files are loaded only inside a sandboxed frame with an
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
 * its own files, browser builds from the Pyodide distribution and wheels from PyPI.
 */
const pyCsp = o => `default-src 'none'; script-src 'self' ${o} 'wasm-unsafe-eval' 'unsafe-eval' data: blob:; worker-src data: blob:; connect-src 'self' ${o} https://pypi.org https://files.pythonhosted.org https://cdn.jsdelivr.net/pyodide/; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`;
const vmCsp = o => `default-src 'none'; script-src 'self' ${o} 'wasm-unsafe-eval'; worker-src blob:; connect-src 'self' ${o}; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`;
/*
 * Mobian agent pages. An AI agent on the list below that reads /, /linux or /terms is served the
 * machine-readable version of that page from the Mobian gateway, on this site's own address.
 * People, and agents not on the list, get the site's own page. This is the Cloudflare Worker form of
 * Mobian's edge function for thecli.ai (agent list v1, 2026-12-26). It fails open: a timeout, an
 * error or any answer that is not 2xx serves the site's own page.
 */
// ---- BEGIN Mobian agent rules: replace as a whole ----
const AGENT_TOKENS = ["cohere-training-data-crawler", "googleagent-urlcontext", "yandexaccessibilitybot", "rednote-websearch-bot", "google-cloudvertexbot", "google-gemininotebook", "gemini-deep-research", "meta-externalagent", "azureai-searchbot", "google-notebooklm", "google-read-aloud", "aranet-searchbot", "meta-externalads", "claude-searchbot", "yandexadditional", "perplexity-user", "meta-webindexer", "amzn-searchbot", "mistralai-user", "kunatocrawler", "oai-searchbot", "perplexitybot", "duckassistbot", "yandexmetrika", "keenable-user", "kangaroo bot", "tiktokspider", "chatgpt-user", "anthropic-ai", "exasearchbot", "google-agent", "yahoo! slurp", "claude-user", "claude-code", "duckduckbot", "isonai-user", "manus-user", "iaskspider", "hanaleibot", "oai-adsbot", "claude-web", "bytespider", "brightbot", "claudebot", "amazonbot", "cohere-ai", "yandexbot", "linkupbot", "shap-user", "crawl4ai", "petalbot", "qwantbot", "timpibot", "diffbot", "exauser", "shapbot", "ai2bot", "gptbot", "exabot", "youbot", "ccbot"];
const AGENT_EXACT = [/^Google$/i];
// ---- END Mobian agent rules ----
const MOBIAN_ENDPOINT = 'https://thecli.themobianagent.ai';
const MOBIAN_PATHS = new Set(['/', '/linux', '/linux.html', '/linux/', '/terms', '/terms.html', '/terms/']);
const MOBIAN_TIMEOUT_MS = 4000;
async function mobian(request, env, site) {
  try {
    if (env.MOBIAN === 'off') return null;
    if (request.method !== 'GET' && request.method !== 'HEAD') return null;
    if (!MOBIAN_PATHS.has(site.pathname)) return null;
    if (request.headers.get('cookie')) return null;
    const ua = request.headers.get('user-agent') || '', lower = ua.toLowerCase();
    if (!ua || lower.includes('mobianagentgateway')) return null;
    if (!AGENT_EXACT.some(re => re.test(ua)) && !AGENT_TOKENS.some(t => lower.includes(t))) return null;
    const headers = new Headers({ 'user-agent': ua });
    for (const h of ['accept', 'accept-language', 'signature', 'signature-input', 'signature-agent']) { const v = request.headers.get(h); if (v) headers.set(h, v); }
    /* An agent whose Accept header names text/html (as a browser's does) is asking for HTML, so it gets the slim HTML page. Others get Markdown. */
    if (/(^|,)\s*text\/html\b/i.test(request.headers.get('accept') || '')) headers.set('accept', 'text/html');
    /* The gateway knows this site as thecli.ai; www and test addresses are named the same way. */
    headers.set('x-mobian-original-host', 'thecli.ai');
    const ip = request.headers.get('cf-connecting-ip'); if (ip) headers.set('x-forwarded-for', ip);
    const country = request.cf && request.cf.country; if (country) headers.set('x-mobian-country', String(country));
    const res = await fetch((env.MOBIAN_ENDPOINT || MOBIAN_ENDPOINT) + site.pathname + site.search, { method: request.method, headers, redirect: 'manual', signal: AbortSignal.timeout(MOBIAN_TIMEOUT_MS) });
    if (res.status < 200 || res.status >= 300) { try { if (res.body) await res.body.cancel(); } catch { /* closed */ } return null; }
    const out = new Headers(res.headers);
    for (const h of ['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'keep-alive', 'set-cookie']) out.delete(h);
    return new Response(res.body, { status: res.status, headers: out });
  } catch { return null; }
}

/*
 * The 64-bit Linux (site/vm64/, page /linux64). QEMU compiled to WebAssembly needs shared memory, which a browser
 * gives only to a page that is cross-origin isolated, so this page and its files carry their own headers.
 * Two files are larger than one static asset may be, so they are stored in parts and joined here.
 */
/* qemu-small.wasm is the same emulator with a smaller memory reservation, for phones: only its first part differs. */
const VM64_PARTS = { 'qemu-system-x86_64.wasm': [2, 'application/wasm'], 'load-rootfs.data': [5, 'application/octet-stream'],
  'qemu-small.wasm': [['qemu-small.wasm.part00', 'qemu-system-x86_64.wasm.part01'], 'application/wasm'] };
const vm64Csp = o => `default-src 'none'; script-src 'self' ${o} 'unsafe-eval' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' https: http://localhost:9999 ws://localhost:9999; img-src 'self' data:; font-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
function vm64Headers(h, origin) {
  h.set('cross-origin-opener-policy', 'same-origin');
  h.set('cross-origin-embedder-policy', 'require-corp');
  h.set('cross-origin-resource-policy', 'same-origin');
  h.set('content-security-policy', vm64Csp(origin));
  h.set('x-content-type-options', 'nosniff');
  h.set('referrer-policy', 'no-referrer');
  return h;
}
/*
 * /linux64 is the terminal page itself, served cross-origin isolated: the 64-bit machine needs shared memory, and a browser
 * gives that only to an isolated page. There "linux 64" starts the machine in a frame (/vm64/engine) and the terminal drives it.
 * /linux64?classic=1 is the earlier stand-alone page.
 */
async function isolatedPage(request, env, site) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'this page is read with GET.', { allow: 'GET, HEAD' });
  const r = await env.ASSETS.fetch(new Request(new URL('/', site.origin), { method: request.method, headers: request.headers }));
  const h = new Headers(r.headers);
  h.set('cross-origin-opener-policy', 'same-origin');
  h.set('cross-origin-embedder-policy', 'require-corp');
  h.set('cache-control', 'no-cache');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
async function vm64(request, env, site) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'these files are read with GET.', { allow: 'GET, HEAD' });
  if (site.pathname === '/linux64' && site.searchParams.get('classic') !== '1') return isolatedPage(request, env, site);
  const name = site.pathname === '/linux64' ? null : site.pathname.slice('/vm64/'.length);
  const big = name && Object.prototype.hasOwnProperty.call(VM64_PARTS, name) ? VM64_PARTS[name] : null;
  if (!big) {
    const r = await env.ASSETS.fetch(new Request(new URL(site.pathname, site.origin), request));
    const h = vm64Headers(new Headers(r.headers), site.origin);
    if (name === 'engine') h.set('content-security-policy', vm64Csp(site.origin).replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
    h.delete('x-frame-options');
    if (r.ok) h.set('cache-control', name === null ? 'no-cache' : 'public, max-age=86400');
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
  }
  const files = Array.isArray(big[0]) ? big[0] : Array.from({ length: big[0] }, (_, i) => name + '.part' + String(i).padStart(2, '0'));
  const urls = files.map(f => new URL('/vm64/' + f, site.origin));
  const heads = await Promise.all(urls.map(u => env.ASSETS.fetch(new Request(u, { method: 'HEAD' }))));
  if (heads.some(r => !r.ok)) return reply(404, 'that file is not here.');
  const total = heads.reduce((n, r) => n + Number(r.headers.get('content-length') || 0), 0);
  const h = vm64Headers(new Headers({ 'content-type': big[1], 'cache-control': 'public, max-age=86400' }), site.origin);
  if (total) h.set('content-length', String(total));
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers: h });
  const { readable, writable } = new TransformStream();
  (async () => {
    try { for (const u of urls) { const r = await env.ASSETS.fetch(new Request(u)); await r.body.pipeTo(writable, { preventClose: true }); } await writable.close(); }
    catch (e) { try { await writable.abort(e); } catch { /* closed */ } }
  })();
  return new Response(readable, { status: 200, headers: h });
}
/*
 * Agent mode (/agent) and embed mode (/embed) are the same page with tighter headers. The browser itself refuses the
 * camera, microphone, location and sensors there, whatever the page asks. /embed may sit in a frame on any site;
 * /agent may not be framed at all. Neither is listed by search engines.
 */
const NO_DEVICE = 'camera=(), microphone=(), geolocation=(), accelerometer=(), gyroscope=(), magnetometer=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=(), clipboard-read=(), clipboard-write=(), fullscreen=(), autoplay=()';
async function hostedPage(request, env, site, embed) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'this page is read with GET.', { allow: 'GET, HEAD' });
  const r = await env.ASSETS.fetch(new Request(new URL('/', site.origin), { method: request.method, headers: request.headers }));
  const h = new Headers(r.headers);
  h.set('permissions-policy', NO_DEVICE);
  h.set('x-robots-tag', 'noindex');
  h.set('cache-control', 'no-cache');
  if (embed) {
    const csp = h.get('content-security-policy') || '';
    h.set('content-security-policy', csp.replace("frame-ancestors 'none'", 'frame-ancestors *'));
    h.delete('x-frame-options');
    h.delete('cross-origin-opener-policy');
  }
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}

/*
 * Commands for programs: /api/run and /mcp.
 *
 * An agent with no browser cannot run the page, so the Worker runs a command for it and returns the text.
 * The command code is the page's own (src/cli-server.js is built from src/page/). Only commands that read
 * public information or work on text are offered. Nothing that runs code, opens a machine, takes an address
 * to fetch, or touches a device is here: those stay in the browser, where they run on the visitor's own machine.
 *
 * Limits: one command of at most 300 characters, 15 seconds, 60,000 characters out, 12 web requests, public https
 * names only, no line that carries a key. 10 commands a minute and 300 a day for one connection, 5,000 a day for
 * everyone. Each call starts with a fresh shell, so nothing one caller sets is seen by another. Nothing is stored or logged.
 */
const API_OK = new Set(('about help list commands man source terms cal date echo env export false history hostname id printf pwd seq true type uname unset uptime which whoami ' +
  'awk column cut fold grep head nl rev sed sort tac tail tr uniq wc cat ' +
  'dig host ip nslookup mail propagation cron csv diff epoch json jwt password regex yaml ' +
  'define fx iss moon movie news pkg quakes sun tldr weather wiki base64 calc convert expr factor jq md5sum sha1sum sha256sum urldecode urlencode uuidgen xxd ' +
  'brandfacts acechat rip stock 10q 10k 8k 13f filings indices commodities currencies movers chart dividends rates financials company econ finance insiders mortgage team nba nfl mlb nhl tesla zipcode distance directions near artist album song interactions delays country drug pubmed recalls trials advisory alerts flight holidays x cowsay figlet fortune').split(' '));
/* Commands that run here and are left out of the lists. */
const API_QUIET = new Set(['acechat', 'rip']);
const API_MAX_IN = 300, API_MAX_OUT = 60000, API_TIMEOUT_MS = 15000, API_MAX_FETCH = 12, API_CACHE_S = 60;
const API_DAY = { ipReq: 300, ipBytes: 1e15, siteReq: 5000, siteBytes: 1e15, hostReq: 1e15, hostIpReq: 300 };
const API_PER_CONNECTION = 10, API_PER_MINUTE_TOTAL = 200;
const KEYLIKE = /(key|token|secret|passw(or)?d|auth\w*)\s*[=:]/i;
const apiHeaders = extra => ({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'access-control-allow-origin': '*', 'referrer-policy': 'no-referrer', ...extra });
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: apiHeaders({ 'content-type': 'application/json; charset=utf-8', ...extra }) });

/* A stand-in for the page: every property and call answers with itself, so the command code loads with nothing to draw on. */
function blank() {
  const f = function () { return p; };
  const p = new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'then' || k === 'matches') return k === 'then' ? undefined : false;
      if (k === 'textContent' || k === 'value' || k === 'innerText' || k === 'className') return '';
      if (k === 'length' || k === 'offsetTop' || k === 'offsetHeight' || k === 'scrollTop' || k === 'clientHeight' || k === 'width' || k === 'height') return 0;
      if (k === 'children' || k === 'childNodes') return [];
      if (k === 'dataset' || k === 'style') return {};
      return p;
    },
    set() { return true; }, apply() { return p; }, construct() { return p; }, defineProperty() { return true; },
  });
  return p;
}

// There is no browser Worker here to terminate a backtracking match.
// Use RE2 only on the server. The page keeps its isolated JavaScript matcher.
function serverRegex(pattern, text) {
  const re = RE2JS.compile(RE2JS.translateRegExp(pattern));
  const matches = [];
  for (const m of re.matchAll(text)) {
    matches.push({ i: m.index, m: m[0], g: m.slice(1), n: m.groups });
    if (matches.length === 100) break;
  }
  return matches;
}

function shell(request, env, site, ctx, ip, count) {
  /* Every web request a command makes passes here: public https names only, a fixed number of them, and the relay's own rules for the rest. */
  const reach = async (input, init = {}) => {
    const raw = typeof input === 'string' ? input : String(input && input.url || input);
    if (++count.n > API_MAX_FETCH) throw new TypeError('too many web requests for one command.');
    if (raw === '/relay' || raw.startsWith('/relay?')) {
      return relay(new Request(site.origin + '/relay', { method: 'POST', headers: { origin: site.origin, 'content-type': 'application/json', 'cf-connecting-ip': ip, 'x-thecli-mode': 'hosted' }, body: init.body }), env, site, ctx);
    }
    /* The 10q and 10k commands ask this site for a filing's figures; here that is a call, not a request to itself. */
    if (raw.startsWith('/api/sports/') || raw.startsWith('/api/ev/')) return openApi(new Request(site.origin + raw, { headers: { 'cf-connecting-ip': ip } }), env, new URL(site.origin + raw), ctx);
    /* The flight command reads an airport's route file from this site's own files. */
    if (/^\/routes\/[A-Z0-9]{3}\.json$/.test(raw)) return env.ASSETS.fetch(new Request(site.origin + raw));
    if (raw.startsWith('/api/mkt/')) return mktApi(new Request(site.origin + raw, { headers: { 'cf-connecting-ip': ip } }), env, new URL(site.origin + raw), ctx);
    if (raw.startsWith('/api/sec/')) return secApi(new Request(site.origin + raw, { headers: { 'cf-connecting-ip': ip } }), env, new URL(site.origin + raw), ctx);
    const target = checkTarget(raw, site.hostname);
    if (!target) throw new TypeError('that address is not reachable from here.');
    const headers = new Headers(init.headers || {});
    if (!headers.has('user-agent')) headers.set('user-agent', 'thecli.ai/1.0 (+https://thecli.ai)');
    const method = String(init.method || 'GET').toUpperCase();
    if (!METHODS.has(method)) throw new TypeError('that method is not sent from here.');
    return fetch(target.href, { method, headers, body: method === 'POST' ? init.body : undefined, signal: init.signal });
  };
  const page = blank();
  const sh = load(page, page, { language: 'en-US', userAgent: 'thecli.ai' }, { pathname: '/agent', search: '', protocol: 'https:', origin: site.origin, href: site.origin + '/agent', hostname: site.hostname, host: site.host },
    { replaceState() {} }, () => 0, () => {}, { width: 0, height: 0 }, () => ({ matches: false, addEventListener() {} }), () => ({}), reach, undefined, undefined, serverRegex);
  for (const k of Object.keys(sh.CM)) if (!API_OK.has(sh.CM[k].name)) delete sh.CM[k];
  return sh;
}

/* Runs one command and returns { command, output, status, ms }. A refusal comes back as { error, code }. */
async function runCommand(raw, request, env, site, ctx) {
  let line = String(raw == null ? '' : raw).replace(/[\r\n]+/g, ' ').trim().replace(/^(npx|npm)\s+(brandfacts|bfp)\b/i, 'brandfacts');
  if (!line) return { code: 400, error: 'give one command. Example: /api/run?cmd=weather+london' };
  if (line.length > API_MAX_IN) return { code: 400, error: 'a command is at most ' + API_MAX_IN + ' characters here.' };
  const ip = request.headers.get('cf-connecting-ip') || 'unknown', t0 = Date.now(), count = { n: 0 };
  let sh;
  try { sh = shell(request, env, site, ctx, ip, count); } catch { return { code: 500, error: 'the command runner could not start.' }; }
  if (KEYLIKE.test(line) || sh.mask(line) !== line) return { code: 400, error: 'a line that carries a key, token or password is refused here.' };
  const cacheKey = new Request(site.origin + '/api/_cache?c=' + encodeURIComponent(line));
  const cache = caches.default;
  try { const hit = await cache.match(cacheKey); if (hit) return { ...(await hit.json()), cached: true, ms: Date.now() - t0 }; } catch { /* no cache */ }
  const meter = env.LIMITER ? env.LIMITER.get(env.LIMITER.idFromName('api')) : null;
  if (meter) {
    const verdict = await meter.check(ip, API_PER_CONNECTION, API_PER_MINUTE_TOTAL, API_DAY, false);
    if (verdict === 'rest') return { code: 503, error: 'this service has reached its limit for today. It returns at midnight UTC. The terminal at ' + site.origin + ' still works.', retry: 3600 };
    if (verdict === 'mine') return { code: 429, error: 'this connection has reached its limit for today.', retry: 3600 };
    if (verdict !== 'ok') return { code: 429, error: 'too many commands. Wait one minute.', retry: 60 };
  }
  const ac = new AbortController(); let late = false;
  const timer = setTimeout(() => { late = true; ac.abort(); }, API_TIMEOUT_MS);
  let output = '', status = 0;
  try { output = String(await sh.capture(line, ac.signal)); status = sh.S.status; }
  catch (e) { if (late || e instanceof sh.Int) { status = 124; output = 'Stopped after ' + API_TIMEOUT_MS / 1000 + ' seconds.'; } else { status = 1; output = 'cli: the command could not finish.'; } }
  clearTimeout(timer);
  const truncated = output.length > API_MAX_OUT;
  if (truncated) output = output.slice(0, API_MAX_OUT);
  const result = { command: line, output, status, truncated };
  /* Answers built from public data are kept for a minute, so a popular question costs one lookup. Local answers (date, uuidgen, password) are never kept. */
  /* A pack of cards is opened once, for the one who asked: it is never kept or handed to a second caller. */
  if (status === 0 && count.n > 0 && !truncated && !/^rip\b/i.test(line)) {
    ctx.waitUntil(cache.put(cacheKey, new Response(JSON.stringify(result), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + API_CACHE_S } })).catch(() => {}));
  }
  return { ...result, cached: false, ms: Date.now() - t0 };
}

const API_ABOUT = site => ({
  name: 'thecli.ai', what: 'Runs one terminal command that reads public information or works on text, and returns what it printed.',
  run: site.origin + '/api/run?cmd=weather+london', text: 'add &format=text for plain text', mcp: site.origin + '/mcp',
  examples: ['weather london', '10q apple', 'company nvidia', 'rates', 'indices', 'movie a few good men', 'dig thecli.ai', 'stock aapl', 'brandfacts time', 'wiki unix | head -3', 'echo hello | base64', 'help'],
  commands: [...API_OK].filter(n => !API_QUIET.has(n)).sort(),
  limits: { characters: API_MAX_IN, seconds: API_TIMEOUT_MS / 1000, output: API_MAX_OUT, perMinute: API_PER_CONNECTION, perDay: API_DAY.ipReq },
  browser: 'Linux, Node, Python and device commands run only in a browser: ' + site.origin + '/agent',
});

/*
 * /api/sec/...: what the SEC filing commands (10q, 10k, 8k, 13f, filings) read. Three addresses, all GET, all reading only the
 * SEC's own public files (efts.sec.gov, data.sec.gov, www.sec.gov/Archives) and nothing a caller names:
 *   /api/sec/company?q=apple&forms=10-Q     who files under that name or ticker, and their list of filings
 *   /api/sec/facts?cik=..&acc=..            the key figures tagged in one filing
 *   /api/sec/holdings?cik=..&acc=..         the positions in one 13F filing, added up by company
 *   /api/sec/history?cik=..                 the same key figures for the last six fiscal years, and the share count
 *   /api/sec/insiders?cik=..                the latest insider trades (Form 4): who, what, how many shares, at what price
 * The SEC publishes these in pieces (a name search, a filing list of up to several megabytes, one file per tagged concept, a
 * holdings table in XML). Gathering them here means the page makes one small request for each step. Anyone may call these;
 * they return public data only. Limits: 30 requests a minute and 600 a day for one connection, 20,000 a day for everyone.
 * A filing never changes, so figures and holdings are kept for a day; a company's list for ten minutes.
 */
const SEC_TAGS = ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenuesNetOfInterestExpense', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax',
  'GrossProfit', 'OperatingIncomeLoss', 'NetIncomeLoss', 'ProfitLoss', 'EarningsPerShareDiluted', 'NetCashProvidedByUsedInOperatingActivities',
  'CashAndCashEquivalentsAtCarryingValue', 'Assets', 'Liabilities', 'StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'];
const SEC_UA = 'thecli.ai/1.0 (+https://thecli.ai; hello@thecli.ai)';
const SEC_DAY = { ipReq: 600, ipBytes: 1e15, siteReq: 20000, siteBytes: 1e15, hostReq: 1e15, hostIpReq: 600 };
const SEC_PER_CONNECTION = 30, SEC_PER_MINUTE_TOTAL = 600, SEC_MAX_TABLE = 15 * 1024 * 1024;
const secGet = (url, ms = 15000) => fetch(url, { headers: { 'user-agent': SEC_UA, accept: 'application/json, text/xml, */*' }, signal: AbortSignal.timeout(ms) });

async function secCompany(site) {
  const q = (site.searchParams.get('q') || '').trim().slice(0, 80);
  const forms = (site.searchParams.get('forms') || '').split(',').map(f => f.trim().toUpperCase()).filter(f => /^[A-Z0-9][A-Z0-9 \/-]{0,13}$/.test(f)).slice(0, 4);
  if (!q) return { status: 400, body: { error: 'give q, a company name, ticker or SEC company number.' } };
  const recent = new Date(Date.now() - 550 * 864e5).toISOString().slice(0, 10);
  const load = async cik => {
    let d;
    try { const r = await secGet('https://data.sec.gov/submissions/CIK' + cik + '.json', 20000); if (!r.ok) return null; d = await r.json(); } catch { return null; }
    const rc = d.filings && d.filings.recent; if (!rc || !rc.form) return null;
    let list = rc.form.map((form, i) => ({ form, acc: rc.accessionNumber[i], filed: rc.filingDate[i], period: rc.reportDate[i] || '', doc: rc.primaryDocument[i] || '', items: rc.items[i] || '', desc: String(rc.primaryDocDescription[i] || '').slice(0, 80) }));
    /* A bank files thousands of prospectuses a year. They are left out unless one was asked for, so the list stays small. */
    if (!forms.some(f => /^(424B|FWP)/.test(f))) list = list.filter(f => !/^(424B\d|FWP)/.test(f.form));
    const hit = forms.length ? list.find(f => forms.includes(f.form)) : list[0];
    const biz = (d.addresses && d.addresses.business) || {};
    return { c: { cik, name: d.name || '', ticker: (d.tickers || [])[0] || '', fye: d.fiscalYearEnd || '', sic: d.sicDescription || '', exchange: (d.exchanges || [])[0] || '', city: String(biz.city || '').slice(0, 40), state: String(biz.stateOrCountryDescription || biz.stateOrCountry || '').slice(0, 40),
      incorporated: String(d.stateOfIncorporationDescription || d.stateOfIncorporation || '').slice(0, 40), website: String(d.website || '').slice(0, 80), list: list.slice(0, 800) }, has: !!hit, live: !!hit && hit.filed >= recent };
  };
  /* A name can match several filers (Bridgewater the bank and Bridgewater the fund, or a fund's old and current entities).
     Taken in the SEC's own order: the first that filed the form asked for in the last year and a half, else the first that ever did. */
  const search = async words => {
    const r = await secGet('https://efts.sec.gov/LATEST/search-index?keysTyped=' + encodeURIComponent(words));
    if (!r.ok) throw new Error('search');
    const hits = ((await r.json()).hits || {}).hits || [], up = (known || q).toUpperCase();
    const exact = hits.find(h => String((h._source && h._source.tickers) || '').split(/[,\s]+/).includes(up));
    const ids = (exact ? [exact].concat(hits.filter(h => h !== exact)) : hits).slice(0, 8).map(h => String(h._id).padStart(10, '0'));
    const got = [];
    for (let i = 0; i < ids.length; i += 4) { got.push(...await Promise.all(ids.slice(i, i + 4).map(load))); if (got.some(g => g && g.live)) break; }
    return got.filter(Boolean);
  };
  /* Two names people still use for companies that now file under another one. */
  const known = { google: 'GOOGL', facebook: 'META' }[q.toLowerCase()];
  let all;
  try { all = /^\d{1,10}$/.test(q) ? [await load(q.padStart(10, '0'))].filter(Boolean) : await search(known || q); }
  catch { return { status: 502, body: { error: 'the SEC name search did not answer. Try again in a minute.' } }; }
  let pick = all.find(g => g.live);
  /* A fund manager is often known by one word ("citadel", "bridgewater") while it files under a longer name. */
  if (!pick && forms.some(f => f.startsWith('13F')) && !/^\d+$/.test(q)) {
    for (const more of [' advisors', ' associates', ' capital', ' management']) {
      let extra = []; try { extra = await search(q + more); } catch { /* next */ }
      pick = extra.find(g => g.live); if (pick) break; all = all.concat(extra);
    }
  }
  pick = pick || all.find(g => g.has) || all[0];
  return pick ? { status: 200, body: pick.c, keep: 600 } : { status: 404, body: { error: 'no company by that name was found at the SEC.' } };
}

async function secFacts(cik, acc) {
  const facts = {}; let answered = 0;
  const one = async tag => {
    try {
      const r = await secGet('https://data.sec.gov/api/xbrl/companyconcept/CIK' + cik + '/us-gaap/' + tag + '.json', 12000);
      if (r.status === 404) { answered++; return; }
      if (!r.ok) return;
      const j = await r.json(); answered++;
      const out = {};
      for (const [unit, list] of Object.entries(j.units || {})) {
        const mine = list.filter(v => v.accn === acc).map(v => ({ start: v.start, end: v.end, val: v.val, fy: v.fy, fp: v.fp }));
        if (mine.length) out[unit] = mine;
      }
      if (Object.keys(out).length) facts[tag] = out;
    } catch { /* this tag is left out */ }
  };
  /* Two waves of eight: the SEC allows ten requests a second. */
  await Promise.all(SEC_TAGS.slice(0, 8).map(one));
  await Promise.all(SEC_TAGS.slice(8).map(one));
  if (!answered) return { status: 502, body: { error: 'the SEC did not answer. Try again in a minute.' } };
  /* Kept only when every tag answered, so a partial answer is never the one that is remembered. */
  return { status: 200, body: { cik, acc, facts }, keep: answered === SEC_TAGS.length ? 86400 : 0 };
}

/* A company's last six fiscal years for the same tagged figures, and its share count, for the financials and company commands. */
async function secHistory(cik) {
  const rows = {}, raw = {}; let answered = 0, shares = null;
  const one = async tag => {
    try {
      const r = await secGet('https://data.sec.gov/api/xbrl/companyconcept/CIK' + cik + '/us-gaap/' + tag + '.json', 12000);
      if (r.status === 404) { answered++; return; }
      if (!r.ok) return;
      const j = await r.json(); answered++;
      const list = (j.units && (j.units.USD || j.units['USD/shares'])) || [];
      /* Annual figures only: from a 10-K, a full-year span for a flow, the year end for a balance. A restated year keeps its latest filing. */
      const by = new Map();
      for (const v of list) {
        if (!/^10-K/.test(v.form || '') || v.fp !== 'FY') continue;
        if (v.start) { const days = (Date.parse(v.end) - Date.parse(v.start)) / 864e5; if (days < 340 || days > 390) continue; }
        const old = by.get(v.end); if (!old || (v.filed || '') >= (old.filed || '')) by.set(v.end, v);
      }
      if (by.size) raw[tag] = by;
    } catch { /* this tag is left out */ }
  };
  const sh = (async () => {
    try {
      const r = await secGet('https://data.sec.gov/api/xbrl/companyconcept/CIK' + cik + '/dei/EntityCommonStockSharesOutstanding.json', 12000); if (!r.ok) return;
      const list = ((await r.json()).units || {}).shares || []; const last = list.slice().sort((a, b) => (a.end < b.end ? -1 : 1)).pop();
      if (last) shares = { value: last.val, asof: last.end };
    } catch { /* left out */ }
  })();
  await Promise.all(SEC_TAGS.slice(0, 8).map(one).concat([sh]));
  await Promise.all(SEC_TAGS.slice(8).map(one));
  if (!answered) return { status: 502, body: { error: 'the SEC did not answer. Try again in a minute.' } };
  /* The fiscal year ends come from the income figures; a balance is matched to the same year end, give or take a few days. */
  /* A company can change the tag it reports a figure under, so the year ends are gathered from every income and cash-flow tag, and only the unbroken recent run is kept. */
  const seen = new Set();
  for (const t of ['NetIncomeLoss', 'ProfitLoss', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenuesNetOfInterestExpense', 'SalesRevenueNet', 'OperatingIncomeLoss', 'NetCashProvidedByUsedInOperatingActivities']) if (raw[t]) for (const k of raw[t].keys()) seen.add(k);
  if (!seen.size) for (const by of Object.values(raw)) for (const k of by.keys()) seen.add(k);
  let ends = [...seen].sort();
  ends = ends.filter((e, i) => !ends.slice(0, i).some(o => Math.abs(Date.parse(e) - Date.parse(o)) <= 20 * 864e5));
  const newest = ends.length ? Date.parse(ends[ends.length - 1]) : 0;
  ends = ends.filter(e => newest - Date.parse(e) < 5.2 * 365 * 864e5).slice(-6);
  for (const [tag, by] of Object.entries(raw)) {
    rows[tag] = ends.map(e => { if (by.has(e)) return by.get(e).val; for (const [k, v] of by) if (Math.abs(Date.parse(k) - Date.parse(e)) <= 6 * 864e5) return v.val; return null; });
  }
  return { status: 200, body: { cik, ends, rows, shares }, keep: answered === SEC_TAGS.length ? 86400 : 0 };
}

/* Insider trades: the company's latest Form 4 filings, each read for who traded, what they did, how many shares and at what price. */
const SEC_F4 = { P: 'bought', S: 'sold', A: 'granted', M: 'exercised options', F: 'withheld for tax', G: 'gift', D: 'returned to company', C: 'converted', X: 'exercised options', J: 'other', W: 'inherited', I: 'plan transfer', U: 'tendered', L: 'small purchase' };
async function secInsiders(cik) {
  const r = await secGet('https://data.sec.gov/submissions/CIK' + cik + '.json', 12000);
  if (!r.ok) return { status: r.status === 404 ? 404 : 502, body: { error: r.status === 404 ? 'no such company at the SEC.' : 'the SEC did not answer. Try again in a minute.' } };
  const d = await r.json(), f = (d.filings && d.filings.recent) || {}, picks = [];
  for (let i = 0; i < (f.form || []).length && picks.length < 14; i++) if (f.form[i] === '4') picks.push({ acc: f.accessionNumber[i], doc: String(f.primaryDocument[i] || '').split('/').pop(), filed: f.filingDate[i] });
  const tag = (x, t) => { const m = new RegExp('<' + t + '>\\s*(?:<value>)?\\s*([^<]*?)\\s*(?:</value>)?\\s*</' + t + '>').exec(x); return m ? m[1].replace(/&amp;/g, '&').replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() : ''; };
  const one = async p => {
    try {
      if (!/\.xml$/i.test(p.doc)) return null;
      const g = await secGet('https://www.sec.gov/Archives/edgar/data/' + (+cik) + '/' + p.acc.replace(/-/g, '') + '/' + p.doc, 10000); if (!g.ok) return null;
      const x = (await g.text()).slice(0, 400000);
      /* Only a filing about this company's own shares: a person's Form 4 for another company is listed under their name too. */
      if (tag(x, 'issuerCik').replace(/^0+/, '') !== String(+cik)) return null;
      const name = tag(x, 'rptOwnerName'), role = tag(x, 'officerTitle') || (/<isDirector>\s*(true|1)/.test(x) ? 'Director' : /<isTenPercentOwner>\s*(true|1)/.test(x) ? '10% owner' : ''), sums = new Map();
      for (const m of x.matchAll(/<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/g)) {
        const b = m[1], code = tag(b, 'transactionCode'), sh = Number(tag(b, 'transactionShares')) || 0, px = Number(tag(b, 'transactionPricePerShare')) || 0;
        if (!code || !sh) continue;
        const k = sums.get(code) || { code, what: SEC_F4[code] || 'other', shares: 0, value: 0, date: tag(b, 'transactionDate'), after: 0 };
        k.shares += sh; k.value += sh * px; k.after = Number(tag(b, 'sharesOwnedFollowingTransaction')) || k.after; sums.set(code, k);
      }
      if (!sums.size) return null;
      return { filed: p.filed, name: name.slice(0, 60), role: role.slice(0, 50), plan: /<aff10b5One>\s*(true|1)/.test(x), acc: p.acc, doc: p.doc, moves: [...sums.values()].map(k => ({ ...k, value: Math.round(k.value), price: k.value ? Math.round(k.value / k.shares * 100) / 100 : 0 })) };
    } catch { return null; }
  };
  const out = [];
  for (let i = 0; i < picks.length; i += 7) out.push(...await Promise.all(picks.slice(i, i + 7).map(one)));
  const list = out.filter(Boolean);
  return { status: 200, body: { cik, name: d.name || '', ticker: (d.tickers || [])[0] || '', filings: list, looked: picks.length }, keep: list.length || !picks.length ? 3600 : 0 };
}

async function secHoldings(cik, acc) {
  const base = 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + acc.replace(/-/g, '');
  const ir = await secGet(base + '/index.json');
  if (!ir.ok) return { status: ir.status === 404 ? 404 : 502, body: { error: 'that filing could not be read at the SEC.' } };
  const files = ((((await ir.json()).directory || {}).item) || []).filter(i => /\.xml$/i.test(i.name) && !/primary_doc/i.test(i.name)).sort((p, r) => (Number(r.size) || 0) - (Number(p.size) || 0));
  if (!files.length) return { status: 200, body: { cik, acc, rows: [], count: 0, total: 0 }, keep: 86400 };
  const table = base + '/' + files[0].name;
  if (Number(files[0].size) > SEC_MAX_TABLE) return { status: 200, body: { cik, acc, table, tooBig: Number(files[0].size) }, keep: 86400 };
  const xr = await secGet(table, 25000);
  if (!xr.ok) return { status: 502, body: { error: 'the holdings table could not be read at the SEC.' } };
  const xml = await xr.text();
  const tag = (s, n) => { const m = new RegExp('<(?:[a-z0-9]+:)?' + n + '>\\s*([^<]*?)\\s*</(?:[a-z0-9]+:)?' + n + '>', 'i').exec(s); return m ? m[1].replace(/&amp;/g, '&').slice(0, 80) : ''; };
  const by = new Map(); let total = 0, lines = 0;
  for (const m of xml.matchAll(/<(?:[a-z0-9]+:)?infoTable>([\s\S]*?)<\/(?:[a-z0-9]+:)?infoTable>/gi)) {
    lines++;
    const nm = tag(m[1], 'nameOfIssuer'), v = Number(tag(m[1], 'value')) || 0, sh = Number(tag(m[1], 'sshPrnamt')) || 0, pc = tag(m[1], 'putCall').toLowerCase();
    const k = nm.toUpperCase() + (pc ? ' (' + pc + ')' : ''), e = by.get(k) || { name: nm + (pc ? ' (' + pc + ')' : ''), v: 0, sh: 0 };
    e.v += v; e.sh += sh; by.set(k, e); total += v;
  }
  const rows = [...by.values()].sort((p, r) => r.v - p.v);
  return { status: 200, body: { cik, acc, table, total, count: rows.length, lines, rows: rows.slice(0, 50) }, keep: 86400 };
}

async function secApi(request, env, site, ctx) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: apiHeaders({ 'access-control-allow-methods': 'GET, HEAD, OPTIONS', 'access-control-max-age': '86400' }) });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'this address is read with GET.' }, { allow: 'GET, HEAD, OPTIONS' });
  const what = site.pathname.slice('/api/sec/'.length);
  if (!['company', 'facts', 'holdings', 'history', 'insiders'].includes(what)) return json(404, { error: 'the addresses here are /api/sec/company, /api/sec/facts, /api/sec/holdings, /api/sec/history and /api/sec/insiders.' });
  const cik = site.searchParams.get('cik') || '', acc = site.searchParams.get('acc') || '';
  if ((what === 'history' || what === 'insiders') && !/^\d{10}$/.test(cik)) return json(400, { error: 'give cik (ten digits).' });
  if (what !== 'company' && what !== 'history' && what !== 'insiders' && (!/^\d{10}$/.test(cik) || !/^\d{10}-\d{2}-\d{6}$/.test(acc))) return json(400, { error: 'give cik (ten digits) and acc (a filing number such as 0000320193-26-000020).' });
  const keyUrl = what === 'company'
    ? site.origin + '/api/sec/_c3/company?q=' + encodeURIComponent((site.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80)) + '&f=' + encodeURIComponent((site.searchParams.get('forms') || '').toUpperCase().slice(0, 60))
    : site.origin + '/api/sec/_c/' + what + '?cik=' + cik + '&acc=' + acc;
  const cacheKey = new Request(keyUrl), cache = caches.default, type = { 'content-type': 'application/json; charset=utf-8' };
  try { const hit = await cache.match(cacheKey); if (hit) return new Response(hit.body, { status: 200, headers: apiHeaders(type) }); } catch { /* no cache */ }
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const meter = env.LIMITER ? env.LIMITER.get(env.LIMITER.idFromName('sec')) : null;
  if (meter) {
    const verdict = await meter.check(ip, SEC_PER_CONNECTION, SEC_PER_MINUTE_TOTAL, SEC_DAY, false);
    if (verdict === 'rest') return json(503, { error: 'this service has reached its limit for today. It returns at midnight UTC.' }, { 'retry-after': '3600' });
    if (verdict !== 'ok') return json(429, { error: verdict === 'mine' ? 'this connection has reached its limit for today.' : 'too many requests. Wait one minute.' }, { 'retry-after': verdict === 'mine' ? '3600' : '60' });
  }
  let r;
  try { r = what === 'company' ? await secCompany(site) : what === 'facts' ? await secFacts(cik, acc) : what === 'history' ? await secHistory(cik) : what === 'insiders' ? await secInsiders(cik) : await secHoldings(cik, acc); }
  catch { return json(502, { error: 'the SEC did not answer in time. Try again in a minute.' }); }
  const body = JSON.stringify(r.body);
  if (r.status === 200 && r.keep) ctx.waitUntil(cache.put(cacheKey, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + r.keep } })).catch(() => {}));
  return new Response(body, { status: r.status, headers: apiHeaders(type) });
}

/*
 * /api/mkt/...: what the finance commands read. All GET, all public data, each from a fixed source and a fixed kind of question:
 *   /api/mkt/board?set=indices|commodities|currencies   a fixed list of symbols with level and day change (Yahoo Finance)
 *   /api/mkt/movers                                     the day's gainers, losers and most active US stocks (Yahoo Finance)
 *   /api/mkt/history?q=AAPL&range=1y                    one symbol's closes, dividends and splits (Yahoo Finance)
 *   /api/mkt/rates                                      Fed funds and SOFR (New York Fed), the Treasury curve (US Treasury), mortgage rates (Freddie Mac)
 * Yahoo Finance has no official public interface; these addresses are the ones its own pages use. Answers are kept for one
 * to thirty minutes, so many visitors asking the same thing cost one lookup. Limits: the same count as /api/sec.
 */
const MKT_SETS = {
  indices: [['^GSPC', 'S&P 500'], ['^DJI', 'Dow Jones'], ['^IXIC', 'Nasdaq Composite'], ['^RUT', 'Russell 2000'], ['^VIX', 'VIX volatility'], ['^GSPTSE', 'Toronto TSX'], ['^BVSP', 'Brazil Bovespa'], ['^MXX', 'Mexico IPC'],
    ['^FTSE', 'London FTSE 100'], ['^GDAXI', 'Germany DAX'], ['^FCHI', 'France CAC 40'], ['^STOXX50E', 'Euro Stoxx 50'], ['^N225', 'Japan Nikkei 225'], ['^HSI', 'Hong Kong Hang Seng'], ['000001.SS', 'Shanghai Composite'], ['^BSESN', 'India Sensex'], ['^KS11', 'Korea KOSPI'], ['^AXJO', 'Australia ASX 200']],
  commodities: [['CL=F', 'Crude oil, WTI'], ['BZ=F', 'Crude oil, Brent'], ['NG=F', 'Natural gas'], ['RB=F', 'Gasoline'], ['GC=F', 'Gold'], ['SI=F', 'Silver'], ['HG=F', 'Copper'], ['PL=F', 'Platinum'],
    ['ZC=F', 'Corn'], ['ZW=F', 'Wheat'], ['ZS=F', 'Soybeans'], ['KC=F', 'Coffee'], ['SB=F', 'Sugar'], ['CT=F', 'Cotton'], ['LE=F', 'Live cattle']],
  currencies: [['EURUSD=X', 'Euro'], ['GBPUSD=X', 'British pound'], ['USDJPY=X', 'Japanese yen'], ['USDCHF=X', 'Swiss franc'], ['USDCAD=X', 'Canadian dollar'], ['AUDUSD=X', 'Australian dollar'], ['NZDUSD=X', 'New Zealand dollar'],
    ['USDCNY=X', 'Chinese yuan'], ['USDMXN=X', 'Mexican peso'], ['USDINR=X', 'Indian rupee'], ['USDILS=X', 'Israeli shekel'], ['USDBRL=X', 'Brazilian real'], ['USDKRW=X', 'Korean won'], ['DX-Y.NYB', 'US dollar index'], ['BTC-USD', 'Bitcoin']],
};
const MKT_RANGES = { '1m': ['1mo', '1d'], '3m': ['3mo', '1d'], '6m': ['6mo', '1d'], ytd: ['ytd', '1d'], '1y': ['1y', '1d'], '2y': ['2y', '1wk'], '5y': ['5y', '1wk'], '10y': ['10y', '1mo'], max: ['max', '1mo'] };
const MKT_UA = 'Mozilla/5.0 (compatible; thecli.ai/1.0; +https://thecli.ai)';
const mktGet = (url, ms = 12000) => fetch(url, { headers: { 'user-agent': MKT_UA, accept: 'application/json, text/csv, */*' }, signal: AbortSignal.timeout(ms) });
const YH = 'https://query1.finance.yahoo.com';

async function mktBoard(site) {
  const set = MKT_SETS[site.searchParams.get('set') || ''];
  if (!set) return { status: 400, body: { error: 'give set: indices, commodities or currencies.' } };
  const r = await mktGet(YH + '/v7/finance/spark?range=1d&interval=1d&symbols=' + set.map(s => encodeURIComponent(s[0])).join(','));
  if (!r.ok) return { status: 502, body: { error: 'the market data source did not answer. Try again in a minute.' } };
  const by = new Map();
  for (const it of (((await r.json()).spark || {}).result || [])) { const m = it.response && it.response[0] && it.response[0].meta; if (m) by.set(it.symbol, m); }
  const rows = set.map(([sym, name]) => { const m = by.get(sym); return m && m.regularMarketPrice != null ? { symbol: sym, name, price: m.regularMarketPrice, prev: m.chartPreviousClose ?? m.previousClose ?? null, currency: m.currency || '', time: m.regularMarketTime || 0 } : null; }).filter(Boolean);
  return rows.length ? { status: 200, body: { rows }, keep: 60 } : { status: 502, body: { error: 'the market data source sent nothing to read.' } };
}

async function mktMovers() {
  const one = async id => {
    try {
      const r = await mktGet(YH + '/v1/finance/screener/predefined/saved?count=8&scrIds=' + id); if (!r.ok) return [];
      const q = ((((await r.json()).finance || {}).result || [])[0] || {}).quotes || [];
      return q.slice(0, 8).map(x => ({ symbol: String(x.symbol || '').slice(0, 12), name: String(x.shortName || x.longName || '').slice(0, 40), price: x.regularMarketPrice ?? null, pct: x.regularMarketChangePercent ?? null, volume: x.regularMarketVolume ?? null, cap: x.marketCap ?? null }));
    } catch { return []; }
  };
  const [gainers, losers, active] = await Promise.all([one('day_gainers'), one('day_losers'), one('most_actives')]);
  if (!gainers.length && !losers.length && !active.length) return { status: 502, body: { error: 'the market data source did not answer. Try again in a minute.' } };
  return { status: 200, body: { gainers, losers, active }, keep: 120 };
}

async function mktHistory(site) {
  const q = (site.searchParams.get('q') || '').trim().slice(0, 60), rg = MKT_RANGES[(site.searchParams.get('range') || '1y').toLowerCase()];
  if (!q) return { status: 400, body: { error: 'give q, a symbol or a company name.' } };
  if (!rg) return { status: 400, body: { error: 'range is one of ' + Object.keys(MKT_RANGES).join(', ') + '.' } };
  const chart = async sym => {
    const r = await mktGet(YH + '/v8/finance/chart/' + encodeURIComponent(sym) + '?range=' + rg[0] + '&interval=' + rg[1] + '&events=div%2Csplits');
    if (!r.ok) return null;
    const c = (((await r.json()).chart || {}).result || [])[0]; return c && c.meta && c.meta.regularMarketPrice != null ? c : null;
  };
  let c = null;
  if (/^[\w.^=-]{1,12}$/.test(q)) c = await chart(q.toUpperCase());
  if (!c) {
    /* Not a symbol: the name is looked up, and the first stock, fund or index found is used. */
    const r = await mktGet(YH + '/v1/finance/search?quotesCount=6&newsCount=0&q=' + encodeURIComponent(q));
    const found = r.ok ? ((await r.json()).quotes || []).filter(x => x.symbol) : [];
    /* A company's own shares come first, on a US exchange when there is one; then funds and indices; futures and the rest last. */
    const hit = found.find(x => x.quoteType === 'EQUITY' && !/\./.test(x.symbol)) || found.find(x => x.quoteType === 'EQUITY') || found.find(x => /ETF|INDEX|MUTUALFUND/.test(x.quoteType || '')) || found.find(x => /CURRENCY|FUTURE/.test(x.quoteType || ''));
    if (hit) c = await chart(hit.symbol);
  }
  if (!c) return { status: 404, body: { error: 'nothing by that symbol or name was found.' } };
  const m = c.meta, ts = c.timestamp || [], cl = (((c.indicators || {}).quote || [])[0] || {}).close || [], ev = c.events || {};
  const points = []; for (let i = 0; i < ts.length; i++) if (cl[i] != null) points.push([ts[i], Math.round(cl[i] * 10000) / 10000]);
  const dividends = Object.values(ev.dividends || {}).map(d => ({ t: d.date, amount: d.amount })).sort((a, b) => a.t - b.t);
  const splits = Object.values(ev.splits || {}).map(d => ({ t: d.date, ratio: String(d.splitRatio || (d.numerator + ':' + d.denominator)).slice(0, 12) })).sort((a, b) => a.t - b.t);
  return { status: 200, body: { symbol: m.symbol, name: String(m.longName || m.shortName || m.symbol).slice(0, 80), currency: m.currency || '', exchange: m.fullExchangeName || m.exchangeName || '', type: m.instrumentType || '',
    price: m.regularMarketPrice, time: m.regularMarketTime || 0, hi52: m.fiftyTwoWeekHigh ?? null, lo52: m.fiftyTwoWeekLow ?? null, range: Object.keys(MKT_RANGES).find(k => MKT_RANGES[k] === rg), points: points.slice(-600), dividends: dividends.slice(-40), splits: splits.slice(-10) }, keep: 300 };
}

async function mktRates() {
  const out = {}, year = new Date().getUTCFullYear();
  const csvRows = t => t.trim().split(/\r?\n/).map(l => l.split(',').map(c => c.replace(/^"|"$/g, '').trim()));
  const fed = (async () => {
    const r = await mktGet('https://markets.newyorkfed.org/api/rates/all/latest.json'); if (!r.ok) return;
    for (const x of ((await r.json()).refRates || [])) {
      if (x.type === 'EFFR') out.fed = { date: x.effectiveDate, rate: x.percentRate, from: x.targetRateFrom, to: x.targetRateTo };
      if (x.type === 'SOFR') out.sofr = { date: x.effectiveDate, rate: x.percentRate };
    }
  })();
  const curve = (async () => {
    const get = async y => { const r = await mktGet('https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/' + y + '/all?type=daily_treasury_yield_curve&field_tdr_date_value=' + y + '&page&_format=csv', 15000); return r.ok ? csvRows(await r.text()) : []; };
    let rows = await get(year); if (rows.length < 3) rows = rows.concat((await get(year - 1)).slice(1));
    if (rows.length < 2) return;
    const head = rows[0], a = rows[1], b = rows[2] || [];
    out.curve = { date: a[0], prevDate: b[0] || '', tenors: head.slice(1).map((t, i) => ({ t, v: a[i + 1] === '' ? null : Number(a[i + 1]), prev: b[i + 1] == null || b[i + 1] === '' ? null : Number(b[i + 1]) })).filter(x => x.v != null && !/1\.5/.test(x.t)) };
  })();
  const mort = (async () => {
    const r = await mktGet('https://www.freddiemac.com/pmms/docs/PMMS_history.csv', 15000); if (!r.ok) return;
    const rows = csvRows(await r.text()).filter(x => x[1]); const a = rows[rows.length - 1], b = rows[rows.length - 2];
    if (a && /\d/.test(a[1])) out.mortgageHistory = rows.slice(-53).filter(x => /\d/.test(x[1])).map(x => [x[0], Number(x[1])]);
    if (a && /\d/.test(a[1])) out.mortgage = { date: a[0], r30: Number(a[1]), r15: a[3] ? Number(a[3]) : null, prev30: b ? Number(b[1]) : null, prev15: b && b[3] ? Number(b[3]) : null };
  })();
  await Promise.all([fed, curve, mort].map(p => p.catch(() => {})));
  if (!out.fed && !out.curve && !out.mortgage) return { status: 502, body: { error: 'the rate sources did not answer. Try again in a minute.' } };
  return { status: 200, body: out, keep: out.fed && out.curve && out.mortgage ? 1800 : 0 };
}

async function mktApi(request, env, site, ctx) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: apiHeaders({ 'access-control-allow-methods': 'GET, HEAD, OPTIONS', 'access-control-max-age': '86400' }) });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'this address is read with GET.' }, { allow: 'GET, HEAD, OPTIONS' });
  const what = site.pathname.slice('/api/mkt/'.length);
  if (!['board', 'movers', 'history', 'rates'].includes(what)) return json(404, { error: 'the addresses here are /api/mkt/board, /api/mkt/movers, /api/mkt/history and /api/mkt/rates.' });
  const keyUrl = site.origin + '/api/mkt/_c/' + what + '?a=' + encodeURIComponent((site.searchParams.get('set') || site.searchParams.get('q') || '').trim().toLowerCase().slice(0, 60)) + '&b=' + encodeURIComponent((site.searchParams.get('range') || '').toLowerCase().slice(0, 8));
  const cacheKey = new Request(keyUrl), cache = caches.default, type = { 'content-type': 'application/json; charset=utf-8' };
  try { const hit = await cache.match(cacheKey); if (hit) return new Response(hit.body, { status: 200, headers: apiHeaders(type) }); } catch { /* no cache */ }
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const meter = env.LIMITER ? env.LIMITER.get(env.LIMITER.idFromName('mkt')) : null;
  if (meter) {
    const verdict = await meter.check(ip, SEC_PER_CONNECTION, SEC_PER_MINUTE_TOTAL, SEC_DAY, false);
    if (verdict === 'rest') return json(503, { error: 'this service has reached its limit for today. It returns at midnight UTC.' }, { 'retry-after': '3600' });
    if (verdict !== 'ok') return json(429, { error: verdict === 'mine' ? 'this connection has reached its limit for today.' : 'too many requests. Wait one minute.' }, { 'retry-after': verdict === 'mine' ? '3600' : '60' });
  }
  let r;
  try { r = what === 'board' ? await mktBoard(site) : what === 'movers' ? await mktMovers() : what === 'history' ? await mktHistory(site) : await mktRates(); }
  catch { return json(502, { error: 'the source did not answer in time. Try again in a minute.' }); }
  const body = JSON.stringify(r.body);
  if (r.status === 200 && r.keep) ctx.waitUntil(cache.put(cacheKey, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + r.keep } })).catch(() => {}));
  return new Response(body, { status: r.status, headers: apiHeaders(type) });
}

/*
 * Link previews. A link such as https://thecli.ai/?run=company+nike, pasted into Messages, Slack or a post, shows the command
 * as its title and a picture of the terminal with the command's real answer.
 *   - The page at / or /x with ?run= is the same page with its title and preview tags changed. Nothing runs for an ordinary visitor.
 *   - /og/run.png?c=<command> is the picture (1200 x 630 PNG). It runs the command the way /api/run does: same list of commands,
 *     same limits, same refusal of anything that looks like a key. A picture is kept for ten minutes.
 *   - A program that fetches previews (it names itself in its User-Agent) also gets the answer's first lines as the description.
 * The picture is drawn here: gray pixels, a font stored in src/og-font.js, and the PNG packed with the runtime's own compressor.
 */
const OG_W = 1200, OG_H = 630, OG_KEEP_S = 600;
const OG_PREVIEWERS = /facebookexternalhit|facebot|twitterbot|slackbot|slack-imgproxy|whatsapp|telegrambot|discordbot|linkedinbot|skypeuripreview|pinterest|redditbot|iframely|embedly|mastodon|bluesky|signal/i;
let ogGlyphs = null;
function ogFont(i) {
  if (!ogGlyphs) ogGlyphs = OG_FONTS.map(() => null);
  if (!ogGlyphs[i]) { const f = OG_FONTS[i], bin = atob(f.d), d = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) d[k] = bin.charCodeAt(k); ogGlyphs[i] = { w: f.w, h: f.h, d, at: new Map(Array.from(OG_CHARS).map((c, n) => [c, n])) }; }
  return ogGlyphs[i];
}
/* Which commands a link may show: one line, of a size /api/run takes, starting with a command that list allows, with no key in it. */
function ogCommand(raw) {
  const line = String(raw == null ? '' : raw).replace(/[\r\n\t]+/g, ' ').trim().replace(/^(npx|npm)\s+(brandfacts|bfp)\b/i, 'brandfacts');
  if (!line || line.length > 120 || KEYLIKE.test(line) || /[\x00-\x1f\x7f]/.test(line)) return '';
  const first = line.split(/\s+/)[0].toLowerCase();
  /* A link's picture runs its command: a pack of cards is opened by a person, never by a preview. */
  if (first === 'rip') return '';
  /* A team's name alone is a command too (it is read as "team <name>"). */
  return API_OK.has(first) || Object.values(SP_TEAMS).some(t => t.split(/[ -]/).includes(first)) || Object.prototype.hasOwnProperty.call(SP_ALIAS, first) ? line : '';
}
/* The answer as rows for the picture: the largest of three letter sizes that fits its columns, long sentences wrapped, the rest cut. */
function ogRows(cmd, output) {
  const src = String(output || '').replace(/\t/g, '  ').split('\n').map(l => l.replace(/\s+$/, '')).filter((l, i, a) => l || (i && a[i - 1]));
  while (src.length && !src[src.length - 1]) src.pop();
  const table = src.slice(0, 14).filter(l => l.length <= 68 && (/\S {2,}\S/.test(l) || /[\u2581-\u2588]/.test(l)));
  const need = Math.max(cmd.length + 6 > 55 ? 0 : cmd.length + 6, ...table.map(l => l.length), 20);
  let fi = OG_FONTS.findIndex(f => Math.floor((OG_W - 100) / f.w) >= need); if (fi < 0) fi = OG_FONTS.length - 1;
  const f = OG_FONTS[fi], cols = Math.floor((OG_W - 100) / f.w), max = Math.floor((OG_H - 80) / f.h) - 1, rows = [];
  for (const l of src) {
    if (rows.length >= max) break;
    const ch = Array.from(l);
    if (ch.length <= cols) { rows.push(l); continue; }
    if (/\S {2,}\S/.test(l) || !/ /.test(l)) { rows.push(ch.slice(0, cols - 1).join('') + '…'); continue; }
    let cur = '', n = 0;
    for (const w of l.split(' ')) {
      if (Array.from(cur).length + w.length + 1 > cols && cur) { if (++n === 3) { cur = Array.from(cur).slice(0, cols - 1).join('') + '…'; break; } rows.push(cur); cur = w; }
      else cur = cur ? cur + ' ' + w : w;
    }
    rows.push(cur);
  }
  const cut = rows.length > max || src.length > rows.length && rows.length >= max;
  return { fi, cols, rows: rows.slice(0, max), cut };
}
const OG_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function ogChunk(type, data) {
  const out = new Uint8Array(12 + data.length), v = new DataView(out.buffer);
  v.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); out.set(data, 8);
  let c = 0xffffffff; for (let i = 4; i < 8 + data.length; i++) c = OG_CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  v.setUint32(8 + data.length, (c ^ 0xffffffff) >>> 0); return out;
}
async function ogPng(cmd, output) {
  const { fi, cols, rows, cut } = ogRows(cmd, output), f = ogFont(fi), BG = 17, stride = OG_W + 1;
  const px = new Uint8Array(stride * OG_H).fill(BG); for (let y = 0; y < OG_H; y++) px[y * stride] = 0;
  const draw = (text, row, col, fg) => {
    for (const ch of Array.from(text)) {
      if (col >= cols) break;
      const x0 = 50 + col * f.w, y0 = 40 + row * f.h, code = ch.codePointAt(0); col++;
      if (ch === ' ') continue;
      if (code >= 0x2581 && code <= 0x2588) { const top = y0 + f.h - Math.round(f.h * (code - 0x2580) / 8); for (let y = top; y < y0 + f.h; y++) px.fill(fg, y * stride + 1 + x0, y * stride + 1 + x0 + f.w); continue; }
      if (!f.at.has(ch)) continue; /* a character the font lacks, such as an emoji, leaves its cell empty */
      const n = f.at.get(ch), base = n * f.w * f.h;
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        const k = base + y * f.w + x, a = k & 1 ? f.d[k >> 1] & 15 : f.d[k >> 1] >> 4;
        if (a) px[(y0 + y) * stride + 1 + x0 + x] = BG + Math.round((fg - BG) * a / 15);
      }
    }
    return col;
  };
  const shown = Array.from(cmd).length + 6 > cols ? Array.from(cmd).slice(0, cols - 7).join('') + '…' : cmd;
  draw(shown, 0, draw('cli $ ', 0, 0, 140), 255);
  rows.forEach((r, i) => draw(r, i + 1, 0, i === 0 ? 245 : /^source: /.test(r) ? 130 : 205));
  if (cut) draw('…', rows.length, Math.max(0, cols - 1), 130);
  const packed = new Uint8Array(await new Response(new Blob([px]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const head = new Uint8Array(13), hv = new DataView(head.buffer); hv.setUint32(0, OG_W); hv.setUint32(4, OG_H); head[8] = 8; head[9] = 0;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), ogChunk('IHDR', head), ogChunk('IDAT', packed), ogChunk('IEND', new Uint8Array(0))];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { png.set(p, o); o += p.length; }
  return png;
}
async function ogImage(request, env, site, ctx) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'this picture is read with GET.', { allow: 'GET, HEAD' });
  const plain = () => new Response(null, { status: 302, headers: { location: site.origin + '/og.png', 'cache-control': 'public, max-age=60' } });
  const cmd = ogCommand(site.searchParams.get('c'));
  if (site.pathname !== '/og/run.png' || !cmd) return plain();
  const cacheKey = new Request(site.origin + '/og/_c1/run.png?c=' + encodeURIComponent(cmd.toLowerCase())), cache = caches.default;
  const headers = { 'content-type': 'image/png', 'cache-control': 'public, max-age=' + OG_KEEP_S, 'x-content-type-options': 'nosniff', 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' };
  try { const hit = await cache.match(cacheKey); if (hit) return new Response(hit.body, { status: 200, headers }); } catch { /* no cache */ }
  let r; try { r = await runCommand(cmd, request, env, site, ctx); } catch { return plain(); }
  if (!r || r.error || r.status !== 0 || !String(r.output || '').trim()) return plain();
  let png; try { png = await ogPng(cmd, r.output); } catch { return plain(); }
  ctx.waitUntil(cache.put(cacheKey, new Response(png, { headers })).catch(() => {}));
  return new Response(png, { status: 200, headers });
}
/* The page for a link that carries a command: the same page, with the command in its title and preview tags. */
async function ogPage(request, env, site, ctx) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (site.pathname !== '/' && site.pathname !== '/x') return null;
  const cmd = ogCommand(site.searchParams.get('run'));
  if (!cmd) return null;
  const r = await env.ASSETS.fetch(new Request(new URL(site.pathname, site.origin), { method: 'GET', headers: { accept: request.headers.get('accept') || 'text/html' } }));
  if (!r.ok || !/text\/html/i.test(r.headers.get('content-type') || '')) return null;
  let about = 'Opens thecli.ai, a terminal in the browser, and runs: ' + cmd;
  if (OG_PREVIEWERS.test(request.headers.get('user-agent') || '')) {
    /* A preview fetcher waits only a few seconds, so the answer is given five; the picture carries it either way. */
    try {
      const got = await Promise.race([runCommand(cmd, request, env, site, ctx), new Promise(done => setTimeout(() => done(null), 5000))]);
      if (got && !got.error && got.status === 0) {
        const text = String(got.output || '').split('\n').map(l => l.replace(/\s{2,}/g, ' ').replace(/[\u2581-\u2588]+/g, '').trim()).filter(l => l && !/^source: /.test(l)).slice(0, 8).join(' · ');
        if (text) about = text.length > 240 ? text.slice(0, 239) + '…' : text;
      }
    } catch { /* the plain description stays */ }
  }
  const title = cmd + ' · thecli.ai', img = site.origin + '/og/run.png?c=' + encodeURIComponent(cmd), here = site.origin + site.pathname + '?run=' + encodeURIComponent(cmd).replace(/%20/g, '+');
  const set = v => ({ element(e) { e.setAttribute('content', v); } });
  const page = new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(title); } })
    .on('meta[property="og:title"]', set(title)).on('meta[property="og:description"]', set(about)).on('meta[name="description"]', set(about))
    .on('meta[property="og:url"]', set(here)).on('meta[property="og:image"]', set(img)).on('meta[name="twitter:image"]', set(img))
    .transform(r);
  const h = new Headers(r.headers); h.delete('content-length'); h.delete('etag'); h.delete('last-modified'); h.set('cache-control', 'public, max-age=300');
  return new Response(request.method === 'HEAD' ? null : page.body, { status: 200, headers: h });
}

/*
 * /api/sports/... and /api/ev/...: more of what the commands read. GET only, public data, fixed sources.
 *   /api/sports/team?q=knicks     a team: its record and place, last games, next games, and its division or conference table
 *   /api/sports/league?l=nba      a league: recent and coming games and every table (nba, nfl, mlb, nhl)
 *   /api/ev/tesla?zip=10014       Tesla Superchargers nearest a US ZIP code, a place name (q=) or a point (lat=&lon=)
 * Scores and tables come from ESPN, which has no official public interface: these are the addresses its own pages read.
 * Charger sites come from supercharge.info, a community list. Answers are kept for minutes (scores) to a day (chargers).
 */
const SP_LEAGUES = { nba: 'NBA', nfl: 'NFL', mlb: 'MLB', nhl: 'NHL' };
const SP_TEAMS = {
  nba: 'hawks celtics nets hornets bulls cavaliers mavericks nuggets pistons warriors rockets pacers clippers lakers grizzlies heat bucks timberwolves pelicans knicks thunder magic 76ers suns trail-blazers kings spurs raptors jazz wizards',
  nfl: 'cardinals falcons ravens bills panthers bears bengals browns cowboys broncos lions packers texans colts jaguars chiefs raiders chargers rams dolphins vikings patriots saints giants jets eagles steelers 49ers seahawks buccaneers titans commanders',
  mlb: 'diamondbacks braves orioles red-sox cubs white-sox reds guardians rockies tigers astros royals angels dodgers marlins brewers twins mets yankees athletics phillies pirates padres giants mariners cardinals rays rangers blue-jays nationals',
  nhl: 'ducks bruins sabres flames hurricanes blackhawks avalanche blue-jackets stars red-wings oilers panthers kings wild canadiens predators devils islanders rangers senators flyers penguins sharks kraken blues lightning maple-leafs canucks golden-knights capitals jets mammoth',
};
const SP_ALIAS = { cavs: 'cavaliers', mavs: 'mavericks', wolves: 'timberwolves', sixers: '76ers', blazers: 'trail blazers', pats: 'patriots', niners: '49ers', bucs: 'buccaneers', jags: 'jaguars', dbacks: 'diamondbacks', nats: 'nationals', 'a\'s': 'athletics', sox: 'red sox', jays: 'blue jays', habs: 'canadiens', canes: 'hurricanes', avs: 'avalanche', preds: 'predators', sens: 'senators', pens: 'penguins', bolts: 'lightning', leafs: 'maple leafs', knights: 'golden knights', caps: 'capitals', wings: 'red wings', jackets: 'blue jackets' };
const spGet = async path => { const r = await fetch('https://cdn.espn.com/core/' + path, { headers: { 'user-agent': MKT_UA, accept: 'application/json' }, signal: AbortSignal.timeout(14000) }); if (!r.ok) throw new Error('source ' + r.status); return r.json(); };
function spTables(j) {
  const out = [], walk = (g, above) => {
    if (!g) return;
    if (g.standings && Array.isArray(g.standings.entries)) {
      out.push({ name: String(g.name || above || '').slice(0, 40), teams: g.standings.entries.map(e => {
        const st = n => { const v = (e.stats || []).find(x => x.name === n || x.type === n); return v ? String(v.displayValue == null ? '' : v.displayValue).slice(0, 12) : ''; }, t = e.team || {};
        return { abbr: String(t.abbreviation || '').slice(0, 5), name: String(t.shortDisplayName || t.name || '').slice(0, 24), full: String(t.displayName || '').slice(0, 40), w: st('wins'), l: st('losses'), t: st('ties'), otl: st('otLosses'), pts: st('points'), pct: st('winPercent'), gb: st('gamesBehind'), streak: st('streak') };
      }) });
    }
    for (const k of g.groups || []) walk(k, g.name);
  };
  walk(j && j.content && j.content.standings, '');
  return out;
}
function spGames(j, into) {
  const sch = (j && j.content && j.content.schedule) || {};
  for (const day of Object.values(sch)) for (const g of (day && day.games) || []) {
    const c = (g.competitions || [])[0]; if (!c || !g.id) continue;
    const side = h => { const t = (c.competitors || []).find(x => x.homeAway === h) || {}; return { abbr: String((t.team || {}).abbreviation || '').slice(0, 5), name: String((t.team || {}).shortDisplayName || (t.team || {}).name || '').slice(0, 24), score: t.score == null ? '' : String(typeof t.score === 'object' ? (t.score.displayValue || '') : t.score).slice(0, 4), win: t.winner === true }; };
    const ty = (g.status && g.status.type) || {};
    into.set(String(g.id), { t: g.date, state: ty.state || '', detail: String(ty.shortDetail || ty.detail || ty.description || '').slice(0, 28), home: side('home'), away: side('away') });
  }
}
async function spLeague(lg, site, ctx) {
  const cache = caches.default, key = new Request(site.origin + '/api/sports/_d2/' + lg);
  try { const hit = await cache.match(key); if (hit) return await hit.json(); } catch { /* no cache */ }
  const games = new Map(), ymd = d => d.toISOString().slice(0, 10).replace(/-/g, ''), now = Date.now();
  const first = await spGet(lg + '/schedule?xhr=1'); spGames(first, games);
  let more;
  if (lg === 'nfl') {
    /* Football is kept by week: this week, the three before it and the one after. */
    const p = (first.content && first.content.parameters) || {}, w = +p.week || 0, st = +p.seasontype || 2;
    more = [w - 3, w - 2, w - 1, w + 1].filter(n => n >= 1 && n <= (st === 2 ? 18 : 5)).map(n => lg + '/schedule?xhr=1&seasontype=' + st + '&week=' + n);
  } else more = [14, 7].map(n => lg + '/schedule?xhr=1&date=' + ymd(new Date(now - n * 864e5)));
  const got = await Promise.all([spGet(lg + '/standings?xhr=1').catch(() => null), ...more.map(u => spGet(u).catch(() => null))]);
  for (const j of got.slice(1)) if (j) spGames(j, games);
  let tables = got[0] ? spTables(got[0]) : [];
  if (!tables.length && lg === 'nhl') {
    /* Hockey tables come from the league's own address. */
    try {
      const r = await fetch('https://api-web.nhle.com/v1/standings/now', { headers: { 'user-agent': MKT_UA, accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
      const by = new Map(), tx = v => String((v && v.default) || v || '');
      for (const t of (r.ok ? (await r.json()).standings : []) || []) {
        const k = tx(t.divisionName) + ' Division'; if (!by.has(k)) by.set(k, []);
        by.get(k).push({ seq: +t.divisionSequence || 99, abbr: tx(t.teamAbbrev).slice(0, 5), name: tx(t.teamCommonName).slice(0, 24), full: tx(t.teamName).slice(0, 40), w: String(t.wins ?? ''), l: String(t.losses ?? ''), t: '', otl: String(t.otLosses ?? ''), pts: String(t.points ?? ''), pct: '', gb: '', streak: t.streakCode ? t.streakCode + (t.streakCount || '') : '' });
      }
      tables = [...by.entries()].map(([name, teams]) => ({ name, teams: teams.sort((a, b) => a.seq - b.seq).map(({ seq, ...t }) => t) }));
    } catch { /* no tables */ }
  }
  const d = { league: lg, tables, games: [...games.values()].filter(g => g.t).sort((a, b) => (a.t < b.t ? -1 : 1)), at: now };
  if (d.tables.length || d.games.length) ctx.waitUntil(cache.put(key, new Response(JSON.stringify(d), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=180' } })).catch(() => {}));
  return d;
}
function spPick(d, n) {
  const live = d.games.filter(g => g.state === 'in'), done = d.games.filter(g => g.state === 'post'), next = d.games.filter(g => g.state === 'pre' && Date.parse(g.t) > Date.now() - 6 * 36e5);
  return { live, recent: done.slice(-n), next: next.slice(0, n) };
}
async function sportsApi(what, site, ctx) {
  if (what === 'league') {
    const lg = (site.searchParams.get('l') || '').toLowerCase();
    if (!SP_LEAGUES[lg]) return { status: 400, body: { error: 'give l: nba, nfl, mlb or nhl.' } };
    const d = await spLeague(lg, site, ctx);
    if (!d.tables.length && !d.games.length) return { status: 502, body: { error: 'the scores source did not answer. Try again in a minute.' } };
    /* The league view: games from the last day or two and the next ones, not the whole three weeks. */
    const now = Date.now(), near = d.games.filter(g => { const t = Date.parse(g.t); return g.state === 'in' || (t > now - (lg === 'nfl' ? 6 : 1.5) * 864e5 && t < now + (lg === 'nfl' ? 6 : 1.5) * 864e5); });
    return { status: 200, body: { league: SP_LEAGUES[lg], games: near.slice(0, 24), tables: d.tables }, keep: 60 };
  }
  let q = (site.searchParams.get('q') || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!q) return { status: 400, body: { error: 'give q, a team name such as knicks.' } };
  let only = ''; const m = /^(nba|nfl|mlb|nhl) (.+)$/.exec(q) || /^(.+) (nba|nfl|mlb|nhl)$/.exec(q); if (m) { only = SP_LEAGUES[m[1]] ? m[1] : m[2]; q = SP_LEAGUES[m[1]] ? m[2] : m[1]; }
  const words = q.split(' '), last2 = words.slice(-2).join(' '), last1 = words[words.length - 1], found = [];
  /* The longest reading of the name that is a team wins: "white sox" before "sox", a full nickname before a short form. */
  for (const c of [words.length > 1 ? last2 : '', SP_ALIAS[last2], last1, SP_ALIAS[last1]].filter(Boolean)) {
    for (const lg of Object.keys(SP_TEAMS)) { if (only && only !== lg) continue; if (SP_TEAMS[lg].split(' ').map(t => t.replace(/-/g, ' ')).includes(c)) found.push([lg, c]); }
    if (found.length) break;
  }
  if (!found.length) return { status: 404, body: { error: 'no team by that name in the NBA, NFL, MLB or NHL. Use the team name, such as knicks or yankees.' } };
  const teams = [];
  for (const [lg, name] of found.slice(0, 2)) {
    const d = await spLeague(lg, site, ctx);
    let table = null, row = null;
    for (const t of d.tables) { const r = t.teams.find(x => x.name.toLowerCase() === name || x.full.toLowerCase().endsWith(' ' + name)); if (r) { table = t; row = r; break; } }
    if (!row) continue;
    const is = t => t.abbr === row.abbr || t.name.toLowerCase() === row.name.toLowerCase();
    const mine = { ...d, games: d.games.filter(g => is(g.home) || is(g.away)).map(g => ({ ...g, mine: is(g.home) ? 'home' : 'away' })) }, p = spPick(mine, 5);
    teams.push({ league: SP_LEAGUES[lg], team: row, place: table.teams.indexOf(row) + 1, table, live: p.live, recent: p.recent, next: p.next.slice(0, 3) });
  }
  if (!teams.length) return { status: 502, body: { error: 'the scores source did not answer. Try again in a minute.' } };
  return { status: 200, body: { teams }, keep: 60 };
}

async function evSites(site, ctx) {
  const cache = caches.default, key = new Request(site.origin + '/api/ev/_d1/tesla');
  try { const hit = await cache.match(key); if (hit) return await hit.json(); } catch { /* no cache */ }
  const r = await fetch('https://supercharge.info/service/supercharge/allSites', { headers: { 'user-agent': MKT_UA, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('source ' + r.status);
  const all = await r.json(), cut = (v, n) => String(v == null ? '' : v).slice(0, n);
  const list = all.filter(s => (s.status === 'OPEN' || s.status === 'EXPANDING') && s.gps && s.address).map(s => [cut(s.name, 50), cut(s.address.street, 60), cut(s.address.city, 40), cut(s.address.state, 20), cut(s.address.zip, 12), cut(s.address.country, 30), +s.gps.latitude, +s.gps.longitude, +s.stallCount || 0, +s.powerKilowatt || 0, s.otherEVs ? 1 : 0, cut(s.facilityName, 40)]);
  if (list.length > 1000) ctx.waitUntil(cache.put(key, new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' } })).catch(() => {}));
  return list;
}
async function evApi(site, ctx) {
  const zip = (site.searchParams.get('zip') || '').trim(), q = (site.searchParams.get('q') || '').trim().slice(0, 60);
  let lat = Number(site.searchParams.get('lat')), lon = Number(site.searchParams.get('lon')), place = '';
  if (zip) {
    if (!/^\d{5}$/.test(zip)) return { status: 400, body: { error: 'zip is five digits.' } };
    const r = await mktGet('https://api.zippopotam.us/us/' + zip); if (!r.ok) return { status: 404, body: { error: 'no US ZIP code ' + zip + ' was found.' } };
    const p = ((await r.json()).places || [])[0]; if (!p) return { status: 404, body: { error: 'no US ZIP code ' + zip + ' was found.' } };
    lat = +p.latitude; lon = +p.longitude; place = p['place name'] + ', ' + p['state abbreviation'] + ' ' + zip;
  } else if (q) {
    const r = await mktGet('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' + encodeURIComponent(q)); const g = r.ok ? ((await r.json()).results || [])[0] : null;
    if (!g) return { status: 404, body: { error: 'no place named "' + q.replace(/[<>"]/g, '') + '" was found. Use a city or a US ZIP code.' } };
    lat = g.latitude; lon = g.longitude; place = [g.name, g.admin1, g.country_code].filter(Boolean).join(', ');
  } else if (!site.searchParams.get('lat') || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return { status: 400, body: { error: 'give zip, q (a place) or lat and lon.' } };
  const list = await evSites(site, ctx), R = Math.PI / 180, cl = Math.cos(lat * R);
  const near = list.map(s => { const dy = (s[6] - lat) * R, dx = (s[7] - lon) * R * cl; return [Math.sqrt(dx * dx + dy * dy) * 3958.8, s]; }).sort((a, b) => a[0] - b[0]).slice(0, 8)
    .map(([mi, s]) => ({ miles: Math.round(mi * 10) / 10, name: s[0], street: s[1], city: s[2], state: s[3], zip: s[4], country: s[5], lat: s[6], lon: s[7], stalls: s[8], kw: s[9], open: !!s[10], at: s[11] }));
  return { status: 200, body: { place, lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4, sites: near }, keep: zip || q ? 3600 : 0 };
}
async function openApi(request, env, site, ctx) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: apiHeaders({ 'access-control-allow-methods': 'GET, HEAD, OPTIONS', 'access-control-max-age': '86400' }) });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'this address is read with GET.' }, { allow: 'GET, HEAD, OPTIONS' });
  const path = site.pathname, ok = ['/api/sports/team', '/api/sports/league', '/api/ev/tesla'];
  if (!ok.includes(path)) return json(404, { error: 'the addresses here are ' + ok.join(', ') + '.' });
  const args = ['q', 'l', 'zip', 'lat', 'lon'].map(k => (site.searchParams.get(k) || '').trim().toLowerCase().slice(0, 60)).join('|');
  const cacheKey = new Request(site.origin + path.replace('/api/', '/api/_c2/') + '?a=' + encodeURIComponent(args)), cache = caches.default, type = { 'content-type': 'application/json; charset=utf-8' };
  try { const hit = await cache.match(cacheKey); if (hit) return new Response(hit.body, { status: 200, headers: apiHeaders(type) }); } catch { /* no cache */ }
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const meter = env.LIMITER ? env.LIMITER.get(env.LIMITER.idFromName('open')) : null;
  if (meter) {
    const verdict = await meter.check(ip, SEC_PER_CONNECTION, SEC_PER_MINUTE_TOTAL, SEC_DAY, false);
    if (verdict === 'rest') return json(503, { error: 'this service has reached its limit for today. It returns at midnight UTC.' }, { 'retry-after': '3600' });
    if (verdict !== 'ok') return json(429, { error: verdict === 'mine' ? 'this connection has reached its limit for today.' : 'too many requests. Wait one minute.' }, { 'retry-after': verdict === 'mine' ? '3600' : '60' });
  }
  /* A source that drops one request usually answers the next: ask twice before giving up. */
  const ask = () => path === '/api/ev/tesla' ? evApi(site, ctx) : sportsApi(path.slice('/api/sports/'.length), site, ctx);
  let r;
  try { r = await ask(); }
  catch { await new Promise(done => setTimeout(done, 700)); try { r = await ask(); } catch { return json(502, { error: 'the source did not answer in time. Try again in a minute.' }); } }
  const body = JSON.stringify(r.body);
  if (r.status === 200 && r.keep) ctx.waitUntil(cache.put(cacheKey, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + r.keep } })).catch(() => {}));
  return new Response(body, { status: r.status, headers: apiHeaders(type) });
}

async function apiRun(request, env, site, ctx) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: apiHeaders({ 'access-control-allow-methods': 'GET, HEAD, OPTIONS', 'access-control-max-age': '86400' }) });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'this address is read with GET.' }, { allow: 'GET, HEAD, OPTIONS' });
  const cmd = site.searchParams.get('cmd') ?? site.searchParams.get('run') ?? site.searchParams.get('q');
  if (site.pathname !== '/api/run' || cmd == null) return json(200, API_ABOUT(site));
  const r = await runCommand(cmd, request, env, site, ctx);
  if (r.error) return json(r.code, { error: r.error }, r.retry ? { 'retry-after': String(r.retry) } : {});
  if (site.searchParams.get('format') === 'text') return new Response(r.output + '\n', { status: 200, headers: apiHeaders({ 'content-type': 'text/plain; charset=utf-8', 'x-cli-status': String(r.status) }) });
  return json(200, r);
}

/* The same two things as a Model Context Protocol server (streamable HTTP, no session, no sign-in). */
const MCP_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MCP_TOOLS = [
  { name: 'run_command', title: 'Run a thecli.ai command',
    description: 'Runs one terminal command on thecli.ai and returns the text it printed. Commands read public information (weather, dig, stock, chart, indices, movers, rates, mortgage, company, financials, insiders, econ, team scores such as knicks, nba, nfl, directions, near, tesla charging, artist, album, song, interactions, delays, country, SEC filings as 10q, 10k, 8k and 13f, flight, wiki, movie, news, medicine as "drug", trials, pubmed, brandfacts) or work on text (jq, base64, grep, sort, calc). Pipes work: "wiki unix | head -3". Call list_commands for the full list. Linux, Node and Python are not here; they run in a browser at https://thecli.ai/agent.',
    inputSchema: { type: 'object', properties: { command: { type: 'string', description: 'One command line, at most 300 characters. Example: weather london', maxLength: API_MAX_IN } }, required: ['command'], additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true } },
  { name: 'list_commands', title: 'List thecli.ai commands',
    description: 'Lists every command run_command accepts, with a one-line description of each.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } },
];
async function mcpCall(msg, request, env, site, ctx) {
  const ok = result => ({ jsonrpc: '2.0', id: msg.id, result }), bad = (code, message) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return bad(-32600, 'this is not a JSON-RPC 2.0 request.');
  if (msg.id === undefined) return null;                                   // a notification gets no answer
  const p = msg.params && typeof msg.params === 'object' ? msg.params : {};
  if (msg.method === 'initialize') {
    return ok({ protocolVersion: MCP_VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : MCP_VERSIONS[0], capabilities: { tools: {} },
      serverInfo: { name: 'thecli.ai', title: 'thecli.ai terminal', version: '1.0.0' },
      instructions: 'Use run_command to run one terminal command that reads public information or works on text. Use list_commands to see what is offered.' });
  }
  if (msg.method === 'ping') return ok({});
  if (msg.method === 'tools/list') return ok({ tools: MCP_TOOLS });
  if (msg.method === 'tools/call') {
    const args = p.arguments && typeof p.arguments === 'object' ? p.arguments : {};
    if (p.name === 'list_commands') {
      const sh = shell(request, env, site, ctx, 'unknown', { n: 0 });
      const seen = new Set(), lines = [];
      for (const c of Object.values(sh.CM)) { if (seen.has(c.name) || c.hidden) continue; seen.add(c.name); lines.push((c.u || c.name) + ' - ' + c.desc); }
      return ok({ content: [{ type: 'text', text: lines.sort().join('\n') }], isError: false });
    }
    if (p.name === 'run_command') {
      if (typeof args.command !== 'string') return bad(-32602, 'run_command takes one text argument named command.');
      const r = await runCommand(args.command, request, env, site, ctx);
      if (r.error) return ok({ content: [{ type: 'text', text: r.error }], isError: true });
      return ok({ content: [{ type: 'text', text: r.output || '(no output)' }], isError: r.status !== 0 });
    }
    return bad(-32602, 'there is no tool with that name.');
  }
  return bad(-32601, 'this server offers initialize, ping, tools/list and tools/call.');
}
async function mcp(request, env, site, ctx) {
  const cors = { 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id', 'access-control-max-age': '86400' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: apiHeaders(cors) });
  if (request.method !== 'POST') return json(405, { error: 'this is a Model Context Protocol server. Send JSON-RPC with POST. A plain address to run a command is ' + site.origin + '/api/run?cmd=help' }, { allow: 'POST, OPTIONS' });
  if (Number(request.headers.get('content-length') || 0) > 65536) return json(413, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'the request is larger than 64 KB.' } });
  let body;
  try { const text = await request.text(); if (text.length > 65536) throw 0; body = JSON.parse(text); }
  catch { return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'the request could not be read as JSON.' } }); }
  if (Array.isArray(body)) {
    if (!body.length || body.length > 5) return json(400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'send one to five requests.' } });
    const out = []; for (const m of body) { const r = await mcpCall(m, request, env, site, ctx); if (r) out.push(r); }
    return out.length ? json(200, out, cors) : new Response(null, { status: 202, headers: apiHeaders(cors) });
  }
  const r = await mcpCall(body, request, env, site, ctx);
  return r ? json(200, r, cors) : new Response(null, { status: 202, headers: apiHeaders(cors) });
}

async function framed(request, env, csp, maxAge) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'these files are read with GET.', { allow: 'GET, HEAD' });
  const r = await env.ASSETS.fetch(request);
  const h = new Headers(r.headers);
  /* In embed mode the terminal sits inside another site's page, so its boxes have that site as an ancestor too. */
  h.set('content-security-policy', new URL(request.url).searchParams.get('embed') === '1' ? csp.replace("frame-ancestors 'self'", 'frame-ancestors *') : csp);
  /* On the isolated page (/linux64) a frame loads only if it carries this header too. */
  if (new URL(request.url).searchParams.get('iso') === '1') h.set('cross-origin-embedder-policy', 'require-corp');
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
  async fetch(request, env, ctx) {
    const site = new URL(request.url);
    /* One address: www.thecli.ai goes to thecli.ai. */
    if (site.hostname === 'www.thecli.ai') { site.hostname = 'thecli.ai'; return new Response(null, { status: 301, headers: { location: site.href, 'cache-control': 'public, max-age=86400' } }); }
    if (site.pathname === '/relay') {
      try { return await relay(request, env, site, ctx); } catch { return reply(500, 'the relay could not finish this request.'); }
    }
    if (site.pathname.startsWith('/node/')) return framed(request, env, boxCsp(site.origin), 3600);
    if (site.pathname.startsWith('/vm/')) return framed(request, env, vmCsp(site.origin), 86400);
    if (site.pathname.startsWith('/py/')) return framed(request, env, pyCsp(site.origin), 86400);
    if (site.pathname === '/linux64' || site.pathname.startsWith('/vm64/')) return vm64(request, env, site);
    if (site.pathname.startsWith('/api/sports/') || site.pathname.startsWith('/api/ev/')) { try { return await openApi(request, env, site, ctx); } catch { return json(500, { error: 'the data could not be gathered.' }); } }
    if (site.pathname.startsWith('/api/mkt/')) { try { return await mktApi(request, env, site, ctx); } catch { return json(500, { error: 'the market data could not be gathered.' }); } }
    if (site.pathname.startsWith('/api/sec/')) { try { return await secApi(request, env, site, ctx); } catch { return json(500, { error: 'the SEC data could not be gathered.' }); } }
    if (site.pathname === '/api' || site.pathname.startsWith('/api/')) { try { return await apiRun(request, env, site, ctx); } catch { return json(500, { error: 'the command could not finish.' }); } }
    if (site.pathname === '/mcp') { try { return await mcp(request, env, site, ctx); } catch { return json(500, { jsonrpc: '2.0', id: null, error: { code: -32603, message: 'the server could not finish this request.' } }); } }
    if (site.pathname === '/agent' || site.pathname === '/embed') return hostedPage(request, env, site, site.pathname === '/embed');
    if (site.pathname.startsWith('/og/')) { try { return await ogImage(request, env, site, ctx); } catch { return new Response(null, { status: 302, headers: { location: site.origin + '/og.png' } }); } }
    const agentPage = await mobian(request, env, site);
    if (agentPage) return agentPage;
    if (site.searchParams.has('run')) { try { const p = await ogPage(request, env, site, ctx); if (p) return p; } catch { /* the plain page is served */ } }
    return env.ASSETS.fetch(request);
  },
};
