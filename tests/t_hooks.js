// 20 Dec 2026: the big relay file calls into Jarvis's own files of the same Apps Script project (SJTC10DEC.gs). Abbas pastes the WHOLE
// relay.gs, so every one of these places must be in it - a paste of 2026-12-20a came without them and the live cash entry stopped.
const fs = require('fs'), s = fs.readFileSync(__dirname + '/../tools/relay.gs', 'utf8');
const need = [
  ["job cashlive goes to cashLive", "if (b.job === 'cashlive') return cashLive(b.req, P);"],
  ["a posted #purchase line is entered at once", "live = clEntry(P, tok, { ts: lts, text: text, files: nph > 0 })"],
  ["the answer of a cash post carries what was entered", "return out({ ok: true, live: live });"],
  ["a saved statement line is flagged for the cash", "if (op === 'post') CL_RV_EV = true;"],
  ["doPost then puts the receipts into the cash", "clRv(clP, clP.getProperty('SLACK_BOT_TOKEN'))"],
  ["a top-level message in the cost-bill channel is read at once", "&& !evc.thread_ts) GOODS_EV = true;"],
  ["cost bills have their own timer", "function goodsTimer()"],
  ["a cost bill gets its mark", "function acctMarkBack(P)"],
  ["the card list is kept 60 s", "bigPut(cache, 'FAC_LIST', JSON.stringify(res), 60);"],
  ["the cover choice of a new order is read", "req.cover != null ? !!req.cover"],
  ["'Include sample' not ticked is read", "if (req.nosample) st.nosample = 1;"],
  ["no sample post when it is not ticked", "!st.samples && !st.nosample"],
  ["a Usman order goes to #usmancutting only", "st.usman ? [DOX.USMANCUT] : [DOX.CUTTING];"]
];
let ok = 0, bad = 0;
need.forEach(([name, text]) => { if (s.includes(text)) { ok++; console.log('PASS ' + name); } else { bad++; console.log('FAIL ' + name); } });
console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
