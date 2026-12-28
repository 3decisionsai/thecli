import { expect } from '@playwright/test';

export async function enter(page, line) {
  const input = page.locator('#in');
  await input.fill(line);
  await input.press('Enter');
}

// The marker proves the shell finished. Ignore echoed input when matching.
export async function command(page, line, pattern, status = 0, interact) {
  const blocks = page.locator('#out > .blk');
  const block = blocks.nth(await blocks.count());
  await enter(page, line + '; echo __status_$?');
  if (interact) await interact(block);
  await block.getByText(/^__status_\d+$/).waitFor({ timeout: 135_000 });
  const lines = (await block.innerText()).split('\n');
  expect(lines.pop(), line + '\n' + lines.join('\n')).toBe('__status_' + status);
  const output = lines.slice(1).join('\n').trim();
  expect(output, line).toMatch(pattern);
  return output;
}
