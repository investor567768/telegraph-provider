// Two fact checks about a website: is its TLS certificate valid now, and does a DNS record exist.
// The certificate comes from the server's own handshake; DNS from two independent public resolvers. No database, no language model.
import tls from 'node:tls';
import net from 'node:net';
import dns from 'node:dns/promises';
import { domainToASCII } from 'node:url';

export class BadInput extends Error {}
const PORTS = new Set([443, 8443, 465, 853, 993, 995]);
const LABEL = /^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?$/;

// "https://Example.com/a", "the A record of example.com", "example.com:993" -> { host, port }
export function readHost(raw, { underscore = false, reserved = false } = {}) {
  let s = String(raw ?? '').normalize('NFKC').trim().toLowerCase();
  if (!s) throw new BadInput('Name a domain, for example example.com.');
  if (s.length > 2000) throw new BadInput('That is too long to be a domain name.');
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^[^/@\s]*@/, '');
  // a sentence: take the word that looks like a domain
  const words = s.split(/[\s"'<>(),;]+/).map(w => w.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0].replace(/[.?!]+$/, '')).filter(Boolean);
  const word = words.find(w => /[^.]\.[^.]/.test(w)) || words[0] || '';
  const m = word.match(/^(.*?)(?::(\d{1,5}))?$/);
  const port = m[2] ? Number(m[2]) : 443;
  let host = m[1].replace(/^\*\./, '');
  if (net.isIP(host) || /^\[|:/.test(host)) throw new BadInput('Give a domain name rather than an IP address.');
  if (!underscore || !host.includes('_')) host = domainToASCII(host) || '';
  const labels = host.split('.');
  if (labels.length < 2 || host.length > 253 || !labels.every(l => LABEL.test(l)) || /^\d+$/.test(labels.at(-1)))
    throw new BadInput(`"${String(raw).slice(0, 80)}" does not contain a domain name, for example example.com.`);
  // a name under .invalid or .test can never exist, and for a DNS question "it does not exist" is the answer
  if (!(reserved && /\.(test|invalid)$/.test(host)) && /(^|\.)(localhost|local|internal|test|invalid|onion|home\.arpa)$/.test(host)) throw new BadInput(`${host} is not a public domain name.`);
  return { host, port };
}

// Only public addresses are contacted, so nobody can use this to look inside a private network.
const blocked = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) blocked.addSubnet(a, n, 'ipv4');
export function isPublic(ip) {
  if (net.isIPv4(ip)) return !blocked.check(ip, 'ipv4');
  // IPv6: only global unicast, and none of the ranges that carry an IPv4 address or documentation
  return net.isIPv6(ip) && /^[23][0-9a-f]{3}:/i.test(ip) && !/^(2002:|2001:(0{0,4}:|db8:|0?0?[12][0-9a-f]:))/i.test(ip);
}

const WHY = {
  CERT_HAS_EXPIRED: 'expired', CERT_NOT_YET_VALID: 'not_yet_valid', ERR_TLS_CERT_ALTNAME_INVALID: 'wrong_host',
  DEPTH_ZERO_SELF_SIGNED_CERT: 'self_signed', SELF_SIGNED_CERT_IN_CHAIN: 'untrusted_issuer',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'incomplete_chain', UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'untrusted_issuer', UNABLE_TO_GET_ISSUER_CERT: 'untrusted_issuer',
};
const day = d => d.toISOString().slice(0, 10);

// One handshake with one server address. Returns what it served and why it is or is not trusted.
export function handshake(ip, port, host, { ca, timeout = 5000, legacy = false } = {}) {
  return new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done) { done = true; clearTimeout(timer); s.destroy(); resolve({ ip, ...r }); } };
    const s = tls.connect({ host: ip, port, servername: host, rejectUnauthorized: false, ALPNProtocols: ['http/1.1'], ...(ca && { ca }),
      ...(legacy && { minVersion: 'TLSv1', ciphers: 'DEFAULT:@SECLEVEL=0' }) }, () => {
      const c = s.getPeerCertificate(true);
      if (!c?.valid_to) return finish({ error: 'no_certificate' });
      const code = s.authorized ? null : String(s.authorizationError?.code || s.authorizationError || 'UNKNOWN');
      const from = new Date(c.valid_from), to = new Date(c.valid_to), now = new Date();
      const chain = []; for (let x = c; x && !chain.includes(x.fingerprint256) && chain.length < 10; x = x.issuerCertificate) chain.push(x.fingerprint256);
      const nameFault = tls.checkServerIdentity(host, c);
      const faults = new Set();
      if (now > to) faults.add('expired'); if (now < from) faults.add('not_yet_valid');
      if (nameFault) faults.add('wrong_host');
      if (code) faults.add(WHY[code] === 'expired' && now <= to ? 'issuer_expired' : WHY[code] || 'untrusted_issuer');
      const one = v => Array.isArray(v) ? v[0] : v;
      finish({ valid: s.authorized && !faults.size, faults: [...faults], code, protocol: s.getProtocol(), fingerprint: c.fingerprint256,
        subject: one(c.subject?.CN) || null, issuer: one(c.issuer?.O) || one(c.issuer?.CN) || null, from, to, sent: chain.length,
        names: (c.subjectaltname || '').split(', ').filter(n => n.startsWith('DNS:')).map(n => n.slice(4)) });
    });
    const timer = setTimeout(() => finish({ error: 'timeout' }), timeout);
    s.on('error', e => finish({ error: /SSL|TLS|EPROTO/i.test(e.code || '') ? 'tls_refused' : e.code || 'failed', detail: e.message }));
  });
}

// Servers drop or stall a connection now and then, and one bad try says nothing about the certificate. So up to three tries are
// made: the next starts shortly after a failure, or alongside a try that is still silent after `wait`. The first certificate read wins.
export function patient(ip, port, host, opts = {}, once = handshake, { tries = 3, wait = 2500, pause = 300, limit = 8000 } = {}) {
  return new Promise(resolve => {
    const failed = [], timers = []; let started = 0, open = 0, done = false;
    const end = r => { if (!done) { done = true; timers.forEach(clearTimeout); resolve(r); } };
    const giveUp = () => end({ ...(failed.find(r => r.error !== 'timeout') || failed[0] || { ip, error: 'timeout' }), tries: started });
    const go = () => {
      if (done || started >= tries) return;
      const n = ++started; open++;
      timers.push(setTimeout(() => { if (started === n) go(); }, wait));
      once(ip, port, host, opts).then(r => {
        open--;
        if (r.fingerprint) return end({ ...r, tries: started });
        failed.push(r);
        if (started < tries) { if (started === n) timers.push(setTimeout(() => { if (started === n) go(); }, pause)); } else if (!open) giveUp();
      });
    };
    timers.push(setTimeout(giveUp, limit)); go();
  });
}

async function addresses(host) {
  const [a, b] = await Promise.allSettled([dns.resolve4(host), dns.resolve6(host)]);
  const ips = [...(a.value || []), ...(b.value || [])];
  const codes = [a, b].map(x => x.reason?.code).filter(Boolean);
  return { ips, missing: !ips.length && codes.every(c => c === 'ENOTFOUND' || c === 'ENODATA'), exists: codes.includes('ENODATA') };
}

const SAY = {
  expired: r => `it expired on ${day(r.to)}`, not_yet_valid: r => `it is not valid until ${day(r.from)}`,
  wrong_host: r => `it was issued for ${r.names.slice(0, 3).join(', ') || r.subject || 'another name'}, not for this host`,
  self_signed: () => 'it is self-signed, so no trusted authority vouches for it',
  incomplete_chain: () => 'the server does not send the intermediate certificate needed to prove it',
  issuer_expired: () => 'a certificate above it in the chain has expired',
  untrusted_issuer: r => `it was issued by an authority that is not trusted (${r.issuer || 'unnamed'})`,
};

export async function certificate(raw, { resolve = addresses, shake = patient, now = new Date() } = {}) {
  const { host, port } = readHost(raw);
  if (!PORTS.has(port)) throw new BadInput(`Port ${port} is not one we check. Use ${[...PORTS].join(', ')}.`);
  const at = port === 443 ? host : `${host}:${port}`;
  const base = { certificate_valid: null, answer: '', host, port, problem: null, issuer: null, valid_from: null, expires: null, days_left: null,
    names: [], tls_version: null, servers_checked: 0, servers_agree: null, confidence: 0,
    not_checked: ['Whether the certificate was revoked early.', 'Whether the website itself is safe or honest.'],
    source: `TLS handshake with ${at}, checked against the Mozilla list of trusted authorities`, checked_at: now.toISOString() };
  const unknown = (problem, answer) => ({ ...base, problem, answer: `Unknown: ${answer}`, verdict: 'unknown', reason: answer });

  const found = await resolve(host);
  if (found.missing) {
    const why = found.exists ? `${host} has no web address (no A or AAAA record)` : `${host} does not exist in DNS`;
    return { ...base, certificate_valid: false, problem: 'no_server', confidence: 0.9, verdict: 'invalid', reason: `${why}, so it has no working certificate.`, answer: `No. ${why}, so it has no working certificate.` };
  }
  const open = found.ips.filter(isPublic);
  if (found.ips.length && !open.length) throw new BadInput(`${host} points to a private address, which is not checked.`);
  if (!open.length) return unknown('dns_failed', `the address of ${host} could not be looked up just now.`);

  // A site can run many servers. Up to three are asked, and a server with a different result is reported.
  const v4 = open.filter(net.isIPv4), pick = (v4.length ? v4 : open).slice(0, 3);
  let seen = await Promise.all(pick.map(ip => shake(ip, port, host)));
  if (!seen.some(r => r.fingerprint) && seen.some(r => r.error === 'tls_refused')) seen = await Promise.all(pick.slice(0, 1).map(ip => shake(ip, port, host, { legacy: true })));
  const ok = seen.filter(r => r.fingerprint);
  if (!ok.length) {
    const codes = seen.map(r => r.error), has = c => codes.includes(c), tail = 'so no certificate could be read.';
    if (has('tls_refused')) return unknown('handshake_refused', `${at} answered but would not complete a secure connection, ${tail}`);
    if (has('ECONNREFUSED')) return unknown('connection_refused', `${at} refused the connection, ${tail}`);
    if (has('ECONNRESET') || has('EPIPE')) return unknown('connection_dropped', `${at} dropped the connection each time, ${tail}`);
    if (codes.every(c => c === 'timeout' || c === 'ETIMEDOUT')) return unknown('no_answer', `${at} did not answer in time, ${tail}`);
    return unknown('no_connection', `a connection to ${at} could not be made (${codes[0]}), ${tail}`);
  }
  const agree = ok.every(r => r.valid === ok[0].valid);
  const r = ok.find(x => !x.valid) || ok[0];
  const days = Math.floor((r.to - now) / 86400000);
  const why = r.faults.map(f => SAY[f]?.(r)).filter(Boolean).join(', and ');
  const mixed = agree ? '' : ` ${ok.filter(x => x.valid).length} of ${ok.length} servers for this site returned a valid one.`;
  const reason = r.valid ? `The certificate for ${at} is valid and trusted. ${r.issuer || 'Its issuer'} issued it, and it runs until ${day(r.to)} (${days} day${days === 1 ? '' : 's'} left).`
    : `The certificate for ${at} is not valid: ${why}.${mixed}`;
  return { ...base, certificate_valid: r.valid, answer: `${r.valid ? 'Yes' : 'No'}. ${reason}`, problem: r.valid ? null : r.faults[0], problems: r.faults, issuer: r.issuer,
    valid_from: day(r.from), expires: day(r.to), days_left: days, names: r.names.slice(0, 10), tls_version: r.protocol, servers_checked: ok.length, servers_agree: agree,
    confidence: agree ? 0.99 : 0.7, verdict: r.valid ? 'valid' : 'invalid', reason };
}

const TYPES = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33, NAPTR: 35, DS: 43, SSHFP: 44, DNSKEY: 48, TLSA: 52, SVCB: 64, HTTPS: 65, CAA: 257 };
const RESOLVERS = { Google: 'https://dns.google/resolve', Cloudflare: 'https://cloudflare-dns.com/dns-query' };

// The type can be given, or be a word in the question. SPF and DMARC live in TXT records.
export function readType(raw, text = '') {
  const s = String(raw ?? '').trim().toUpperCase().replace(/\s+RECORDS?$/, '');
  const known = t => t in TYPES || t === 'SPF' || t === 'DMARC';
  if (known(s)) return s;
  if (s && !['ANY', 'ALL', '*'].includes(s)) {
    const w = s.split(/[^A-Z]+/).find(x => x !== 'A' && known(x)) || (/(^|\s)A(\s+DNS)?$/.test(s) ? 'A' : null);
    if (w) return w;
    if (/IPV6/.test(s)) return 'AAAA'; if (/IPV4|ADDRESS/.test(s)) return 'A'; if (/MAIL/.test(s)) return 'MX'; if (/NAME\s?SERVER/.test(s)) return 'NS';
    throw new BadInput(`"${String(raw).slice(0, 40)}" is not a DNS record type we know. Try A, AAAA, MX, TXT, NS, CNAME, CAA, SPF or DMARC.`);
  }
  const t = String(text).toUpperCase(), hit = t.match(/(?<![\w.-])(AAAA|MX|TXT|NS|CNAME|SOA|CAA|SRV|DS|DNSKEY|HTTPS|SVCB|TLSA|PTR|SPF|DMARC)(?![\w:-]|\.\w)/);
  return hit ? hit[1] : 'A';
}

async function ask(name, type, who, get) {
  try {
    const r = await get(`${RESOLVERS[who]}?name=${encodeURIComponent(name)}&type=${TYPES[type]}`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return { who, status: null };
    const j = await r.json();
    return { who, status: j.Status, secure: j.AD === true, records: (j.Answer || []).filter(x => x.type === TYPES[type]).map(x => ({ value: String(x.data).replace(/^"|"$/g, '').replace(/" ?"/g, ''), ttl: x.TTL })) };
  } catch { return { who, status: null }; }
}

export async function record(rawName, rawType, { get = fetch, now = new Date() } = {}) {
  const wanted = readType(rawType, rawName);
  // a reverse lookup may be asked with the address itself
  const ip = String(rawName ?? '').match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/)?.[1];
  const { host } = wanted === 'PTR' && net.isIPv4(ip || '') ? { host: ip.split('.').reverse().join('.') + '.in-addr.arpa' } : readHost(rawName, { underscore: true, reserved: true });
  const type = wanted === 'SPF' || wanted === 'DMARC' ? 'TXT' : wanted;
  const name = wanted === 'DMARC' && !host.startsWith('_dmarc.') ? `_dmarc.${host}` : host;
  const keep = { SPF: v => /^v=spf1(\s|$)/i.test(v), DMARC: v => /^v=dmarc1\b/i.test(v) }[wanted] || (() => true);
  const got = await Promise.all(Object.keys(RESOLVERS).map(w => ask(name, type, w, get)));
  const good = got.filter(g => g.status === 0 || g.status === 3).map(g => ({ ...g, records: g.records.filter(r => keep(r.value)) }));
  const base = { name, record_type: wanted, resolvers_asked: got.length, resolvers_answered: good.length, checked_at: now.toISOString(), source: 'Google Public DNS and Cloudflare 1.1.1.1, asked separately' };
  if (!good.length) {
    const broken = got.some(g => g.status === 2);
    const reason = broken ? `the name servers for ${name} are not answering properly (SERVFAIL).` : 'neither public resolver answered just now.';
    return { has_record: null, answer: `Unknown: ${reason}`, records: [], ...base, domain_exists: null, dnssec_validated: null, resolvers_agree: null, confidence: 0, verdict: 'unknown', reason };
  }
  const best = good.find(g => g.records.length) || good[0], has = best.records.length > 0;
  const agree = good.length < 2 ? null : good.every(g => (g.records.length > 0) === has);
  const exists = good.some(g => g.status === 0), values = best.records.map(r => r.value);
  const an = /^(A|AAAA|MX|NS|SOA|SRV|SPF|HTTPS|SVCB)$/.test(wanted) && !/^(SOA|SVCB)$/.test(wanted) ? 'an' : 'a';
  const reason = has ? `${name} has ${values.length === 1 ? `${an} ${wanted} record` : `${values.length} ${wanted} records`}: ${values.slice(0, 5).map(v => v.replace(/\.$/, '')).join('; ').slice(0, 600)}${values.length > 5 ? '; and more' : ''}.`
    : exists ? `${name} exists but has no ${wanted} record.` : `${name} does not exist in DNS, so it has no ${wanted} record.`;
  return { has_record: has, answer: `${has ? 'Yes' : 'No'}. ${reason}${agree === false ? ' The two resolvers disagree, so the record may have just changed.' : ''}`,
    records: values.slice(0, 20), ttl_seconds: best.records[0]?.ttl ?? null, ...base, domain_exists: exists, dnssec_validated: best.secure, resolvers_agree: agree,
    confidence: agree ? 0.99 : agree === null ? 0.85 : 0.6, verdict: has ? 'present' : 'absent', reason };
}
