/* thecli.ai: the 64-bit Linux page. QEMU (compiled to WebAssembly) runs Alpine Linux for x86_64 in this tab. */
import initEmscriptenModule from './out.js';

const st = document.getElementById('st'), el = document.getElementById('t');
const t0 = Date.now();
/* While the machine loads, one line says what is happening. It goes away when Linux is ready. */
const tick = setInterval(() => {
  let got = 0, all = 0; const d = Module.dataFileDownloads || {};
  for (const k in d) { got += d[k].loaded || 0; all += d[k].total || 0; }
  const mb = n => Math.round(n / 1048576);
  st.textContent = (all && got < all ? 'Downloading ' + mb(got) + ' of ' + mb(all) + ' MB' : 'Starting Linux') + '  ' + Math.round((Date.now() - t0) / 1000) + ' s';
}, 500);
const say = t => { clearInterval(tick); st.textContent = t; };
const xterm = new Terminal({ fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 14, cursorBlink: true, convertEol: false, cols: 80, rows: 24,
  theme: { background: '#111111', foreground: '#e6e6e6', cursor: '#e6e6e6' } });
xterm.open(el); window.xterm = xterm;
if (xterm.textarea) for (const [k, v] of [['autocapitalize', 'off'], ['autocorrect', 'off'], ['autocomplete', 'off'], ['spellcheck', 'false']]) xterm.textarea.setAttribute(k, v);

/* The terminal fills the space between the header and the keyboard, and is measured, so no line is cut off and the prompt stays in view. */
function fit() {
  const vv = window.visualViewport, h = vv ? vv.height : innerHeight;
  document.body.style.height = h + 'px';
  if (vv && (vv.offsetTop || scrollY)) scrollTo(0, 0);
  const screen = el.querySelector('.xterm-screen'); if (!screen || !xterm.cols) return;
  const cw = screen.clientWidth / xterm.cols, ch = screen.clientHeight / xterm.rows; if (!(cw > 0) || !(ch > 0)) return;
  const cols = Math.max(20, Math.min(200, Math.floor((el.clientWidth - 2) / cw))), rows = Math.max(4, Math.floor(el.clientHeight / ch));
  if (cols !== xterm.cols || rows !== xterm.rows) xterm.resize(cols, rows);
  xterm.scrollToBottom();
}
let fitT = 0; const refit = () => { clearTimeout(fitT); fitT = setTimeout(fit, 60); };
addEventListener('resize', refit); addEventListener('orientationchange', refit);
if (window.visualViewport) { visualViewport.addEventListener('resize', refit); visualViewport.addEventListener('scroll', refit); }
el.addEventListener('click', () => xterm.focus());
setTimeout(fit, 0); setTimeout(fit, 400);

/* Paste: a phone offers its Paste menu only in a real text field, so "paste" opens one. What is pasted or typed there goes to the terminal. */
const pa = document.getElementById('pa'), pb = document.getElementById('pb');
const pasteDone = () => { pb.value = ''; pb.hidden = true; refit(); xterm.focus(); };
pa.addEventListener('click', e => { e.preventDefault(); pb.hidden = false; refit(); pb.focus(); });
pb.addEventListener('paste', e => { const t = (e.clipboardData || window.clipboardData).getData('text'); e.preventDefault(); if (t) xterm.paste(t); pasteDone(); });
pb.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (pb.value) xterm.paste(pb.value); pasteDone(); } else if (e.key === 'Escape') pasteDone(); });

if (!self.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
  say('This browser cannot run the 64-bit machine.');
} else {
  const { master, slave } = openpty();
  xterm.loadAddon(master);
  Module.pty = slave;
  /* log in as root once, when the login prompt first appears */
  const timer = setInterval(() => {
    const b = xterm.buffer.active, l = b.getLine(b.baseY + b.cursorY), line = l ? l.translateToString(true) : '';
    if (/login:\s*$/.test(line)) { clearInterval(timer); say(''); fit(); xterm.paste('root\n'); xterm.focus(); }
  }, 500);
  const stackAddress = 'http://localhost:9999/';
  Module.websocket = { url: stackAddress };
  Stack.Start(stackAddress, location.origin + '/vm64/stack-worker.js', location.origin + '/vm64/c2w-net-proxy.wasm.gzip', cert => {
    Module.preRun.push(mod => { mod.FS.mkdir('/.wasmenv'); mod.FS.writeFile('/.wasmenv/proxy.crt', cert); });
    (async () => {
      await initEmscriptenModule(Module);
      const oldPoll = Module.TTY.stream_ops.poll, pty = Module.pty;
      Module.TTY.stream_ops.poll = function (stream, timeout) { if (!pty.readable) return (pty.readable ? 1 : 0) | (pty.writable ? 4 : 0); return oldPoll.call(stream, timeout); };
    })().catch(e => say('The machine did not start: ' + (e && e.message || e)));
  });
}
