const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = require('path').join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (16) colour = (2) (8/8)', attachments: [{ id: 'a1', mimeType: 'image/jpeg', date: '2026-10-01T00:00:00Z', name: 'x.jpg' }] }, { id: 'c2', idShort: 2, list: 'r', name: 'SJ-46209 (24) colour = (3) (8/8/8)', attachments: [{ id: 'a2', mimeType: 'image/jpeg', date: '2026-10-01T00:00:00Z', name: 'y.jpg' }] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const BILLS = { 'INV-0112': { ref: 'INV-0112', type: 'inv', name: '#44 Aoini (Global Village)', status: 'included', total: '21,105.00', date: '2026-12-17', updated: new Date().toISOString(), by: 'Abbas (Jarvis)', dev: 'm8ohtp', data: JSON.stringify({ v: 1, k: 'inv', d: { ref: 'INV-0112', date: '2026-12-17', name: '#44 Aoini (Global Village)', open: '730', note: '', vat: false, extras: [{ d: '', a: '' }], disc: '', paid: '', man: [{ d: 'SJ-90856 · C3 4 pcs', q: '4', r: '170' }], status: 'included', sold: [] }, state: {}, prices: {}, cards: {}, lines: [], cols: [] }) } }, ORDS = { oaoi: { id: 'oaoi', name: '#44 Aoini (Global Village)', created: Date.now() - 3600000, items: [{ no: '18634', pcs: 8, c: 'C1 8' }], pcs: 8, steps: { s1: { t: 1 }, s2: { t: 1 }, s3: { t: 1 } } }, oa1: { id: 'oa1', name: 'Ahmad al wasta', created: Date.now() - 3000, items: [{ no: '18634', pcs: 8, c: 'C1 8' }], pcs: 8, steps: {} }, oa2: { id: 'oa2', name: 'Ahmad al wasta', created: Date.now() - 2000, items: [{ no: '46209', pcs: 8, c: 'C1 8' }], pcs: 8, steps: {} }, oold: { id: 'oold', name: '#50 Matiullah naif', created: Date.now() - 86400000, items: [{ no: '18634', pcs: 8, c: 'C1 8', loc: 'g' }], pcs: 8, steps: { s1: { by: 'M', t: 1 } } } }, posts = [], slack = []; let gun = {};
const CUST = [{ name: '#50 Matiullah naif', bal: 279799, n: 3, last: '2026-10-18' }, { name: '#29 Mama bakhta', bal: -135, n: 5, last: '2026-10-19' }, { name: 'Musalim', bal: 0, n: 1, last: '2026-10-10' }];
function relay(b) { const req = JSON.parse(b.req);
  if (b.job === 'bills') { if (req.op === 'list') return { ok: true, bills: Object.values(BILLS).map(x => Object.assign({}, x, { data: undefined })) }; if (req.op === 'get') return BILLS[req.ref] ? Object.assign({ ok: true }, BILLS[req.ref]) : { ok: false, error: 'not saved' }; if (req.op === 'put') { BILLS[req.ref] = Object.assign({}, req, { updated: new Date().toISOString() }); return { ok: true, status: req.status }; } if (req.op === 'del') { delete BILLS[req.ref]; return { ok: true }; } }
  if (b.job === 'orders') { const o = ORDS[req.id];
    if (req.op === 'add') ORDS[req.id] = Object.assign(o || { id: req.id, created: Date.now(), steps: {} }, { name: req.name, items: req.items, pcs: req.pcs, dl: req.dl, by: req.by });
    if (req.op === 'tick') o.steps[req.step] = req.on ? { by: req.by, t: Date.now() } : null;
    if (req.op === 'del') { if (o) o.del = Date.now(); }
    if (req.op === 'link') { ['gts', 'cts', 'bill'].forEach(f => { if (req[f]) o[f] = req[f]; }); }
    return { ok: true, orders: Object.values(ORDS).filter(x => !x.del) }; }
  if (b.job === 'slackpdf2') { if (req.op === 'file') return { ok: true, fid: 'F1' }; slack.push(req); return { ok: true, file: 'F2', to: req.to, ts: req.to === 'godown' ? '1760900000.1' : '1760900000.2' }; }
  if (b.job === 'cust') { if (req.op === 'list') return { ok: true, list: CUST, sheet: '' }; if (req.op === 'get') return { ok: true, found: true, name: req.name, open: 0, odate: '2026-10-01', bal: 279799, n: 1, entries: [{ id: 'x', type: 'inv', ref: 'INV-1', date: '2026-10-18', sale: 279799, recv: 0, adj: 0 }] }; return { ok: true, found: false, names: [] }; }
  if (b.job === 'cchat') {
    if (req.op === 'list' || req.op === 'ping') return { ok: true, customers: [], orders: [], gun: gun };
    if (req.op === 'thread' && req.ch === 'godown') return { ok: true, root: req.root, msgs: [{ ts: req.root, root: true, memo: true, who: 'Godown pick list', text: 'Pick: SJ-18634', files: [] }].concat(posts.filter(p => p.ch === 'godown').map(p => ({ ts: p.ts, who: p.who, text: p.text, files: [] }))) };
    if (req.op === 'thread') return { ok: true, root: req.root, msgs: [{ ts: req.root, memo: true, who: 'Order memo', text: 'memo', files: [] }].concat(posts.filter(p => p.ch !== 'godown' && p.root === req.root).map(p => ({ ts: p.ts, who: p.who, text: p.text, files: [] }))) };
    if (req.op === 'post' || req.op === 'up') { posts.push({ ch: req.ch || '', root: req.root, who: req.who, text: req.text, op: req.op, files: (req.files || []).length, ts: String(Date.now() / 1000) }); return { ok: true, ts: '1' }; }
    if (req.op === 'upurl') return { ok: false, error: 'the relay does not know "upurl" yet - Abbas must deploy the new version' };   // a relay from before 20 Nov 2026: the photo goes the old way
    if (req.op === 'findroot') return { ok: true, gts: req.name === '#50 Matiullah naif' ? '1760800000.5' : '', cts: '' };
    if (req.op === 'mkroot') { slack.push({ mk: req.ch, text: req.text }); return { ok: true, ts: '1760900000.9' }; }
  }
  if (b.job === 'stock') return { ok: true };
  return { ok: false, error: 'not in test ' + b.job + ' ' + req.op }; }
const srv = http.createServer((rq, rs) => { let u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); } const f = path.join(DIR, u === '/' ? 'memo.html' : u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', 'text/html'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) }));
  await pg.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design', { timeout: 15000 });
  const out = []; const t = q => pg.$eval(q, e => e.textContent.trim()).catch(() => ''); const vis = q => pg.$eval(q, e => !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0).catch(() => false);
  // 9 Dec 2026 (Abbas: "there is no option to delete orders"): a Delete button on every order of the Orders list, owner phone only
  await pg.click('#nav button[data-nv="orders"]'); await pg.waitForSelector('#ordbody [data-ot="oa1"]', { timeout: 8000 });
  // 16 Dec 2026 (Abbas chose idea 1): one status word + one big next-step button per order; Delete behind ⋯
  const stat = id => pg.$eval('#ordbody [data-ot="' + id + '"] .ostat', e => e.textContent).catch(() => '');
  out.push(['each order says where it is in one word', (await stat('oa1')) === 'New' && (await stat('oold')) === 'Waiting for godown']);
  const nb0 = await pg.$eval('#ordbody .ocard:has([data-ot="oold"]) .onext', e => e.textContent).catch(() => '');
  out.push(['the big button is the next step: ' + nb0, /Goods arrived in office/.test(nb0)]);
  out.push(['no steps list and no delete on the card until ⋯', (await pg.$$('#ordbody .ock')).length === 0]);
  await pg.click('#ordbody .ocard:has([data-ot="oold"]) .onext'); await pg.waitForTimeout(800);
  out.push(['one tap ticks it, saved, and the word moves on', !!(ORDS.oold.steps.s2) && (await stat('oold')) === 'Ready to pack' && /Packed completely/.test(await pg.$eval('#ordbody .ocard:has([data-ot="oold"]) .onext', e => e.textContent).catch(() => ''))]);
  await pg.click('#ordbody [data-omore="oold"]'); await pg.waitForTimeout(300);
  out.push(['⋯ shows every step (to untick one)', (await pg.$$('#ordbody .ock')).length === 6 && !!(await pg.$('#ordbody .ock.on[data-ok="s2"]'))]);
  out.push(['staff phone: no delete button', (await pg.$$eval('#ordbody [data-od]', L => L.length)) === 0]);
  // idea 2: the order screen = progress line, next step, design rows, then the two chats
  await pg.click('#ordbody [data-ot="oold"]'); await pg.waitForSelector('#ccbody .opanel', { timeout: 8000 }); await pg.waitForTimeout(500);
  const scr = await pg.evaluate(() => { const b = document.querySelector('#ccbody'), q = s => b.querySelector(s); return { prog: [...b.querySelectorAll('.oprog span')].map(e => e.className + ':' + e.textContent).join('|'), next: (q('.onext') || {}).textContent || '', row: (q('.optiles.rows .optile') || {}).textContent || '', steps: b.querySelectorAll('.ock').length, tabsAfter: !!(q('.opanel') && q('.otabs2') && (q('.opanel').compareDocumentPosition(q('.otabs2')) & 4)), memo: !!q('[data-obill="memo"]') }; });
  out.push(['order screen: progress line ' + scr.prog, /^on:Memo sent\|on:In office\|:Packed\|:Billed$/.test(scr.prog)]);
  out.push(['order screen: next step button + design row with where it is', /Packed completely/.test(scr.next) && /SJ-18634/.test(scr.row) && /Godown/.test(scr.row)]);
  out.push(['order screen: steps folded, chats under the order, Open as memo there', scr.steps === 0 && scr.tabsAfter && scr.memo]);
  await pg.click('#ccbody .onext'); await pg.waitForTimeout(800);
  out.push(['order screen: the big button ticks Packed', !!ORDS.oold.steps.s3]);
  await pg.evaluate(() => { localStorage.setItem('sj_owner', '1'); }); await pg.reload(); await pg.waitForSelector('#feed .design', { timeout: 15000 });
  await pg.click('#nav button[data-nv="orders"]'); await pg.waitForSelector('#ordbody [data-ot="oa1"]', { timeout: 8000 });
  for (const id of ['oa1', 'oa2', 'oold']) { await pg.click('#ordbody [data-omore="' + id + '"]'); await pg.waitForTimeout(150); }
  await pg.waitForSelector('#ordbody [data-od="oa1"]', { state: 'visible', timeout: 8000 }); await pg.waitForTimeout(1200);
  const nb = await pg.$$eval('#ordbody [data-od]', L => L.length), vb = await vis('#ordbody [data-od="oa1"]');
  out.push(['owner phone: a delete button on each of the 3 orders', nb === 3 && vb]);
  let asked = ''; pg.removeAllListeners('dialog'); pg.on('dialog', d => { asked = d.message(); d.accept(); });
  await pg.click('#ordbody [data-od="oa1"]'); await pg.waitForFunction(() => !document.querySelector('#ordbody [data-ot="oa1"]'), null, { timeout: 8000 }).catch(() => {});
  out.push(['it asks first, naming the order', asked.indexOf('Ahmad al wasta') >= 0 && asked.indexOf('1 designs') >= 0]);
  out.push(['the order is gone, the other two stay', !!ORDS.oa1.del && !ORDS.oa2.del && (await pg.$$eval('#ordbody [data-ot]', L => L.map(e => e.dataset.ot).sort().join())) === 'oa2,oaoi,oold']);
  pg.removeAllListeners('dialog'); pg.on('dialog', d => d.dismiss());
  await pg.click('#ordbody [data-od="oa2"]'); await pg.waitForTimeout(600);
  out.push(['Cancel deletes nothing', !ORDS.oa2.del && !!(await pg.$('#ordbody [data-ot="oa2"]'))]);
  // 16 Dec 2026 (Abbas: "you make a lot of invoices out of no reason"): INV-0112 was made and green-pressed without opening the order;
  // the order's Make the bill made INV-0113 as well. Now the order finds that bill and opens it - no new number.
  pg.removeAllListeners('dialog'); let asked2 = ''; pg.on('dialog', d => { asked2 = d.message(); d.accept(); });
  const nb2 = await pg.$eval('#ordbody .ocard:has([data-ot="oaoi"]) .onext', e => e.textContent).catch(() => '');
  out.push(['an order whose bill was made without it says so: ' + nb2, /INV-0112 was made/.test(nb2)]);
  const before = Object.keys(BILLS).sort().join();
  await pg.click('#ordbody .ocard:has([data-ot="oaoi"]) .onext'); await pg.waitForTimeout(2500);
  out.push(['tapping it opens INV-0112 and links it to the order - no new bill', /INV-0112/.test(asked2) && ORDS.oaoi.bill === 'INV-0112' && Object.keys(BILLS).sort().join() === before && await pg.$eval('#bform input[data-k="ref"]', e => e.value).catch(() => '') === 'INV-0112']);
  out.push(['no page errors', errs.length === 0]); if (errs.length) console.log(errs);
  let bad = 0; out.forEach(x => { if (!x[1]) bad++; console.log((x[1] ? 'ok   ' : 'FAIL ') + x[0]); }); console.log(out.length - bad + ' / ' + out.length); await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
