import { useEffect, useState } from 'react';

/** message: why the license stopped, when it was working before. */
export function SignIn({ message, onSuccess }) {
  const [key, setKey] = useState('');
  const [problem, setProblem] = useState(message);
  const [busy, setBusy] = useState(false);

  async function signIn(value) {
    setBusy(true);
    setProblem('');
    const result = await window.desktop.signIn(value);
    setBusy(false);
    if (result.ok) onSuccess();
    else setProblem(result.message);
  }

  useEffect(() => {
    window.desktop.savedKey().then((saved) => {
      if (!saved) return;
      setKey(saved);
      // The key was already used on this computer: do not ask for it again.
      if (!message) signIn(saved);
    });
  }, []);

  return (
    <main className="sign-in">
      <form onSubmit={(event) => { event.preventDefault(); signIn(key); }}>
        <h1>Activate your license</h1>
        <p className="muted">Enter the key you received with your purchase.</p>
        <label htmlFor="key">License key</label>
        <input id="key" value={key} onChange={(event) => setKey(event.target.value)} maxLength={128} autoComplete="off" spellCheck={false} autoFocus required />
        <p className="problem" role="alert">{problem}</p>
        <button disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
      </form>
    </main>
  );
}
