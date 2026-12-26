import { test, expect } from '@playwright/test';
import { python } from './python.mjs';
import { npm, probe } from './npm.mjs';

// Every case runs, including unsupported packages. Only the observed error
// at the expected step is allowed. STRICT=1 reports all failures as failures.
const noWheel = new Set(['ruff', 'greenlet', 'psutil', 'watchfiles', 'grpcio', 'grpcio-status']);
const runtimeErrors = {
  '@esbuild/linux-x64': /execFileSync is not a function/,
  'webidl-conversions': /SharedArrayBuffer is not defined .*webidl-conversions/,
  'whatwg-url': /SharedArrayBuffer is not defined .*webidl-conversions/,
  undici: /reading 'bind'.*undici\/lib\/interceptor\/decompress.js/,
  pnpm: /SyntaxError: Invalid or unexpected token/,
};

// Run a real terminal command. The exit status alone cannot catch a silent
// failure, so the caller also checks the result of using the package.
async function command(page, line, { knownError, expected = 0 } = {}) {
  const input = page.locator('#in');
  const blocks = page.locator('#out .blk');
  const block = blocks.nth(await blocks.count());
  const command = line + '; echo status-$?';
  expect(command.length).toBeLessThanOrEqual(500);
  await input.fill(command);
  await input.press('Enter');
  const status = block.getByText(/^status-\d+$/);
  await status.waitFor({ timeout: 135_000 });
  const output = await block.innerText();
  const code = await status.innerText();
  if (!process.env.STRICT && code === 'status-1' && knownError?.test(output)) {
    const reason = output.split('\n').find(line => knownError.test(line));
    const message = test.info().title + ' hit a known browser limitation. ' + reason;
    console.warn(message);
    test.fail(true, message);
  }
  expect(code, output).toBe('status-' + expected);
  return output;
}

test.beforeEach(async ({ page }) => {
  await page.goto('/x');
});

for (const [name, code] of python) {
  test('pip install ' + name, async ({ page }) => {
    const dependency = name === 'grpcio-status' ? 'grpcio' : name;
    const knownError = noWheel.has(name) ? new RegExp(`Can't find a pure Python 3 wheel for '${dependency}['>=]`) : undefined;
    const output = await command(page, 'pip install ' + name, { knownError });
    expect(output).toContain('\ninstalled ' + name + '\n');
    const result = await command(page, `python -c '${code}; print("check passed")'`);
    expect(result).toContain('\ncheck passed\n');
  });
}

// Each fresh sandbox otherwise downloads the same 11 MB compiler again.
// Cache only the compiler response, never a package or registry response.
const compilers = new Map();
for (const [name, expression, kind] of npm) {
  test('npm install ' + name, async ({ page }) => {
    await page.route('https://unpkg.com/esbuild-wasm@*/esbuild.wasm', async route => {
      const url = route.request().url();
      if (!compilers.has(url)) {
        const response = await route.fetch({ timeout: 110_000 });
        expect(response.ok()).toBe(true);
        compilers.set(url, { body: await response.body(), headers: response.headers() });
      }
      await route.fulfill(compilers.get(url));
    });
    await command(page, 'npm install ' + name);
    const result = await command(page, probe(name, expression, kind), { knownError: runtimeErrors[name] });
    expect(result).toMatch(kind === 'cli' ? /\n\d+\.\d+\.\d+\n/ : /\ntrue\n/);
  });
}

test('pip reports an interrupted dependency download and repairs it on retry', async ({ page }) => {
  await page.route('**/urllib3-*.whl', route => route.abort(), { times: 1 });
  const output = await command(page, 'pip install requests', { expected: 1 });
  expect(output).toContain('could not install urllib3');
  expect(output).not.toContain('installed requests');
  await command(page, 'python -m pip install requests');
  const result = await command(page, `python -c 'import requests; print(requests.get("https://pypi.org/pypi/requests/json", timeout=10).status_code)'`);
  expect(result).toContain('\n200\n');
});
