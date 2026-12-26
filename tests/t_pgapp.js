// The customer's page code in the SJ app and the page his bill opens (26 Dec 2026, evening). Abbas: "every time my guy presses green for a new customer,
// above somewhere there you need to give him the codes for us to know", "mention all the codes somewhere in the vault of SJ app as well", and
// "I will go to Suhaib's bill. I'll check her page". Real relay.gs + fake customer book + real memo.html + real my.html + the page's real look
// (try/lv-look.html = what the PC sends). Checks: the code box above the green mark (new customer, old customer, cash, the relay not ready, the
// relay's older version), the owner's list under More, and what a customer's phone shows when the link on the bill is tapped.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), F = require(path.join(__dirname, '..', 'tools', 'test', 'fakes'));
const PW = 'shop-test-pw', OWN = crypto.createHmac('sha256', '1234').update('sj-vault-owner').digest('hex'), SITE = 'https://abbas911-prog.github.io/sj-designs/';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (160) colour = (2) (80/80)', attachments: [] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW, SLACK_BOT_TOKEN: 'xoxb-t' });
function fakeSS(){ const sheets = {}; const mk = name => { const rows = []; const sh = { rows, hideSheet: () => sh, getName: () => name, setName: n => { name = n; return sh; }, appendRow: r => { rows.push(r.map(x => String(x == null ? '' : x))); return sh; }, setFrozenRows: () => sh, clearContents: () => { rows.length = 0; return sh; },
    getRange: (a, b, c, d) => { if (typeof a === 'string') return { setNumberFormat: () => {} }; const r0 = a - 1, c0 = b - 1; return { setValue: v => { rows[r0][c0] = String(v); }, setValues: vs => { vs.forEach((vr, i) => { rows[r0 + i] = rows[r0 + i] || []; vr.forEach((v, j) => { rows[r0 + i][c0 + j] = String(v == null ? '' : v); }); }); }, setNumberFormat: () => {},
      getDisplayValues: () => { const o = []; for (let i = 0; i < (c || 1); i++) { const r = rows[r0 + i] || [], x = []; for (let j = 0; j < (d || 1); j++) x.push(r[c0 + j] == null ? '' : String(r[c0 + j])); o.push(x); } return o; } }; },
    getDataRange: () => ({ getDisplayValues: () => rows.map(r => r.slice()) }), getLastRow: () => rows.length }; return sh; };
  const ss = { getId: () => 'ss1', getName: () => 'fake', getUrl: () => 'http://x', getSheets: () => Object.values(sheets), getSheetByName: n => Object.values(sheets).find(x => x.getName() === n) || null, insertSheet: n => (sheets[n] = mk(n)) }; sheets.Sheet1 = mk('Sheet1'); return ss; }
const SS = {}; relay.ctx.SpreadsheetApp = { flush: () => {}, openById: id => SS[id], create: nm => { const ss = fakeSS(); if (/BACKUP/.test(String(nm))) { ss.getId = () => 'bk1'; SS.bk1 = ss; } else SS.ss1 = ss; return ss; } };
const call = (job, dev, o) => { const req = JSON.stringify(Object.assign({ t: Date.now(), dev, by: 'T' }, o)); return JSON.parse(relay.post(JSON.stringify({ job, req, sig: crypto.createHmac('sha256', PW).update(req).digest('hex') }))); };
['#50 Matiullah Naif', '#55 AHMAD AL WASTA (LIBYA)', '#69 ABDULLAH NIZWA (OMAN)', 'Cash customer'].forEach((n, i) => call('cust', 'seed', { op: 'post', id: 'rv:SEED-' + i + ':seed', type: 'rv', ref: 'SEED-' + i, name: n, open: 100, recv: 0, date: '2026-12-01' }));
const tab = n => { const s = SS.ss1.getSheetByName(n); return s ? s.rows.slice(1) : []; }, pageRow = name => tab('PAGES').filter(r => r[1] === name)[0] || [], billRow = ref => tab('BILLS').filter(r => r[0] === ref)[0] || [];
// Jarvis's side of the relay (TRACK20NOV.gs): the page's look with one customer's data in it. LIVE = the addresses whose page the PC has built.
const LOOK = fs.readFileSync(path.join(DIR, 'try', 'lv-look.html'), 'utf8'), LIVE = {};
relay.ctx.catHtml = (t, p, P) => LIVE[t] ? LOOK.split('/*DATA*/null').join(JSON.stringify({ n: LIVE[t], na: '', c: '', k: t.slice(0, 6), t, r: 'https://script.google.com/macros/s/x/exec', wa: '971562529222', at: Date.now(), img: SITE + 'thumbs/', vid: SITE + 'vid/', d: [], x: [], all: '', lp: {}, bc: {}, smp: [] })) : null;
let mode = 'new';       // 'old' = the relay before this change (it does not know the page ops and gives no letters)
const srv = http.createServer((rq, rs) => { const u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); }
  const f = path.join(DIR, u === '/' ? 'memo.html' : u.slice(1)); if (!/costs?\.enc|costing|billlink/.test(u) && fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', u.endsWith('.html') ? 'text/html' : 'application/javascript'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const BASE = 'http://localhost:' + srv.address().port, URL0 = BASE + '/memo.html';
  const br = await chromium.launch(); const errs = [], alerts = [];
  const mkPage = async (owner, dev) => { const ctx = await br.newContext({ viewport: { width: 390, height: 844 } }), pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push((owner ? 'owner: ' : 'staff: ') + e.message)); pg.on('dialog', d => { alerts.push(d.message()); d.accept(); });
    await pg.route(/script\.google\.com/, async r => { const body = r.request().postData() || '{}'; let b = {}, q = {}; try { b = JSON.parse(body); q = JSON.parse(b.req || '{}'); } catch (e) {}
      if (r.request().method() === 'GET') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false }) });
      if (b.job === 'mybill') return r.fulfill({ contentType: 'application/json', body: mode === 'old' ? JSON.stringify({ ok: false, error: 'bad request' }) : relay.post(body) });
      if (mode === 'old' && b.job === 'cust' && /^page/.test(q.op || '')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'bad request' }) });      // the older relay never sees it
      if (b.job === 'bills' || b.job === 'cust') { let t = relay.post(body); if (mode === 'old' && q.op === 'next') { const j = JSON.parse(t); delete j.lk; t = JSON.stringify(j); } return r.fulfill({ contentType: 'application/json', body: t }); }
      if (b.job === 'live') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, cards }) });
      if (/ntfy/.test(q.op || '')) await new Promise(x => setTimeout(x, 1500));
      r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, customers: [], orders: [] }) }); });
    await pg.route(/ntfy\.sh|github|fonts\.g/, r => r.abort());
    await pg.addInitScript(() => { window.__shares = []; window.navigator.canShare = () => true; window.navigator.share = async o => { window.__shares.push({ text: o.text }); }; window.__clip = []; try { navigator.clipboard.writeText = async t => { window.__clip.push(t); }; } catch (e) {} window.__opened = []; window.open = u => { window.__opened.push(String(u)); return null; }; });
    await pg.goto(URL0); await pg.evaluate(a => { localStorage.clear(); localStorage.setItem('sj_memo_pw', a[0]); localStorage.setItem('sj_me', a[1] ? 'Abbas' : 'Muhammad'); localStorage.setItem('sj_dev', a[2]); localStorage.setItem('sj_bl_try', '1');
      if (a[1]) { localStorage.setItem('sj_owner', '1'); localStorage.setItem('sj_owner_pin', '1234'); localStorage.setItem('sj_costs', JSON.stringify({ d: '2026-11-20', c: { '18634': 100 } })); } }, [PW, owner, dev]); await pg.reload();
    await pg.waitForSelector('#feed .design:not([hidden])', { timeout: 15000 }); return pg; };
  const pg = await mkPage(false, 'devM');
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  const newInv = async name => { await pg.evaluate(() => { const S = window.__sj, B = S.B(); B.inv = null; S.st({ '18634:1': { pcs: 4, sets: 0, all: false } }); S.setMode('inv'); }); await pg.waitForTimeout(500);
    await pg.fill('#bform input[data-k="name"]', name); await pg.waitForTimeout(2300); await pg.fill('#bform input[data-p="18634"]', '100'); await pg.waitForTimeout(500); };
  const box = () => pg.evaluate(() => { const B = window.__sj.B(), d = B.inv, el = document.getElementById('pgst'), gm = document.getElementById('gmark'), L = [].concat.apply([], (B.pages || []).map(p => p._links || []));
    return { name: d.name, st: d.status, ref: d.ref, lk: d.lk || '', has: !!el, above: !!(el && gm && (el.compareDocumentPosition(gm) & Node.DOCUMENT_POSITION_FOLLOWING)), pin: el && el.querySelector('#pgpin') ? el.querySelector('#pgpin').textContent : '', isnew: !!(el && el.querySelector('.new')), txt: el ? el.innerText : '', btns: el ? [].map.call(el.querySelectorAll('button'), b => b.dataset.pgcopy) : [], link: L.length ? L[0].url : '', share: (window.__shares[window.__shares.length - 1] || {}).text || '' }; });
  const green = async ms => { await pg.click('#dinc'); await pg.waitForTimeout(ms || 5000); return box(); };
  await pg.click('#nav button[data-nv="more"]');
  ok('0 a staff phone has no "Customer codes" under More', !(await pg.$('.mgrid button[data-go="pgopen"]')) && !!(await pg.$('.mgrid button[data-go="cbopen"]')));
  await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(1500);

  // 1 - the PC has not sent the pages it made before: no code is made, the box says it is being made; the bill has its link all the same
  await newInv('#50 Matiullah Naif'); const r1 = await green(6500);
  ok('1 before the PC sent its pages: the bill is green, the box says the code is being made, nothing in the list (' + r1.txt.slice(0, 60).replace(/\n/g, ' ') + ')', r1.st === 'included' && r1.has && !r1.pin && /being made/.test(r1.txt) && tab('PAGES').length === 0);
  ok('1 the link on the paper carries the letters the relay worked out for this bill number', /^[A-Za-z0-9]{12}$/.test(r1.lk) && r1.link === SITE + 'my.html?b=' + r1.ref + '.' + r1.lk && r1.lk === call('cust', 'x', { op: 'page', ref: r1.ref }).lk && r1.share.indexOf(r1.link) > 0);

  // 2 - the PC sends its pages (Ahmad has had his code for weeks)
  const seed = call('cust', 'pc', { op: 'pageput', chk: OWN, rows: [{ name: '#55 AHMAD AL WASTA (LIBYA)', t: 'tokAhmad00001', pin: '4729', file: 'my-ahmad-al-wasta-libya-r8dp.html', made: '2026-11-28T10:00:00.000Z' }] }); LIVE.tokAhmad00001 = 'AHMAD AL WASTA (LIBYA)';
  await pg.evaluate(r => { window.__sj.B().inv = null; return window.__sj.bsOpen(r); }, r1.ref); await pg.waitForTimeout(3500);
  const r2 = await box(), row2 = pageRow('#50 Matiullah Naif');
  ok('2 the same bill opened again: his code is made now and shown above the green mark (' + (r2.pin ? 'a code' : 'none') + ')', seed.ok && r2.has && r2.above && /^\d{4}$/.test(r2.pin) && r2.pin === row2[3] && r2.isnew && /#50 Matiullah Naif/.test(r2.txt));
  ok('2 the staff phone can copy the code text and open the page from the bill, not copy the page link', r2.btns.join() === 'code,open');
  await pg.click('#pgst button[data-pgcopy="open"]'); await pg.waitForTimeout(200);
  ok('2 "Open his page from this bill" opens the bill\'s own link, as the customer gets it', (await pg.evaluate(() => window.__opened[window.__opened.length - 1])) === SITE + 'my.html?b=' + r2.ref + '.' + r2.lk && r2.lk === r1.lk);
  await pg.click('#pgst button[data-pgcopy="code"]'); await pg.waitForTimeout(300);
  ok('2 Copy = the two lines Jarvis writes under a link, in English and Arabic', (await pg.evaluate(() => window.__clip[window.__clip.length - 1])) === 'Your code for My account: ' + r2.pin + '\nرمز الدخول إلى حسابك: ' + r2.pin);

  // 3 - a NEW customer: he gets his number, his statement line, and his page code, all at the green button
  await newInv('Khalid Benghazi'); const r3 = await green(13000), row3 = pageRow(r3.name);
  ok('3 new customer ' + r3.name + ': green, numbered, and his code shows above the green mark, marked NEW', r3.st === 'included' && /^#70 Khalid Benghazi$/.test(r3.name) && r3.has && r3.above && r3.isnew && /^\d{4}$/.test(r3.pin) && row3[3] === r3.pin && row3[0] === '#70 KHALID BENGHAZI' && row3[6] === 'Muhammad');
  ok('3 the code is not on the paper and not in the words that go with the bill', r3.share.indexOf(r3.pin) < 0 && /^INVOICE INV-\d+\n\nYour own page · صفحتك الخاصة\nhttps:\/\/abbas911-prog\.github\.io\/sj-designs\/my\.html\?b=INV-\d+\.[A-Za-z0-9]{12}$/.test(r3.share));

  // 4 - an old customer who has his page: his own code, not a new one
  await newInv('#55 AHMAD AL WASTA (LIBYA)'); const r4 = await green(7000);
  ok('4 Ahmad\'s bill shows the code he has had for weeks, not marked new', r4.st === 'included' && r4.pin === '4729' && !r4.isnew && tab('PAGES').filter(r => /AHMAD/.test(r[0])).length === 1);

  // 5 - a cash bill: no code, no box
  await newInv('Cash customer'); const r5 = await green(7000);
  ok('5 the cash customer: green, no code box, no line in the list', r5.st === 'included' && !r5.has && !tab('PAGES').some(r => /CASH/.test(r[0])));

  // 6 - the customer taps the link on his bill
  const cp = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); cp.on('pageerror', e => errs.push('customer page: ' + e.message));
  await cp.route(/script\.google\.com/, r => r.request().method() === 'POST' ? r.fulfill({ contentType: 'application/json', body: mode === 'old' ? JSON.stringify({ ok: false, error: 'bad request' }) : relay.post(r.request().postData() || '{}') }) : r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false }) }));
  await cp.route(/github\.io|fonts\.g|wa\.me/, r => r.abort());
  const tap = async link => { await cp.goto(link.replace(SITE, BASE + '/')); await cp.waitForTimeout(1500); return cp.evaluate(() => { const b = document.getElementById('sjbill'), o = document.getElementById('oldn'), w = document.getElementById('wrap'), q = document.getElementById('q');
    return { bill: b ? b.innerText : '', before: !!(b && o && (b.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING)), page: !!(w && q), who: (document.getElementById('who') || document.querySelector('.tp h1') || {}).textContent || '', again: b ? b.querySelectorAll('[data-again]').length : 0, wa: b ? [].map.call(b.querySelectorAll('a[href*="wa.me"]'), a => decodeURIComponent(a.href)) : [], body: document.body.innerText }; }); };
  const t4 = await tap(r4.link);
  ok('6 Ahmad taps: his own page opens, YOUR BILL on top of the catalogue (' + t4.bill.replace(/\n+/g, ' | ').slice(0, 90) + ')', t4.page && t4.before && /Your bill/i.test(t4.bill) && t4.bill.indexOf(r4.ref) >= 0 && /SJ-18634/.test(t4.bill) && /4 pcs · 100 AED/.test(t4.bill) && /4 pcs\s+400 AED/.test(t4.bill) && t4.again === 1 && /AHMAD AL WASTA/.test(t4.who));
  ok('6 nothing of his balance or his code is on the page that opens', t4.body.indexOf('4729') < 0 && !/balance|رصيد/i.test(t4.bill));
  await cp.click('#sjbill [data-again]'); await cp.waitForTimeout(900);
  const s6 = await cp.evaluate(() => ({ res: (document.getElementById('qres') || {}).innerText || '', q: document.getElementById('q').value }));
  ok('6 Order again = the page\'s own search for that design (' + s6.res.replace(/\n+/g, ' ').slice(0, 60) + ')', /18634/.test(s6.res + s6.q));
  const t3 = await tap(r3.link);
  ok('6 the new customer taps before the PC built his page: the bill alone, his name, "your page is being prepared", Order again goes to WhatsApp', !t3.page && /Your bill/i.test(t3.bill) && t3.bill.indexOf(r3.ref) >= 0 && /400 AED/.test(t3.bill) && /Khalid Benghazi/.test(t3.who) && /being prepared/.test(t3.body) && t3.wa.length === 1 && /SJ-18634/.test(t3.wa[0]) && t3.wa[0].indexOf('971562529222') > 0);
  LIVE[row3[2]] = 'KHALID BENGHAZI'; const t3b = await tap(r3.link);
  ok('6 after the PC built it, the same link opens his page with the bill on top', t3b.page && t3b.before && t3b.bill.indexOf(r3.ref) >= 0 && /KHALID BENGHAZI/.test(t3b.who));
  const t5 = await tap(r5.link);
  ok('6 a cash bill\'s link: the bill alone, no name, no "your page" line', !t5.page && t5.bill.indexOf(r5.ref) >= 0 && !t5.who && !/being prepared/.test(t5.body));
  const tb = await tap(r4.link.slice(0, -1) + (r4.link.slice(-1) === 'A' ? 'B' : 'A'));
  ok('6 one wrong letter: "This link is not ready", nothing of the bill', !tb.bill && /This link is not ready/.test(tb.body) && tb.body.indexOf('400') < 0);

  // 7 - the relay's older version (until Abbas deploys): no box, no link, the green button works as it did
  mode = 'old'; await pg.reload(); await pg.waitForSelector('#feed .design:not([hidden])', { timeout: 15000 }); await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(1500);
  const n7 = tab('PAGES').length; await newInv('#69 ABDULLAH NIZWA (OMAN)'); const r7 = await green(7000);
  ok('7 older relay: green, statement line there, no code box, no link on the paper, the words are only the number', r7.st === 'included' && billRow(r7.ref)[3] === 'included' && !r7.has && !r7.link && r7.share === 'INVOICE ' + r7.ref && tab('PAGES').length === n7);
  const t7 = await tap(SITE + 'my.html?b=' + r4.ref + '.' + r4.lk);
  ok('7 older relay: a bill link says "not ready"', !t7.bill && /This link is not ready/.test(t7.body));
  mode = 'new';

  // 8 - the owner phone: More -> Customer codes
  const op = await mkPage(true, 'devA'); await op.click('#nav button[data-nv="more"]'); await op.click('.mgrid button[data-go="pgopen"]'); await op.waitForTimeout(2500);
  const L8 = await op.evaluate(() => [].map.call(document.querySelectorAll('#pgbody .pgr'), r => ({ name: r.querySelector('b').textContent, code: r.querySelector('.pgc').textContent })));
  ok('8 the list: every customer with a page and his code (' + L8.length + ')', L8.length === 3 && L8.some(x => x.name === '#55 AHMAD AL WASTA (LIBYA)' && x.code === '4729') && L8.some(x => x.name === '#70 Khalid Benghazi' && x.code === r3.pin) && L8.some(x => x.name === '#50 Matiullah Naif' && x.code === r2.pin));
  await op.fill('#pgq', 'ahmad'); await op.waitForTimeout(400);
  ok('8 search "ahmad": one line, the box keeps the typing', (await op.$$('#pgbody .pgr')).length === 1 && (await op.$eval('#pgq', e => e.value)) === 'ahmad');
  await op.click('#pgbody .pgr button[data-w="both"]'); await op.waitForTimeout(300);
  ok('8 Copy link + code = his own link, an empty line, the code in English and Arabic', (await op.evaluate(() => window.__clip[window.__clip.length - 1])) === SITE + 'my-ahmad-al-wasta-libya-r8dp.html\n\nYour code for My account: 4729\nرمز الدخول إلى حسابك: 4729');
  await op.click('#pgx'); await op.click('#nav button[data-nv="more"]'); await op.click('.mgrid button[data-go="bills"]'); await op.waitForTimeout(1200);
  await op.evaluate(r => { window.__sj.B().inv = null; return window.__sj.bsOpen(r); }, r4.ref); await op.waitForTimeout(3500);
  ok('8 on the owner phone the box of a green bill also offers the page link', (await op.$$eval('#pgst button', bs => bs.map(b => b.dataset.pgcopy).join())) === 'code,open,link' && (await op.$eval('#pgpin', e => e.textContent)) === '4729');
  ok('no page errors', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
