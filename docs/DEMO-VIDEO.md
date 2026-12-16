# Hiwar: the demo video

[▶ Watch it](../public/demo/hiwar-demo.mp4) (42 s, recorded 2026-12-16). `pnpm demo:video` records it again from the live site (`scripts/record-demo.mjs`; needs ffmpeg). It follows this shot list.

**Who it's for:** someone skimming the repo or a portfolio (a hiring manager, a reviewer). They should leave knowing three things: it handles Arabic properly, it handles the hard parts of AI chat (streaming, tools, approvals, sources), and it runs against a real model.

**Format:** 1280×720, screen recording of https://hiwar-mu.vercel.app, no captions and no voice. A drawn cursor shows where each click lands. The title and the end card are the only text added to the page.

Times are approximate; the recording runs 42 s. The live answers come from a real model, so their length varies and the script waits for each to finish.

| Time | On screen | What it proves |
|---|---|---|
| 0–4 s | `/ar/demo`, the live chat with its suggestions, under the title card | What this is |
| 4–12 s | Click the suggestion for a table; a real Groq answer streams in | A live model, streaming a table, right to left |
| 12–20 s | **New chat**, then the recorded example "مصادر": the reply streams and sources open | Citations |
| 20–30 s | **Back to live chat**, then "طلب موافقة": the approval card waits, then **موافقة** | Agent UX: a tool call held for a person's answer |
| 30–38 s | **English**, a live suggestion, then the **dark theme** switch | Bilingual, theming |
| 38–42 s | End card | Where to get it |

## Tips if you record it yourself
- Use a clean browser window at 1280×720, zoom 100 %, no bookmarks bar.
- Move the mouse slowly; pause half a second before each click.
- The recording uses the live site's `/api/live`, so it counts against the demo's rate limit.
