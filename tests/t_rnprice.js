const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = require('path').join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
// RET-0006 (19 Dec): a return shared on 4 Nov before returns were locked had a NEW return of 35 pcs typed over it — it is locked, goes back to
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
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Muhammad'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design', { timeout: 15000 });
  const out = []; const rows = () => pg.$$eval('#bform input[data-f="no"]', L => L.length); const val = (i, f) => pg.$eval('#bform input[data-ri="' + i + '"][data-f="' + f + '"]', e => e.value);
  await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(300);
  await pg.click('#mode button[data-m="rn"]'); await pg.waitForTimeout(500);
  out.push(['a new return opens with 10 lines ready', (await rows()) === 10]);
  await pg.waitForTimeout(3500); out.push(['10 empty lines are not saved as a return', !puts.some(p => p.type === 'rn')]);
  await pg.fill('#bform input[data-k="name"]', '#50 Matiullah Naif'); await pg.dispatchEvent('#bform input[data-k="name"]', 'change');
  await pg.fill('#bform input[data-ri="0"][data-f="no"]', '18634'); await pg.waitForTimeout(1500);
  out.push(["design typed → this customer's newest price (96, INV-0109), not another customer's 120", (await val(0, 'rate')) === '96']);
  out.push(['the line says where the price came from', /INV-0109/.test(await pg.$eval('#bform [data-rnr="0"]', e => e.textContent))]);
  await pg.fill('#bform input[data-ri="1"][data-f="no"]', '47168'); await pg.waitForTimeout(1500);
  out.push(['a design he never bought gets no customer price', (await val(1, 'rate')) === '']);
  await pg.fill('#bform input[data-ri="0"][data-f="rate"]', '70'); await pg.fill('#bform input[data-k="name"]', '#50 Matiullah Naif'); await pg.dispatchEvent('#bform input[data-k="name"]', 'change'); await pg.waitForTimeout(1200);
  out.push(['a rate typed by hand is kept', (await val(0, 'rate')) === '70']);
  await pg.click('#addri'); await pg.waitForTimeout(400);
  out.push(['+ adds 10 more lines (20)', (await rows()) === 20]);
  // name typed after the design: the price follows the customer
  await pg.click('#dnew'); await pg.waitForTimeout(500);
  await pg.fill('#bform input[data-ri="0"][data-f="no"]', '18634'); await pg.waitForTimeout(800);
  await pg.fill('#bform input[data-k="name"]', '#44 Aoini (Global Village)'); await pg.dispatchEvent('#bform input[data-k="name"]', 'change'); await pg.waitForTimeout(1800);
  out.push(["name typed after the design → that customer's price (120)", (await val(0, 'rate')) === '120']);
  // RET-0006: typed over after it was shared
  puts.length = 0; await pg.click('#dsaved'); await pg.waitForTimeout(800); await pg.click('#bsaved .bsrow[data-ref="RET-0006"]'); await pg.waitForTimeout(1500);
  out.push(['an old shared return with lines typed over it says so and offers a NEW return', !!(await pg.$('#bform [data-rnmove]')) && await pg.$eval('#bform input[data-ri="0"][data-f="no"]', e => e.disabled)]);
  await pg.click('#bform [data-rnmove]'); await pg.waitForTimeout(1500);
  const nref = await pg.$eval('#bform input[data-k="ref"]', e => e.value).catch(() => '');
  out.push(['the lines are now a NEW return (new number, same customer, editable)', nref && nref !== 'RET-0006' && (await val(0, 'no')) === '45871' && (await val(1, 'pcs')) === '3' && !(await pg.$eval('#bform input[data-ri="0"][data-f="no"]', e => e.disabled))]);
  const p6 = puts.filter(p => p.ref === 'RET-0006').pop(); const d6 = p6 && JSON.parse(p6.data).d;
  out.push(['RET-0006 is saved back as it was shared (91289 colour 3 · 4 pcs · 720)', !!d6 && d6.items.length === 1 && d6.items[0].no === '91289' && +JSON.parse(p6.data).total === 720 && d6.status === 'included']);
  out.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n)); console.log('errors:', JSON.stringify(errs));
  await br.close(); srv.close(); process.exit(out.every(x => x[1]) && !errs.length ? 0 : 1);
})();
