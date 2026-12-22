// Kjarni uppfærslunnar: les síður ksi.is og heldur utan um gögnin.
// Óháð umhverfi: Node (scrape.mjs) og vafri (prófanir) gefa honum get(), now og notify().

const MON = { 'janúar': 1, 'febrúar': 2, 'mars': 3, 'apríl': 4, 'maí': 5, 'júní': 6, 'júlí': 7, 'ágúst': 8, 'september': 9, 'október': 10, 'nóvember': 11, 'desember': 12 };
const DATE_RE = /^(Mán|Þri|Mið|Fim|Fös|Lau|Sun)\s+\d+\.\s+\S+/;
const H = 36e5, D = 24 * H;
const qp = (href, key) => { const m = String(href || '').match(new RegExp('[?&](?:amp;)?' + key + '=(\\d+)')); return m ? +m[1] : null; };
const txt = el => (el?.textContent || '').replace(/\s+/g, ' ').trim();
const pd = s => { const m = String(s || '').match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : NaN; };
const ymd = t => new Date(t).toISOString().slice(0, 10);

// range = [frá, til] í ms: leitargluggi sem dagsetningin er örugglega innan (mest eitt ár)
function toISO(s, now = Date.now(), range = null) {
  const m = String(s || '').match(/(\d+)\.\s+(\S+)(?:\s+(\d{4}))?\s+(\d{1,2}):(\d{2})/);
  if (!m || !MON[m[2]]) return null;
  const mo = MON[m[2]];
  let y = m[3] ? +m[3] : null;
  if (!y && range) {
    const y0 = new Date(range[0]).getUTCFullYear();
    for (const c of [y0, y0 + 1]) { const t = Date.UTC(c, mo - 1, +m[1]); if (t >= range[0] - D && t <= range[1] + D) { y = c; break; } }
  }
  if (!y) {
    y = new Date(now).getUTCFullYear();
    const dt = Date.UTC(y, mo - 1, +m[1]);
    if (dt - now < -150 * D) y++; else if (dt - now > 215 * D) y--;
  }
  const p = n => String(n).padStart(2, '0');
  return `${y}-${p(mo)}-${p(m[1])}T${p(m[4])}:${m[5]}`;
}

// Flokkur, kyn og lið út frá heiti móts
function classify(name) {
  const n = String(name || '');
  const kvk = /kvenna|U-?20\b/i.test(n);
  let fl = (n.match(/(\d)\.\s*flokk/i) || [])[1] || (/U-?20\b/i.test(n) ? '2' : 'mfl');
  const lid = (n.match(/(?:^|[\s-])([A-H])\s+lið(?=$|[\s-])/) || [])[1] || null;
  return { kyn: kvk ? 'kvk' : 'kk', fl, lid, group: `${kvk ? 'kvk' : 'kk'}-${fl}` };
}

// Leikjaspjöld (listi félags, lið í móti eða mót)
function parseCards(doc, now, range = null) {
  const dates = [...doc.querySelectorAll('span,div')].filter(e => e.children.length === 0 && DATE_RE.test(txt(e)));
  const seen = new Set(), out = [];
  const teamLinks = el => [...el.querySelectorAll('a[href*="/lid?id="]')].filter(a => a.querySelector('img'));
  for (const ds of dates) {
    let c = ds;
    while (c && teamLinks(c).length < 2) c = c.parentElement;
    if (!c || seen.has(c)) continue;
    seen.add(c);
    const tl = teamLinks(c);
    const team = a => ({ id: qp(a.getAttribute('href'), 'id'), name: txt(a) });
    let between = '';
    if (tl[0].parentElement === tl[1].parentElement)
      for (let n = tl[0].nextSibling; n && n !== tl[1]; n = n.nextSibling) between += n.textContent || '';
    const sc = between.replace(/\s+/g, ' ').trim().match(/^(\d+)\s*-\s*(\d+)$/);
    const ml = c.querySelector('a[href*="leikur?id="]');
    const ca = c.querySelector('a[href*="/oll-mot/mot?id="]') || [...c.querySelectorAll('a[href*="competitionId="]')].find(a => !a.querySelector('img'));
    const compId = ca ? (qp(ca.getAttribute('href'), 'competitionId') || qp(ca.getAttribute('href'), 'id')) : null;
    // Völlur: fyrsti textinn sem er hvorki dagsetning, lið né mót (sum spjöld sýna engan völl)
    const skip = new Set([txt(ds), txt(tl[0]), txt(tl[1]), txt(ca)]);
    const venue = [...c.querySelectorAll('span')].map(txt).find(s => s && !skip.has(s) && !DATE_RE.test(s) && !/^\d+\s*-\s*\d+$|^-$/.test(s)) || '';
    out.push({
      when: toISO(txt(ds), now, range), venue, home: team(tl[0]), away: team(tl[1]),
      score: sc ? `${sc[1]}-${sc[2]}` : null, compId, comp: txt(ca),
      matchId: ml ? qp(ml.getAttribute('href'), 'id') : null,
    });
  }
  return out;
}

const hasNext = (doc, page) => [...doc.querySelectorAll('a[href*="page="]')].some(a => new RegExp('[?&]page=' + (page + 1) + '\\b').test(a.getAttribute('href')));

function parseTable(doc) {
  const tb = doc.querySelector('table');
  if (!tb) return null;
  return [...tb.querySelectorAll('tbody tr')].map(tr => {
    const a = tr.querySelector('a[href*="/lid?id="]');
    return { teamId: a ? qp(a.getAttribute('href'), 'id') : null, c: [...tr.querySelectorAll('td')].map(txt) };
  }).filter(r => r.c.length >= 8);
}

// Merki við leikmann: g mark, p víti, og sjálfsmark, a stoðsending, in/out skipting, y/r/yr spjöld
function playerEvents(a) {
  const box = a.children[1];
  if (!box) return '';
  const out = [];
  for (const b of box.children) {
    const t = (b.textContent || '').replace(/\s+/g, ' ');
    const mm = t.match(/(\d+(?:\s*\+\s*\d+)?)\s*´/);
    const min = mm ? mm[1].replace(/\s/g, '') : '';
    const svg = b.querySelector('svg');
    let k;
    if (svg) {
      const ps = [...svg.querySelectorAll('path')];
      const d = ps[0]?.getAttribute('d') || '';
      const st = ps.map(p => p.getAttribute('stroke') || '').join();
      if (/^M6\.58/.test(d)) k = 'g';
      else if (/^M12\.608/.test(d)) k = 'a';
      else if (/1A7941/i.test(st) || /^M1\.6875 9H16/.test(d)) k = 'in';
      else if (/DD3636/i.test(st) || /^M16\.3125 9H1/.test(d)) k = 'out';
      else continue;
    } else {
      const h = b.innerHTML || '';
      const y = /FAC83C/i.test(h), r = /DD3636/i.test(h);
      k = y && r ? 'yr' : y ? 'y' : r ? 'r' : 'og';
    }
    if (k === 'g' && /\bV\b/.test(t)) k = 'p';
    out.push(k + min);
  }
  return out.join(',');
}

function parseMatch(doc, now) {
  const b = doc.querySelector('.match-banner');
  if (!b) return null;
  const spans = [...b.querySelectorAll('span')].map(txt).filter(Boolean);
  const teams = [...b.querySelectorAll('a[href*="/lid?id="]')].map(a => ({ id: qp(a.getAttribute('href'), 'id'), name: txt(a) }));
  const side = s => {
    const lists = [...doc.querySelectorAll(`[data-panel="${s}"]`)]
      .map(p => [...p.querySelectorAll('a[href*="leikmadur"]')].map(a => {
        const sp = a.querySelectorAll('span');
        const row = [txt(sp[0]), txt(sp[1]), qp(a.getAttribute('href'), 'id')];
        const e = playerEvents(a);
        if (e) row.push(e);
        return row;
      })).filter(l => l.length);
    return { start: lists[0] || [], subs: lists[1] || [] };
  };
  const home = side('home'), away = side('away');
  const gi = spans.lastIndexOf(teams[1]?.name);
  const ev = gi >= 0 ? spans.slice(gi + 1) : [];
  const clean = n => n.replace(/ \([MF]\)/g, '');
  const onSide = (l, nm) => [...l.start, ...l.subs].some(p => clean(p[1]) === nm);
  const goals = [];
  for (let i = 0; i + 1 < ev.length; i += 2) {
    if (!/´/.test(ev[i + 1])) break;
    goals.push([ev[i], ev[i + 1], onSide(home, ev[i]) ? 'h' : onSide(away, ev[i]) ? 'a' : '?']);
  }
  const sc = txt(b).match(/\b(\d+)\s*-\s*(\d+)\b/);
  return {
    when: toISO(spans[1] || '', now), venue: spans[2] || '', score: sc ? `${sc[1]}-${sc[2]}` : null,
    report: (home.start.length || away.start.length) ? { home, away, goals } : null,
  };
}

// ---------------------------------------------------------------------------
// Ein keyrsla. state = innihald data.json (breytt á staðnum).
async function run(state, { get, now = Date.now(), config, notify = async () => true, log = () => {}, force = false }) {
  state.matches ??= {}; state.standings ??= {}; state.comps ??= {}; state.notified ??= {}; state.standAt ??= {};
  const club = config.clubId, ours = new RegExp(config.ourTeams || 'Gr[óo]tta', 'i');
  const cats = (config.categories || []).map(c => 'category=' + encodeURIComponent(c)).join('&');
  const lineupFl = new Set(config.lineups || ['mfl', '2', '3']);
  const changed = new Set(); // mót þar sem úrslit breyttust
  let reqs = 0;
  const fetchDoc = async p => { reqs++; return get(p); };

  // 1. Leikir félagsins. Full leit á 6 klst. fresti, annars bara í kringum daginn í dag.
  const full = force || !state.fullAt || now - Date.parse(state.fullAt) > 6 * H;
  const from = full ? (state.fullAt ? ymd(now - 21 * D) : config.since) : ymd(now - 2 * D);
  // Glugginn má ekki spanna meira en ár: listinn sýnir dagsetningar án ártals
  const to = full ? ymd(Math.min(now + 240 * D, Date.parse(from) + 360 * D)) : ymd(now + 2 * D);
  const range = [Date.parse(from), Date.parse(to)];
  const seenKeys = new Set();
  for (let page = 1; page <= 60; page++) {
    const doc = await fetchDoc(`/leikir-felaga/felagslid/?club=${club}&${cats}&dateFrom=${from}&dateTo=${to}&page=${page}`);
    if (!doc) break;
    const cards = parseCards(doc, now, range);
    for (const m of cards) {
      if (!m.compId || !(ours.test(m.home.name) || ours.test(m.away.name))) continue;
      const cl = classify(m.comp);
      state.comps[m.compId] = { name: m.comp, ...cl };
      const fkey = `f-${m.compId}-${m.home.id}-${m.away.id}`;
      const key = m.matchId ? String(m.matchId) : fkey;
      if (m.matchId && state.matches[fkey]) { state.matches[key] = { ...state.matches[fkey], ...state.matches[key] }; delete state.matches[fkey]; }
      const old = state.matches[key] || {};
      if (m.score && m.score !== old.score) changed.add(m.compId);
      state.matches[key] = {
        ...old, key, compId: m.compId, group: cl.group, lid: cl.lid,
        when: old.reportAt && old.when ? old.when : m.when, venue: m.venue || old.venue,
        home: m.home, away: m.away, score: m.score ?? old.score ?? null, matchId: m.matchId ?? old.matchId ?? null,
      };
      seenKeys.add(key);
    }
    if (!cards.length || !hasNext(doc, page)) break;
  }
  // Leikir sem hurfu úr fullri leit (færðir eða felldir niður) án úrslita
  if (full && seenKeys.size) for (const [k, m] of Object.entries(state.matches)) {
    const t = pd(m.when);
    if (!m.score && !seenKeys.has(k) && t >= Date.parse(from) && t <= Date.parse(to) + D) delete state.matches[k];
  }
  if (full) state.fullAt = new Date(now).toISOString();

  // 2. Leikskýrslur. Liðsuppstillingar aðeins vistaðar fyrir eldri flokka (config.lineups).
  let reports = 0;
  const list = Object.values(state.matches).filter(m => m.matchId).sort((a, b) => pd(b.when) - pd(a.when));
  for (const m of list) {
    if (reports >= (config.maxReports || 60)) break;
    const age = now - pd(m.when), fl = state.comps[m.compId]?.fl;
    const wantLineup = lineupFl.has(fl);
    const need = (!m.reportAt && age > -26 * H && (wantLineup || !m.score))
      || (!m.score && age > -26 * H && age < 3 * D)
      || (m.score && age < 3 * H && age > 0);
    if (!need) continue;
    const doc = await fetchDoc(`/leikir-og-urslit/felagslid/leikur?id=${m.matchId}&banner-tab=report`);
    reports++;
    const r = doc && parseMatch(doc, now);
    if (!r) continue;
    if (r.when) m.when = r.when;
    if (r.venue) m.venue = r.venue;
    if (r.score && age > H / 2 && r.score !== m.score) { m.score = r.score; changed.add(m.compId); }
    if (wantLineup && r.report) m.report = r.report;
    m.reportAt = new Date(now).toISOString();
  }

  // 3. Stöðutöflur: virk mót daglega og eftir ný úrslit; önnur einu sinni.
  let tables = 0;
  for (const [cid, comp] of Object.entries(state.comps)) {
    if (tables >= (config.maxTables || 40)) break;
    const ms = Object.values(state.matches).filter(m => String(m.compId) === String(cid));
    const active = ms.some(m => { const a = now - pd(m.when); return a > -45 * D && a < 10 * D; });
    const last = state.standAt[cid] ? Date.parse(state.standAt[cid]) : 0;
    const need = !last || (active && (now - last > 20 * H || changed.has(+cid) || changed.has(cid)));
    if (!need) continue;
    const doc = await fetchDoc(`/oll-mot/mot?id=${cid}&banner-tab=overview`);
    tables++;
    state.standAt[cid] = new Date(now).toISOString();
    const rows = doc && parseTable(doc);
    if (rows?.length) state.standings[cid] = { compId: +cid, rows };
    else delete state.standings[cid];
  }

  // 4. Meldingar eftir flokkum: leikir dagsins (einu sinni að morgni) og úrslit
  const today = ymd(now), hourNow = new Date(now).getUTCHours();
  const fmtTeams = m => `${m.home.name} – ${m.away.name}`;
  const label = m => { const c = state.comps[m.compId] || {}; return `${groupLabel(m.group)}${c.lid ? ' ' + c.lid + '-lið' : ''}`; };
  if (hourNow >= (config.morningHour ?? 7)) {
    const byGroup = {};
    for (const m of Object.values(state.matches))
      if (m.when?.slice(0, 10) === today && !state.notified[m.key]?.day) (byGroup[m.group] ??= []).push(m);
    for (const [g, ms] of Object.entries(byGroup)) {
      ms.sort((a, b) => pd(a.when) - pd(b.when));
      const body = ms.map(m => `${m.when.slice(11, 16)} ${fmtTeams(m)}${m.venue ? ' · ' + m.venue : ''}${state.comps[m.compId]?.lid ? ' (' + state.comps[m.compId].lid + '-lið)' : ''}`).join('\n');
      if (await notify(topicFor(config, g), `Leikir í dag: ${groupLabel(g)}`, body))
        for (const m of ms) (state.notified[m.key] ??= {}).day = 1;
    }
  }
  for (const m of Object.values(state.matches)) {
    const age = now - pd(m.when);
    if (!m.score || state.notified[m.key]?.res || age > 12 * H || age < 0) continue;
    const [h, a] = m.score.split('-');
    if (await notify(topicFor(config, m.group), `Úrslit: ${label(m)}`, `${m.home.name} ${h} – ${a} ${m.away.name}\n${state.comps[m.compId]?.name || ''}`))
      (state.notified[m.key] ??= {}).res = 1;
  }

  // 5. Taka til
  for (const [k, m] of Object.entries(state.matches)) if (now - pd(m.when) > 400 * D) delete state.matches[k];
  for (const k of Object.keys(state.notified)) if (!state.matches[k] || now - pd(state.matches[k].when) > 30 * D) delete state.notified[k];
  const used = new Set(Object.values(state.matches).map(m => String(m.compId)));
  for (const k of Object.keys(state.comps)) if (!used.has(k)) { delete state.comps[k]; delete state.standings[k]; delete state.standAt[k]; }
  log(`${full ? 'Full leit' : 'Stutt leit'} ${from}–${to}: ${reqs} beiðnir, ${reports} skýrslur, ${tables} stöðutöflur, ${Object.keys(state.matches).length} leikir.`);
  return { reqs, full };
}

const FL = { mfl: 'Meistaraflokkur', 2: '2. flokkur', 3: '3. flokkur', 4: '4. flokkur', 5: '5. flokkur', 6: '6. flokkur', 7: '7. flokkur', 8: '8. flokkur' };
function groupLabel(g) { const [k, f] = String(g).split('-'); return `${FL[f] || f} ${k === 'kvk' ? 'kvenna' : 'karla'}`; }
function topicFor(config, g) { return `${config.ntfyPrefix}-${g}`; }

const api = { toISO, classify, parseCards, parseTable, parseMatch, playerEvents, run, groupLabel, topicFor, pd };
if (typeof module !== 'undefined') module.exports = api;
if (typeof window !== 'undefined') window.ksiCore = api;
