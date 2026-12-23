#!/usr/bin/env node

const sources = [
  [
    "HDX Madagascar API search",
    "https://data.humdata.org/api/3/action/package_search?q=Madagascar&rows=1"
  ],
  [
    "HDX Madagascar group",
    "https://data.humdata.org/api/3/action/group_show?id=mdg"
  ],
  [
    "Météo Madagascar climate maproom",
    "https://map.meteomadagascar.mg/index.html"
  ],
  [
    "Open-Meteo API",
    "https://open-meteo.com/"
  ],
  [
    "GDACS RSS",
    "https://www.gdacs.org/xml/rss.xml"
  ]
];

const ATTEMPTS = 3;
const TIMEOUT_MS = 15_000;

// Public sites fail now and then: retry network errors, timeouts, 429 and 5xx.
// Any other status is returned at once, and a lasting outage still fails.
async function fetchText(url, options = {}) {
  for (let attempt = 1; ; attempt += 1) {
    const last = attempt === ATTEMPTS;
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
      const body = await response.text();
      const transient = response.status === 429 || response.status >= 500;
      if (!transient || last) return { response, body };
      console.log(`RETRY ${response.status} ${url}`);
    } catch (error) {
      if (last) throw error;
      console.log(`RETRY ${url} ${error.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 3_000));
  }
}

let failures = 0;

for (const [title, url] of sources) {
  try {
    const { response, body } = await fetchText(url, {
      headers: {
        Accept: 'text/html,application/json,*/*',
        'User-Agent': 'mcp-madagascar-smoke/0.1',
      },
    });
    const ok = response.ok && body.length > 100;
    console.log(`${ok ? 'OK' : 'FAIL'} ${response.status} ${title} ${url}`);
    if (!ok) failures += 1;
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${title} ${url} ${error.message}`);
  }
}

const api = new URL('https://www.data.gouv.fr/api/1/datasets/');
api.searchParams.set('q', 'Madagascar');
api.searchParams.set('page_size', '1');
try {
  const { response, body: text } = await fetchText(api);
  const body = JSON.parse(text);
  const ok = response.ok && Array.isArray(body.data);
  console.log(`${ok ? 'OK' : 'FAIL'} ${response.status} data.gouv.fr API search`);
  if (!ok) failures += 1;
} catch (error) {
  failures += 1;
  console.log(`FAIL data.gouv.fr API search ${error.message}`);
}

process.exitCode = failures === 0 ? 0 : 1;
