# Future improvements (not in the first public release)

These are ideas, not commitments. Pick one up only if real use asks for it. The order is by value per hour for someone using Hiwar next to shadcn/ui or assistant-ui ([COMPETITORS.md](COMPETITORS.md)). Sizes: **S** ≈ an evening, **M** ≈ a weekend, **L** ≈ more than a weekend.

| # | Item | Value | Size |
|---|---|---|---|
| 1 | **Guide and example: Hiwar's Markdown inside shadcn's Chat pattern.** Use `@hiwar/markdown` as the renderer behind shadcn's Message Scroller, Message and Bubble. | Turns the biggest competitor into a host: "keep shadcn, add the Arabic layer". Mostly docs, plus one example page | S–M |
| 2 | **`llms.txt` and a Markdown version of each docs page** | Coding agents can install and use Hiwar; both competitors have this | S |
| 3 | **Reasoning part and a collapsible view** | The most common gap against both competitors; the AI SDK already sends reasoning parts | M |
| 4 | **Arabic docs pages** (the docs are English in 0.3; the home page and demo are bilingual) | An Arabic-first kit whose docs read well in Arabic is its own proof | M |
| 5 | **SSE adapter** for a backend without the AI SDK (the interface is in ARCHITECTURE §6, D3) | Proves "backend-agnostic"; needed by P3 (Learn2UX, NestJS) | M |
| 6 | **Suggestions** (starter prompts and follow-ups) | Small, visible, and in both competitors | S |
| 7 | **Install test per registry item** in CI (each of the 16 alone, with npm as well as pnpm) | Catches a missing dependency before a user does; today CI installs three items together and a unit test checks every import | M |
| 8 | **Screen-reader pass** (NVDA and VoiceOver) **and a real iPhone pass** | Verifies by hand what axe and the emulated phone can't | M |
| 9 | **Scroll restore and prepended history** in Thread | Needed once a product keeps threads; shadcn's Message Scroller does it | M–L |
| 10 | **Long-thread performance check** (200 messages, bundle size) | Puts a number on the memoised rendering ARCHITECTURE describes | S–M |
| 11 | **Live mode**: a real model behind a rate limit on the demo (D9, AUDIT R10) | The demo shows real replies, not recorded ones | M |
| 12 | **Base UI variants** of the components that use Radix | shadcn now ships Base UI and React Aria; some users won't add Radix | L |
| 13 | **Thread list and persistence adapters** | Product features; only if a user needs them | L |
| 14 | **Message and Markdown set their own `dir` and `lang`** from HiwarProvider, as Thread and Composer do. Found in R3: used alone in a page of the other direction, a Message lays out in the page's direction (the home page wraps its previews to avoid it) | Removes a trap when you build your own layout; the provider's comment says every component does this | S |
| 15 | **Follow-ups from the tasks:** a height cap for very long tool results, custom cards per tool name, the AI SDK's tool `title`, editing a message that has files, a card for approvals the server decides | Polish | S each |

**Not planned:** voice, generative UI, Vue, React Native or terminal ports, a cloud service, and feature parity with either competitor.
