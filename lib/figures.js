// How dollars and percentages are written in the answers.
export const usd = n => n > 0 && n < 0.01 ? 'less than $0.01' : n >= 1000 ? '$' + Math.round(n).toLocaleString('en-US') : '$' + n.toFixed(2);
export const pct = n => n > 0 && n < 0.001 ? 'under 0.001%' : `${Number(n.toFixed(n < 0.1 ? 3 : 2))}%`;
