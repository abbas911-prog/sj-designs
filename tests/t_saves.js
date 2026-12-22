// Saved bills (22 Dec 2026, "find any bugs in the app and fix them") — real relay.gs + fake Sheet + real memo.html. RET-0023 was green and a second later a
// draft again: a save read the sheet BEFORE it waited for the lock (Google can hand that old copy back), and a late draft save wrote over the green bill.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = require('path').join(__dirname, '..'), F = require(require('path').join(__dirname, '..', 'tools', 'test', 'fakes'));
const PW = 'shop-test-pw';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const enc = lock({ updated: new Date().toISOString(), cards: [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (16) colour = (2) (8/8)', attachments: [] }] });
const W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW, SLACK_BOT_TOKEN: 'xoxb-t' });
function fakeSS(){ const sheets = {}; const mk = name => { const rows = []; const sh = { rows, getName: () => name, setName: n => { name = n; return sh; }, appendRow: r => { dirty++; rows.push(r.map(x => String(x == null ? '' : x))); return sh; }, setFrozenRows: () => sh, clearContents: () => { rows.length = 0; return sh; },
    getRange: (a, b, c, d) => { if (typeof a === 'string') return { setNumberFormat: () => {} }; const r0 = a - 1, c0 = b - 1; return { setValue: v => { dirty++; rows[r0][c0] = String(v); }, setValues: vs => { dirty++; vs.forEach((vr, i) => { rows[r0 + i] = rows[r0 + i] || []; vr.forEach((v, j) => { rows[r0 + i][c0 + j] = String(v == null ? '' : v); }); }); }, setNumberFormat: () => {} }; },
    getDataRange: () => (name === 'BILLS' && reads++, { getDisplayValues: () => rows.map(r => r.slice()) }), getLastRow: () => rows.length }; return sh; };
  const ss = { getId: () => 'ss1', getName: () => 'fake', getUrl: () => 'http://x', getSheets: () => Object.values(sheets), getSheetByName: n => Object.values(sheets).find(x => x.getName() === n) || null, insertSheet: n => (sheets[n] = mk(n)) }; sheets.Sheet1 = mk('Sheet1'); return ss; }
let dirty = 0, leaks = 0, reads = 0, early = 0; const SS = {}; relay.ctx.SpreadsheetApp = { flush: () => { dirty = 0; }, openById: id => SS[id], create: nm => { const ss = fakeSS(); if (/BACKUP/.test(String(nm))) { ss.getId = () => 'bk1'; SS.bk1 = ss; } else SS.ss1 = ss; return ss; } };
const call = (dev, o) => { const req = JSON.stringify(Object.assign({ t: Date.now(), dev, by: 'T' }, o)); return JSON.parse(relay.post(JSON.stringify({ job: 'bills', req, sig: crypto.createHmac('sha256', PW).update(req).digest('hex') }))); };
const srv = http.createServer((rq, rs) => { const u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); }
  const f = path.join(DIR, u === '/' ? 'memo.html' : u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', u.endsWith('.html') ? 'text/html' : 'application/javascript'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  const out = []; const ok = (n, v) => { out.push([n, !!v]); console.log((v ? 'PASS ' : 'FAIL ') + n); };
  const row = r => (SS.ss1.getSheetByName('BILLS').rows.filter(x => x[0] === r).pop() || []);
  // ---- the relay
  const L0 = relay.ctx.LockService; relay.ctx.LockService = { getScriptLock: () => { const l = L0.getScriptLock(); return { waitLock: t => { if (reads) early++; return l.waitLock(t); }, tryLock: t => l.tryLock(t), releaseLock: () => { if (dirty) leaks++; dirty = 0; l.releaseLock(); } }; } };
  call('emp', { op: 'put', type: 'rn', ref: 'RET-0023', name: 'MATI', status: 'draft', total: '1', date: '2026-12-19', data: '{"a":"draft"}' });
  call('emp', { op: 'put', type: 'rn', ref: 'RET-0023', name: 'MATI', status: 'included', total: '4965', date: '2026-12-19', data: '{"a":"green"}' });
  ok('a saved bill is IN the sheet before the lock is let go', leaks === 0); leaks = 0;
  call('emp', { op: 'put', type: 'inv', ref: 'INV-0001', name: 'X', status: 'draft', total: '1', date: '2026-12-19', data: '{}' }); leaks = 0;
  call('emp', { op: 'next', type: 'inv', ref: 'INV-0001', name: 'X', date: '2026-12-19' }); call('emp2', { op: 'next', type: 'inv', ref: 'INV-0001', name: 'Y', date: '2026-12-19' });
  ok('…and a number too', leaks === 0);
  reads = early = 0; const late = call('emp', { op: 'put', type: 'rn', ref: 'RET-0023', name: 'MATI', status: 'draft', total: '1', date: '2026-12-19', data: '{"a":"old draft"}' });
  ok('a late draft save changes nothing on a green bill (' + row('RET-0023')[3] + ' ' + row('RET-0023')[9] + ')', late.ok && late.status === 'included' && row('RET-0023')[3] === 'included' && row('RET-0023')[9] === 'J{"a":"green"}' && row('RET-0023')[4] === '4965');
  ok('…and a save never reads the sheet before it has the lock', early === 0);
  // ---- the app
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 } }); const errs = []; let failVoid = 0; const custs = [];
  await ctx.route(/script\.google\.com/, async r => { const body = r.request().postData() || '{}'; let b = {}; try { b = JSON.parse(body); } catch (e) {}
    if (b.job === 'cust') { const q = JSON.parse(b.req); custs.push(q); if (q.op === 'void' && failVoid) return r.fulfill({ contentType: 'application/json', body: '{"ok":false,"error":"busy"}' }); }
    if (b.job === 'bills' || b.job === 'cust') return r.fulfill({ contentType: 'application/json', body: relay.post(body) });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, customers: [], orders: [], names: [] }) }); });
  await ctx.route(/ntfy\.sh|github/, r => r.abort());
  const dlg = []; let refuse = null; const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { dlg.push(d.message()); if (refuse && refuse.test(d.message())) d.dismiss(); else d.accept(); });
  await pg.addInitScript(() => { window.navigator.canShare = () => false; }); await pg.goto(URL0);
  await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'ABBAS'); localStorage.setItem('sj_dev', 'ph1'); localStorage.setItem('sj_owner', '1'); }, PW);
  await pg.reload(); await pg.waitForSelector('#feed .design', { timeout: 15000 }); await pg.waitForTimeout(2500);
  const tab = async m => { await pg.$eval('#mode button[data-m="' + m + '"]', e => e.click()); await pg.waitForTimeout(250); };
  const cur = k => pg.evaluate(k => { const d = window.__sj.B()[k] || {}; return { ref: d.ref, status: d.status || '', amount: d.amount, name: d.name }; }, k);
  await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(800); await tab('rv');
  // the last change before a tab change reaches the shop
  await pg.fill('#bform input[data-k="name"]', 'ZAHID'); await pg.waitForTimeout(1500); await pg.fill('#bform input[data-k="amount"]', '700'); await pg.waitForTimeout(1100);
  const rv = (await cur('rv')).ref; await tab('pv'); await pg.fill('#bform input[data-k="name"]', 'SOMEONE'); await pg.waitForTimeout(4500);
  ok('typed 700, then another tab at once: the shop has the 700 (' + row(rv)[4] + ')', row(rv)[4] === '700.00');
  ok('…and the 700 did not land on the voucher (' + (await cur('pv')).amount + ')', !(await cur('pv')).amount);
  // send it; delete it: the statement follows
  await tab('rv'); await pg.click('#dsend'); await pg.waitForTimeout(3500);
  const ent = () => SS.ss1.getSheetByName('ENTRIES').rows.filter(r => r[4] === rv && !r[12]);
  const had = ent().length; await pg.click('#dsaved'); await pg.waitForTimeout(1200); dlg.length = 0;
  const del = await pg.$('[data-del="' + rv + '"]'); if (del) await del.click(); await pg.waitForTimeout(2500);
  ok('a sent receipt deleted: asked in plain words, and off the statement too (lines ' + had + ' → ' + ent().length + ', ' + row(rv)[3] + ')', !!del && had === 1 && ent().length === 0 && row(rv)[3] === 'deleted' && dlg.some(m => /OFF ZAHID/.test(m))); if (process.env.V) console.log(dlg);
  // a green bill: the question says what stays; Cancel keeps it
  dlg.length = 0; refuse = /CONFIRMED/; await pg.click('[data-del="RET-0023"]'); await pg.waitForTimeout(1200); refuse = null;
  ok('deleting a confirmed return warns that statement and Trello stay; Cancel keeps it', dlg.some(m => /does NOT change/.test(m)) && row('RET-0023')[3] === 'included');
  // the same invoice was finished on another phone: this phone's draft never saves over it
  await pg.click('#bsx'); await tab('rv'); await pg.click('#dnew'); await pg.waitForTimeout(400); await pg.fill('#bform input[data-k="name"]', 'KARIM'); await pg.waitForTimeout(1500); await pg.fill('#bform input[data-k="amount"]', '50'); await pg.waitForTimeout(4000);
  const r2 = (await cur('rv')).ref, full = JSON.parse(row(r2).slice(9).map(x => String(x || '').replace(/^J/, '')).join('')); full.d.amount = '900'; full.d.status = 'sent'; full.d.sentDev = 'ph2';
  call('ph2', { op: 'put', type: 'rv', ref: r2, name: 'KARIM', status: 'sent', total: '900.00', date: '2026-12-22', data: JSON.stringify(full) });
  await pg.fill('#bform input[data-k="amount"]', '60'); await pg.waitForTimeout(6000);
  const c2 = await cur('rv'); ok('sent on another phone meanwhile: the shop keeps 900 and this phone shows it (' + row(r2)[4] + ', ' + c2.amount + ' ' + c2.status + ')', row(r2)[4] === '900.00' && c2.amount === '900' && c2.status === 'sent');
  // a refused line does not hold back the ones behind it; an Undo that did not reach the statement is kept
  await pg.evaluate(() => localStorage.setItem('sj_custq', JSON.stringify([{ op: 'post', id: 'rv:BAD:ph1', type: 'rv', ref: 'BAD', name: '' }, { op: 'post', id: 'rv:RV-0900:ph1', type: 'rv', ref: 'RV-0900', name: 'ZAHID', date: '2026-12-22', recv: 5, open: 0 }])));
  await pg.reload(); await pg.waitForTimeout(12000);
  ok('one refused statement line does not block the next', SS.ss1.getSheetByName('ENTRIES').rows.some(r => r[4] === 'RV-0900'));
  ok('no page errors ' + errs.join('|').slice(0, 200), !errs.length);
  await br.close(); srv.close(); const bad = out.filter(x => !x[1]).length; console.log((out.length - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
