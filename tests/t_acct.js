// Accounts sheet (29 Nov 2026, Abbas: "when we press green it is written off from the stock in Google Sheets; a return puts it back").
// Real relay.gs + a fake Google Sheet: a bill saved as included writes one line per design into "SJ Stock moves" (out, with the cost of the
// stock tab), saved again = still once, Undo / delete takes the lines away, a return writes them as IN, a draft writes nothing, a design
// that is not in the stock list is still written and marked, "81016-2" (2nd card) counts on SJ-81016, and a broken sheet never stops the save.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const F = require('../tools/test/fakes');
const PW = 'shop-test-pw', W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW });
function sheet(rows, name){ const sh = { rows, name, getName: () => sh.name, getDataRange: () => ({ getDisplayValues: () => { const w = Math.max(0, ...rows.map(r => r.length)); return rows.map(r => { const y = r.map(v => v == null ? '' : String(v)); while (y.length < w) y.push(''); return y; }); }, getValues: () => rows.map(r => r.slice()) }), getLastRow: () => { let n = rows.length; while (n > 0 && !(rows[n - 1] || []).some(v => v !== '' && v != null)) n--; return n; },
  appendRow: r => { rows.push(r.slice()); }, deleteRow: n => { rows.splice(n - 1, 1); }, deleteRows: (n, k) => { rows.splice(n - 1, k); }, getMaxRows: () => sh.max || 1000, getMaxColumns: () => sh.maxc || 26, insertColumnsAfter: (c, k) => { sh.maxc = (sh.maxc || 26) + k; }, insertRowsAfter: (r, k) => { sh.max = (sh.max || 1000) + k; }, setFrozenRows: () => {}, setName: n => { sh.name = n; return sh; },
  getRange: (r, c, h, w) => { if (typeof r === 'string') return { setNumberFormat: () => {} }; return { setValues: v => { if (r - 1 + v.length > (sh.max || 1000)) throw new Error('outside the dimensions of the sheet'); v.forEach((y, i) => { const row = rows[r - 1 + i] || (rows[r - 1 + i] = []); y.forEach((val, k) => { row[c - 1 + k] = val; }); }); }, setValue: v => { while (rows.length < r) rows.push([]); rows[r - 1][c - 1] = v; }, setNumberFormat: () => {}, clearContent: () => { for (let i = r - 1; i < r - 1 + (h || 1) && i < rows.length; i++) for (let k = c - 1; k < c - 1 + (w || 1); k++) if (rows[i]) rows[i][k] = ''; }, getDisplayValues: () => rows.slice(r - 1, r - 1 + (h || 1)).map(y => y.slice(c - 1, c - 1 + (w || 1)).map(String)), getValues: () => rows.slice(r - 1, r - 1 + (h || 1)).map(y => y.slice(c - 1, c - 1 + (w || 1))) }; } }; return sh; }
function book(list){ const tabs = list.slice(); return { getSheetByName: n => tabs.filter(s => s.name === n)[0] || null, insertSheet: n => { const s = sheet([], n); tabs.push(s); return s; }, getSheets: () => tabs, getId: () => 'cust1', getUrl: () => 'u' }; }
const MOVES = [['Date', 'Design', 'In (pcs)', 'Out (pcs)', 'Cost per pc', 'Bill / ref']];
const ACCT = book([sheet(MOVES, 'SJ Stock moves'), sheet([['title'], ['TOTAL', 100], [], ['Design', 'Opening pcs', 'Cost per pc'], ['SJ-41862', 40, 96.5], ['SJ-81016', 20, 60], ['SJ-75308-B', 10, 55]], 'SJ Stock')]);
let CUST = null, acctBroken = false;
const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'relay.gs'), 'utf8'), ACCT_ID = (src.match(/var ACCT_ID = '([^']+)'/) || [])[1];
const SM_ID = (src.match(/ACCT_SM_ID = '([^']+)'/) || [])[1], SMB = book([sheet([['FIGURES'], ['Link'], ['goods'], ['exp'], ['sv open'], ['sv bills']], 'From SJ')]);
const VL_ID = (src.match(/ACCT_VL_ID = '([^']+)'/) || [])[1], VLB = book([sheet([['MASTER'], ['', 'x', 1], [1, 'USMAN', 500], [2, 'AL-MU', 2750], ['', 'TOTAL PAYABLES', 639000.5], [], ['', 'Business account', 1000], ['', 'TOTAL CASH', 900]], 'MASTER'), sheet([['CASH (PURCHASE ACCOUNT)'], ['Date', 'Description', 'Amount', 'Balance'], ['20/11/26', 'Cash out - AL-MU', -100, -100], ['30/11/26', 'Cash out - USMAN', -3500, -3600], [new Date('2026-12-02T08:00:00Z'), 'Cash out - STONE', -400, -4000], ['', '', '', '']], 'CASH (PURCHASE ACCOUNT)'), sheet([['BUSINESS ACCOUNT'], ['Date', 'Description', 'Amount', 'Balance'], ['20/11/26', 'old line', 5000, 5000], ['02/12/26', 'Receipt RV-0090 - MATIULLAH', 700, 5700], ['02/12/26', 'Paid - Cafeteria (small vendor)', -100, 5600]], 'BUSINESS ACCOUNT'), sheet([['USMAN'], ['Date', 'Description', 'Amount (AED)', 'Balance (AED)'], ['17/07/26', 'Opening Balance', '', 900], ['02/12/26', 'Cash paid', -400, 500]], 'USMAN'), sheet([['AL-MU'], ['Date', 'Description', 'Amount (AED)', 'Balance (AED)'], ['02/12/26', 'Stitching bill - SJ-39372 (25 x 110)', 2750, 2750], ['03/12/26', 'Cash paid', -10, 2740]], 'AL-MU')]);
relay.ctx.SpreadsheetApp = { flush: () => {}, openById: id => { if (id === ACCT_ID) { if (acctBroken) throw new Error('no access'); return ACCT; } if (SM_ID && id === SM_ID) return SMB; if (VL_ID && id === VL_ID) return VLB; if (id === 'cust1' && CUST) return CUST; throw new Error('none'); }, create: nm => /BACKUP/.test(String(nm)) ? Object.assign(book([sheet([], 'Sheet1')]), { getId: () => 'bk' }) : (CUST = book([sheet([], 'Sheet1')])) };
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
// ---- new goods from the factory cost bills (#purchasebill-factory), average cost
const P = relay.ctx.PropertiesService.getScriptProperties(); P.setProperty('SLACK_BOT_TOKEN', 'xoxb-test'); P.setProperty('ACCT_GOODS_FROM', '1');
const GCH = 'C0C406W7D7A'; W.slack.ch[GCH] = { id: GCH, name: 'purchasebill-factory', msgs: [], member: true, priv: true };
const STK = ACCT.getSheetByName('SJ Stock').rows, stk = n => STK.filter(r => r[0] === n)[0];
stk('SJ-41862')[6] = 20; stk('SJ-41862')[2] = 55;                                   // 20 pcs left at 55 (what Google shows in "Now")
const costBill = (d, lines) => F.postSlack(W, GCH, { user: 'U1', text: '*COST BILL \u2014 ' + d + '*\n\n' + lines.join('\n') + '\nTOTAL: *1.00 AED*\n\n```' + lines[0].split('|').slice(0, 2).join('|') + '\n  LINK 3 + RATE 12 = 15.00\n  per pc 48.75  x 49 = 2,388.75\n```' });
costBill('30/11/2026', ['SJ-41862 | 100 pcs | 75 = 7,500.00', 'SJ-77001 | 1 pc | 92.875 = 92.88']);
F.postSlack(W, GCH, { user: 'U1', text: 'just a chat line, SJ-41862 | 5 pcs | 10 = 50' });
let g = relay.ctx.acctGoods(P); const GI = () => ACCT.getSheetByName('SJ Goods in').rows, mv = ref => MOVES.filter(r => String(r[5]).indexOf('CB-') === 0 && r[1] === ref);
ok('a cost bill is read: pieces IN on the stock moves, at the batch cost (' + g + ' · ' + JSON.stringify(mv('SJ-41862')[0] && mv('SJ-41862')[0].slice(0, 5)) + ')', g === 'ok 2' && mv('SJ-41862').length === 1 && mv('SJ-41862')[0][2] === 100 && mv('SJ-41862')[0][3] === '' && mv('SJ-41862')[0][4] === 75 && mv('SJ-41862')[0][0] === '2026-11-30');
ok('the design\'s cost becomes the AVERAGE: 20 at 55 + 100 at 75 = 71.6667 (' + stk('SJ-41862')[2] + ')', stk('SJ-41862')[2] === 71.6667);
ok('a design that is not in the stock list is added with the batch cost and its formulas', !!stk('SJ-77001') && stk('SJ-77001')[2] === 92.875 && stk('SJ-77001')[1] === 0 && /SUMIFS/.test(stk('SJ-77001')[4]) && /^=B\d+\+E\d+-F\d+$/.test(stk('SJ-77001')[6]));
ok('each line is listed in "SJ Goods in" with before / after (' + JSON.stringify(GI()[3]) + ')', GI().length === 5 && GI()[3][1] === 'SJ-41862' && GI()[3][5] === 20 && GI()[3][6] === 55 && GI()[3][7] === 71.6667 && /nothing new|2 new/.test(GI()[1][0]));
ok('a chat line that is not a COST BILL is not goods', mv('SJ-41862').length === 1);
g = relay.ctx.acctGoods(P); P.setProperty('ACCT_GOODS_TS', '1'); const g2 = relay.ctx.acctGoods(P);
ok('read again (even from the start): nothing is written twice, the cost stays (' + g + ', ' + g2 + ')', g === 'ok 0' && g2 === 'ok 0' && mv('SJ-41862').length === 1 && stk('SJ-41862')[2] === 71.6667 && GI().length === 5);
stk('SJ-81016')[6] = -3; costBill('01/12/2026', ['SJ-81016 | 10 pcs | 66 = 660.00']); relay.ctx.acctGoods(P);
ok('a design that is below zero / empty takes the new batch cost, not an average with nothing', stk('SJ-81016')[2] === 66);
W.slack.ch[GCH].member = false; delete W.slack.ch[GCH]; g = relay.ctx.acctGoods(P);
ok('the bot cannot read the channel: said at the top of the tab, nothing breaks (' + g + ')', /^err/.test(g) && /COULD NOT READ.*invite/.test(GI()[1][0]));
// ---- what the independent review found (29 Nov 2026) - each of these failed on the first version
const SM = ACCT.getSheetByName('SJ Stock moves'), SF = ACCT.getSheetByName('SJ-SM 50-50');
const post = (ref, dev, name) => call('cust', { op: 'post', dev, by: 'Muhammad', name, id: 'inv:' + ref + ':' + dev, type: 'inv', ref, sale: 100, date: '2026-11-29' });
// 1. Undo sticks
bill('INV-0920', 'inv', 'Customer U', { sold: [{ no: '41862', c: 1, pcs: 8, rate: 100 }] }); post('INV-0920', 'aaa', 'Customer U');
call('cust', { op: 'void', dev: 'aaa', by: 'Muhammad', name: 'Customer U', id: 'inv:INV-0920:aaa' });
j = bill('INV-0920', 'inv', 'Customer U', { sold: [{ no: '41862', c: 1, pcs: 8, rate: 100 }] });
ok('Undo STICKS: the undone bill saved again (any phone opening it) does not come back into the books (' + j.acct + ')', lines('INV-0920').length === 0 && ffOf('INV-0920').length === 0);
post('INV-0920', 'aaa', 'Customer U');
ok('... and counts again once its statement line is posted again', lines('INV-0920').length === 1 && ffOf('INV-0920').length === 1);
// 2. an old sale keeps its cost
stk('SJ-75308-B')[2] = 55; bill('INV-0921', 'inv', 'Customer K', { sold: [{ no: '75308-B', c: 1, pcs: 4, rate: 90 }] });
stk('SJ-75308-B')[2] = 71.5; j = bill('INV-0921', 'inv', 'Customer K', { sold: [{ no: '75308-B', c: 1, pcs: 4, rate: 90 }] });
ok('a green bill saved again after the cost went up keeps the cost it was sold at, nothing is rewritten (' + j.acct + ')', j.acct === 'same' && lines('INV-0921')[0][4] === 55 && ffOf('INV-0921')[0][6] === 55);
ffOf('INV-0921')[0][6] = 58; bill('INV-0921', 'inv', 'Customer K', { sold: [{ no: '75308-B', c: 1, pcs: 6, rate: 90 }] });
ok('a cost Abbas typed in the 50-50 row stays when the bill itself changes (4 -> 6 pcs)', ffOf('INV-0921').length === 1 && ffOf('INV-0921')[0][5] === 6 && ffOf('INV-0921')[0][6] === 58 && lines('INV-0921').length === 1 && lines('INV-0921')[0][3] === 6);
// 3. which sale a return reverses does not depend on row order
bill('INV-0930', 'inv', 'Customer C', { sold: [{ no: '81016', c: 1, pcs: 4, rate: 100 }] }); bill('INV-0931', 'inv', 'Customer C', { sold: [{ no: '81016', c: 2, pcs: 4, rate: 130 }] });
bill('INV-0930', 'inv', 'Customer C', { sold: [{ no: '81016', c: 1, pcs: 5, rate: 100 }] });        // the older bill is changed: its rows move to the bottom
bill('RET-0930', 'rn', 'Customer C', { done: { items: [{ no: '81016', c: '2', pcs: '1', rate: '130' }] } });
ok('a return with no invoice chosen takes his NEWEST invoice of the design, not the row that happens to be last (' + ffOf('RET-0930')[0][15] + ')', ffOf('RET-0930')[0][15] === 'INV-0931');
bill('INV-0932', 'inv', 'Customer C', { sold: [{ no: '81016', c: 3, pcs: 4, rate: 150 }] });
bill('RET-0930', 'rn', 'Customer C', { done: { items: [{ no: '81016', c: '2', pcs: '2', rate: '130' }] } });
ok('a return saved again keeps the sale it was put against - it never jumps to a sale made after it', ffOf('RET-0930')[0][15] === 'INV-0931' && ffOf('RET-0930')[0][5] === -2);
bill('INV-0933', 'inv', '', { sold: [{ no: '75308-B', c: 1, pcs: 2, rate: 200 }] }); bill('RET-0933', 'rn', '', { done: { items: [{ no: '75308-B', c: '1', pcs: '1', rate: '200' }] } });
ok('a return with no customer name never takes another nameless bill\'s price', ffOf('RET-0933')[0][15] === '' && /CHECK - the return has no customer name/.test(ffOf('RET-0933')[0][16]));
// 4 + 5. a failed write loses nothing; a full tab grows
SF.max = SF.rows.length; SM.max = SM.rows.length + 50; const before = lines('INV-0931').length;
j = bill('INV-0931', 'inv', 'Customer C', { sold: [{ no: '81016', c: 2, pcs: 9, rate: 130 }] });
ok('a tab with no free row left is made longer and the bill is written (' + j.acct + ')', /^ok/.test(j.acct) && ffOf('INV-0931').length === 1 && ffOf('INV-0931')[0][5] === 9 && lines('INV-0931').length === before);
const realIns = SF.insertRowsAfter; SF.insertRowsAfter = () => { throw new Error('Service error'); }; SF.max = SF.rows.length;
j = bill('INV-0931', 'inv', 'Customer C', { sold: [{ no: '81016', c: 2, pcs: 3, rate: 130 }] });
ok('a write that fails half-way loses nothing: the bill is saved, its old lines are still in both tabs (' + j.acct + ')', j.ok && /^err/.test(j.acct) && ffOf('INV-0931').length === 1 && ffOf('INV-0931')[0][5] === 9 && lines('INV-0931').some(r => r[3] === 9));
SF.insertRowsAfter = realIns; j = bill('INV-0931', 'inv', 'Customer C', { sold: [{ no: '81016', c: 2, pcs: 3, rate: 130 }] });
ok('... and the next save puts it right: once, 3 pcs (' + j.acct + ')', ffOf('INV-0931').length === 1 && ffOf('INV-0931')[0][5] === 3 && lines('INV-0931').length === 1 && lines('INV-0931')[0][3] === 3);
// 6. typed lines
bill('INV-0940', 'inv', 'Customer T', { sold: [{ no: '41862', c: 1, pcs: 4, rate: 100 }], man: [{ d: 'SJ-41862 · C1 4 pcs', q: '4', r: '100', fz: '41862' }, { d: 'SJ-75308-B old stock', q: '10', r: '80' }, { d: 'delivery box', q: '1', r: '20' }, { d: '', a: '' }] });
A = ffOf('INV-0940');
ok('typed invoice lines reach the books; a sold-out design kept as a typed line is not counted twice (' + A.map(r => r[4] + ' ' + r[5]).join(', ') + ')', A.length === 3 && A[0][4] === 'SJ-41862' && A[0][5] === 4 && A[1][4] === 'SJ-75308-B' && A[1][5] === 10 && lines('INV-0940').length === 2);
ok('a typed line with no design number is listed for Abbas (CHECK), with no stock line', /^\(typed\) delivery box/.test(A[2][4]) && /CHECK - typed line/.test(A[2][16]) && A[2][6] === '');
// 8 + 9. one spelling of a design; a cost of 0 is no cost
STK.push(['SK-1462', 5, 118, 590, '', '', 5, 590], ['W-03', 87, 160, 13920, '', '', 87, 13920], ['SJ-7777', 0, 0, 0, '', '', 0, 0], ['Sj-7777', 10, 80, 800, '', '', 10, 800], ['SJ-5555', 3, 0, 0, '', '', 3, 0]);
bill('INV-0950', 'inv', 'Customer N', { sold: [{ no: 'SH-41862', c: 1, pcs: 1, rate: 100 }, { no: 'SK-1462', c: 1, pcs: 1, rate: 150 }, { no: 'W-03', c: 1, pcs: 2, rate: 200 }, { no: '7777', c: 1, pcs: 1, rate: 100 }, { no: '5555', c: 1, pcs: 1, rate: 100 }, { no: '81016-2', c: 1, pcs: 1, rate: 100 }] });
A = ffOf('INV-0950');
ok('SH-41862 = SJ-41862; SK-1462 and W-03 keep their names and costs; 81016-2 counts on SJ-81016 (' + A.map(r => r[4] + '@' + r[6]).join(', ') + ')', A[0][4] === 'SJ-41862' && A[1][4] === 'SK-1462' && A[1][6] === 118 && A[2][4] === 'W-03' && A[2][6] === 160 && A[5][4] === 'SJ-81016');
ok('of two stock rows with one name the one that has a cost counts; a cost of 0 is NO cost (left empty = NEEDS COST)', A[3][6] === 80 && A[4][6] === '' && /NO COST/.test(lines('INV-0950')[4][6]));
bill('INV-0951', 'inv', '=HYPERLINK("x")', { sold: [{ no: '41862', c: 1, pcs: 1, rate: 100 }] });
ok('a customer name is never written as a formula', ffOf('INV-0951')[0][3] === '\'=HYPERLINK("x")');
// 10 + 11. goods in: half-way crash, many bills, unreadable lines, two lines of one design
W.slack.ch[GCH] = { id: GCH, name: 'purchasebill-factory', msgs: [], member: true, priv: true }; P.setProperty('ACCT_GOODS_TS', '1');
stk('W-03')[6] = 20; stk('W-03')[2] = 55; costBill('02/12/2026', ['W-03 | 100 pcs | 75 = 7,500.00']);
const realRange = SM.getRange; let boom = 1; SM.getRange = (...a) => { const R = realRange(...a); if (boom && a.length === 4) { boom = 0; return { setValues: () => { throw new Error('killed'); } }; } return R; };
let threw = ''; try { relay.ctx.acctGoods(P); } catch (e) { threw = String(e.message); } SM.getRange = realRange;
g = relay.ctx.acctGoods(P);
ok('a run that dies between the cost and the stock line is finished from its note: still 71.6667, ONE line in (' + threw + ' / ' + stk('W-03')[2] + ')', threw === 'killed' && stk('W-03')[2] === 71.6667 && MOVES.filter(r => r[1] === 'W-03' && String(r[5]).indexOf('CB-') === 0).length === 1 && GI().filter(r => r[1] === 'W-03').length === 1);
costBill('03/12/2026', ['SJ-88001 | 100 pcs | 75 = 7,500.00', 'SJ-88001 | 50 pcs | 80 = 4,000.00', '*SJ-88002* | 2 pcs | 10 = 20.00', 'SJ-88003 | 24 | 146.625 = 3,519.00', 'SJ-88004 | 10 pcs | 146,625 = 3.519,00', 'SJ-88005 | ten pcs | 5 = 50']);
g = relay.ctx.acctGoods(P); const cb = n => MOVES.filter(r => r[1] === n && String(r[5]).indexOf('CB-') === 0);
ok('two lines of one design in one bill are both counted (100 + 50); bold and a missing "pcs" are read (' + g + ')', cb('SJ-88001').length === 2 && cb('SJ-88001')[0][2] + cb('SJ-88001')[1][2] === 150 && cb('SJ-88002').length === 1 && cb('SJ-88003').length === 1 && cb('SJ-88003')[0][2] === 24);
ok('a line whose pieces x cost is not its total, or that cannot be read, changes NOTHING and is listed as COULD NOT READ', cb('SJ-88004').length === 0 && cb('SJ-88005').length === 0 && !stk('SJ-88004') && GI().filter(r => /COULD NOT READ/.test(String(r[10]))).length === 2 && /2 line\(s\) COULD NOT BE READ/.test(GI()[1][0]));
g = relay.ctx.acctGoods(P); ok('read again: the unreadable lines are not listed twice (' + g + ')', GI().filter(r => /COULD NOT READ/.test(String(r[10]))).length === 2);
for (let i = 0; i < 205; i++) costBill('04/12/2026', ['SJ-9' + String(1000 + i) + ' | 1 pc | 10 = 10.00']);
g = relay.ctx.acctGoods(P); const first = g; let runs = 1; while (/more$/.test(g) && runs < 40) { g = relay.ctx.acctGoods(P); runs++; }
ok('205 cost bills waiting (a long stop): 20 a run so a green button never waits, and every one is read, none skipped or doubled (' + first + ', ' + runs + ' runs)', first === 'ok 20 more' && runs === 11 && cb('SJ-91000').length === 1 && cb('SJ-91204').length === 1 && MOVES.filter(r => /^SJ-91\d\d\d$/.test(r[1])).length === 205);
costBill('05/12/2026', ['SJ-81016-2 | 10 pcs | 60 = 600.00']); relay.ctx.acctGoods(P);
ok('a cost bill for "SJ-81016-2" (the second card) goes onto SJ-81016, not onto a new design', cb('SJ-81016').length >= 1 && !stk('SJ-81016-2'));
// ---- second independent review (29 Nov 2026)
bill('INV-0960', 'inv', 'Nasir', { sold: [{ no: '41862', c: 1, pcs: 4, rate: 100 }] });
j = call('bills', { op: 'put', ref: 'INV-0960', type: 'inv', name: 'Nasir', status: 'draft', total: '1', date: '2026-11-29', by: 'Imran', dev: 'bbb', data: JSON.stringify({ d: { man: [] } }) });
ok('an OLD copy of a green bill, auto-saved as a draft from another phone, takes nothing out of the books (' + JSON.stringify(j).slice(0, 70) + ')', j.status === 'included' && lines('INV-0960').length === 1 && ffOf('INV-0960').length === 1);
post('INV-0960', 'aaa', 'Nasir'); post('INV-0960', 'bbb', 'Nasir'); call('cust', { op: 'void', dev: 'bbb', by: 'Imran', name: 'Nasir', id: 'inv:INV-0960:bbb' });
ok('one of TWO statement lines of a bill is taken back: the bill stays in the books', lines('INV-0960').length === 1 && ffOf('INV-0960').length === 1);
call('cust', { op: 'void', dev: 'aaa', by: 'Muhammad', name: 'Nasir', id: 'inv:INV-0960:aaa' });
ok('... the last one is taken back: now it goes', lines('INV-0960').length === 0 && ffOf('INV-0960').length === 0);
// a failed write is tried again by the hourly run
SF.insertRowsAfter = () => { throw new Error('Service error'); }; SF.max = SF.rows.length;
j = bill('INV-0961', 'inv', 'Nasir', { sold: [{ no: '41862', c: 1, pcs: 2, rate: 100 }] });
SF.insertRowsAfter = realIns; const hn = relay.ctx.acctHourly(P);
ok('a bill whose lines could not be written is written by the next hourly run, once (' + j.acct + ' -> ' + hn + ')', /^err/.test(j.acct) && ffOf('INV-0961').length === 1 && lines('INV-0961').length === 1 && JSON.parse(P.getProperty('ACCT_RETRY')).length === 0);
// what Abbas types in a 50-50 row stays
bill('INV-0962', 'inv', 'Nasir', { sold: [{ no: '99999', c: 1, pcs: 2, rate: 0 }], man: [{ d: 'delivery box', q: '1', r: '20' }] });
ffOf('INV-0962')[0][6] = 70; ffOf('INV-0962')[0][7] = 125; ffOf('INV-0962')[1][6] = 12;
j = bill('INV-0962', 'inv', 'Nasir', { sold: [{ no: '99999', c: 1, pcs: 2, rate: 0 }], man: [{ d: 'delivery box', q: '1', r: '20' }] });
ok('a cost and a price he typed in the row are still there after the bill is saved again (' + j.acct + ')', j.acct === 'same' && ffOf('INV-0962')[0][6] === 70 && ffOf('INV-0962')[0][7] === 125 && ffOf('INV-0962')[1][6] === 12);
bill('INV-0962', 'inv', 'Nasir', { sold: [{ no: '99999', c: 1, pcs: 3, rate: 0 }], man: [{ d: 'delivery box', q: '1', r: '20' }] });
ok('... and when the bill itself changes (2 -> 3 pcs) they are carried over to the new rows', ffOf('INV-0962')[0][5] === 3 && ffOf('INV-0962')[0][6] === 70 && ffOf('INV-0962')[0][7] === 125 && ffOf('INV-0962')[1][6] === 12);
// a return follows its sale
bill('INV-0963', 'inv', 'Customer R', { sold: [{ no: '66001', c: 1, pcs: 4, rate: 100 }] });
STK.push(['SJ-66001', 4, 80, 320, '', '', 4, 320]); bill('RET-0963', 'rn', 'Customer R', { done: { items: [{ no: '66001', c: '1', pcs: '1', rate: '100' }] } });
ok('the sale has no cost yet: its return has none either (not today\'s stock cost)', ffOf('RET-0963')[0][6] === '' && ffOf('RET-0963')[0][15] === 'INV-0963');
ffOf('INV-0963')[0][6] = 60; ffOf('INV-0963')[0][8] = 80; relay.ctx.acctHourly(P);
ok('Abbas types the cost on the sale row: the hourly run gives the return the same cost and middle price', ffOf('RET-0963')[0][6] === 60 && ffOf('RET-0963')[0][8] === 80);
bill('INV-0964', 'inv', 'Customer R', { sold: [{ no: '41862', c: 1, pcs: 4, rate: 100 }, { no: '41862', c: 2, pcs: 4, rate: 120 }] });
ffOf('INV-0964')[0][8] = 98.25; ffOf('INV-0964')[1][8] = 108.25;
bill('RET-0964', 'rn', 'Customer R', { inv: 'INV-0964', done: { items: [{ no: '41862', c: '1', pcs: '2', rate: '100' }] } });
bill('RET-0965', 'rn', 'Customer R', { inv: 'INV-0964', done: { items: [{ no: '41862', c: '1', pcs: '8', rate: '120' }] } });
ok('an invoice has the design at two prices: the return goes on the row of ITS price, and 8 of 8 pcs is not called too many', ffOf('RET-0964')[0][8] === 98.25 && ffOf('RET-0964')[0][16] === '' && ffOf('RET-0965')[0][8] === 108.25 && !/CHECK/.test(ffOf('RET-0965')[0][16]));
// the sheet gets the stock row's own spelling; typed lines are not invented designs
STK.push(['V-2273 (C)', 3, 26.64, 79.92, '', '', 3, 79.92], ['JACKET HW(S)', 1, 130, 130, '', '', 1, 130], [54916, 1, 123, 123, '', '', 1, 123], ['SJ-404', 9, 150, 1350, '', '', 9, 1350]);
bill('INV-0966', 'inv', 'Nasir', { sold: [{ no: '54916', c: 1, pcs: 1, rate: 200 }, { no: '404-2', c: 1, pcs: 1, rate: 200 }], man: [{ d: 'V-2273 (C) old', q: '1', r: '40' }, { d: '2 boxes delivery', q: '2', r: '10' }, { d: '4 pcs 41862', q: '4', r: '100' }, { d: 'C2 4 pcs', q: '4', r: '50' }, { d: '45 pcs lace', q: '45', r: '1' }] });
STK.push(['SJ-45', 11, 126, 1386, '', '', 11, 1386]); bill('INV-0966', 'inv', 'Nasir ', { sold: [{ no: '54916', c: 1, pcs: 1, rate: 200 }, { no: '404-2', c: 1, pcs: 1, rate: 200 }], man: [{ d: 'V-2273 (C) old', q: '1', r: '40' }, { d: '2 boxes delivery', q: '2', r: '10' }, { d: '4 pcs 41862', q: '4', r: '100' }, { d: 'C2 4 pcs', q: '4', r: '50' }, { d: '45 pcs lace', q: '45', r: '1' }, { d: 'x', q: '1', r: '1' }] });
A = ffOf('INV-0966'); const mvN = lines('INV-0966').map(r => r[1]);
ok('the stock row\'s OWN spelling is written (54916, SJ-404 for "404-2", "V-2273 (C)") so the stock formulas find it (' + JSON.stringify(mvN) + ')', String(mvN[0]) === '54916' && mvN[1] === 'SJ-404' && mvN[2] === 'V-2273 (C)' && A[2][6] === 26.64);
ok('"2 boxes delivery", "4 pcs 41862", "C2 4 pcs", "45 pcs lace" (there IS a design SJ-45) are typed lines to CHECK - never invented designs, no stock line', mvN.length === 3 && A.length === 8 && A.slice(3).every(r => /^\(typed\)/.test(r[4]) && /CHECK - typed line/.test(r[16])));
const gp = relay.ctx.acctGoodsParse;
const real = '*COST BILL — 21/11/2026*\n\nSJ-12164 | 24 pcs | 146.625 = 3,519.00\nSJ-64472 (sample) | 1 pc | 92.875 = 92.88\nTOTAL: *3,611.88 AED*\n\n```SJ-12164 | 24 pcs\n  LINK 3 + LINK 2 96 + RATE 20 = 119.00\n  FABRIC    -            4.25 yds @ 6.50    = 27.625\n  per pc 146.625  x 24 = 3,519.00\n  rate: 146.625 x 1.35 = 197.94375 -> 198\n  decodes: G.H = 6.50\n```\n```SJ-64472 | 1 pc  (sample)\n  per pc 92.875  x 1 = 92.88\n```';
let pr = gp(real), pq = gp(real.split('\n').map(l => '&gt; ' + l).join('\n'));
ok('a real cost bill parses: both designs, the date, nothing unreadable - also when Slack sends it as a quote (' + JSON.stringify(pr.lines) + ')', pr.date === '2026-11-21' && pr.lines.length === 2 && pr.lines[0].dz === 'SJ-12164' && pr.lines[0].pcs === 24 && pr.lines[0].cost === 146.625 && pr.lines[1].dz === 'SJ-64472' && pr.bad.length === 0 && pq.lines.length === 2 && pq.bad.length === 0);
ok('a chat line that only mentions a cost bill, and a total that is 0.50 out, are not goods', gp('about the cost bill:\nSJ-1 | 2 pcs | 5 = 10').lines.length === 0 && gp('COST BILL\nSJ-41862 | 10 pcs | 14 = 139.50').lines.length === 0 && gp('COST BILL\nSJ-41862 | 10 pcs | 14 = 139.50').bad.length === 1);
// ---- SM Trading's side (29 Nov 2026): the tab "SM Ledger" mirrors the customers' statements - every line once, an Undo takes it out ----
relay.ctx.PropertiesService.getScriptProperties().setProperty('ACCT_SM_FROM', '2026-11-29T00:00:00.000Z');
const smTab = () => SMB.getSheetByName('SM Ledger'), sm = () => (smTab() ? smTab().rows.slice(1).filter(r => r.some(v => v !== '' && v != null)) : []), smOf = ref => sm().filter(r => String(r[4]).indexOf(ref) === 0);
const smBefore = sm().length;
call('cust', { op: 'post', dev: 'aaa', by: 'Muhammad', name: 'SM Test', id: 'inv:INV-0980:aaa', type: 'inv', ref: 'INV-0980', sale: 1200, date: '2026-11-30' });
call('cust', { op: 'post', dev: 'aaa', by: 'Muhammad', name: 'SM Test', id: 'rv:RV-0980:aaa', type: 'rv', ref: 'RV-0980', recv: 700, date: '2026-11-30' });
call('cust', { op: 'post', dev: 'aaa', by: 'Abbas', name: 'SM Test', id: 'disc:RV-0980:aaa', type: 'adj', ref: 'RV-0980 discount', adj: -50, date: '2026-11-30', chk: relay.ctx.custOwnerChk ? relay.ctx.custOwnerChk() : undefined });
call('cust', { op: 'post', dev: 'aaa', by: 'Muhammad', name: 'SM Test', id: 'rn:RET-0980:aaa', type: 'adj', ref: 'RET-0980 return', adj: -200, date: '2026-11-30' });
let S1 = smOf('INV-0980')[0], S2 = smOf('RV-0980')[0], S4 = smOf('RET-0980')[0];
ok('SM Ledger: an invoice, a receipt and a return of a customer are there, one row each (' + (sm().length - smBefore) + ' new rows)', smTab() && S1 && S2 && S4 && smOf('INV-0980').length === 1);
ok('SM Ledger: the invoice raises what the customer owes, the receipt and the return lower it', S1 && S1[3] === 'invoice' && S1[5] === 1200 && S1[8] === 1200 && S2[3] === 'receipt' && S2[6] === 700 && S2[8] === -700 && S4[3] === 'return' && S4[7] === -200 && S4[8] === -200);
ok('SM Ledger: the customer name and key are written', S1 && S1[1] === 'SM Test' && S1[2] === 'SM TEST');
call('cust', { op: 'post', dev: 'aaa', by: 'Muhammad', name: 'SM Test', id: 'rv:RV-0980:aaa', type: 'rv', ref: 'RV-0980', recv: 900, date: '2026-11-30' });
ok('SM Ledger: a corrected receipt is there ONCE with the new amount', smOf('RV-0980').filter(r => r[3] === 'receipt').length === 1 && smOf('RV-0980').filter(r => r[3] === 'receipt')[0][6] === 900);
call('cust', { op: 'void', dev: 'aaa', by: 'Muhammad', name: 'SM Test', id: 'inv:INV-0980:aaa' });
ok('SM Ledger: Undo of the invoice takes its row out, the other rows stay, no empty row left in between', smOf('INV-0980').length === 0 && smOf('RV-0980').length >= 1 && smTab().rows.slice(1, 1 + sm().length).every(r => r[11]));
call('cust', { op: 'post', dev: 'aaa', by: 'Muhammad', name: 'SM Test', id: 'rv:RV-0001:aaa', type: 'rv', ref: 'RV-0001', recv: 5000, date: '2026-10-08' });
let S5 = smOf('RV-0001')[0];
ok('SM Ledger: an old receipt (dated before the start) saved again counts 0 and says CHECK - its figure is in the opening balance', S5 && S5[6] === 0 && S5[8] === 0 && /CHECK/.test(S5[12]));
call('bills', { op: 'put', ref: 'INV-0981', type: 'inv', name: 'SM Test', status: 'draft', total: '1,050.00', date: '2026-11-30', by: 'Muhammad', dev: 'aaa', data: JSON.stringify({ v: 1, k: 'inv', d: { disc: '50', vat: true, extras: [{ d: 'delivery', a: '30' }, { d: '', a: '' }] } }) });
call('cust', { op: 'post', dev: 'aaa', by: 'Muhammad', name: 'SM Test', id: 'inv:INV-0981:aaa', type: 'inv', ref: 'INV-0981', sale: 1050, date: '2026-11-30' });
let S6 = smOf('INV-0981')[0];
ok('SM Ledger: an invoice carries its own discount (50), extras (30) and the VAT inside its total (50) - ' + JSON.stringify(S6 && S6.slice(13)), S6 && S6[13] === 50 && S6[14] === 30 && S6[15] === 50 && S2.length >= 13);
const n0 = sm().length; ok('SM Ledger: asked again with nothing changed, nothing is rewritten', relay.ctx.acctSM(relay.ctx.PropertiesService.getScriptProperties()) === 'same' && sm().length === n0);
// ---- Small vendors (helpers, carton guy, cafeteria): the app's readable copy lands in the tab "Small vendors"; a bill since the start is an expense, a payment is not ----
const svTab = () => ACCT.getSheetByName('Small vendors'), sv = () => (svTab() ? svTab().rows.slice(1).filter(r => r.some(v => v !== '' && v != null)) : []);
const SVREQ = { op: 'plain', v2: true, by: 'Abbas', vendors: [{ id: 'v1', name: 'Carton guy', open: 1200, odate: '2026-10-10' }, { id: 'v2', name: 'Cafeteria', open: 300, odate: '2026-10-10' }],
  entries: [{ id: 'e1', vid: 'v1', d: '2026-11-20', k: 'b', a: 400, n: 'old cartons', by: 'Muhammad' }, { id: 'e2', vid: 'v1', d: '2026-11-30', k: 'b', a: 250, n: 'cartons', by: 'Muhammad' }, { id: 'e3', vid: 'v1', d: '2026-12-01', k: 'p', a: 1000, n: '', by: 'Abbas' }, { id: 'e4', vid: 'gone', d: '2026-12-01', k: 'b', a: 9, n: '' }] };
j = call('vault', SVREQ); let V = sv();
ok('Small vendors: the copy is written - 2 openings, 2 bills, 1 payment; an entry of a removed vendor is left out (' + JSON.stringify(j) + ', ' + V.length + ' rows)', j.ok && V.length === 5);
const svRow = id => V.filter(r => r[9] === id)[0];
ok('Small vendors: opening, bill and payment change what we owe the right way', svRow('open:v1') && svRow('open:v1')[5] === 1200 && svRow('e2')[3] === 250 && svRow('e2')[5] === 250 && svRow('e3')[4] === 1000 && svRow('e3')[5] === -1000 && svRow('e2')[1] === 'Carton guy');
ok('Small vendors: a bill dated since the start is an expense (250); an older bill and a payment are not', svRow('e2')[8] === 250 && svRow('e1')[8] === 0 && svRow('e3')[8] === 0 && svRow('open:v1')[8] === 0 && svRow('e3')[10] === -1000 && svRow('e2')[10] === 250 && svRow('e1')[10] === 0);
SVREQ.entries = SVREQ.entries.filter(e => e.id !== 'e2'); j = call('vault', SVREQ); V = sv();
ok('Small vendors: an entry removed in the app leaves the sheet, nothing stays behind ' + JSON.stringify(j) + V.length, j.ok && V.length === 4 && !svRow('e2'));
j = call('vault', SVREQ); ok('Small vendors: the same copy again changes nothing', j.ok && j.acct === 'same');
// ---- two sheets (30 Nov 2026): SM's ledger lives in SM's own sheet, and the SJ figures SM needs are copied into its tab "From SJ" ----
ok('two sheets: the SM Ledger is in the SM sheet, not in the SJ sheet', !!SMB.getSheetByName('SM Ledger') && !ACCT.getSheetByName('SM Ledger'));
const FS = () => SMB.getSheetByName('From SJ').rows, fsv = r => (FS()[r - 1] || [])[3];
SVREQ.entries.push({ id: 'e9', vid: 'v2', d: '2026-12-02', k: 'b', a: 80, n: 'tea', by: 'Muhammad' }); j = call('vault', SVREQ);
ok('From SJ: small vendors - owed at the start 1,900 (openings 1,500 + the old bill 400) and bills since 80 are copied to the SM sheet (' + fsv(5) + ' / ' + fsv(6) + ')', j.ok && fsv(5) === 1900 && fsv(6) === 80);
ACCT.getSheetByName('SJ-SM 50-50').rows.push(['2026-11-30', 'T-1', 'sale', 'X', 'SJ-1', 2, 50, 100, 75, 150]); ACCT.insertSheet('Expenses').rows.push(...[[], [], [], ['Date'], ['2026-11-30', 'Fuel', 100, 50, 50]]);
ok('From SJ: goods at the middle price and SM\'s half of the paid expenses are copied (' + relay.ctx.acctLink(relay.ctx.PropertiesService.getScriptProperties()) + ': ' + fsv(3) + ' / ' + fsv(4) + ')', fsv(3) >= 150 && fsv(4) === 50);
ok('From SJ: asked again with nothing changed, nothing is rewritten', relay.ctx.acctLink(relay.ctx.PropertiesService.getScriptProperties()) === 'same');
// ---- cash handed from SM to SJ = a sent payment voucher named SJ (30 Nov 2026) ----
const pv = (ref, name, total, status) => call('bills', { op: 'put', ref, type: 'pv', name, status, total, date: '2026-11-30', by: 'Abbas', dev: 'aaa', data: JSON.stringify({ v: 1, k: 'pv', d: { amount: total } }) });
pv('PV-0901', 'SJ', '3,000.00', 'sent'); pv('PV-0902', 'Sayed Jamal Trading', '500.00', 'sent'); pv('PV-0903', 'Usman', '700.00', 'sent'); pv('PV-0904', 'SJ', '900.00', 'draft');
const cs = b => (b.getSheetByName(b === SMB ? 'Cash SM to SJ' : 'Cash from SM') || { rows: [] }).rows.slice(4).filter(r => r.some(v => v !== '' && v != null));
ok('cash to SJ: the two SENT vouchers named SJ are on SM\'s tab "Cash SM to SJ" (' + JSON.stringify(cs(SMB).map(r => r[1])) + '); a voucher to someone else and a draft are not', cs(SMB).length === 2 && cs(SMB)[0][1] === 3000 && cs(SMB)[1][1] === 500);
ok('cash to SJ: SJ\'s sheet has the same lines on "Cash from SM"', cs(ACCT).length === 2 && cs(ACCT)[0][1] === 3000 && /PV-0901/.test(cs(ACCT)[0][2]));
const P0 = relay.ctx.PropertiesService.getScriptProperties(); let cn = relay.ctx.acctCash(P0);
ok('cash to SJ: SM\'s cash = received since the start less handed over (' + JSON.stringify(cn) + ')', cn && cn.handed === 3500 && cn.recv >= 900 && cn.cash === Math.round((cn.recv - 3500) * 100) / 100);
call('bills', { op: 'del', ref: 'PV-0902', dev: 'aaa' }); const afterDel = cs(SMB).length; cn = relay.ctx.acctCash(P0);
ok('cash to SJ: a deleted voucher leaves both tabs', cn.handed === 3000 && afterDel === 1 && cs(SMB).length === 1 && cs(ACCT).length === 1);
let jl = call('cust', { op: 'list' });
ok('SM cash is sent only to the owner\'s phone (a staff phone gets none)', jl.ok && !jl.sm);
// ---- SJ's "now" page and the weekly factory line (30 Nov 2026): figures copied into SJ's sheet ----
const P1 = relay.ctx.PropertiesService.getScriptProperties(); const lk = relay.ctx.acctLink(P1, null, true);
const FM = () => (ACCT.getSheetByName('From SM') || { rows: [] }).rows, fmv = r => (FM()[r - 1] || [])[3];
ok('From SM: the receipt discounts SM gave (-50), the bill discounts (50) and what was paid on old SJ balances are copied into SJ\'s sheet (' + lk + ': ' + [fmv(3), fmv(4), fmv(5)].join(' / ') + ')', fmv(3) === -50 && fmv(4) === 50 && fmv(5) === 0);
ok('From SM: total cash and total payables of the vendor sheet are copied, found by their labels (' + fmv(6) + ' / ' + fmv(7) + ')', fmv(6) === 900 && fmv(7) === 639000.5);
const FC = (ACCT.getSheetByName('Factory cash') || { rows: [] }).rows.slice(4).filter(r => r.some(v => v !== '' && v != null));
ok('Factory cash: the vendor sheet\'s cash rows since the start are copied with a plain date, older rows are not (' + JSON.stringify(FC) + ')', FC.length === 2 && FC[0][0] === '2026-11-30' && FC[0][2] === -3500 && FC[1][0] === '2026-12-02' && FC[1][2] === -400);
ok('From SM / Factory cash: asked again with nothing changed, nothing is rewritten', relay.ctx.acctLink(P1, null, true) === 'same');
const cnow = relay.ctx.acctCash(P1);
ok('night closing: today\'s sales, bills and receipts come with SM\'s cash (' + JSON.stringify(cnow).slice(0, 120) + ')', cnow && typeof cnow.sales === 'number' && typeof cnow.bills === 'number' && Array.isArray(cnow.list) && /^\d{4}-\d\d-\d\d$/.test(cnow.day));
// 30 Nov 2026 (Abbas: "a box: the cash I have on top, below it SJ cash, SM cash and factory cash")
const bx = relay.ctx.acctBox(P1, 500);
ok('cash box: main = MASTER total cash, factory = cash rows since the start, the three pockets add up to the main cash (' + JSON.stringify(bx) + ')', bx.main === 900 && bx.factory === -3900 && bx.sj === 900 - 500 + 3900 && Math.abs(bx.sj + 500 + bx.factory - bx.main) < 0.005);
acctBroken = true; j = call('bills', { op: 'put', ref: 'INV-0902', type: 'inv', name: 'Nasir', status: 'included', total: '1', date: '2026-11-29', by: 'M', dev: 'aaa', data: JSON.stringify({ d: { sold: [{ no: '41862', c: 1, pcs: 1, rate: 170 }] } }) });
ok('the accounts sheet cannot be opened: the bill is still saved (' + JSON.stringify(j) + ')', j.ok && j.status === 'included' && /^err/.test(j.acct));
// 5 Dec 2026: the hourly accounts work no longer hangs on the timer alone - any Stock-app request starts it, at most once an hour
acctBroken = false; W.slack.ch[GCH] = W.slack.ch[GCH] || { id: GCH, name: 'purchasebill-factory', member: true, msgs: [] }; W.slack.ch[GCH].member = true;
let due = 0, due5 = 0; relay.ctx.tickDue = n => n === 'goods' ? due-- > 0 : n === 'goods5' ? due5-- > 0 : false;
costBill('05/12/2026', ['SJ-90001 | 7 pcs | 50 = 350.00']); const nb = MOVES.length;
call('fac', { op: 'ping' }); due = 1; due5 = 1; call('fac', { op: 'ping' });
ok('a factory-app request does not start the hourly accounts work', MOVES.length === nb && due === 1);
call('cust', { op: 'names', dev: 'aaa' });
ok('a Stock-app request starts it: the waiting cost bill is in the stock (' + (MOVES.length - nb) + ' new line)', MOVES.some(r => r[1] === 'SJ-90001' && r[2] === 7 && r[4] === 50) && due === 0);
const nb2 = MOVES.length; call('cust', { op: 'names', dev: 'aaa' });
ok('not again before the hour is over, and never twice for one bill', MOVES.length === nb2);
// 14 Dec 2026 (Abbas: "any design that comes there, you instantly put it in the stock"): the cost bills have their own 5-minute mark, and
// Slack's push for #purchasebill-factory reads them at once
due = 0; due5 = 1; costBill('06/12/2026', ['SJ-90002 | 5 pcs | 40 = 200.00']); call('cust', { op: 'names', dev: 'aaa' });
ok('the cost bills are read on their own short mark, without waiting for the hourly work', MOVES.some(r => r[1] === 'SJ-90002' && r[2] === 5 && r[4] === 40));
due = 0; due5 = 0; costBill('06/12/2026', ['SJ-90003 | 3 pcs | 30 = 90.00']); const nb3 = MOVES.length;
relay.post(JSON.stringify({ type: 'event_callback', event_id: 'EvOther1', event: { type: 'message', channel: 'C0OTHER', ts: '1.1' } }));
ok('a Slack message in another channel does not read the cost bills', MOVES.length === nb3);
relay.post(JSON.stringify({ type: 'event_callback', event_id: 'EvGoods1', event: { type: 'message', channel: GCH, ts: '1.2' } }));
ok('a Slack message in #purchasebill-factory puts the design in the stock at once', MOVES.some(r => r[1] === 'SJ-90003' && r[2] === 3 && r[4] === 30));
const nb4 = MOVES.length; relay.post(JSON.stringify({ type: 'event_callback', event_id: 'EvGoods2', event: { type: 'message', channel: GCH, ts: '1.3' } }));
ok('read again: the same bill is never put in twice', MOVES.length === nb4);
// 14 Dec 2026 (Abbas: "give me the cash on a daily basis - opening, where it came in and went, closing")
const cd = relay.ctx.acctDay(P1, '2026-12-02'), cd0 = relay.ctx.acctDay(P1, '2026-11-30'), cdl = relay.ctx.acctDay(P1, '');
ok('cash of a day: opening + the day\'s lines = closing = the total cash (' + JSON.stringify([cd.open, cd.inn, cd.out, cd.close, cd.lines.length]) + ')', cd.open === 700 && cd.inn === 700 && cd.out === -500 && cd.close === 900 && cd.lines.length === 3 && cd.lines.some(x => x.p === 'f' && x.a === -400) && cd.lines.some(x => x.p === 'b' && x.a === 700));
ok('cash of an earlier day: its closing is the next day\'s opening; lines before the start are left out (' + JSON.stringify([cd0.open, cd0.close, cd0.days]) + ')', cd0.close === cd.open && cd0.open === 4200 && cd0.lines.length === 1 && cd0.days.join() === '2026-11-30,2026-12-02,2026-12-03');
ok('no day asked: the last day that has lines (' + cdl.day + ')', cdl.day === '2026-12-03');
ok('vendors of a day: payments apart from the bills that came in, with what is owed to all (' + JSON.stringify(cd.vend) + ')', cd.vend.paid === 400 && cd.vend.pays.length === 1 && cd.vend.pays[0].v === 'USMAN' && cd.vend.billed === 2750 && cd.vend.bills[0].v === 'AL-MU' && /SJ-39372/.test(cd.vend.bills[0].t) && cd.vend.owe === 639000.5 && cd0.vend.pays.length === 0);
const cdw = relay.ctx.acctDay(P1, '', 1); ok('every day at once: the same lines, together the total cash (' + Object.keys(cdw.by).join() + ')', Object.keys(cdw.by).sort().join() === '2026-11-30,2026-12-02' && cdw.by['2026-12-02'].length === 3 && cdl.by === undefined && Math.abs(cd0.open + Object.values(cdw.by).reduce((n, L) => n + L.reduce((m, x) => m + x.a, 0), 0) - cd.main) < 0.01);
ok('what he owes each vendor and every vendor line come with the whole list only (' + JSON.stringify(cdw.vend.bal).slice(0, 90) + ', ' + (cdw.vl || []).length + ' lines)', cdw.vend.bal && typeof cdw.vend.bal['AL-MU'] === 'number' && typeof cdw.vend.bal.USMAN === 'number' && !('TOTAL PAYABLES' in cdw.vend.bal) && cdw.vl.some(x => x.v === 'AL-MU' && x.a > 0 && x.d === '2026-12-02') && cdw.vl.some(x => x.v === 'USMAN' && x.a < 0) && cdl.vend.bal === undefined && cdl.vl === undefined);
// 25 Dec 2026 (Abbas, in Jarvis: "add two more tabs there where I get the actual main cash sheet. I don't need to open my main cash sheet"): with the whole list, the MAIN CASH tab
// itself from its START line down - the cells as the sheet shows them, in the sheet's own order - and the last balance of each cash tab
ok('no MAIN CASH tab in the sheet: the rest still comes, the sheet part is empty (' + JSON.stringify([cdw.mc, cdw.pk]) + ')', cdw.mc === null && cdw.pk.b === 5600 && cdw.pk.f === -4000 && cdl.mc === undefined && cdl.pk === undefined);
const MCR = [['MAIN CASH - ALL CASH'], ['TOTAL CASH NOW', '', 'business account + purchase account', '900'], ['Date', 'Account', 'Description', 'Amount (AED)', 'Balance on that tab', 'Running TOTAL CASH', 'Check'],
  ['20/11/26', 'BUSINESS', 'old line', '5,000.00', '5,000.00', '5,000.00'], ['20/11/26', 'PURCHASE', 'Cash out - AL-MU', '-100.00', '-100.00', '4,900.00'], [],
  ['FROM 30 NOV 2026 - cash starts from 0'], ['Date', 'Account', 'Description', 'Amount (AED)', 'Balance on that tab', 'Running TOTAL CASH', 'Check'],
  ['30/11/26', 'START', 'CASH STARTS FROM 0', '', '', '0.00'], ['30/11/26', 'PURCHASE', 'Cash out - USMAN', '-3,500.00', '-3,600.00', '-3,500.00'],
  ['02/12/26', 'PURCHASE', 'Cash out - STONE', '-400.00', '-4,000.00', '-3,900.00'], ['02/12/26', 'BUSINESS', 'Receipt RV-0090 - MATIULLAH', '700.00', '5,700.00', '-3,200.00'], ['02/12/26', 'BUSINESS', 'Paid - Cafeteria (small vendor)', '-100.00', '5,600.00', '-3,300.00', 'x'], ['', '', '', '', '', '']];
VLB.getSheets().push(sheet(MCR, 'MAIN CASH'));
const cdm = relay.ctx.acctDay(P1, '', 1).mc;
ok('the MAIN CASH tab itself: from its START line down, cell for cell as the sheet shows it, in the sheet\'s own order (' + (cdm && cdm.rows.length) + ' lines)', cdm && cdm.rows.length === 5 && JSON.stringify(cdm.rows) === JSON.stringify(MCR.slice(8, 13).map(r => { const y = r.slice(0, 6); while (y.length < 6) y.push(''); return y; })) && cdm.rows[0][1] === 'START' && cdm.rows[2][2] === 'Cash out - STONE' && cdm.rows[3][1] === 'BUSINESS');
ok('its own headings and its TOTAL CASH NOW come with it; the old lines above START and the empty rows do not (' + JSON.stringify([cdm.now, cdm.head]) + ')', cdm.now === '900' && cdm.head.join('|') === 'Date|Account|Description|Amount (AED)|Balance on that tab|Running TOTAL CASH' && !cdm.rows.some(r => r[2] === 'old line' || r[2] === ''));
ok('without the whole list nothing of the sheet is sent', relay.ctx.acctDay(P1, '2026-12-02').mc === undefined);
const cdn = call('cust', { op: 'cashday', dev: 'aaa', day: '2026-12-02' });
ok('a phone without the owner proof gets no cash figures (' + JSON.stringify(cdn).slice(0, 80) + ')', cdn.ok === false && cdn.open === undefined && !cdn.lines);
let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'PASS ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
