// Pyodide resolves relative wheel names against packageBaseUrl. Only these files
// ship with the page. Keep their absolute URLs local and all lockfile hashes intact.
export function configureLock(lock, base) {
  const packages = lock.packages;
  for (const name of ['micropip', 'packaging', 'numpy', 'pandas', 'python-dateutil', 'pytz', 'six']) {
    const pkg = packages[name];
    pkg.file_name = new URL(pkg.file_name, base).href;
  }
  // These two imports are missing from the Pyodide 314.0.8 dependency lists.
  packages['typing-inspection'].depends.push('typing-extensions');
  packages.starlette.depends.push('anyio');
  return lock;
}

const normalize = name => name.toLowerCase().replace(/[-_.]+/g, '-');
const project = spec => normalize(spec.match(/^[a-z0-9._-]+/i)[0]);

// Pyodide can resolve a load after a failed download. Walk the combined
// PyPI and Pyodide dependency graph without importing arbitrary package code.
export function missingPackages(spec, packages, loaded) {
  const installed = new Set(Object.keys(loaded).map(normalize));
  const required = new Set([project(spec)]);
  const missing = [];
  for (const name of required) {
    if (!installed.has(name)) missing.push(name);
    else for (const dep of packages[name]?.depends || []) required.add(normalize(dep));
  }
  return missing;
}

export async function install(py, micropip, spec) {
  const name = project(spec);
  const existing = Object.keys(py.loadedPackages).some(key => normalize(key) === name);
  await micropip.install(spec);
  const { packages } = JSON.parse(micropip.freeze());
  let missing = missingPackages(spec, packages, py.loadedPackages);
  // A previous failed download can leave the parent installed. In that case
  // micropip skips it on retry, so ask Pyodide for the missing wheels directly.
  if (existing && missing.length) {
    await py.loadPackage(missing);
    missing = missingPackages(spec, packages, py.loadedPackages);
  }
  if (missing.length) throw new Error('pip: could not install ' + missing.join(', ') + '.');
}
