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
const VM64_PARTS = { 'qemu-system-x86_64.wasm': [2, 'application/wasm'], 'load-rootfs.data': [5, 'application/octet-stream'] };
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
async function vm64(request, env, site) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'these files are read with GET.', { allow: 'GET, HEAD' });
  const name = site.pathname === '/linux64' ? null : site.pathname.slice('/vm64/'.length);
  const big = name && Object.prototype.hasOwnProperty.call(VM64_PARTS, name) ? VM64_PARTS[name] : null;
  if (!big) {
    const r = await env.ASSETS.fetch(new Request(new URL(site.pathname, site.origin), request));
    const h = vm64Headers(new Headers(r.headers), site.origin);
    h.delete('x-frame-options');
    if (r.ok) h.set('cache-control', name === null ? 'no-cache' : 'public, max-age=86400');
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
  }
  const urls = Array.from({ length: big[0] }, (_, i) => new URL('/vm64/' + name + '.part' + String(i).padStart(2, '0'), site.origin));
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

async function framed(request, env, csp, maxAge) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'these files are read with GET.', { allow: 'GET, HEAD' });
  const r = await env.ASSETS.fetch(request);
  const h = new Headers(r.headers);
  /* In embed mode the terminal sits inside another site's page, so its boxes have that site as an ancestor too. */
  h.set('content-security-policy', new URL(request.url).searchParams.get('embed') === '1' ? csp.replace("frame-ancestors 'self'", 'frame-ancestors *') : csp);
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
    if (site.pathname === '/agent' || site.pathname === '/embed') return hostedPage(request, env, site, site.pathname === '/embed');
    const agentPage = await mobian(request, env, site);
    if (agentPage) return agentPage;
    return env.ASSETS.fetch(request);
  },
};
