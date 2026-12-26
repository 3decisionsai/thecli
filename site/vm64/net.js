/*
 * thecli.ai: the network layer of the 64-bit machine asks for pages with the browser's own fetch.
 * A site that answers browsers directly is asked directly, so an API key typed in the machine goes
 * straight from this tab to that site. A site that turns browsers away is asked through thecli's relay.
 */
(() => {
  const direct = self.fetch.bind(self);
  const viaRelay = async (url, init) => {
    const headers = {}; new Headers(init.headers || {}).forEach((v, k) => { headers[k] = v; });
    const q = { url, method: (init.method || 'GET').toUpperCase(), headers, raw: true };
    if (init.body != null) { const b = new Uint8Array(await new Response(init.body).arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); q.body64 = btoa(t); }
    const r = await direct('/relay', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q) });
    const status = +(r.headers.get('x-relay-status') || 0);
    if (!r.ok || !status) return new Response('thecli relay: ' + (await r.text()).slice(0, 200) + '\n', { status: 502 });
    const h = new Headers(); let shown = {}; try { shown = JSON.parse(decodeURIComponent(r.headers.get('x-relay-headers') || '%7B%7D')); } catch (e) { /* none */ }
    for (const [k, v] of Array.isArray(shown) ? shown : Object.entries(shown)) { const n = String(k).toLowerCase(); if (['content-type', 'location', 'etag', 'last-modified'].includes(n)) h.set(n, String(v)); }
    return new Response(status === 204 || status === 304 ? null : r.body, { status, headers: h });
  };
  self.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    let u; try { u = new URL(url, self.location.href); } catch (e) { return direct(input, init); }
    if (u.origin === self.location.origin || u.protocol !== 'https:') return direct(input, init);
    if (typeof input !== 'string') { init = Object.assign({ method: input.method, headers: input.headers, body: input.body }, init); }
    if (u.hostname === 'api.anthropic.com') { const h = new Headers(init.headers || {}); h.set('anthropic-dangerous-direct-browser-access', 'true'); init = Object.assign({}, init, { headers: h }); }
    let body = init.body;
    if (body != null && typeof body !== 'string' && !(body instanceof ArrayBuffer) && !ArrayBuffer.isView(body)) { body = await new Response(body).arrayBuffer(); init = Object.assign({}, init, { body }); delete init.duplex; }
    try { return await direct(u.href, init); } catch (e) { return viaRelay(u.href, init); }
  };
})();
