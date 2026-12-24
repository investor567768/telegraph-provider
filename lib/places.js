import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

// Turns a place name into coordinates, offline. Places: GeoNames (CC BY 4.0), towns of about 1,000 people and up.
// Never guesses silently: every match says what was matched, and other places with the same name are listed.

export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l')
  .toLowerCase().replace(/[’'`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/^st /, 'saint ').replace(/ st (?=\w)/g, ' saint ').trim();

const AU = { nsw: '02', qld: '04', vic: '07', sa: '05', wa: '08', tas: '06', nt: '03', act: '01' };
const CA = { ab: '01', bc: '02', mb: '03', nb: '04', nl: '05', ns: '07', on: '08', pe: '09', qc: '10', sk: '11', yt: '12', nt: '13', nu: '14' };
export const AU_STATE = Object.fromEntries(Object.entries(AU).map(([k, v]) => [v, k.toUpperCase()]));
const COUNTRY_ALIAS = { usa: 'US', us: 'US', 'united states of america': 'US', america: 'US', uk: 'GB', 'great britain': 'GB', britain: 'GB', 
  uae: 'AE', 'south korea': 'KR', korea: 'KR', 'north korea': 'KP', russia: 'RU', 'ivory coast': 'CI', holland: 'NL', turkey: 'TR', 'czech republic': 'CZ', burma: 'MM', 'cape verde': 'CV', swaziland: 'SZ', 'hong kong': 'HK', macau: 'MO', drc: 'CD' };
const CITY_ALIAS = { nyc: 'new york city', 'new york': 'new york city', la: 'los angeles', sf: 'san francisco', dc: 'washington dc',
  saigon: 'ho chi minh city', bombay: 'mumbai', madras: 'chennai', calcutta: 'kolkata', peking: 'beijing', kyiv: 'kiev', nola: 'new orleans', philly: 'philadelphia', vegas: 'las vegas',
  munchen: 'munich', koln: 'cologne', wien: 'vienna', roma: 'rome', milano: 'milan', napoli: 'naples', praha: 'prague', warszawa: 'warsaw', lisboa: 'lisbon', moskva: 'moscow', bruxelles: 'brussels',
  'outer banks': 'kill devil hills', 'florida keys': 'key west', 'tampa bay': 'tampa', 'miami dade': 'miami', 'hai phong': 'haiphong', oahu: 'honolulu', maui: 'kahului', 'big island': 'hilo', 'us virgin islands': 'charlotte amalie', 'st thomas': 'charlotte amalie', 'saint thomas': 'charlotte amalie', 'san juan': 'san juan',
  'cape hatteras': 'kill devil hills', 'kennedy space center': 'cape canaveral', 'lower manhattan': 'manhattan', 'houston ship channel': 'pasadena', 'lake tahoe': 'south lake tahoe', galway: 'gaillimh', acapulco: 'acapulco de juarez',
  dfw: 'dallas', 'dallas fort worth': 'dallas', 'minneapolis saint paul': 'minneapolis', 'twin cities': 'minneapolis', 'yucatan peninsula': 'merida', yucatan: 'merida', newfoundland: 'saint johns', 'jeju island': 'jeju city', 'panama canal': 'panama', 'suez canal': 'ismailia', 'singapore strait': 'singapore',
  jfk: 'queens', lga: 'queens', laguardia: 'queens', ewr: 'newark', ord: 'chicago', ohare: 'chicago', mia: 'miami', atl: 'atlanta', lax: 'los angeles', sfo: 'san francisco', iah: 'houston', mco: 'orlando', tpa: 'tampa', msy: 'new orleans', bos: 'boston', iad: 'washington dc', dca: 'washington dc', phl: 'philadelphia', clt: 'charlotte', den: 'denver', sea: 'seattle', lhr: 'london', heathrow: 'london', gatwick: 'crawley', cdg: 'paris', hnd: 'tokyo', nrt: 'narita', hkg: 'hong kong', sin: 'singapore', mnl: 'manila', syd: 'sydney', mel: 'melbourne', bne: 'brisbane' };
// Names whose best-known place is not the largest one called that.
const KNOWN = { cornwall: 'Truro, England', 'san juan': 'San Juan, Puerto Rico', 'virgin islands': 'Charlotte Amalie, U.S. Virgin Islands', 'us virgin islands': 'Charlotte Amalie, U.S. Virgin Islands', 'st thomas': 'Charlotte Amalie, U.S. Virgin Islands', 'saint thomas': 'Charlotte Amalie, U.S. Virgin Islands',
  'st croix': 'Christiansted, U.S. Virgin Islands', 'saint croix': 'Christiansted, U.S. Virgin Islands', 'hong kong sar': 'Hong Kong', 'turks and caicos': 'Cockburn Town, Turks & Caicos Islands', 'turks and caicos islands': 'Cockburn Town, Turks & Caicos Islands', 'yucatan peninsula': 'Merida, Mexico', yucatan: 'Merida, Mexico', newfoundland: "St. John's, Newfoundland and Labrador",
  'panama canal': 'Panama City, Panama', 'houston ship channel': 'Pasadena, Texas', pasadena: 'Pasadena, California', 'jeju island': '33.50,126.53', jeju: '33.50,126.53', 'suez canal': '30.60,32.27', acapulco: '16.86,-99.88', galway: '53.27,-9.05', 'lake tahoe': '38.94,-119.98', 'cape hatteras': '35.25,-75.53', 'kennedy space center': '28.57,-80.65', maui: '20.89,-156.47', 'fujian': 'Fuzhou, China' };

let db = null;
function load() {
  if (db) return db;
  const text = brotliDecompressSync(readFileSync(new URL('./places.tsv.br', import.meta.url))).toString('utf8');
  const admin = new Map(), adminByName = new Map(), places = [], byName = new Map(), countries = new Map();
  let part = '';
  for (const l of text.split('\n')) {
    if (l[0] === '#') { part = l; continue; }
    const c = l.split('\t');
    if (part === '#admin1') { admin.set(c[0], c[1]); const k = norm(c[1]); if (!adminByName.has(k)) adminByName.set(k, []); adminByName.get(k).push(c[0]); continue; }
    const p = { name: c[0], cc: c[1], a1: c[2], lat: +c[3], lon: +c[4], pop: +c[5] }; places.push(p);
    const k = norm(c[0]); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(p);
  }
  let dn = null; try { dn = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* codes only */ }
  for (const cc of new Set(places.map(p => p.cc))) { countries.set(norm(cc), cc); try { const n = dn && dn.of(cc); if (n) countries.set(norm(n), cc); } catch { /* skip */ } }
  for (const [k, v] of Object.entries(COUNTRY_ALIAS)) countries.set(k, v);
  return (db = { admin, adminByName, places, byName, countries, dn });
}

export const countryName = cc => { const { dn } = load(); try { return (dn && dn.of(cc)) || cc; } catch { return cc; } };
export const placeLabel = p => { const { admin } = load(); const a = admin.get(`${p.cc}.${p.a1}`); return [p.name, a && a !== p.name ? a : null, countryName(p.cc)].filter(Boolean).join(', '); };

// A qualifier is a country, or a state or province. Returns tests that a place must pass, or null if the word is neither.
function qualifier(q) {
  const { countries, adminByName, admin } = load(); const k = norm(q); if (!k) return null;
  const tests = [];
  if (/^[a-z]{2}$/.test(k) && admin.has(`US.${k.toUpperCase()}`)) tests.push(p => p.cc === 'US' && p.a1 === k.toUpperCase());
  if (AU[k]) tests.push(p => p.cc === 'AU' && p.a1 === AU[k]);
  if (CA[k]) tests.push(p => p.cc === 'CA' && p.a1 === CA[k]);
  for (const code of adminByName.get(k) || []) tests.push(p => `${p.cc}.${p.a1}` === code);
  if (countries.has(k) && (k.length > 2 || !tests.length || k === 'us' || k === 'uk')) tests.push(p => p.cc === countries.get(k));
  return tests.length ? p => tests.some(t => t(p)) : null;
}

const cityRows = k => { const { byName } = load();
  const a = CITY_ALIAS[k]; return (a && byName.get(a)) || byName.get(k) || byName.get(k + ' city') || (/ city$/.test(k) && byName.get(k.replace(/ city$/, ''))) || []; };

// A state or country name becomes its largest towns, spaced apart, so the worst of them can be reported.
function region(k) {
  const { adminByName, countries, places, admin } = load();
  let codes = (adminByName.get(k) || []).slice(); const cc = countries.get(k);
  const first = ['US.', 'AU.', 'CA.', 'GB.', 'IN.'].map(x => codes.find(c => c.startsWith(x))).find(Boolean);
  let test, label;
  if (k !== 'georgia' && cc && k.length > 2) { test = p => p.cc === cc; label = countryName(cc); }
  else if (codes.length) { const code = first || codes[0]; test = p => `${p.cc}.${p.a1}` === code; label = `${admin.get(code)}, ${countryName(code.slice(0, 2))}`; }
  else return null;
  const out = []; for (const p of places) { if (!test(p) || out.some(o => km(o, p) < 80)) continue; out.push(p); if (out.length === 4) break; }
  return out.length ? { kind: 'region', label, country: k !== 'georgia' && cc && k.length > 2 ? cc : null, points: out.map(p => ({ ...p, label: placeLabel(p) })), others: [] } : null;
}

export function km(a, b) { const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(s))); }

export function nearest(pt, maxKm = 300) { let best = null, d = maxKm; for (const p of load().places) { if (Math.abs(p.lat - pt.lat) > 3) continue; const x = km(p, pt); if (x < d) { d = x; best = p; } } return best && { ...best, km: d }; }

// The few seas people ask about in storm questions; everything else at sea can be asked by coordinates.
const SEAS = { 'north atlantic': [35, -45], 'atlantic ocean': [30, -45], atlantic: [30, -45], 'tropical atlantic': [15, -45], 'philippine sea': [18, 132], 'english channel': [50.2, -1], 'strait of hormuz': [26.5, 56.4], 'red sea': [20, 38.5], 'baltic sea': [57, 19], 'mediterranean sea': [36, 18], 'gulf of thailand': [10, 101.5], 'east china sea': [29, 125], 'taiwan strait': [24.3, 119.5], 'bering sea': [57, -175], 'lake michigan': [43.5, -87], 'lake superior': [47.6, -87.5], 'lake erie': [42.2, -81.2], 'lake huron': [44.8, -82.4], 'lake ontario': [43.6, -77.9], 'great lakes': [43.5, -87], 'gulf of mexico': [25.5, -90], 'gulf of america': [25.5, -90], 'caribbean sea': [15.5, -75], 'coral sea': [-17, 152], 'tasman sea': [-37, 158], 'bay of bengal': [15, 88], 'south china sea': [14, 115], 'north sea': [56, 3], 'arabian sea': [16, 65] };

// Storm regions that are not one state or country, each answered by the riskiest of a few towns in it.
const FL = 'Florida', ZONES = {
  'gulf coast': ['Houston, Texas', 'New Orleans, Louisiana', 'Mobile, Alabama', 'Tampa, Florida'],
  caribbean: ['San Juan, Puerto Rico', 'Kingston, Jamaica', 'Santo Domingo, Dominican Republic', 'Bridgetown, Barbados'],
  'south florida': [`Miami, ${FL}`, `West Palm Beach, ${FL}`, `Naples, ${FL}`], 'central florida': [`Orlando, ${FL}`, `Tampa, ${FL}`], 'florida panhandle': [`Pensacola, ${FL}`, `Panama City, ${FL}`, `Tallahassee, ${FL}`],
  'us east coast': ['Miami, Florida', 'Charleston, South Carolina', 'Virginia Beach, Virginia', 'New York City'], 'tornado alley': ['Oklahoma City, Oklahoma', 'Wichita, Kansas', 'Dallas, Texas', 'Omaha, Nebraska'],
  'northern california': ['San Francisco, California', 'Sacramento, California', 'Redding, California'], 'southern california': ['Los Angeles, California', 'San Diego, California', 'San Bernardino, California'],
  'north queensland': ['Cairns, Queensland', 'Townsville, Queensland', 'Mackay, Queensland'], 'central coast nsw': ['-33.43,151.34'],
  'texas gulf coast': ['Houston, Texas', 'Corpus Christi, Texas', 'Galveston, Texas', 'Brownsville, Texas'], 'mississippi gulf coast': ['Gulfport, Mississippi', 'Biloxi, Mississippi', 'Pascagoula, Mississippi'], 'louisiana coast': ['New Orleans, Louisiana', 'Houma, Louisiana', 'Lake Charles, Louisiana'],
  'north texas': ['Dallas, Texas', 'Wichita Falls, Texas', 'Denton, Texas'], 'central texas': ['Austin, Texas', 'Waco, Texas', 'Killeen, Texas'], 'south texas': ['Corpus Christi, Texas', 'Laredo, Texas', 'Brownsville, Texas'],
  midwest: ['Chicago, Illinois', 'Minneapolis, Minnesota', 'Saint Louis, Missouri', 'Detroit, Michigan'], 'northeast us': ['New York City', 'Boston, Massachusetts', 'Philadelphia, Pennsylvania', 'Buffalo, New York'], 'southeast us': ['Atlanta, Georgia', 'Miami, Florida', 'Charlotte, North Carolina', 'Birmingham, Alabama'],
  'mid atlantic': ['Washington, District of Columbia', 'Philadelphia, Pennsylvania', 'Virginia Beach, Virginia', 'Baltimore, Maryland'], 'pacific northwest': ['Seattle, Washington', 'Portland, Oregon', 'Spokane, Washington'], 'great plains': ['Oklahoma City, Oklahoma', 'Omaha, Nebraska', 'Wichita, Kansas', 'Rapid City, South Dakota'], appalachia: ['Asheville, North Carolina', 'Charleston, West Virginia', 'Knoxville, Tennessee', 'Pittsburgh, Pennsylvania'],
  'us west coast': ['Los Angeles, California', 'San Francisco, California', 'Portland, Oregon', 'Seattle, Washington'], 'dallas fort worth': ['Dallas, Texas', 'Fort Worth, Texas'], 'twin cities': ['Minneapolis, Minnesota', 'Saint Paul, Minnesota'],
  'atlantic canada': ['Halifax, Nova Scotia', "St. John's, Newfoundland and Labrador", 'Moncton, New Brunswick', 'Charlottetown, Prince Edward Island'], kyushu: ['Fukuoka, Japan', 'Kagoshima, Japan', 'Nagasaki, Japan', 'Miyazaki, Japan'], shikoku: ['Matsuyama, Japan', 'Kochi, Japan', 'Tokushima, Japan'], honshu: ['Tokyo, Japan', 'Osaka, Japan', 'Sendai, Japan', 'Hiroshima, Japan'],
  visayas: ['Cebu City, Philippines', 'Tacloban, Philippines', 'Iloilo, Philippines'], mindanao: ['Davao, Philippines', 'Cagayan de Oro, Philippines', 'Zamboanga, Philippines'], 'pearl river delta': ['Guangzhou, China', 'Shenzhen, China', 'Hong Kong'], 'north island': ['Auckland, New Zealand', 'Wellington, New Zealand', 'Napier, New Zealand'], 'south island': ['Christchurch, New Zealand', 'Dunedin, New Zealand', 'Nelson, New Zealand'],
  'new england': ['Boston, Massachusetts', 'Portland, Maine', 'Providence, Rhode Island', 'Burlington, Vermont'], luzon: ['Manila, Philippines', 'Tuguegarao, Philippines', 'Legazpi, Philippines', 'Baguio, Philippines'],
};
const zone = q => { const k = q.replace(/^the /, ''); const l = ZONES[{ 'us gulf coast': 'gulf coast', 'gulf coast of the united states': 'gulf coast', 'far north queensland': 'north queensland', 'northern queensland': 'north queensland', 'central coast': 'central coast nsw', 'east coast': 'us east coast', 'east coast of the united states': 'us east coast', 'southern florida': 'south florida', 'gulf coast of texas': 'texas gulf coast', 'texas coast': 'texas gulf coast', 'gulf coast of louisiana': 'louisiana coast', 'gulf coast of mississippi': 'mississippi gulf coast', 'mississippi coast': 'mississippi gulf coast', 'us midwest': 'midwest', 'midwestern us': 'midwest', 'midwestern united states': 'midwest', northeast: 'northeast us', 'northeastern us': 'northeast us', 'northeast united states': 'northeast us', 'northeastern united states': 'northeast us', 'us northeast': 'northeast us',
  southeast: 'southeast us', 'southeastern us': 'southeast us', 'southeast united states': 'southeast us', 'southeastern united states': 'southeast us', 'us southeast': 'southeast us', 'west coast': 'us west coast', 'east coast us': 'us east coast', 'us eastern seaboard': 'us east coast', 'eastern seaboard': 'us east coast', 'us mid atlantic': 'mid atlantic', dfw: 'dallas fort worth', 'dallas fort worth tx': 'dallas fort worth', 'dallas fort worth texas': 'dallas fort worth', 'dallas fort worth metroplex': 'dallas fort worth', 'minneapolis saint paul': 'twin cities', maritimes: 'atlantic canada', 'eastern canada': 'atlantic canada' }[k] || k]; if (!l) return null;
  const pts = l.map(strictPlace).filter(Boolean).map(r => r.points[0]); return pts.length ? { kind: 'region', label: k.replace(/\b\w/g, c => c.toUpperCase()).replace(/^Us /, 'US '), points: pts, others: [] } : null; };

const point = (p, others, note) => ({ kind: 'place', label: placeLabel(p), points: [{ ...p, label: placeLabel(p) }], note: note || null,
  others: others.filter(o => o !== p && km(o, p) > 40 && o.pop >= 20000).slice(0, 3).map(placeLabel) });

function strictPlace(raw) {
  const text = String(raw || '').trim(); if (!text) return null;
  const m = text.match(/^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
  if (m) {
    const pt = { lat: +m[1], lon: +m[2] }; if (Math.abs(pt.lat) > 90 || Math.abs(pt.lon) > 180) return null;
    const n = nearest(pt);
    return { kind: 'coordinates', label: `${pt.lat}, ${pt.lon}` + (n ? ` (${Math.round(n.km)} km from ${placeLabel(n)})` : ''), points: [{ ...pt, name: `${pt.lat}, ${pt.lon}`, label: `${pt.lat}, ${pt.lon}`, cc: n ? n.cc : null, a1: n ? n.a1 : null }], others: [] };
  }
  const clean = text.replace(/\b(near|around|the city of|city of|metro area|metropolitan area|area|region|downtown|greater)\b/gi, ' ').replace(/\b\d{4,5}(-\d{4})?\b/g, ' ');
  const z = zone(norm(text).replace(/ (united states|usa|us|philippines|japan|new zealand|china)$/, '')) || zone(norm(text)); if (z) return z;
  const known = KNOWN[norm(text)]; if (known && norm(known) !== norm(text)) { const hit = strictPlace(known); if (hit) return { ...hit, kind: 'place', label: hit.kind === 'coordinates' ? text : hit.label, points: hit.points.map(q => hit.kind === 'coordinates' ? { ...q, name: text, label: text } : q) }; }
  const sea = SEAS[norm(text)] || SEAS[norm(text).replace(/^the /, '')];
  if (sea) return { kind: 'sea', label: `${text} (one point at ${sea[0]}, ${sea[1]})`, points: [{ lat: sea[0], lon: sea[1], name: text, label: text, cc: null, a1: null }], others: [] };
  const parts = clean.split(/[,;()]/).map(s => s.trim()).filter(s => norm(s));
  if (!parts.length) return null;
  const tryName = (name, quals) => {
    const tests = quals.map(qualifier); if (tests.some(t => !t)) return null;
    let rows = cityRows(norm(name)).filter(p => tests.every(t => t(p)));
    if (norm(name) === 'newcastle' && rows.length && rows[0].cc === 'GB') rows = cityRows('newcastle upon tyne');
    return rows.length ? point(rows[0], quals.length ? [] : rows) : null;
  };
  if (parts.length > 1) {
    const hit = tryName(parts[0], parts.slice(1)) || (parts.length > 2 && (tryName(parts[0], parts.slice(2)) || tryName(parts[0], [parts[1]]) || tryName(parts[1], parts.slice(2))));
    if (hit) return hit;
    const joined = cityRows(norm(parts.slice(0, 2).join(' '))); if (joined.length) return point(joined[0], []);
    const r = region(norm(parts[0])); if (r) return r;
    // The town is not known, but the state or country is. Do not quietly answer for somewhere else.
    if (qualifier(parts[1])) return null;
  }
  if (parts.length === 1 && /^[A-Z]{2}$/.test(parts[0]) && load().admin.has(`US.${parts[0]}`)) return region(norm(load().admin.get(`US.${parts[0]}`)));
  const k = norm(parts[0]), reg = region(k); let rows = cityRows(k);
  // This miner's detail is Australian, so a large Australian city wins over a same-named one of similar size. The other is still listed.
  const oz = rows.find(p => p.cc === 'AU' && p.pop >= 100000 && p.pop >= rows[0].pop / 2); if (oz) rows = [oz, ...rows.filter(p => p !== oz)];
  if (reg && reg.country && rows.length && rows[0].cc !== reg.country) return reg;
  if (rows.length && (!reg || rows[0].pop >= 500000 || (rows[0].pop >= 50000 && !/^(US|AU|CA|GB)$/.test((reg.points[0] || {}).cc)))) return point(rows[0], rows);
  if (reg) return reg;
  const words = parts[0].split(/\s+/);
  for (let i = words.length - 1; i > 0; i--) { const hit = tryName(words.slice(0, i).join(' '), [words.slice(i).join(' ')]); if (hit) return hit; }
  for (let i = words.length - 2; i > 0; i--) if (qualifier(words[words.length - 1])) { const hit = tryName(words.slice(0, i).join(' '), [words.slice(i, -1).join(' '), words[words.length - 1]]); if (hit) return hit; }
  // "Port of X", "X County", "X Bay", "X Airport": answer for the town and say so.
const words1 = /\b(port of|port|county|parish|bay|harbou?r|airport|international|coast|coastal|beach|the)\b/gi, words2 = /\b(northern|southern|eastern|western|central|north|south|east|west)\b/gi;
  for (const short of [clean.replace(words1, ' '), clean.replace(words1, ' ').replace(words2, ' ')].map(x => x.replace(/-/g, ' ').trim()))
    if (norm(short) && norm(short) !== norm(clean)) { const hit = strictPlace(short); if (hit) return { ...hit, note: `"${text}" was matched to ${hit.label}.` }; }
  return null;
}

// Coordinates however people write them: "25.76N, 80.19W", "lat 25.76, lon -80.19", "25.7617° N, 80.1918° W".
function coords(text) {
  const t = text.replace(/[°º]/g, ' ').replace(/\b(latitude|longitude|lat|lon|lng|long)\b\s*[:=]?/gi, ' ');
  const m = t.match(/^[\s(]*(-?\d{1,2}(?:\.\d+)?)\s*([NS])?[\s,;]+(-?\d{1,3}(?:\.\d+)?)\s*([EW])?[\s)]*$/i); if (!m) return null;
  const la = Math.abs(+m[1]) * ((m[2] || '').toUpperCase() === 'S' || +m[1] < 0 ? -1 : 1), lo = Math.abs(+m[3]) * ((m[4] || '').toUpperCase() === 'W' || +m[3] < 0 ? -1 : 1);
  return strictPlace(`${la},${lo}`);
}

// Finds a place in a longer sentence: the longest run of words that names one, preferring runs that start with a capital.
function inSentence(text) {
  const words = text.replace(/[?!."]/g, ' ').split(/\s+/).filter(Boolean); if (words.length < 2 || words.length > 60) return null;
  for (let n = Math.min(6, words.length); n > 0; n--) for (let i = 0; i + n <= words.length; i++) {
    const w = words.slice(i, i + n); if (!/^[A-Z]/.test(w[0]) || !/^[A-Z]/.test(w[n - 1]) || /^(Is|Are|Will|What|Which|How|Does|Do|Can|The|A|An|Any|There|Should|Storm|Hurricane|Typhoon|Tornado|Severe|Tropical|High|Heavy|Christmas|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|UTC|LOW|HIGH)$/.test(w[0])) continue;
    const hit = strictPlace(w.join(' ').replace(/,$/, '')); if (hit && (n > 1 || hit.kind !== 'place' || hit.points[0].pop >= 50000)) return hit;
  }
  return null;
}

// The exact place when it is known. Otherwise the state or country it is in, clearly marked as wider than what was asked.
export function findPlace(raw) {
  const text = String(raw || '').trim(); if (!text) return null;
  const exact = coords(text) || strictPlace(text.replace(/\b(washington),?\s*d\.?\s*c\.?.*$/i, 'Washington, DC')) || strictPlace(text.replace(/\//g, '-').replace(/-/g, ' ')); if (exact) return exact;
  const parts = text.split(/[,;()]/).map(x => x.trim()).filter(Boolean);
  // "O'Hare International Airport, Chicago", "Harris County, TX"
  for (let i = 1; i < parts.length; i++) {
    const hit = strictPlace(parts.slice(i).join(', ')); if (!hit) continue;
    return { ...hit, wider: hit.kind === 'region', note: `"${parts.slice(0, i).join(', ')}" is not in the place list, so this answer is for ${hit.label}.` };
  }
  const air = text.match(/^(.+?)\s+(international\s+)?airport$/i); if (air) { const hit = strictPlace(air[1].replace(/[’']/g, '')); if (hit) return hit; }
  const hit = inSentence(text); return hit ? { ...hit, note: `Read as ${hit.label}.` } : null;
}
