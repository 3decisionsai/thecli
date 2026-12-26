/*
 * thecli.ai: the Python box.
 * Real CPython (Pyodide, MPL-2.0) runs in a Worker inside this sandboxed frame, which has its
 * own empty origin. It cannot read the terminal page. It exchanges text messages only.
 * Stopping a run ends the Worker; the next run starts a fresh Python.
 */
const BASE = new URL('./', import.meta.url).href;
const send = m => parent.postMessage(Object.assign({ py: 1 }, m), '*');
let worker = null;

const WORKER = `
const base = ${JSON.stringify(BASE)};
const packagesModule = import(base + 'packages.mjs');
let py = null, cur = 0;
const SETUP = [
  'import sys, traceback, __main__',
  'def __thecli_run(src, mode):',
  '    try:',
  '        exec(compile(src, "<stdin>", mode), __main__.__dict__)',
  '        return 0',
  '    except SystemExit as e:',
  '        return e.code if isinstance(e.code, int) else 0',
  '    except SyntaxError:',
  '        et, ev, tb = sys.exc_info()',
  '        traceback.print_exception(et, ev, None)',
  '        return 1',
  '    except BaseException:',
  '        et, ev, tb = sys.exc_info()',
  '        traceback.print_exception(et, ev, tb.tb_next if tb is not None and tb.tb_next is not None else tb)',
  '        return 1',
].join('\\n');
async function boot() {
  postMessage({ stage: 'loading Python ...' });
  const { loadPyodide, version } = await import(base + 'pyodide.mjs');
  const { configureLock } = await packagesModule;
  const lockFileContents = fetch(base + 'pyodide-lock.json')
    .then(r => r.json()).then(lock => configureLock(lock, base));
  const output = s => postMessage({ id: cur, out: s + '\\n' });
  py = await loadPyodide({
    indexURL: base, lockFileContents,
    packageBaseUrl: 'https://cdn.jsdelivr.net/pyodide/v' + version + '/full/',
    stdout: output, stderr: output
  });
  py.runPython(SETUP);
}
self.onmessage = async e => {
  const d = e.data;
  cur = d.id;
  try {
    if (!py) await boot();
    if (d.op === 'fsput') { py.FS.writeFile(String(d.path), new Uint8Array(d.buf)); postMessage({ id: d.id, done: 1, code: 0 }); return; }
    if (d.op === 'fsget') { const b = py.FS.readFile(String(d.path)); const copy = b.slice().buffer; postMessage({ id: d.id, done: 1, code: 0, buf: copy }, [copy]); return; }
    if (d.op === 'pip') {
      const { install } = await packagesModule;
      await py.loadPackage('micropip', { messageCallback() {} });
      const micropip = py.pyimport('micropip');
      try {
        for (const name of d.names) {
          await install(py, micropip, name);
          postMessage({ id: d.id, out: 'installed ' + name + '\\n' });
        }
      } finally { micropip.destroy(); }
      postMessage({ id: d.id, done: 1, code: 0 });
      return;
    }
    if (d.op === 'version') { postMessage({ id: d.id, out: 'Python ' + py.runPython('sys.version.split()[0]') + ' (Pyodide ' + py.version + ', in your browser tab)\\n', done: 1, code: 0 }); return; }
    py.globals.set('__thecli_src', String(d.code));
    const code = await py.runPythonAsync('__thecli_run(__thecli_src, ' + JSON.stringify(d.mode === 'single' ? 'single' : 'exec') + ')');
    postMessage({ id: d.id, done: 1, code: Number(code) || 0 });
  } catch (err) {
    postMessage({ id: d.id, out: String(err && err.message || err).split('\\n').slice(-6).join('\\n') + '\\n', done: 1, code: 1 });
  }
};
`;

function start() {
  /* A module Worker made from a blob cannot start in a frame with an empty origin, so the script travels as a data address. */
  const url = 'data:text/javascript;base64,' + btoa(unescape(encodeURIComponent(WORKER)));
  worker = new Worker(url, { type: 'module' });
  worker.onmessage = e => send(e.data);
  worker.onerror = e => { send({ fail: String(e && e.message || 'Python could not start in this browser.') }); };
}

addEventListener('message', e => {
  if (e.source !== parent || !e.data || e.data.py !== 1) return;
  const d = e.data;
  if (d.op === 'stop') { if (worker) { worker.terminate(); worker = null; } send({ stopped: 1 }); return; }
  if (!worker) start();
  worker.postMessage(d);
});
send({ loaded: 1 });
