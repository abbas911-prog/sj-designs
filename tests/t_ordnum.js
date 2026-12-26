// 26 Dec 2026 (Abbas: "When a PDF goes or a specific order is created, you need to also give order numbers ... Every order that we get is going to be a different number in the PDF and
// also in SJ Stock app"): the order numbers in the REAL relay.gs. One series for the shop, given at the order's first save, kept for good, never given twice; the orders made before
// the numbers are numbered once, oldest first.
const path = require('path'), crypto = require('crypto'), F = require(path.join(__dirname, '..', 'tools', 'test', 'fakes'));
const PW = 'shop-test-pw';
const mk = () => { const W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW }), P = relay.ctx.PropertiesService.getScriptProperties();
  const call = o => { const req = JSON.stringify(Object.assign({ t: Date.now(), dev: 'stf', by: 'Muhammad' }, o)); return JSON.parse(relay.post(JSON.stringify({ job: 'orders', req, sig: crypto.createHmac('sha256', PW).update(req).digest('hex') }))); };
  return { P, call }; };
const out = []; const ok = (t, v, x) => { out.push([t, !!v]); if (!v) console.log('   ', JSON.stringify(x === undefined ? '' : x).slice(0, 600)); };
const it = n => [{ no: String(n), pcs: 8, c: 'C1 8', loc: 'g' }];
const nums = r => r.orders.map(o => o.id + ':' + o.num).sort().join(' ');

// ---- a shop that already has orders, made before the numbers
let { P, call } = mk();
const old = (id, created, extra) => P.setProperty('ORD_' + id, JSON.stringify(Object.assign({ id, created, by: 'Muhammad', steps: {}, name: 'Customer ' + id, items: it(1), pcs: 8, upd: created, del: 0 }, extra || {})));
old('c', 3000); old('a', 1000); old('b', 2000, { steps: { s1: { by: 'x', t: 1 }, s2: { by: 'x', t: 1 }, s3: { by: 'x', t: 1 }, bill: { by: 'x', t: 1 }, dn: { by: 'x', t: 1 }, sent: { by: 'x', t: 1 } }, done: Date.now() - 864e5 }); old('gone', 1500, { del: Date.now() - 864e5 });
let r = call({ op: 'list' });
ok('the orders made before the numbers are numbered once, oldest first (a completed one too)', nums(r) === 'a:1 b:2 c:3', nums(r));
ok('a deleted order gets none, and the last number is kept', !JSON.parse(P.getProperty('ORD_gone')).num && P.getProperty('ONUM_LAST') === '3', [P.getProperty('ORD_gone'), P.getProperty('ONUM_LAST')]);
ok('the answer says the shop gives numbers, and lists only orders', r.onum === 1 && r.orders.length === 3 && r.orders.every(o => o && typeof o === 'object' && o.id), r.orders.map(o => typeof o));
r = call({ op: 'list' }); ok('asking again changes nothing', nums(r) === 'a:1 b:2 c:3' && P.getProperty('ONUM_LAST') === '3', nums(r));
r = call({ op: 'add', id: 'n1', name: 'Uma ali oman', pcs: 8, items: it(27846) });
ok('a new order takes the next number', r.orders.find(o => o.id === 'n1').num === 4 && r.onum === 1, nums(r));
r = call({ op: 'add', id: 'n2', name: 'Salman oman', pcs: 8, items: it(18634), dev: 'other', by: 'Abbas' });
ok('the next order, from another phone, takes the one after', r.orders.find(o => o.id === 'n2').num === 5, nums(r));
r = call({ op: 'add', id: 'n1', name: 'Uma ali oman', pcs: 16, items: it(27846).concat(it(46209)) });
ok('an order that is changed keeps its number', r.orders.find(o => o.id === 'n1').num === 4 && r.orders.find(o => o.id === 'n1').items.length === 2 && P.getProperty('ONUM_LAST') === '5', nums(r));
r = call({ op: 'tick', id: 'n1', step: 's1', on: true }); r = call({ op: 'link', id: 'n1', gts: '1798142503.362989', bill: 'INV-0131' });
ok('a tick and a link keep it', r.orders.find(o => o.id === 'n1').num === 4 && r.orders.find(o => o.id === 'n1').steps.s1 && r.orders.find(o => o.id === 'n1').bill === 'INV-0131', r.orders.find(o => o.id === 'n1'));
r = call({ op: 'add', id: 'a', name: 'Customer a', pcs: 8, items: it(1) });
ok('an old order that is sent again keeps the number it was given', r.orders.find(o => o.id === 'a').num === 1, nums(r));
r = call({ op: 'del', id: 'n2' });
ok('a deleted order leaves the list', !r.orders.find(o => o.id === 'n2') && r.onum === 1, nums(r));
r = call({ op: 'add', id: 'n3', name: 'Zed', pcs: 8, items: it(96743) });
ok('its number is never given again', r.orders.find(o => o.id === 'n3').num === 6 && JSON.parse(P.getProperty('ORD_n2')).num === 5, nums(r));
const all = r.orders.map(o => o.num); ok('no two orders share a number', new Set(all).size === all.length && all.every(n => n > 0), all);
const big = Array.from({ length: 60 }, (_, i) => ({ no: '5' + (1000 + i), card: ('6b' + '0'.repeat(22) + i).slice(-24).replace(/^../, '6b'), ph: ('6b' + '0'.repeat(22) + (900 + i)).slice(-24).replace(/^../, '6b'), pcs: 40, c: 'C1 8, C2 8, C3 8, C4 8, C5 8', row: 'row 5', loc: 'g' }));
r = call({ op: 'add', id: 'n4', name: 'A very long order', pcs: 2400, items: big });
ok('a very long order has its number too, and still fits', r.orders.find(o => o.id === 'n4').num === 7 && r.orders.find(o => o.id === 'n4').items.length === 60 && Buffer.byteLength(P.getProperty('ORD_n4')) < 9216, Buffer.byteLength(P.getProperty('ORD_n4')));
r = call({ op: 'tick', id: 'nope', step: 's1', on: true }); ok('a tick on an order that is not there gives no number away', r.ok === false && P.getProperty('ONUM_LAST') === '7', [r, P.getProperty('ONUM_LAST')]);

// ---- a shop with no orders yet
({ P, call } = mk());
r = call({ op: 'list' }); ok('an empty shop: nothing to number, the list is empty', r.ok && r.orders.length === 0 && r.onum === 1 && P.getProperty('ONUM_LAST') === '0', [r.orders, P.getProperty('ONUM_LAST')]);
r = call({ op: 'add', id: 'f1', name: 'First', pcs: 8, items: it(1) }); ok('its first order is number 1', r.orders[0].num === 1, r.orders);
r = call({ op: 'add', id: 'f2', name: 'Second', pcs: 8, items: it(2) }); r = call({ op: 'add', id: 'f3', name: 'Third', pcs: 8, items: it(3) });
ok('then 2 and 3', nums(r) === 'f1:1 f2:2 f3:3', nums(r));

// ---- a shop whose very first request after the new code is a new order
({ P, call } = mk());
P.setProperty('ORD_x', JSON.stringify({ id: 'x', created: 500, by: 'M', steps: {}, name: 'Before', items: it(1), pcs: 8, del: 0 }));
r = call({ op: 'add', id: 'y', name: 'After', pcs: 8, items: it(2) });
ok('the old order is numbered first, the new one after it', nums(r) === 'x:1 y:2', nums(r));

out.forEach(o => console.log((o[1] ? 'PASS ' : 'FAIL ') + o[0])); console.log(out.filter(o => o[1]).length + ' passed, ' + out.filter(o => !o[1]).length + ' failed');
if (!out.every(o => o[1])) process.exit(1);
