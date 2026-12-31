// GET /api/site-certificate?host=example.com   and   GET /api/dns-record?name=example.com&record_type=MX
// GET /api/crypto-price?symbol=BTC   /api/gas-price?chain=celo   /api/transaction?tx_hash=0x...&chain=base
// GET /api/wallet-balance?address=0x...&chain=celo&token=USDC   /api/token-supply?token=USDC on Base   /api/email-security?domain=example.com&record_type=MX
// GET /api/wash-trading?token=0x...&chain=base   /api/token-exit?token=...&usd=100
// GET /api/temperature?location=Lagos   /api/sensor-check?question=...
// One function serves them all (see the rewrites in vercel.json), because the hosting plan limits how many functions a site can have.
import { certificate, record, BadInput } from '../lib/web-facts.js';
import { cryptoPrice, gasPrice, transaction, balance, supply, Upstream } from '../lib/chain-facts.js';
import { note, kinds, carried } from '../lib/tx-kinds.js';
import { askTransaction, askBalance, askSupply } from '../lib/ask-facts.js';
import { email } from '../lib/email-facts.js';
import { wash } from '../lib/wash-facts.js';
import { askWash } from '../lib/ask-wash.js';
import { exit } from '../lib/exit-facts.js';
import { depth } from '../lib/depth-facts.js';
import { route, holders, atBlock, payment } from '../lib/money-facts.js';
import { temperature } from '../lib/temperature.js';
import { sensor } from '../lib/sensor.js';

// The kind of each question is noted before the reply goes out, because the server may stop as soon as it has replied.
const noted = async (question, hash, chain, run, topic = 'transaction') => {
  const began = new Date(), sent = Object.entries({ question, tx_hash: hash, chain }).filter(([, v]) => v).map(([k]) => k);
  try { const r = await run(); await note(question, r, new Date(), began, sent, topic); return r; } catch (e) { await note(question, { verdict: 'error' }, new Date(), began, sent, topic); throw e; }
};

// view -> [answer, seconds an answer may be reused]
const MORE = {
  price: [q => cryptoPrice(q('symbol', 'coin', 'token', 'asset', 'query')), 5],
  gas: [q => gasPrice(q('chain', 'network', 'query')), 5],
  tx: [q => { const text = q('question'), hash = q('tx_hash', 'hash', 'tx', ...(text ? [] : ['query'])), chain = q('chain', 'network'); return noted(text, hash, chain, () => (text ? askTransaction(text, hash, chain) : transaction(hash, chain))); }, 10],
  balance: [q => q('question') ? askBalance(q('question'), q('address', 'wallet', 'account'), q('chain', 'network'), q('token', 'token_symbol', 'symbol')) : balance(q('address', 'wallet', 'account', 'query'), q('chain', 'network'), q('token', 'token_symbol', 'symbol')), 5],
  supply: [q => q('question') ? askSupply(q('question'), q('token', 'symbol', 'address', 'contract'), q('chain', 'network')) : supply(q('token', 'symbol', 'address', 'contract', 'query'), q('chain', 'network')), 10],
  email: [q => email(q('domain', 'name', 'host', 'query'), q('record_type', 'type'), q('selector')), 60],
  wash: [q => q('question') ? askWash(q('question'), q('token', 'pool', 'address', 'contract', 'symbol'), q('chain', 'network'), q('trades')) : wash(q('token', 'pool', 'address', 'contract', 'symbol', 'query'), q('chain', 'network'), q('trades')), 60],
  depth: [q => { const t = q('question', 'query'), p = q('pool', 'pair', 'token', 'address'), c = q('chain', 'network'); return noted(t, p, c, () => depth(t, p, c), 'depth'); }, 10],
  route: [q => { const t = q('question', 'query'), c = q('chain', 'network'); return noted(t, null, c, () => route(t, c), 'route'); }, 10],
  holders: [q => { const t = q('question', 'query'), p = q('token', 'address', 'contract'), c = q('chain', 'network'); return noted(t, p, c, () => holders(t, p, c), 'holders'); }, 60],
  atblock: [q => { const t = q('question', 'query'), p = q('address', 'wallet'), c = q('chain', 'network'); return noted(t, p, c, () => atBlock(t, p, q('block', 'block_number'), c), 'at block'); }, 60],
  payment: [q => { const t = q('question', 'query'), p = q('bin'); return noted(t, p, null, () => payment(t, p), 'payment'); }, 60],
  temperature: [q => temperature(q('location', 'city', 'place', 'query', 'question')), 300],
  sensor: [q => { const t = q('question', 'query'), s = q('sensor', 'device'), m = q('metric'); return noted(t, s, null, () => sensor(t, s, m), 'sensor'); }, 30],
  exit: [q => exit(q('token', 'address', 'mint', 'contract', 'query'), q('chain', 'network'), q('usd', 'amount')), 20],
};

export default async function handler(req, res) {
  const send = (status, body, cache = 'no-store') => {
    res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('access-control-allow-origin', '*'); res.setHeader('cache-control', cache); res.end(JSON.stringify(body));
  };
  const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams), pick = (...k) => k.map(x => q[x]).find(v => v?.trim());
  if (q.view === 'tx' && q.kinds) return send(200, await kinds());
  if (q.view === 'tx' && q.slot) { const k = carried(req.headers); return k ? send(200, k, 's-maxage=86400') : send(404, { error: 'Nothing is kept here.' }); }
  if (MORE[q.view]) {
    const [run, reuse] = MORE[q.view];
    if (!Object.entries(q).some(([k, v]) => k !== 'view' && v.trim())) return send(400, { error: 'Nothing was asked. See the examples in the README.' });
    try {
      const out = await run(pick);
      if (/\b(NaN|undefined|Infinity)\b/.test(out.answer.replace(/"[^"]*"/g, ''))) throw new Upstream('A source sent an answer that makes no sense. Try again shortly.');
      // A whole question gets a whole sentence back, as a JSON string. Look the transaction up by its hash alone, or add
      // format=json, for the separate fields.
      if (['tx', 'depth', 'route', 'holders', 'atblock', 'payment', 'sensor'].includes(q.view) && pick('question') && q.format !== 'json') return send(200, out.answer, out.confidence > 0 ? `s-maxage=${reuse}` : 'no-store');
      return send(200, out, out.confidence > 0 ? `s-maxage=${reuse}` : 'no-store'); } catch (e) {
      if (e instanceof BadInput) return send(400, { error: e.message });
      if (!(e instanceof Upstream)) console.error(e); return send(502, { error: e instanceof Upstream ? e.message : 'The check failed on our side. Try again shortly.' });
    }
  }
  try {
    const out = q.view === 'dns' ? await record(pick('name', 'domain', 'host', 'query'), pick('record_type', 'type')) : await certificate(pick('host', 'domain', 'hostname', 'url', 'query'));
    const known = out.certificate_valid ?? out.has_record;
    return send(200, out, known === null || known === undefined ? 'no-store' : 's-maxage=60');
  } catch (e) {
    if (e instanceof BadInput) return send(400, { error: e.message });
    console.error(e); return send(502, { error: 'The check failed on our side. Try again shortly.' });
  }
}
