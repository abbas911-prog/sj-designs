// The green button against the customer's order (13 Dec 2026, Abbas, INV-0098 / SJ-48188: "the colours the customer chose were fine, but the bill
// deducted wrong colours"): the order said C1 8, C6 20, C7 20, C9 20, C10 20; the bill was picked again as full colours from the top. A bill whose
// colours differ from this customer's open order now asks first and shows both. (Harness as in t_green.js.)
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (16) colour = (2) (8/8)', attachments: [] }, { id: '6b0000000000000000000048', idShort: 2, list: 'r', name: 'SJ-48188 (128) colour = (10) (28/0/0/0/4)_(24/24/0/24/24)', attachments: [] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const invData = (ref, extra) => JSON.stringify({ v: 1, k: 'inv', d: Object.assign({ ref, date: '2026-11-16', name: '#47 Nawroz naif', open: '5185', note: '', vat: false, extras: [{ d: '', a: '' }], disc: '', paid: '', man: [], nophoto: false, cat: false }, extra || {}), state: { '65082:3': { sets: 0, all: false, pcs: 4 } }, prices: { '65082': 125 }, cards: { '65082': 'c65' } });
const BILLS = {
  'INV-0056': { ref: 'INV-0056', type: 'inv', name: '#47 Nawroz naif', status: 'included', total: '500', date: '2026-11-16', updated: '2026-11-19T11:07:29Z', dev: 'seklcj', data: invData('INV-0056', { status: 'included', sold: [{ no: '65082', card: 'c65', c: 3, pcs: 4, rate: 0 }] }) },
  'INV-0057': { ref: 'INV-0057', type: 'inv', name: 'X', status: 'draft', total: '0', date: '2026-11-18', updated: '2026-11-18T08:15:57Z', dev: 'seklcj', data: invData('INV-0057', { name: 'X' }) } };
// the orders go through the REAL relay.gs (25 Dec 2026: it dropped the line's card, the old hand-made list here had it, so this test was green while the check never ran in the shop)
const F = require(path.join(DIR, 'tools', 'test', 'fakes')), W = F.makeWorld(), rl = F.makeRelay(W, { MEMO_PASSWORD: PW });
const real = o => { const req = JSON.stringify(Object.assign({ t: Date.now(), by: 'Muhammad' }, o)); return JSON.parse(rl.post(JSON.stringify({ job: 'orders', req, sig: crypto.createHmac('sha256', PW).update(req).digest('hex') }))); };
const C48 = '6b0000000000000000000048'; real({ op: 'add', id: 'o1', name: '#55 AHMAD AL WASTA (LIBYA)', pcs: 88, items: [{ no: '48188', card: C48, ph: '6b00000000000000000000aa', pcs: 88, c: 'C1 8, C6 20, C7 20, C9 20, C10 20', loc: 'g' }] });
let ORDERS = real({ op: 'list' }).orders;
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
  const mk = async (st, name) => { await pg.evaluate(([st, name]) => { const S = window.__sj, B = S.B(); B.inv = null; S.st(st); S.setMode('inv'); B.inv.name = name; B.inv.cust = { found: true, name: name, bal: 0, n: 1 }; }, [st, name]); await pg.waitForTimeout(500); await pg.fill('#bform input[data-p="48188"]', '95'); await pg.waitForTimeout(500); };
  await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(400);
  // 1 - the bill as INV-0098 was: full colours from the top, same total as the order
  await mk({ '48188:1': { sets: 7, all: true }, '48188:5': { sets: 1, all: true }, '48188:6': { sets: 6, all: true }, '48188:7': { sets: 6, all: true } , '48188:9': { sets: 0, all: false, pcs: 8 } }, '#55 Ahmad al wasta (Libya)');
  let a0 = alerts.length, c0 = custPosts.length, s0 = stockReqs.length; refuse = /NOT the colours/; await pg.click('#dinc'); await pg.waitForTimeout(3000); refuse = null;
  const q = alerts.slice(a0).find(x => /NOT the colours/.test(x)) || '';
  ok('1 colours differ from the order: the green button asks first', !!q);
  ok('1 it shows the order (C1 8, C6 20, C7 20, C9 20, C10 20) and the bill (C1 28, C5 4, C6 24, C7 24, C9 8)', /SJ-48188/.test(q) && /the order:\s+C1 8, C6 20, C7 20, C9 20, C10 20/.test(q) && /this bill:\s+C1 28, C5 4, C6 24, C7 24, C9 8/.test(q));
  ok('1 Cancel: nothing on the statement, nothing off Trello, not sold', custPosts.length === c0 && stockReqs.length === s0 && (await pg.evaluate(() => window.__sj.B().inv.status)) !== 'included');
  // 2 - the bill with the order's own colours: no question, it goes
  await mk({ '48188:1': { sets: 2, all: false }, '48188:6': { sets: 5, all: false }, '48188:7': { sets: 0, all: false, pcs: 20 }, '48188:9': { sets: 0, all: false, pcs: 20 }, '48188:10': { sets: 0, all: false, pcs: 20 } }, '#55 AHMAD AL WASTA (LIBYA)');
  a0 = alerts.length; s0 = stockReqs.length; await pg.click('#dinc'); await pg.waitForTimeout(3500);
  ok('2 same colours as the order: no question, pieces go off Trello', !alerts.slice(a0).some(x => /NOT the colours/.test(x)) && stockReqs.length > s0);
  // 3 - another customer's bill of the same design: the order is not his, no question
  await mk({ '48188:1': { sets: 0, all: false, pcs: 4 } }, 'MAMA BAKHTA');
  a0 = alerts.length; await pg.click('#dinc'); await pg.waitForTimeout(3000);
  ok('3 another customer: no question', !alerts.slice(a0).some(x => /NOT the colours/.test(x)));
  // 4 - an order saved before 25 Dec has no card on its line: its number counts, the question comes as well
  const bad4 = { '48188:1': { sets: 7, all: true }, '48188:5': { sets: 1, all: true }, '48188:6': { sets: 6, all: true }, '48188:7': { sets: 6, all: true }, '48188:9': { sets: 0, all: false, pcs: 8 } };
  ORDERS = ORDERS.map(o => Object.assign({}, o, { items: o.items.map(x => { const y = Object.assign({}, x); delete y.card; delete y.ph; return y; }) }));
  await mk(bad4, '#55 Ahmad al wasta (Libya)'); a0 = alerts.length; c0 = custPosts.length; refuse = /NOT the colours/; await pg.click('#dinc'); await pg.waitForTimeout(3000); refuse = null;
  ok('4 an older order without the card: it asks too', alerts.slice(a0).some(x => /NOT the colours/.test(x)) && custPosts.length === c0);
  // 5 - his order is for ANOTHER card with this number: no question
  ORDERS = ORDERS.map(o => Object.assign({}, o, { items: o.items.map(x => Object.assign({}, x, { card: '6b0000000000000000000099' })) }));
  await mk(bad4, '#55 Ahmad al wasta (Libya)'); a0 = alerts.length; await pg.click('#dinc'); await pg.waitForTimeout(3000);
  ok('5 the order holds another card of this number: no question', !alerts.slice(a0).some(x => /NOT the colours/.test(x)));
  ok('no page errors', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
