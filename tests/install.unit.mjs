import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inspect, styleText } from 'node:util';
import { posix } from 'node:path';
import { configureBuiltins, moduleLookup, registrySpec } from '../site/node/compat.mjs';
import { configureLock, missingPackages } from '../site/py/packages.mjs';
import { python } from './python.mjs';
import { npm, probe } from './npm.mjs';

const dir = new URL('../site/py/', import.meta.url);
const base = 'https://example.org/py/';
const original = JSON.parse(readFileSync(new URL('pyodide-lock.json', dir)));
const { packages } = configureLock(structuredClone(original), base);

test('only bundled wheels resolve to the site and integrity checks stay intact', () => {
  const bundled = readdirSync(dir).filter(name => name.endsWith('.whl'));
  for (const [name, pkg] of Object.entries(original.packages)) {
    const local = bundled.includes(pkg.file_name);
    assert.equal(packages[name].file_name, (local ? base : '') + pkg.file_name);
    assert.equal(packages[name].sha256, pkg.sha256);
  }
  assert.equal(packages.requests.file_name, original.packages.requests.file_name);
});

test('an absent wheel or dependency fails the install, including a pinned request', () => {
  const loaded = { requests: true, charset_normalizer: true, idna: true, certifi: true };
  assert.deepEqual(missingPackages('requests', packages, {}), ['requests']);
  assert.deepEqual(missingPackages('Requests==2.33.1', packages, loaded), ['urllib3']);
  loaded.urllib3 = true;
  assert.deepEqual(missingPackages('requests[socks]', packages, loaded), []);
});

test('checks indirect dependencies across PyPI and Pyodide and handles cycles', () => {
  const graph = { ...packages, example: { depends: ['typing_inspection', 'example'] } };
  const loaded = { example: true, 'typing-inspection': true };
  assert.deepEqual(missingPackages('example', graph, loaded), ['typing-extensions']);
  assert.deepEqual(missingPackages('starlette', graph, { starlette: true }), ['anyio']);
});

test('npm aliases fetch the target at its own version', () => {
  assert.deepEqual(registrySpec('foo', '^2'), ['foo', '^2']);
  assert.deepEqual(registrySpec('@jest/react-is-18', 'npm:react-is@^18.3.1'), ['react-is', '^18.3.1']);
  assert.deepEqual(registrySpec('alias', 'npm:@org/pkg'), ['@org/pkg', 'latest']);
});

test('module lookup starts in the parent directory and walks up to the root', () => {
  const lookup = moduleLookup((id, dir) => [id, dir], posix.dirname);
  assert.deepEqual(lookup._resolveFilename('pkg', { filename: '/project/src/index.js' }), ['pkg', '/project/src']);
  assert.deepEqual(lookup._nodeModulePaths('/project/node_modules/lib'),
    ['/project/node_modules/lib/node_modules', '/project/node_modules', '/node_modules']);
});

for (const [registry, cases] of [['PyPI', python], ['npm', npm]]) {
  test(registry + ' has 100 distinct, runnable checks', () => {
    assert.equal(cases.length, 100);
    assert.equal(new Set(cases.map(([name]) => name)).size, 100);
    for (const row of cases) {
      const [name, code] = row;
      assert.ok(code.length > 0, name);
      const line = registry === 'npm' ? probe(...row) : `python -c '${code}; print("check passed")'`;
      assert.ok((line + '; echo status-$?').length <= 500, name);
    }
  });
}

test('events works as a base class and as a legacy constructor', () => {
  class Events {
    constructor() { this.listeners = []; }
    addListener(fn) { this.listeners.push(fn); }
  }
  Events.EventEmitter = Events;
  const modules = { buffer: { Buffer: class {} }, events: Events };
  configureBuiltins(modules, inspect.colors);
  assert.equal(modules.events, modules.events.EventEmitter);
  class Stream extends modules.events {}
  const stream = new Stream();
  stream.on(() => {});
  assert.equal(stream.listeners.length, 1);
  const legacy = {};
  modules.events.EventEmitter.call(legacy);
  assert.deepEqual(legacy.listeners, []);
});

test('util.styleText supports plain output and forced ANSI styles', () => {
  class Events {}
  Events.EventEmitter = Events;
  const modules = { buffer: { Buffer: class {} }, events: Events };
  configureBuiltins(modules, inspect.colors);
  assert.equal(modules.util.styleText('red', 'ok'), 'ok');
  const args = [['bold', 'red'], 'ok', { validateStream: false }];
  assert.equal(modules.util.styleText(...args), styleText(...args));
});
