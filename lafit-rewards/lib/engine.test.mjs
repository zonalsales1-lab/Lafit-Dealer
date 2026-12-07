import assert from 'node:assert/strict';
import { targetCredits as T, reconcile, balance } from './engine.mjs';
const pts = c => c.reduce((s, x) => s + x.points, 0);
// slab carry-forward: 30k + 30k = 60k -> 2 pts, remainder 10k carries
assert.equal(pts(T([{date:'2026-01-05',net:30000},{date:'2026-02-05',net:30000}])), 2);
assert.equal(pts(T([{date:'2026-01-05',net:30000},{date:'2026-02-05',net:30000},{date:'2026-03-05',net:40000}])), 4); // 100k
// monthly bonus once, 5L in a month (plus slabs: 10 x2=20) ; two invoices same month
let c = T([{date:'2026-03-02',net:300000},{date:'2026-03-20',net:200000}]);
assert.equal(c.filter(x=>x.type==='bonus').length,1); assert.equal(pts(c),70);
// more than 5L still one bonus; next month below threshold no bonus
c = T([{date:'2026-03-02',net:900000},{date:'2026-04-02',net:100000}]); assert.equal(c.filter(x=>x.type==='bonus').length,1);
// reversal drops below threshold -> bonus + slabs removed via adjustment
const inv=[{date:'2026-03-02',net:300000},{date:'2026-03-20',net:200000}];
const ledger = T(inv).map(x=>({...x}));
const after = T([...inv,{date:'2026-03-25',net:-100000}]); // credit note
const adj = reconcile(ledger, after); assert.equal(pts(adj), -(50+4)); // bonus gone + 2 slabs gone
assert.equal(pts(reconcile(ledger.concat(adj), after)),0); // idempotent
// cancelled invoice ignored
assert.equal(pts(T([{date:'2026-03-02',net:500000,cancelled:true}])),0);
// duplicate recompute is idempotent
assert.deepEqual(reconcile(ledger, T(inv)), []);
// expiry + redemption + pending reservation
const cr=[{points:10,date:'2026-01-01',expires:'2027-01-01'},{points:10,date:'2026-06-01',expires:'2027-06-01'}];
let b=balance(cr,[{points:5,date:'2026-07-01',status:'approved'},{points:3,date:'2026-07-02',status:'pending'}],'2026-12-07');
assert.deepEqual([b.earned,b.redeemed,b.pending,b.expired,b.available],[20,5,3,0,12]);
b=balance(cr,[],'2027-02-01'); assert.deepEqual([b.expired,b.available],[10,10]);
b=balance(cr,[],'2026-12-20'); assert.equal(b.expiringWithin30d,10);
console.log('all engine tests passed');
