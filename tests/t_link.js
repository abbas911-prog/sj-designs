const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = require('path').join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
// 24 Dec 2026: memo.html#bill=REF and #new=rn&n=NAME (Jarvis's Customers tab opens a bill or a return straight away)
// (the fake shop below is the one of t_rnprice.js) RET-0006 (19 Dec): a return shared on 4 Nov before returns were locked had a NEW return of 35 pcs typed over it — it is locked, goes back to
// what it shared (720), and the lines become a NEW return.
// 19 Dec 2026 (Abbas: "for returns, entering a design number should immediately pull up that customer's price, and open the lines — 10"):
// the rate comes from THIS customer's newest green-pressed invoice of the design; a return opens with 10 lines; + adds 10 more.
const cards = [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (16) colour = (2) (8/8)', attachments: [] },
  { id: 'c5', idShort: 5, list: 'r', name: 'SJ-47168 (20) colour = (5) (4/4/4/4/4)', attachments: [] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const inv = (ref, name, upd, no, rate) => ({ ref, type: 'inv', name, status: 'included', total: '1', date: upd.slice(0, 10), updated: upd, data: JSON.stringify({ v: 1, k: 'inv', d: { ref, name, man: [], sold: [{ no, card: 'c1', c: '1', pcs: 4, rate }] }, cols: [{ no, base: no, card: 'c1', c: '1', qty: 4, rate }] }) });
const BILLS = { 'INV-0050': inv('INV-0050', '#50 Matiullah Naif', '2026-11-01T10:00:00Z', '18634', 80), 'INV-0109': inv('INV-0109', '#50 Matiullah Naif', '2026-12-16T10:00:00Z', '18634', 96),
  'RET-0006': { ref: 'RET-0006', type: 'rn', name: '#50 Matiullah Naif', status: 'included', total: '4965', date: '2026-11-04', updated: '2026-12-19T14:28:00Z', data: JSON.stringify({ v: 1, k: 'rn', d: { ref: 'RET-0006', date: '2026-11-04', name: '#50 Matiullah Naif', status: 'included', doneDev: 'seklcj', items: [{ no: '45871', c: '1', pcs: 4, rate: 150, hand: 1 }, { no: '46283', c: '2', pcs: 3, rate: 135, hand: 1 }] } }) },
  'INV-0112': inv('INV-0112', '#44 Aoini (Global Village)', '2026-12-18T10:00:00Z', '18634', 120) };
const puts = [];
function relay(b) { const req = JSON.parse(b.req);
  if (b.job === 'bills') { if (req.op === 'list') return { ok: true, bills: Object.values(BILLS).map(x => Object.assign({}, x, { data: undefined })) }; if (req.op === 'get') return Object.assign({ ok: true }, BILLS[req.ref]); if (req.op === 'put') { puts.push(req); return { ok: true }; } if (req.op === 'next') return { ok: true, ref: req.ref }; return { ok: true }; }
  if (b.job === 'cust') { if (req.op === 'get') return { ok: true, found: true, name: '#50 Matiullah Naif', bal: 5000, n: 3 }; return { ok: true, names: [] }; }
  if (b.job === 'cchat') return { ok: true, customers: [], orders: [] };
  return { ok: false, error: 'not in test' }; }
const srv = http.createServer((rq, rs) => { let u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); } const f = path.join(DIR, u === '/' ? 'memo.html' : u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.end(fs.readFileSync(f)); } else { rs.statusCode = 404; rs.end('nf'); } });
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(b)) }); });
  await pg.route(/raw\.githubusercontent\.com|ntfy\.sh|api\.github\.com/, r => r.abort());
  await pg.addInitScript(() => { window.navigator.canShare = () => false; });
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Muhammad'); }, PW);
  const out = []; { const o = JSON.parse(BILLS['INV-0109'].data); Object.assign(o.d, { date: '2026-12-16', extras: [], items: [], status: 'included' }); BILLS['INV-0109'].data = JSON.stringify(o); }
  await pg.goto(URL0 + '?t=1#bill=INV-0109'); await pg.waitForTimeout(4000);
  out.push(['#bill opens that saved bill', (await pg.$eval('#bform input[data-k="ref"]', e => e.value).catch(() => '')) === 'INV-0109' && await pg.$eval('#p-doc', e => !!e.offsetHeight)]);
  out.push(['the link is clean afterwards', !(await pg.evaluate(() => location.hash))]);
  await pg.goto(URL0 + '?t=2#new=rn&n=' + encodeURIComponent('#50 Matiullah Naif')); await pg.waitForTimeout(3500);
  out.push(['#new=rn opens a new return with his name', (await pg.$eval('#mode button.on', e => e.dataset.m)) === 'rn' && (await pg.$eval('#bform input[data-k="name"]', e => e.value)) === '#50 Matiullah Naif' && /^RET-/.test(await pg.$eval('#bform input[data-k="ref"]', e => e.value))]);
  await pg.fill('#bform input[data-ri="0"][data-f="no"]', '18634'); await pg.waitForTimeout(1500);
  out.push(['with his own price', (await pg.$eval('#bform input[data-ri="0"][data-f="rate"]', e => e.value)) === '96']);
  await pg.goto(URL0 + '?t=3'); await pg.waitForTimeout(2500); out.push(['without a link the app opens as always', await pg.$eval('#feed', e => !!e.offsetHeight)]);
  await pg.goto(URL0 + '?t=4#bill=<img>'); await pg.waitForTimeout(1500); out.push(['a strange link does nothing', await pg.$eval('#feed', e => !!e.offsetHeight)]);
  out.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n)); console.log('errors:', JSON.stringify(errs));
  await br.close(); srv.close(); process.exit(out.every(x => x[1]) && !errs.length ? 0 : 1);
})();
