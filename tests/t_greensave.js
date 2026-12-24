// Green bills that never reached the shop, and two cards with one number (23 Dec 2026, INV-0119 / INV-0118). (Harness as in t_greenstop.js.)
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: '6ae61a2b85fe944c607b105f', idShort: 1, list: 'r', name: 'SJ-54758 (56) colour = (5) (12/11/11/10/12)', attachments: [] }, { id: '6ae4d283e122366933874662', idShort: 7, list: 'r', name: 'SJ-54758 (16) colour = (4) (5/3/4/4)', attachments: [] }, { id: 'c74', idShort: 3, list: 'r', name: 'SJ-41862 (32) colour = (4) (8/8/8/8)', attachments: [] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const invData = (ref, extra) => JSON.stringify({ v: 1, k: 'inv', d: Object.assign({ ref, date: '2026-11-16', name: '#47 Nawroz naif', open: '5185', note: '', vat: false, extras: [{ d: '', a: '' }], disc: '', paid: '', man: [], nophoto: false, cat: false }, extra || {}), state: { '65082:3': { sets: 0, all: false, pcs: 4 } }, prices: { '65082': 125 }, cards: { '65082': 'c65' } });
const BILLS = {
  'INV-0056': { ref: 'INV-0056', type: 'inv', name: '#47 Nawroz naif', status: 'included', total: '500', date: '2026-11-16', updated: '2026-11-19T11:07:29Z', dev: 'seklcj', data: invData('INV-0056', { status: 'included', sold: [{ no: '65082', card: 'c65', c: 3, pcs: 4, rate: 0 }] }) },
  'INV-0057': { ref: 'INV-0057', type: 'inv', name: 'X', status: 'draft', total: '0', date: '2026-11-18', updated: '2026-11-18T08:15:57Z', dev: 'seklcj', data: invData('INV-0057', { name: 'X' }) } };
const ORDERS = [{ id: 'o1', name: '#55 AHMAD AL WASTA (LIBYA)', created: 5, steps: {}, pcs: 88, items: [{ no: '48188', card: 'c48', pcs: 88, c: 'C1 8, C6 20, C7 20, C9 20, C10 20' }] }];
const custPosts = [], stockReqs = [], nextReqs = []; let refuse = null, block = false;
function relay(b) { const req = JSON.parse(b.req || '{}');
  if (b.job === 'bills') { if (req.op === 'list') return { ok: true, bills: Object.values(BILLS).map(x => Object.assign({}, x, { data: undefined })) };
    if (req.op === 'get') return BILLS[req.ref] ? Object.assign({ ok: true }, BILLS[req.ref]) : { ok: false, error: 'not saved' };
    if (req.op === 'next') { nextReqs.push(req); return { ok: true, ref: req.ref }; }
    if (req.op === 'put') { if (block && req.status === 'included') return { ok: false, error: 'no line' }; BILLS[req.ref] = Object.assign({}, BILLS[req.ref] || {}, req, { updated: new Date().toISOString() }); return { ok: true, ref: req.ref, status: req.status }; }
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
  let done = false; await pg.route(/\/jobs\/s\w+\.json/, rt => done ? rt.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, op: 'sell', cards: [] }) }) : rt.fulfill({ status: 404, body: '' }));
  await pg.addInitScript(() => { window.navigator.canShare = () => false; });
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); localStorage.setItem('sj_dev', 'devB'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design:not([hidden])', { timeout: 15000 });
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  const mk = async (st, name) => { await pg.evaluate(([st, name]) => { const S = window.__sj, B = S.B(); B.inv = null; S.st(st); S.setMode('inv'); B.inv.name = name; B.inv.cust = { found: true, name: name, bal: 0, n: 1 }; }, [st, name]); await pg.waitForTimeout(500); for (const n of new Set(Object.keys(st).map(k => k.split(':')[0]))) await pg.fill('#bform input[data-p="' + n + '"]', '90'); await pg.waitForTimeout(500); };
  await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(400);
  const st = (no, qs) => Object.fromEntries(qs.map((q, i) => [no + ':' + (i + 1), { sets: 0, all: false, pcs: q }]));
  const inv = () => pg.evaluate(() => window.__sj.B().inv), dat = r => JSON.parse(BILLS[r].data);
  const live = async L => { await pg.evaluate(L => window.__sj.liveApply(L, {}), L); await pg.waitForTimeout(700); };
  // 1 - green, but the save does not reach the shop; the app is opened again
  await mk(st('41862', [4, 4, 4, 4]), 'AOINI'); block = true; await pg.click('#dinc'); await pg.waitForTimeout(5000);
  const r1 = (await inv()).ref; ok('1 (the shop does not have the green bill yet)', (BILLS[r1] || {}).status !== 'included' && stockReqs.length === 1);
  await pg.goto('about:blank'); block = false; await pg.goto(URL0); await pg.waitForSelector('#feed .design:not([hidden])'); await pg.waitForTimeout(5000);
  ok('1 opened again: the green bill reaches the shop by itself, with what it sold (' + (BILLS[r1] || {}).status + ')', BILLS[r1] && BILLS[r1].status === 'included' && dat(r1).d.sold.length === 4 && stockReqs.length === 1);
  // 2 - INV-0119 itself: the phone kept the OLD draft although its stock job had gone out
  BILLS[r1].status = 'draft'; const old = await pg.evaluate(() => { const w = JSON.parse(localStorage.getItem('sj_work')); ['sold', 'soldAt', 'soldBy', 'soldDev'].forEach(x => delete w.inv[x]); w.inv.status = 'draft'; w.inv.man = []; w.state = {}; [1, 2, 3, 4].forEach(c => w.state['41862:' + c] = { sets: 0, all: false, pcs: 4 }); w.prices = { '41862': 90 }; return JSON.stringify(w); });
  await pg.goto('about:blank'); await pg.addInitScript(o => { if (location.hash === '#old') localStorage.setItem('sj_work', o); }, old); await pg.goto(URL0 + '#old'); await pg.waitForSelector('#feed .design:not([hidden])'); await pg.waitForTimeout(5000);
  ok('2 an old draft of a bill already taken off Trello is finished, not saved as a draft (' + BILLS[r1].status + ')', BILLS[r1].status === 'included' && dat(r1).d.sold && dat(r1).d.sold.reduce((a, l) => a + l.pcs, 0) === 16 && stockReqs.length === 1);
  await pg.goto('about:blank'); await pg.goto(URL0); await pg.waitForSelector('#feed .design:not([hidden])'); await pg.waitForTimeout(1500);
  // 2b - the same bill, no longer open on the phone: repaired by itself at the next start, without anybody opening it
  await pg.goto('about:blank'); await pg.goto(URL0); await pg.waitForSelector('#feed .design:not([hidden])');
  const dz = dat(r1); ['sold', 'soldAt', 'soldBy', 'soldDev'].forEach(x => delete dz.d[x]); dz.d.status = 'draft'; BILLS[r1].dev = 'devB';
  const draftIt = q => { const z = JSON.parse(JSON.stringify(dz)); z.lines[0].qty += q; BILLS[r1].status = 'draft'; BILLS[r1].data = JSON.stringify(z); };
  const shut = async () => { await pg.goto('about:blank'); await pg.addInitScript(() => { if (location.hash === '#none') localStorage.removeItem('sj_work'); }); await pg.goto(URL0 + '#none'); await pg.waitForSelector('#feed .design:not([hidden])'); await pg.waitForTimeout(5000); };
  draftIt(0); await shut(); ok('2b no word from Trello that the pieces came off: left alone', BILLS[r1].status === 'draft');
  await pg.goto('about:blank'); done = true; draftIt(3); await shut(); ok('2b pieces that do not match what the stock job took: left alone', BILLS[r1].status === 'draft');
  await pg.goto('about:blank'); draftIt(0); await shut(); done = false;
  ok('2b a green bill nobody has open is repaired at the next start (' + BILLS[r1].status + ')', BILLS[r1].status === 'included' && dat(r1).d.sold.length === 4 && dat(r1).d.sold[0].rate === 90 && stockReqs.length === 1);
  await pg.goto('about:blank'); await pg.goto(URL0); await pg.waitForSelector('#feed .design:not([hidden])'); await pg.waitForTimeout(1500);
  // 3 - INV-0118: two cards named 54758, sold out one after the other
  await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(400);
  const keys = await pg.evaluate(() => [...document.querySelectorAll('#feed .design')].map(a => a.dataset.no)); const two = keys.filter(k => /^54758/.test(k)).sort();
  const q0 = { '54758': [12, 11, 11, 10, 12], [two[1]]: [5, 3, 4, 4] };
  await mk(Object.assign(st('54758', q0['54758']), st(two[1], q0[two[1]])), 'AHMAD'); await pg.click('#dinc'); await pg.waitForTimeout(5000);
  const r3 = (await inv()).ref, tot = () => pg.evaluate(() => { const s = window.__sj.bsSnap('inv'); return [s.total, s.lines.map(l => l.desc.split(' ·')[0] + '=' + l.qty).join(' ')]; });
  const t0 = await tot(); await live(cards.slice(1)); const t1 = await tot(); await live(cards.slice(2)); const t2 = await tot();
  ok('3 both cards named 54758 sold out: same total, each card once (' + t0[0] + ' → ' + t1[0] + ' → ' + t2[0] + ' · ' + t2[1] + ')', t0[0] === 6480 && t1[0] === 6480 && t2[0] === 6480 && /=56/.test(t2[1]) && /=16/.test(t2[1]) && /54758-2/.test(t2[1]));
  // 4 - the bill as it was saved wrongly (first card twice, second missing) is right again when it is opened, and in the shop
  await pg.waitForTimeout(3000); const w = dat(r3), m56 = { d: 'SJ-54758 · C1 12 pcs · C2 11 pcs · C3 11 pcs · C4 10 pcs · C5 12 pcs', q: '56', r: '90' }; w.d.man = [Object.assign({ fz: '54758~' }, m56), Object.assign({ fz: '54758' }, m56)]; w.state = {}; w.cards = {}; w.prices = {}; w.lines = w.d.man.map(m => ({ no: '', desc: m.d, sub: '', qty: 56, rate: 90, amount: 5040, manual: true })); w.total = 10080; BILLS[r3].data = JSON.stringify(w); BILLS[r3].total = '10,080.00'; cards.splice(0, 2);
  await pg.evaluate(r => window.__sj.bsOpen(r), r3); await pg.waitForTimeout(7000); const t4 = await tot();
  ok('4 a bill saved wrongly is right again when opened (' + t4[0] + '), and in the shop (' + BILLS[r3].total + ')', t4[0] === 6480 && BILLS[r3].total === '6,480.00' && BILLS[r3].status === 'included');
  ok('no page errors ' + errs.join('|').slice(0, 200), !errs.length);
  out.forEach(x => console.log((x[1] ? 'PASS ' : 'FAIL ') + x[0])); if (process.env.V) console.log(alerts.map(a => a.slice(0, 160)));
  await br.close(); srv.close(); const bad = out.filter(x => !x[1]).length; console.log((out.length - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
