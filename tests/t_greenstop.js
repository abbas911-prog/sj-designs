// The green button stops when a design would not come off Trello (13 Dec 2026, Abbas, INV-0100 / INV-0103: SJ-86618's card said 30 but its
// colours made 26, so only SJ-74106 came off; the sale was billed again next day and 74106 came off twice). (Harness as in t_ordcol.js.)
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (16) colour = (2) (8/8)', attachments: [] }, { id: 'c74', idShort: 7, list: 'r', name: 'SJ-74106 , (23) PCS , COLORS = 1__(23) ', attachments: [] }, { id: 'c86', idShort: 8, list: 'r', name: 'SJ-86618 , (30) pcs , colors = 6 ,(3/0/0/10/12/1)', attachments: [] }, { id: 'c48', idShort: 2, list: 'r', name: 'SJ-48188 (156) colour = (10) (28/0/0/0/4)_(24/24/0/24/24)', attachments: [] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const invData = (ref, extra) => JSON.stringify({ v: 1, k: 'inv', d: Object.assign({ ref, date: '2026-11-16', name: '#47 Nawroz naif', open: '5185', note: '', vat: false, extras: [{ d: '', a: '' }], disc: '', paid: '', man: [], nophoto: false, cat: false }, extra || {}), state: { '65082:3': { sets: 0, all: false, pcs: 4 } }, prices: { '65082': 125 }, cards: { '65082': 'c65' } });
const BILLS = {
  'INV-0056': { ref: 'INV-0056', type: 'inv', name: '#47 Nawroz naif', status: 'included', total: '500', date: '2026-11-16', updated: '2026-11-19T11:07:29Z', dev: 'seklcj', data: invData('INV-0056', { status: 'included', sold: [{ no: '65082', card: 'c65', c: 3, pcs: 4, rate: 0 }] }) },
  'INV-0057': { ref: 'INV-0057', type: 'inv', name: 'X', status: 'draft', total: '0', date: '2026-11-18', updated: '2026-11-18T08:15:57Z', dev: 'seklcj', data: invData('INV-0057', { name: 'X' }) } };
const ORDERS = [{ id: 'o1', name: '#55 AHMAD AL WASTA (LIBYA)', created: 5, steps: {}, pcs: 88, items: [{ no: '48188', card: 'c48', pcs: 88, c: 'C1 8, C6 20, C7 20, C9 20, C10 20' }] }];
const custPosts = [], stockReqs = [], nextReqs = []; let refuse = null;
function relay(b) { const req = JSON.parse(b.req || '{}');
  if (b.job === 'bills') { if (req.op === 'list') return { ok: true, bills: Object.values(BILLS).map(x => Object.assign({}, x, { data: undefined })) };
    if (req.op === 'get') return BILLS[req.ref] ? Object.assign({ ok: true }, BILLS[req.ref]) : { ok: false, error: 'not saved' };
    if (req.op === 'next') { nextReqs.push(req); return { ok: true, ref: req.ref }; }
    if (req.op === 'put') { BILLS[req.ref] = Object.assign({}, BILLS[req.ref] || {}, req, { updated: new Date().toISOString() }); return { ok: true, ref: req.ref, status: req.status }; }
    return { ok: true }; }
  if (b.job === 'cust') { if (req.op === 'post') { custPosts.push(req); return { ok: true, name: 'MAMA BAKHTA', bal: 0, n: 1 }; } if (req.op === 'list') return { ok: true, list: [{ name: 'MAMA BAKHTA', bal: 100, n: 1, last: '2026-10-18' }] };
    if (req.op === 'get') return /labiya|new shop/i.test(req.name) ? { ok: true, found: false } : { ok: true, found: true, name: req.name, open: 0, odate: '2026-10-01', bal: 100, n: 1, entries: [] }; return { ok: true, names: ['MAMA BAKHTA', 'NASIR (LIBYA)', '#47 Nawroz naif'] }; }
  if (b.job === 'stock') { stockReqs.push(req); return { ok: true }; }
  if (b.job === 'cchat') { if (/ntfy/.test(req.op)) return { ok: true }; return { ok: true, customers: [{ k: 'M', name: 'M', last: '1', memos: 1, chat: 1, un: 0, tx: '' }], orders: [] }; }
  if (b.job === 'orders') return { ok: true, orders: ORDERS };
  if (b.job === 'live') return { ok: true, cards };
  return { ok: true }; }
const srv = http.createServer((rq, rs) => { const u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); }
  const f = path.join(DIR, u.slice(1) || 'memo.html'); if (!/costs?\.enc|costing/.test(u) && fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', u.endsWith('.html') ? 'text/html' : u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [], alerts = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { alerts.push(d.message()); if (refuse && refuse.test(d.message())) d.dismiss(); else d.accept(); });
  await pg.route(/script\.google\.com/, async r => { const b = JSON.parse(r.request().postData() || '{}'), q = JSON.parse(b.req || '{}'); if (/ntfy/.test(q.op)) await new Promise(x => setTimeout(x, 1500)); r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(b)) }); });
  await pg.route(/ntfy\.sh|github/, r => r.abort());
  await pg.addInitScript(() => { window.navigator.canShare = () => false; });
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); localStorage.setItem('sj_dev', 'devB'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design:not([hidden])', { timeout: 15000 });
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  const mk = async (st, name) => { await pg.evaluate(([st, name]) => { const S = window.__sj, B = S.B(); B.inv = null; S.st(st); S.setMode('inv'); B.inv.name = name; B.inv.cust = { found: true, name: name, bal: 0, n: 1 }; }, [st, name]); await pg.waitForTimeout(500); for (const n of ['74106', '86618']) await pg.fill('#bform input[data-p="' + n + '"]', '100'); await pg.waitForTimeout(500); };
  await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(400);
  const B74 = { '74106:1': { sets: 0, all: false, pcs: 2 }, '86618:1': { sets: 0, all: false, pcs: 3 }, '86618:4': { sets: 0, all: false, pcs: 1 } };
  const price = async () => {};
  // 1 - a card that does not add up: STOP, nothing happens
  await mk(B74, 'MAMA BAKHTA'); await price(); await pg.waitForTimeout(500);
  let a0 = alerts.length, c0 = custPosts.length, s0 = stockReqs.length; await pg.click('#dinc'); await pg.waitForTimeout(3500);
  const q = alerts.slice(a0).find(x => /STOP/.test(x)) || '';
  ok('1 a card that does not add up: the green button stops and names it (' + q.slice(0, 60).replace(/\n/g, ' ') + ')', /STOP/.test(q) && /SJ-86618/.test(q) && /26/.test(q) && /30/.test(q) && !/SJ-74106/.test(q));
  ok('1 nothing on the statement, nothing off Trello, the bill is not green', custPosts.length === c0 && stockReqs.length === s0 && (await pg.evaluate(() => window.__sj.B().inv.status)) !== 'included');
  // 2 - the card corrected in Trello: the same bill goes, complete
  cards.find(c => c.id === 'c86').name = 'SJ-86618 , (26) pcs , colors = 6 ,(3/0/0/10/12/1)';
  a0 = alerts.length; await pg.click('#dinc'); await pg.waitForTimeout(4500);
  const sr = stockReqs[stockReqs.length - 1] || {};
  ok('2 card corrected: the same bill goes through, both designs in one stock job', !alerts.slice(a0).some(x => /STOP/.test(x)) && stockReqs.length > s0 && JSON.stringify(sr).includes('c74') && JSON.stringify(sr).includes('c86') && custPosts.length > c0);
  const firstRef = await pg.evaluate(() => window.__sj.B().inv.ref), tot = await pg.evaluate(() => window.__sj.B().inv && 0);
  // 3 - the same sale made again for the same customer: asks, Cancel = nothing
  await mk(B74, 'MAMA BAKHTA'); await price(); await pg.waitForTimeout(500);
  a0 = alerts.length; c0 = custPosts.length; s0 = stockReqs.length; refuse = /already a green bill/; await pg.click('#dinc'); await pg.waitForTimeout(3500); refuse = null;
  const q3 = alerts.slice(a0).find(x => /already a green bill/.test(x)) || '';
  ok('3 the same customer and total again: it asks and names the first bill (' + firstRef + ')', !!q3 && q3.includes(firstRef));
  ok('3 Cancel: nothing charged, nothing off Trello', custPosts.length === c0 && stockReqs.length === s0);
  // 4 - another customer, same total: no question
  await mk(B74, '#47 Nawroz naif'); await price(); await pg.waitForTimeout(500);
  a0 = alerts.length; await pg.click('#dinc'); await pg.waitForTimeout(3500);
  ok('4 another customer: no repeat question, no stop', !alerts.slice(a0).some(x => /already a green bill|STOP/.test(x)));
  ok('no page errors', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
