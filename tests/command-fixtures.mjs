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
    case 'en.wikipedia.org': return { title: 'Unix', extract: 'A family of operating systems.' };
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
    case 'airport-data.com': return { iata: q.get('iata'), name: 'Test Airport', latitude: 42, longitude: q.get('iata') === 'JFK' ? -74 : -118 };
    case 'date.nager.at': return [{ date: '2026-01-01', name: 'Test Holiday' }];
    case 'cadataapi.state.gov': return [{ Title: 'Sample - Level 1', Updated: '2026-01-01', Summary: 'Test bulletin' }];
    case 'api.weather.gov': return { features: [{ properties: { event: 'Test weather alert', severity: 'Minor' } }] };
    case 'query1.finance.yahoo.com': return { chart: { result: [{ meta: { symbol: 'EX', regularMarketPrice: 123, currency: 'USD' } }] } };
    case 'api.coingecko.com': return path.endsWith('/search') ?
      { coins: [{ id: 'sample', name: 'Sample', symbol: 'EX' }] } : { sample: { usd: 12 } };
    case 'api.fda.gov': return { results: [path.endsWith('label.json') ?
      { openfda: { brand_name: ['Sample'] }, purpose: ['Test label'] } :
      { report_date: '20260120', product_description: 'Test product', classification: 'Example' }] };
    case 'clinicaltrials.gov': return { studies: [{ protocolSection: { identificationModule: { nctId: 'NCT00000000', briefTitle: 'Test study' } } }] };
    case 'eutils.ncbi.nlm.nih.gov': return path.includes('esearch') ?
      { esearchresult: { idlist: ['123'] } } : { result: { 123: { title: 'Test article' } } };
    case 'export.arxiv.org': return '<feed><entry><title>Test preprint</title><id>https://example.org/123</id></entry></feed>';
    case 'api.openalex.org': return { results: [{ display_name: 'Test paper', publication_year: 2025, cited_by_count: 10 }] };
    case 'api.fxtwitter.com': return { user: { name: 'Test user', screen_name: 'sample', followers: 20 } };
    default: throw Error('Missing network fixture for ' + url);
  }
}

export async function mockSources(page) {
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    const local = url.hostname === '127.0.0.1';
    if (local && url.pathname === '/cdn-cgi/trace') return route.fulfill({ body: 'ip=192.0.2.1\nloc=US' });
    const relay = local && url.pathname === '/relay';
    if (local && !relay) return route.continue();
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
