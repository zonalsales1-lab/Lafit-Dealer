import { targetCredits, reconcile } from './engine.mjs';
export async function getSettings(a) { const { data } = await a.from('settings').select(); return Object.fromEntries(data.map(r => [r.key, r.value])); }
export const toCfg = s => ({ slabSize: +s.slab_size, slabPoints: +s.slab_points, bonusThreshold: +s.bonus_threshold, bonusPoints: +s.bonus_points, expiryMonths: +s.expiry_months });
export const signed = i => ({ date: i.invoice_date, net: (i.kind === 'credit_note' ? -1 : 1) * Number(i.net_amount), cancelled: i.cancelled });
// Rebuild target credits from invoices, write only the differences to the ledger (audited adjustments).
export async function recalc(a, dealerId) {
  const cfg = toCfg(await getSettings(a));
  const { data: inv } = await a.from('invoices').select().eq('dealer_id', dealerId);
  const { data: led } = await a.from('points_ledger').select().eq('dealer_id', dealerId);
  const adj = reconcile(led, targetCredits(inv.map(signed), cfg));
  if (!adj.length) return 0;
  const today = new Date().toISOString().slice(0, 10);
  await a.from('points_ledger').insert(adj.map(x => ({ dealer_id: dealerId, key: x.key, type: x.type, points: x.points,
    credit_date: x.date || today, expires_on: x.expires || null, reason: x.reason })));
  return adj.length;
}
