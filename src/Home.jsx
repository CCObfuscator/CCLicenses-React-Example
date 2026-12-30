import { useEffect, useState } from 'react';

export function Home() {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    window.desktop.status().then(setStatus);
  }, []);

  return (
    <main className="page">
      <h1>Your program starts here</h1>
      {status && <p className="muted" id="status">License active until {new Date(status.expiresAt).toLocaleString()}</p>}
    </main>
  );
}
