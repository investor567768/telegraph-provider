// Certificates: real TLS handshakes against local servers whose certificates are made here with OpenSSL. DNS: canned resolver replies.
// Expected answers were written before the code was run against them.
import test from 'node:test';
import assert from 'node:assert/strict';
import tls from 'node:tls';
import net from 'node:net';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { certificate, record, handshake, patient, readHost, readType, isPublic, BadInput } from '../lib/web-facts.js';
import handler from '../api/web-facts.js';

let haveSsl = true; try { execFileSync('openssl', ['version'], { stdio: 'ignore' }); } catch { haveSsl = false; }
const skip = haveSsl ? false : 'OpenSSL is not installed here';

function makeCerts() {
  const d = mkdtempSync(join(tmpdir(), 'webfacts-')), f = n => join(d, n), ssl = (...a) => execFileSync('openssl', a, { cwd: d, stdio: 'pipe' });
  writeFileSync(f('index.txt'), ''); writeFileSync(f('index.txt.attr'), 'unique_subject = no\n'); writeFileSync(f('serial'), '1000\n');
  writeFileSync(f('c.cnf'), `[ca]\ndefault_ca=d\n[d]\nnew_certs_dir=.\ndatabase=index.txt\nserial=serial\ndefault_md=sha256\npolicy=p\nunique_subject=no\n[p]\ncommonName=supplied\norganizationName=optional\n`);
  const key = n => ssl('genpkey', '-algorithm', 'EC', '-pkeyopt', 'ec_paramgen_curve:P-256', '-out', `${n}.key`);
  const sign = (n, by, ext, from, to, subj) => { key(n); ssl('req', '-new', '-config', 'c.cnf', '-key', `${n}.key`, '-subj', subj, '-out', `${n}.csr`, '-section', 'none');
    writeFileSync(f(`${n}.ext`), ext); ssl('ca', '-batch', '-notext', '-config', 'c.cnf', ...(by ? ['-cert', `${by}.crt`, '-keyfile', `${by}.key`] : ['-selfsign', '-keyfile', `${n}.key`]), '-in', `${n}.csr`, '-out', `${n}.crt`, '-extfile', `${n}.ext`, '-startdate', from, '-enddate', to); };
  const CA = 'basicConstraints=critical,CA:TRUE\nkeyUsage=keyCertSign\nsubjectKeyIdentifier=hash\n', leaf = n => `basicConstraints=CA:FALSE\nsubjectAltName=${n.split(',').map(x => 'DNS:' + x)}\n`;
  const P = '20200101000000Z', F = '20490101000000Z';
  sign('root', null, CA, P, F, '/CN=Test Root/O=Test Root'); sign('mid', 'root', CA, P, F, '/CN=Test Mid/O=Test Mid'); sign('oldmid', 'root', CA, P, '20210101000000Z', '/CN=Old Mid/O=Old Mid'); sign('rogue', null, CA, P, F, '/CN=Rogue/O=Rogue Authority');
  sign('good', 'mid', leaf('shop.example.org'), P, F, '/CN=shop.example.org'); sign('wild', 'mid', leaf('*.example.org'), P, F, '/CN=x');
  sign('expired', 'mid', leaf('shop.example.org'), P, '20210101000000Z', '/CN=shop.example.org'); sign('future', 'mid', leaf('shop.example.org'), '20480101000000Z', F, '/CN=shop.example.org');
  sign('other', 'mid', leaf('other.example.net'), P, F, '/CN=other.example.net'); sign('self', null, leaf('shop.example.org'), P, F, '/CN=shop.example.org');
  sign('rogueleaf', 'rogue', leaf('shop.example.org'), P, F, '/CN=shop.example.org'); sign('oldchain', 'oldmid', leaf('shop.example.org'), P, F, '/CN=shop.example.org');
  sign('expiredother', 'mid', leaf('other.example.net'), P, '20210101000000Z', '/CN=other.example.net');
  const r = n => readFileSync(f(n), 'utf8');
  const out = { ca: r('root.crt') };
  for (const [n, chain] of [['good', 'mid'], ['wild', 'mid'], ['expired', 'mid'], ['future', 'mid'], ['other', 'mid'], ['self'], ['rogueleaf', 'rogue'], ['oldchain', 'oldmid'], ['expiredother', 'mid']]) out[n] = { key: r(`${n}.key`), cert: r(`${n}.crt`) + (chain ? r(`${chain}.crt`) : '') };
  out.nomid = { key: out.good.key, cert: r('good.crt') };
  rmSync(d, { recursive: true, force: true }); return out;
}
const C = haveSsl ? makeCerts() : {};
async function serve(which, run, opts = {}) {
  const s = tls.createServer({ ...C[which], ...opts }, c => c.end()); s.on('tlsClientError', () => {});
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  try { return await run(s.address().port); } finally { s.close(); }
}
const PUB = '93.184.216.34', at = (...ips) => async () => ({ ips, missing: false });
// The public address is only a label here: each one is sent to a local test server.
const check = (which, host = 'shop.example.org') => serve(which, port => certificate(host, { resolve: at(PUB), shake: (ip, p, h, o) => handshake('127.0.0.1', port, h, { ...o, ca: C.ca }) }));

const CASES = [
  ['good', 'shop.example.org', true, null], ['wild', 'a.example.org', true, null], ['wild', 'a.b.example.org', false, 'wrong_host'], ['wild', 'example.org', false, 'wrong_host'],
  ['expired', 'shop.example.org', false, 'expired'], ['future', 'shop.example.org', false, 'not_yet_valid'], ['other', 'shop.example.org', false, 'wrong_host'],
  ['self', 'shop.example.org', false, 'self_signed'], ['rogueleaf', 'shop.example.org', false, 'untrusted_issuer'], ['nomid', 'shop.example.org', false, 'incomplete_chain'], ['oldchain', 'shop.example.org', false, 'issuer_expired'],
];
for (const [which, host, valid, problem] of CASES) test(`certificate: ${which} for ${host} -> ${valid ? 'valid' : problem}`, { skip }, async () => {
  const a = await check(which, host);
  assert.equal(a.certificate_valid, valid, a.answer); assert.equal(a.problem, problem, a.answer);
  assert.match(a.answer, valid ? /^Yes\. .*valid and trusted.*2049-01-01/ : /^No\. .*is not valid: /); assert.equal(Object.keys(a)[0], 'certificate_valid');
});
test('certificate: two faults are both named', { skip }, async () => {
  const a = await check('expiredother'); assert.deepEqual([...a.problems].sort(), ['expired', 'wrong_host']); assert.match(a.answer, /expired on 2021-01-01, and .*other\.example\.net/); assert.ok(a.days_left < 0);
});
test('certificate: servers of one site that differ are reported, and the site is not called valid', { skip }, () => serve('good', p1 => serve('expired', async p2 => {
  const a = await certificate('shop.example.org', { resolve: at('93.184.216.34', '93.184.216.35'), shake: (ip, p, h) => handshake('127.0.0.1', ip.endsWith('34') ? p1 : p2, h, { ca: C.ca }) });
  assert.equal(a.certificate_valid, false); assert.equal(a.servers_agree, false); assert.match(a.answer, /1 of 2 servers for this site returned a valid one/);
})));
test('certificate: an old TLS version is still read', { skip }, () => serve('good', async port => {
  const a = await certificate('shop.example.org', { resolve: at(PUB), shake: (ip, p, h, o) => handshake('127.0.0.1', port, h, { ...o, ca: C.ca }) });
  assert.equal(a.certificate_valid, true); assert.equal(a.tls_version, 'TLSv1');
}, { minVersion: 'TLSv1', maxVersion: 'TLSv1', ciphers: 'DEFAULT:@SECLEVEL=0' }));
test('certificate: no answer is unknown, never a guess', async () => {
  const quiet = net.createServer(() => {}); await new Promise(r => quiet.listen(0, '127.0.0.1', r)); const port = quiet.address().port;
  const a = await certificate('shop.example.org', { resolve: at(PUB), shake: (i, p, h) => handshake('127.0.0.1', port, h, { timeout: 200 }) }); quiet.close(); quiet.unref();
  assert.equal(a.certificate_valid, null); assert.match(a.answer, /^Unknown: .*did not answer in time/);
  const plain = net.createServer(c => c.end('hello, not TLS')); await new Promise(r => plain.listen(0, '127.0.0.1', r)); const p2 = plain.address().port;
  const b = await certificate('shop.example.org', { resolve: at(PUB), shake: (i, p, h, o) => handshake('127.0.0.1', p2, h, { ...o, timeout: 500 }) }); plain.close();
  assert.equal(b.certificate_valid, null);
});
test('certificate: a domain that does not exist has no working certificate', async () => {
  const a = await certificate('nope.example.org', { resolve: async () => ({ ips: [], missing: true, exists: false }) }); assert.equal(a.certificate_valid, false); assert.match(a.answer, /does not exist in DNS/);
  const b = await certificate('nope.example.org', { resolve: async () => ({ ips: [], missing: false }) }); assert.equal(b.certificate_valid, null);
});
const fast = { wait: 30, pause: 5, limit: 400 }, later = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
test('a dropped, refused or silent first try is asked again, and the certificate read is used', async () => {
  for (const first of [() => later(1, { error: 'ECONNRESET' }), () => later(1, { error: 'tls_refused' }), () => later(200, { error: 'timeout' })]) {
    let n = 0; const r = await patient('x', 443, 'h', {}, () => ++n === 1 ? first() : later(1, { fingerprint: 'f', valid: false }), fast); assert.equal(n, 2); assert.equal(r.fingerprint, 'f');
  }
  let n = 0; const good = await patient('x', 443, 'h', {}, () => (n++, later(1, { fingerprint: 'f' })), fast); assert.equal(n, 1); assert.equal(good.tries, 1);
});
test('three failures end it, with the real reason', async () => {
  let n = 0; assert.equal((await patient('x', 443, 'h', {}, () => (n++, later(1, { error: 'ECONNRESET' })), fast)).error, 'ECONNRESET'); assert.equal(n, 3);
  assert.equal((await patient('x', 443, 'h', {}, () => new Promise(() => {}), { ...fast, limit: 120 })).error, 'timeout');
  for (const [error, problem, say] of [['ECONNRESET', 'connection_dropped', /dropped the connection/], ['ECONNREFUSED', 'connection_refused', /refused the connection/], ['timeout', 'no_answer', /in time/], ['EHOSTUNREACH', 'no_connection', /EHOSTUNREACH/]]) {
    const a = await certificate('shop.example.org', { resolve: at(PUB), shake: async () => ({ error }) }); assert.equal(a.certificate_valid, null); assert.equal(a.problem, problem); assert.match(a.answer, say);
  }
});
test('a server that drops the first connection is still read', { skip }, async () => {
  let n = 0; await serve('self', port => new Promise((ok, no) => {
    const door = net.createServer(c => { if (++n === 1) return c.resetAndDestroy(); const up = net.connect(port, '127.0.0.1'); c.pipe(up).pipe(c); for (const x of [c, up]) x.on('error', () => {}); });
    door.listen(0, '127.0.0.1', () => certificate('shop.example.org', { resolve: at(PUB), shake: (i, p, h, o) => patient('127.0.0.1', door.address().port, h, { ...o, ca: C.ca }) })
      .then(a => { assert.equal(a.certificate_valid, false); assert.equal(a.problem, 'self_signed'); assert.equal(n, 2); }).finally(() => door.close()).then(ok, no));
  }));
});
test('private addresses are never contacted', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1', 'fe80::1', 'fd00::1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001::1', '2001:db8::1']) assert.equal(isPublic(ip), false, ip);
  for (const ip of ['8.8.8.8', '172.15.0.1', '172.32.0.1', '2606:4700::1111', '2001:4860:4860::8888']) assert.equal(isPublic(ip), true, ip);
  let called = 0; const shake = async () => { called++; return {}; };
  await assert.rejects(certificate('evil.example.org', { resolve: at('127.0.0.1', '::1'), shake }), BadInput); assert.equal(called, 0);
  await certificate('evil.example.org', { resolve: at('10.0.0.1', PUB), shake: async ip => { assert.equal(ip, PUB); return { error: 'timeout' }; } });
  await assert.rejects(certificate('example.org:22', { resolve: at(PUB), shake }), /Port 22/);
});
test('the domain is found however it is written', () => {
  for (const [q, h] of [['example.com', 'example.com'], [' HTTPS://Example.COM/a?b=c#d ', 'example.com'], ['is the certificate for github.com valid?', 'github.com'], ['münchen.de', 'xn--mnchen-3ya.de'], ['*.badssl.com', 'badssl.com'], ['"expired.badssl.com"', 'expired.badssl.com'], ['example.com.', 'example.com']]) assert.equal(readHost(q).host, h, q);
  for (const q of ['', null, 'hello', '1.2.3.4', 'https://127.0.0.1/', '[::1]', 'a.local', 'x.internal', '-a.com', 'a..com', 'x'.repeat(3000)]) assert.throws(() => readHost(q), BadInput, String(q));
});

const dnsReply = byHost => async url => { const u = new URL(url), r = byHost(u.hostname === 'dns.google' ? 'Google' : 'Cloudflare', u.searchParams.get('name'), Number(u.searchParams.get('type'))); if (r instanceof Error) throw r; return { ok: r !== 500, json: async () => r }; };
const ans = (type, ...data) => ({ Status: 0, AD: false, Answer: data.map(d => ({ type, TTL: 300, data: d })) });
test('dns: a record that exists, with its value', async () => {
  const a = await record('gmail.com', 'MX', { get: dnsReply(() => ans(15, '5 smtp.example.com.')) });
  assert.equal(a.has_record, true); assert.equal(a.answer, 'Yes. gmail.com has an MX record: 5 smtp.example.com.'); assert.equal(a.resolvers_agree, true); assert.equal(Object.keys(a)[0], 'has_record');
});
test('dns: missing record, missing domain, broken name server and a dead resolver are four different answers', async () => {
  const none = await record('example.com', 'AAAA', { get: dnsReply(() => ({ Status: 0 })) }); assert.equal(none.has_record, false); assert.match(none.answer, /exists but has no AAAA/);
  const gone = await record('nope.example.com', 'A', { get: dnsReply(() => ({ Status: 3 })) }); assert.equal(gone.has_record, false); assert.equal(gone.domain_exists, false);
  const broken = await record('dnssec-failed.org', 'A', { get: dnsReply(() => ({ Status: 2 })) }); assert.equal(broken.has_record, null); assert.match(broken.answer, /SERVFAIL/);
  const dead = await record('example.com', 'A', { get: dnsReply(() => new Error('down')) }); assert.equal(dead.has_record, null);
  const one = await record('example.com', 'A', { get: dnsReply(w => w === 'Google' ? 500 : ans(1, '93.184.216.34')) }); assert.equal(one.has_record, true); assert.equal(one.resolvers_agree, null);
});
test('dns: an alias alone is not the record that was asked for, and resolvers that differ are reported', async () => {
  const cname = await record('www.example.com', 'A', { get: dnsReply(() => ({ Status: 0, Answer: [{ type: 5, TTL: 1, data: 'x.' }] })) }); assert.equal(cname.has_record, false);
  const split = await record('new.example.com', 'A', { get: dnsReply(w => w === 'Google' ? { Status: 3 } : ans(1, '1.2.3.4')) }); assert.equal(split.has_record, true); assert.equal(split.resolvers_agree, false); assert.match(split.answer, /disagree/);
});
test('dns: SPF and DMARC are read from the TXT record where they live', async () => {
  const get = dnsReply((w, name, type) => { assert.equal(type, 16); return name === '_dmarc.example.com' ? ans(16, '"v=DMARC1; p=reject"') : ans(16, '"google-site=1"', '"v=spf1 ~all"'); });
  const spf = await record('example.com', 'SPF', { get }); assert.deepEqual(spf.records, ['v=spf1 ~all']);
  const dm = await record('example.com', 'dmarc record', { get }); assert.equal(dm.name, '_dmarc.example.com'); assert.equal(dm.has_record, true);
  assert.equal((await record('example.com', 'SPF', { get: dnsReply(() => ans(16, '"other"')) })).has_record, false);
});
test('dns: the type is understood however it is written', () => {
  for (const [r, t, w] of [['mx', '', 'MX'], ['A record', '', 'A'], ['an A record', '', 'A'], ['', '', 'A'], ['ANY', '', 'A'], [undefined, 'does example.com have an MX record', 'MX'], ['TXT records', '', 'TXT'], ['mail', '', 'MX'], ['IPv6 address', '', 'AAAA'], ['DNSKEY', '', 'DNSKEY'], ['nameserver', '', 'NS'], ['', 'mx.example.com', 'A'], ['', 'show the NS records of ns.example.com', 'NS']]) assert.equal(readType(r, t), w, `${r}|${t}`);
  assert.equal(readType(undefined, 'https://example.com'), 'A'); assert.throws(() => readType('banana'), BadInput);
});
test('dns: a reverse lookup can be asked with the address', async () => { const a = await record('8.8.8.8', 'PTR', { get: dnsReply((w, n) => (assert.equal(n, '8.8.8.8.in-addr.arpa'), ans(12, 'dns.google.'))) }); assert.equal(a.has_record, true); });
test('the endpoint refuses bad input with 400', async () => {
  for (const url of ['/api/web-facts?view=certificate&host=localhost', '/api/web-facts?view=dns&name=', '/api/web-facts?view=dns&name=example.com&record_type=banana', '/api/web-facts']) { let body; const res = { setHeader() {}, end: b => body = JSON.parse(b) }; await handler({ url }, res); assert.equal(res.statusCode, 400, url); assert.ok(body.error); }
});
