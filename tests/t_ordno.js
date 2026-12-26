// 26 Dec 2026 (Abbas: "When a PDF goes or a specific order is created, you need to also give order numbers ... a different number in the PDF and also in SJ Stock app, just somewhere
// there"): the order's number in the app. The orders go through the REAL relay.gs (it gives the numbers); Slack and the rest are fakes. Harness as in t_offlist.js.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), PW = 'test1234', SHOTS = process.env.SHOTS || '';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: 'cA', idShort: 1, list: 'r', name: 'SJ = **(71536)** (42) pcs __ colour= (2)__(22-OFFICE/20-OFFICE)', attachments: [] }, { id: 'cB', idShort: 2, list: 'r', name: 'SJ = **(96743)** (16) pcs colour= (2)__(8-5/8-5)', attachments: [] }, { id: 'cC', idShort: 3, list: 'r', name: 'SJ = **(70001)** (16) pcs colour= (2)__(8-OFFICE/8-3)', attachments: [] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const F = require(path.join(DIR, 'tools', 'test', 'fakes'));
function world() { const W = F.makeWorld(), rl = F.makeRelay(W, { MEMO_PASSWORD: PW }); return { rl, P: rl.ctx.PropertiesService.getScriptProperties() }; }
let R = world(), OLD = false, FAILADD = false; const pdfs = [], ordReqs = [];
function relay(b) { const req = JSON.parse(b.req || '{}');
  if (b.job === 'bills') { if (req.op === 'list') return { ok: true, bills: [] }; if (req.op === 'get') return { ok: false, error: 'not saved' }; return { ok: true, ref: req.ref, status: req.status }; }
  if (b.job === 'cust') { if (req.op === 'list') return { ok: true, list: [] }; if (req.op === 'get') return { ok: true, found: false }; return { ok: true, names: [] }; }
  if (b.job === 'cchat') { if (/ntfy/.test(req.op)) return { ok: true }; return { ok: true, customers: [], orders: [] }; }
  if (b.job === 'slackpdf2') { pdfs.push(req); return { ok: true, ts: '179.' + pdfs.length }; }
  if (b.job === 'orders') { if (req.op !== 'list') ordReqs.push(req.op); if (FAILADD && req.op === 'add') return { ok: false, error: 'the shop is busy' };
    const j = JSON.parse(R.rl.post(JSON.stringify(b)));
    if (OLD) { delete j.onum; (j.orders || []).forEach(o => { delete o.num; }); }                 // a relay from before the numbers
    return j; }
  if (b.job === 'live') return { ok: true, cards };
  return { ok: true }; }
const srv = http.createServer((rq, rs) => { const u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); }
  const f = path.join(DIR, u.slice(1) || 'memo.html'); if (!/costs?\.enc|costing/.test(u) && fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', u.endsWith('.html') ? 'text/html' : u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
const out = []; const ok = (n, v, x) => { out.push([n, !!v]); if (!v) console.log('   ', JSON.stringify(x === undefined ? '' : x).slice(0, 700)); };
async function phone(br, dev) {
  const pg = await br.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, async r => { const b = JSON.parse(r.request().postData() || '{}'); await new Promise(x => setTimeout(x, 120)); r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(b)) }); });
  await pg.route(/ntfy\.sh|github|wa\.me/, r => r.abort());
  await pg.addInitScript(() => { window.navigator.canShare = () => false; window.open = u => { window.__WA = String(u); return null; };
    window.__FT = []; const ft = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { try { const c = this.canvas; if (!c.__id) c.__id = (window.__CID = (window.__CID || 0) + 1); window.__FT.push([c.__id, String(t)]); } catch (e) {} return ft.apply(this, arguments); }; });
  await pg.goto(URL0); await pg.evaluate(a => { localStorage.setItem('sj_memo_pw', a[0]); localStorage.setItem('sj_me', 'Muhammad'); localStorage.setItem('sj_dev', a[1]); }, [PW, dev]); await pg.reload();
  await pg.waitForSelector('#feed .design:not([hidden])', { timeout: 15000 });
  await pg.click('#nav button[data-nv="stock"]').catch(() => {}); await pg.waitForTimeout(300);
  // the strings drawn on every paper since the last clear: one list per page (canvas)
  const papers = async () => { const ft = await pg.evaluate(() => window.__FT); const by = {}; ft.forEach(x => { (by[x[0]] = by[x[0]] || []).push(x[1]); }); return Object.values(by).filter(l => l.some(t => /^SJ TRADING · /.test(t))); };
  const open = async (nos, name, clear) => { if (clear) { await pg.evaluate(() => { const c = document.getElementById('clr'); if (c) c.click(); }); await pg.waitForTimeout(300); }
    for (const n of nos) for (const r of await pg.$$('article.design[data-no="' + n + '"] .row button[data-d="1"]')) await r.evaluate(b => b.click());
    await pg.fill('#name', name); await pg.evaluate(() => { window.__FT = []; document.getElementById('ok').click(); }); await pg.waitForFunction(() => { const e = document.getElementById('ds'); return e && e.textContent && !/^Preparing/.test(e.textContent); }, null, { timeout: 30000 }); pdfs.length = 0; };
  const press = async b => { const t0 = Date.now(); await pg.evaluate(x => { document.getElementById('slk').textContent = ''; document.getElementById(x).click(); }, b); await pg.waitForFunction(() => /\u2713 Sent|NOT sent/.test(document.getElementById('slk').textContent), null, { timeout: 40000 }); await pg.waitForTimeout(400); return Date.now() - t0; };
  const back = async () => { await pg.evaluate(() => { __sj.navCloseAll(); document.getElementById('done').hidden = true; }); await pg.waitForTimeout(200); };
  return { pg, errs, papers, open, press, back };
}
let URL0;
(async () => {
  await new Promise(r => srv.listen(0, r)); URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch();
  // ================= a relay from before the numbers: nothing changes, nothing waits
  OLD = true; let A = await phone(br, 'devOld'), pg = A.pg;
  await A.open(['71536', '96743'], 'OLD RELAY ONE', true); let ms = await A.press('sendg'); ms += await A.press('sendc'); let pp = await A.papers();
  ok('old relay: the papers go out as before, with no number in their lines', pdfs.length === 3 && pdfs.every(p => !/ORD-/.test(p.text)), pdfs.map(p => p.text.split('\n')[1]));
  ok('old relay: nothing about an order number is drawn on a page', pp.length >= 3 && !pp.some(l => l.some(t => /ORDER NO|^ORD-/.test(t))), pp.map(l => l.slice(0, 3)));
  await pg.evaluate(() => document.querySelector('#nav button[data-nv="orders"]').click()); await pg.waitForTimeout(900); let ob = await pg.evaluate(() => document.getElementById('ordbody').innerText);
  ok('old relay: the Orders list shows the order, with no number', /OLD RELAY ONE/.test(ob) && !/ORD-/.test(ob), ob.slice(0, 200));
  ok('old relay: no page errors', A.errs.length === 0, A.errs); await pg.close();
  // ================= the relay that gives the numbers
  OLD = false; R = world(); ordReqs.length = 0; A = await phone(br, 'devA'); pg = A.pg;
  await A.open(['71536', '96743'], 'Uma ali oman', true);
  let ds0 = await pg.evaluate(() => document.getElementById('ds').textContent); ok('a new memo has no number yet: none is taken for a preview', !/ORD-/.test(ds0) && ordReqs.length === 0 && R.P.getProperty('ONUM_LAST') !== '1', [ds0, ordReqs, R.P.getProperty('ONUM_LAST')]);
  await pg.evaluate(() => { window.__FT = []; }); await A.press('sendg'); pp = await A.papers(); let pick = pp.filter(l => l.some(t => /GODOWN PICK LIST/.test(t)));
  ok('GODOWN: the pick list in Slack ends its second line with the number', pdfs.length === 1 && pdfs[0].to === 'godown' && / · 8 pcs · sent by Muhammad · ORD-0001$/.test(pdfs[0].text.split('\n')[1]) && /^\*GODOWN PICK LIST\* — Uma ali oman$/.test(pdfs[0].text.split('\n')[0]), pdfs.map(p => p.text));
  ok('GODOWN: every page of the pick list carries the number, top right', pick.length >= 1 && pick.every(l => l.includes('ORD-0001') && l.includes('ORDER NO.')), pick.map(l => l.slice(0, 5)));
  let o1 = JSON.parse(R.P.getProperty(Object.keys(R.P.getProperties()).find(k => /^ORD_/.test(k))));
  ok('the shop saved the order as number 1, before the paper went', o1.num === 1 && o1.name === 'Uma ali oman' && ordReqs[0] === 'add', [o1.num, ordReqs]);
  ds0 = await pg.evaluate(() => document.getElementById('ds').textContent); ok('the memo on the screen was drawn again with the number', /^ORD-0001 · Total/.test(ds0), ds0);
  await pg.evaluate(() => { window.__FT = []; }); pdfs.length = 0; await A.press('sendc'); pp = await A.papers();
  ok('CUSTOMER: the memo and the office paper end their second line with the same number', pdfs.length === 2 && /^\*ORDER MEMO\*/.test(pdfs[0].text) && /sent by Muhammad · ORD-0001$/.test(pdfs[0].text.split('\n')[1]) && /^\*GET READY IN THE OFFICE\*/.test(pdfs[1].text) && /sent by Muhammad · ORD-0001$/.test(pdfs[1].text.split('\n')[1]), pdfs.map(p => p.text.split('\n').slice(0, 2)));
  ok('CUSTOMER: the office paper carries it too', pp.filter(l => l.some(t => /GET READY IN THE OFFICE/.test(t))).every(l => l.includes('ORD-0001')) && pp.some(l => l.some(t => /GET READY IN THE OFFICE/.test(t))), pp.map(l => l.slice(0, 4)));
  ok('still one order, still number 1', R.P.getProperty('ONUM_LAST') === '1' && Object.keys(R.P.getProperties()).filter(k => /^ORD_/.test(k)).length === 1, R.P.getProperty('ONUM_LAST'));
  if (SHOTS) { const u = await pg.evaluate(async () => { const p = await __sj.drawPages(); return p[0].toDataURL('image/png'); }); fs.writeFileSync(path.join(SHOTS, 'memo-page.png'), Buffer.from(u.split(',')[1], 'base64'));
    const u2 = await pg.evaluate(async () => { const p = await __sj.drawPages({ st: __sj.gdSel(), pick: true }); return p[0].toDataURL('image/png'); }); fs.writeFileSync(path.join(SHOTS, 'pick-page.png'), Buffer.from(u2.split(',')[1], 'base64')); }
  { const ov = await pg.evaluate(async () => { const c = document.createElement('canvas').getContext('2d'); c.font = '600 26px Arial'; const t = c.measureText('SJ TRADING · GODOWN PICK LIST · قائمة السحب من المستودع').width, t2 = c.measureText('SJ TRADING · GET READY IN THE OFFICE · تجهيز في المكتب').width; c.font = 'bold 30px Arial'; const n = c.measureText('ORD-0001').width; c.font = '22px Arial'; const l = c.measureText('ORDER NO.').width; return [60 + t, 60 + t2, 1240 - 60 - n - 14 - l]; }); ok('on the pick list and the office paper the words in front of the number do not run into the title', ov[0] + 28 < ov[2] && ov[1] + 28 < ov[2], ov); }
  // the Orders list and the order's own screen
  await A.back(); await pg.evaluate(() => document.querySelector('#nav button[data-nv="orders"]').click()); await pg.waitForTimeout(900); ob = await pg.evaluate(() => document.getElementById('ordbody').innerText);
  ok('Orders list: the order shows its number', /Uma ali oman/.test(ob) && /ORD-0001 · 2 designs · 16 pcs/.test(ob.replace(/\n/g, ' ')), ob.slice(0, 260));
  let w = await pg.evaluate(() => { const e = document.querySelector('#ordbody .ono'), r = e.getBoundingClientRect(); return [parseFloat(getComputedStyle(e).fontSize), r.right <= innerWidth, document.documentElement.scrollWidth <= innerWidth + 1]; });
  ok('Orders list: the number is readable and nothing is wider than the screen', w[0] >= 12 && w[1] && w[2], w);
  await pg.evaluate(() => document.querySelector('#ordbody .ohd').click()); await pg.waitForTimeout(1200); let hd = await pg.evaluate(() => { const e = document.querySelector('.ophead'); return e ? e.innerText.replace(/\n/g, ' | ') : ''; });
  ok('the order\'s own screen shows the number under the name', /Uma ali oman/.test(hd) && /ORD-0001 · /.test(hd), hd); if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'order-screen.png') });
  w = await pg.evaluate(() => { const e = document.querySelector('.ophead .ono'); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; }); ok('there the number is as small as the line it stands in', w > 0 && w <= 13, w);
  // a second customer, sent straight to #customer: its own number, on the memo that goes
  await pg.evaluate(() => { __sj.navCloseAll(); document.querySelector('#nav button[data-nv="stock"]').click(); }); await pg.waitForTimeout(400);
  await A.open(['96743'], 'Salman oman', true); await pg.evaluate(() => { window.__FT = []; }); await A.press('sendc'); pp = await A.papers(); let memo = pp.filter(l => l.some(t => /^SJ TRADING · ORDER MEMO$/.test(t)));
  ok('the next customer: number 2, in the memo\'s line', pdfs.length === 1 && /ORDER MEMO\* — Salman oman/.test(pdfs[0].text) && /· ORD-0002$/.test(pdfs[0].text.split('\n')[1]), pdfs.map(p => p.text));
  ok('the memo that went was drawn again with number 2 on every page', memo.length >= 1 && memo.every(l => l.includes('ORD-0002')) && /^ORD-0002 · Total/.test(await pg.evaluate(() => document.getElementById('ds').textContent)), memo.map(l => l.slice(0, 5)));
  // the same order changed and sent again: the same number, known before anything is pressed
  await A.back(); await A.open(['70001'], 'Salman oman', false); ds0 = await pg.evaluate(() => document.getElementById('ds').textContent);
  ok('the same order opened again: its number is on the memo at once', /^ORD-0002 · Total/.test(ds0), ds0); const n0 = ordReqs.length; ms = await A.press('sendc');
  ok('sent again: still number 2, and no third number was taken', /· ORD-0002$/.test(pdfs[pdfs.length - 1].text.split('\n')[1]) || pdfs.some(p => /ORDER MEMO/.test(p.text) && /· ORD-0002$/.test(p.text.split('\n')[1])), pdfs.map(p => p.text.split('\n')[1]));
  ok('the shop still has two orders and the last number is 2', R.P.getProperty('ONUM_LAST') === '2' && Object.keys(R.P.getProperties()).filter(k => /^ORD_/.test(k)).length === 2, R.P.getProperty('ONUM_LAST'));
  let ct = await pg.evaluate(() => __sj.orderText()); ok('the copied text names the number', /Salman oman · .* · ORD-0002/.test(ct.split('\n')[1]), ct.split('\n').slice(0, 3));
  // Share PDF (the phone's own share): a new order gets its number before the PDF is handed over
  await A.back(); await A.open(['71536'], 'Zed', true); await pg.evaluate(() => { window.__WA = ''; window.__FT = []; document.getElementById('send').click(); }); await pg.waitForFunction(() => !!window.__WA, null, { timeout: 20000 }); pp = await A.papers();
  let wa = decodeURIComponent(await pg.evaluate(() => window.__WA));
  ok('Share PDF: the order is number 3 and the shared words name it', /Zed · .* · ORD-0003/.test(wa) && R.P.getProperty('ONUM_LAST') === '3', wa.slice(0, 160));
  ok('Share PDF: the PDF that is handed over was drawn with the number', pp.some(l => l.includes('SJ TRADING · ORDER MEMO') && l.includes('ORD-0003')) && /^ORD-0003/.test(await pg.evaluate(() => document.getElementById('ds').textContent)), pp.map(l => l.slice(0, 4)));
  // the shop cannot save the order just now: the paper still goes, without a number, and nothing hangs
  FAILADD = true; await A.back(); await A.open(['96743'], 'No luck', true); await pg.evaluate(() => { window.__FT = []; }); ms = await A.press('sendc'); FAILADD = false;
  ok('the shop cannot save the order: the memo still goes, without a number, at once', pdfs.length === 1 && !/ORD-/.test(pdfs[0].text) && ms < 7000, [pdfs.map(p => p.text.split('\n')[1]), ms]);
  // a second phone takes the next number, never the same
  const B2 = await phone(br, 'devB'); await B2.open(['71536'], 'From the other phone', true); await B2.pg.evaluate(() => { window.__FT = []; }); await B2.press('sendc');
  const all = Object.keys(R.P.getProperties()).filter(k => /^ORD_/.test(k)).map(k => JSON.parse(R.P.getProperty(k))).map(o => o.name + ':' + o.num).sort();
  ok('another phone: its order takes the next number', /· ORD-0004$/.test(pdfs[pdfs.length - 1].text.split('\n')[1]) && new Set(all.map(x => x.split(':')[1])).size === all.length, [pdfs[pdfs.length - 1].text.split('\n')[1], all]);
  if (SHOTS) { await pg.waitForTimeout(1500); await pg.evaluate(() => { __sj.navCloseAll(); document.getElementById('done').hidden = true; document.querySelector('#nav button[data-nv="orders"]').click(); }); await pg.waitForTimeout(1200); await pg.screenshot({ path: path.join(SHOTS, 'orders-list.png') }); }
  ok('no page errors', A.errs.length === 0 && B2.errs.length === 0, [A.errs, B2.errs]);
  await br.close(); srv.close();
  out.forEach(o => console.log((o[1] ? 'PASS ' : 'FAIL ') + o[0])); console.log(out.filter(o => o[1]).length + ' passed, ' + out.filter(o => !o[1]).length + ' failed');
  process.exit(out.every(o => o[1]) ? 0 : 1);
})().catch(e => { console.log('CRASH', e.message.slice(0, 800)); process.exit(2); });
