import { MINERS, GROUPS, PAID, find } from './miners.js';
import { icon } from './icons.js';

const $ = s => document.querySelector(s), screen = $('#screen'), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const REPO = 'https://github.com/investor567768/telegraph-provider/blob/main/';
const TABS = [['ask', 'Ask'], ['miners', 'Miners'], ['out', 'Last out'], ['slips', 'Saved'], ['proof', 'Proof']];
$('#tabs').innerHTML = '<a class="home" href="#ask">Telegraph Provider</a>' + TABS.map(([k, t]) => `<a href="#${k}" data-k="${k}">${icon(k)}${t}</a>`).join('');
const top = note => `<div class="top"><a class="brand" href="#ask"><span class="logo">${icon('mark')}</span>Telegraph Provider</a><span>${esc(note)}</span></div>`;
const title = m => m.id ? `Telegraph miner #${m.id}` : 'Free tool';
let toastTimer; const toast = t => { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, 2200); };
const copy = async t => { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('Copying is blocked in this browser'); } };

/* saved answers are kept in this browser only */
const KEY = 'tp-slips';
const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a : []; } catch { return []; } };
const store = a => { try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, 60))); return true; } catch { return false; } };

/* asking a miner: the same public addresses that Telegraph calls */
const same = (a, b) => new URLSearchParams(a).toString() === new URLSearchParams(b).toString();
const link = (m, p) => `#miner/${m.path}?${new URLSearchParams(p)}`;
async function call(m, params) {
  const t0 = performance.now(), stop = new AbortController(), timer = setTimeout(() => stop.abort(), 32000);
  try {
    const r = await fetch(`/api/${m.path}?${new URLSearchParams(params)}`, { signal: stop.signal }), j = await r.json();
    let text = typeof j === 'string' ? j : j.answer || j.reason || j.error || 'It gave no answer.';
    const bad = !r.ok || /^Unknown\b/.test(text) || (j && j.error);
    let head = null; try { head = bad ? (r.ok ? 'Not known' : 'No answer') : m.head?.(j) || null; } catch { head = null; }
    if (!head && text.length < 44) head = text.replace(/\.$/, '');
    if (!bad && m.say) text = m.say(text);
    let bar = null; try { bar = bad ? null : m.bar?.(j); } catch { bar = null; }
    return { ok: true, j, text: head && text.replace(/\.$/, '') === head ? '' : text.replace(/^Unknown: (.)/, (x, c) => c.toUpperCase()), head, bar: Number.isFinite(bar) ? Math.max(0, Math.min(1, bar)) : null, options: Array.isArray(j?.options) ? j.options.map(o => o.name || o).filter(x => typeof x === 'string') : [], secs: ((performance.now() - t0) / 1000).toFixed(1) };
  } catch { return { ok: false, head: 'No reply', text: 'The miner could not be reached in time. Your connection or one of its sources may be slow. Try again.', secs: null, options: [] }; }
  finally { clearTimeout(timer); }
}
const askedLine = (m, p) => Object.entries(p).map(([k, v]) => k === 'question' ? v : k === 'chain' ? `on ${v}` : v === 'DMARC' ? null : v).filter(Boolean).join(m.key2 ? ' to ' : ', ');

/* drawing */
const tile = m => `<span class="ic ${m.tint}">${icon(m.icon)}</span>`;
const who = m => `<div class="who">${tile(m)}<span><b>${esc(title(m))}</b><small>Reads ${esc(m.reads.join(', '))}</small></span></div><div class="track"><i></i></div>`;
const head = a => a ? `<p class="answer ${a.length > 16 ? 'mid' : ''}">${esc(a)}</p>` : '';
const gauge = v => v != null ? `<div class="gauge" role="img" aria-label="${v} out of 1"><i style="width:${v * 100}%"></i></div>` : '';
function answerCard(m, a) {
  return `<article class="card in-new">${head(a.head)}${gauge(a.bar)}<p class="words clip">${esc(a.text)}</p><button class="more" type="button" data-a="more" hidden>Show all</button>${a.options.length ? `<ul class="opts">${a.options.slice(0, 6).map(o => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}
    <p class="meta">${a.secs ? `Free preview, answered in ${a.secs} s` : ''}</p>
    <div class="acts">${a.ok ? `<button class="act" type="button" data-a="save">${icon('save')}Save</button><button class="act" type="button" data-a="share">${icon('share')}Share</button>` : '<button class="act full" type="button" data-a="again">Try again</button>'}</div>${m.id ? '<button class="act tele" type="button" data-a="tele">Request it through Telegraph</button>' : ''}
    ${a.ok ? `<details class="raw"><summary>Full reply</summary><pre>${esc(JSON.stringify(a.j, null, 2))}</pre></details>` : ''}</article>`;
}
let turn = 0;
async function run(m, params, asked, feed, holder, again) {
  const mine = ++turn; holder.classList.add('busy'); feed.innerHTML = '';
  const a = await call(m, params); if (mine !== turn || !feed.isConnected) return;
  holder.classList.remove('busy'); feed.innerHTML = answerCard(m, a);
  const el = feed.firstElementChild, words = el.querySelector('.words'), more = el.querySelector('[data-a=more]');
  if (words.scrollHeight > words.clientHeight + 4) more.hidden = false; else words.classList.remove('clip');
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'), k = b?.dataset.a;
    if (k === 'more') { words.classList.remove('clip'); more.hidden = true; }
    if (k === 'again') again();
    if (k === 'save') { const ok = store([{ t: Date.now(), path: m.path, params, asked, head: a.head, text: a.text }, ...load()]); toast(ok ? 'Saved on this device' : 'This browser does not allow saving'); if (ok) { b.disabled = true; b.lastChild.textContent = 'Saved'; } }
    if (k === 'share') share(m, params, asked, a);
    if (k === 'tele') telegraph(m, params);
  });
}
async function share(m, params, asked, a) {
  const url = location.origin + '/' + link(m, params), text = `${asked}\n${[a.head, a.text].filter(Boolean).join('. ').slice(0, 400)}\n${title(m)}`;
  if (navigator.share) { try { await navigator.share({ title: 'Telegraph Provider', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copy(text + '\n' + url);
}
function telegraph(m, params) {
  const d = $('#sheet'), body = JSON.stringify({ miner: m.id, endpoint: m.at, method: 'GET', payload: params }, null, 2);
  d.innerHTML = `<div class="sheet"><h2>Request it through Telegraph</h2><p>This answer was a free preview, straight from the miner. An app or AI agent requests the same intelligence through Telegraph, pays for it, and gets a receipt anyone can check.</p>
    ${m.test ? `<p><b>Miner #${m.id} is still in Telegraph's own test,</b> so it cannot be requested there yet.</p>` : `<p>With Telegraph's MCP server connected, the tool is <b>telegraph_ask_miner</b>:</p><pre>${esc(body)}</pre>`}
    <div class="acts">${m.test ? '' : '<button class="act full" type="button" data-s="copy">Copy</button>'}<a class="act" href="https://anjoman.ai/dashboard/integrations" target="_blank" rel="noopener">Connect Telegraph</a><button class="act" type="button" data-s="close">Close</button></div></div>`;
  d.onclick = e => { const k = e.target.closest('[data-s]')?.dataset.s; if (k === 'copy') copy(body); if (k === 'close' || e.target === d) d.close(); }; d.showModal();
}

/* ask */
const TRY = ['Is a storm coming to Lagos?', 'What is Bitcoin worth?', 'Can someone fake email from google.com?', 'Is the volume of BRETT on Base real?', 'Did Tesla file anything?', 'How long from Lagos to Accra by truck?'];
const askBox = hint => `<form class="box"><input id="q" autocomplete="off" enterkeyhint="send" aria-label="Your question" placeholder="${hint}"><button class="go up" aria-label="Ask">${icon('up')}</button></form>`;
function askScreen(text) {
  screen.className = 'screen ask';
  const send = t => { t = t.trim(); if (!t) return $('#q').focus(); const to = '#ask?q=' + encodeURIComponent(t); if (location.hash === to) route(); else location.hash = to; };
  const arm = () => screen.querySelector('form').addEventListener('submit', e => { e.preventDefault(); $('#q').blur(); send($('#q').value); });
  if (!text) {
    screen.innerHTML = `<div class="in body">${top('Telegraph testnet')}<div class="hello"><h1>What do you need to know?</h1><p>Specialist intelligence, served through Telegraph. 16 miners, 13 of them new in Part&nbsp;2.</p></div>${askBox('Ask a question')}
      <p class="sub">Try one</p><ul class="list">${TRY.map(t => { const m = find(t)[0]; return `<li><a href="#ask?q=${encodeURIComponent(t)}">${tile(m)}<span><b>${esc(t)}</b><small>${esc(m.name)}</small></span><em>#${m.id}</em></a></li>`; }).join('')}<li><a class="trust" href="#proof"><span class="ic night">${icon('proof')}</span><span><b>15 miners paid through Telegraph</b><small>Open the receipts</small></span><em>Proof</em></a></li></ul></div>`;
    arm(); return;
  }
  const near = find(text)[0], params = near && near.take(text), box = inner => `<article class="card in-new">${inner}</article>`;
  screen.innerHTML = `<div class="in body">${top('Free preview')}<div class="asking"><h1 class="${text.length > 90 ? 'longest' : ''}">${esc(text)}</h1></div>${near ? who(near) : ''}<div id="feed" aria-live="polite"></div></div><div class="askbar"><div class="in">${askBox('Ask another question')}</div></div>`; arm();
  const feed = $('#feed');
  if (params) { const said = askedLine(near, params), go = () => run(near, params, text === said ? text : text, feed, screen, go); go(); return; }
  feed.innerHTML = near ? box(`${head('One detail missing')}<p class="words">${esc(near.name)} can answer this. It needs: ${esc(near.label.toLowerCase())}.</p><div class="acts"><a class="act full" href="#miner/${near.path}">Open ${esc(near.name)}</a></div>`)
    : box(`${head('Not one of ours')}<p class="words">None of these 16 miners covers that. Another builder's miner may, and Telegraph can choose one for you.</p><div class="acts"><a class="act full" href="#miners">See what ours answer</a><a class="act" href="https://anjoman.ai/dashboard/explore" target="_blank" rel="noopener">Explore Telegraph</a></div>`);
}

/* miners */
let kind = -1;
function minersScreen() {
  screen.className = 'screen miners';
  const row = m => `<li><a href="#miner/${m.path}">${tile(m)}<span><b>${esc(m.q)}</b><small>${esc(m.does)}</small></span><em>${m.id ? '#' + m.id : 'free tool'}${m.test ? '<br>in testing' : ''}</em></a></li>`;
  const draw = () => { $('#list').innerHTML = MINERS.filter(m => kind < 0 || m.g === kind).map(row).join(''); screen.querySelectorAll('.kinds button').forEach((b, i) => b.setAttribute('aria-pressed', String(i - 1 === kind))); };
  screen.innerHTML = `<div class="in">${top('15 of 16 live')}<div class="pagehead"><h1>16 miners, one tap each</h1><p>Each one is a service on Telegraph that apps and AI agents can request.</p></div><div class="kinds" role="group" aria-label="Topic">${['All', ...GROUPS].map(g => `<button type="button">${g}</button>`).join('')}</div><ul class="list" id="list"></ul></div>`;
  screen.querySelectorAll('.kinds button').forEach((b, i) => b.addEventListener('click', () => { kind = i - 1; draw(); })); draw();
}
function minerScreen(m, given) {
  screen.className = 'screen';
  const box = (id, label) => `<div class="box"><input id="${id}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${esc(label)}" placeholder="${esc(label)}" required>${id === (m.key2 ? 'b' : 'a') ? `<button class="go up" aria-label="Ask">${icon('up')}</button>` : ''}</div>`;
  screen.innerHTML = `<div class="in"><div class="top"><a class="back" href="#miners">${icon('back')}Miners</a><span>${m.test ? 'In testing' : m.id ? 'Live on Telegraph' : 'Free tool'}</span></div><div class="asking"><h1>${esc(m.q)}</h1></div>
    <form class="stack">${box('a', m.label)}${m.key2 ? box('b', m.label2) : ''}</form><div class="tries">${m.eg.map(e => `<button class="try" type="button">${esc(e[0])}</button>`).join('')}</div><div class="gap">${who(m)}</div><div id="feed" aria-live="polite"></div>
    <div class="about">${m.not ? `<p><b>What it will not do.</b> ${esc(m.not)}</p>` : ''}${m.more ? `<p><a href="${m.more[1]}">${esc(m.more[0])}</a></p>` : ''}${m.intent ? `<p>Telegraph Intent <code>${m.intent}</code>, registration #${m.id}${m.part1 ? ', from Part 1' : ''}.</p>` : '<p>A free tool on this site. It is not a registered miner.</p>'}</div></div>`;
  const a = $('#a'), b = $('#b'), feed = $('#feed'), chips = [...screen.querySelectorAll('.try')]; let extra = {};
  const go = params => { chips.forEach((c, i) => c.setAttribute('aria-pressed', String(same(m.eg[i][1], params)))); history.replaceState(null, '', link(m, params)); run(m, params, askedLine(m, params), feed, screen, () => go(params)); };
  const fill = p => { a.value = p[m.key] ?? p.question ?? ''; if (b) b.value = p[m.key2] ?? ''; extra = Object.fromEntries(Object.entries(p).filter(([k]) => ![m.key, m.key2, 'question'].includes(k))); };
  chips.forEach((c, i) => c.addEventListener('click', () => { fill(m.eg[i][1]); go(m.eg[i][1]); }));
  a.addEventListener('input', () => { delete extra.chain; });
  screen.querySelector('form').addEventListener('submit', e => {
    e.preventDefault(); a.blur(); const v = a.value.trim();
    if (b) return go({ [m.key]: v, [m.key2]: b.value.trim() });
    if (m.long && v.split(/\s+/).length > 3) return go({ [m.long]: v });
    const read = v.split(/\s+/).length > 3 && m.key !== 'question' && m.take(v); go(read || { ...m.fixed, ...extra, [m.key]: v });
  });
  const p = given && Object.keys(given).length ? given : m.eg[0][1]; fill(p); go(p);
}

/* last one out */
const usd = x => '$' + Number(x).toLocaleString('en-US', { maximumFractionDigits: x < 100 ? 2 : 0, minimumFractionDigits: x < 100 ? 2 : 0 });
const SCAN = { Solana: 'https://solscan.io/', Ethereum: 'https://etherscan.io/', Base: 'https://basescan.org/', 'BNB Smart Chain': 'https://bscscan.com/', 'Arbitrum One': 'https://arbiscan.io/', Polygon: 'https://polygonscan.com/', 'OP Mainnet': 'https://optimistic.etherscan.io/', Celo: 'https://celoscan.io/', Avalanche: 'https://snowscan.xyz/', Gnosis: 'https://gnosisscan.io/', Linea: 'https://lineascan.build/' };
const LOST = '7T8KfqBrBrW7ZvgkhgzqvfogmBahRZ8bdsRqYS8Lpump';
function outScreen(token, amount) {
  screen.className = 'screen';
  screen.innerHTML = `<div class="in">${top('Free tool')}<div class="pagehead"><h1>Everyone sells before you. What is left?</h1><p>Paste a token before you buy it. The answer comes from the money really in its pool, not from the price.</p></div>
    <form class="stack"><div class="box"><input id="tk" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Token contract address" placeholder="Token address: Solana, or 0x…" required></div><div class="two"><div><label class="lbl" for="am">Dollars you would put in</label><div class="box"><input id="am" inputmode="decimal" value="100"></div></div><button class="go" id="ck">Check</button></div></form>
    <div class="gap" id="res" aria-live="polite"><button class="act" type="button" id="eg">Try the token its builder lost money on</button></div><div id="wash"></div>
    <div class="fine"><h2>Why it exists</h2><p>The person who built it bought a launch, watched the dev sell, and could not get out. On 27 December 2026 a well-known checker still listed no risks for that token.</p><h2>What it does not tell you</h2><p>It is a worst case, not a forecast, and not financial advice. It never calls a token safe. It is meant for new and small tokens: big ones sell in many places, so for them you see only the real money in the pool.</p><p>Data: DexScreener, RugCheck, GoPlus and public blockchain servers. Trades: <a href="https://www.geckoterminal.com">Powered by GeckoTerminal</a>. Prices: Chainlink, DexScreener and <a href="https://www.coingecko.com">Powered by CoinGecko API</a>. <a href="${REPO}docs/sources.md">Sources and terms</a>.</p></div></div>`;
  const get = async u => { const r = await fetch(u), j = await r.json(); if (!r.ok) throw Error(j.error || 'Try again shortly.'); return j; };
  const check = async (tok, am) => {
    const me = ++turn, q = 'token=' + encodeURIComponent(tok), res = $('#res'), wash = $('#wash'); res.innerHTML = '<div class="busy" role="status"><p class="meta">Reading the pool…</p><div class="track"><i></i></div></div>'; wash.innerHTML = ''; $('#ck').disabled = true;
    history.replaceState(null, '', `/check?${q}&usd=${encodeURIComponent(am)}`);
    try {
      const a = await get(`/api/token-exit?${q}&usd=${encodeURIComponent(am)}`); if (me !== turn || !res.isConnected) return;
      if (a.confidence === 0) res.innerHTML = `<div class="card in-new"><p class="danger">${esc(a.answer)}</p></div>`;
      else {
        const has = a.you_get_back_last_usd !== null, bars = has ? [['You sell first', a.you_get_back_now_usd], ...(a.you_get_back_after_top10_usd !== null ? [['10 biggest holders sell first', a.you_get_back_after_top10_usd]] : []), ['Everyone sells first', a.you_get_back_last_usd]] : [];
        const say = has ? (a.verdict === 'almost_everyone_has_left' ? `Almost everyone has already sold ${a.token_symbol}, so there are few sellers left ahead of you, and little reason to expect new buyers.` : `That is ${a.token_symbol} on ${a.chain} if every other holder sells first.`) : `That is the most all sellers of ${a.token_symbol} together could take out of this pool today. ${a.verdict === 'sells_in_many_places' ? 'It also sells in other places, so the last one out figure would mislead here and is left out.' : 'The last one out figure is not worked out for this kind of pool.'}`;
        res.innerHTML = `<div class="card in-new"><p>${has ? `Put in ${usd(a.spend_usd)}, sell last, get back about` : 'Real money in the pool'}</p><p class="huge">${usd(has ? a.you_get_back_last_usd : a.real_money_in_pool_usd)}</p><p class="words">${esc(say)}</p>${has ? `<div class="bars">${bars.map(x => `<div><p>${x[0]}<b>${usd(x[1])}</b></p><span><i style="width:0" data-h="${Math.min(100, 100 * x[1] / a.spend_usd)}"></i></span></div>`).join('')}</div>` : ''}${a.warning ? `<p class="danger" style="margin-top:16px">${esc(a.warning)}</p>` : ''}<p class="meta">Real money in the pool: ${esc(a.real_money)}, ${usd(a.real_money_in_pool_usd)}. It is ${esc(a.stage)}.${a.creator_holds === 0 ? ' The wallet that made it holds none now.' : a.creator_holds > 0 ? ' The wallet that made it still holds some.' : ''}</p><p class="hash">${esc(a.token_contract)}</p></div>`;
        requestAnimationFrame(() => requestAnimationFrame(() => res.querySelectorAll('[data-h]').forEach(i => i.style.width = i.dataset.h + '%')));
      }
    } catch (e) { if (me === turn && res.isConnected) res.innerHTML = `<div class="card in-new"><p class="danger">${esc(e.message === 'Failed to fetch' ? 'Could not reach the checker. Try again.' : e.message)}</p></div>`; }
    finally { if (me === turn && $('#ck')) $('#ck').disabled = false; }
    try {
      const b = await get(`/api/wash-trading?${q}`); if (me !== turn || !wash.isConnected) return; const base = SCAN[b.chain], tx = (h, t) => base && h ? ` <a href="${base}tx/${encodeURIComponent(h)}" target="_blank" rel="noopener">${t}</a>` : '';
      wash.innerHTML = `<div class="card"><h2>Is the trading real?</h2><p class="words">${esc((b.answer || '').replace(/^Unknown: (.)/, (x, c) => 'Not known: ' + c))}</p>${(b.loop_wallets || []).slice(0, 3).map(l => `<p class="hash">${esc(l.wallet)} made ${esc(l.buys)} buys and ${esc(l.sells)} sells.${tx(l.example_buy, 'one buy')}${tx(l.example_sell, 'one sell')}</p>`).join('')}</div>`;
    } catch { /* the main answer stands without it */ }
  };
  screen.querySelector('form').addEventListener('submit', e => { e.preventDefault(); check($('#tk').value.trim(), $('#am').value.trim() || '100'); });
  $('#eg').addEventListener('click', () => { $('#tk').value = LOST; check(LOST, $('#am').value.trim() || '100'); });
  if (token) { $('#tk').value = token; if (amount) $('#am').value = amount; check(token, $('#am').value); }
}

/* saved */
function slipsScreen() {
  screen.className = 'screen';
  const all = load().filter(s => s && MINERS.some(m => m.path === s.path));
  screen.innerHTML = `<div class="in">${top('On this device')}<div class="pagehead"><h1>Saved answers</h1></div>${all.length ? all.map((s, i) => { const m = MINERS.find(x => x.path === s.path); return `<article class="card saved"><p class="asked">${esc(s.asked)}</p>${s.head ? `<p class="big">${esc(s.head)}</p>` : ''}<p class="words clip">${esc(s.text)}</p><footer><span>${esc(title(m))}<br>${new Date(s.t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span><button type="button" data-g="${i}">Ask again</button><button type="button" data-d="${i}">Delete</button></footer></article>`; }).join('') : '<div class="empty"><p>Nothing saved yet. Ask a question, then tap <b>Save</b> to keep the answer here.</p><a class="act full" href="#ask">Ask a question</a></div>'}</div>`;
  screen.onclick = e => { const g = e.target.dataset?.g, d = e.target.dataset?.d; if (g != null) location.hash = link({ path: all[g].path }, all[g].params); if (d != null) { store(all.filter((x, i) => i !== +d)); slipsScreen(); } };
}

/* proof */
function proofScreen() {
  screen.className = 'screen proof';
  const row = (t, s, v, to) => `<a href="${to}" target="_blank" rel="noopener"><span>${t}<small>${s}</small></span><span class="big">${v}</span></a>`;
  screen.innerHTML = `<div class="in">${top('Telegraph testnet')}<div class="pagehead"><h1>Check our work</h1><p>Every claim here opens something you can check yourself.</p></div><div class="rows">
    <details><summary><span>Live miners paid through Telegraph<small>Asked through its MCP server on 31 December 2026. Tap for the receipts</small></span><span class="big">15</span></summary><ul class="paid">${PAID.map(p => `<li><span>#${p.id} ${esc(p.q)}</span><a href="${p.url}" target="_blank" rel="noopener">receipt</a><b>${esc(p.a)}</b></li>`).join('')}</ul></details>
    ${row('Mistakes we found and fixed', 'In our own miners, each now with a test', 7, REPO + 'docs/part-2.md#wrong-answers-we-found-ourselves-and-fixed')}${row('Miners with their limits listed', 'What each one will not answer', 13, REPO + 'docs/part-2.md#what-each-miner-will-not-answer')}${row('Minutes to judge it', "A judges' guide, with proof for each criterion", 5, REPO + 'JUDGES.md')}</div>
    <h2>Used by other builders</h2><div class="plain"><p><a href="https://countersign.ink/cascade.html" target="_blank" rel="noopener">Anthony's Cascade Desk</a> requests the power price and storm miners through Telegraph, and pays for each answer.</p><p><a href="https://adversarialeval.vercel.app/cascade" target="_blank" rel="noopener">Rita's Cascade app</a> shows our power price and storm cards.</p></div>
    <h2>Go deeper</h2><div class="plain"><p><a href="/grid#cascade">Australia's power grid</a>: storms, power cuts and what a price spike cost each industry.</p><p><a href="https://github.com/investor567768/telegraph-provider" target="_blank" rel="noopener">Code</a>, <a href="${REPO}docs/sources.md" target="_blank" rel="noopener">data sources and terms</a>, and <a href="${REPO}docs/mcp-evidence.md" target="_blank" rel="noopener">every Telegraph request with its full reply</a>.</p></div></div>`;
}

/* one screen at a time. Older links keep working */
const OLD = { home: '#ask', route: '#miner/route-eta', hash: '#miner/hashprice' }, GRID = ['aemo', 'storm', 'cascade', 'grid', 'aemo-shock', 'aemo-out', 'af'];
function route() {
  turn++; screen.onclick = null; const raw = location.hash.slice(1), [name, qs] = raw.split(/\?(.*)/s), p = Object.fromEntries(new URLSearchParams(qs || ''));
  if (GRID.includes(name)) return location.replace('/grid#' + name);
  if (OLD[name]) return location.replace(OLD[name]);
  const checking = !name && /^\/check/.test(location.pathname), q = new URLSearchParams(location.search);
  if (!checking && /^\/check/.test(location.pathname)) history.replaceState(null, '', '/' + location.hash);
  const m = name.startsWith('miner/') && MINERS.find(x => x.path === name.slice(6) || x.id === name.slice(6)), tab = checking ? 'out' : m ? 'miners' : TABS.some(t => t[0] === name) ? name : 'ask';
  document.querySelectorAll('#tabs a').forEach(a => a.dataset.k === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (m) minerScreen(m, p); else if (tab === 'out') outScreen(checking ? q.get('token') : p.token, checking ? q.get('usd') : p.usd); else ({ ask: () => askScreen(p.q?.trim()), miners: minersScreen, slips: slipsScreen, proof: proofScreen })[tab]();
  screen.scrollTop = 0;
}
document.addEventListener('click', e => { const a = e.target.closest('a[href="#ask"]'); if (!a) return; e.preventDefault(); if (location.hash === '#ask' || (!location.hash && location.pathname === '/')) location.reload(); else if (location.pathname !== '/') location.href = '/#ask'; else location.hash = '#ask'; });
addEventListener('hashchange', route); addEventListener('popstate', () => { if (!location.hash) route(); }); route();
