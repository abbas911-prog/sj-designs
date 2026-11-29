// Accounts sheet (29 Nov 2026, Abbas: "when we press green it is written off from the stock in Google Sheets; a return puts it back").
// Real relay.gs + a fake Google Sheet: a bill saved as included writes one line per design into "SJ Stock moves" (out, with the cost of the
// stock tab), saved again = still once, Undo / delete takes the lines away, a return writes them as IN, a draft writes nothing, a design
// that is not in the stock list is still written and marked, "81016-2" (2nd card) counts on SJ-81016, and a broken sheet never stops the save.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const F = require('../tools/test/fakes');
const PW = 'shop-test-pw', W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW, CUST_SHEET: 'cust1' });
function sheet(rows, name){ const sh = { rows, name, getName: () => sh.name, getDataRange: () => ({ getDisplayValues: () => { const w = Math.max(0, ...rows.map(r => r.length)); return rows.map(r => { const y = r.map(v => v == null ? '' : String(v)); while (y.length < w) y.push(''); return y; }); }, getValues: () => rows.map(r => r.slice()) }), getLastRow: () => rows.length,
  appendRow: r => { rows.push(r.slice()); }, deleteRow: n => { rows.splice(n - 1, 1); }, setFrozenRows: () => {}, setName: n => { sh.name = n; return sh; },
  getRange: (r, c, h, w) => { if (typeof r === 'string') return { setNumberFormat: () => {} }; return { setValues: v => { v.forEach((y, i) => { const row = rows[r - 1 + i] || (rows[r - 1 + i] = []); y.forEach((val, k) => { row[c - 1 + k] = val; }); }); }, setValue: v => { while (rows.length < r) rows.push([]); rows[r - 1][c - 1] = v; }, setNumberFormat: () => {}, getDisplayValues: () => rows.slice(r - 1, r - 1 + (h || 1)).map(y => y.slice(c - 1, c - 1 + (w || 1)).map(String)), getValues: () => rows.slice(r - 1, r - 1 + (h || 1)).map(y => y.slice(c - 1, c - 1 + (w || 1))) }; } }; return sh; }
function book(list){ const tabs = list.slice(); return { getSheetByName: n => tabs.filter(s => s.name === n)[0] || null, insertSheet: n => { const s = sheet([], n); tabs.push(s); return s; }, getSheets: () => tabs, getId: () => 'cust1', getUrl: () => 'u' }; }
const MOVES = [['Date', 'Design', 'In (pcs)', 'Out (pcs)', 'Cost per pc', 'Bill / ref']];
const ACCT = book([sheet(MOVES, 'SJ Stock moves'), sheet([['title'], ['TOTAL', 100], [], ['Design', 'Opening pcs', 'Cost per pc'], ['SJ-41862', 40, 96.5], ['SJ-81016', 20, 60], ['SJ-75308-B', 10, 55]], 'SJ Stock')]);
let CUST = null, acctBroken = false;
const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'relay.gs'), 'utf8'), ACCT_ID = (src.match(/var ACCT_ID = '([^']+)'/) || [])[1];
relay.ctx.SpreadsheetApp = { openById: id => { if (id === ACCT_ID) { if (acctBroken) throw new Error('no access'); return ACCT; } if (id === 'cust1' && CUST) return CUST; throw new Error('none'); }, create: nm => /BACKUP/.test(String(nm)) ? Object.assign(book([sheet([], 'Sheet1')]), { getId: () => 'bk' }) : (CUST = book([sheet([], 'Sheet1')])) };
function call(job, req){ const r = JSON.stringify(Object.assign({ t: Date.now() }, req)); const sig = crypto.createHmac('sha256', PW).update(r).digest('hex');
  return JSON.parse(relay.post(JSON.stringify({ job, req: r, sig }))); }
const out = []; const ok = (n, v) => out.push([n, !!v]);
const inv = (status, sold, extra) => call('bills', Object.assign({ op: 'put', ref: 'INV-0900', type: 'inv', name: '#50 Matiullah', status, total: '1,000.00', date: '2026-11-29', by: 'Muhammad', dev: 'aaa', data: JSON.stringify({ v: 1, k: 'inv', d: { ref: 'INV-0900', sold } }) }, extra || {}));
const SOLD = [{ no: '41862', c: 2, pcs: 4, rate: 170 }, { no: '41862', c: 7, pcs: 4, rate: 170 }, { no: '81016-2', c: 3, pcs: 3, rate: 105 }, { no: '75308-B', c: 1, pcs: 2, rate: 90 }, { no: '99999', c: 1, pcs: 5, rate: 50 }];
const lines = ref => MOVES.slice(1).filter(r => r[5] === ref);
let j = inv('draft', SOLD);
ok('a draft bill writes nothing (' + JSON.stringify(j).slice(0, 80) + ')', j.ok && lines('INV-0900').length === 0);
j = inv('included', SOLD); let L = lines('INV-0900');
ok('green: one OUT line per design (' + L.map(r => r[1] + ' ' + r[3]).join(', ') + ')', j.ok && L.length === 4 && L[0][1] === 'SJ-41862' && L[0][3] === 8 && L[0][2] === '');
ok('the line carries the stock tab\'s cost, the bill, the customer and the selling price', L[0][4] === 96.5 && L[0][5] === 'INV-0900' && /Matiullah/.test(L[0][7]) && L[0][10] === 170 && /C2 4 C7 4/.test(L[0][11]));
ok('"81016-2" (the 2nd READY card) counts on SJ-81016; "75308-B" stays its own design', L[1][1] === 'SJ-81016' && L[1][4] === 60 && L[2][1] === 'SJ-75308-B' && L[2][4] === 55);
ok('a design that is not in the stock list is still written, marked, without a cost', L[3][1] === 'SJ-99999' && L[3][3] === 5 && L[3][4] === '' && /NOT IN THE STOCK LIST/.test(L[3][6]));
inv('included', SOLD); inv('included', SOLD);
ok('the same bill saved three times is there ONCE', lines('INV-0900').length === 4);
call('bills', { op: 'put', ref: 'INV-0901', type: 'inv', name: 'Nasir', status: 'included', total: '1', date: '2026-11-29', by: 'M', dev: 'aaa', data: JSON.stringify({ d: { sold: [{ no: '41862', c: 1, pcs: 1, rate: 170 }] } }) });
inv('draft', SOLD, { force: 1 });
ok('Undo (the bill goes back to a draft): its lines are taken away, another bill\'s stay', lines('INV-0900').length === 0 && lines('INV-0901').length === 1);
inv('included', SOLD); call('bills', { op: 'del', ref: 'INV-0900' });
ok('a deleted bill leaves no lines', lines('INV-0900').length === 0);
j = call('bills', { op: 'put', ref: 'RET-0900', type: 'rn', name: 'Nasir', status: 'included', total: '340', date: '2026-11-29', by: 'M', dev: 'aaa', data: JSON.stringify({ d: { done: { items: [{ no: '41862', c: '2', pcs: '2', rate: '170' }] }, items: [{ no: '41862', c: '2', pcs: '9', rate: '170' }] } }) });
L = lines('RET-0900');
ok('a return bill writes what it shared as IN (' + JSON.stringify(L[0] && L[0].slice(1, 7)) + ')', j.ok && L.length === 1 && L[0][2] === 2 && L[0][3] === '' && L[0][6] === 'return');
call('bills', { op: 'put', ref: 'RV-0900', type: 'rv', name: 'Nasir', status: 'sent', total: '100', date: '2026-11-29', by: 'M', dev: 'aaa', data: '{"d":{}}' });
ok('a receipt writes no stock line', lines('RV-0900').length === 0);
inv('included', SOLD); call('cust', { op: 'post', dev: 'aaa', by: 'Muhammad', name: 'Matiullah', id: 'inv:INV-0900:aaa', type: 'inv', ref: 'INV-0900', sale: 1000, date: '2026-11-29' });
j = call('cust', { op: 'void', dev: 'aaa', by: 'Muhammad', name: 'Matiullah', id: 'inv:INV-0900:aaa' });
ok('Undo on a green invoice (its statement line is taken back): the stock lines go too (' + JSON.stringify(j).slice(0, 60) + ')', j.ok && lines('INV-0900').length === 0 && lines('INV-0901').length === 1);
// ---- 50-50 by itself: SJ sells to SM at the middle price; a return goes back on the bill it came from
const FF = () => (ACCT.getSheetByName('SJ-SM 50-50') || { rows: [] }).rows, ffOf = ref => FF().slice(1).filter(r => r[1] === ref);
const bill = (ref, type, name, body) => call('bills', { op: 'put', ref, type, name, status: 'included', total: '1', date: '2026-11-29', by: 'Muhammad', dev: 'aaa', data: JSON.stringify({ d: body }) });
bill('INV-0910', 'inv', 'Customer A', { sold: [{ no: '41862', c: 1, pcs: 4, rate: 100 }, { no: '99999', c: 1, pcs: 1, rate: 50 }, { no: '81016', c: 1, pcs: 2, rate: 0 }] });
bill('INV-0911', 'inv', 'Customer B', { sold: [{ no: '41862', c: 2, pcs: 4, rate: 110 }] });
let A = ffOf('INV-0910'), Bq = ffOf('INV-0911');
ok('green writes one 50-50 row per design: bill, customer, pieces, cost, selling price (' + JSON.stringify(A[0] && A[0].slice(1, 8)) + ')', A.length === 3 && A[0][2] === 'sale' && A[0][3] === 'Customer A' && A[0][4] === 'SJ-41862' && A[0][5] === 4 && A[0][6] === 96.5 && A[0][7] === 100);
const rowNo = FF().indexOf(A[0]) + 1;
ok('the middle price, both sales and both profits are formulas of THAT row (a corrected cost recalculates it)', A[0][8] === '=IF(OR(G' + rowNo + '="",H' + rowNo + '=""),"",ROUND((G' + rowNo + '+H' + rowNo + ')/2,2))' && A[0][9] === '=IF(I' + rowNo + '="","",F' + rowNo + '*I' + rowNo + ')' && /^=IF\(OR\(J/.test(A[0][12]) && /K\d+-J\d+/.test(A[0][13]));
ok('a design with no cost is still written, cost left empty for Abbas; no price is written as 0', A[1][4] === 'SJ-99999' && A[1][6] === '' && A[2][7] === 0 && /NEEDS COST/.test(A[1][14]) && /NO PRICE/.test(A[2][14]));
A[0][8] = 98.25; Bq[0][8] = 103.25;                              // what Google shows in those two formula cells
bill('RET-0910', 'rn', 'customer a', { inv: '', done: { items: [{ no: '41862', c: '1', pcs: '2', rate: '100' }] } });
let R = ffOf('RET-0910');
ok('customer A returns it after B bought it dearer: the return goes back on A\'s OWN bill - cost, middle price 98.25, minus pieces (' + JSON.stringify(R[0] && [R[0][5], R[0][6], R[0][7], R[0][8], R[0][15]]) + ')', R.length === 1 && R[0][2] === 'return' && R[0][5] === -2 && R[0][6] === 96.5 && R[0][7] === 100 && R[0][8] === 98.25 && R[0][15] === 'INV-0910' && R[0][16] === '');
bill('RET-0911', 'rn', 'Somebody Else', { inv: 'INV-0911', done: { items: [{ no: '41862', c: '2', pcs: '1', rate: '105' }] } });
R = ffOf('RET-0911');
ok('a return made against an invoice uses THAT invoice (middle price 103.25) and says when the return price differs', R[0][8] === 103.25 && R[0][15] === 'INV-0911' && /returned at 105, sold at 110/.test(R[0][16]));
bill('INV-0912', 'inv', 'Customer A', { sold: [{ no: '41862', c: 3, pcs: 4, rate: 120 }] });
bill('RET-0912', 'rn', 'Customer A', { done: { items: [{ no: '41862', c: '3', pcs: '1', rate: '120' }] } });
R = ffOf('RET-0912');
ok('he bought it on two bills at different prices and no invoice was chosen: the last is used and the row says CHECK', R[0][15] === 'INV-0912' && /CHECK - he bought it on 2 bills/.test(R[0][16]));
bill('RET-0913', 'rn', 'Customer Z', { done: { items: [{ no: '75308-B', c: '1', pcs: '1', rate: '90' }] } });
R = ffOf('RET-0913');
ok('no sale of it to that customer in the sheet: written with today\'s cost and a CHECK, never another customer\'s price', R[0][6] === 55 && R[0][15] === '' && /CHECK - no sale/.test(R[0][16]) && /^=IF/.test(String(R[0][8])));
call('bills', { op: 'del', ref: 'INV-0911' });
ok('a deleted bill takes its 50-50 rows away; the others stay', ffOf('INV-0911').length === 0 && ffOf('INV-0910').length === 3 && ffOf('RET-0910').length === 1);
bill('INV-0910', 'inv', 'Customer A', { sold: [{ no: '41862', c: 1, pcs: 4, rate: 100 }] });
ok('a bill saved again is there once', ffOf('INV-0910').length === 1);
acctBroken = true; j = call('bills', { op: 'put', ref: 'INV-0902', type: 'inv', name: 'Nasir', status: 'included', total: '1', date: '2026-11-29', by: 'M', dev: 'aaa', data: JSON.stringify({ d: { sold: [{ no: '41862', c: 1, pcs: 1, rate: 170 }] } }) });
ok('the accounts sheet cannot be opened: the bill is still saved (' + JSON.stringify(j) + ')', j.ok && j.status === 'included' && j.acct === 'err');
let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'PASS ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
