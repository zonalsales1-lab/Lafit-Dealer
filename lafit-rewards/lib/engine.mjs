// Lafit Rewards points engine (pure, deterministic). Amounts = net ex-GST; credit notes/reversals are negative.
export const CFG = { slabSize: 50000, slabPoints: 2, bonusThreshold: 500000, bonusPoints: 50, expiryMonths: 12 };
const ym = d => d.slice(0, 7);
const addMonths = (d, m) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + m); return x.toISOString().slice(0, 10); };

// invoices: [{date:'YYYY-MM-DD', net:Number, cancelled?:bool}] -> target credits [{key,type,points,date,expires}]
export function targetCredits(invoices, cfg = CFG) {
  const ev = invoices.filter(i => !i.cancelled).sort((a, b) => a.date.localeCompare(b.date));
  let cum = 0; const slab = {}; const monthSum = {}; const bonus = {};
  for (const e of ev) {
    cum += e.net;
    const n = Math.max(0, Math.floor(cum / cfg.slabSize));
    for (let k = 1; k <= n; k++) if (!slab[k]) slab[k] = e.date;
    for (const k of Object.keys(slab)) if (+k > n) delete slab[k];
    const m = ym(e.date); monthSum[m] = (monthSum[m] || 0) + e.net;
    if (monthSum[m] >= cfg.bonusThreshold) { if (!bonus[m]) bonus[m] = e.date; } else delete bonus[m];
  }
  const out = [];
  for (const [k, d] of Object.entries(slab)) out.push({ key: `slab-${k}`, type: 'slab', points: cfg.slabPoints, date: d, expires: addMonths(d, cfg.expiryMonths) });
  for (const [m, d] of Object.entries(bonus)) out.push({ key: `bonus-${m}`, type: 'bonus', points: cfg.bonusPoints, date: d, expires: addMonths(d, cfg.expiryMonths) });
  return out;
}

// existing: current ledger credits (key,points,...). Returns audit adjustments to insert.
export function reconcile(existing, target) {
  const net = {}; for (const e of existing) net[e.key] = (net[e.key] || 0) + e.points;
  const adj = [];
  for (const t of target) if ((net[t.key] || 0) === 0) adj.push({ ...t, reason: 'credit' });
  const tk = new Set(target.map(t => t.key));
  for (const [key, p] of Object.entries(net)) if (!tk.has(key) && p > 0) adj.push({ key, type: 'adjustment', points: -p, reason: 'reversal' });
  return adj;
}

// credits: [{points,date,expires}], redemptions: [{points,date,status:'approved'|'pending'}]
export function balance(credits, redemptions, asOf) {
  const lots = credits.filter(c => c.points > 0).map(c => ({ ...c, left: c.points })).sort((a, b) => a.date.localeCompare(b.date));
  const clawback = credits.filter(c => c.points < 0).reduce((s, c) => s - c.points, 0);
  let c = clawback; for (const l of lots) { const t = Math.min(l.left, c); l.left -= t; c -= t; } // reversals consume oldest first
  let redeemed = 0;
  for (const r of redemptions.filter(r => r.status === 'approved').sort((a, b) => a.date.localeCompare(b.date))) {
    let need = r.points; redeemed += r.points;
    for (const l of lots) { if (!need) break; if (l.expires > r.date && l.date <= r.date) { const t = Math.min(l.left, need); l.left -= t; need -= t; } }
  }
  const pending = redemptions.filter(r => r.status === 'pending').reduce((s, r) => s + r.points, 0);
  const expired = lots.filter(l => l.expires <= asOf).reduce((s, l) => s + l.left, 0);
  const live = lots.filter(l => l.expires > asOf);
  const unexpiredLeft = live.reduce((s, l) => s + l.left, 0);
  const soon = addMonths(asOf, 1);
  return { earned: credits.filter(c => c.points > 0).reduce((s, c) => s + c.points, 0) - clawback, redeemed, pending, expired,
    available: unexpiredLeft - pending, expiringWithin30d: live.filter(l => l.expires <= soon).reduce((s, l) => s + l.left, 0) };
}
