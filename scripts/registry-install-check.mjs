// T5.2: proves the registry works for someone else. It builds the registry, serves it over http,
// makes a fresh Next.js app, runs `shadcn init` and then `shadcn add` for three items
// (thread, composer, ai-sdk-adapter), puts a page on them, and builds the app.
//
//   pnpm registry:check            (CI job "registry" runs exactly this)
//   KEEP=1 pnpm registry:check     keeps the scratch folder and prints where it is
//
// The scratch app is made with the newest create-next-app on purpose: Hiwar supports "a fresh
// shadcn + Next.js + Tailwind v4 app" (D12), not just the version this repo happens to use.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
const shadcn = join(repo, 'node_modules', 'shadcn', 'dist', 'index.js');
const scratch = mkdtempSync(join(tmpdir(), 'hiwar-registry-'));
const registryOut = join(scratch, 'r');
const app = join(scratch, 'app');
const env = { ...process.env, CI: '1', NEXT_TELEMETRY_DISABLED: '1' };

const PAGE = `'use client';

import { useHiwarChat } from '@/components/hiwar/adapters/ai-sdk/use-hiwar-chat';
import { Composer } from '@/components/hiwar/ui/composer';
import { HiwarProvider } from '@/components/hiwar/ui/hiwar-provider';
import { Thread } from '@/components/hiwar/ui/thread';

export default function Page() {
  const chat = useHiwarChat({ api: '/api/chat' });
  return (
    <HiwarProvider locale="ar">
      <main className="flex h-dvh flex-col">
        <Thread messages={chat.messages} className="flex-1" />
        <Composer status={chat.status} onSend={chat.send} onStop={chat.stop} />
      </main>
    </HiwarProvider>
  );
}
`;

// Steps run as child processes without blocking, so the registry server below keeps answering.
async function run(title, command, args, cwd) {
  console.log(`\n▶ ${title}`);
  const code = await new Promise((done) => {
    const child = spawn(command, args, { cwd, env, stdio: 'inherit', shell: process.platform === 'win32' });
    child.on('exit', done);
  });
  if (code !== 0) fail(`${title} failed (exit ${code})`);
}

function fail(message) {
  console.error(`\n✖ ${message}`);
  cleanup();
  process.exit(1);
}

function cleanup() {
  if (process.env.KEEP) console.log(`\nScratch folder kept: ${scratch}`);
  else rmSync(scratch, { recursive: true, force: true });
}

// 1. Build the registry from registry.json, as the deployed demo does.
await run('shadcn build', process.execPath, [shadcn, 'build', '-o', registryOut], repo);

// 2. Serve it. `@hiwar/<item>` in components.json points here, so the port is free to choose.
const server = createServer((request, response) => {
  const name = new URL(request.url ?? '/', 'http://localhost').pathname.replace(/^\/+/, '');
  try {
    const body = readFileSync(join(registryOut, name.replace(/[^\w.-]/g, '')));
    response.writeHead(200, { 'content-type': 'application/json' }).end(body);
  } catch {
    response.writeHead(404).end('not found');
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/{name}.json`;
console.log(`\nServing the registry at ${url}`);

try {
  // 3. A fresh Next.js app (TypeScript, Tailwind v4, App Router), then shadcn's own init.
  await run(
    'create-next-app',
    'pnpm',
    ['dlx', 'create-next-app@latest', 'app', '--ts', '--tailwind', '--eslint', '--app', '--no-src-dir', '--import-alias', '@/*', '--use-pnpm', '--yes', '--disable-git'],
    scratch,
  );
  await run('shadcn init', process.execPath, [shadcn, 'init', '-y', '-t', 'next', '-p', 'nova', '-b', 'radix', '--no-monorepo', '--rtl'], app);

  // 4. What a consumer does once: name the registry.
  const componentsPath = join(app, 'components.json');
  const components = JSON.parse(readFileSync(componentsPath, 'utf8'));
  components.registries = { '@hiwar': url };
  writeFileSync(componentsPath, `${JSON.stringify(components, null, 2)}\n`);

  // 5. Three items; everything they need comes with them.
  await run('shadcn add', process.execPath, [shadcn, 'add', '@hiwar/thread', '@hiwar/composer', '@hiwar/ai-sdk-adapter', '-y'], app);

  const css = readFileSync(join(app, 'app', 'globals.css'), 'utf8');
  for (const needle of ['--warning:', '--code:', '@source "../node_modules/streamdown/dist/*.js"']) {
    if (!css.includes(needle)) fail(`app/globals.css has no "${needle}" after the install: the theme item did not apply`);
  }

  // 6. A page that uses them, and a production build (which type-checks the copied files).
  writeFileSync(join(app, 'app', 'page.tsx'), PAGE);
  await run('next build', 'pnpm', ['build'], app);
  console.log('\n✔ Installed thread, composer and ai-sdk-adapter into a fresh Next.js app, and it builds.');
} finally {
  server.close();
}
cleanup();
