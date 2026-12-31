// Email security records of a domain: did the DNS lookup asked for succeed, and what do SPF and DMARC tell a receiver to do.
import { record, readHost, readType, BadInput } from './web-facts.js';

const SELECTORS = ['google', 'selector1', 'selector2', 'default', 'k1'];
const spfMeans = v => /\s-all\b/i.test(v) ? 'mail from other servers should be refused' : /\s~all\b/i.test(v) ? 'mail from other servers should be treated as suspicious' : /\s\?all\b/i.test(v) ? 'it takes no position on other servers' : /\sredirect=/i.test(v) ? 'the rule is kept at another domain' : /\s\+?all\b/i.test(v) ? 'any server may send, so it protects nothing' : 'it does not say what to do with other servers';
const dmarcMeans = p => ({ reject: 'forged mail should be rejected', quarantine: 'forged mail should go to spam', none: 'forged mail is only reported, not stopped' })[p] || 'the policy cannot be read';

export async function email(rawDomain, rawType, rawSelector, opts = {}) {
  let { host } = readHost(String(rawDomain ?? '').replace(/^.*@/, ''), { underscore: true, reserved: true });
  const said = String(rawType ?? '').trim(), dkim = /DKIM/i.test(said) || /\._domainkey\./.test(host);
  let main, type, note = '', selector = String(rawSelector ?? '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const base = host.replace(/^_dmarc\./, '').replace(/^.*\._domainkey\./, '');
  if (dkim) {
    type = 'DKIM';
    const names = /\._domainkey\./.test(host) ? [host] : (selector ? [selector] : SELECTORS).map(s => `${s}._domainkey.${base}`);
    const all = await Promise.all(names.map(n => record(n, 'TXT', opts)));
    main = all.find(r => r.has_record && r.records.some(v => /\bp=|v=DKIM1/i.test(v))) || all.find(r => r.has_record !== null) || all[0];
    selector = main.name.split('._domainkey.')[0];
    // a missing key under a guessed name does not mean that the domain's lookup failed
    if (!main.has_record && !rawSelector && names.length > 1) { const d = await record(base, 'TXT', opts); main = { ...main, domain_exists: d.domain_exists, resolvers_answered: d.resolvers_answered, guessed: true }; }
  } else { type = host.startsWith('_dmarc.') && !said ? 'DMARC' : said ? null : 'MX'; if (!type) try { type = readType(said); } catch { type = 'MX'; note = `"${said.slice(0, 40)}" is not a record type we know, so MX was looked up. `; } main = await record(host, type, opts); }
  if (!main.resolvers_answered && !/SERVFAIL/.test(main.reason)) throw new Error('no resolver answered');
  const [spf, dmarc] = await Promise.all([type === 'SPF' ? main : record(base, 'SPF', opts), type === 'DMARC' ? main : record(base, 'DMARC', opts)]);
  const ok = main.domain_exists === true, s = spf.records[0] || null, d = dmarc.records[0] || null, policy = d?.match(/;\s*p\s*=\s*(\w+)/i)?.[1].toLowerCase() || null;
  const where = type === 'DKIM' ? `DKIM lookup for ${base}` : `${type} lookup for ${main.name}`;
  const found = !ok ? '' : main.has_record ? ` It found ${main.records.length === 1 ? 'one record' : `${main.records.length} records`}: ${main.records.slice(0, 4).map(v => v.replace(/\.$/, '')).join('; ').slice(0, 400)}.` : main.guessed ? ' No key was found under the usual selector names, so give the selector to check it.' : ` No ${type} record is published there.`;
  const spfSay = spf.has_record === null ? 'SPF could not be read' : s ? `SPF is set: ${spfMeans(s)}` : 'there is no SPF record', dmarcSay = dmarc.has_record === null ? 'DMARC could not be read' : d ? `DMARC is set to ${policy || 'an unreadable policy'}: ${dmarcMeans(policy)}` : 'there is no DMARC record';
  const reason = `${note}The ${where} ${ok ? 'succeeded (NOERROR)' : main.has_record === null ? 'failed: its name servers returned an error (SERVFAIL)' : 'failed: the name does not exist (NXDOMAIN)'}.${found}${ok || spf.domain_exists ? ` For ${base}, ${spfSay}, and ${dmarcSay}.` : ''}`;
  const strong = /-all|~all/i.test(s || '') && ['reject', 'quarantine'].includes(policy);
  return { lookup_ok: ok, answer: reason, domain: base, record_type: type, name_asked: main.name, has_record: main.has_record === true, records: main.records, ...(type === 'DKIM' && { selector }), spf: s, dmarc: d, dmarc_policy: policy, protected_against_forgery: spf.has_record === null || dmarc.has_record === null ? null : strong, resolvers_agree: main.resolvers_agree, as_of: main.checked_at, confidence: main.resolvers_agree === false ? 0.7 : 0.97, verdict: !ok ? 'lookup_failed' : strong ? 'protected' : 'weak', reason, source: main.source };
}
export { BadInput };
