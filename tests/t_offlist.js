// Where the goods are comes from the card, and the office's own paper in #customer (24 Dec 2026, Abbas, Ahmad al wasta's 80 pcs). Harness as in t_ordcol.js.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: 'cA', idShort: 1, list: 'r', name: 'SJ = **(71536)** (42) pcs __ colour= (2)__(22-OFFICE/20-OFFICE)', attachments: [] }, { id: 'cB', idShort: 2, list: 'r', name: 'SJ = **(96743)** (16) pcs colour= (2)__(8-5/8-5)', attachments: [] }, { id: 'cC', idShort: 3, list: 'r', name: 'SJ = **(70001)** (16) pcs colour= (2)__(8-OFFICE/8-3)', attachments: [] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const invData = (ref, extra) => JSON.stringify({ v: 1, k: 'inv', d: Object.assign({ ref, date: '2026-11-16', name: '#47 Nawroz naif', open: '5185', note: '', vat: false, extras: [{ d: '', a: '' }], disc: '', paid: '', man: [], nophoto: false, cat: false }, extra || {}), state: { '65082:3': { sets: 0, all: false, pcs: 4 } }, prices: { '65082': 125 }, cards: { '65082': 'c65' } });
const BILLS = {
  'INV-0056': { ref: 'INV-0056', type: 'inv', name: '#47 Nawroz naif', status: 'included', total: '500', date: '2026-11-16', updated: '2026-11-19T11:07:29Z', dev: 'seklcj', data: invData('INV-0056', { status: 'included', sold: [{ no: '65082', card: 'c65', c: 3, pcs: 4, rate: 0 }] }) },
  'INV-0057': { ref: 'INV-0057', type: 'inv', name: 'X', status: 'draft', total: '0', date: '2026-11-18', updated: '2026-11-18T08:15:57Z', dev: 'seklcj', data: invData('INV-0057', { name: 'X' }) } };
const ORDERS = [{ id: 'o1', name: '#55 AHMAD AL WASTA (LIBYA)', created: 5, steps: {}, pcs: 88, items: [{ no: '48188', card: 'c48', pcs: 88, c: 'C1 8, C6 20, C7 20, C9 20, C10 20' }] }];
const custPosts = [], stockReqs = [], nextReqs = []; let refuse = null, refuseOff = false; const pdfs = [], ordReqs = [];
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
  if (b.job === 'slackpdf2') { if (refuseOff && /GET READY/.test(req.text)) return { ok: false, error: 'not_in_channel' }; pdfs.push(req); return { ok: true, ts: '179.' + pdfs.length }; }
  if (b.job === 'orders' && req.op !== 'list') ordReqs.push(req);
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
  // the goods' place comes from the card: (22-OFFICE) = in the office, a row = the godown
  const send = async (nos, name, btns) => { await pg.evaluate(() => { const c = document.getElementById('clr'); if (c) c.click(); }); await pg.waitForTimeout(300);
    for (const n of nos) for (const r of await pg.$$('article.design[data-no="' + n + '"] .row button[data-d="1"]')) await r.evaluate(b => b.click());
    await pg.fill('#name', name); await pg.evaluate(() => document.getElementById('ok').click()); await pg.waitForFunction(() => { const e = document.getElementById('ds'); return e && e.textContent && !/^Preparing/.test(e.textContent); }, null, { timeout: 30000 });
    pdfs.length = 0; const gd = await pg.evaluate(() => [document.getElementById('sendg').disabled, document.getElementById('sendgs').textContent]);
    for (const b of btns) { await pg.evaluate(x => document.getElementById(x).click(), b); await pg.waitForFunction(() => /\u2713 Sent|NOT sent/.test(document.getElementById('slk').textContent), null, { timeout: 30000 }); await pg.waitForTimeout(500); if (b === 'sendg') await pg.evaluate(() => { document.getElementById('slk').textContent = ''; }); }
    return { gd, p: pdfs.map(x => [x.to, x.text]) }; };
  await pg.click('#nav button[data-nv="stock"]').catch(() => {}); await pg.waitForTimeout(300);
  let r = await send(['71536'], '#55 AHMAD AL WASTA (LIBYA)', ['sendc']);
  ok('all in the office: nothing to pick in the godown', r.gd[0] && /all in office/.test(r.gd[1]));
  ok('all in the office: ONE paper, the whole order, to #customer', r.p.length === 1 && r.p[0][0] === 'customer' && /ORDER MEMO/.test(r.p[0][1]));
  r = await send(['71536', '96743'], 'MIXED ONE', ['sendg', 'sendc']);
  ok('mixed: the godown gets only its design', r.p[0][0] === 'godown' && /Pick: SJ-96743/.test(r.p[0][1]) && /don't pick: SJ-71536/.test(r.p[0][1]));
  ok('mixed: #customer gets the whole order, then the office list', r.p.length === 3 && /ORDER MEMO/.test(r.p[1][1]) && r.p[2][0] === 'customer' && /^\*GET READY IN THE OFFICE\*/.test(r.p[2][1]) && /In the office: SJ-71536\n/.test(r.p[2][1]) && /godown: SJ-96743/.test(r.p[2][1]) && /1 of 2 designs · 8 pcs/.test(r.p[2][1]));
  r = await send(['96743'], 'GODOWN ONE', ['sendg', 'sendc']);
  ok('all in the godown: no office list', r.p.length === 2 && r.gd[0] === false);
  r = await send(['70001'], 'SPLIT COLOURS', ['sendg', 'sendc']);
  ok('one design, a colour here and a colour there: 4 pcs each side', r.p.length === 3 && /1 design · 4 pcs|1 of 1 design · 4 pcs/.test(r.p[0][1]) && /4 pcs/.test(r.p[2][1]));
  refuseOff = true; r = await send(['71536', '96743'], 'RETRY ONE', ['sendc']); ok('office list refused: said so, the memo is not lost', /NOT sent: #customer office list/.test(await pg.evaluate(() => document.getElementById('slk').textContent)) && r.p.length === 1);
  refuseOff = false; await pg.evaluate(() => document.getElementById('slkre').click()); await pg.waitForTimeout(2500); ok('try again sends only the office list', pdfs.length === 2 && /GET READY/.test(pdfs[1].text));
  ok('no page errors', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
