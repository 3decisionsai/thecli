/* thecli.ai: the 64-bit Linux page. QEMU (compiled to WebAssembly) runs Alpine Linux for x86_64 in this tab. */
import initEmscriptenModule from './out.js';

const say = t => { document.getElementById('st').textContent = t; };
const el = document.getElementById('t');
const cw = 9, ch = 17;
const xterm = new Terminal({ fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 14, cursorBlink: true, convertEol: false,
  cols: Math.max(40, Math.min(160, Math.floor((innerWidth - 24) / cw))), rows: Math.max(12, Math.floor((innerHeight - 90) / ch)),
  theme: { background: '#111111', foreground: '#e6e6e6', cursor: '#e6e6e6' } });
xterm.open(el); window.xterm = xterm;

if (!self.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
  say('This browser cannot run the 64-bit machine. Use Chrome or Edge on a computer.');
} else {
  const { master, slave } = openpty();
  xterm.loadAddon(master);
  Module.pty = slave;
  /* log in as root once, when the login prompt first appears */
  const timer = setInterval(() => {
    const b = xterm.buffer.active, l = b.getLine(b.baseY + b.cursorY), line = l ? l.translateToString(true) : '';
    if (/login:\s*$/.test(line)) { clearInterval(timer); say('Ready. This machine is slow: it is emulated in your browser.'); xterm.paste('root\n'); xterm.focus(); }
  }, 500);
  say('Loading about 120 MB, then starting Linux. This takes one to three minutes.');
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
