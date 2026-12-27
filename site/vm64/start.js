/* thecli.ai: decides whether this device can run the 64-bit machine before anything large is loaded.
   The machine needs about 120 MB of downloads and over 1 GB of memory. A phone or tablet browser closes the page
   at that size, so on those nothing is loaded and the page says so. */
(() => {
  const ua = navigator.userAgent || '', st = document.getElementById('st');
  const handheld = /iPhone|iPad|iPod|Android|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const small = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory < 4;
  if (handheld || small) {
    st.className = '';
    st.textContent = handheld ? 'The 64-bit Linux needs a computer. It uses more memory than a phone or tablet browser allows, so it is not started here. '
      : 'The 64-bit Linux needs more memory than this device reports, so it is not started here. ';
    const a = document.createElement('a'); a.href = '/linux'; a.textContent = 'Open the 32-bit Linux, which works on this device.';
    st.append(a); document.getElementById('t').remove();
    return;
  }
  const classic = ['xterm.js', 'xterm-pty.js', 'module.js', 'load-rootfs.js', 'load-kernel.js', 'load-initramfs.js', 'load-rom.js', 'net.js', 'stack.js'];
  const add = (src, module) => new Promise((ok, bad) => { const s = document.createElement('script'); if (module) s.type = 'module'; s.src = '/vm64/' + src; s.onload = ok; s.onerror = () => bad(new Error(src)); document.body.append(s); });
  (async () => { for (const f of classic) await add(f, false); await add('main.js', true); })()
    .catch(e => { st.textContent = 'The machine could not load (' + e.message + '). Reload to try again.'; });
})();
