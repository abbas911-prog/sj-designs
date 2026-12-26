// my.html, the general loader of a customer's page (26 Dec 2026): besides ?c=<page code> it takes a bill's own link ?b=<bill number>.<12 letters>
// (the block on a green invoice of the SJ app). Since the evening of 26 Dec it asks the relay with job mybill (a POST, nothing signed) and gets the bill
// and the customer's page: the page is shown with YOUR BILL on top, a bill without a page is shown alone. Checks: the old ?c= link asks exactly as
// before; ?b= asks {job: mybill, b}; what comes back is shown; no answer / a link that is not a bill link says "not ready" and asks nothing it should
// not; what the relay sends is shown as text, never run. (The real relay.gs behind it: t_pgapp.js.)
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const DIR = path.join(__dirname, '..');
const srv = http.createServer((rq, rs) => { const u = rq.url.split('?')[0], f = path.join(DIR, u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', 'text/html'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
const PAGE = '<div id="wrap"><h1 id="hi">his page</h1><div id="oldn" hidden></div><form id="qf"><input id="q"></form><div id="got"></div></div><script>document.getElementById("qf").addEventListener("submit",function(e){e.preventDefault();document.getElementById("got").textContent="searched "+document.getElementById("q").value;});<\/script>';
const BILL = { ref: 'INV-0125', date: '2026-12-26', pcs: 52, total: 3980, l: [{ n: 'SJ-71536', no: '71536', q: 40, r: 70, a: 2800, ph: '6b2c083d61588d76f6acacff' }, { n: 'SJ-75308-B', no: '75308-B', q: 12, r: 98.5, a: 1182, ph: '' }, { n: '<img src=x onerror="window.__x=1">', no: '', q: 0, r: 0, a: 0, ph: '' }] };
(async () => {
  await new Promise(r => srv.listen(0, r)); const U = 'http://localhost:' + srv.address().port + '/my.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const asked = [], errs = []; let answer = { ok: true, page: PAGE };
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/script\.google\.com/, r => { const q = r.request(); asked.push(q.method() === 'POST' ? 'POST ' + q.postData() : q.url().split('/exec')[1]); r.fulfill({ contentType: 'application/json', body: JSON.stringify(answer) }); });
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await pg.route(/github\.io|wa\.me/, r => /\/thumbs\/[0-9a-f]{24}\.jpg$/.test(r.request().url()) ? r.fulfill({ contentType: 'image/png', body: PNG }) : r.abort());
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  const open = async q => { asked.length = 0; await pg.goto(U + q); await pg.waitForTimeout(700); return { asked: asked.slice(), hi: await pg.$('#hi') ? 1 : 0, txt: await pg.evaluate(() => document.body.innerText), bill: await pg.evaluate(() => (document.getElementById('sjbill') || {}).innerText || '') }; };
  let r = await open('?c=R8dPmUXx490Q');
  ok('?c=<page code>: asks the relay exactly as before and shows the page, no bill block', r.asked.length === 1 && r.asked[0] === '?op=cget&pg=R8dPmUXx490Q' && r.hi && !r.bill);
  answer = { ok: true, bill: BILL, who: 'Khalid Benghazi', page: PAGE }; r = await open('?b=INV-0125.Ab3dE5gH1jK2');
  ok('?b=<bill>.<letters>: one POST {job: mybill, b: INV-0125.Ab3dE5gH1jK2}', r.asked.length === 1 && r.asked[0] === 'POST ' + JSON.stringify({ job: 'mybill', b: 'INV-0125.Ab3dE5gH1jK2' }));
  const pos = await pg.evaluate(() => { const b = document.getElementById('sjbill'), o = document.getElementById('oldn'), h = document.getElementById('hi'); return !!(b && o && (h.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) && (b.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING)); });
  ok('his page is shown with YOUR BILL on it, above the catalogue (' + r.bill.replace(/\n+/g, ' | ').slice(0, 80) + ')', r.hi && pos && /YOUR BILL/i.test(r.bill) && /فاتورتك/.test(r.bill) && /INV-0125/.test(r.bill) && /26 Dec 2026/.test(r.bill));
  ok('the lines as on his paper: number, pieces, price; pieces and total at the foot', /SJ-71536\s+40 pcs · 70 AED/.test(r.bill) && /SJ-75308-B\s+12 pcs · 98\.50 AED/.test(r.bill) && /52 pcs\s+3,980 AED/.test(r.bill));
  ok('a design\'s photo comes from the site\'s own photos; a line without a number has no Order again', (await pg.$$eval('#sjbill img', a => a.map(i => i.getAttribute('src')))).join() === 'https://abbas911-prog.github.io/sj-designs/thumbs/6b2c083d61588d76f6acacff.jpg' && (await pg.$$('#sjbill [data-again]')).length === 2);
  ok('no Paid mark unless the relay says the bill was paid in full', !(await pg.$('#sjbill .sjb-pd')));
  ok('text from the relay is shown as text, never run', (await pg.evaluate(() => window.__x)) === undefined && /<img src=x/.test(r.bill));
  await pg.click('#sjbill [data-again="75308"]'); await pg.waitForTimeout(200);
  ok('Order again puts the design into the page\'s own search and starts it', (await pg.$eval('#got', e => e.textContent)) === 'searched 75308');
  r = await open('?b=INV-0125.Ab3dE5gH1jK2&fbclid=xyz');
  ok('something added behind the link by an app does not break it', r.asked[0] === 'POST ' + JSON.stringify({ job: 'mybill', b: 'INV-0125.Ab3dE5gH1jK2' }) && r.hi && /INV-0125/.test(r.bill));
  answer = { ok: true, bill: Object.assign({}, BILL, { sub: 3982, x: [['Cargo', 100]], ds: 102, total: 3980, pd: 1 }), who: 'Khalid Benghazi', page: '' }; r = await open('?b=INV-0125.Ab3dE5gH1jK2');
  ok('a bill paid in full carries "Paid · مدفوع" beside its number', /Paid/.test(await pg.$eval('#sjbill .sjb-pd', e => e.textContent)) && /مدفوع/.test(r.bill));
  ok('no page yet: the bill alone with his name, "being prepared", a WhatsApp button; the small lines of the bill', !r.hi && /Khalid Benghazi/.test(r.txt) && /being prepared/.test(r.txt) && /قيد التجهيز/.test(r.txt) && /Ask us on WhatsApp/.test(r.txt) && /Cargo\s+100/.test(r.bill) && /−102/.test(r.bill) && (await pg.$$('#sjbill a[href^="https://wa.me/971562529222"]')).length === 2);
  answer = { ok: true, bill: Object.assign({}, BILL, { l: Array.from({ length: 9 }, (x, i) => ({ n: 'SJ-1000' + i, no: '1000' + i, q: 4, r: 50, a: 200, ph: '' })) }), who: '', page: '' }; r = await open('?b=INV-0125.Ab3dE5gH1jK2');
  const vis = () => pg.$$eval('#sjbill .sjb-l', a => a.filter(x => x.offsetParent !== null).length);
  const v0 = await vis(); await pg.click('#sjbill [data-all]'); await pg.waitForTimeout(150);
  ok('a long bill shows its first 4 designs and "Show all 9 designs"; a cash bill has no name and no "your page" line', v0 === 4 && (await vis()) === 9 && !/being prepared/.test(r.txt) && !(await pg.$('.tp h1')));
  answer = { ok: false, error: 'bad request' }; r = await open('?b=INV-0125.Ab3dE5gH1jK2');
  ok('a relay that does not know bill links yet: "This link is not ready", in Arabic too', r.asked.length === 1 && !r.hi && !r.bill && /This link is not ready/.test(r.txt) && /الرابط غير جاهز/.test(r.txt));
  answer = { ok: false, busy: true }; r = await open('?b=INV-0125.Ab3dE5gH1jK2');
  ok('too many opens in a minute: "open the link again in a minute"', /again in a minute/.test(r.txt) && /بعد دقيقة/.test(r.txt));
  answer = { ok: true, bill: BILL, page: PAGE };
  for (const q of ['?b=INV-0125', '?b=INV-0125.short', '?b=<script>.Ab3dE5gH1jK2', '?b=INV-0125.Ab3dE5gH1jK2x', '']) { r = await open(q); ok('not a bill link (' + (q || 'nothing') + '): nothing is asked, "not ready"', r.asked.length === 0 && !r.hi && /not ready/.test(r.txt)); }
  ok('no page errors', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
