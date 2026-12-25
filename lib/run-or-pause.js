// Should a Bitcoin mining site run or pause at this power price? Mission 12, Telegraph Hackathon Season II Part 2.
// The two inputs are bought through Telegraph; this file only does the arithmetic and refuses to decide on bad inputs.

export const LIMITS = { priceMinutes: 20, blockHours: 3 };
const num = v => typeof v === 'number' && Number.isFinite(v);
const r2 = v => Math.round(v * 100) / 100 + 0; // no "-0"

// hashprice: answer of a MINING_HASHPRICE_VERIFY miner. power: answer of a GRID_POWER_PRICE miner.
// jPerTh: the machines' efficiency, which the operator supplies. now: the moment the decision is for.
export function decide({ hashprice, power, jPerTh, now = new Date(), limits = LIMITS }) {
  const hold = reason => ({ decision: 'HOLD', reason });
  if (!num(jPerTh) || jPerTh <= 0 || jPerTh > 200) return hold('The machine efficiency must be between 0 and 200 J/TH.');
  const usd = hashprice?.hashprice_usd_per_ph_day, mwhPrice = power?.lmp_usd_per_mwh, t = new Date(now).getTime();
  if (!num(usd) || usd <= 0) return hold('No hashprice was bought, so there is nothing to compare the power price with.');
  if (!num(mwhPrice)) return hold('No power price was bought. A decision without one would be a guess.');
  const block = Date.parse(hashprice.block_time), start = Date.parse(power.interval_start), end = Date.parse(power.interval_end);
  if (!(t - block <= limits.blockHours * 3600000)) return hold(`The hashprice is for a block at ${hashprice.block_time || 'an unknown time'}, which is too old.`);
  if (!(t - end <= limits.priceMinutes * 60000)) return hold(`The power price is for an interval ending ${power.interval_end || 'at an unknown time'}, which is too old.`);
  if (start > t + 60000) return hold(`The power price is for an interval that has not started yet (${power.interval_start}).`);
  // 1 PH/s = 1,000 TH/s, so J/TH x 1,000 = watts for one PH/s, and x 24 / 1,000,000 = MWh a day.
  const mwh = jPerTh * 1000 * 24 / 1e6, breakEven = usd / mwh, cost = mwhPrice * mwh, margin = usd - cost, run = mwhPrice < breakEven;
  return {
    decision: run ? 'RUN' : 'PAUSE',
    reason: `Power costs $${r2(mwhPrice)}/MWh and break-even is $${r2(breakEven)}/MWh, so hashing ${run ? 'earns' : 'loses'} money at this price.`,
    per_ph_per_day: { mwh: r2(mwh), revenue_usd: r2(usd), power_usd: r2(cost), margin_usd: r2(margin) },
    break_even_usd_per_mwh: r2(breakEven), power_usd_per_mwh: mwhPrice, j_per_th: jPerTh,
    counts: 'Wholesale energy only. Delivery charges, cooling, hosting, pool fees and demand charges are not included.',
  };
}
