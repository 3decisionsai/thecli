/*
 * thecli.ai: the Linux machine.
 * A real 32-bit Linux boots here on the v86 emulator (BSD-2-Clause), inside a sandboxed frame
 * with its own empty origin. The machine has no network. It talks to the terminal page
 * through its serial console, as text messages only.
 */
import { V86 } from './libv86.mjs';
const send = m => parent.postMessage(Object.assign({ vm: 1 }, m), '*');
const MARK = '<<thecli>>';
let emu = null, buf = '', ready = false, job = null, started = 0;

function onChar(ch) {
  buf += ch;
  if (!ready) {
    if (/[%#$] $/.test(buf) && !started) { started = 1; emu.serial0_send("stty -echo; export PS1='" + MARK + "'; export TERM=dumb; cd /root 2>/dev/null; echo\n"); buf = ''; }
    else if (started && buf.includes(MARK) && /\n[^\n]*<<thecli>>$/.test(buf)) { ready = true; buf = ''; send({ ready: 1 }); }
    return;
  }
  if (!job) { if (buf.length > 4000) buf = buf.slice(-2000); return; }
  const i = buf.indexOf(MARK);
  if (i >= 0) { const out = buf.slice(0, i); buf = buf.slice(i + MARK.length); if (out) send({ id: job, out }); const id = job; job = null; send({ id, done: 1 }); }
  else if (buf.length > MARK.length && (ch === '\n' || buf.length > 512)) { const keep = buf.length - MARK.length; send({ id: job, out: buf.slice(0, keep) }); buf = buf.slice(keep); }
}

function boot() {
  emu = new V86({
    wasm_path: new URL('./v86.wasm', import.meta.url).href,
    memory_size: 64 * 1024 * 1024,
    vga_memory_size: 2 * 1024 * 1024,
    bios: { url: new URL('./seabios.bin', import.meta.url).href },
    vga_bios: { url: new URL('./vgabios.bin', import.meta.url).href },
    bzimage: { url: new URL('./linux.bin', import.meta.url).href },
    cmdline: 'tsc=reliable mitigations=off random.trust_cpu=on console=ttyS0',
    autostart: true,
    disable_keyboard: true, disable_mouse: true, disable_speaker: true,
  });
  emu.add_listener('serial0-output-byte', b => onChar(String.fromCharCode(b)));
  emu.add_listener('download-progress', e => { if (e.total) send({ progress: Math.round(e.loaded / e.total * 100), file: String(e.file_name || '').split('/').pop() }); });
  emu.add_listener('emulator-ready', () => send({ stage: 'booting' }));
}

addEventListener('message', e => {
  if (e.source !== parent || !e.data || e.data.vm !== 1) return;
  const d = e.data;
  if (d.op === 'boot') { if (!emu) { try { boot(); } catch (err) { send({ fail: String(err && err.message || err) }); } } else if (ready) send({ ready: 1 }); return; }
  if (!ready) return;
  if (d.op === 'run') { if (job) { send({ id: d.id, done: 1, busy: 1 }); return; } job = d.id; buf = ''; emu.serial0_send(String(d.line).replace(/[\r\n]+/g, ' ') + '\n'); return; }
  if (d.op === 'key') { emu.serial0_send(String(d.text)); return; }
});
send({ loaded: 1 });
