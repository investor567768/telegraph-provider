// The details of a transaction that a question asks for by name, for a real one read from the chain (askedFor) and for one the
// question only describes (described). Everything is worked out by code. Nothing is guessed: when a fact is missing, no line is written.
const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)`, n = s => Number(String(s).replace(/,/g, ''));
const group = i => String(i).replace(/\B(?=(\d{3})+$)/g, ',');
const show = x => { const [i, f] = (x >= 1e6 ? String(Math.round(x)) : x.toFixed(10).replace(/\.?0+$/, '')).split('.'); return group(i) + (f ? '.' + f : ''); };
export const FUNCTIONS = {
  '0xa9059cbb': ['transfer(address,uint256)', 'an ERC-20 token transfer'], '0x23b872dd': ['transferFrom(address,address,uint256)', 'a token transfer made on behalf of the owner'],
  '0x095ea7b3': ['approve(address,uint256)', 'an approval: it lets a spender use a token up to a limit, and moves no tokens'], '0x42842e0e': ['safeTransferFrom(address,address,uint256)', 'an NFT transfer'],
  '0xa22cb465': ['setApprovalForAll(address,bool)', 'an approval for a whole NFT collection, which moves nothing'], '0xf242432a': ['safeTransferFrom(address,address,uint256,uint256,bytes)', 'an ERC-1155 transfer'],
  '0xd0e30db0': ['deposit()', 'a deposit, on WETH the wrapping of ETH'], '0x2e1a7d4d': ['withdraw(uint256)', 'a withdrawal, on WETH the unwrapping to ETH'], '0x40c10f19': ['mint(address,uint256)', 'a mint of new tokens'],
  '0x7ff36ab5': ['swapExactETHForTokens', 'a swap of ETH for tokens'], '0x18cbafe5': ['swapExactTokensForETH', 'a swap of tokens for ETH'], '0x38ed1739': ['swapExactTokensForTokens', 'a swap of one token for another'],
  '0x3593564c': ['execute(bytes,bytes[],uint256)', 'a call to the Uniswap Universal Router, usually a swap'], '0x5ae401dc': ['multicall(uint256,bytes[])', 'several calls in one, often a swap'], '0xac9650d8': ['multicall(bytes[])', 'several calls in one'],
};
const KINDS = { 0: 'a legacy transaction (type 0)', 1: 'an access-list transaction (type 1, EIP-2930)', 2: 'an EIP-1559 transaction (type 2)', 3: 'a blob transaction (type 3, EIP-4844)', 4: 'a set-code transaction (type 4, EIP-7702)' };
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
/** ERC-20 transfers in a receipt's logs: [{ contract, from, to, raw }]. An NFT transfer has a fourth topic and is left out. */
export const transfersIn = logs => (Array.isArray(logs) ? logs : []).filter(l => String(l?.topics?.[0]).toLowerCase() === TRANSFER && l.topics.length === 3 && /^0x[0-9a-f]{1,64}$/i.test(l.data || ''))
  .map(l => ({ contract: l.address, from: '0x' + l.topics[1].slice(-40), to: '0x' + l.topics[2].slice(-40), raw: BigInt(l.data) }));

/** One or two sentences that answer the detail the question names, from a transaction that was read. Empty when none is named. */
export function askedFor(question, o) {
  const q = String(question || ''), out = [], x = o.extra || {}, moves = o.transfers || [], fn = FUNCTIONS[x.selector], fee = o.fee_paid == null ? null : Number(o.fee_paid), value = o.value_exact == null ? null : Number(o.value_exact);
  const add = (re, text) => { if (text && re.test(q)) out.push(text); };
  add(/\b(?:type|legacy|eip-?1559|eip-?2930|eip-?4844|blob)\b/i, KINDS[x.type] && `It is ${KINDS[x.type]}.`);
  add(/\b(?:index|position)\b/i, x.index != null && `It is at index ${x.index} in block ${o.block_number}, counting from 0.`);
  add(/\b(?:max(?:imum)? (?:fee|priority)|priority fee|tip|maxfee\w*|maxpriority\w*)\b/i, x.max_fee_gwei && `Its max fee was ${show(Number(x.max_fee_gwei))} gwei and its max priority fee was ${show(Number(x.tip_gwei || 0))} gwei.`);
  add(/\b(?:input|calldata|call data|data field)\b/i, x.selector === null ? 'Its input data is empty (0x), so it called no function.' : x.selector && !fn && `Its input data starts with the function selector ${x.selector}.`);
  add(/\b(?:function|method|selector|called|call|decode|what did|what does|do|input|calldata|approv\w*|swap\w*)\b/i, fn && `It called ${fn[0]}, which is ${fn[1]}.`);
  add(/\b(?:approv\w*|allowance|spender|send|sent|move[ds]?|transfer\w*|what did|do|decode)\b/i, o.approval && `It approved ${o.approval.spender} to spend ${o.approval.unlimited ? 'an unlimited amount of' : `up to ${show(Number(o.approval.amount))}`} ${o.approval.symbol}. No tokens moved.`);
  add(/\b(?:tokens?|erc-?20|transfers?|received?|moved?|swap\w*|usd[ct]|dai|what did|decode|funds?|changed hands|logs?|events?)\b/i, moves.length && !o.token_transfer && `Token transfers in it: ${moves.slice(0, 4).map(m => `${show(Number(m.amount))} ${m.symbol} from ${m.from} to ${m.to}`).join('; ')}${o.transfer_count > Math.min(4, moves.length) ? `; ${o.transfer_count} in all` : ''}.`);
  add(/\b(?:contract|wallet|eoa|externally owned)\b/i, x.to_is_contract != null && /\b(?:recipient|receiver|to|address)\b/i.test(q) && `The address it was sent to is ${x.to_is_contract ? 'a contract' : 'an ordinary wallet, with no contract code'}.`);
  add(/\bwei\b/i, x.value_wei != null && `Its value was ${x.value_wei} wei.`);
  add(/\b(?:total(?! (?:transaction |gas |network )?(?:fees?|gas|cost))|including|altogether|in all|left the)\b/i, value != null && fee != null && o.status === 'confirmed' && `The sender paid ${show(value + fee)} ${o.coin} in all: ${show(value)} sent and ${show(fee)} in fees.`);
  if (o.status === 'failed') {
    add(/\b(?:why|reason|cause|wrong)\b/i, o.gas_used && o.gas_limit && (o.gas_used >= o.gas_limit * 0.985 ? 'It ran out of gas: it used its whole gas limit.' : `It did not run out of gas, since it used ${show(o.gas_used)} of a ${show(o.gas_limit)} limit. The contract it called rejected it.`));
    add(/\b(?:los[et]|lost|refund\w*|get back|returned|keep|kept|leave|left)\b/i, value > 0 && `The ${show(value)} ${o.coin} stayed with the sender. Only the fee was spent.`);
  }
  return [...new Set(out)].slice(0, 3).join(' ');
}

const DEC = { USDC: 6, USDT: 6, WBTC: 8, DAI: 18, WETH: 18, LINK: 18, UNI: 18 };
const AD = String.raw`(0x[0-9a-fA-F]{40}\b|0x[0-9a-fA-F]{2,8}(?:\.{2,3}|…)[0-9a-fA-F]{2,8})`;
/** The answer to a question that describes a transaction itself, worked out from its own facts. Null when it states too little. */
export function described(question) {
  const q = String(question || ''), text = q.replace(/\b0x[0-9a-fA-F]{64}\b/g, ' ');
  let m;
  const btc = text.match(new RegExp(`\\binputs?\\b[^.?]*?${NUM}\\s*(?:BTC)?[^.?]*\\boutputs?\\b([^?]*)`, 'i'));
  if (btc && /\bfee\b/i.test(q)) { const outs = [...btc[2].split(/\bwhat\b|\bhow\b/i)[0].matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(v => n(v[0])), fee = n(btc[1]) - outs.reduce((a, b) => a + b, 0); if (outs.length && fee >= 0) return `The fee is ${show(fee)} BTC: the inputs (${show(n(btc[1]))} BTC) minus the outputs (${show(outs.reduce((a, b) => a + b, 0))} BTC).`; }
  const get = re => { const v = text.match(re); return v ? n(v[1]) : null; }, W = String.raw`(?:\s*(?:per gas)?\s*(?:is|was|of|=|:)?\s*)`;
  const max = get(new RegExp(`\\bmax ?fee(?: ?per ?gas)?${W}${NUM}\\s*gwei`, 'i')), base = get(new RegExp(`\\bbase ?fee(?: ?per ?gas)?${W}${NUM}\\s*gwei`, 'i')), tip = get(new RegExp(`\\b(?:max ?)?(?:priority ?fee|tip)(?: ?per ?gas)?${W}${NUM}\\s*gwei`, 'i'));
  if (base != null && tip != null && /\b(?:gas price|effective|price)\b/i.test(q) && !/\bgas ?used\b/i.test(q)) { const p = max != null ? Math.min(max, base + tip) : base + tip; return max != null && max < base ? `It cannot be included now: its ${show(max)} gwei max fee is below the ${show(base)} gwei base fee.` : `The price paid is ${show(p)} gwei for each unit of gas: the ${show(base)} gwei base fee plus the ${show(p - base)} gwei priority fee${max != null ? `, within the ${show(max)} gwei maximum` : ''}.`; }
  if (/\binstruction ?error\b|\berr(?:or)?["'`]?\s*(?:field\s*)?(?:is|:|=)?\s*["'`]?(?:null|none|empty)\b/i.test(q) && /\bsolana\b|\bslot\b/i.test(q)) return /\binstruction ?error\b/i.test(q) ? 'The Solana transaction failed: one of its instructions returned an error, so all its changes were undone. The fee was still charged.' : `Yes, it succeeded. On Solana an empty error field (err: null) means that every instruction ran without an error${(m = q.match(/\bslot (\d[\d,]*)/i)) ? `, here in slot ${m[1]}` : ''}.`;
  const sel = Object.keys(FUNCTIONS).find(k => text.toLowerCase().includes(k));
  if (sel) return `The selector ${sel} is ${FUNCTIONS[sel][0]}, which is ${FUNCTIONS[sel][1]}.${sel === '0xa9059cbb' ? ' The recipient and the raw amount follow it in the input data.' : ''}`;
  if ((m = text.match(/\bvalue\b[^.?]*?\b0x0*([1-9a-f][0-9a-f]{0,24})\b/i)) && !/\btransfer (?:event|log)\b|\btokens?\b/i.test(q)) { const wei = BigInt('0x' + m[1]); return `That is ${show(Number(wei) / 1e18)} ETH, because the value is ${wei} wei in hexadecimal and 1 ETH is 10^18 wei.`; }
  if (/\btransfer\b[^?]*\bfrom\b[^?]*(?:\b0x0{3,}(?:\.{2,3}|…)?0*\b|\bzero address\b)/i.test(text)) return 'It is a mint. A Transfer event from the zero address means that new tokens were created and given to the recipient, not moved from another holder.';
  if (/\btransfer\b[^?]*\bto\b[^?]*(?:\b0x0{3,}(?:\.{2,3}|…)?0*\b|\bzero address\b)/i.test(text)) return 'It is a burn. A Transfer event to the zero address means that the tokens were destroyed.';
  const made = text.match(new RegExp(`\\bcontractAddress\\b["'\`\\s]*(?:is|was|=|:)?["'\`\\s]*${AD}`, 'i')); if (made) return `It deployed a new contract at ${made[1]}. A receipt has a contract address, and an empty "to" field, only when the transaction creates a contract.`;
  const sym = Object.keys(DEC).find(s => new RegExp(`\\b${s}\\b`, 'i').test(q)), raw = sym && text.match(/\b(?:value|amount|data)\b["'`\s]*(?:is|of|was|=|:)?["'`\s]*(\d{5,})\b(?!\s*(?:usd|dai|w|link|uni))/i), dec = n(text.match(/\b(\d{1,2}) decimals\b/i)?.[1] ?? DEC[sym]);
  if (raw && /\b(?:logs?|event|raw|transfer|decimals)\b/i.test(q)) return `${show(Number(raw[1]) / 10 ** dec)} ${sym} moved: ${sym} has ${dec} decimals, so the raw value ${raw[1]} is divided by 10^${dec}.${/\bstatus\b[^,.;]*\b(?:0x1|1|success)\b/i.test(q) ? ' A status of 1 means that the transaction succeeded.' : ''}`;
  if (/\blogs?\b[^.?]*\b(?:empty|none|no)\b|\bno (?:logs?|events?)\b/i.test(q) && /\btokens?\b|\btransfer\b/i.test(q)) return 'Not proven. A standard token transfer writes a Transfer event, so a successful transaction with empty logs shows no token movement, whatever its status says. Check the token contract, the input data and the recipient\'s balance.';
  const amount = text.match(new RegExp(`${NUM}\\s*(ETH|BNB|POL|MATIC|AVAX|CELO|BTC|SOL|USDC|USDT|DAI|WETH|WBTC)\\b`)), a = text.match(new RegExp(`\\bfrom\\b[\\s:]*(?:address |wallet )?${AD}`, 'i')), b = text.match(new RegExp(`\\bto\\b[\\s:]*(?:address |wallet )?${AD}`, 'i'));
  if (amount && a && b) { const bad = /\b(?:fail\w*|revert\w*)\b|\bstatus\b[^,.;?]*\b0x0\b/i.test(text), block = text.match(/\bblock(?: number)?[\s:]*#?(\d[\d,]{2,})/i)?.[1]; return bad ? `The transfer of ${amount[1]} ${amount[2]} from ${a[1]} to ${b[1]} failed, so nothing arrived and the amount stayed with ${a[1]}.` : `${b[1]} received ${amount[1]} ${amount[2]} from ${a[1]}${block ? `, in block ${block}` : ''}.`; }
  return null;
}
