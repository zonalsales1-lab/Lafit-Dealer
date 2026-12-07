import { login } from '../actions';
export default function P({ searchParams }) { return <main style={{ maxWidth: 380, marginTop: 80 }}><div className="card"><h2 style={{ color: '#0f3d2e' }}>LAFIT Dealer Rewards</h2>
  {searchParams.e && <div className="msg">Invalid dealer ID or password</div>}
  <form action={login} style={{ display: 'grid', gap: 10 }}><input name="code" placeholder="Dealer ID" required /><input name="password" type="password" placeholder="Password" required /><button>Sign in</button></form></div></main>; }
