// T5.3: checks what Vercel would serve. Run after `pnpm build:deploy`: starts `next start`, then
// fetches the demo, the registry JSON and Storybook the way a visitor (or `shadcn add`) would.
//
//   pnpm build:deploy && pnpm deploy:check
import { spawn, spawnSync } from 'node:child_process';

const port = process.env.PORT ?? '3101';
const base = `http://127.0.0.1:${port}`;
const server = spawn('pnpm', ['exec', 'next', 'start', '-p', port], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

const checks = [
  // [path, what the answer must be, how to check the body]
  ['/', 'redirects to the Arabic home page', (r) => r.url.endsWith('/ar')],
  ['/ar', 'the Arabic home page', async (r) => (await r.text()).includes('dir="rtl"')],
  ['/en', 'the English home page', async (r) => (await r.text()).includes('dir="ltr"')],
  ['/ar/demo', 'the Arabic demo', async (r) => (await r.text()).includes('dir="rtl"')],
  ['/en/demo', 'the English demo', async (r) => (await r.text()).includes('dir="ltr"')],
  ['/en/docs', 'the docs', async (r) => (await r.text()).includes('Getting started')],
  ['/en/docs/components/thread', 'a component page', async (r) => (await r.text()).includes('@hiwar/thread')],
  ['/ar/docs', 'the Arabic docs address, sent to the English docs', (r) => r.url.endsWith('/en/docs')],
  ['/r/registry.json', 'the registry index', async (r) => (await r.json()).items.length >= 16],
  ['/r/thread.json', 'the thread item, with its files', async (r) => (await r.json()).files.length > 0],
  ['/storybook/', 'Storybook (the trailing-slash URL a README links to)', async (r) => r.url.endsWith('/storybook/index.html') && (await r.text()).includes('Storybook')],
  ['/storybook/index.json', "Storybook's story index", async (r) => Object.keys((await r.json()).entries).length > 50],
];

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      await fetch(`${base}/ar`);
      return;
    } catch {
      await new Promise((done) => setTimeout(done, 1000));
    }
  }
  throw new Error('next start did not come up');
}

let failed = 0;
try {
  await waitForServer();
  for (const [path, what, ok] of checks) {
    const response = await fetch(base + path);
    const good = response.status === 200 && (await ok(response));
    console.log(`${good ? '✔' : '✖'} ${path}: ${what} (${response.status})`);
    if (!good) failed += 1;
  }
} catch (error) {
  console.error(error);
  failed += 1;
} finally {
  // On Windows the server is a tree (shell, pnpm, node); wait for the whole tree to go.
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else server.kill();
}
process.exit(failed ? 1 : 0);
