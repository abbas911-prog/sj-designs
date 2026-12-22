// Checks for the fixes of 2026-10-20c/d: duplicate design numbers (oldest card keeps the plain number), long return on 2 pages, employees see balances (no delete), chat colours + bubbles kept, no page re-download, instant tick, included bill keeps its lines, green refused on any device for an included bill, sold bill = what it sold on any device, bill linked to its order, short share text, marks follow their card, lag: live update keeps unchanged designs, chats/orders shown from the phone, hidden owner boxes, Undo then Include gets a new number, 🔔 screen stays, return line from a typed line keeps its number.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = require('path').join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (16) colour = (2) (8/8)', attachments: [{ id: 'a1', mimeType: 'image/jpeg', date: '2026-10-01T00:00:00Z', name: 'x.jpg' }] }];
cards.push({ id: 'c2', idShort: 2, list: 'r', name: 'SJ-46209 (24) colour = (3) (8/8/8)', attachments: [] }, { id: 'a5', idShort: 5, list: 'r', name: 'SJ-55555 (8) colour = (1) (8)', attachments: [] }, { id: 'b5', idShort: 6, list: 'r', name: 'SJ-55555 (4) colour = (1) (4)', attachments: [] });
const enc = lock({ updated: new Date().toISOString(), cards }); let LIVE = cards;
const BILLS = { 'INV-0015': { ref: 'INV-0015', type: 'inv', name: 'MAMA BAKHTA', status: 'included', total: '1,600.00', date: '2026-10-18', updated: '2026-10-18T19:00:00Z', data: JSON.stringify({ v: 1, k: 'inv', d: { ref: 'INV-0015', name: 'MAMA BAKHTA', vat: false, man: [] }, cols: [{ no: '18634', base: '18634', card: 'c1', c: 1, qty: 8, rate: 100 }, { no: '48293', base: '48293', card: 'cGONE', c: 2, qty: 8, rate: 100 }] }) } };
const jobs = {}, custPosts = []; let stockReq = null;
BILLS['RV-0007'] = { ref: 'RV-0007', type: 'rv', name: 'SOMEONE', status: 'sent', total: '1,000.00', date: '2026-10-30', dev: 'other-phone', data: JSON.stringify({ v: 1, k: 'rv', d: { ref: 'RV-0007', name: 'SOMEONE', amount: '1000' } }) };   // 1 Nov 2026: a receipt the employee's phone made
BILLS['INV-0015'].data = JSON.stringify({ v: 1, k: 'inv', d: { ref: 'INV-0015', name: 'MAMA BAKHTA', vat: false, man: [{ d: 'SJ-77001 · C1 4 pcs', q: 4, r: 50, fz: '77001' }, { d: 'SJ 6668-1 lace', q: 2, r: 10 }] }, cols: [{ no: '18634', base: '18634', card: 'c1', c: 1, qty: 8, rate: 100 }] });
function relay(b) { const req = JSON.parse(b.req);
  if (b.job === 'bills') { if (req.op === 'list') return { ok: true, bills: Object.values(BILLS).map(x => Object.assign({}, x, { data: undefined })) }; if (req.op === 'get') return BILLS[req.ref] ? Object.assign({ ok: true }, BILLS[req.ref]) : { ok: false, error: 'not saved' }; if (req.op === 'put') { const o = BILLS[req.ref], ck = n => String(n || '').trim().toUpperCase(); if (o && o.dev && req.dev && o.dev !== req.dev && ck(o.name) !== ck(req.name) && !req.force && o.status !== 'deleted') return { ok: false, clash: true, error: req.ref + ' is already used on another phone' };   // like relay.gs bills op put
    BILLS[req.ref] = Object.assign({}, req, { updated: new Date().toISOString() }); return { ok: true, status: req.status }; }
    if (req.op === 'del') { if (BILLS[req.ref]) BILLS[req.ref].status = 'deleted'; return { ok: true }; }   // like relay.gs bills op del
    if (req.op === 'next') { const ty = req.type, pfx = req.ref.replace(/\d+$/, ''), mine = +(req.ref.match(/(\d+)$/) || [0, 0])[1]; let top = 0, taken = false;   // like relay.gs bills op next
      Object.values(BILLS).forEach(r => { if (r.type !== ty) return; const own = r.ref === req.ref && !(r.dev && r.dev !== req.dev); if (r.ref === req.ref && !own && r.status !== 'deleted') taken = true; if (own && r.status !== 'deleted') return; const n = +(r.ref.match(/(\d+)$/) || [0, 0])[1]; if (n > top) top = n; });
      if (!taken && mine > top) return { ok: true, ref: req.ref }; const give = pfx + String(top + 1).padStart(4, '0'); BILLS[give] = { ref: give, type: ty, name: req.name || '', status: 'draft', dev: req.dev, data: '{}' }; if (BILLS[req.ref] && !taken && BILLS[req.ref].status === 'draft') BILLS[req.ref].status = 'deleted'; return { ok: true, ref: give, was: req.ref }; } }
  if (b.job === 'cust') { if (req.op === 'post') { custPosts.push(req); return { ok: true, name: 'X', bal: 0, n: 1 }; } if (req.op === 'list') return { ok: true, sm: { recv: 5000, today: 1200, handed: 3000, cash: 2000 }, list: [{ name: 'MAMA BAKHTA', bal: 100, n: 1, last: '2026-10-18' }] }; if (req.op === 'get' && req.name) return { ok: true, found: true, name: req.name, open: 0, odate: '2026-10-01', bal: 100, n: 1, entries: [{ id: 'x1', type: 'inv', ref: 'INV-1', date: '2026-10-18', sale: 100, recv: 0, adj: 0 }, { id: 'x2', type: 'inv', ref: 'INV-0015', date: '2026-10-18', sale: 1600, recv: 0, adj: 0 }] }; return { ok: true, found: false, names: [], list: [] }; }
  if (b.job === 'stock') { stockReq = req; jobs[req.id] = { id: req.id, ok: true, cards: [] }; return { ok: true }; }
  if (b.job === 'orders') { const oo = ORDS.find(x => x.id === req.id) || ORDS[0]; if (req.op === 'tick') oo.steps[req.step] = req.on ? { by: req.by, t: Date.now() } : null; if (req.op === 'link' && req.bill) oo.bill = req.bill; return { ok: true, orders: ORDS }; }
  if (b.job === 'cchat') { if (req.op === 'thread') return { ok: true, name: 'MAMA BAKHTA', root: '1760690000.2', msgs: [{ ts: '1760690000.2', who: 'Order memo', memo: true, text: 'memo', files: [] }, { ts: '1760700000.1', who: 'Matiullah', text: 'one', files: [] }, { ts: '1760700001.1', who: 'Abbas', text: 'two', files: [] }, { ts: '1760700002.1', who: 'Musalim', text: 'three', files: [] }, { ts: '1760700003.1', who: 'Matiullah', text: 'four', files: [] }] }; return { ok: true, customers: [{ k: 'MAMA BAKHTA', name: 'MAMA BAKHTA', last: '1760700003.1', memos: 1, chat: 4, un: 0, tx: '' }], orders: [] }; }
  if (b.job === 'live') return { ok: true, cards: LIVE };
  return { ok: false, error: 'not in test' }; }

let HTML_SENT = 0; const ORDS = [{ id: 'o1', name: 'MAMA', created: Date.now(), items: [{ no: '18634', pcs: 8, c: 'C1 8' }], pcs: 8, steps: {} }];
const srv = http.createServer((rq, rs) => { let u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); } const f = path.join(DIR, u === '/' ? 'memo.html' : u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', 'text/html'); rs.setHeader('etag', '"e1"'); if (rq.headers['if-none-match'] === '"e1"') { rs.statusCode = 304; return rs.end(); } if (/memo\.html$/.test(f)) HTML_SENT++; return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) }));
  await pg.route(/raw\.githubusercontent\.com\/.*jobs\//, r => { const id = r.request().url().match(/jobs\/([^.?]+)\.json/)[1]; jobs[id] ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(jobs[id]) }) : r.fulfill({ status: 404, body: 'nf' }); });
  await pg.route(/ntfy\.sh|api\.github\.com/, r => r.abort());
  await pg.addInitScript(() => { window.navigator.canShare = () => false; });
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); localStorage.setItem('sj_owner', '1'); localStorage.setItem('sj_dev', 'dev1'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design', { timeout: 15000 });
  const out = []; const t = q => pg.$eval(q, e => e.textContent.trim()).catch(() => ''); const shown = q => pg.$eval(q, e => getComputedStyle(e).display !== 'none').catch(() => false);
  out.push(['factory password box hidden on a phone without the owner password', !(await shown('#fpw'))]);
  out.push(['cost/sale boxes hidden in a normal design order', !(await shown('#dorcs'))]);
  out.push(['same design twice: the newest card keeps 55555, the older is 55555-2', JSON.stringify(await pg.evaluate(() => window.__memo.designs().filter(d => d.base === '55555').map(d => d.id + '=' + d.no).sort())) === JSON.stringify(['a5=55555-2', 'b5=55555'])]);
  out.push(['photo counter counts each photo once', (await pg.evaluate(() => window.__memo.pstat().bad)) <= 1]);
  // Undo then Include → new number, pieces taken under it
  await pg.click('#feed .design .step button:nth-child(3)'); await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(300);
  await pg.$eval('#mode button[data-m="inv"]', e => e.click()); await pg.waitForTimeout(300);
  await pg.fill('#bform input[data-k="name"]', 'MAMA'); await pg.fill('#bform input[data-p]', '100'); await pg.waitForTimeout(800);
  const R = await pg.evaluate(() => window.__sj.B().inv.ref);
  await pg.evaluate(R => { const s = {}; s['dev1|' + R] = { st: 'returned', op: 'return', ref: R, lines: [], t: Date.now() }; localStorage.setItem('sj_stock', JSON.stringify(s)); }, R);
  await pg.reload(); await pg.waitForSelector('#feed .design', { timeout: 15000 }); await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(300);
  await pg.$eval('#mode button[data-m="inv"]', e => e.click()); await pg.waitForTimeout(500);
  const R0 = await pg.evaluate(() => window.__sj.B().inv.ref);
  await pg.click('#dinc'); await pg.waitForFunction(() => /Trello|stock/i.test(document.querySelector('#stk').textContent), null, { timeout: 30000 }).catch(() => {}); await pg.waitForTimeout(1500);
  out.push(['undone invoice is included again under a new number', R0 === R && !!stockReq && stockReq.op === 'sell' && stockReq.ref !== R && /^INV-/.test(stockReq.ref) && stockReq.lines.length === 1]);
  // return from a saved invoice: typed lines keep their design number
  await pg.$eval('#mode button[data-m="rn"]', e => e.click()); await pg.waitForTimeout(300); await pg.click('#dnew'); await pg.waitForTimeout(300);
  await pg.fill('#bform input[data-k="name"]', 'MAMA'); await pg.click('#rnpick'); await pg.waitForSelector('[data-rninv="INV-0015"]', { timeout: 8000 }); await pg.click('[data-rninv="INV-0015"]'); await pg.waitForSelector('.rnrow', { timeout: 8000 }); await pg.waitForTimeout(400);
  const nos = await pg.evaluate(() => window.__sj.B().rn.items.map(i => i.no)); out.push(['return lines keep numbers 18634 / 77001 / 6668-1', JSON.stringify(nos) === JSON.stringify(['18634', '77001', '6668-1'])]);
  await pg.evaluate(() => { const d = window.__sj.B().rn; d.items = []; for (let i = 0; i < 30; i++) d.items.push({ no: String(10000 + i), c: '1', pcs: '1', rate: '10', max: 1 }); }); await pg.$eval('#mode button[data-m="rv"]', e => e.click()); await pg.$eval('#mode button[data-m="rn"]', e => e.click()); await pg.waitForTimeout(2500);
  out.push(['return with 30 lines prints on 2 pages', (await pg.$$eval('#dprev img', L => L.length)) === 2]);
  // bell screen stays while the chats poll runs
  await pg.$eval('#back', e => e.click()); await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="ccbell"]'); await pg.waitForSelector('#belltp'); await pg.waitForTimeout(14000);
  out.push(['🔔 setup still on screen after the 12 s poll', !!(await pg.$('#belltp'))]);
  // chats: each person has their own colour (me orange on the right), same person = same colour; a redraw keeps the bubbles
  await pg.click('#nav button[data-nv="stock"]'); await pg.waitForTimeout(300); await pg.click('#nav button[data-nv="chats"]'); await pg.waitForSelector('.ccrow', { timeout: 8000 }); await pg.click('.ccrow'); await pg.waitForSelector('.ccm:not(.memo)', { timeout: 8000 }); await pg.waitForTimeout(300);
  const cols = await pg.$$eval('.ccm:not(.memo)', L => L.map(e => ({ who: (() => { const w = e.querySelector('.w').cloneNode(true); w.querySelectorAll('i,em').forEach(x => x.remove()); return w.textContent.trim(); })(), c: (e.className.match(/\bp\d\b/) || [''])[0], me: e.classList.contains('me') })));
  const byWho = {}; cols.forEach(x => { byWho[x.who] = byWho[x.who] || new Set(); byWho[x.who].add(x.c); });
  out.push(['chat: own colour per person, me orange on the right', cols.length === 4 && Object.keys(byWho).length === 3 && Object.values(byWho).every(s => s.size === 1) && new Set(cols.map(x => x.c)).size === 3 && cols.find(x => x.who === 'Abbas').c === 'p4' && cols.find(x => x.who === 'Abbas').me && !cols.find(x => x.who === 'Musalim').me]);
  await pg.evaluate(() => { document.querySelectorAll('.ccm')[1].__keep = 1; }); await pg.evaluate(() => window.__sj.ccDraw && window.__sj.ccDraw()); await pg.waitForTimeout(300);
  out.push(['chat: a refresh keeps the bubbles (no flicker)', await pg.evaluate(() => document.querySelectorAll('.ccm')[1].__keep === 1)]);
  // coming back to the app: the page is not downloaded again when nothing changed (ETag)
  await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(1500); const h0 = HTML_SENT;
  await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(1500); await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(1500);
  out.push(['coming back to the app does not re-download the page', HTML_SENT === h0]);
  // a step tick shows at once even when Google takes 2 s, and stays
  await pg.route(/script\.google\.com/, async r => { const b = JSON.parse(r.request().postData() || '{}'); if (b.job === 'orders') await new Promise(x => setTimeout(x, 2000)); r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(b)) }); });
  await pg.click('#nav button[data-nv="orders"]'); await pg.waitForSelector('#ordbody [data-ot="o1"]', { timeout: 8000 }); await pg.click('#ordbody [data-ot="o1"]'); await pg.waitForSelector('.optiles', { timeout: 8000 }); await pg.click('[data-ofold]'); await pg.waitForSelector('#ccbody .ock[data-ok="s2"]', { timeout: 8000 });
  const t0 = Date.now(); await pg.click('#ccbody .ock[data-ok="s2"]'); const quick = await pg.waitForSelector('#ccbody .ock.on[data-ok="s2"]', { timeout: 900 }).then(() => Date.now() - t0, () => -1); await pg.waitForTimeout(3000);
  out.push(['tick shows at once (Google slow) and stays', quick >= 0 && quick < 900 && !!(await pg.$('#ccbody .ock.on[data-ok="s2"]'))]);
  await pg.unroute(/script\.google\.com/); await pg.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) }));
  // lag fixes: a live update keeps the designs that did not change; chats + orders show at once from the phone while Google is slow
  await pg.evaluate(() => { document.querySelector('#feed .design[data-no="18634"]').__keep = 1; document.querySelector('#feed .design[data-no="55555"]').__keep = 1; document.querySelector('#feed .design[data-no="55555-2"]').__keep = 1; });
  LIVE = cards.map(c => c.id === 'a5' ? Object.assign({}, c, { name: 'SJ-55555 (7) colour = (1) (7)' }) : c);
  await pg.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await pg.waitForFunction(() => /7 pcs/.test((document.querySelector('#feed .design[data-no="55555-2"]') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  out.push(['live update: unchanged design kept, changed one redrawn', await pg.evaluate(() => document.querySelector('#feed .design[data-no="18634"]').__keep === 1 && document.querySelector('#feed .design[data-no="55555"]').__keep === 1 && !document.querySelector('#feed .design[data-no="55555-2"]').__keep && /7 pcs/.test(document.querySelector('#feed .design[data-no="55555-2"]').textContent))]);
  const p3 = await br.newPage({ viewport: { width: 390, height: 844 } }); p3.on('pageerror', e => errs.push(e.message));
  await p3.route(/script\.google\.com/, r => { const b = JSON.parse(r.request().postData() || '{}'); if (b.job === 'cchat' || b.job === 'orders') return; r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(b)) }); });   // Google never answers chats / orders
  await p3.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
  await p3.goto(URL0); await p3.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas');
    localStorage.setItem('sj_c_list', JSON.stringify({ c: [{ k: 'MATIULLAH', name: 'MATIULLAH', last: '1760700000.1', memos: 1, chat: 2, un: 0, tx: '' }], o: [] }));
    localStorage.setItem('sj_c_ord', JSON.stringify([{ id: 'o9', name: '#9 Cached order', created: Date.now(), items: [{ no: '18634', pcs: 8, c: 'C1 8' }], pcs: 8, steps: {} }])); }, PW);
  await p3.reload(); await p3.waitForSelector('#feed .design', { timeout: 15000 });
  await p3.click('#nav button[data-nv="chats"]'); const chatsAt = await p3.waitForSelector('.ccrow', { timeout: 1500 }).then(() => true, () => false);
  await p3.click('#nav button[data-nv="orders"]'); const ordAt = await p3.waitForSelector('#ordbody [data-ot="o9"]', { timeout: 1500 }).then(() => true, () => false);
  out.push(['chats + orders show at once from the phone (Google slow)', chatsAt && ordAt]); await p3.close();
  // a bill that took its pieces off Trello keeps its lines when opened again, even when READY now shows those colours at 0 (SJ-85974, 21 Oct 2026)
  await pg.click('#nav button[data-nv="stock"]'); await pg.waitForTimeout(300); await pg.evaluate(() => { window.confirm = () => true; const c = document.querySelector('#clr'); if (c) c.click(); });
  const pcs3 = await pg.$$('#feed .design[data-no="46209"] input.pc'); for (const i of pcs3) await i.fill('4'); await pg.waitForTimeout(500);
  await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(300); await pg.$eval('#mode button[data-m="inv"]', e => e.click()); await pg.waitForTimeout(300);
  // 22 Dec 2026 (INV-0114 ticked Bill made on Matiullah's other order): MAMA has two open orders; the bill (46209) belongs to the one that has 46209, not the newer / linked one
  ORDS[0].items.push({ no: '46209', pcs: 12, c: 'C1 4, C2 4, C3 4' }); ORDS.push({ id: 'oWrong', name: 'MAMA', created: Date.now() + 5000, items: [{ no: '18634', pcs: 8, c: 'C1 8' }], pcs: 8, steps: {} });
  await pg.evaluate(() => localStorage.setItem('sj_oid', 'oWrong'));
  await pg.fill('#bform input[data-k="name"]', 'MAMA'); await pg.fill('#bform input[data-p]', '100'); await pg.waitForTimeout(900); const R2 = await pg.evaluate(() => window.__sj.B().inv.ref);
  out.push(['bill of 3 colours × 4 pcs = 1,200', (await t('#btot')).indexOf('1,200.00') >= 0]);
  await pg.click('#dinc'); await pg.waitForFunction(R => { try { return JSON.parse(localStorage.getItem('sj_stock'))['dev1|' + R].st === 'ok'; } catch (e) { return false; } }, R2, { timeout: 40000 }).catch(() => {}); await pg.waitForTimeout(1500);
  out.push(['green button links the bill to ITS order and ticks Bill made there', ORDS[0].bill === R2 && !!ORDS[0].steps.bill]);
  out.push(['the customer\'s other open order, with other designs, is NOT ticked', !ORDS.find(o => o.id === 'oWrong').steps.bill && !ORDS.find(o => o.id === 'oWrong').bill]); ORDS.splice(ORDS.findIndex(o => o.id === 'oWrong'), 1);
  LIVE = cards.map(c => c.id === 'c2' ? Object.assign({}, c, { name: 'SJ-46209 (4) colour = (3) (4/0/0)' }) : c);
  await pg.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await pg.waitForFunction(() => /^4 pcs/.test((document.querySelector('#feed .design[data-no="46209"] .meta') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  await pg.click('#dsaved'); await pg.waitForSelector('.bsrow[data-ref="' + R2 + '"]', { timeout: 8000 }); await pg.click('.bsrow[data-ref="' + R2 + '"]'); await pg.waitForTimeout(1200);
  out.push(['included bill opened again after the sale still says 1,200 (12 pcs)', !!BILLS[R2] && BILLS[R2].status === 'included' && (await t('#btot')).indexOf('1,200.00') >= 0]);
  const sv = JSON.parse(BILLS[R2].data); sv.state = { '46209:1': { sets: 0, all: false, pcs: 4 } }; BILLS[R2].data = JSON.stringify(sv);   // the saved copy lost two colours (what happened to INV-0021)
  await pg.click('#dsaved'); await pg.waitForSelector('.bsrow[data-ref="' + R2 + '"]', { timeout: 8000 }); await pg.click('.bsrow[data-ref="' + R2 + '"]'); await pg.waitForTimeout(1500);
  out.push(['the phone that sold repairs a bill whose saved copy lost lines → 1,200 again', (await t('#btot')).indexOf('1,200.00') >= 0]);
  // another phone / laptop opens that included bill and presses the green button: nothing may reach Trello (INV-0018, 21 Oct 2026)
  const p4 = await br.newPage({ viewport: { width: 390, height: 844 } }); p4.on('pageerror', e => errs.push(e.message)); let p4alert = ''; p4.on('dialog', d => { if (d.type() === 'alert') p4alert += d.message(); d.accept(); });
  await p4.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) })); await p4.route(/raw\.githubusercontent\.com\/.*jobs\//, r => { const id = r.request().url().match(/jobs\/([^.?]+)\.json/)[1]; jobs[id] ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(jobs[id]) }) : r.fulfill({ status: 404, body: 'nf' }); }); await p4.route(/ntfy\.sh|api\.github\.com/, r => r.abort());
  await p4.addInitScript(() => { window.navigator.canShare = () => false; });
  await p4.goto(URL0); await p4.evaluate(pw => { localStorage.clear(); localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); localStorage.setItem('sj_owner', '1'); localStorage.setItem('sj_dev', 'lap1'); }, PW); await p4.reload(); await p4.waitForSelector('#feed .design', { timeout: 15000 });
  await p4.click('#nav button[data-nv="more"]'); await p4.click('.mgrid button[data-go="bills"]'); await p4.waitForTimeout(300); await p4.$eval('#mode button[data-m="inv"]', e => e.click()); await p4.waitForTimeout(300);
  LIVE = cards.filter(c => c.id !== 'c2'); await p4.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p4.waitForFunction(() => !document.querySelector('#feed .design[data-no="46209"]'), null, { timeout: 8000 }).catch(() => {});
  await p4.click('#dsaved'); await p4.waitForSelector('.bsrow[data-ref="' + R2 + '"]', { timeout: 8000 }); await p4.click('.bsrow[data-ref="' + R2 + '"]'); await p4.waitForTimeout(1500);
  out.push(['another device, saved copy damaged + design sold out: still exactly what was sold (12 pcs, 1,200)', (await p4.$eval('#btot', e => e.textContent).catch(() => '')).indexOf('1,200.00') >= 0 && /C1 4 pcs · C2 4 pcs · C3 4 pcs/.test(await p4.$eval('#bform', e => [...e.querySelectorAll('input')].map(i => i.value).join('|')).catch(() => ''))]);
  const before4 = stockReq; await p4.click('#dinc'); await p4.waitForTimeout(2500);
  // 22 Nov 2026: such a bill may now FINISH its Trello part from another device — but only under the FIRST phone's id (so the stock job skips what is done), never under this device's own
  out.push(['included bill on another device: never a sale under THIS device\'s id (refused, or finished under the first phone\'s id)', stockReq === before4 ? /already went through the green button/.test(p4alert) : (stockReq.op === 'sell' && stockReq.dev === 'dev1' && stockReq.dev !== 'lap1')]); await p4.close();
  // a PDF shared on WhatsApp carries only its number as the message (21 Oct 2026)
  const p5 = await br.newPage({ viewport: { width: 390, height: 844 } }); p5.on('pageerror', e => errs.push(e.message)); p5.on('dialog', d => d.accept());
  await p5.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) })); await p5.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
  await p5.addInitScript(() => { window.__shared = []; navigator.canShare = () => true; navigator.share = async o => { window.__shared.push({ text: o.text, files: (o.files || []).length }); }; });
  await p5.goto(URL0); await p5.evaluate(pw => { localStorage.clear(); localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); }, PW); await p5.reload(); await p5.waitForSelector('#feed .design', { timeout: 15000 });
  await p5.fill('#name', 'MAMA'); await p5.click('#feed .design[data-no="18634"] .step button[data-d="1"]'); await p5.click('#nav button[data-nv="memo"]'); await p5.waitForFunction(() => /page/.test(document.querySelector('#ds').textContent), null, { timeout: 30000 }); await p5.click('#send'); await p5.waitForTimeout(800);
  await p5.$eval('#mode button[data-m="inv"]', e => e.click()); await p5.waitForTimeout(400); await p5.fill('#bform input[data-p]', '100'); await p5.waitForTimeout(900); await p5.click('#dsend'); await p5.waitForTimeout(1500);
  const sh = await p5.evaluate(() => window.__shared);
  out.push(['shared PDFs carry only a short line (memo · name; INVOICE number)', sh.length === 2 && sh[0].files === 1 && sh[0].text === 'Order memo · MAMA' && sh[1].files === 1 && /^INVOICE INV-\d{4}$/.test(sh[1].text)]); await p5.close();
  // marks follow their CARD: a newer card with the same number appears -> the plain number moves to it, the marks (and a saved order) stay on the old card
  const p6 = await br.newPage({ viewport: { width: 390, height: 844 } }); p6.on('pageerror', e => errs.push(e.message)); p6.on('dialog', d => d.accept());
  await p6.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) })); await p6.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
  await p6.goto(URL0); await p6.evaluate(pw => { localStorage.clear(); localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); }, PW); await p6.reload(); await p6.waitForSelector('#feed .design', { timeout: 15000 });
  await p6.fill('#name', 'MAMA'); await p6.click('#feed .design[data-no="18634"] .step button[data-d="1"]'); await p6.waitForTimeout(300);
  await p6.$eval('#drbtn', e => e.click()); await p6.waitForSelector('#drs:not([hidden])', { timeout: 8000 }); await p6.click('[data-drs="od"]'); await p6.waitForFunction(() => document.querySelectorAll('[data-dro]').length >= 1, null, { timeout: 8000 }).catch(() => {}); await p6.$eval('#drx', e => e.click()).catch(() => {});
  const odRef2 = Object.values(BILLS).filter(b => b.type === 'od').map(b => b.ref).pop();
  LIVE = cards.concat([{ id: 'c9', idShort: 9, list: 'r', name: 'SJ-18634 (8) colour = (1) (8)', attachments: [] }]);
  await p6.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await p6.waitForSelector('#feed .design[data-no="18634-2"]', { timeout: 8000 }).catch(() => {});
  const k1 = await p6.evaluate(() => Object.keys(window.__memo.state()));
  out.push(['live: a newer card takes the plain number, the marks stay on the old card (18634-2)', JSON.stringify(k1) === JSON.stringify(['18634-2:1'])]);
  await p6.evaluate(() => { window.confirm = () => true; document.querySelector('#clr').click(); }); await p6.waitForTimeout(300);
  await p6.$eval('#drbtn', e => e.click()); await p6.waitForSelector('[data-dro="' + odRef2 + '"]', { timeout: 8000 }); await p6.click('[data-dro="' + odRef2 + '"]'); await p6.waitForTimeout(1500);
  const k2 = await p6.evaluate(() => Object.keys(window.__memo.state()));
  out.push(['a saved order reopened later keeps the colours of the card it was made on', JSON.stringify(k2) === JSON.stringify(['18634-2:1'])]); LIVE = cards; await p6.close();
  // employee phone (catalogue off): Customer balances opens, but no delete / change-opening buttons
  const p2 = await br.newPage({ viewport: { width: 390, height: 844 } }); p2.on('pageerror', e => errs.push(e.message)); p2.on('dialog', d => d.accept());
  await p2.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) })); await p2.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
  await p2.goto(URL0); await p2.evaluate(pw => { localStorage.clear(); localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Musalim'); }, PW); await p2.reload(); await p2.waitForSelector('#feed .design', { timeout: 15000 });
  await p2.click('#nav button[data-nv="more"]'); const hasCb = !!(await p2.$('.mgrid button[data-go="cbopen"]')); if (hasCb) await p2.click('.mgrid button[data-go="cbopen"]'); await p2.waitForSelector('.cbrow', { timeout: 8000 }).catch(() => {});
  await p2.click('.cbrow').catch(() => {}); await p2.waitForSelector('#cbcopy', { timeout: 8000 }).catch(() => {});
  out.push(['SM cash is never shown on a staff phone, even if the relay sent it (30 Nov 2026)', hasCb && !(await p2.$('#smcash'))]);
  out.push(['employee sees customer balances, without delete buttons', hasCb && !!(await p2.$('#cbcopy')) && !(await p2.$('#cbdel')) && !(await p2.$('#cbopenbal')) && !(await p2.$('[data-cbx]'))]);
  // 30 Oct 2026 (Abbas: "an old bill in Customer balances — I want to tap it and the bill opens"): INV-0015 in the statement opens that saved bill;
  // ‹ Back returns to MAMA BAKHTA's statement
  const cbBtn = await p2.$('[data-cbref="INV-0015"]'); if (cbBtn) await cbBtn.click(); await p2.waitForFunction(() => window.__sj.B().inv && window.__sj.B().inv.ref === 'INV-0015' && !document.querySelector('#done').hidden, null, { timeout: 10000 }).catch(() => {});
  out.push(['tap INV-0015 in a customer statement = that bill opens', !!cbBtn && await p2.evaluate(() => !document.querySelector('#done').hidden && window.__sj.B().inv.ref === 'INV-0015' && window.__sj.B().inv.name === 'MAMA BAKHTA' && document.querySelector('#mode button.on').dataset.m === 'inv')]);
  await p2.$eval('#back', e => e.click()).catch(() => {}); await p2.waitForSelector('#cbcopy', { timeout: 8000 }).catch(() => {});
  out.push(['‹ Back returns to that customer\'s statement', await p2.evaluate(() => !document.querySelector('#cb').hidden && /MAMA BAKHTA/.test(document.querySelector('#cbbody').textContent) && !!document.querySelector('[data-cbref="INV-0015"]'))]);
  out.push(['a typed reference that is not a saved bill (INV-1) is plain text', !(await p2.$('[data-cbref="INV-1"]'))]);
  // 1 Nov 2026 (Abbas: "my employee's bill gets the next number, but when I open the app it shows 001 again"): a fresh phone opening Receipts
  // gets RV-0008 straight away (the employee's RV-0007 is on the shop's list), not RV-0001 — and ("add a discount on receipts") a discount
  // comes off the balance, shows on the voucher and goes to the customer's statement as its own line
  const p7 = await br.newPage({ viewport: { width: 390, height: 844 } }); p7.on('pageerror', e => errs.push(e.message)); p7.on('dialog', d => d.accept());
  await p7.route(/costs\.enc|costing\.enc/, r => r.fulfill({ status: 404, body: 'nf' }));
  await p7.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) })); await p7.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
  await p7.addInitScript(() => { try { navigator.clipboard.writeText = async t => { window.__clip = t; }; } catch (e) {} });
  await p7.goto(URL0); await p7.evaluate(pw => { localStorage.clear(); localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); localStorage.setItem('sj_owner', '1'); localStorage.setItem('sj_owner_pin', '1234'); localStorage.setItem('sj_costs', JSON.stringify({ d: '2026-11-20', c: { '18634': 100 } })); }, PW); await p7.reload(); await p7.waitForSelector('#feed .design', { timeout: 15000 });
  await p7.click('#nav button[data-nv="more"]'); await p7.click('.mgrid button[data-go="bills"]'); await p7.waitForTimeout(1500);
  const rvRef = await p7.evaluate(() => window.__sj.B().rv && window.__sj.B().rv.ref), myDev0 = await p7.evaluate(() => localStorage.getItem('sj_dev'));
  const rvNo = r => +((String(r).match(/(\d+)$/) || [0, 0])[1]), othersTop = () => Math.max(0, ...Object.values(BILLS).filter(b => b.type === 'rv' && b.dev !== myDev0 && b.status !== 'deleted').map(b => rvNo(b.ref)));
  out.push(['a fresh phone opens Receipts after every number other phones used (employee\'s RV-0007 …), not RV-0001 — got ' + rvRef + ', others up to ' + othersTop(), rvNo(rvRef) > othersTop() && rvNo(rvRef) >= 8]);
  // 4 Nov 2026 (Abbas: "my phone still says receipt No. 0001"): this phone's OWN old unsent draft RV-0001 (on the shop list under this phone AND
  // kept in the phone's saved work) comes back at the next start → it moves to the next free number through the shop's check, old row set aside
  const myDev = myDev0;
  BILLS['RV-0001'] = { ref: 'RV-0001', type: 'rv', name: '', status: 'draft', dev: myDev, data: JSON.stringify({ v: 1, k: 'rv', d: { ref: 'RV-0001', amount: '' } }) };
  await p7.evaluate(() => { __sj.B().rv = { ref: 'RV-0001', date: '2026-11-04', name: '', open: '', note: '', amount: '', modeP: 'Cash', chq: '', disc: '', status: 'draft' }; window.dispatchEvent(new Event('pagehide')); });
  await p7.reload(); await p7.waitForSelector('#feed .design', { timeout: 15000 });
  const rv0 = await p7.evaluate(() => (__sj.B().rv || {}).ref);
  await p7.click('#nav button[data-nv="more"]'); await p7.click('.mgrid button[data-go="bills"]'); for (let k = 0; k < 30; k++) { if (await p7.evaluate(() => (__sj.B().rv || {}).ref !== 'RV-0001')) break; await p7.waitForTimeout(250); }
  const rv1 = await p7.evaluate(() => (__sj.B().rv || {}).ref);
  out.push(['this phone\'s own old RV-0001 draft (restored as ' + rv0 + ') moves on → ' + rv1 + ', and the old draft row is set aside', rv0 === 'RV-0001' && rvNo(rv1) > othersTop() && BILLS['RV-0001'].status === 'deleted']);
  await p7.fill('#bform input[data-k="name"]', 'MAMA BAKHTA'); await p7.waitForTimeout(1200);
  await p7.fill('#bform input[data-k="open"]', '10000'); await p7.fill('#bform input[data-k="amount"]', '9500'); await p7.fill('#bform input[data-k="disc"]', '500'); await p7.waitForTimeout(900);
  const bt = await p7.$eval('#btot', e => e.textContent);
  out.push(['receipt: Received 9,500 + Discount 500 → Remaining 0.00 on the screen', /Discount/.test(bt) && /-500\.00/.test(bt) && /Remaining\s*0\.00 AED/.test(bt)]);
  await p7.$eval('#dcopy', e => e.click()); await p7.waitForTimeout(400); const rvTxt = await p7.evaluate(() => window.__clip || '');
  out.push(['receipt (13 Dec): the discount box sits beside Amount received, and the totals show Total off the balance -10,000', await p7.evaluate(() => { const a = document.querySelector('#bform input[data-k="amount"]'), d = document.querySelector('#bform input[data-k="disc"]'); return !!a && !!d && a.closest('.bgrid') === d.closest('.bgrid'); }) && /Total off the balance\s*-10,000\.00/.test(bt)]);
  out.push(['the receipt text carries the discount line and Remaining 0.00', /Discount: -500\.00/.test(rvTxt) && /\*Remaining: 0\.00 AED\*/.test(rvTxt)]);
  const nPosts = custPosts.length; await p7.$eval('#dsend', e => e.click()); for (let k = 0; k < 40 && custPosts.length < nPosts + 2; k++) await p7.waitForTimeout(250);
  const rvPost = custPosts.slice(nPosts).find(x => x.type === 'rv'), dPost = custPosts.slice(nPosts).find(x => x.type === 'adj' && /discount/.test(x.ref || ''));
  out.push(['Send: the statement gets the receipt (9,500 received) AND a "RV-… discount" line of -500', !!rvPost && rvPost.recv === 9500 && !!dPost && dPost.adj === -500 && dPost.ref === rv1 + ' discount']);
  { const pj = p7;
    const r = await pj.evaluate(async () => { const B = __sj.B(); B.rv = { ref: 'RV-0500', date: '2026-12-13', name: 'ZZ JARVIS TEST', open: '17730', note: 'Payment, discount 30', amount: '17700', modeP: 'Cash', chq: '', disc: '', status: 'draft' }; __sj.setMode('rv'); await new Promise(r => setTimeout(r, 900)); const i = document.querySelector('#bform input[data-k="disc"]'); return { v: i && i.value, t: document.getElementById('btot').innerText }; }).catch(e => ({ e: String(e) }));
    out.push(['a draft receipt whose note says "discount 30" (made by Jarvis) opens with 30 in the discount box and on the totals (' + JSON.stringify(r).slice(0, 120) + ')', r.v === "30" && /-30\.00/.test(r.t)]); }
  await p7.close();
  // 5 Nov 2026 (Abbas: "the receipt number goes up and down while we are making one"): two phones, each with a receipt open and not sent yet.
  // Each used to count the other's unsent draft as a used number and move above it, again and again at every start / bills screen.
  const ph = async (dev, name) => { const p = await br.newPage({ viewport: { width: 390, height: 844 } }); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) })); await p.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
    await p.goto(URL0); await p.evaluate(a => { localStorage.clear(); localStorage.setItem('sj_memo_pw', a[0]); localStorage.setItem('sj_me', a[2]); localStorage.setItem('sj_dev', a[1]); }, [PW, dev, name]); await p.reload(); await p.waitForSelector('#feed .design', { timeout: 15000 });
    p.bills = async () => { await p.evaluate(() => { if (!document.querySelector('#done').hidden) document.querySelector('#back') && document.querySelector('#back').click(); }); await p.click('#nav button[data-nv="more"]'); await p.click('.mgrid button[data-go="bills"]'); await p.waitForTimeout(1800); };
    p.rv = () => p.evaluate(() => (__sj.B().rv || {}).ref); return p; };
  const pA = await ph('shopA', 'Abbas'), pB = await ph('shopB', 'Imran');
  await pA.bills(); await pA.fill('#bform input[data-k="name"]', 'NAWROZ'); await pA.fill('#bform input[data-k="amount"]', '300'); await pA.waitForTimeout(3500);   // auto-saved as a draft
  await pB.bills(); await pB.fill('#bform input[data-k="name"]', 'MATIULLAH'); await pB.fill('#bform input[data-k="amount"]', '200'); await pB.waitForTimeout(3500);
  const seenA = [await pA.rv()], seenB = [await pB.rv()];
  for (let k = 0; k < 3; k++) { await pA.bills(); seenA.push(await pA.rv()); await pB.bills(); seenB.push(await pB.rv()); }
  // 9 Nov 2026: nothing is reserved any more — the second phone steps past the number the first one holds ONCE, then both stay put, never the same
  const moves = a => a.filter((x, i) => i && x !== a[i - 1]).length;
  out.push(['two phones with a receipt open each: each moves at most once, then stays, never the same number (A ' + seenA.join(' ') + ' · B ' + seenB.join(' ') + ')', moves(seenA) + moves(seenB) <= 1 && seenA.slice(-3).every(x => x === seenA[seenA.length - 1]) && seenB.slice(-3).every(x => x === seenB[seenB.length - 1]) && seenA[seenA.length - 1] !== seenB[seenB.length - 1]]);
  out.push(['no number was reserved at the shop for an unsent receipt (no empty draft rows)', !Object.values(BILLS).some(b => b.type === 'rv' && b.status === 'draft' && !b.name && b.data === '{}')]);
  await pA.close(); await pB.close();
  out.forEach(o => console.log((o[1] ? 'PASS ' : 'FAIL ') + o[0])); console.log('errors:', errs.slice(0, 5));
  await br.close(); srv.close();
})().catch(e => { console.error('CRASH', e); process.exit(1); });
