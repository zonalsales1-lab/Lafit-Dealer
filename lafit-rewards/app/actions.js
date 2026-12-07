'use server';
import * as XLSX from 'xlsx';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { userClient, adminClient, me } from '@/lib/supabase';
import { recalc, getSettings } from '@/lib/recalc';
import { balance } from '@/lib/engine.mjs';
const admin = async () => { const m = await me(); if (m?.role !== 'admin') throw new Error('Forbidden'); return m; };
export async function login(fd) { const code = String(fd.get('code')).trim().toLowerCase();
  const { error } = await userClient().auth.signInWithPassword({ email: `${code}@dealers.lafit.in`, password: String(fd.get('password')) });
  redirect(error ? '/login?e=1' : '/'); }
export async function logout() { await userClient().auth.signOut(); redirect('/login'); }
export async function createDealer(fd) { await admin(); const a = adminClient(); const code = String(fd.get('code')).trim().toUpperCase();
  const pw = crypto.randomUUID().slice(0, 10) + 'A1!'; // shown once to admin
  const { data, error } = await a.auth.admin.createUser({ email: `${code.toLowerCase()}@dealers.lafit.in`, password: pw, email_confirm: true });
  if (error) return redirect('/admin?msg=' + encodeURIComponent(error.message));
  await a.from('dealers').insert({ id: data.user.id, dealer_code: code, name: String(fd.get('name')) });
  redirect(`/admin?msg=${encodeURIComponent(`Created ${code} — password: ${pw} (shown once)`)}`); }
export async function resetPassword(fd) { await admin(); const pw = crypto.randomUUID().slice(0, 10) + 'A1!';
  await adminClient().auth.admin.updateUserById(String(fd.get('id')), { password: pw }); redirect(`/admin?msg=${encodeURIComponent('New password: ' + pw)}`); }
export async function setActive(fd) { await admin(); await adminClient().from('dealers').update({ active: fd.get('active') === '1' }).eq('id', String(fd.get('id'))); revalidatePath('/admin'); }
async function insertRows(rows, source) { const a = adminClient(); const { data: ds } = await a.from('dealers').select('id,dealer_code'); const map = Object.fromEntries(ds.map(d => [d.dealer_code, d.id]));
  let added = 0, dup = 0; const bad = [], touched = new Set();
  for (const [n, r] of rows.entries()) { const id = map[String(r.code).trim().toUpperCase()]; const net = Math.abs(Number(r.net)); const date = r.date instanceof Date ? r.date.toISOString().slice(0, 10) : String(r.date).slice(0, 10);
    if (!id || !r.no || !(net > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { bad.push(n + 2); continue; }
    const { data, error } = await a.from('invoices').upsert({ dealer_id: id, invoice_no: String(r.no).trim(), kind: /credit/i.test(r.type || '') ? 'credit_note' : 'invoice',
      invoice_date: date, net_amount: net, source }, { onConflict: 'dealer_id,invoice_no,kind', ignoreDuplicates: true }).select();
    if (error) bad.push(n + 2); else if (data.length) { added++; touched.add(id); } else dup++; }
  for (const id of touched) await recalc(a, id);
  return `Added ${added}, duplicates skipped ${dup}, invalid rows ${bad.length ? bad.join(',') : 'none'}`; }
export async function uploadExcel(fd) { await admin(); const f = fd.get('file'); const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]).map(r => ({ code: r['Dealer Code'], no: r['Invoice No'], date: r['Date'], net: r['Net Amount'], type: r['Type'] }));
  redirect('/admin?msg=' + encodeURIComponent(await insertRows(rows, 'excel'))); }
export async function addInvoice(fd) { await admin(); const m = await insertRows([{ code: fd.get('code'), no: fd.get('no'), date: fd.get('date'), net: fd.get('net'), type: fd.get('type') }], 'manual'); redirect('/admin?msg=' + encodeURIComponent(m)); }
export async function setCancelled(fd) { await admin(); const a = adminClient(); await a.from('invoices').update({ cancelled: fd.get('c') === '1' }).eq('id', String(fd.get('id')));
  await recalc(a, String(fd.get('dealer'))); revalidatePath('/admin'); }
export async function requestRedeem(fd) { const m = await me(); if (!m) redirect('/login'); const a = adminClient(); const s = await getSettings(a); const pts = parseInt(fd.get('points'));
  const [{ data: led }, { data: red }] = await Promise.all([a.from('points_ledger').select().eq('dealer_id', m.id), a.from('redemptions').select().eq('dealer_id', m.id)]);
  const b = balance(led.map(l => ({ points: l.points, date: l.credit_date, expires: l.expires_on })), red.filter(r => r.status !== 'rejected').map(r => ({ points: r.points, date: (r.decided_at || r.requested_at).slice(0, 10), status: r.status })), new Date().toISOString().slice(0, 10));
  const min = s.min_redeem_points ? +s.min_redeem_points : 1;
  const msg = !(pts >= min) ? `Minimum ${min} points` : pts > b.available ? 'Insufficient available points' : null;
  if (!msg) await a.from('redemptions').insert({ dealer_id: m.id, points: pts, status: 'pending' }); redirect('/?msg=' + encodeURIComponent(msg || 'Request submitted')); }
export async function decide(fd) { const m = await admin(); const a = adminClient(); const s = await getSettings(a); const ok = fd.get('d') === 'approve';
  const { data: r } = await a.from('redemptions').select().eq('id', String(fd.get('id'))).single(); if (r.status !== 'pending') redirect('/admin');
  if (ok && !(+s.point_value_inr > 0)) redirect('/admin?msg=' + encodeURIComponent('Set point value (₹/point) in Settings before approving'));
  await a.from('redemptions').update({ status: ok ? 'approved' : 'rejected', decided_at: new Date().toISOString(), decided_by: m.id, note: String(fd.get('note') || ''),
    credit_note_value: ok ? r.points * +s.point_value_inr : null, credit_note_no: ok ? String(fd.get('cn') || '') : null }).eq('id', r.id); revalidatePath('/admin'); }
export async function saveSettings(fd) { await admin(); const a = adminClient();
  for (const k of ['slab_size', 'slab_points', 'bonus_threshold', 'bonus_points', 'expiry_months', 'point_value_inr', 'min_redeem_points']) { const v = String(fd.get(k) || '').trim(); await a.from('settings').upsert({ key: k, value: v === '' ? null : Number(v) }); }
  const { data: ds } = await a.from('dealers').select('id').eq('role', 'dealer'); for (const d of ds) await recalc(a, d.id); redirect('/admin?msg=Settings saved and all dealers recalculated'); }
export async function addReward(fd) { await admin(); await adminClient().from('rewards').insert({ name: String(fd.get('name')), points_cost: parseInt(fd.get('cost')) }); revalidatePath('/admin'); }
