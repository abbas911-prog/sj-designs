// 25 Dec 2026: an order's lines in the REAL relay.gs. The app has sent the line's Trello card and photo since 31 Oct, but the relay kept only number, pieces, colours, row and place: the green
// button's colour check (13 Dec) never found its order, and a design that was sold out had no photo in Orders. Now both are kept, as long as the order fits in one saved value (9 KB).
const path = require('path'), crypto = require('crypto'), F = require(path.join(__dirname, '..', 'tools', 'test', 'fakes'));
const PW = 'shop-test-pw', W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW }), P = relay.ctx.PropertiesService.getScriptProperties();
const call = o => { const req = JSON.stringify(Object.assign({ t: Date.now(), dev: 'stf', by: 'Muhammad' }, o)); return JSON.parse(relay.post(JSON.stringify({ job: 'orders', req, sig: crypto.createHmac('sha256', PW).update(req).digest('hex') }))); };
const out = []; const ok = (t, v, x) => { out.push([t, !!v]); if (!v) console.log('   ', JSON.stringify(x === undefined ? '' : x).slice(0, 500)); };
const id = n => ('6b' + '0'.repeat(22) + n).slice(-24).replace(/^../, '6b');
let r = call({ op: 'add', id: 'o1', name: 'Uma', pcs: 12, items: [{ no: '24719-3', card: id(7), ph: id(8), pcs: 12, c: 'C1 6, C2 6', row: 'row 5', loc: 'g' }, { no: '1', card: '<script>', ph: 'x'.repeat(24), pcs: 1, c: '', loc: 'zz' }] }), a = r.orders[0].items;
ok('the card and the photo of a line are kept', a[0].card === id(7) && a[0].ph === id(8) && a[0].no === '24719-3' && a[0].pcs === 12 && a[0].c === 'C1 6, C2 6' && a[0].row === 'row 5' && a[0].loc === 'g', a[0]);
ok('anything that is not a Trello id is not saved', a[1].card === '' && a[1].ph === '' && a[1].loc === '', a[1]);
const big = n => Array.from({ length: n }, (_, i) => ({ no: '5' + (1000 + i), card: id(i), ph: id(900 + i), pcs: 40, c: 'C1 8, C2 8, C3 8, C4 8, C5 8', row: 'row 5', loc: 'g' }));
r = call({ op: 'add', id: 'o2', name: 'A long order', pcs: 1600, items: big(40) }); a = r.orders.find(o => o.id === 'o2').items; const s2 = P.getProperty('ORD_o2');
ok('40 designs: every line is there with its card, in one value under 9 KB', a.length === 40 && a.every((x, i) => x.card === id(i) && x.c.length > 20) && s2.length < 9000, [a.length, s2.length]);
r = call({ op: 'add', id: 'o3', name: '\u0634\u0631\u0643\u0629 \u0637\u0648\u064a\u0644\u0629', pcs: 2400, items: big(60) }); a = r.orders.find(o => o.id === 'o3').items; const s3 = P.getProperty('ORD_o3');
ok('60 designs: every line is there, the value still fits', a.length === 60 && a.every(x => x.no && x.pcs === 40 && x.c === 'C1 8, C2 8, C3 8, C4 8, C5 8') && Buffer.byteLength(s3) < 9216, [a.length, Buffer.byteLength(s3)]);
r = call({ op: 'tick', id: 'o1', step: 's2', on: true, by: 'Muhammad' }); a = r.orders.find(o => o.id === 'o1');
ok('a tick keeps them', a.steps.s2 && a.items[0].card === id(7) && a.items[0].ph === id(8), a);
r = call({ op: 'add', id: 'o1', name: 'Uma', pcs: 12, items: [{ no: '24719-3', pcs: 12, c: 'C1 6, C2 6' }] }); ok('an app that sends none still works', r.ok && r.orders.find(o => o.id === 'o1').items[0].card === '', r.orders);
out.forEach(o => console.log((o[1] ? 'PASS ' : 'FAIL ') + o[0])); console.log(out.filter(o => o[1]).length + ' passed, ' + out.filter(o => !o[1]).length + ' failed');
if (!out.every(o => o[1])) process.exit(1);
