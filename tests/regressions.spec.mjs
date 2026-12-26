import { expect, test } from '@playwright/test';
import { command } from './terminal.mjs';

for (const width of [390, 1440]) {
  for (const theme of ['dark','light']) {
    test('pipes and status at ' + width + 'px in ' + theme, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/x');
      await command(page, 'theme ' + theme, new RegExp('theme: ' + theme));
      await command(page, 'echo café | wc -m', /^5$/);
      await command(page, 'echo café | wc -c', /^6$/);
      await command(page, 'echo -n 😀 | wc -m', /^1$/);
      await command(page, "printf 'café' | wc -c", /^5$/);
      await command(page, 'echo | wc -m', /^1$/);
      await command(page, 'echo -n café | cat | tee | wc -m', /^4$/);
      await command(page, 'echo | grep -m1 "^$" | wc -m', /^1$/);
      await command(page, "printf '' | grep -c '^$'", /^0$/, 1);
      await command(page, 'echo café | wc -mc | cat', /^5\s+6$/);
      await command(page, 'wc -l todo.txt', /^5$/);
      await command(page, 'seq 3 | grep -m 1 -c .', /^1$/);
      await command(page, 'seq 5 | grep -vcm2 3', /^2$/);
      await command(page, 'seq 3 | grep -m0 -c .', /^0$/, 1);
      await command(page, 'seq 3 | grep -c z', /^0$/, 1);
      await command(page, 'seq 3 | grep -m -1 .', /non-negative/, 1);
      await command(page, "printf 'aa\\na' | grep -m 1 -o a | wc -l", /^2$/);
      await command(page, "echo Abc | regex '/(?<word>ab)/i'", /word: "Ab"/);
      await command(page, "regex 'x' 'abc'", /no match/, 1);
      await command(page, "regex '/(?:)/u' '😀'", /2 matches/);
      expect(await page.locator('#term').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await page.pageErrors()).toEqual([]);
    });
  }
}

// Run the real Worker locally. Keep the whole test below the API's minute limit.
test('API and MCP return regex matches, useful errors and correct counts', async ({ request }) => {
  const examples = [
    ['regex "ab" "abc"', 0, /^match 1 at 0: "ab"\n1 match$/],
    ["echo AbAB | regex '/(?<word>ab)/i'", 0, /word: "Ab"[\s\S]*at 2: "AB"[\s\S]*2 matches/],
    ["regex '[' abc", 1, /regex:/],
    ["regex '(?=a)' abc", 1, /RE2/],
    ['regex z abc', 1, /^no match$/],
    ['echo café | wc -m', 0, /^5$/],
    ['echo café | wc -c', 0, /^6$/],
    ['seq 3 | grep -m 1 -c .', 0, /^1$/],
  ];
  for (const [cmd, status, expected] of examples) {
    const r = await request.get('/api/run', { params: { cmd } });
    expect(r.status()).toBe(200);
    expect(await r.json(), cmd).toMatchObject({ status, output: expect.stringMatching(expected), truncated: false });
  }
  const mcp = await request.post('/mcp', { data: {
    jsonrpc: '2.0', method: 'tools/call', id: 1,
    params: { name: 'run_command', arguments: { command: 'regex "(ab)" abc' } },
  } });
  expect((await mcp.json()).result).toMatchObject({
    isError: false, content: [{ type: 'text', text: expect.stringMatching(/group 1: "ab"/) }],
  });
});
