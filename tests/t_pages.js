// Customer pages, their codes and the bill's own link (26 Dec 2026, Abbas: "any bill that has been pressed green, you should directly make his page on
// the background with his code generated in the SJ app for us", "every time my guy presses green for a new customer ... give him the codes for us to
// know", "mention all the codes somewhere in the vault of SJ app"). The real relay.gs with a fake customer book: what stands in the tab PAGES, what a
// staff phone / the owner / the PC / a customer's phone (no password) is answered. Node only.
const path = require('path'), crypto = require('crypto');
const F = require(path.join(__dirname, '..', 'tools', 'test', 'fakes'));
const PW = 'shop-test-pw', OWN = 'o'.repeat(40);
const W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW, SLACK_BOT_TOKEN: 'xoxb-t' });
function fakeSS(){ const sheets = {}; const mk = name => { const rows = []; let hidden = false; const sh = { rows, isHidden: () => hidden, hideSheet: () => { hidden = true; return sh; }, getName: () => name, setName: n => { name = n; return sh; }, appendRow: r => { rows.push(r.map(x => String(x == null ? '' : x))); return sh; }, setFrozenRows: () => sh, clearContents: () => { rows.length = 0; return sh; },
    getRange: (a, b, c, d) => { if (typeof a === 'string') return { setNumberFormat: () => {} }; const r0 = a - 1, c0 = b - 1; return { setValue: v => { rows[r0][c0] = String(v); }, setValues: vs => { vs.forEach((vr, i) => { rows[r0 + i] = rows[r0 + i] || []; vr.forEach((v, j) => { rows[r0 + i][c0 + j] = String(v == null ? '' : v); }); }); }, setNumberFormat: () => {},
      getDisplayValues: () => { const o = []; for (let i = 0; i < (c || 1); i++) { const r = rows[r0 + i] || [], x = []; for (let j = 0; j < (d || 1); j++) x.push(r[c0 + j] == null ? '' : String(r[c0 + j])); o.push(x); } return o; } }; },
    getDataRange: () => ({ getDisplayValues: () => rows.map(r => r.slice()) }), getLastRow: () => rows.length }; return sh; };
  const ss = { getId: () => 'ss1', getName: () => 'fake', getUrl: () => 'http://x', getSheets: () => Object.values(sheets), getSheetByName: n => Object.values(sheets).find(x => x.getName() === n) || null, insertSheet: n => (sheets[n] = mk(n)) }; sheets.Sheet1 = mk('Sheet1'); return ss; }
const SS = {}; relay.ctx.SpreadsheetApp = { flush: () => {}, openById: id => SS[id], create: nm => { const ss = fakeSS(); if (/BACKUP/.test(String(nm))) { ss.getId = () => 'bk1'; SS.bk1 = ss; } else SS.ss1 = ss; return ss; } };
const call = (job, o, dev) => { const req = JSON.stringify(Object.assign({ t: Date.now(), dev: dev || 'devM', by: 'Muhammad' }, o)); return JSON.parse(relay.post(JSON.stringify({ job, req, sig: crypto.createHmac('sha256', PW).update(req).digest('hex') }))); };
const open = b => JSON.parse(relay.post(JSON.stringify({ job: 'mybill', b })));          // a customer's phone: no password, nothing signed
const tab = n => { const s = SS.ss1.getSheetByName(n); return s ? s.rows.slice(1) : null; };
const out = []; const ok = (n, v) => out.push([n, !!v]);
const BILL = (ref, name, extra) => JSON.stringify(Object.assign({ v: 1, k: 'inv', d: Object.assign({ ref, date: '2026-12-05', name, open: '143481', cust: { found: true, name, bal: 143481 }, vat: false, extras: [{ d: '', a: '' }], disc: '', paid: '', status: 'included',
  sold: [{ no: '71536', card: 'c1', c: 1, pcs: 8, rate: 70, ph: '6b2c083d61588d76f6acacff' }, { no: '87053', card: 'c2', c: 1, pcs: 12, rate: 75, ph: 'zz' }] }, (extra || {}).d || {}),
  lines: [{ no: '71536', desc: 'SJ-71536', sub: 'C1 8 pcs', qty: 8, rate: 70, amount: 560 }, { no: '87053', desc: 'SJ-87053', sub: 'C1 12 pcs', qty: 12, rate: 75, amount: 900 }], total: (extra || {}).total || 1460, name, date: '2026-12-05' }));
const put = (ref, name, status, type, extra) => call('bills', { op: 'put', type: type || 'inv', ref, name, status, total: '1460', date: '2026-12-05', data: BILL(ref, name, extra) });

// the shop: numbered customers, one made by the app without a number, the cash customer
['#50 Matiullah Naif', '#55 AHMAD AL WASTA (LIBYA)', '#56 NASIR (LIBYA)', 'Umasuhaib', 'Cash customer', '#20 Muhammad', '#71 Muhammad'].forEach((n, i) => call('cust', { op: 'post', id: 'rv:SEED-' + i + ':seed', type: 'rv', ref: 'SEED-' + i, name: n, open: 100, recv: 0, date: '2026-12-01' }));
put('INV-0094', 'Umasuhaib', 'included'); put('INV-0121', '#55 AHMAD AL WASTA (LIBYA)', 'included'); put('INV-0130', '#50 Matiullah Naif', 'draft'); put('INV-0131', 'Cash customer', 'included'); put('RV-0106', 'Umasuhaib', 'sent', 'rv');

// 1 - the letters of a bill's link come with its confirmed number, the same every time, another bill = other letters
const n1 = call('bills', { op: 'next', type: 'inv', ref: 'INV-0140', name: 'X', date: '2026-12-26' }), n1b = call('bills', { op: 'next', type: 'inv', ref: 'INV-0140', name: 'X', date: '2026-12-26' }), n2 = call('bills', { op: 'next', type: 'inv', ref: 'INV-0141', name: 'X', date: '2026-12-26' }), n3 = call('bills', { op: 'next', type: 'rv', ref: 'RV-0200', name: 'X', date: '2026-12-26' });
ok('1 a confirmed invoice number comes with 12 letters for its link (' + n1.lk + ')', n1.ok && /^[A-Za-z0-9]{12}$/.test(n1.lk) && !/[0O1lI]/.test(n1.lk));
ok('1 the same bill number always has the same letters; another number has other letters; a receipt has none', n1b.lk === n1.lk && n2.lk !== n1.lk && /^[A-Za-z0-9]{12}$/.test(n2.lk) && n3.lk === '');
ok('1 the key the letters are made with stays in the script (made once, 64 hex)', /^[0-9a-f]{64}$/.test(relay.P.BL_KEY || '') && JSON.stringify(n1).indexOf(relay.P.BL_KEY) < 0);

// 2 - before the PC has sent the pages it made earlier, nothing is made here: a customer who holds a code is never given a second one
const p0 = call('cust', { op: 'page', name: '#55 AHMAD AL WASTA (LIBYA)', ref: 'INV-0121', make: 1 });
ok('2 not seeded: "wait", no code, no PAGES tab - but the letters of the bill are given', p0.ok && p0.wait === true && !p0.pin && tab('PAGES') === null && /^[A-Za-z0-9]{12}$/.test(p0.lk));
ok('2 the owner\'s list and the PC\'s list are refused to a phone without the owner proof', call('cust', { op: 'pages' }).ok === false && call('cust', { op: 'pageput', rows: [] }).ok === false && tab('PAGES') === null);

// 3 - the PC sends the pages it has (owner proof): they stand as they are; a name that is no customer is left out
const seed = call('cust', { op: 'pageput', chk: OWN, rows: [{ name: '#55 AHMAD AL WASTA (LIBYA)', t: 'tokAhmad00001', pin: '4729', file: 'my-ahmad-al-wasta-libya-r8dp.html', made: '2026-11-28T10:00:00.000Z' }, { name: 'NASIR (LIBYA)', t: 'tokNasir00001', pin: '0815', file: '' },
  { name: 'Nobody Known', t: 'tokNobody0001', pin: '5555' }, { name: '#50 Matiullah Naif', t: 'bad', pin: '1111' }] });
const PG = () => tab('PAGES') || [];
ok('3 two pages came in with their own address and code, the unknown name and the broken line were left out (' + JSON.stringify(seed.skipped) + ')', seed.ok && PG().length === 2 && PG()[0].slice(0, 5).join('|') === '#55 AHMAD AL WASTA (LIBYA)|#55 AHMAD AL WASTA (LIBYA)|tokAhmad00001|4729|my-ahmad-al-wasta-libya-r8dp.html' && seed.skipped.length === 2);
ok('3 "NASIR (LIBYA)" from the PC is the customer "#56 NASIR (LIBYA)": his line carries the book\'s name, the code keeps its first 0', PG()[1][0] === '#56 NASIR (LIBYA)' && PG()[1][1] === '#56 NASIR (LIBYA)' && PG()[1][3] === '0815');
ok('3 the tab is hidden, and the answer is the whole list for the PC', SS.ss1.getSheetByName('PAGES').isHidden() && seed.rows.length === 2 && seed.rows[1].pin === '0815' && !!relay.P.PG_SEED);

// 4 - the green button for a customer without a page: his address and code are made here, once
const a1 = call('cust', { op: 'page', name: '#50 Matiullah Naif', ref: 'INV-0130', make: 1 }), a2 = call('cust', { op: 'page', name: '#50 Matiullah Naif', make: 1 }, 'devOther'), a3 = call('cust', { op: 'page', name: '#50 matiullah  naif' });
ok('4 a new code: 4 numbers, not an easy one, said to be new (' + (a1.pin ? 'made' : 'none') + ')', a1.ok && a1.made === true && /^\d{4}$/.test(a1.pin) && ['0000', '1111', '1234', '4321', '9999', '4729', '0815'].indexOf(a1.pin) < 0 && PG().length === 3 && PG()[2][0] === '#50 MATIULLAH NAIF' && /^[A-Za-z0-9]{14}$/.test(PG()[2][2]));
ok('4 asked again (another phone, the name typed another way): the same code, nothing made twice', a2.pin === a1.pin && !a2.made && a3.pin === a1.pin && PG().length === 3);
ok('4 a staff phone is told the code but not the page\'s address; the owner phone gets the link too', a1.t === undefined && a1.link === undefined && call('cust', { op: 'page', name: '#50 Matiullah Naif', chk: OWN }).link === 'https://abbas911-prog.github.io/sj-designs/my.html?c=' + PG()[2][2]);
ok('4 an existing page keeps the code the customer holds', call('cust', { op: 'page', name: '#55 AHMAD AL WASTA (LIBYA)', make: 1 }).pin === '4729' && PG().length === 3);

// 5 - cash, a name that is no customer, a name that fits two customers
const c1 = call('cust', { op: 'page', name: 'Cash customer', make: 1 }), c2 = call('cust', { op: 'page', name: 'Somebody New', make: 1 }), c3 = call('cust', { op: 'page', name: 'Muhammad', make: 1 });
ok('5 the cash customer has no page and no code; a name that is not a customer yet gets nothing; "Muhammad" fits #20 and #71, so nobody', c1.cash === true && !c1.pin && c2.none === true && !c2.pin && c3.none === true && PG().length === 3);

// 6 - a bill written before he had his number is still his; when he gets the number the list follows
const u1 = call('cust', { op: 'page', name: 'Umasuhaib', ref: 'INV-0094', make: 1 });
SS.ss1.getSheetByName('CUSTOMERS').rows.forEach(r => { if (r[0] === 'UMASUHAIB') { r[0] = '#70 UMASUHAIB'; r[1] = '#70 Umasuhaib'; } });          // Abbas gives her the number
const u2 = call('cust', { op: 'page', name: 'Umasuhaib' }), u3 = call('cust', { op: 'page', name: '#70 Umasuhaib', make: 1 });
ok('6 "Umasuhaib" (the old bill) and "#70 Umasuhaib" are one customer: one line, one code', u1.made === true && u2.pin === u1.pin && u3.pin === u1.pin && !u3.made && PG().length === 4);
ok('6 her line in the list now carries her number', PG()[3][0] === '#70 UMASUHAIB' && PG()[3][1] === '#70 Umasuhaib');

// 7 - the owner's list (the vault of the SJ app)
const L7 = call('cust', { op: 'pages', chk: OWN });
ok('7 every customer with a page, his code and his link (' + (L7.list || []).length + ')', L7.ok && L7.list.length === 4 && L7.list.some(x => x.name === '#55 AHMAD AL WASTA (LIBYA)' && x.code === '4729' && x.link === 'https://abbas911-prog.github.io/sj-designs/my-ahmad-al-wasta-libya-r8dp.html') && L7.list.some(x => x.name === '#70 Umasuhaib' && x.code === u1.pin));

// 8 - the PC again: a line that is here stays; a new file name comes in; a new code only with setpin; another address only with force
const tU = PG()[3][2];
const s2 = call('cust', { op: 'pageput', chk: OWN, rows: [{ name: '#55 AHMAD AL WASTA (LIBYA)', t: 'tokAhmad00001', pin: '9000' }, { name: 'Umasuhaib', t: tU, pin: u1.pin, file: 'my-umasuhaib-abcd.html' }, { name: '#50 Matiullah Naif', t: 'tokMatiOLD001', pin: '7777' }] });
ok('8 Ahmad keeps 4729 (the PC said 9000 without setpin), Umasuhaib\'s file name came in, Matiullah keeps the address made here', s2.ok && PG()[0][3] === '4729' && PG()[3][4] === 'my-umasuhaib-abcd.html' && PG()[2][2] !== 'tokMatiOLD001' && PG()[2][3] === a1.pin && PG().length === 4);
const s3 = call('cust', { op: 'pageput', chk: OWN, rows: [{ name: '#55 AHMAD AL WASTA (LIBYA)', t: 'tokAhmad00001', pin: '9000', setpin: 1 }, { name: '#50 Matiullah Naif', t: 'tokMatiOLD001', pin: '7777', force: 1, file: 'my-matiullah-naif-h6wx.html' }] });
ok('8 setpin changes the code; force brings in the address of a page the customer already has, the code that was shown here stays', s3.ok && PG()[0][3] === '9000' && PG()[2][2] === 'tokMatiOLD001' && PG()[2][4] === 'my-matiullah-naif-h6wx.html' && PG()[2][3] === a1.pin);

// 9 - a customer taps the link on his bill (no password)
relay.ctx.catHtml = (t, p, P) => t === tU ? '<html>PAGE OF ' + t + '</html>' : null;       // Jarvis's own file on the relay (TRACK20NOV), which keeps the pages
const lk94 = u1.lk, o1 = open('INV-0094.' + lk94);
ok('9 her green bill opens: the bill as on her paper and her page (' + JSON.stringify(o1.bill || {}).slice(0, 70) + ')', o1.ok && o1.bill.ref === 'INV-0094' && o1.bill.pcs === 20 && o1.bill.total === 1460 && o1.bill.l.length === 2 && o1.bill.l[0].n === 'SJ-71536' && o1.bill.l[0].q === 8 && o1.bill.l[0].r === 70 && o1.bill.l[0].ph === '6b2c083d61588d76f6acacff' && o1.bill.l[1].ph === '' && o1.page === '<html>PAGE OF ' + tU + '</html>' && o1.who === 'Umasuhaib');
ok('9 nothing of her balance travels with it (the old balance 143481 is in the saved bill)', JSON.stringify(o1).indexOf('143481') < 0 && JSON.stringify(o1).indexOf(u1.pin) < 0 && !('open' in o1.bill) && !('bal' in o1.bill));
const wrong = lk94.slice(0, 11) + (lk94[11] === 'A' ? 'B' : 'A');
ok('9 wrong letters, the letters of another bill, a missing bill: nothing', open('INV-0094.' + wrong).ok === false && open('INV-0094.' + call('cust', { op: 'page', ref: 'INV-0121' }).lk).ok === false && open('INV-0999.' + call('cust', { op: 'page', ref: 'INV-0999' }).lk).ok === false && open('INV-0094').ok === false && open('').ok === false && open({ a: 1 }).ok === false);
ok('9 a draft invoice and a receipt open nothing, even with their own letters', open('INV-0130.' + a1.lk).ok === false && open('RV-0106.abcdefghjkmn').ok === false);
const oc = open('INV-0131.' + call('cust', { op: 'page', ref: 'INV-0131' }).lk), oa = open('INV-0121.' + p0.lk);
ok('9 a cash bill opens as the bill alone (no page, no name); a customer whose page is not on the relay yet gets his bill alone', oc.ok && oc.page === '' && oc.who === '' && oc.bill.total === 1460 && oa.ok && oa.page === '' && oa.who === 'AHMAD AL WASTA (LIBYA)');
call('bills', { op: 'del', ref: 'INV-0094' });
ok('9 a deleted bill stops opening', open('INV-0094.' + lk94).ok === false);

// 10 - discount, an extra line and VAT show only when they add up to the total on the paper
put('INV-0150', '#55 AHMAD AL WASTA (LIBYA)', 'included', 'inv', { d: { disc: '60', extras: [{ d: 'Cargo', a: '100' }], vat: true }, total: 1575 }); put('INV-0151', '#55 AHMAD AL WASTA (LIBYA)', 'included', 'inv', { d: { disc: '60' }, total: 1460 });
const v1 = open('INV-0150.' + call('cust', { op: 'page', ref: 'INV-0150' }).lk).bill, v2 = open('INV-0151.' + call('cust', { op: 'page', ref: 'INV-0151' }).lk).bill;
ok('10 1460 + 100 cargo - 60 discount + 5% = 1575: the small lines are shown; a bill whose lines do not add up shows only its total', v1.sub === 1460 && v1.ds === 60 && v1.vat === 75 && v1.x[0][0] === 'Cargo' && v1.total === 1575 && v2.total === 1460 && v2.ds === undefined && v2.sub === undefined);

// 10b - "Paid" only when the whole bill was paid with it
put('INV-0152', '#55 AHMAD AL WASTA (LIBYA)', 'included', 'inv', { d: { paid: '1460' } }); put('INV-0153', '#55 AHMAD AL WASTA (LIBYA)', 'included', 'inv', { d: { paid: '1000' } });
ok('10b paid 1460 of 1460 = Paid; paid 1000 of 1460 = no mark; nothing paid = no mark', open('INV-0152.' + call('cust', { op: 'page', ref: 'INV-0152' }).lk).bill.pd === 1 && open('INV-0153.' + call('cust', { op: 'page', ref: 'INV-0153' }).lk).bill.pd === undefined && v2.pd === undefined && o1.bill.pd === undefined);

// 11 - many opens in one minute are slowed down (the relay's daily allowance is not for strangers)
let busy = 0; for (let i = 0; i < 260; i++) { const r = open('INV-0121.' + p0.lk); if (r.busy) busy++; }
ok('11 more than 240 opens in a minute: the rest are told to wait (' + busy + ')', busy > 0 && busy < 40);

const bad = out.filter(x => !x[1]); out.forEach(x => console.log((x[1] ? 'PASS  ' : 'FAIL  ') + x[0])); console.log(bad.length ? bad.length + ' FAILED' : 'all ' + out.length + ' passed'); process.exit(bad.length ? 1 : 0);
