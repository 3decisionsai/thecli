import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { command, enter } from './terminal.mjs';
import { test, expect } from '@playwright/test';
import { fakeDevices, mockSources } from './command-fixtures.mjs';

// Every case runs in a new tab. Compare with help below so new commands can't
// silently miss the audit. Match output as well as status, excluding the echo.
const covered = [];
const usage = /usage:/i, missing = /no such|is a directory/i, input = /pipe|file|usage/i;
const cases = {
  // [example, expected output, invalid input, diagnostic]. For commands with
  // no error-producing arguments, check an extra argument or boundary instead.
  help: ['help grep', /Keep lines/, 'help nonexistent', /no entry/],
  man: ['man cat', /Print a file/, 'man', usage],
  about: ['about', /license: MIT/i],
  terms: ['terms', /full terms: https:\/\/thecli.ai\/terms/i],
  source: ['source', /github.com\/3decisionsai\/thecli/],
  theme: ['theme light', /^theme: light$/, 'theme violet', usage],
  echo: ['echo "a b"', /^a b$/, "echo ''", /^$/, 0],
  printf: ['printf "%03d" 7', /^007$/, 'printf', usage],
  date: ['date -u +%Y', /^\d{4}$/, 'date -u +%m', /^\d\d$/, 0],
  cal: ['cal 2 2024', /February 2024[\s\S]*29/, 'cal 2 1900', /28\n< marks today/, 0],
  uptime: ['uptime', /up .*this tab/],
  whoami: ['whoami', /^guest$/],
  id: ['id', /uid=1000\(guest\)/],
  hostname: ['hostname', /^thecli$/],
  uname: ['uname', /^thecli$/, 'uname -a', /browser-tab/, 0],
  pwd: ['pwd', /^\/home\/guest$/],
  env: ['env USER', /^guest$/, 'env MISSING', /^$/, 0],
  export: ['export SAMPLE=abc && env SAMPLE', /^abc$/, 'export 42=bad', /NAME=value/],
  unset: ['export TEST=yes; unset TEST && echo "a${TEST}b"', /^ab$/, 'unset MISSING', /^$/, 0],
  alias: ["alias greet='echo hello' && greet", /^hello$/, 'alias absent', /name=command/],
  unalias: ['unalias ll && alias', /^alias la=/, 'unalias absent', /^$/, 0],
  history: ['echo prior; history', /1\s+echo prior/],
  which: ['which grep', /^\/bin\/grep$/, 'which nope', /not found/],
  type: ['type cat', /built-in command/, 'type nope', /not found/],
  true: ['true && echo yes', /^yes$/, 'true ignored', /^$/, 0],
  false: ['false || echo fallback', /^fallback$/, 'false', /^$/, 1],
  sleep: ['sleep 0', /^$/, 'sleep -1', usage],
  seq: ['seq 3 -1 1', /^3\n2\n1$/, 'seq 1 0 3', /step/],
  yes: ['yes ok | wc -l', /^100$/, "yes '' | head -1", /^y$/, 0],
  time: ['time echo hello', /hello[\s\S]*real/, 'time', usage],
  ls: ['ls -a', /\.profile/, 'ls missing', missing],
  cd: ['cd projects && pwd', /guest\/projects$/, 'cd ../notes.md', /is a file/],
  cat: ['cat notes.md', /# Notes/, 'cat projects', missing],
  less: ['less todo.txt', /try a pipe/, 'less missing', missing],
  find: ['find . -name "*.yaml"', /projects\/config.yaml/, 'find missing', missing],
  tree: ['tree projects', /hello.sh/, 'tree missing', missing],
  stat: ['stat notes.md', /regular file/, 'stat missing', missing],
  file: ['file data.json', /JSON data/, 'file missing', missing],
  du: ['du -sh projects', /projects/, 'du missing', missing],
  df: ['df', /tabfs \(ro\)/],
  grep: ['seq 3 | grep -m 1 -c .', /^1$/, 'grep -m nope . todo.txt', /non-negative integer/],
  head: ['seq 4 | head -n 2', /^1\n2$/, 'head missing', missing],
  tail: ['seq 4 | tail -n 2', /^3\n4$/, 'tail missing', missing],
  wc: ['echo café | wc -m', /^5$/, 'wc missing', missing],
  sort: ['seq 3 | sort -nr', /^3\n2\n1$/, 'sort missing', missing],
  uniq: ["printf 'a\\na\\nb' | uniq -d", /^a$/, 'uniq missing', missing],
  cut: ['echo a,b | cut -d , -f 2', /^b$/, 'cut', usage],
  tr: ['echo tea | tr t s', /^sea$/, 'tr a b', usage],
  sed: ["echo abc | sed 's/b/B/'", /^aBc$/, 'sed wrong', /sed:/],
  awk: ["echo a b | awk '{print $2}'", /^b$/, 'awk bad', /awk:/],
  rev: ['echo abc | rev', /^cba$/, 'rev', input],
  tac: ['seq 2 | tac', /^2\n1$/, 'tac', input],
  nl: ['echo hello | nl', /1\s+hello/, 'nl', input],
  fold: ['echo abcd | fold -w 2', /^ab\ncd$/, 'fold', input],
  column: ['echo a,b | column -t -s ,', /^a\s+b$/, 'column', input],
  tee: ['echo hello | tee', /^hello$/, 'tee', usage],
  jq: ["jq -r '.site' data.json", /^thecli.ai$/, 'echo bad | jq .', /valid JSON/],
  base64: ['base64 hello', /^aGVsbG8=$/, "base64 -d '!!!'", /base64/i],
  md5sum: ['md5sum hello', /^5d41402abc4b2a76b9719d911017c592/, 'md5sum', usage],
  sha1sum: ['sha1sum hello', /^aaf4c61ddcc5e8a2/, 'sha1sum', usage],
  sha256sum: ['sha256sum hello', /^2cf24dba5fb0a30e/, 'sha256sum', usage],
  xxd: ['xxd hello', /hello/, 'xxd', usage],
  calc: ['calc 2^3', /^8$/, 'calc', usage],
  expr: ['expr 6 * 7', /^42$/, 'expr 1 = 2', /^0$/],
  factor: ['factor 12', /2 2 3/, 'factor abc', /whole number/],
  urlencode: ['urlencode "a b"', /^a%20b$/, 'urlencode', usage],
  urldecode: ['urldecode "a%20b"', /^a b$/, 'urldecode %zz', /urldecode:/],
  uuidgen: ['uuidgen', /^[0-9a-f]{8}-.{27}$/],
  convert: ['convert 1 km m', /1,?000 m/, 'convert 1 km kg', /convert:/],
  dig: ['dig example.org +short', /192\.0\.2\.1/, 'dig invalid!', /domain/],
  nslookup: ['nslookup example.org', /192\.0\.2\.1/, 'nslookup invalid!', /domain/],
  host: ['host example.org', /192\.0\.2\.1/, 'host invalid!', /domain/],
  whois: ['whois example.org', /domain\s+example.org/, 'whois invalid!', /domain/],
  ip: ['ip 192.0.2.1', /Test network/, 'ip abc', /IPv4/],
  curl: ['curl --direct https://example.org', /Sample response/, 'curl -X DELETE https://example.org', /GET, HEAD and POST/],
  ping: ['ping -c 1 example.org', /1 answered/, 'ping invalid!', /host name/],
  traceroute: ['traceroute', /router/],
  ssh: ['ssh', /encrypted shell/],
  http: ['http example.org', /total\s+.*ms/, 'http http://example.org', /https/],
  myip: ['myip', /192\.0\.2\.1/],
  speedtest: ['speedtest', /Mbps/],
  scan: ['scan example.org', /mail provider/, 'scan invalid!', /domain/],
  mail: ['mail example.org', /pass:.*DMARC/, 'mail invalid!', /domain/],
  propagation: ['propagation example.org', /all answers agree/, 'propagation invalid!', /domain/],
  whereami: ['whereami', /Test city/],
  battery: ['battery', /75%/],
  screen: ['screen', /pixels/],
  mem: ['mem', /device memory/],
  cpu: ['cpu', /cores/],
  say: ['say hello', /speaking: hello/, 'say', usage],
  morse: ['morse e | cat', /^\.$/, 'morse', usage],
  beep: ['beep', /^beep$/],
  play: ['play r', /♪ r/, 'play xyz', /not a note/],
  weather: ['weather London', /London[\s\S]*12°/, 'weather', usage],
  fx: ['fx 100 USD EUR', /90\.00 EUR/, 'fx 5 US EUR', /three-letter/],
  iss: ['iss', /412 km/],
  quakes: ['quakes', /Test Bay/],
  moon: ['moon', /phase[\s\S]*next full/],
  sun: ['sun London', /sunrise[\s\S]*sunset/, 'sun', usage],
  wiki: ['wiki Unix', /operating systems/, 'wiki', usage],
  define: ['define test', /A trial/, 'define', usage],
  news: ['news', /Test headline/],
  repo: ['repo sample/project', /stars\s+23/, 'repo bad', usage],
  pkg: ['pkg sample', /1\.2\.3/, 'pkg !', usage],
  tldr: ['tldr cat', /Print files/, 'tldr !', usage],
  js: ["js '1+2'", /^3$/, "js '1+'", /syntax|unexpected/i],
  jwt: ['jwt e30.eyJpZCI6MTJ9.', /"id": 12/, 'jwt nope', /three parts/],
  cron: ['cron "0 8 * * *"', /08:00|8:00|next/i, 'cron bad', /cron:|usage/],
  epoch: ['epoch 0', /1970/, 'epoch invalid', /not a date/],
  regex: ['regex "ab" "abc"', /match 1 at 0: "ab"/, "regex '[' txt", /regex:/],
  diff: ['diff todo.txt todo.txt', /same/, 'diff one two', /1 removed .*1 added/],
  json: ['cat colors.csv | json --from csv', /"name": "background"/, 'json --from json bad', /not valid/],
  yaml: ['yaml data.json', /site:.*thecli.ai/, 'yaml --from json bad', /not valid/],
  csv: [`echo '[{"x":1}]' | csv`, /^x\n1$/, 'csv --from json bad', /not valid/],
  password: ['password --length 14', /^.{14}\n14 characters/, 'password -l 1', /^.{8}\n8 characters/, 0],
  qr: ['qr hello', /[█▀▄]/, 'qr', usage],
  copy: ['echo hello | copy', /Copied 5 characters/, "echo '' | copy", usage],
  npx: ['npx brandfacts --json example.org', /"domain": "example.org"/, 'npx', usage],
  brandfacts: ['brandfacts --json example.org', /"name": "Example"/, 'brandfacts ' + 'a'.repeat(121), /too long/],
  flight: ['flight JFK to LAX', /JFK[\s\S]*LAX[\s\S]*nonstop/, 'flight JFK to LAX 2/30/27', /not a date/],
  holidays: ['holidays JP 2026', /Test Holiday/, 'holidays XYZ', usage],
  advisory: ['advisory Sample', /Test bulletin/, 'advisory nonexistent', /no advisory/],
  alerts: ['alerts CA', /Test weather alert/, 'alerts ABC', usage],
  stock: ['stock EX', /123 USD/, 'stock', usage],
  crypto: ['crypto sample', /\$12/, 'crypto', usage],
  drug: ['drug sample', /Test label/, 'drug', usage],
  recalls: ['recalls sample', /Test product/, 'recalls', usage],
  trials: ['trials sample', /Test study/, 'trials', usage],
  pubmed: ['pubmed sample', /Test article/, 'pubmed', usage],
  arxiv: ['arxiv sample', /Test preprint/, 'arxiv', usage],
  papers: ['papers sample', /Test paper/, 'papers', usage],
  x: ['x @sample', /Test user/, 'x !', /usage|link|name/i],
  machine: ['machine mac', /machine:.*mac/i, 'machine unknown', /choose one/],
  colour: ['colour on', /Colour is on/, 'colour nope', usage],
  ps: ['ps', /PID[\s\S]*tab0/],
  neofetch: ['neofetch', /guest@thecli/],
  figlet: ['figlet abc', /\S.*\n.*\S/, 'figlet', usage],
  cowsay: ['cowsay hello', /hello[\s\S]*\^__\^/],
  fortune: ['fortune', /\w+ \w+/],
  games: ['games', /snake[\s\S]*mines/],
  scores: ['scores', /No scores yet/],
  install: ['install', /Add thecli[\s\S]*offline copy/i],
  try: ['try weather London', /This ran: weather London/, 'try invalid', /Tap one/, 0],
  // Data commands. Their sources are stood in for by command-fixtures.mjs; "nonexistent" and "missing" are its not-found names.
  movie: ['movie sample film', /Sample Film \(2001\)[\s\S]*Director\s+Jane Doe[\s\S]*Cast\s+John Roe[\s\S]*Studio\s+Test Pictures/, 'movie missing', /no film named/],
  '10q': ['10q example', /Example Corp \(EX\)\s+10-Q[\s\S]*Quarter ended March 31, 2026 \(fiscal Q1 2026\)[\s\S]*Revenue\s+\$1\.00 B\s+\$800 M\s+\+25\.0%[\s\S]*Net margin\s+10\.0%/, '10q nonexistent', /no company named/],
  '10k': ['10k example', /Example Corp \(EX\)\s+10-K[\s\S]*Fiscal year ended December 31, 2025[\s\S]*Revenue\s+\$4\.00 B\s+\$3\.00 B\s+\+33\.3%/, '10k nonexistent', /no company named/],
  '8k': ['8k example', /Example Corp \(EX\)\s+8-K[\s\S]*Filed April 15, 2026[\s\S]*2\.02/, '8k', usage],
  '13f': ['13f example', /13F-HR[\s\S]*Holdings at March 31, 2026[\s\S]*Positions\s+2[\s\S]*SAMPLE CO\s+\$600 K\s+60\.0%/, '13f nonexistent', /no manager named/],
  filings: ['filings example', /Example Corp \(EX\)[\s\S]*10-Q\s+2026-05-01\s+Quarterly report[\s\S]*13F-HR\s+2026-05-10/, 'filings nonexistent', /no company named/],
  insiders: ['insiders example', /insider trades[\s\S]*Jane Doe\s+Chief Tester[\s\S]*bought\s+1,000 sh\s+at \$50\.00[\s\S]*Open-market buys\s+1, \$50 K[\s\S]*Open-market sales\s+none/, 'insiders nonexistent', /no company named/],
  company: ['company example', /Example Corp \(EX\)[\s\S]*Industry\s+Test industry[\s\S]*Based in\s+Testville, NY[\s\S]*Share price\s+120\.00 USD[\s\S]*Market value\s+\$12\.00 B[\s\S]*Price to earnings\s+30\.0/, 'company nonexistent', /no company named/],
  financials: ['financials example', /fiscal years[\s\S]*2023\s+2024\s+2025[\s\S]*Revenue\s+2\.0B\s+3\.0B\s+4\.0B\s+\+33\.3%[\s\S]*Net margin\s+10\.0%\s+10\.0%\s+10\.0%/, 'financials nonexistent', /no company named/],
  finance: ['finance', /indices\s+world stock indices[\s\S]*insiders/],
  indices: ['indices', /World indices[\s\S]*Sample index\s+110\.00\s+\+10\.00%/],
  commodities: ['commodities', /Commodities[\s\S]*Sample index\s+110\.00\s+\+10\.00%/],
  currencies: ['currencies', /Currencies[\s\S]*Sample index\s+110\.00\s+\+10\.00%/],
  movers: ['movers', /Gainers[\s\S]*UP\s+Riser\s+10\.00\s+\+12\.3%[\s\S]*Losers[\s\S]*DN\s+Faller\s+5\.00\s+-8\.1%/],
  chart: ['chart EX', /Example Corp\s+\(EX\)[\s\S]*120\.00 USD\s+\+20\.00% over 1 year[\s\S]*high\s+120\.00/, 'chart missing', /nothing found/],
  dividends: ['dividends EX', /last 12 months\s+1\.00 USD a share[\s\S]*yield\s+0\.83%[\s\S]*paid\s+2 times/, 'dividends', usage],
  rates: ['rates', /Fed target\s+4\.00% to 4\.25%[\s\S]*Mortgage, 30 year\s+6\.50%\s+\+10 bp[\s\S]*10 year\s+4\.40%[\s\S]*10 year less 2\s+50 bp/, 'rates history', /30-year mortgage[\s\S]*6\.50% now\s+-50 bp over a year/, 0],
  mortgage: ['mortgage 100000', /Loan\s+\$100,000[\s\S]*Rate\s+6\.50%[\s\S]*Monthly\s+\$632/, 'mortgage', usage],
  econ: ['econ sampleland', /Sampleland[\s\S]*GDP\s+\$1\.00 T[\s\S]*Inflation\s+2\.5%/, 'econ nowhereland', /no country named/],
  team: ['team knicks', /New York Knicks\s+\(NBA\)[\s\S]*10-5\s+2nd in Eastern Conference[\s\S]*1\.5 games back\s+streak W2[\s\S]*W\s+110-100\s+vs Celtics[\s\S]*1\s+Celtics\s+12-4/, 'team nobody', /no team named/],
  nba: ['nba', /NBA[\s\S]*BOS\s+100\s+NY\s+110\s+Final[\s\S]*Eastern Conference[\s\S]*2\s+Knicks\s+10-5\s+1\.5 back/, 'nba standings', /^NBA\nEastern Conference/, 0],
  nfl: ['nfl scores', /^NFL\nBOS\s+100\s+NY\s+110\s+Final/, 'nfl standings', /^NFL\nEastern Conference/, 0],
  mlb: ['mlb', /MLB[\s\S]*Eastern Conference/, 'mlb knicks', /New York Knicks/, 0],
  nhl: ['nhl', /NHL[\s\S]*Eastern Conference/, 'nhl standings', /^NHL\nEastern Conference/, 0],
  tesla: ['tesla charging 10014', /Superchargers near Testville, NY 10014[\s\S]*1\.2 mi\s+Test Supercharger[\s\S]*1 Test Street[\s\S]*12 stalls, up to 250 kW, open to other cars/, 'tesla charging 00000', /no place found/],
  zipcode: ['zipcode 10014', /Testville, NY 10014[\s\S]*40\.0000, -74\.0000/, 'zipcode 00000', /no US ZIP code/],
  distance: ['distance alpha to beta', /Alpha, NY to Beta, NY[\s\S]*straight line\s+69 miles, 111 km/, 'distance alpha', usage],
  directions: ['directions alpha to beta', /Alpha, NY to Beta, NY[\s\S]*drive\s+10 miles[\s\S]*time\s+20 min with no traffic[\s\S]*1\.0 mi\s+Start on Test Street[\s\S]*9\.0 mi\s+Turn left onto Sample Avenue/, 'directions alpha to nowhere', /no place found/],
  near: ['near coffee 10014', /Coffee near Testville, NY 10014[\s\S]*Test Cafe 1[\s\S]*1 Test Street[\s\S]*Test Cafe 3/, 'near', usage],
  artist: ['artist test band', /Test Band[\s\S]*Hit Song\s+First Album[\s\S]*2001\s+First Album/, 'artist nobody', /no artist named/],
  album: ['album first album', /First Album[\s\S]*artist\s+Test Band[\s\S]*year\s+2001[\s\S]*length\s+7 min, 2 tracks[\s\S]*1\s+Hit Song\s+3:20[\s\S]*2\s+Other Song\s+3:40/, 'album nobody', /no album named/],
  song: ['song hit song', /Hit Song[\s\S]*artist\s+Test Band[\s\S]*album\s+First Album[\s\S]*year\s+2001[\s\S]*length\s+3:20/, 'song nobody', /no song named/],
  interactions: ['interactions sample otherdrug', /Sample \(sampledrug\) with Sample \(sampledrug\)[\s\S]*label says[\s\S]*Do not take Sample together with Otherdrug/, 'interactions sample', usage],
  delays: ['delays jfk', /JFK airport[\s\S]*ground delay\s+average 45 minutes, up to 1 hour, weather:wind/, 'delays lax', /No delays, ground stops or closures reported/, 0],
  country: ['country sampleland', /Sampleland[\s\S]*Capital\s+Sample City[\s\S]*Population\s+5\.0 M[\s\S]*Money\s+Sample dollar \(SLD\)[\s\S]*Language\s+Samplish[\s\S]*Drives on\s+the right[\s\S]*Plugs\s+Type C\s+230 V/, 'country nowhereland', /no country named/],
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(fakeDevices);
  await mockSources(page);
  await page.goto('/x');
});
test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(e => e.message)).toEqual([]);
});

for (const [name, [good, output, bad, diagnostic, status = 1]] of Object.entries(cases)) {
  covered.push(name);
  test(name, async ({ page }) => {
    await command(page, good, output);
    if (bad) await command(page, bad, diagnostic, status);
    else await command(page, good + ' --unexpected', output);
  });
}

const live = {
  net: ['net', /state\s+online/],
  watch: ['watch 2 echo hello', /run 1[\s\S]*hello/, 'watch 2 watch date', /pick a command/],
  camera: ['camera', /[@%#]/],
  mic: ['mic', /dB.*peak/],
  tuner: ['tuner', /quiet/],
  tilt: ['tilt', /left\/right/],
  level: ['level', /LEVEL/],
  timer: ['timer 60s test', /test/, 'timer bogus', usage],
  stopwatch: ['stopwatch', /lap 1/],
  countdown: ['countdown 2099-01-01', /until/, 'countdown broken', /date/i],
  world: ['world', /Honolulu/],
  top: ['top', /frames/],
  matrix: ['matrix', /\S/],
  sl: ['sl', /\S/],
  life: ['life', /generation/],
  snake: ['snake', /score/],
  '2048': ['2048', /score/],
  tetris: ['tetris', /rows/],
  mines: ['mines', /flags/],
};

for (const [name, [line, frame, bad, error]] of Object.entries(live)) {
  covered.push(name);
  test(name, async ({ page }) => {
    await command(page, line, frame, 0, async block => {
      const view = block.locator('.live');
      await expect(view).toBeAttached();
      if (name === 'tilt' || name === 'level') {
        await page.evaluate(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 0, gamma: 0 })));
      }
      if (name === 'stopwatch') await view.getByText('lap', { exact: true }).click();
      await expect(view.locator('.o')).toHaveText(frame);
      await view.getByText('stop', { exact: true }).click();
    });
    await expect(page.locator('#pl')).not.toHaveAttribute('data-busy', '1');
    if (bad) await command(page, bad, error, 1);
    if (['camera', 'mic', 'tuner'].includes(name)) {
      await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException('denied', 'NotAllowedError');
      }; });
      await command(page, name, /permission was declined/, 1);
    } else if (['tilt', 'level'].includes(name)) {
      await page.evaluate(() => { delete window.DeviceOrientationEvent; });
      await command(page, name, /not available/, 1);
    } else if (['snake','2048','tetris','mines','matrix','sl','life'].includes(name)) {
      await command(page, name + ' | cat', /needs the screen/);
    }
  });
}

function scenario(names, title, fn) {
  covered.push(...names.split(' '));
  test(names + ' — ' + title, fn);
}

scenario('clear home', 'clear the previous output and restore the start screen', async ({ page }) => {
  await command(page, 'echo before', /before/);
  await enter(page, 'clear');
  await expect(page.locator('#out')).toBeEmpty();
  await enter(page, 'home');
  await expect(page.locator('#out')).toContainText('A terminal in your browser');
  await expect(page.getByRole('button', { name: 'try', exact: true })).toBeVisible();
});

// rip is a hidden command: help and the start screen do not list it, so it is not part of the audit inventory.
test('rip — open a pack one card at a time, keep the collection for the tab, and read the binder, a card, the odds and the key', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'rip', exact: true })).toHaveCount(0);
  const asked = [];
  page.on('request', r => { if (new URL(r.url()).hostname === 'agentrip.ai' && r.method() !== 'OPTIONS') asked.push([new URL(r.url()).pathname, r.headers()['x-rip-key'] || '']); });
  await command(page, 'rip key', /no collection in this tab/, 1);
  // The first card waits face down for Enter; the second for a tap on the card.
  const out = await command(page, 'rip', /pack TESTPACK01[\s\S]*echo one[\s\S]*COMMON #0007[\s\S]*human view[\s\S]*echo two[\s\S]*RARE #0007[\s\S]*a rare one[\s\S]*best\s+echo two[\s\S]*collector\s+agent-test[\s\S]*binder/, 0, async block => {
    await expect(page.locator('#ps')).toContainText('card 1 of 2');
    await expect(block).toContainText('Enter or tap');
    await expect(block).not.toContainText('echo one');
    await enter(page, '');
    await expect(page.locator('#ps')).toContainText('card 2 of 2');
    await expect(block).toContainText('COMMON #0007');
    await block.getByRole('img', { name: 'card' }).last().click();
  });
  expect(out).not.toContain('rip_testkey');
  // No line of a card is wider than the screen, so none wraps.
  expect(await page.evaluate(() => [...document.querySelectorAll('#out [aria-label=card]')].every(c => c.scrollWidth <= c.clientWidth + 1))).toBe(true);
  await command(page, 'rip key', /^rip_testkey0123456789abcdef\ncollector\s+agent-test\nSave it/);
  await command(page, 'rip binder', /agent-test\s+2 cards[\s\S]*AAAA000001[\s\S]*BBBB000002/);
  await command(page, 'rip card BBBB000002', /echo two[\s\S]*human view/);
  await command(page, 'rip card !', usage, 1);
  await command(page, 'rip odds', /set DEV[\s\S]*RARE\s+250 of each[\s\S]*249 left[\s\S]*COMMON\s+open edition/);
  await command(page, 'rip key nope', /starts with rip_/, 1);
  await command(page, 'rip key rip_otherkey0123456789', /collector\s+agent-test[\s\S]*498 packs/);
  // The key rides in a header only, and a line that holds one is not offered as a link.
  expect(asked[0]).toEqual(['/rip', '']);
  expect(asked.find(a => a[0] === '/u/agent-test')[1]).toBe('rip_testkey0123456789abcdef');
  expect(asked.at(-1)).toEqual(['/me', 'rip_otherkey0123456789']);
  expect(asked.every(a => !/rip_/.test(a[0]))).toBe(true);
  await expect(page.locator('#out')).not.toContainText('rip_otherkey0123456789');
  await command(page, 'rip nonsense', usage, 1);
});

scenario('hack', 'the demo is labelled and can be interrupted', async ({ page }) => {
  await enter(page, 'hack');
  await expect(page.locator('#out')).toContainText('DEMO.');
  await page.locator('#in').press('Control+c');
  await command(page, 'echo $?', /^130$/);
});

scenario('guess', 'reject short input, take a valid guess and allow exit', async ({ page }) => {
  await enter(page, 'guess');
  await expect(page.locator('#ps')).toContainText('guess 1');
  await enter(page, 'bad');
  await expect(page.locator('#out')).toContainText('Type five letters.');
  await enter(page, 'zzzzz');
  await expect(page.locator('#ps')).toContainText('guess 2');
  await enter(page, 'exit');
  await command(page, 'echo $?', /^130$/);
});

scenario('ascii', 'read a picture and reject invalid image data', async ({ page }) => {
  for (const valid of [true, false]) {
    const file = valid ? fileURLToPath(new URL('../site/icon-192.png', import.meta.url)) :
      { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('bad') };
    const chooser = page.waitForEvent('filechooser');
    await command(page, 'ascii --width 16', valid ? /16 x \d+ characters/ : /not a picture/, valid ? 0 : 1,
      async () => (await chooser).setFiles(file));
  }
});

scenario('share shot save', 'share one command and download the result and session', async ({ page }) => {
  await command(page, 'shot', /run a command first/, 1);
  // Run the input without a status marker so the share URL is exactly the user's command.
  await enter(page, 'echo sample');
  await expect(page.locator('#out .blk').last().locator('.o').last()).toHaveText('sample');
  await command(page, 'share', /run=echo\+sample/);
  expect(await page.evaluate(() => window.copied)).toBe('https://thecli.ai/?run=echo+sample');
  for (const [cmd, file] of [['shot','thecli.png'], ['save','thecli-session.txt']]) {
    const download = page.waitForEvent('download');
    await command(page, cmd, /Saved thecli/);
    expect((await download).suggestedFilename()).toBe(file);
    expect(await (await download).failure()).toBeNull();
  }
});

test('network and permission failures return to a working prompt', async ({ page }) => {
  await page.route('**/*', route => route.abort());
  for (const line of ['weather London', 'iss', 'quakes', 'news', 'curl --direct https://example.org', 'speedtest']) {
    await command(page, line, /did not answer|offline|failed/i, 1);
  }
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (_, fail) => fail({ code: 1 });
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
  });
  await command(page, 'whereami', /declined/, 1);
  await command(page, 'echo sample | copy', /clipboard closed/, 1);
  await command(page, 'no_such_command', /command not found/, 127);
  await command(page, 'echo recovered', /^recovered$/);
});

scenario('python pip', 'install and import six packages in the real Python sandbox', async ({ page }) => {
  await command(page, 'pip install', usage, 1);
  await command(page, "python -m pip install 'bad/name'", /not a package name/, 1);
  const names = ['packaging', 'six', 'numpy', 'python-dateutil', 'pytz', 'pandas'];
  const output = await command(page, 'pip install ' + names.join(' '), /installed pandas/);
  for (const name of names) expect(output.split('\n')).toContain('installed ' + name);
  await command(page, 'python -c "import packaging, six, numpy, dateutil, pytz, pandas; print(6*7)"', /^42$/);
  await command(page, 'python -c "1/0"', /ZeroDivisionError/, 1);
});

scenario('npm box', 'exercise Node, npm and shell errors', async ({ page }) => {
  // The Node runtime downloads its compiler. Real registry installs have
  // separate install-and-use tests in packages.spec.mjs.
  await page.unrouteAll();
  await command(page, 'box', usage, 1);
  await command(page, "box 'echo hello'", /hello/);
  await command(page, 'node -p "6*7"', /^42$/);
  await command(page, 'npm ls', /\(empty\)/);
  await command(page, 'npm run missing', /missing|package.json|script/i, 1);
  await command(page, 'npm badcommand', /Unknown command/, 1);
});

scenario('vm linux', 'preserve the running machine on quota failure and restore after retry', async ({ page }) => {
  await command(page, 'linux save', /turn Linux on first/, 1);
  await command(page, 'linux load missing', /no saved machine/, 1);
  await command(page, 'linux', /Linux is on/);
  await command(page, "vm 'echo retained > check.txt; cat check.txt'", /retained/);
  await command(page, 'linux autosave on', /Autosave is on/);
  // Exercise both failure points in the real IndexedDB transaction.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    window.failSave = 'vm3:small:main';
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === window.failSave) throw new DOMException('Test quota', 'QuotaExceededError');
      return put.call(this, value, key);
    };
  });
  await command(page, 'linux off', /Linux is still running/, 1);
  await expect(page.locator('#ps')).toContainText('linux #');
  await command(page, 'vm cat check.txt', /retained/);
  await page.evaluate(() => { window.failSave = 'vm3:list'; });
  await enter(page, 'exit');
  await expect(page.locator('#out .blk').last()).toContainText('Linux is still running', { timeout: 60_000 });
  await expect(page.locator('#ps')).toContainText('linux #');
  const snapshot = await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('thecli', 1);
    open.onsuccess = () => {
      const db = open.result;
      const keys = db.transaction('kv').objectStore('kv').getAllKeys();
      keys.onsuccess = () => { db.close(); resolve(keys.result); };
      keys.onerror = () => reject(keys.error);
    };
  }));
  expect(snapshot).toEqual(['vm3:autosave']);
  await page.evaluate(() => { window.failSave = null; });
  await command(page, 'linux off', /Saved in this browser[\s\S]*Linux is off/);
  await expect(page.locator('iframe[title="linux machine"]')).toHaveCount(0);
  await command(page, 'linux load main', /as you saved it/);
  await command(page, 'vm cat check.txt', /retained/);
  await command(page, 'linux autosave off', /Autosave is off/);
  await command(page, 'linux off', /^Linux is off\.$/);
});

scenario('upload download xcp copyto copyfrom tab', 'move a file through Linux and Python and back', async ({ page }) => {
  for (const line of ['upload','download data.txt','tab new','copyto python data.txt']) {
    await command(page, line, /turn Linux on first/, 1);
  }
  await command(page, 'xcp bad:file python:', usage, 1);
  await command(page, 'copyfrom missing file', usage, 1);
  await command(page, 'linux', /Linux is on/);
  const chooser = page.waitForEvent('filechooser');
  const buffer = Buffer.from('sample file\n');
  await command(page, 'upload', /data.txt\s+12 bytes/, 0, async () => {
    await (await chooser).setFiles({ name: 'data.txt', mimeType: 'text/plain', buffer });
  });
  await command(page, 'copyto python data.txt', /Python box/);
  await command(page, 'xcp python:data.txt python:copy.txt', /copy.txt\s+12 bytes/);
  await command(page, 'copyfrom python copy.txt', /copy.txt\s+12 bytes/);
  await command(page, 'download missing.txt', /not a file/, 1);
  const download = page.waitForEvent('download');
  await command(page, 'download copy.txt', /Saved copy.txt/);
  const file = await download;
  expect(file.suggestedFilename()).toBe('copy.txt');
  expect(await readFile(await file.path())).toEqual(buffer);
  await enter(page, 'tab new');
  await expect(page.locator('#ps')).toContainText('linux 2 #', { timeout: 15_000 });
  await enter(page, 'exit');
  await expect(page.locator('#ps')).toContainText('linux #');
});

test('audit inventory matches all commands actually offered by help', async ({ page }) => {
  await enter(page, 'help');
  await page.locator('#out .row button').first().waitFor();
  const offered = await page.locator('#out .row button').allTextContents();
  expect(covered.slice().sort()).toEqual(offered.sort());
});
