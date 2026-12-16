# Hiwar + Groq: a small Next.js example

A chat page built with [Hiwar](https://hiwar-mu.vercel.app) components, answered by a [Groq](https://groq.com) model through your own server.

Hiwar is a UI library: it shows a conversation, it is not a model or a backend. This example is the smallest backend that fills it with real replies.

```
browser                                     your server                       Groq
Thread + Composer  ->  useHiwarChat  ->  POST /api/chat (route.ts)  ->  @ai-sdk/groq
        (Hiwar)         (Hiwar adapter)   reads GROQ_API_KEY here
```

It is a standalone app: it imports nothing from the Hiwar website. The Hiwar files in `components/hiwar/` were installed with the shadcn CLI, the way any app installs them, and they are yours to edit.

## Run it

You need Node.js 22.12 or later and [pnpm](https://pnpm.io).

```bash
cd examples/groq-nextjs
pnpm install
cp .env.example .env.local
```

Create a key in the [Groq console](https://console.groq.com/keys), open `.env.local` and put it after the `=`:

```
GROQ_API_KEY=your-key-here
```

Then start the app and open http://localhost:3000:

```bash
pnpm dev
```

Restart `pnpm dev` after you change `.env.local`.

## Keep the key on the server

`GROQ_API_KEY` is read only in `app/api/chat/route.ts`, which runs on the server. Never read it in a client component, never put it in a variable that starts with `NEXT_PUBLIC_`, and never send it to the browser: anything in the browser can be read by whoever opens the page. `.env.local` is git-ignored; only `.env.example`, which has no value, is committed.

When you deploy (Vercel, for example), your `.env.local` does not go with it: add `GROQ_API_KEY` in the host's environment variables and deploy again.

## What is in it

| File | What it does |
| --- | --- |
| `app/page.tsx` | `useHiwarChat({ api: '/api/chat' })` feeds Hiwar's `Thread` and `Composer`. |
| `app/api/chat/route.ts` | Checks the messages, asks Groq through the AI SDK, and streams the answer back. |
| `components/hiwar/` | The Hiwar files, as installed by `shadcn add`. `adapters/ai-sdk/` is the adapter. |
| `lib/config.ts` | `LOCALE`: `'ar'` (right to left) or `'en'`. |
| `components.json` | Names Hiwar's registry, so you can `pnpm dlx shadcn@latest add @hiwar/<item>` for more. |

The route is a starting point, not a finished service. It already takes plain text only, sends the latest 12 messages of at most 2,000 characters, caps a reply at 1,024 tokens, fixes the model on the server and answers a failure with one fixed sentence. A public site also needs a limit on how often one visitor can call it (a rate limit in your host's firewall, for example), and the Groq console lets you set a spend limit.

The default model is `openai/gpt-oss-20b`. Groq changes its list over time: if a model id stops working, pick one from [the models page](https://console.groq.com/docs/models) and set `GROQ_MODEL` in `.env.local`.

## Update Hiwar's files

The files were installed from Hiwar 0.3. To get newer ones, run `pnpm dlx shadcn@latest add @hiwar/thread @hiwar/composer @hiwar/ai-sdk-adapter --overwrite` and check the diff (it overwrites your edits).
