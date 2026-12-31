// Small, synthetic responses. No public lookup, relay traffic or device data is
// needed to exercise parsing, formatting, failure handling and exit status.
function response(url) {
  const { hostname: host, pathname: path, searchParams: q } = new URL(url);
  switch (host) {
    case 'cloudflare-dns.com':
    case 'dns.google':
    case 'doh.dns.sb': {
      const name = q.get('name');
      const type = q.get('type');
      const records = {
        A: [1, '192.0.2.1'], AAAA: [28, '2001:db8::1'], MX: [15, '10 mail.example.org.'],
        NS: [2, 'ns.example.org.'], TXT: [16, name.startsWith('_dmarc') ? 'v=DMARC1; p=reject; rua=mailto:audit@example.org' : 'v=spf1 -all'],
      };
      const [id, data] = records[type] || records.A;
      return { Status: 0, Answer: [{ name, type: id, TTL: 60, data }] };
    }
    case 'rdap.org': return { ldhName: 'example.org', name: 'Test network', country: 'US' };
    case 'example.org': return 'Sample response';
    case 'speed.cloudflare.com': return 'sample bytes';
    case 'api.bigdatacloud.net': return { city: 'Test city' };
    case 'geocoding-api.open-meteo.com': return { results: [
      { name: 'London', country_code: 'GB', latitude: 51, longitude: 0, timezone: 'Europe/London' },
    ] };
    case 'api.open-meteo.com': return {
      current: { temperature_2m: 12, apparent_temperature: 11, weather_code: 0, wind_speed_10m: 5, relative_humidity_2m: 70 },
      daily: { time: ['2026-06-01','2026-06-02'], weather_code: [0,0], temperature_2m_max: [15,16],
        temperature_2m_min: [8,9], precipitation_probability_max: [10,20] },
    };
    case 'api.frankfurter.dev': return { rates: { EUR: 0.9 }, date: '2026-05-01' };
    case 'api.wheretheiss.at': return { longitude: 2, latitude: 3, altitude: 412, velocity: 27000 };
    case 'earthquake.usgs.gov': return { features: [
      { properties: { place: 'Test Bay', mag: 5, time: Date.now() } },
    ] };
    case 'en.wikipedia.org': {
      if (!(q.get('gsrsearch') || '').startsWith('hastemplate:')) return { title: 'Unix', extract: 'A family of operating systems.' };
      return { query: { pages: /missing/.test(q.get('gsrsearch')) ? [] : [{ title: 'Sample Film (2001 film)', index: 1, description: '2001 test film', extract: 'A sample film.',
        revisions: [{ slots: { main: { content: '{{Infobox film\n| name = Sample Film\n| director = Jane Doe\n| starring = John Roe\n| studio = Test Pictures\n| released = {{Film date|2001|1|1}}\n| runtime = 100 minutes\n}}\n' } } }] }] } };
    }
    case 'api.dictionaryapi.dev': return [{ word: 'test', meanings: [{ definitions: [{ definition: 'A trial.' }] }] }];
    case 'hn.algolia.com': return { hits: [{ title: 'Test headline', objectID: '12', created_at: new Date().toISOString() }] };
    case 'api.github.com': return { full_name: 'sample/project', stargazers_count: 23, forks_count: 1,
      open_issues_count: 2, pushed_at: '2026-01-01', html_url: 'https://github.com/sample/project' };
    case 'registry.npmjs.org': return { name: 'sample', version: '1.2.3' };
    case 'api.npmjs.org': return { downloads: 123 };
    case 'crates.io':
    case 'pypi.org': return {};
    case 'raw.githubusercontent.com': return '# cat\n> Print files\n- Example\n`cat file.txt`';
    case 'thebrandfacts.ai': return { name: 'Example', domain: 'example.org' };
    case 'api.adsb.lol': return { ac: [] };
    case 'agentrip.ai': {
      // A pack of two cards. Each is a frame 33 wide with one row of a code, as the real ones are.
      const face = (code, rar) => ['+' + '-'.repeat(31) + '+', '| ' + code.padEnd(29) + ' |', '| ' + '\u2588\u2580\u2584 '.repeat(8).slice(0, 29) + ' |',
        '+' + '-'.repeat(31) + '+', '| ' + rar.padEnd(29) + ' |', '+' + '-'.repeat(31) + '+'];
      const card = (id, code, rarity, flare) => ({ id, code, name: 'TEST CARD', rarity, serial: 7, run: rarity === 'rare' ? 250 : null, set: 'DEV', flavor: 'a test',
        odds_percent: 5, url: 'https://agentrip.ai/c/' + id, ascii: face(code, rarity.toUpperCase() + ' #0007'), flare });
      const one = card('AAAA000001', 'echo one', 'common', ''), two = card('BBBB000002', 'echo two', 'rare', '* a rare one *');
      if (path === '/rip') return { pack: 'TESTPACK01', set: 'DEV', collector: { handle: 'agent-test', new: true, key: 'rip_testkey0123456789abcdef' }, cards: [one, two], best: two,
        binder: 'https://agentrip.ai/u/agent-test', packs_left_today: 499 };
      if (path === '/u/agent-test') return { handle: 'agent-test', count: 2, cards: [one, two] };
      if (path === '/c/BBBB000002') return { ...two, owner: 'agent-test' };
      if (path === '/me') return { handle: 'agent-test', binder: 'https://agentrip.ai/u/agent-test', packs_left_today: 498 };
      if (path === '/odds') return { set: 'DEV', pack_size: 5, odds_percent: { slots_1_to_4: { common: 74 }, slot_5: { uncommon: 72 } },
        cards: [{ code: 'echo two', name: 'TEST CARD', rarity: 'rare', run: 250, minted: 1, left: 249 }, { code: 'echo one', name: 'TEST CARD', rarity: 'common', run: null, minted: 3, left: null }] };
      throw Error('Missing card fixture for ' + url);
    }
    case 'airport-data.com': return { iata: q.get('iata'), name: 'Test Airport', latitude: 42, longitude: q.get('iata') === 'JFK' ? -74 : -118 };
    case 'date.nager.at': return [{ date: '2026-01-01', name: 'Test Holiday' }];
    case 'cadataapi.state.gov': return [{ Title: 'Sample - Level 1', Updated: '2026-01-01', Summary: 'Test bulletin' }];
    case 'api.weather.gov': return { features: [{ properties: { event: 'Test weather alert', severity: 'Minor' } }] };
    case 'query1.finance.yahoo.com': return { chart: { result: [{ meta: { symbol: 'EX', regularMarketPrice: 123, currency: 'USD' } }] } };
    case 'api.coingecko.com': return path.endsWith('/search') ?
      { coins: [{ id: 'sample', name: 'Sample', symbol: 'EX' }] } : { sample: { usd: 12 } };
    case 'api.fda.gov': return { results: [path.endsWith('label.json') ?
      { openfda: { brand_name: ['Sample'], generic_name: ['sampledrug'] }, purpose: ['Test label'], drug_interactions: ['Do not take Sample together with Otherdrug.'] } :
      { report_date: '20260120', product_description: 'Test product', classification: 'Example' }] };
    case 'clinicaltrials.gov': return { studies: [{ protocolSection: { identificationModule: { nctId: 'NCT00000000', briefTitle: 'Test study' } } }] };
    case 'eutils.ncbi.nlm.nih.gov': return path.includes('esearch') ?
      { esearchresult: { idlist: ['123'] } } : { result: { 123: { title: 'Test article' } } };
    case 'export.arxiv.org': return '<feed><entry><title>Test preprint</title><id>https://example.org/123</id></entry></feed>';
    case 'api.openalex.org': return { results: [{ display_name: 'Test paper', publication_year: 2025, cited_by_count: 10 }] };
    case 'api.fxtwitter.com': return { user: { name: 'Test user', screen_name: 'sample', followers: 20 } };
    case 'api.worldbank.org': {
      const year = String(new Date().getFullYear() - 1), country = { value: 'Sampleland' };
      if (!path.includes('/indicator/')) return [{}, [{ name: 'Sampleland', iso2Code: 'SL', region: { id: 'XX' } }]];
      return [{}, [{ country, indicator: { id: 'NY.GDP.MKTP.CD' }, value: 1e12, date: year }, { country, indicator: { id: 'FP.CPI.TOTL.ZG' }, value: 2.5, date: year }]];
    }
    case 'query.wikidata.org': { const v = value => ({ value }); return { results: { bindings: [{ cLabel: v('Sampleland'), capLabel: v('Sample City'), pop: v('5000000'),
      curLabel: v('Sample dollar'), curCode: v('SLD'), langLabel: v('Samplish'), call: v('+999'), sideLabel: v('right'), plugLabel: v('Type C'), volt: v('230'), tldLabel: v('.sl') }] } }; }
    case 'api.zippopotam.us': return path.endsWith('/10014') ? { places: [{ 'place name': 'Testville', 'state abbreviation': 'NY', latitude: '40.0', longitude: '-74.0' }] } : {};
    case 'nominatim.openstreetmap.org': {
      const name = q.get('q') || '';
      if (/nowhere/i.test(name)) return [];
      if (q.get('bounded')) return [1, 2, 3].map(n => ({ name: 'Test Cafe ' + n, lat: String(40 + n / 1000), lon: '-74', address: { house_number: String(n), road: 'Test Street' } }));
      const city = name[0].toUpperCase() + name.slice(1).toLowerCase();
      return [{ name: city, lat: /beta/i.test(name) ? '41' : '40', lon: '-74', address: { city, state: 'NY', country_code: 'us' } }];
    }
    case 'router.project-osrm.org': return { routes: [{ distance: 16093.4, duration: 1200, legs: [{ steps: [
      { maneuver: { type: 'depart' }, name: 'Test Street', distance: 1609.34 }, { maneuver: { type: 'turn', modifier: 'left' }, name: 'Sample Avenue', distance: 14484 },
      { maneuver: { type: 'arrive' }, name: '', distance: 0 }] }] }] };
    case 'api.deezer.com': {
      const none = /nobody/.test(q.get('q') || ''), band = { name: 'Test Band' }, album = { id: 2, title: 'First Album' };
      if (path === '/search/artist') return { data: none ? [] : [{ id: 1, name: 'Test Band', link: 'https://example.org/artist' }] };
      if (path === '/artist/1/top') return { data: [{ title: 'Hit Song', album }] };
      if (path === '/artist/1/albums') return { data: [{ title: 'First Album', release_date: '2001-01-01', record_type: 'album' }] };
      if (path === '/search/album') return { data: none ? [] : [{ ...album, record_type: 'album', artist: band }] };
      if (path === '/album/2') return { ...album, artist: band, release_date: '2001-01-01', genres: { data: [{ name: 'Rock' }] }, label: 'Test Label', nb_tracks: 2, duration: 420,
        tracks: { data: [{ title: 'Hit Song', duration: 200 }, { title: 'Other Song', duration: 220 }] }, link: 'https://example.org/album' };
      if (path === '/search/track') return { data: none ? [] : [{ title: 'Hit Song', duration: 200, preview: 'https://example.org/preview.mp3', link: 'https://example.org/track', artist: band, album }] };
      throw Error('Missing music fixture for ' + url);
    }
    case 'nasstatus.faa.gov': return '<AIRPORT_STATUS_INFORMATION><Update_Time>Fri May 1 12:00:00 2026 GMT</Update_Time><Delay_type><Name>Ground Delay Programs</Name><Ground_Delay_List>' +
      '<Ground_Delay><ARPT>JFK</ARPT><Reason>weather:wind</Reason><Avg>45 minutes</Avg><Max>1 hour</Max></Ground_Delay></Ground_Delay_List></Delay_type></AIRPORT_STATUS_INFORMATION>';
    default: throw Error('Missing network fixture for ' + url);
  }
}

// What this site's own data addresses (/api/sec, /api/mkt, /api/sports, /api/ev in src/worker.js) would answer.
// Returns [status, body]. A name with "nonexistent" or "missing" in it is the not-found case.
function siteData(path, q) {
  const ask = (q.get('q') || '') + (q.get('zip') || ''), gone = [404, { error: 'not found' }];
  const day = 86400, now = Math.floor(Date.now() / 1000), acc = n => '0000000001-26-00000' + n;
  const knicks = { abbr: 'NY', name: 'Knicks', full: 'New York Knicks', w: '10', l: '5', t: '', otl: '', pts: '', pct: '.667', gb: '1.5', streak: 'W2' };
  const celtics = { abbr: 'BOS', name: 'Celtics', full: 'Boston Celtics', w: '12', l: '4', t: '', otl: '', pts: '', pct: '.750', gb: '-', streak: 'W1' };
  const table = { name: 'Eastern Conference', teams: [celtics, knicks] };
  const game = { t: '2026-05-01T23:30:00Z', state: 'post', detail: 'Final', home: { abbr: 'NY', name: 'Knicks', score: '110', win: true }, away: { abbr: 'BOS', name: 'Celtics', score: '100', win: false } };
  const span = (start, end, val) => ({ start, end, val });
  switch (path) {
    case '/api/sec/company': return /nonexistent/.test(ask) ? gone : [200, { cik: '0000000001', name: 'Example Corp', ticker: 'EX', fye: '1231', sic: 'TEST INDUSTRY', exchange: 'NYSE', city: 'TESTVILLE', state: 'NY', list: [
      { form: '10-Q', filed: '2026-05-01', period: '2026-03-31', acc: acc(2), doc: 'q.htm', items: '' }, { form: '8-K', filed: '2026-04-15', period: '2026-04-15', acc: acc(3), doc: 'e.htm', items: '2.02,9.01' },
      { form: '13F-HR', filed: '2026-05-10', period: '2026-03-31', acc: acc(4), doc: '', items: '' }, { form: '10-K', filed: '2026-02-01', period: '2025-12-31', acc: acc(1), doc: 'k.htm', items: '' }] }];
    case '/api/sec/facts': return [200, { facts: q.get('acc') === acc(1) ?
      { Revenues: { USD: [span('2025-01-01', '2025-12-31', 4e9), span('2024-01-01', '2024-12-31', 3e9)] }, NetIncomeLoss: { USD: [span('2025-01-01', '2025-12-31', 4e8), span('2024-01-01', '2024-12-31', 3e8)] } } :
      { Revenues: { USD: [span('2026-01-01', '2026-03-31', 1e9), span('2025-01-01', '2025-03-31', 8e8)] }, NetIncomeLoss: { USD: [span('2026-01-01', '2026-03-31', 1e8), span('2025-01-01', '2025-03-31', 8e7)] } } }];
    case '/api/sec/holdings': return [200, { total: 1000000, count: 2, rows: [{ name: 'SAMPLE CO', v: 600000, sh: 1000 }, { name: 'OTHER CO', v: 400000, sh: 500 }] }];
    case '/api/sec/history': return [200, { cik: '0000000001', ends: ['2023-12-31', '2024-12-31', '2025-12-31'], rows: { Revenues: [2e9, 3e9, 4e9], NetIncomeLoss: [2e8, 3e8, 4e8] }, shares: { value: 1e8, asof: '2026-01-31' } }];
    case '/api/sec/insiders': return [200, { cik: '0000000001', name: 'Example Corp', ticker: 'EX', looked: 1, filings: [{ filed: '2026-04-02', name: 'DOE JANE', role: 'Chief Tester', plan: false, acc: acc(5), doc: 'f4.xml',
      moves: [{ code: 'P', what: 'bought', shares: 1000, value: 50000, price: 50, date: '2026-04-01', after: 5000 }] }] }];
    case '/api/mkt/board': return [200, { rows: [{ symbol: '^EX', name: 'Sample index', price: 110, prev: 100, currency: 'USD', time: now }] }];
    case '/api/mkt/movers': return [200, { gainers: [{ symbol: 'UP', name: 'Riser', price: 10, pct: 12.3, volume: 1e6, cap: 1e9 }], losers: [{ symbol: 'DN', name: 'Faller', price: 5, pct: -8.1, volume: 2e6, cap: 1e9 }], active: [] }];
    case '/api/mkt/history': return /missing/.test(ask) ? gone : [200, { symbol: 'EX', name: 'Example Corp', currency: 'USD', exchange: 'NYSE', type: 'EQUITY', price: 120, time: now, hi52: 130, lo52: 90, range: q.get('range') || '1y',
      points: [[now - 300 * day, 100], [now - 150 * day, 110], [now, 120]], dividends: [{ t: now - 100 * day, amount: 0.5 }, { t: now - 10 * day, amount: 0.5 }], splits: [] }];
    case '/api/mkt/rates': return [200, { fed: { date: '2026-05-01', rate: 4.1, from: 4, to: 4.25 }, sofr: { date: '2026-05-01', rate: 4.2 }, mortgage: { date: '2026-05-01', r30: 6.5, r15: 5.8, prev30: 6.4, prev15: 5.7 },
      mortgageHistory: [['2025-05-01', 7], ['2026-05-01', 6.5]], curve: { date: '05/01/2026', prevDate: '04/30/2026', tenors: [{ t: '2 Yr', v: 3.9, prev: 3.8 }, { t: '10 Yr', v: 4.4, prev: 4.4 }] } }];
    case '/api/sports/team': return /knicks/.test(ask) ? [200, { teams: [{ league: 'NBA', team: knicks, place: 2, table, live: [], recent: [{ ...game, mine: 'home' }], next: [] }] }] : gone;
    case '/api/sports/league': return [200, { league: (q.get('l') || '').toUpperCase(), games: [game], tables: [table] }];
    case '/api/ev/tesla': return /00000/.test(ask) ? gone : [200, { place: 'Testville, NY 10014', lat: 40, lon: -74, sites: [{ miles: 1.2, name: 'Test Supercharger', street: '1 Test Street', city: 'Testville', state: 'NY', zip: '10014', country: 'USA', lat: 40.01, lon: -74.01, stalls: 12, kw: 250, open: true, at: '' }] }];
    default: return null;
  }
}

export async function mockSources(page) {
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    const local = url.hostname === '127.0.0.1';
    if (local && url.pathname === '/cdn-cgi/trace') return route.fulfill({ body: 'ip=192.0.2.1\nloc=US' });
    const relay = local && url.pathname === '/relay';
    if (local && /^\/api\/(sec|mkt|sports|ev)\//.test(url.pathname)) {
      const hit = siteData(url.pathname, url.searchParams);
      if (!hit) throw Error('Missing site data fixture for ' + url);
      return route.fulfill({ status: hit[0], contentType: 'application/json', body: JSON.stringify(hit[1]) });
    }
    if (local && !relay) return route.continue();
    // A request that carries its own header (the collector key) is asked about first.
    if (!local && req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    const result = response(relay ? req.postDataJSON().url : url);
    const headers = { 'access-control-allow-origin': '*' };
    if (relay) headers['x-relay-status'] = '200';
    return route.fulfill({ headers, body: typeof result === 'string' ? result : JSON.stringify(result) });
  });
}

// Use only in the isolated browser context. Never open the host clipboard,
// speaker, camera, microphone or location provider.
export function fakeDevices() {
  const stub = (k, value) => Object.defineProperty(navigator, k, { value, configurable: true });
  stub('clipboard', { writeText: async text => { window.copied = text; } });
  stub('share', undefined);
  stub('canShare', undefined);
  stub('getBattery', async () => ({ level: 0.75, charging: false, dischargingTime: Infinity }));
  stub('geolocation', { getCurrentPosition: ok => ok({ coords: { latitude: 51, longitude: 0, accuracy: 10 } }) });
  stub('mediaDevices', { getUserMedia: async ({ video }) => {
    if (!video) return new AudioContext().createMediaStreamDestination().stream;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 120, 120);
    return canvas.captureStream(5);
  } });
  Object.defineProperty(window, 'speechSynthesis', { value: {
    cancel() {}, speak(utterance) { queueMicrotask(() => utterance.onend()); },
  } });
  // Web Audio still runs. Keep its output disconnected from the speakers.
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (out, ...args) {
    if (out instanceof AudioDestinationNode) return out;
    return connect.call(this, out, ...args);
  };
}
