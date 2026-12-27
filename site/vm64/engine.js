/*
 * thecli.ai: the 64-bit Linux machine, as a frame the terminal page drives.
 * QEMU (compiled to WebAssembly) runs Alpine Linux for x86_64 here. This frame has no screen: it speaks the same messages
 * as the 32-bit machine's frame (/vm/vm-engine.js), so the terminal's Linux mode works with either one. The page sends one
 * line at a time to the machine's serial console and gets back the text it prints, up to the next prompt mark.
 * The emulator needs shared memory, so this frame is same-origin with a page that is cross-origin isolated (/linux64).
 */
import initEmscriptenModule from './out.js';

const send = m => parent.postMessage(Object.assign({ vm: 1 }, m), location.origin);
const MARK = '<<thecli>>';
const c = { buf: '', ready: false, job: null, raw: false, t: 0, bg: 0, stage: 0 };
const dec = new TextDecoder('utf-8'), lis = [];
const tx = text => { for (const f of lis) f(String(text)); };

/* What the shell is given when it starts: no echo, the prompt mark the page looks for, a plain terminal, a curl made from wget,
   and cli, which runs a thecli data command through the site's run address. It travels as base64, so the console's echo of the
   line that installs it never contains the prompt mark itself. */
const RC = "stty -echo 2>/dev/null\nPS1='" + MARK + "'\nexport TERM=dumb PAGER=cat GIT_PAGER=cat\n"
  + "curl(){ local a u=; for a in \"$@\"; do case $a in -*) ;; *) u=$a;; esac; done; [ -n \"$u\" ] || { echo 'usage: curl <address>'; return 2; }; case $u in *://*) ;; *) u=https://$u;; esac; wget -qO- \"$u\"; }\n"
  + "cli(){ wget -qO- \"" + location.origin + "/api/run?format=text&cmd=$(printf %s \"$*\" | od -An -v -tx1 | tr -d '\\n' | sed 's/ /%/g')\"; }\n";
const START = "R=/tmp/.rc; echo " + btoa(RC) + " | base64 -d > $R; . $R; cd /root 2>/dev/null; echo\n";

/* Send what is waiting, except a tail that could be the start of the prompt mark. */
function flush() {
  c.t = 0; if (!c.job) return;
  let keep = 0;
  for (let n = Math.min(MARK.length - 1, c.buf.length); n > 0; n--) if (MARK.startsWith(c.buf.slice(-n))) { keep = n; break; }
  const out = c.buf.slice(0, c.buf.length - keep);
  c.buf = c.buf.slice(c.buf.length - keep);
  if (out) send({ id: c.job, out });
}
function flushBg() { c.bg = 0; if (c.job || !c.ready) return; const out = c.buf.split(MARK).join(''); c.buf = ''; if (out.trim()) send({ bg: 1, ch: 0, out }); }

/* This console ends a line with two carriage returns and a line feed. The page reads a carriage return as "back to the start of
   the line", so line ends are made plain line feeds here. A carriage return at the very end waits for the next piece of text. */
let carry = '';
function onText(s) {
  s = (carry + s).replace(/\r+\n/g, '\n');
  const m = /\r+$/.exec(s); carry = m ? m[0] : ''; if (m) s = s.slice(0, m.index);
  if (!s) return;
  if (!c.ready) self.thecliBootTail = ((self.thecliBootTail || '') + s).slice(-400);   // the last of the start-up text, for finding a slow start
  c.buf += s;
  if (!c.ready) {
    /* Start-up: log in as root, then hand the shell its settings, then wait for the first prompt mark. */
    if (c.stage === 0 && /login:\s*$/.test(c.buf)) { c.stage = 1; c.buf = ''; tx('root\n'); }
    else if (c.stage === 1 && /[#$] $/.test(c.buf)) { c.stage = 2; c.buf = ''; tx(START); }
    else if (c.stage === 2 && c.buf.includes(MARK)) { c.ready = true; c.buf = ''; clearInterval(beat); send({ ready: 1 }); }
    else if (c.buf.length > 8000) c.buf = c.buf.slice(-300);
    return;
  }
  if (!c.job) { if (c.buf.length > 20000) c.buf = c.buf.slice(-4000); if (!c.bg) c.bg = setTimeout(flushBg, 250); return; }
  const i = c.buf.indexOf(MARK);
  if (i < 0 && c.raw) { if (!c.t) c.t = setTimeout(flush, 12); return; }
  if (i >= 0) { const out = c.buf.slice(0, i); c.buf = c.buf.slice(i + MARK.length); if (out) send({ id: c.job, out }); if (c.t) { clearTimeout(c.t); c.t = 0; } const id = c.job; c.job = null; c.raw = false; send({ id, done: 1 }); }
  else if (c.buf.length > MARK.length && (s.endsWith('\n') || c.buf.length > 512)) { if (c.t) clearTimeout(c.t); const keep = c.buf.length - MARK.length; send({ id: c.job, out: c.buf.slice(0, keep) }); c.buf = c.buf.slice(keep); c.t = setTimeout(flush, 80); }
  else if (!c.t) c.t = setTimeout(flush, 80);
}

/* While it loads and boots, the page is told how far along it is, so it can show one steady line. */
let booted = false;
const beat = setInterval(() => {
  let got = 0, all = 0; const d = Module.dataFileDownloads || {};
  for (const k in d) { got += d[k].loaded || 0; all += d[k].total || 0; }
  if (all && got < all) send({ progress: Math.round(got / all * 100), got, total: all });
  else send({ stage: 'booting' });
}, 1000);

function boot() {
  if (booted) { if (c.ready) send({ ready: 1 }); return; }
  booted = true;
  if (!self.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') { clearInterval(beat); send({ fail: 'this browser page cannot give the 64-bit machine the shared memory it needs' }); return; }
  const { master, slave } = openpty();
  /* The machine's console is wired to this frame in place of a screen: what it prints goes to onText, what the page sends goes in. */
  master.activate({
    write(d, cb) { try { onText(typeof d === 'string' ? d : dec.decode(d, { stream: true })); } finally { if (cb) cb(); } },
    onData(f) { lis.push(f); return { dispose() {} }; },
    onBinary() { return { dispose() {} }; },
    onResize() { return { dispose() {} }; },
  });
  Module.pty = slave;
  const stackAddress = 'http://localhost:9999/';
  Module.websocket = { url: stackAddress };
  Stack.Start(stackAddress, location.origin + '/vm64/stack-worker.js', location.origin + '/vm64/c2w-net-proxy.wasm.gzip', cert => {
    Module.preRun.push(mod => { mod.FS.mkdir('/.wasmenv'); mod.FS.writeFile('/.wasmenv/proxy.crt', cert); });
    (async () => {
      await initEmscriptenModule(Module);
      const oldPoll = Module.TTY.stream_ops.poll, pty = Module.pty;
      Module.TTY.stream_ops.poll = function (stream, timeout) { if (!pty.readable) return (pty.readable ? 1 : 0) | (pty.writable ? 4 : 0); return oldPoll.call(stream, timeout); };
    })().catch(e => { clearInterval(beat); send({ fail: String(e && e.message || e) }); });
  });
}

addEventListener('message', e => {
  if (e.source !== parent || e.origin !== location.origin || !e.data || e.data.vm !== 1) return;
  const d = e.data;
  if (d.op === 'boot') { try { boot(); } catch (err) { send({ fail: String(err && err.message || err) }); } return; }
  if (!c.ready) return;
  if (d.op === 'run') {
    if (d.ch) { send({ id: d.id, done: 1, notready: 1 }); return; }           // this machine has one shell
    if (c.job) { send({ id: d.id, done: 1, busy: 1 }); return; }
    if (c.bg) { clearTimeout(c.bg); c.bg = 0; }
    c.job = d.id; c.raw = d.raw === true; c.buf = ''; tx(String(d.line).replace(/[\r\n]+/g, ' ') + '\n'); return;
  }
  if (d.op === 'put' || d.op === 'save') { send({ id: d.id, done: 1, failed: 'not in this machine' }); return; }
  if (d.op === 'key') { tx(d.text); return; }
});
send({ loaded: 1 });
