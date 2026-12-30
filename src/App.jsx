import { useEffect, useState } from 'react';

import { Home } from './Home.jsx';
import { SignIn } from './SignIn.jsx';

export function App() {
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    window.desktop.onLicenseLost((reason) => {
      setMessage(reason);
      setActive(false);
    });
  }, []);

  if (active) return <Home />;
  return <SignIn message={message} onSuccess={() => setActive(true)} />;
}
