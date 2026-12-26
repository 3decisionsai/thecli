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
const FULL = new URLSearchParams(location.search).has('full');
let emu = null, buf = '', ready = false, job = null, started = 0, rawJob = false, flushT = 0;

/* Screen mode (vi, top): output goes to the page as it arrives, and the page draws the screen. */
function flushRaw() {
  flushT = 0;
  if (!job || !rawJob) return;
  let keep = 0;
  for (let n = Math.min(MARK.length - 1, buf.length); n > 0; n--) if (MARK.startsWith(buf.slice(-n))) { keep = n; break; }
  const out = buf.slice(0, buf.length - keep);
  buf = buf.slice(buf.length - keep);
  if (out) send({ id: job, out });
}

function flushPart() {
  flushT = 0;
  if (!job) return;
  let keep = 0;
  for (let n = Math.min(MARK.length - 1, buf.length); n > 0; n--) if (MARK.startsWith(buf.slice(-n))) { keep = n; break; }
  const out = buf.slice(0, buf.length - keep);
  buf = buf.slice(buf.length - keep);
  if (out) send({ id: job, out });
}

function onChar(ch) {
  buf += ch;
  if (!ready) {
    if (FULL) { if (started && buf.endsWith(MARK)) { ready = true; buf = ''; send({ ready: 1 }); } else if (buf.length > 8000) buf = buf.slice(-200); return; }
    /* The machine's wget speaks plain http, and the relay upgrades every request to https on the way out.
       So wget takes https:// addresses too, and curl <address> prints a page. */
    if (/[%#$] $/.test(buf) && !started) { started = 1; emu.serial0_send("stty -echo; export PS1='" + MARK + "'; export TERM=dumb; cd /root 2>/dev/null; (ifconfig eth0 up && udhcpc -i eth0 -n -q -t 3 -T 1) >/dev/null 2>&1; wget(){ local a n=$#; while [ $n -gt 0 ]; do a=$1; shift; case $a in https://*) a=http://${a#https://};; esac; set -- \"$@\" \"$a\"; n=$((n-1)); done; command wget \"$@\"; }; curl(){ local a u=; for a in \"$@\"; do case $a in -*) ;; *) u=$a;; esac; done; [ -n \"$u\" ] || { echo 'usage: curl <address>'; return 2; }; case $u in *://*) ;; *) u=http://$u;; esac; wget -qO- \"$u\"; }; echo\n"); buf = ''; }
    else if (started && buf.includes(MARK) && /\n[^\n]*<<thecli>>$/.test(buf)) { ready = true; buf = ''; send({ ready: 1 }); }
    return;
  }
  if (!job) { if (buf.length > 4000) buf = buf.slice(-2000); return; }
  const i = buf.indexOf(MARK);
  if (i < 0 && rawJob) { if (!flushT) flushT = setTimeout(flushRaw, 12); return; }
  if (i >= 0) { const out = buf.slice(0, i); buf = buf.slice(i + MARK.length); if (out) send({ id: job, out }); if (flushT) { clearTimeout(flushT); flushT = 0; } const id = job; job = null; rawJob = false; send({ id, done: 1 }); }
  else if (buf.length > MARK.length && (ch === '\n' || buf.length > 512)) { if (flushT) { clearTimeout(flushT); flushT = 0; } const keep = buf.length - MARK.length; send({ id: job, out: buf.slice(0, keep) }); buf = buf.slice(keep); flushT = setTimeout(flushPart, 80); }
  /* A prompt such as ">>> " ends without a new line: send what is waiting after a short pause. */
  else if (!flushT) flushT = setTimeout(flushPart, 80);
}

/* Web requests from the machine leave through the terminal page, which sends them over the site's rate-limited relay. */
const pending = {};
let rid = 0;
function netFetch(url, opts) {
  return new Promise(resolve => {
    const id = ++rid;
    const headers = {};
    try { new Headers(opts && opts.headers || {}).forEach((v, k) => { headers[k] = v; }); } catch (e) { /* no headers */ }
    let body = null;
    if (opts && opts.body) { try { body = typeof opts.body === 'string' ? opts.body : new TextDecoder().decode(opts.body); } catch (e) { body = null; } }
    const timer = setTimeout(() => { delete pending[id]; resolve(new Response('The request took longer than 30 seconds.\n', { status: 504, statusText: 'Timeout' })); }, 30000);
    pending[id] = r => { clearTimeout(timer); resolve(new Response(r.status === 204 || r.status === 304 ? null : r.buf, { status: r.status >= 200 && r.status < 600 ? r.status : 502, headers: r.headers || {} })); };
    send({ net: 1, rid: id, url: String(url), method: String(opts && opts.method || 'GET').toUpperCase(), headers, body });
  });
}

function boot(state) {
  const u = p => new URL(p, import.meta.url).href;
  if (FULL) {
    emu = new V86({
      wasm_path: u('./v86.wasm'),
      memory_size: 256 * 1024 * 1024,
      vga_memory_size: 2 * 1024 * 1024,
      bios: { url: u('./seabios.bin') },
      vga_bios: { url: u('./vgabios.bin') },
      filesystem: { baseurl: u('./full/flat/'), basefs: u('./full/fs.json') },
      initial_state: state ? { buffer: state } : { url: u('./full/state.bin.zst') },
      net_device: { type: 'ne2k', relay_url: 'fetch' },
      autostart: true,
      disable_keyboard: true, disable_mouse: true, disable_speaker: true,
    });
    /* A restored machine reloads its network card, so the card and this page agree again. */
    emu.add_listener('emulator-started', () => { if (started) return; started = 1; setTimeout(() => emu.serial0_send('hwclock -s 2>/dev/null; (rmmod ne2k-pci; modprobe ne2k-pci; ifconfig eth0 up; udhcpc -i eth0 -n -q -t 5 -T 1) >/dev/null 2>&1\n'), 300); });
  } else emu = new V86({
    wasm_path: new URL('./v86.wasm', import.meta.url).href,
    memory_size: 64 * 1024 * 1024,
    vga_memory_size: 2 * 1024 * 1024,
    bios: { url: new URL('./seabios.bin', import.meta.url).href },
    vga_bios: { url: new URL('./vgabios.bin', import.meta.url).href },
    bzimage: { url: new URL('./linux.bin', import.meta.url).href },
    cmdline: 'tsc=reliable mitigations=off random.trust_cpu=on console=ttyS0',
    net_device: { type: 'ne2k', relay_url: 'fetch' },
    autostart: true,
    disable_keyboard: true, disable_mouse: true, disable_speaker: true,
  });
  const hook = () => { const na = emu.network_adapter; if (!na) return setTimeout(hook, 200); na.fetch = netFetch; };
  hook();
  const dec = new TextDecoder('utf-8');
  const one = new Uint8Array(1);
  emu.add_listener('serial0-output-byte', b => { one[0] = b; const ch = dec.decode(one, { stream: true }); if (ch) onChar(ch); });
  emu.add_listener('download-progress', e => { if (e.total) send({ progress: Math.round(e.loaded / e.total * 100), got: e.loaded, total: e.total, file: String(e.file_name || '').split('/').pop() }); });
  emu.add_listener('emulator-ready', () => send({ stage: 'booting' }));
}

const gzip = b => new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
const gunzip = b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

addEventListener('message', e => {
  if (e.source !== parent || !e.data || e.data.vm !== 1) return;
  const d = e.data;
  if (d.op === 'net') { const f = pending[d.rid]; if (f) { delete pending[d.rid]; f(d); } return; }
  if (d.op === 'boot') { if (!emu) { try { if (d.state) gunzip(d.state).then(b => boot(b), () => boot(null)); else boot(null); } catch (err) { send({ fail: String(err && err.message || err) }); } } else if (ready) send({ ready: 1 }); return; }
  if (!ready) return;
  if (d.op === 'run') { if (job) { send({ id: d.id, done: 1, busy: 1 }); return; } job = d.id; rawJob = d.raw === true; buf = ''; emu.serial0_send(String(d.line).replace(/[\r\n]+/g, ' ') + '\n'); return; }
  if (d.op === 'put') {
    /* The full machine's files live in this frame, so an uploaded file can be written straight into them. */
    if (!FULL || job || !emu.create_file) { send({ id: d.id, done: 1, failed: 'no direct write' }); return; }
    emu.create_file(String(d.path), new Uint8Array(d.buf)).then(() => send({ id: d.id, done: 1, put: 1 }), err => send({ id: d.id, done: 1, failed: String(err && err.message || err) }));
    return;
  }
  if (d.op === 'save') {
    if (job) { send({ id: d.id, done: 1, busy: 1 }); return; }
    emu.save_state().then(s => gzip(s)).then(b => parent.postMessage({ vm: 1, id: d.id, done: 1, saved: b }, '*', [b]), err => send({ id: d.id, done: 1, failed: String(err && err.message || err) }));
    return;
  }
  if (d.op === 'key') { emu.serial0_send(String(d.text)); return; }
});
send({ loaded: 1 });
