/*
 * thecli.ai: the Node box.
 * This file runs inside a sandboxed frame with its own empty origin. It cannot read the
 * terminal page, its history or its storage. It talks to the page with text messages only.
 * The Node runtime is almostnode (MIT), bundled into ./almostnode.js.
 */
let boot = null;
/* A node run ends when its timers, intervals and web requests are finished. This counts the ones the current run started. */
let epoch = 0;
{
  const st = setTimeout, ct = clearTimeout, si = setInterval, ci = clearInterval, ft = fetch, live = new Map();
  let reqs = 0, reqEpoch = 0;
  globalThis.setTimeout = (f, d, ...a) => { if (!(d >= 60)) return st(f, d, ...a); const id = st((...x) => { live.delete(id); if (typeof f === 'function') f(...x); }, d, ...a); live.set(id, epoch); return id; };
  globalThis.clearTimeout = id => { live.delete(id); ct(id); };
  globalThis.setInterval = (f, d, ...a) => { const id = si(f, d, ...a); live.set(id, epoch); return id; };
  globalThis.clearInterval = id => { live.delete(id); ci(id); };
  globalThis.fetch = (...a) => { const mine = epoch; if (reqEpoch !== mine) { reqEpoch = mine; reqs = 0; } reqs++; const p = ft(...a), done = () => { if (reqEpoch === mine) reqs--; }; p.then(done, done); return p; };
  globalThis.__tcp = () => { let n = reqEpoch === epoch ? reqs : 0; for (const v of live.values()) if (v === epoch) n++; return n; };
}
/* This frame has no shared memory. Packages that only look at the type (to tell buffer kinds apart) get a stand-in. */
if (typeof SharedArrayBuffer === 'undefined') globalThis.SharedArrayBuffer = class SharedArrayBuffer { constructor() { throw new TypeError('SharedArrayBuffer is not available here'); } get byteLength() { return 0; } get growable() { return false; } };
const jobs = {};
const send = m => parent.postMessage(Object.assign({ box: 1 }, m), '*');
const q = s => /^[\w@%+=:,./-]+$/.test(s) ? s : "'" + String(s).replace(/'/g, "'\\''") + "'";
const container = () => boot || (boot = import('./almostnode.js?v=12').then(m => m.createContainer()));

async function npx(c, args, opt) {
  let i = 0;
  while (args[i] === '-y' || args[i] === '--yes' || args[i] === '-q') i++;
  const spec = args[i];
  if (!spec) return { stdout: '', stderr: 'usage: npx <package> [args]\n', exitCode: 1 };
  const name = spec.replace(/(.)@[^/]*$/, '$1');
  const rest = args.slice(i + 1);
  const pj = '/node_modules/' + name + '/package.json';
  if (!c.vfs.existsSync(pj)) {
    const r = await c.run('npm install ' + q(spec), opt);
    if (r.exitCode) return r;
  }
  let bin = name.split('/').pop();
  try {
    const p = JSON.parse(c.vfs.readFileSync(pj, 'utf8'));
    if (!p.bin) return { stdout: '', stderr: name + ' is a library with no command of its own. Use it from node: node -e "console.log(Object.keys(require(\'' + name + '\')))"\n', exitCode: 1 };
    if (typeof p.bin === 'object') { const k = Object.keys(p.bin); bin = k.includes(bin) ? bin : k[0]; }
  } catch (e) { /* keep the package name as the command */ }
  return c.run([bin, ...rest].map(q).join(' '), opt);
}

async function node(c, args, opt) {
  const f = args[0];
  if (f === '-e' || f === '--eval' || f === '-p' || f === '--print') {
    const code = args.slice(1).join(' ');
    c.vfs.writeFileSync('/.eval.js', f[1] === 'p' || f === '--print' ? 'console.log(eval(' + JSON.stringify(code) + '))' : code);
    return c.run('node /.eval.js', opt);
  }
  if (f === '-v' || f === '--version') return c.run("node -e 0", opt).then(() => ({ stdout: 'v20.0.0 (almostnode, in your browser tab)\n', stderr: '', exitCode: 0 }), () => ({ stdout: 'v20.0.0 (almostnode, in your browser tab)\n', stderr: '', exitCode: 0 }));
  return c.run(['node', ...args].map(q).join(' '), opt);
}

addEventListener('message', async e => {
  if (e.source !== parent || !e.data || e.data.box !== 1) return;
  const { id, op } = e.data;
  if (op === 'abort') { if (jobs[id]) jobs[id].abort(); return; }
  /* Files move in and out of the box as bytes, for the terminal's xcp command. */
  if (op === 'fsput' || op === 'fsget') {
    try {
      const c = await container(), p = String(e.data.path || '');
      if (op === 'fsput') { const dir = p.replace(/\/[^/]*$/, ''); if (dir && !c.vfs.existsSync(dir)) c.vfs.mkdirSync(dir, { recursive: true }); c.vfs.writeFileSync(p, new Uint8Array(e.data.buf)); send({ id, done: 1, code: 0 }); }
      else { const b = c.vfs.readFileSync(p); const u = typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b); const copy = u.slice().buffer; parent.postMessage({ box: 1, id, done: 1, code: 0, buf: copy }, '*', [copy]); }
    } catch (err) { send({ id, done: 1, code: 1, stdout: '', stderr: String(err && err.message || err) + '\n' }); }
    return;
  }
  if (op !== 'run' && op !== 'sh') return;
  epoch++;
  const ac = new AbortController();
  jobs[id] = ac;
  const opt = { signal: ac.signal, onStdout: d => send({ id, out: String(d) }), onStderr: d => send({ id, out: String(d) }) };
  try {
    const c = await container();
    const argv = Array.isArray(e.data.argv) ? e.data.argv.map(String) : [];
    let r;
    if (op === 'sh') r = await c.run(String(e.data.cmd || ''), opt);
    else if (argv[0] === 'npx') r = await npx(c, argv.slice(1), opt);
    else if (argv[0] === 'node') r = await node(c, argv.slice(1), opt);
    else r = await c.run(argv.map(q).join(' '), opt);
    send({ id, done: 1, code: r && typeof r.exitCode === 'number' ? r.exitCode : 0, stdout: String(r && r.stdout || ''), stderr: String(r && r.stderr || '') });
  } catch (err) {
    send({ id, done: 1, code: 1, stdout: '', stderr: String(err && err.message || err) + '\n' });
  } finally { delete jobs[id]; }
});
send({ ready: 1 });
