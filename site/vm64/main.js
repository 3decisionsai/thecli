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
/* The terminal stays out of sight until the shell is ready, so the start shows one steady line and not text that flashes past. */
el.style.visibility = 'hidden';
const reveal = () => { if (el.style.visibility) { el.style.visibility = ''; say(''); fit(); focusInput(); } };
setTimeout(() => reveal(), 240000);   // whatever happens, the terminal is shown after four minutes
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
/* Touch screens: the command line is a real text field, so typing, paste and dictation work as in any text field.
   Return sends the line. The four keys send what a phone keyboard has no key for. A keyboard and mouse type straight into the terminal. */
const touch = matchMedia('(pointer:coarse)').matches, row = document.getElementById('row'), inp = document.getElementById('in');
const send = d => xterm._core.coreService.triggerDataEvent(d, true);
const KEYS = { c: '\x03', tab: '\t', up: '\x1b[A', esc: '\x1b' };
if (touch) {
  row.hidden = false;
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); send(inp.value + '\r'); inp.value = ''; }
    else if (e.key === 'Backspace' && !inp.value) send('\x7f');
  });
  for (const b of row.querySelectorAll('button')) {
    b.addEventListener('pointerdown', e => e.preventDefault());            // the keyboard stays up
    b.addEventListener('click', () => { const k = b.dataset.k; send((k === 'tab' ? inp.value : '') + KEYS[k]); if (k === 'tab') inp.value = ''; inp.focus(); });
  }
  el.addEventListener('click', () => inp.focus());
} else el.addEventListener('click', () => xterm.focus());
const focusInput = () => (touch ? inp : xterm).focus();
setTimeout(fit, 0); setTimeout(fit, 400);

if (!self.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
  say('This browser cannot run the 64-bit machine.');
} else {
  const { master, slave } = openpty();
  xterm.loadAddon(master);
  Module.pty = slave;
  /* log in as root once, when the login prompt first appears */
  const timer = setInterval(() => {
    const b = xterm.buffer.active, l = b.getLine(b.baseY + b.cursorY), line = l ? l.translateToString(true) : '';
    if (/login:\s*$/.test(line)) { clearInterval(timer); xterm.paste('root\n'); setup(); }
  }, 500);
  /* Once the shell is up, give it thecli's own commands. This Linux has no Node, so "npx brandfacts nike" would not be found.
     cli <command> runs any thecli data command through the site's run address and prints the text; brandfacts and
     npx brandfacts go the same way. The machine is also told the
     screen's size, and long lines are set to wrap. Then the screen is cleared, so the session starts at a clean prompt. */
  const SETUP = () => ` stty cols ${xterm.cols} rows ${xterm.rows};`
    + ` cli(){ u="${location.origin}/api/run?format=text&cmd=$(printf %s "$*" | od -An -v -tx1 | tr -d '\\n' | sed 's/ /%/g')"; n=0; while [ $n -lt 20 ] && ! ip route 2>/dev/null | grep -q default; do sleep 2; n=$((n+1)); done; wget -qO- "$u" 2>/dev/null || { sleep 4; wget -qO- "$u"; }; };`
    + ` brandfacts(){ cli brandfacts "$@"; }; bfp(){ cli brandfacts "$@"; };`
    + ` npx(){ case "$1" in brandfacts|bfp) shift; cli brandfacts "$@";; *) echo "npx: Node is not in this machine. It runs at ${location.origin}";; esac; }; clear`;
  /* Shown once the setup line has run and cleared the screen: the prompt is then alone on the first line. */
  function shown() {
    let n = 0; const t = setInterval(() => {
      const b = xterm.buffer.active, l = b.getLine(b.baseY + b.cursorY), line = l ? l.translateToString(true) : '';
      if ((b.cursorY === 0 && /[#$] $/.test(line)) || ++n > 40) { clearInterval(t); xterm.write('\x1b[?7h'); reveal(); }
    }, 250);
  }
  function setup() {
    let n = 0; const t = setInterval(() => {
      const b = xterm.buffer.active, l = b.getLine(b.baseY + b.cursorY), line = l ? l.translateToString(true) : '';
      if (/[#$] $/.test(line)) { clearInterval(t); send(SETUP() + '\r'); shown(); } else if (++n > 120) { clearInterval(t); reveal(); }
    }, 500);
  }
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
