// npm run dev: the page reloads by itself when you change it.
import { spawn } from 'node:child_process';
import electron from 'electron';
import { createServer } from 'vite';

const server = await createServer();
await server.listen();
spawn(electron, ['.'], { stdio: 'inherit', env: { ...process.env, DEV_SERVER: server.resolvedUrls.local[0] } })
  .on('exit', () => server.close());
