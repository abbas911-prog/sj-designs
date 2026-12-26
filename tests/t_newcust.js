// A new customer gets his number by itself (26 Dec 2026, Abbas: "even if my employee makes a bill on SJ, it's a new customer, automatically gets an
// hashtag, his name gets copied there, and he starts from there"). Jarvis numbered its own new customers (#68, #69); the app did not (Umasuhaib,
// Uma Ali oman were made by a bill / a receipt with no number). Real relay.gs + fake Sheet + real memo.html (harness as in t_nums.js): what is checked
// is what stands in the CUSTOMERS / ENTRIES / BILLS tabs afterwards. Checks: the next free number at the first bill / receipt, read from a fresh list;
// a name that IS a customer written another way is asked about (it was skipped, and a second customer was made); cash stays cash; an existing
// customer is not touched; an order saved under the name without the number still gets its bill.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), F = require(path.join(__dirname, '..', 'tools', 'test', 'fakes'));
const PW = 'shop-test-pw';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (160) colour = (2) (80/80)', attachments: [] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW, SLACK_BOT_TOKEN: 'xoxb-t' });
function fakeSS(){ const sheets = {}; const mk = name => { const rows = []; const sh = { rows, getName: () => name, setName: n => { name = n; return sh; }, appendRow: r => { rows.push(r.map(x => String(x == null ? '' : x))); return sh; }, setFrozenRows: () => sh, clearContents: () => { rows.length = 0; return sh; },
    getRange: (a, b, c, d) => { if (typeof a === 'string') return { setNumberFormat: () => {} }; const r0 = a - 1, c0 = b - 1; return { setValue: v => { rows[r0][c0] = String(v); }, setValues: vs => { vs.forEach((vr, i) => { rows[r0 + i] = rows[r0 + i] || []; vr.forEach((v, j) => { rows[r0 + i][c0 + j] = String(v == null ? '' : v); }); }); }, setNumberFormat: () => {} }; },
    getDataRange: () => ({ getDisplayValues: () => rows.map(r => r.slice()) }), getLastRow: () => rows.length }; return sh; };
  const ss = { getId: () => 'ss1', getName: () => 'fake', getUrl: () => 'http://x', getSheets: () => Object.values(sheets), getSheetByName: n => Object.values(sheets).find(x => x.getName() === n) || null, insertSheet: n => (sheets[n] = mk(n)) }; sheets.Sheet1 = mk('Sheet1'); return ss; }
const SS = {}; relay.ctx.SpreadsheetApp = { openById: id => SS[id], create: nm => { const ss = fakeSS(); if (/BACKUP/.test(String(nm))) { ss.getId = () => 'bk1'; SS.bk1 = ss; } else SS.ss1 = ss; return ss; } };
const call = (job, dev, o) => { const req = JSON.stringify(Object.assign({ t: Date.now(), dev, by: 'T' }, o)); return JSON.parse(relay.post(JSON.stringify({ job, req, sig: crypto.createHmac('sha256', PW).update(req).digest('hex') }))); };
// the shop as it is: numbered customers up to #69, two made by the app without a number, the cash customer; and a bill of another phone for a "#71 ..." who is no customer yet
['#50 Matiullah Naif', '#55 AHMAD AL WASTA (LIBYA)', '#68 ABDULLAH (OMAN)', '#69 ABDULLAH NIZWA (OMAN)', 'Cash customer', 'Umasuhaib'].forEach((n, i) => call('cust', 'seed', { op: 'post', id: 'rv:SEED-' + i + ':seed', type: 'rv', ref: 'SEED-' + i, name: n, open: 100, recv: 0, date: '2026-12-01' }));
call('bills', 'zzz', { op: 'put', type: 'inv', ref: 'INV-0090', name: '#71 Waiting On Another Phone', status: 'sent', total: '10', date: '2026-12-01', data: '{"v":1}' });
const tab = n => SS.ss1.getSheetByName(n).rows.slice(1), custRows = () => tab('CUSTOMERS').filter(r => !r[6]).map(r => r[1]), entry = ref => tab('ENTRIES').filter(r => r[4] === ref && !r[12])[0] || [], billRow = ref => tab('BILLS').filter(r => r[0] === ref)[0] || [];
const ORDERS = [{ id: 'o1', name: 'Khalid Benghazi', t: Date.now() - 3600e3, items: [{ no: '18634', pcs: 4, c: { 1: 4 }, card: 'c1' }], ticks: {} }];
const linkReqs = []; let nameReads = 0;
const srv = http.createServer((rq, rs) => { const u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); }
  const f = path.join(DIR, u === '/' ? 'memo.html' : u.slice(1)); if (!/costs?\.enc|costing|billlink/.test(u) && fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', u.endsWith('.html') ? 'text/html' : 'application/javascript'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [], alerts = []; let refuse = null, failPost = false, failNames = false, dropDraft = false;
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { alerts.push(d.message()); if (refuse && refuse.test(d.message())) d.dismiss(); else d.accept(); });
  await pg.route(/script\.google\.com/, async r => { const body = r.request().postData() || '{}'; let b = {}, q = {}; try { b = JSON.parse(body); q = JSON.parse(b.req || '{}'); } catch (e) {}
    const held = () => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'held back (test)' }) });
    if (b.job === 'cust' && ((q.op === 'post' && failPost) || (q.op === 'names' && failNames))) return held();       // the shop does not answer this one
    if (b.job === 'bills' && q.op === 'put' && dropDraft && (q.status || 'draft') === 'draft') return held();        // a draft that never reached the shop
    if (b.job === 'bills' || b.job === 'cust') { if (b.job === 'cust' && q.op === 'names') nameReads++; return r.fulfill({ contentType: 'application/json', body: relay.post(body) }); }      // the real relay.gs
    if (b.job === 'orders') { if (q.op === 'link') linkReqs.push(q); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, orders: ORDERS }) }); }
    if (b.job === 'live') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, cards }) });
    if (/ntfy/.test(q.op || '')) await new Promise(x => setTimeout(x, 1500));
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, customers: [], orders: [] }) }); });
  await pg.route(/ntfy\.sh|github/, r => r.abort());
  await pg.addInitScript(() => { window.navigator.canShare = () => false; });
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Muhammad'); localStorage.setItem('sj_dev', 'devM'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design:not([hidden])', { timeout: 15000 });
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  const hint = () => pg.$eval('#bcust', e => ({ t: e.textContent, use: [].map.call(e.querySelectorAll('[data-cuse]'), b => b.dataset.cuse) }));
  const newInv = async name => { await pg.evaluate(() => { const S = window.__sj, B = S.B(); B.inv = null; S.st({ '18634:1': { pcs: 4, sets: 0, all: false } }); S.setMode('inv'); }); await pg.waitForTimeout(500);
    await pg.fill('#bform input[data-k="name"]', name); await pg.waitForTimeout(2300); await pg.fill('#bform input[data-p="18634"]', '100'); await pg.waitForTimeout(500); };
  const inv = () => pg.evaluate(() => { const B = window.__sj.B(), d = B.inv; return { name: d.name, st: d.status, ref: d.ref, pdf: B.pdf ? B.pdf.name : '', box: (document.querySelector('#bform input[data-k="name"]') || {}).value }; });
  const green = async ms => { await pg.click('#dinc'); await pg.waitForTimeout(ms || 4500); return inv(); };
  await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(1500);

  // 1 - a really new name: the line under the name says which number he gets; the green button gives it
  await newInv('Khalid Benghazi');
  const h1 = await hint();
  ok('1 under the name: "New customer - gets the next number by itself: #72 Khalid Benghazi" (' + h1.t.slice(0, 72) + ')', /New customer — gets the next number by itself: #72 Khalid Benghazi/.test(h1.t) && !/Did you mean/.test(h1.t));
  let a0 = alerts.length; const r1 = await green(), e1 = entry(r1.ref);
  ok('1 in the customer list he is "#72 Khalid Benghazi": the next number after the list (#69) AND the saved bills (#71 on another phone\'s bill)', custRows().indexOf('#72 Khalid Benghazi') >= 0 && custRows().indexOf('Khalid Benghazi') < 0);
  ok('1 his statement line, the bill, the name box and the paper all carry it (' + [e1[2], r1.name, r1.box, r1.pdf].join(' | ') + ')', e1[1] === '#72 KHALID BENGHAZI' && e1[2] === '#72 Khalid Benghazi' && e1[3] === 'inv' && +e1[6] === 400 && r1.name === '#72 Khalid Benghazi' && r1.box === '#72 Khalid Benghazi' && /^INV-\d+-+72-Khalid-Benghazi\.pdf$/.test(r1.pdf));
  ok('1 the saved bill is green under the numbered name, under the number it was shared with', r1.st === 'included' && billRow(r1.ref)[2] === '#72 Khalid Benghazi' && billRow(r1.ref)[3] === 'included');
  ok('1 no "did you mean" question for a name that looks like nobody', !alerts.slice(a0).some(x => /NOT a customer yet/.test(x)));
  ok('1 his order, saved as "Khalid Benghazi" before he had a number, is linked to this bill', linkReqs.some(q => q.id === 'o1' && q.bill === r1.ref));

  // 2 - the list is read fresh at the button: a customer made on another phone a moment ago takes the number first
  await newInv('Salem Tripoli');
  call('cust', 'other', { op: 'post', id: 'rv:RV-9001:other', type: 'rv', ref: 'RV-9001', name: '#73 Made On Another Phone', open: 0, recv: 50, date: '2026-12-26' });
  const n0 = nameReads; await green();
  ok('2 the customer list is read again at the green button', nameReads > n0);
  ok('2 a number taken a moment ago on another phone is not given twice (#74, not #73)', custRows().indexOf('#74 Salem Tripoli') >= 0 && custRows().filter(n => /^#73 /.test(n)).length === 1);

  // 3 - the same letters as a customer, written another way: it IS that customer (this was skipped: nothing was asked, a second customer was made)
  await newInv('Ahmad al wasta (Libya)');
  const h3 = await hint();
  ok('3 "Ahmad al wasta (Libya)": Did you mean #55 AHMAD AL WASTA (LIBYA)? with a Use button', /Did you mean #55 AHMAD AL WASTA \(LIBYA\)/.test(h3.t) && h3.use.indexOf('#55 AHMAD AL WASTA (LIBYA)') >= 0);
  let c0 = tab('ENTRIES').length; a0 = alerts.length; const r3 = await green(3500);
  ok('3 the green button asks; OK = the bill is for #55 AHMAD AL WASTA (LIBYA), nothing sent yet, no second Ahmad in the list', alerts.slice(a0).some(x => /"Ahmad al wasta \(Libya\)" is NOT a customer yet/.test(x) && /#55 AHMAD AL WASTA \(LIBYA\)/.test(x)) && r3.name === '#55 AHMAD AL WASTA (LIBYA)' && tab('ENTRIES').length === c0 && custRows().filter(n => /ahmad/i.test(n)).length === 1);

  // 4 - "it really is a new customer": asked once, then he gets his own number
  await newInv('Abdullah Oman');
  a0 = alerts.length; refuse = /NOT a customer yet/; await green(); refuse = null;
  ok('4 Cancel on the question = a new customer with the next number (#75 Abdullah Oman), asked once', alerts.slice(a0).filter(x => /NOT a customer yet/.test(x)).length === 1 && custRows().indexOf('#75 Abdullah Oman') >= 0);

  // 5 - cash: "cash" is the Cash customer; the Cash customer gets no number
  await newInv('cash');
  ok('5 "cash": Did you mean Cash customer?', /Did you mean Cash customer/.test((await hint()).t));
  await newInv('Cash customer'); const r5 = await green(4000);
  ok('5 a bill for Cash customer stays "Cash customer"', entry(r5.ref)[2] === 'Cash customer' && custRows().filter(n => /cash/i.test(n)).length === 1);

  // 6 - an existing customer is not touched, numbered or not
  await newInv('#50 Matiullah Naif'); a0 = alerts.length; const r6 = await green(4000);
  ok('6 #50 Matiullah Naif stays as he is, no question', entry(r6.ref)[2] === '#50 Matiullah Naif' && !alerts.slice(a0).some(x => /NOT a customer/.test(x)));
  await newInv('Umasuhaib'); const r6b = await green(4000);
  ok('6 Umasuhaib (a customer made before, without a number) stays Umasuhaib', entry(r6b.ref)[2] === 'Umasuhaib' && custRows().filter(n => /umasuhaib/i.test(n)).length === 1);

  // 7 - a number typed by hand: free = it stays; another customer's = the next free one
  await newInv('#90 Zed Shop'); await green(4000);
  ok('7 "#90 Zed Shop" (nobody has 90) stays', custRows().indexOf('#90 Zed Shop') >= 0);
  await newInv('#69 Yusuf Shop'); await green();
  ok('7 "#69 Yusuf Shop" (69 is ABDULLAH NIZWA) gets the next free number instead (#91)', custRows().indexOf('#91 Yusuf Shop') >= 0 && custRows().filter(n => /^#69 /.test(n)).length === 1);

  // 8 - a receipt is where many customers start (Uma Ali oman: a receipt on 24 Dec, the bill a day later)
  await pg.evaluate(() => { document.querySelector('#mode button[data-m="rv"]').click(); }); await pg.waitForTimeout(700);
  await pg.fill('#bform input[data-k="name"]', 'Uma Salim Oman'); await pg.waitForTimeout(2300); await pg.fill('#bform input[data-k="amount"]', '500'); await pg.waitForTimeout(400);
  await pg.click('#dsend'); await pg.waitForTimeout(4500);
  const e8 = tab('ENTRIES').filter(r => r[3] === 'rv' && +r[7] === 500)[0] || [];
  ok('8 a receipt for a new name: numbered too (' + e8[2] + ')', e8[2] === '#92 Uma Salim Oman' && custRows().indexOf('#92 Uma Salim Oman') >= 0);

  // 9 - two names are the same customer with or without his number - never two different numbers; a name written without its # still matches, as always
  const k9 = await pg.evaluate(() => { const f = window.__sj.nmSame; if (!f) return []; return [f('#72 Khalid Benghazi', 'khalid benghazi'), f('#20 Muhammad', '#71 Muhammad'), f('#50 Matiullah naif', '#50 Matiullah Naif'), f('51 UNU TEXTILIES', '#51 UNU TEXTILIES'), f('Khalid', 'Khaled'), f('#70', ''), f('#72 Khalid', '#73 Salem')]; });
  ok('9 "#72 Khalid Benghazi" = "khalid benghazi" (his order from before the number is his); "#20 Muhammad" and "#71 Muhammad" are two men; "51 UNU TEXTILIES" = "#51 UNU TEXTILIES" (' + k9.join() + ')', k9.join() === 'true,false,true,true,false,false,false');
  // 10 - a draft another phone saved for a new name, opened here and pressed green: the number of the bill is settled BEFORE the paper goes out, and stays
  call('bills', 'devA', { op: 'put', type: 'inv', ref: 'INV-0200', name: 'Hamid Sebha', status: 'draft', total: '400', date: '2026-12-26', data: JSON.stringify({ v: 1, k: 'inv', d: { ref: 'INV-0200', date: '2026-12-26', name: 'Hamid Sebha', open: '0', note: '', vat: false, extras: [{ d: '', a: '' }], disc: '', paid: '', man: [], nophoto: false, cat: false }, state: { '18634:1': { sets: 0, all: false, pcs: 4 } }, prices: { '18634': 100 }, cards: { '18634': 'c1' } }) });
  await pg.evaluate(() => { window.__sj.B().inv = null; return window.__sj.bsOpen('INV-0200'); }); await pg.waitForTimeout(3500);
  a0 = alerts.length; const r10 = await green(5500), e10 = tab('ENTRIES').filter(r => /HAMID SEBHA/.test(r[1]) && !r[12]);
  ok('10 another phone\'s draft for a new name, pressed green here: one customer "#93 Hamid Sebha", one statement line, under the number on the paper (' + [r10.ref, r10.pdf, e10.map(r => r[4]).join('+')].join(' | ') + ')', custRows().filter(n => /hamid/i.test(n)).join() === '#93 Hamid Sebha' && e10.length === 1 && e10[0][4] === r10.ref && r10.pdf.indexOf(r10.ref + '-') === 0 && r10.st === 'included' && billRow(r10.ref)[3] === 'included' && billRow(r10.ref)[2] === '#93 Hamid Sebha');
  // 11 - the memo's own name box (the next bill / receipt of this visit takes its name from it) follows the new number
  await pg.evaluate(() => { document.getElementById('name').value = 'Faisal Zawia'; const S = window.__sj, B = S.B(); B.inv = null; S.st({ '18634:1': { pcs: 4, sets: 0, all: false } }); S.setMode('inv'); }); await pg.waitForTimeout(2800);
  await pg.fill('#bform input[data-p="18634"]', '100'); await pg.waitForTimeout(500);
  a0 = alerts.length; const r11 = await green(), box11 = await pg.$eval('#name', e => e.value);
  ok('11 the memo\'s name box follows the number: "Faisal Zawia" -> "' + box11 + '" (one customer, no question)', r11.name === '#94 Faisal Zawia' && box11 === '#94 Faisal Zawia' && custRows().filter(n => /faisal/i.test(n)).join() === '#94 Faisal Zawia' && !alerts.slice(a0).some(x => /NOT a customer/.test(x)));
  await pg.evaluate(() => { document.getElementById('name').value = 'Somebody Else'; const S = window.__sj, B = S.B(); B.inv = null; S.st({ '18634:1': { pcs: 4, sets: 0, all: false } }); S.setMode('inv'); }); await pg.waitForTimeout(500);
  await pg.fill('#bform input[data-k="name"]', 'Jamal Misrata'); await pg.waitForTimeout(2300); await pg.fill('#bform input[data-p="18634"]', '100'); await pg.waitForTimeout(500);
  const r11b = await green(), box11b = await pg.$eval('#name', e => e.value);
  ok('11 a name box that holds ANOTHER name is left alone ("' + box11b + '", the bill is ' + r11b.name + ')', box11b === 'Somebody Else' && r11b.name === '#95 Jamal Misrata');
  // 12 - two phones, two new customers in the same minute: the number on another phone's bill that is NOT sent yet counts (this phone never listed that bill)
  call('bills', 'devB', { op: 'put', type: 'inv', ref: 'INV-0300', name: '#96 Rashid Tobruk', status: 'draft', total: '0', date: '2026-12-26', data: '{"v":1}' });
  call('bills', 'devB', { op: 'put', type: 'inv', ref: 'INV-0301', name: '#45678 A Number Typed Wrong', status: 'draft', total: '0', date: '2026-12-26', data: '{"v":1}' });   // never the start of a new series
  await newInv('Nuri Derna'); const r12 = await green();
  ok('12 another phone holds "#96 Rashid Tobruk" on a bill it has not sent: the new customer here is ' + r12.name, r12.name === '#97 Nuri Derna' && custRows().indexOf('#97 Nuri Derna') >= 0 && !custRows().some(n => /^#96 /.test(n)));
  // 13 - the shop holds the new number from the moment it is given (as this bill's draft), also when the person stops at the last question
  refuse = /^Include /; await newInv('Omar Zliten'); const r13 = await green(), b13 = billRow(r13.ref);
  ok('13 stopped at "Include ...?": nothing sent, but the shop already has the bill as a draft for ' + b13[2], r13.st !== 'included' && r13.name === '#98 Omar Zliten' && b13[2] === '#98 Omar Zliten' && b13[3] === 'draft' && !custRows().some(n => /omar/i.test(n)) && !tab('ENTRIES').some(r => /OMAR ZLITEN/.test(r[1])));
  refuse = null; const r13b = await green();
  ok('13 pressed again: he keeps that number (' + r13b.name + '), one customer', r13b.name === '#98 Omar Zliten' && r13b.st === 'included' && custRows().filter(n => /omar/i.test(n)).join() === '#98 Omar Zliten');
  // 14 - the bill still says "not a customer" (looked up a while ago), but the exact name became a customer meanwhile: never a second one
  await newInv('Zubair Ajdabiya');
  call('cust', 'devB', { op: 'post', id: 'rv:RV-9001:devB', type: 'rv', ref: 'RV-9001', name: 'Zubair Ajdabiya', open: 250, recv: 0, date: '2026-12-26' });
  a0 = alerts.length; const c14 = tab('ENTRIES').length, r14 = await green(3500);
  ok('14 an old look-up: the green button stops and says he is a customer already, nothing is sent', alerts.slice(a0).some(x => /Zubair Ajdabiya is a customer already/.test(x)) && r14.st !== 'included' && tab('ENTRIES').length === c14 && r14.name === 'Zubair Ajdabiya');
  await pg.waitForTimeout(1500); const r14b = await green(), z14 = custRows().filter(n => /zubair/i.test(n));
  ok('14 pressed again: the bill goes on HIS statement - one Zubair, no new number (' + z14.join(' + ') + ')', z14.join() === 'Zubair Ajdabiya' && r14b.st === 'included' && entry(r14b.ref)[1] === 'ZUBAIR AJDABIYA');
  // 15 - a receipt for a new name whose statement line could not be posted at once; it arrives later by itself; Send pressed again must not give him a second number
  await pg.evaluate(() => { document.querySelector('#mode button[data-m="rv"]').click(); }); await pg.waitForTimeout(700);
  await pg.fill('#bform input[data-k="name"]', 'Bashir Ghat'); await pg.waitForTimeout(2300); await pg.fill('#bform input[data-k="amount"]', '300'); await pg.waitForTimeout(400);
  failPost = true; await pg.click('#dsend'); await pg.waitForTimeout(4500);
  const n15 = await pg.evaluate(() => window.__sj.B().rv.name), none15 = custRows().filter(n => /bashir/i.test(n)).length;
  failPost = false; await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(4500);   // the app comes to the front: lines kept on the phone are sent again
  const had15 = custRows().filter(n => /bashir/i.test(n)).join();
  await pg.click('#dsend'); await pg.waitForTimeout(4500);
  const b15 = custRows().filter(n => /bashir/i.test(n)), e15 = tab('ENTRIES').filter(r => /BASHIR/.test(r[1]) && !r[12]);
  ok('15 a receipt whose line arrived late, sent again: still ' + n15 + ' alone (' + b15.join(' + ') + '), one line of 300', /^#\d+ Bashir Ghat$/.test(n15) && none15 === 0 && had15 === n15 && b15.join() === n15 && e15.length === 1 && +e15[0][7] === 300);
  // 16 - a new customer's first receipt on a phone whose number is behind the shop's: the shop gives the next number BEFORE the name is saved (as it always did)
  call('bills', 'devZ', { op: 'put', type: 'rv', ref: 'RV-0500', name: '#50 Matiullah Naif', status: 'sent', total: '10', date: '2026-12-26', data: '{"v":1}' });
  dropDraft = true; await pg.evaluate(() => { document.querySelector('#mode button[data-m="inv"]').click(); document.querySelector('#mode button[data-m="rv"]').click(); }); await pg.waitForTimeout(700);
  await pg.fill('#bform input[data-k="name"]', 'Tariq Sirte'); await pg.waitForTimeout(2300); await pg.fill('#bform input[data-k="amount"]', '200'); await pg.waitForTimeout(400);
  const ref16 = await pg.evaluate(() => window.__sj.B().rv.ref); dropDraft = false;
  await pg.click('#dsend'); await pg.waitForTimeout(5500);
  const e16 = tab('ENTRIES').filter(r => /TARIQ SIRTE/.test(r[1]) && !r[12])[0] || [];
  ok('16 his first receipt was ' + ref16 + ' on this phone while the shop is at RV-0500: it goes out as ' + e16[4] + ' for ' + e16[2], ref16 !== 'RV-0501' && e16[4] === 'RV-0501' && /^#\d+ Tariq Sirte$/.test(e16[2] || '') && billRow('RV-0501')[2] === e16[2] && billRow('RV-0501')[3] === 'sent');
  // 17 - the shop cannot give its customer list at that moment: the bill goes as before, without a number (never a guessed one)
  await newInv('Wael Sabha'); failNames = true; const r17 = await green(7000); failNames = false;
  ok('17 no customer list from the shop just then: "' + r17.name + '" goes through without a number, as before', r17.name === 'Wael Sabha' && r17.st === 'included' && custRows().indexOf('Wael Sabha') >= 0);
  ok('no number is in the customer list twice (' + custRows().filter(n => /^#/.test(n)).length + ' numbered customers)', (() => { const s = {}; return custRows().every(n => { const m = /^#(\d+)/.exec(n); if (!m) return true; if (s[m[1]]) return false; s[m[1]] = 1; return true; }); })());
  ok('no page errors', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
