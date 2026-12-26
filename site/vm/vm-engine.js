/*
 * thecli.ai: the Linux machine.
 * A real 32-bit Linux boots here on the v86 emulator (BSD-2-Clause), inside a sandboxed frame
 * with its own empty origin. It talks to the terminal page through its serial console, as text
 * messages. The frame itself has no network access: web requests made inside the machine are
 * handed to the terminal page, which sends them through the site's rate-limited relay.
 */
import { V86 } from './libv86.mjs';
const send = m => parent.postMessage(Object.assign({ vm: 1 }, m), '*');
const MARK = '<<thecli>>';
/* ?full=1 starts the full machine: Alpine Linux with a package manager, restored from a snapshot. */
const QS = new URLSearchParams(location.search);
const FULL = QS.has('full');
/* ?mem=512 is the bigger full machine, for a desktop. */
const MEM = QS.get('mem') === '512' ? 512 : 256;
let RESTORED = false;
let emu = null, started = 0;
const enc = new TextEncoder();
/* Three shells, one per serial port: the first is the main terminal, the others are extra tabs. */
const CH = [0, 1, 2].map(n => ({ n, buf: '', ready: false, job: null, raw: false, t: 0, bg: 0, dec: new TextDecoder('utf-8'), one: new Uint8Array(1) }));
const tx = (c, text) => emu.serial_send_bytes(c.n, enc.encode(String(text)));
/* Each shell reads this file when it starts. It turns echo off, sets the prompt the page looks for, and adds the web helpers:
   the machine's wget speaks plain http, and the relay upgrades every request to https on the way out. */
const RC64 = 'c3R0eSAtZWNobyAyPi9kZXYvbnVsbApQUzE9Jzw8dGhlY2xpPj4nCmV4cG9ydCBURVJNPWR1bWIgUEFHRVI9Y2F0IEdJVF9QQUdFUj1jYXQKd2dldCgpeyBsb2NhbCBhIG49JCM7IHdoaWxlIFsgJG4gLWd0IDAgXTsgZG8gYT0kMTsgc2hpZnQ7IGNhc2UgJGEgaW4gaHR0cHM6Ly8qKSBhPWh0dHA6Ly8ke2EjaHR0cHM6Ly99OzsgZXNhYzsgc2V0IC0tICIkQCIgIiRhIjsgbj0kKChuLTEpKTsgZG9uZTsgY29tbWFuZCB3Z2V0ICIkQCI7IH0KY3VybCgpeyBsb2NhbCBhIHU9OyBmb3IgYSBpbiAiJEAiOyBkbyBjYXNlICRhIGluIC0qKSA7OyAqKSB1PSRhOzsgZXNhYzsgZG9uZTsgWyAtbiAiJHUiIF0gfHwgeyBlY2hvICd1c2FnZTogY3VybCA8YWRkcmVzcz4nOyByZXR1cm4gMjsgfTsgY2FzZSAkdSBpbiAqOi8vKikgOzsgKikgdT1odHRwOi8vJHU7OyBlc2FjOyB3Z2V0IC1xTy0gIiR1IjsgfQo=';
const SPAWN = 'for t in 1 2; do (while :; do ENV=$R setsid sh -c "exec sh </dev/ttyS$t >/dev/ttyS$t 2>&1"; sleep 1; done) >/dev/null 2>&1 & done';

/* Send what is waiting, except a tail that could be the start of the prompt mark. */
function flush(c) {
  c.t = 0;
  if (!c.job) return;
  let keep = 0;
  for (let n = Math.min(MARK.length - 1, c.buf.length); n > 0; n--) if (MARK.startsWith(c.buf.slice(-n))) { keep = n; break; }
  const out = c.buf.slice(0, c.buf.length - keep);
  c.buf = c.buf.slice(c.buf.length - keep);
  if (out) send({ id: c.job, out });
}
/* Output that arrives while no command is running comes from a background job. */
function flushBg(c) {
  c.bg = 0;
  if (c.job || !c.ready) return;
  const out = c.buf.split(MARK).join('');
  c.buf = '';
  if (out.trim()) send({ bg: 1, ch: c.n, out });
}

function onChar(c, ch) {
  c.buf += ch;
  if (!c.ready) {
    if (c.n > 0 || FULL || RESTORED) {
      /* The console can print a late kernel message after the prompt, so the mark is looked for anywhere, not only at the end. */
      if ((c.n > 0 || started) && c.buf.includes(MARK)) { c.ready = true; c.buf = ''; send(c.n ? { chready: c.n } : { ready: 1 }); if (!c.n) setTimeout(poke, 200); }
      else if (c.buf.length > 8000) c.buf = c.buf.slice(-200);
      return;
    }
    if (/[%#$] $/.test(c.buf) && !started) { started = 1; tx(c, "R=/tmp/.rc; echo " + RC64 + " | base64 -d > $R; . $R; cd /root 2>/dev/null; (ifconfig eth0 up && udhcpc -i eth0 -n -q -t 3 -T 1) >/dev/null 2>&1; " + SPAWN + "; echo\n"); c.buf = ''; }
    else if (started && c.buf.includes(MARK)) { c.ready = true; c.buf = ''; send({ ready: 1 }); setTimeout(poke, 200); }
    return;
  }
  if (!c.job) { if (c.buf.length > 20000) c.buf = c.buf.slice(-4000); if (!c.bg) c.bg = setTimeout(() => flushBg(c), 250); return; }
  const i = c.buf.indexOf(MARK);
  if (i < 0 && c.raw) { if (!c.t) c.t = setTimeout(() => flush(c), 12); return; }
  if (i >= 0) { const out = c.buf.slice(0, i); c.buf = c.buf.slice(i + MARK.length); if (out) send({ id: c.job, out }); if (c.t) { clearTimeout(c.t); c.t = 0; } const id = c.job; c.job = null; c.raw = false; send({ id, done: 1 }); }
  else if (c.buf.length > MARK.length && (ch === '\n' || c.buf.length > 512)) { if (c.t) clearTimeout(c.t); const keep = c.buf.length - MARK.length; send({ id: c.job, out: c.buf.slice(0, keep) }); c.buf = c.buf.slice(keep); c.t = setTimeout(() => flush(c), 80); }
  /* A prompt such as ">>> " ends without a new line: send what is waiting after a short pause. */
  else if (!c.t) c.t = setTimeout(() => flush(c), 80);
}
/* The extra shells answer an empty line with their prompt mark once they are up. */
let pokes = 0;
function poke() { let wait = false; for (const c of CH) if (c.n && !c.ready) { wait = true; tx(c, '\n'); } if (wait && ++pokes < 20) setTimeout(poke, 700); }

/* Web requests from the machine leave through the terminal page, which sends them over the site's rate-limited relay. */
const pending = {};
let rid = 0;
function netFetch(url, opts) {
  return new Promise(resolve => {
    const id = ++rid;
    const headers = {};
    try { new Headers(opts && opts.headers || {}).forEach((v, k) => { headers[k] = v; }); } catch (e) { /* no headers */ }
    /* A request body travels as bytes, so a compressed or binary upload arrives unchanged. */
    let body = null, bodyBuf = null;
    if (opts && opts.body) { try { if (typeof opts.body === 'string') body = opts.body; else { const u = opts.body instanceof ArrayBuffer ? new Uint8Array(opts.body) : new Uint8Array(opts.body.buffer, opts.body.byteOffset, opts.body.byteLength); bodyBuf = u.slice().buffer; } } catch (e) { body = null; } }
    const timer = setTimeout(() => { delete pending[id]; resolve(new Response('The request took longer than 30 seconds.\n', { status: 504, statusText: 'Timeout' })); }, 30000);
    pending[id] = r => { clearTimeout(timer); resolve(new Response(r.status === 204 || r.status === 304 ? null : r.buf, { status: r.status >= 200 && r.status < 600 ? r.status : 502, headers: r.headers || {} })); };
    const msg = { vm: 1, net: 1, rid: id, url: String(url), method: String(opts && opts.method || 'GET').toUpperCase(), headers, body, bodyBuf };
    parent.postMessage(msg, '*', bodyBuf ? [bodyBuf] : []);
  });
}

function boot(state) {
  RESTORED = !!state;
  /* A restored machine reloads or restarts its network card, so the card and this page agree again. */
  const wake = () => { if (started) return; started = 1; setTimeout(() => tx(CH[0], 'hwclock -s 2>/dev/null; (rmmod ne2k-pci; modprobe ne2k-pci; ifconfig eth0 down; ifconfig eth0 up; udhcpc -i eth0 -n -q -t 5 -T 1) >/dev/null 2>&1\n'), 300); };
  const u = p => new URL(p, import.meta.url).href;
  if (FULL) {
    emu = new V86({
      wasm_path: u('./v86.wasm'),
      memory_size: MEM * 1024 * 1024,
      vga_memory_size: 2 * 1024 * 1024,
      bios: { url: u('./seabios.bin') },
      vga_bios: { url: u('./vgabios.bin') },
      filesystem: { baseurl: u('./full/flat/'), basefs: u('./full/fs.json') },
      initial_state: state ? { buffer: state } : { url: u(MEM === 512 ? './full/state512.bin.zst' : './full/state.bin.zst') },
      net_device: { type: 'ne2k', relay_url: 'fetch' },
      uart1: true, uart2: true,
      autostart: true,
      disable_keyboard: true, disable_mouse: true, disable_speaker: true,
    });
    emu.add_listener('emulator-started', wake);
  } else emu = new V86({
    wasm_path: new URL('./v86.wasm', import.meta.url).href,
    memory_size: 64 * 1024 * 1024,
    vga_memory_size: 2 * 1024 * 1024,
    bios: { url: new URL('./seabios.bin', import.meta.url).href },
    vga_bios: { url: new URL('./vgabios.bin', import.meta.url).href },
    bzimage: { url: new URL('./linux.bin', import.meta.url).href },
    initial_state: state ? { buffer: state } : undefined,
    cmdline: 'tsc=reliable mitigations=off random.trust_cpu=on console=ttyS0',
    net_device: { type: 'ne2k', relay_url: 'fetch' },
    uart1: true, uart2: true,
    autostart: true,
    disable_keyboard: true, disable_mouse: true, disable_speaker: true,
  });
  if (!FULL && RESTORED) emu.add_listener('emulator-started', wake);
  const hook = () => { const na = emu.network_adapter; if (!na) return setTimeout(hook, 200); na.fetch = netFetch; };
  hook();
  for (const c of CH) emu.add_listener('serial' + c.n + '-output-byte', b => { c.one[0] = b; const ch = c.dec.decode(c.one, { stream: true }); if (ch) onChar(c, ch); });
  emu.add_listener('download-progress', e => { if (e.total) send({ progress: Math.round(e.loaded / e.total * 100), got: e.loaded, total: e.total, file: String(e.file_name || '').split('/').pop() }); });
  emu.add_listener('emulator-ready', () => send({ stage: 'booting' }));
}

const gzip = b => new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
const gunzip = b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

addEventListener('message', e => {
  if (e.source !== parent || !e.data || e.data.vm !== 1) return;
  const d = e.data, c = CH[d.ch === 1 || d.ch === 2 ? d.ch : 0];
  if (d.op === 'net') { const f = pending[d.rid]; if (f) { delete pending[d.rid]; f(d); } return; }
  if (d.op === 'boot') { if (!emu) { try { if (d.state) gunzip(d.state).then(b => boot(b), () => boot(null)); else boot(null); } catch (err) { send({ fail: String(err && err.message || err) }); } } else if (CH[0].ready) send({ ready: 1 }); return; }
  if (!CH[0].ready) return;
  if (d.op === 'run') {
    if (!c.ready) { send({ id: d.id, done: 1, notready: 1 }); return; }
    if (c.job) { send({ id: d.id, done: 1, busy: 1 }); return; }
    if (c.bg) { clearTimeout(c.bg); c.bg = 0; }
    c.job = d.id; c.raw = d.raw === true; c.buf = ''; tx(c, String(d.line).replace(/[\r\n]+/g, ' ') + '\n'); return;
  }
  if (d.op === 'put') {
    /* The full machine's files live in this frame, so an uploaded file can be written straight into them. */
    if (!FULL || !emu.create_file) { send({ id: d.id, done: 1, failed: 'no direct write' }); return; }
    emu.create_file(String(d.path), new Uint8Array(d.buf)).then(() => send({ id: d.id, done: 1, put: 1 }), err => send({ id: d.id, done: 1, failed: String(err && err.message || err) }));
    return;
  }
  if (d.op === 'save') {
    if (CH.some(k => k.job)) { send({ id: d.id, done: 1, busy: 1 }); return; }
    emu.save_state().then(s => gzip(s)).then(b => parent.postMessage({ vm: 1, id: d.id, done: 1, saved: b }, '*', [b]), err => send({ id: d.id, done: 1, failed: String(err && err.message || err) }));
    return;
  }
  if (d.op === 'key') { tx(c, d.text); return; }
});
send({ loaded: 1 });
