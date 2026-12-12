# Hiwar design system (proposal v0.1)

Status: **approved 2026-11-30** (D5–D8, D11) · Figma: https://www.figma.com/design/WyWHeUdDpB8ig6LJSa0VLA

## What's in the Figma file (page "Hiwar v0.1")

| Frame | Contents |
|---|---|
| **Foundations** | Principles, 19 colour tokens (light + dark), type ramp, spacing and radius |
| **Icons** | 16 icon components (lucide-style, 20 px, 2 px stroke). Code uses the same icons from `lucide-react`; only the sparkle differs a little, because lucide-react 1.x redrew it after the Figma copy was made |
| **Components** | Component sets with `dir=ltr/rtl` variants: UserMessage, CodeBlock, CitationMarker, CitationPreview, ToolCallCard (running / done / failed), ApprovalCard (pending / approved / rejected), Composer (idle / streaming / attachments) |
| **Screen · AR · RTL · Light** | *Ask Learn2UX*: mixed Arabic/English question, tool call, cited answer with the citation popover open, list, LTR code block, RTL table, message actions, composer |
| **Screen · EN · LTR · Dark** | *Donatella Scout*: agent run with a finished tool call, an approved action, a running tool and the Stop state |

> The Figma Starter plan allows only one variable mode, so Light and Dark are two variable collections with the same token names. The dark screen is bound to the Dark collection. In code this is one set of CSS variables with a `.dark` override.

## Principles

1. **Text first.** Assistant replies are documents, not bubbles: full width, Arabic line height 1.75. Only the user's message is a bubble, on the end side.
2. **Direction per block, not per page.** Chrome follows the UI locale; each paragraph follows its own text; code is always LTR.
3. **One accent.** Teal means action. Amber only when a person must decide. Red only for failure.
4. **Every state is designed:** streaming, stopped, failed, awaiting approval, approved, rejected.
5. **Logical properties only:** start/end, never left/right.

## Tokens → shadcn CSS variables

Hiwar's components are copied into apps that already use shadcn, so tokens map onto shadcn's variables. The new ones are `--code`, `--code-foreground`, `--warning`, `--warning-soft`, `--success`, `--success-soft` and `--destructive-soft`. Implemented in `app/globals.css` (T0.4); `e2e/storybook/tokens.spec.ts` checks every value below against the computed CSS in both themes.

| Hiwar token | Light | Dark | CSS variable |
|---|---|---|---|
| bg/canvas | `#F7F5F1` | `#131312` | `--background` |
| bg/surface | `#FFFFFF` | `#1C1B19` | `--card` |
| bg/muted | `#F0EDE7` | `#262522` | `--muted` |
| bg/code | `#F4F2ED` | `#0E0E0D` | `--code` **(new)** |
| text/code | `#2A2722` | `#E6E1D8` | `--code-foreground` **(new)** |
| border/default | `#E4DFD6` | `#34322E` | `--border` |
| border/strong | `#8F887C` | `#756E62` | `--input` (controls only: composer, outline buttons, inputs) |
| text/primary | `#1B1A17` | `#F2EFEA` | `--foreground` |
| text/secondary | `#5E584F` | `#A9A397` | `--muted-foreground` |
| accent/default | `#0E6B63` | `#5BBDB2` | `--primary` |
| accent/on | `#FFFFFF` | `#0A1F1C` | `--primary-foreground` |
| accent/soft | `#E2F0EE` | `#1A3330` | `--accent` |
| accent/text | `#0B5A53` | `#7FD0C6` | `--accent-foreground` |
| warning/default · soft | `#9A5B07` · `#FCF1DF` | `#F2AE57` · `#37290F` | `--warning`, `--warning-soft` **(new)** |
| danger/default · soft | `#B42318` · `#FCEBE8` | `#F4877C` · `#3B1D1A` | `--destructive`, `--destructive-soft` |
| success/default · soft | `#1B7346` · `#E6F3EB` | `#6CCB95` · `#17301F` | `--success`, `--success-soft` **(new)** |

## Contrast (validated 2026-11-30, D11)

WCAG 2.2 AA: text ≥ 4.5:1; borders that identify a control ≥ 3:1 (SC 1.4.11). 23 colour pairs were computed in both themes.

| Pair (fg on bg) | Light | Dark |
|---|---|---|
| text/primary on canvas · surface · muted | 15.98 · 17.40 · 14.89 | 16.21 · 15.01 · 13.36 |
| text/secondary on canvas · surface · muted · code | 6.46 · 7.04 · 6.02 · 6.29 | 7.41 · 6.86 · 6.11 · 7.70 |
| accent/on on accent/default (primary button) | 6.36 | 7.64 |
| accent/text on accent/soft (citation marker) | 6.89 | 7.53 |
| accent/default on accent/soft ("Running" chip) | 5.43 | 6.00 |
| warning/default on warning/soft (approval) | **4.85** (lowest text pair) | 7.38 |
| danger/default on danger/soft (error) | 5.69 | 6.25 |
| success/default on success/soft ("Done" chip) | 5.12 | 7.18 |
| border/strong on canvas · surface · muted | 3.22 · 3.51 · 3.01 | 3.69 · 3.41 · 3.04 |

**Fixed during validation:** `border/strong` was `#CFC8BC` / `#4A4741` (1.66:1 / 1.86:1), too faint for the composer and outline buttons. Changed to `#8F887C` / `#756E62` in this doc and in Figma.
**Deliberately below 3:1:** `border/default` (1.33 / 1.35) is only for decorative card edges and dividers, which SC 1.4.11 doesn't cover. Never use it as the only boundary of an interactive control.

CI keeps this honest: axe colour-contrast runs on every page in all four direction × theme combinations (T5.1).

## Type

| Role | Size / line height | Weight |
|---|---|---|
| Title | 22 / 32 | 600 |
| Body (Arabic) | 16 / 28 | 400 |
| Body (English) | 15 / 24 | 400 |
| Label | 13 / 20 | 500 |
| Caption | 12 / 16 | 400 |
| Code | 13 / 21 | 400, mono |

Fonts (demo only; the kit reads `--font-sans` / `--font-mono`): **IBM Plex Sans** for Latin, **Noto Sans Arabic** for Arabic, **IBM Plex Mono** for code. Latin comes first in the font stack, so English words inside Arabic sentences use Plex. IBM Plex Sans Arabic would match Plex better, but Figma doesn't offer it, so design and code would drift (D6).

## Spacing and shape

Spacing 4 · 8 · 12 · 16 · 20 · 24 · 32 (Tailwind's default 4 px scale: `1 · 2 · 3 · 4 · 5 · 6 · 8`). Message column max 720 px; assistant text max ~68 characters per line.

| Radius token | px | Tailwind class |
|---|---|---|
| sm | 6 | `rounded-sm` |
| md | 10 | `rounded-lg` (= `--radius`, shadcn's default for buttons) |
| lg | 14 | `rounded-xl` |
| xl | 20 | `rounded-2xl` |

Fonts load through `next/font` in `app/fonts.ts`; `--font-sans` is Plex Sans → Noto Sans Arabic → system, `--font-mono` is Plex Mono → Noto Sans Arabic → monospace. Arabic text gets `line-height: 1.75` through `:lang(ar)`.

## Component behaviour notes (for implementation)

- **UserMessage:** bubble on the end side; the bottom corner nearest the end is smaller (the "tail"). In code: accent-soft, 20 px radius with a 6 px bottom-end corner, 16 × 12 px padding, 15/24 text, at most 80 % of the column (T1.5). **Editing (T4.1):** a ghost icon button (a pencil, 16 px icon in text/secondary, named "تعديل" / "Edit") under the bubble on the end edge, 4 px below it. Pressed, the bubble and the button give way to a box the full width of the column: the Composer's card (bg/card, 1 px border/input, 20 px radius, 12 px padding, a focus ring around the whole box), the text in it at 15/24 (up to eight lines, then it scrolls), and Cancel (outline) and Send (primary) under it on the end side, 12 px below the text. Send waits for text that is not empty and not what the message already says. **Not in the Figma:** it has no edit state, so this is built from the Composer's tokens.
- **AssistantMessage:** a document under a 22 px sparkle avatar (accent-soft circle) and the assistant's name (13/20 semibold), 16 px between blocks. Status lines (T1.5): waiting for the first words (spinning loader + "Writing a reply…", muted), stopped (muted caption), failed (danger on danger-soft with the alert icon and a generic message, never the raw error).
- **Thread:** 720 px column with 24 px between messages. It stays at the newest text unless the user scrolls up; then a "Jump to latest" pill (outline, centred at the bottom) brings it back. Scrolling jumps instead of gliding when the OS asks for reduced motion. The Figma screens use the full column for assistant text, so the ~68-character line length above isn't applied yet.
- **CodeBlock:** fully LTR in both UI directions, header included: language on the left, actions on the right (D14). Only labels are translated (Copy / نسخ). Built from Streamdown's own code block, never a `pre` override (spike A3). In code (T2.1): bg/code inside a 1 px border/default, radius/lg; a 40 px header with a 1 px bottom border, 16 px at the sides, the language in 12/16 mono, secondary; the copy button (8 × 4 px padding, radius/sm, a 16 px copy icon and its label, 12/16 medium, secondary) shows a check and Copied / تم النسخ for a moment after copying; code 13/21 in text/code with 16 × 12 px around it. Comments are text/secondary, the rest text/code, in light and dark (a Shiki theme made of the tokens). Code keeps these line heights in Arabic too: the Arabic 1.75 doesn't reach it. **Differs from Figma:** line numbers (TASKS T2.1), in text/secondary, since Streamdown's half-strength default is about 2.2:1.
- **CitationMarker:** inline `[n]`, focusable button; opens CitationPreview on hover *and* focus; Escape closes it. In code (T2.3): the Figma pill with the number only (11/18 semibold, 8 px at the sides, radius/sm), accent/text on accent/soft, and accent/on on accent while open. It is named "المصدر 1" / "Source 1", with the number in the kit's digits (D7). The preview opens 150 ms after the pointer comes to rest on the marker (touch has no hover), at once on focus, and on a press, which also moves focus to the preview's link. It closes 200 ms after the pointer has left both the marker and the preview, so the pointer can move onto it (WCAG 1.4.13). It also closes when focus leaves both, on Escape (focus goes back to the marker if it was in the preview), and on a press outside. It sits 8 px under the marker with its start edge on the marker's, and hides while the marker is scrolled out of view. Tab from its link goes on to whatever follows the marker; Shift+Tab goes back to the marker. **Differs from Figma:** the reply in the AR screen shows a plain "[1]" in accent/text; the code uses the CitationMarker component's pill there too.
- **CitationPreview:** a 340 px card (at most the window's width less 32 px) on surface, with a 1 px border/default, radius/lg, 16 px padding, 8 px gaps and the Figma shadow. It holds a 16 px book icon (accent) and the title (13/20 semibold, two lines at most, the locator after a dot); the passage (13/22 secondary) in the quotes of its own direction, «…» or “…”; and "Open source" (13/20 medium, accent/text) at the start with the address (12/16 secondary, LTR, cut with an ellipsis) at the end. A source without an `http(s)` URL has neither. Opens in a new tab without the link dialog (D16).
- **MessageActions:** the row under a reply, at its start side: Copy, Retry, then the sources chip, 4 px apart. In code (T2.4): Copy and Retry are 32 px icon buttons (lucide copy and refresh-cw, 16 px, text/secondary; bg/muted on hover; radius/md), named Copy / نسخ and Retry / إعادة المحاولة. Copy shows under any reply with text once it has stopped streaming, stopped and failed replies included. It puts the reply's markdown on the clipboard with its sources numbered at the end, then shows a check and says Copied / تم النسخ for 2 s. Retry shows under the latest reply only, once it has finished, stopped or failed, since retrying an earlier one would drop everything after it. When the reply it was under goes, focus stays in the conversation. The chip shows while the reply streams; Copy and Retry wait for it to end.
- **SourceList:** the Figma's sources chip, in the MessageActions row after Copy and Retry (T2.4; T2.3 put it alone, on the end side): a 14 px book icon and the number of sources (12/16 medium, secondary), 8 × 4 px padding, radius/xl. Pressing it shows the list below the row: each source's number in the marker's pill, its title as a link, then its host. **Differs from Figma:** the chip's border is border/strong, as for every control (Contrast), not border/default; the label is the plural phrase ("مصدران", "2 sources") instead of "المصادر: 2".
- **ToolCallCard:** one tool call (T3.1): bg/surface, a 1 px border/default, radius 14, clipped. The header is one button, 16 × 12 px padding, 48 px high. At the start, a 16 px wrench (text/secondary) and the tool's name (IBM Plex Mono 13/20 medium, always LTR, cut with an ellipsis when it is long); at the end, the chip and a 16 px chevron, 8 px apart. The chip is 12/16 medium, 8 × 4 px padding, radius/xl, with a 14 px icon: accent/soft with a spinning loader while the call's input streams or the call runs, success/soft with a check when done, danger/soft with an alert triangle when failed. The body sits under a 1 px divider, 16 × 12 px padding, 8 px between parts. "Input", and once done "Result", are each a label (12/16 medium, text/secondary) over a code box (bg/code, radius/md, 12 × 8 px padding, IBM Plex Mono 12/18). While running it also says "Waiting for result…" (13/20). A failed call shows its own error text in a danger/soft box (alert icon, 13/20 danger text) and, when the card is given `onRetry`, an outline Retry button at the start that hugs its text (border/strong, radius/md, 16 × 8 px padding, refresh icon). Behaviour: a running or failed card starts open and a finished one starts closed; Enter or Space on the header opens and closes it (`aria-expanded`, `aria-controls`; the focus ring is inset, since the card clips its corners). The header shows a pointer and a muted wash on hover; the chevron turns over as the card opens and the loader spins, both held still under `prefers-reduced-motion`. A call that finishes while on screen closes itself unless the person has already opened or closed it. Input and result are code: LTR in every direction, wrapped inside the box, never scrolled. Retry asks for the whole reply again, as the Retry under the reply does, and shows only on the latest reply once it has ended. `awaiting-approval` and `denied` draw nothing here: the ApprovalCard (T3.2) is theirs. A call with nothing to show (no input, no result, no error text) has no body and no chevron. **Differs from Figma:** the result is a code box, with an object shown as indented JSON, where the Figma has one line of prose; the input is indented JSON too, where the Figma has one line; a code box wraps where the Figma clips; the error shows the text the tool sent.
- **ApprovalCard:** a tool call that needs a person's yes (T3.2): bg/surface, a 1 px border, radius 14, clipped. The header is 16 × 12 px padding, 44 px high: a 16 px shield and "Approval needed" (14/20 semibold). **Amber only while pending:** the border is warning and the header warning/soft with a warning shield; once decided the border is border/default, the header bg/muted with a secondary shield, and the title stays, so the card reads as the record of what was asked. The body has 16 px padding and 12 px between its parts. First the reason the server gave for asking, when it gave one (14/22, in the direction of its own text). Then a preview box (bg/muted, radius/md, 12 px padding, 4 px between): the tool's name (IBM Plex Mono 12/16, text/secondary) over its input, which is the ToolCallCard's input (indented JSON, mono 12/18, wrapped, never scrolled), both always LTR. Then the answer. **Waiting,** and given `onApprove` and `onReject`: Approve (accent, check icon, no border, 36 px tall) and Reject (outline in border/strong, X icon, 38 px tall), 16 × 8 px padding, radius/md, 8 px apart at the start, and under them "Nothing is sent until you approve." (12/16 secondary). **Reject** swaps the two buttons for a label, "Reason for rejecting (optional)" (12/16 medium, secondary), over a one-line field (36 px, border/strong, radius/md, in the direction of what is typed), with Reject and Cancel under it. Enter confirms, Escape goes back to the two buttons with focus on Reject and the typed words dropped, and an input method's own Enter and Escape never do either. The reason may be empty. **Decided,** it is locked: the buttons and the line go, and a chip takes their place at the start (12/16 medium, 8 × 4 px padding, radius/xl, a 14 px icon): success/soft with a check and "Approved · 2:14 PM" (this device's clock, in the kit's digits, D7, kept apart from the words by `<bdi>`; just "Approved" when the time is not known, as after a reload), or danger/soft with an X and "Rejected", with "Reason: …" under it (13/20, secondary) when the person gave one. When the card was answered by a press in it, focus moves to the chip, which is focusable by script only. A second press does nothing. A request that waits without the handlers, in an earlier reply or while its reply streams, shows what is asked and nothing to press; the Thread gives the handlers to the latest reply only, as for Retry. **Differs from Figma:** the preview shows the tool's name and input as code, where the Figma has the name over one line of prose, so the card is taller by the difference; the reason the server gave is the prose line above it. "Who decided", which this entry used to promise, is dropped: the Figma shows the time alone and the kit knows no one. Reject shows no time, as in the Figma. Reject's reason field is ours: the Figma has no frame for it.
- **Composer:** Send becomes Stop while streaming; the attachment chip shows size and validation errors before sending; Enter sends, Shift+Enter adds a new line, and IME composition never sends. In code (T1.6): surface with a 1 px border/strong border, 20 px radius, 12 px padding and gaps; 15/24 text that grows to eight lines (192 px), then scrolls; Send is a 34 px accent circle with an 18 px arrow; Stop is an outline pill (12 × 8 px padding, 13/20 medium) with a 14 px stop icon drawn from Figma's `icon/stop`, since lucide's `Square` is an outline that fills most of its grid. The keyboard hint (12/16, secondary) shows only when the composer is at least 384 px wide. While the text box has focus, the whole composer shows the focus ring. **Differs from Figma:** the button row is 38 px tall in both states (Figma: 34 px when idle), so the composer doesn't grow by 4 px when Send becomes Stop. **Attachments (T4.2, opt-in with `attachments`):** a 34 px ghost paperclip button at the start of the button row; paste and drop add files too. Chips sit above the text, wrapping, 8 px apart: bg/muted, 1 px border/strong, radius/xl, 4 px padding, up to 256 px wide, 46 px high (a 32 px thumbnail or file icon, then the name 13/20 medium over the size 12/16 secondary, then a 24 px remove button at the end). A file that is turned away keeps a chip with a danger border and danger/soft wash, a warning icon, and its reason in red where the size would be (read out as an alert): "File type not supported", "File too large · max 4 MB", "Too many files · max 5". Dragging files over the box turns its border dashed in the ring colour and its wash accent. In a sent message, images show as thumbnails (up to 192 px high, radius 20) and other files as name chips above the bubble. The Figma has an attachments variant of the Composer; this entry records what is built, not a frame-by-frame comparison.
- **Demo page (T1.7):** the frame of the Figma screens. Header: surface, a 1 px border/default bottom border, 24 × 16 px padding (16 px at the sides on phones); at the start a 24 px accent-soft circle with a 16 px sparkle, the title (16/24 semibold) and a subtitle (12/16 secondary, hidden under 640 px); at the end the language pill (1 px border/strong, 12 × 4 px padding, 13/20 medium, labelled in the other language). The thread and the composer share the 720 px column; the composer has 24 px around it. An empty thread says the replies are recorded: a semibold line, then secondary text, at most 68 characters a line. **Differs from Figma:** a scenario picker in the pill style comes before the language pill, with a 13/20 secondary label (hidden under 640 px, still read by screen readers); the title and subtitle are Hiwar's (حوار · عرض توضيحي, Hiwar · Demo), not Ask Learn2UX's; the page is light only for now.

- **Sizes and units in Arabic:** `10 MB` after Arabic text renders as `MB 10`, because the bidi algorithm treats a number after Arabic letters as an Arabic number. Use `Intl.NumberFormat(locale, { style: 'unit', unit: 'megabyte' })` (→ `10 ميغابايت`) or wrap the value in `<bdi>`. The Figma composer was corrected for this.
