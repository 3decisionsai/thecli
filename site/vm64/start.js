/* thecli.ai: picks the machine for this device, then loads it. The full 64-bit machine reserves 2.3 GB, which a computer
   allows and a phone does not, so a phone, a tablet or a device with little memory gets the small machine (448 MB). */
(() => {
  const ua = navigator.userAgent || '', st = document.getElementById('st');
  const handheld = /iPhone|iPad|iPod|Android|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const small = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory < 4;
  /* A phone, a tablet or a device with little memory gets the small machine: the full one is more than its browser allows. */
  window.THECLI_SMALL = handheld || small || new URLSearchParams(location.search).get('small') === '1';
  const classic = ['xterm.js', 'xterm-pty.js', 'module.js', 'load-rootfs.js', 'load-kernel.js', 'load-initramfs.js', 'load-rom.js', 'net.js', 'stack.js'];
  const add = (src, module) => new Promise((ok, bad) => { const s = document.createElement('script'); if (module) s.type = 'module'; s.src = '/vm64/' + src + (src === 'module.js' || src === 'main.js' ? '?v=13' : ''); s.onload = ok; s.onerror = () => bad(new Error(src)); document.body.append(s); });
  (async () => { for (const f of classic) await add(f, false); await add('main.js', true); })()
    .catch(e => { st.textContent = 'The machine could not load (' + e.message + '). Reload to try again.'; });
})();
