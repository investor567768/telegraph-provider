// GET /api/site-certificate?host=example.com   and   GET /api/dns-record?name=example.com&record_type=MX
// One function serves both (see the rewrites in vercel.json), because the hosting plan limits how many functions a site can have.
import { certificate, record, BadInput } from '../lib/web-facts.js';

export default async function handler(req, res) {
  const send = (status, body, cache = 'no-store') => {
    res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('access-control-allow-origin', '*'); res.setHeader('cache-control', cache); res.end(JSON.stringify(body));
  };
  const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams), pick = (...k) => k.map(x => q[x]).find(v => v?.trim());
  try {
    const out = q.view === 'dns' ? await record(pick('name', 'domain', 'host', 'query'), pick('record_type', 'type')) : await certificate(pick('host', 'domain', 'hostname', 'url', 'query'));
    const known = out.certificate_valid ?? out.has_record;
    return send(200, out, known === null || known === undefined ? 'no-store' : 's-maxage=60');
  } catch (e) {
    if (e instanceof BadInput) return send(400, { error: e.message });
    console.error(e); return send(502, { error: 'The check failed on our side. Try again shortly.' });
  }
}
