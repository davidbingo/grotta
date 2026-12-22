// Sækir leiki allra flokka Gróttu af ksi.is og skrifar data.json.
// Keyrt af GitHub Actions (.github/workflows/update.yml). Handvirkt: npm ci && node scripts/scrape.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { parseHTML } from 'linkedom';

const require = createRequire(import.meta.url);
const core = require('./core.cjs');
const ROOT = new URL('..', import.meta.url);
const BASE = 'https://www.ksi.is';

const config = JSON.parse(await readFile(new URL('config.json', ROOT), 'utf8'));
let state = {};
try { state = JSON.parse(await readFile(new URL('data.json', ROOT), 'utf8')); } catch {}
const before = JSON.stringify(state);

let n = 0;
async function get(path) {
  if (n++) await new Promise(r => setTimeout(r, 300)); // hóflegt álag á ksi.is
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(BASE + path, { headers: { 'user-agent': 'leikir-grottu (GitHub Actions)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return parseHTML(await r.text()).document;
    } catch (e) {
      if (i === 3) { console.log('  mistókst:', path, e.message); return null; }
      await new Promise(r => setTimeout(r, 2000 * i));
    }
  }
}

async function notify(topic, title, message) {
  const server = (config.ntfyServer || 'https://ntfy.sh').replace(/\/$/, '');
  try {
    const r = await fetch(server, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topic, title, message, tags: ['soccer'], ...(process.env.SITE_URL ? { click: process.env.SITE_URL } : {}) }),
    });
    console.log('  melding', topic, '–', title, r.status);
    return r.ok;
  } catch (e) { console.log('  melding mistókst', topic, e.message); return false; }
}

await core.run(state, { get, config, notify, log: console.log, force: !!process.env.FULL });

// updatedAt breytist bara þegar gögnin breytast, svo ekki sé vistað að óþörfu
state.ntfyPrefix = config.ntfyPrefix;
const strip = o => { const { updatedAt, ...rest } = o || {}; return JSON.stringify(rest); };
if (strip(JSON.parse(before || '{}')) !== strip(state)) state.updatedAt = new Date().toISOString();
await writeFile(new URL('data.json', ROOT), JSON.stringify(state));
