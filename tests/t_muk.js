// MUKHAWAR list in SJ Stock (29 Nov 2026, Abbas: "there is a list of MUKHAWAR in SJTC, also add that in the app").
// (1) the real relay.gs `live`: the MUKHAWAR cards come with list 'm', the answer says which lists it carries, and the MUKHAWAR list is read
//     from Trello at most once a minute for all phones together (Google's daily limit of outside calls);
// (2) the app: a MUKHAWAR tab with its own count, READY does not show those cards, search finds them, an OLD relay (no MUKHAWAR in its
//     live answer) does not make them vanish, the new relay's answer is followed.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), PW = 'test1234', F = require(path.join(DIR, 'tools', 'test', 'fakes'));
const out = []; const ok = (n, v) => { out.push([n, !!v]); console.log((v ? 'ok   ' : 'FAIL ') + n); };
const att = (id, date) => ({ id, mimeType: 'image/jpeg', date, name: 'photo.jpeg' });
const READY = '66254dc6f8ade3c3a0c9b7d4', SAMPLES = '6824cdd97bb99de098f1b7ae', MUK = '689b79d3903a0253bb115a44';
const TR = { [READY]: [{ id: 'r1', idShort: 1, pos: 1, name: 'SJ-11111 (12) colour = (3) (4/4/4)', attachments: [att('a1', '2026-07-01T00:00:00Z'), { id: 'v1', mimeType: 'video/mp4', name: 'v.mp4', date: '2026-07-01T00:00:00Z' }] }],
  [SAMPLES]: [{ id: 's1', idShort: 2, pos: 1, name: 'SJ-22222 sample', attachments: [att('a2', '2026-07-01T00:00:00Z')] }],
  [MUK]: [{ id: 'm1', idShort: 3, pos: 1, name: 'SJ = **35741** (20) pcs ,,,, colors = (5) ,,,, (4/4/4/4/4),,,,,', attachments: [att('a3', '2026-07-01T00:00:00Z')] }, { id: 'm2', idShort: 4, pos: 2, name: 'Sj 6668  (40 pcs) 5 colors.                          (8/8/8/8/8)', attachments: [att('a4', '2026-07-01T00:00:00Z')] }] };
(async () => {
  // ---- (1) the real relay ----
  const W = F.makeWorld(), R = F.makeRelay(W, { MEMO_PASSWORD: PW, TRELLO: 'tok' }); let fetched = [];
  R.ctx.ufFetchAll = reqs => reqs.map(q => { const id = (/lists\/([0-9a-f]{24})\//.exec(q.url) || [])[1]; fetched.push(id); return { getResponseCode: () => TR[id] ? 200 : 404, getContentText: () => JSON.stringify(TR[id] || []) }; });
  const live = () => JSON.parse(R.ctx.live(JSON.stringify({ t: Date.now(), dev: 'd1' }), R.ctx.PropertiesService.getScriptProperties()).getContent());
  let j; try { j = live(); } catch (e) { j = { ok: false, error: String(e) }; }
  const byId = {}; (j.cards || []).forEach(c => byId[c.id] = c);
  ok('relay live: READY + SAMPLES + MUKHAWAR cards, MUKHAWAR marked list m (' + (j.error || (j.cards || []).length + ' cards') + ')', j.ok && (j.cards || []).length === 4 && byId.m1 && byId.m1.list === 'm' && byId.m2.list === 'm' && byId.s1.list === 's' && !byId.r1.list);
  ok('relay live: the answer says which lists it carries', /m/.test(String(j.lists || '')));
  ok('relay live: only pictures are sent as attachments', byId.r1 && byId.r1.attachments.length === 1);
  const n1 = fetched.length; fetched = []; const j2 = live();
  ok('relay live: asked again within a minute, MUKHAWAR is not read from Trello again (' + n1 + ' calls, then ' + fetched.length + ') and still in the answer', n1 === 3 && fetched.length === 2 && fetched.indexOf(MUK) < 0 && (j2.cards || []).filter(c => c.list === 'm').length === 2);

  // ---- (2) the app ----
  function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { v: 1, iter: 1000, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64') }; }
  const mk = (c, l) => Object.assign({}, c, l ? { list: l } : {});
  const cards = TR[READY].map(c => mk(c)).concat(TR[SAMPLES].map(c => mk(c, 's')), TR[MUK].map(c => mk(c, 'm')));
  const enc = lock({ updated: new Date().toISOString(), cards }); let LIVEANS = { ok: true, cards: cards.filter(c => c.list !== 'm') };   // an OLD relay: no MUKHAWAR, no `lists`
  const srv = http.createServer((rq, rs) => { const u = rq.url.split('?')[0];
    if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); }
    if (u === '/thumbs/roles.json') { rs.setHeader('content-type', 'application/json'); return rs.end('{}'); }
    const f = path.join(DIR, u === '/' ? 'memo.html' : u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile() && !/^\/(thumbs|costs|costing)/.test(u)) { rs.setHeader('content-type', u.endsWith('.html') ? 'text/html' : 'application/octet-stream'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/script\.google\.com/, r => { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {} r.fulfill({ contentType: 'application/json', body: JSON.stringify(b.job === 'live' ? LIVEANS : { ok: true, customers: [], orders: [] }) }); });
  await pg.route(/ntfy\.sh/, r => r.abort());
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design', { timeout: 15000 });
  const vis = () => pg.$$eval('#feed .design', L => L.filter(a => !a.hidden).map(a => a.dataset.no).sort().join(','));
  const tabm = await pg.$('#tabs button[data-t="m"]');
  ok('app: a MUKHAWAR tab with its count 2', !!tabm && await pg.$eval('#tabs button[data-t="m"]', b => !b.hidden && /MUKHAWAR/.test(b.textContent) && /2/.test(b.textContent)).catch(() => false));
  ok('app: READY shows only the READY card (' + await vis() + ')', await vis() === '11111');
  if (tabm) await tabm.click();
  ok('app: the MUKHAWAR tab shows its two designs (' + await vis() + ')', await vis() === '35741,6668');
  ok('app: a MUKHAWAR design has its colour rows like a READY one', await pg.$$eval('.design[data-no="35741"] .row', L => L.length).catch(() => 0) === 5);
  await pg.click('#tabs button[data-t="r"]'); await pg.fill('#q', '6668');
  ok('app: search from READY finds a MUKHAWAR design', await vis() === '6668'); await pg.fill('#q', '');
  await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(900);
  ok('app: an old relay (live answer without MUKHAWAR) does not make the MUKHAWAR cards vanish', await pg.$$eval('#feed .design.muk', L => L.length).catch(() => 0) === 2);
  LIVEANS = { ok: true, lists: 'rsm', cards: cards.filter(c => c.id !== 'm2').map(c => c.id === 'm1' ? Object.assign({}, c, { name: 'SJ = **35741** (16) pcs ,,,, colors = (5) ,,,, (4/4/4/4/0),,,,,' }) : c) };
  await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(900);
  ok('app: the new relay is followed - a card that left MUKHAWAR goes, a sale shows', await pg.$$eval('#feed .design.muk', L => L.map(a => a.dataset.no).join(',')).catch(() => '') === '35741' && /\(16\) pcs/.test(await pg.$eval('.design[data-no="35741"]', a => a.dataset.sig)));
  ok('no page errors' + (errs.length ? ': ' + errs[0] : ''), !errs.length);
  await br.close(); srv.close();
  const bad = out.filter(o => !o[1]).length; console.log('\n' + (out.length - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
