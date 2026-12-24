// 24 Dec 2026: his papers on the DETAILS board (relay job "docs"). Real relay.gs + a small fake Trello: owner proof only, that board only, never twice.
const path = require('path'), crypto = require('crypto'), F = require(path.join(__dirname, '..', 'tools', 'test', 'fakes'));
const PW = 'shop-test-pw', CHK = crypto.createHmac('sha256', 'owner-test').update('sj-vault-owner').digest('hex');
const W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW, FACTORY_PASSWORD: 'facpw', TRELLO: 'r', TRELLO_W: 'w', FAC_CLOSE_V: '1', VAULT_CHK: crypto.createHash('sha256').update(CHK).digest('hex') });
const BD = '64309f0e0cb68d4d178c54fc', L1 = 'a'.repeat(24), C1 = 'b'.repeat(24), A1 = 'c'.repeat(24), OTH = 'd'.repeat(24), CALLS = [];
const cards = { [C1]: { id: C1, idBoard: BD, idList: L1, name: 'TRADE LICENSE ', pos: 1, due: null, attachments: [{ id: A1, name: 'old.pdf', mimeType: 'application/pdf', bytes: 5, date: '2025-01-01T00:00:00Z', isUpload: true, url: 'https://trello.com/f/old.pdf' }, { id: 'e'.repeat(24), name: 'link', url: 'https://eservices.example.ae/licence', isUpload: false }] }, [OTH]: { id: OTH, idBoard: 'x', idList: 'y', name: 'SJ-1', attachments: [] } };
let n = 0; const R = (o, c) => ({ getResponseCode: () => c || 200, getContentText: () => typeof o === 'string' ? o : JSON.stringify(o), getBlob: () => ({ getBytes: () => Buffer.from('PDF!!') }) });
const plain0 = relay.ctx.UrlFetchApp.fetch, AWAY = [], plain = (url, o) => { if (/example\.ae/.test(url)) { AWAY.push([url, JSON.stringify(o || {})]); return R('x'); } return plain0(url, o); };
relay.ctx.UrlFetchApp.fetch = (url, o) => { const u = new URL(url); if (!/trello\.com$/.test(u.hostname)) return plain(url, o); const m = String((o || {}).method || 'get').toUpperCase(), s = u.pathname.replace(/^\/1/, '').split('/').filter(Boolean), q = Object.fromEntries(u.searchParams); CALLS.push(m + ' ' + s.join('/'));
  if (u.hostname === 'trello.com') return /oauth_token/.test((o.headers || {}).Authorization || '') ? R('PDF!!') : R('no', 401);
  if (s[0] === 'boards') return s[1] !== BD ? R('no', 404) : R(s[2] === 'lists' ? [{ id: L1, name: 'MUGHAL' }] : Object.values(cards).filter(c => c.idBoard === BD));
  if (m === 'POST' && s.length === 1) { const id = ('f' + (++n)).padEnd(24, '0'); cards[id] = { id, idBoard: BD, idList: q.idList, name: q.name, pos: 9, attachments: [] }; return R(cards[id]); }
  const c = cards[s[1]]; if (!c) return R('no card', 404); if (m === 'PUT') { const bd = o.payload && typeof o.payload === 'string' ? JSON.parse(o.payload) : q; c.due = bd.due || null; return R(c); }
  if (s[2] === 'attachments' && m === 'POST') { const a = { id: ('9' + (++n)).padEnd(24, '0'), name: o.payload.name, mimeType: 'application/pdf', isUpload: true, bytes: 9, date: 'x' }; c.attachments.push(a); return R(a); }
  if (s[2] === 'attachments') return s[3] ? R(c.attachments.find(a => a.id === s[3]) || 'no') : R(c.attachments); return R(c); };
const call = (o, chk) => { const req = JSON.stringify(Object.assign({ t: Date.now(), chk: chk === undefined ? CHK : chk }, o)); return JSON.parse(relay.post(JSON.stringify({ job: 'docs', req, sig: crypto.createHmac('sha256', PW).update(req).digest('hex') }))); };
const fac = o => { const req = JSON.stringify(Object.assign({ t: Date.now(), who: 'Ibrahim' }, o)); return JSON.parse(relay.post(JSON.stringify({ job: 'fac', req, sig: crypto.createHmac('sha256', 'facpw').update(req).digest('hex') }))); };
const out = [], ok = (t, v, x) => out.push([t, !!v, x]); let r;
ok('without the owner proof nothing opens', !call({ op: 'list' }, '').ok && !call({ op: 'list' }, 'z'.repeat(64)).ok && !CALLS.length);
r = call({ op: 'list' }); ok('the list: names and files, a link is said to be a link with its address', r.ok && r.lists[0][1] === 'MUGHAL' && r.cards.length === 1 && r.cards[0].files.length === 2 && !r.cards[0].files[0].url && r.cards[0].files[1].type === 'link' && /example\.ae/.test(r.cards[0].files[1].url), r);
r = call({ op: 'get', card: C1, att: 'e'.repeat(24) }); ok('a link is never fetched, so his Trello key never goes to another website', !r.ok && /a link/.test(r.error) && !AWAY.length, [r, AWAY]);
r = call({ op: 'get', card: C1, att: A1 }); ok('a file comes whole', r.ok && Buffer.from(r.b64, 'base64').toString() === 'PDF!!', r);
ok('a card of another board is refused', !call({ op: 'get', card: OTH, att: A1 }).ok && !call({ op: 'add', card: OTH, b64: 'QQ==' }).ok && !call({ op: 'due', card: OTH, due: '2027-01-01' }).ok);
r = call({ op: 'add', card: C1, name: 'Trade license.pdf', b64: 'QUJD', due: '2028-01-20', rid: 'one' }); ok('added, the old one stays, end date on the card', r.ok && cards[C1].attachments.length === 3 && /^2028-01-20/.test(cards[C1].due), r);
call({ op: 'add', card: C1, name: 'Trade license.pdf', b64: 'QUJD', rid: 'one' }); ok('sent again: not twice', cards[C1].attachments.length === 3);
r = call({ op: 'add', list: L1, title: 'Bank statements', b64: 'QUJD', rid: 'two' }); ok('a new card on the right list', r.ok && r.made && cards[r.card].name === 'Bank statements' && cards[r.card].idList === L1, r);
ok('a list that is not on the board is refused', !call({ op: 'add', list: 'e'.repeat(24), title: 'x', b64: 'QUJD' }).ok);
ok('end date off', call({ op: 'due', card: C1, due: '' }).ok && !cards[C1].due); ok('a wrong date is refused', !call({ op: 'due', card: C1, due: '20 Jan' }).ok);
r = fac({ op: 'atts', card: C1 }); ok('the factory app cannot open them', !r.ok && /not a factory card/.test(r.error), r); ok('it still opens a factory card', fac({ op: 'atts', card: OTH }).ok);
ok('nothing is ever deleted', !CALLS.some(c => /^DELETE/.test(c)));
out.forEach(o => console.log((o[1] ? 'PASS ' : 'FAIL ') + o[0], o[1] ? '' : JSON.stringify(o[2] || '').slice(0, 300))); console.log(out.filter(o => o[1]).length + ' passed, ' + out.filter(o => !o[1]).length + ' failed'); process.exit(out.every(o => o[1]) ? 0 : 1);
