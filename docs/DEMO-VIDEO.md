# Hiwar: the demo video

[▶ Watch it](../public/demo/hiwar-demo.mp4) (52 s, recorded 2026-12-14). `pnpm demo:video` records it again from the live site (`scripts/record-demo.mjs`; needs ffmpeg). It follows this shot list.

**Who it's for:** someone skimming the repo or a portfolio (a hiring manager, a reviewer). They should leave knowing three things: it handles Arabic properly, it handles the hard parts of AI chat (streaming, tools, approvals), and it is engineered (tested, installable).

**Format:** 1280×720, screen recording of https://hiwar-mu.vercel.app, English captions on screen, no voice needed. If you add a voice-over, read the caption lines.

Times are approximate; the recording runs 52 s.

| Time | On screen | Caption | What it proves |
|---|---|---|---|
| 0–4 s | `/ar`, the empty demo | **Hiwar · حوار**: Arabic-first React components for AI chat | What this is |
| 4–16 s | Scenario "عربي · مصادر": send, the reply streams in, click citation **1** | Replies stream in Arabic, with numbered sources | Streaming + RTL + citations |
| 16–28 s | Scenario "عربي · جدول": send, the table builds row by row, press **Stop**, then **Retry** | Half-written markdown never flickers. Stop and Retry work mid-reply | The hard streaming cases |
| 28–40 s | Scenario "عربي · طلب موافقة": send, the approval card appears, the Send button is held, press **موافقة** | A tool call can wait for a person's approval, and the reply goes on | Agent UX (human in the loop) |
| 40–50 s | Click **English**, scenario "a tool call that fails": send | The same components in English (LTR), including a failed tool call with Retry | Bilingual, error states |
| 50–55 s | Click the **dark theme** switch | Light and dark, from the OS or a switch | Theming |
| 55–60 s | End card | hiwar-mu.vercel.app · `npx shadcn add @hiwar/thread` · 891 unit + 263 e2e tests, axe 0 | Where to get it, and that it's tested |

## Tips if you record it yourself
- Use a clean browser window at 1280×720, zoom 100 %, no bookmarks bar.
- Move the mouse slowly; pause half a second before each click.
- The recorded video follows this list. Use it as a timing guide for a take of your own with a voice-over.
- The end card's test numbers are written by hand in `scripts/record-demo.mjs`: update them with the README's before recording again.
