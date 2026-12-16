# Changelog

All notable changes to Hiwar. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Before 1.0, a minor version may change the components' props.

Hiwar is a shadcn registry, so a version describes the registry items at that git tag. The items themselves carry no version number.

## [Unreleased]

## [0.4.0] - 2026-12-16

The demo talks to a real model, and there is a small example app that does the same.

The registry items are the same as in 0.3.0, apart from the `thread` fix below and a few changed code comments: nothing in your app needs to change.

### Added

- **Live demo**: the demo opens on a live chat that answers with a real Groq model through `POST /api/live`, with five suggested questions in the page's language. Four recorded examples (tool call, approval, sources, error), which a text model alone can't produce, start from suggestions; `New chat` and `Back to live chat` in the header start over; `?scenario=<id>` opens any recorded scenario with its question in the box. The route limits the conversation (12 messages, 2,000 characters each, text only) and the reply (1,024 tokens), picks the model on the server and keeps `GROQ_API_KEY` there. Without the key the chat says it is not set up. Hiwar itself still imports no provider (D20).
- **Example**: `examples/groq-nextjs` is a small standalone Next.js app: Hiwar's `thread`, `composer` and `ai-sdk-adapter` (installed with `shadcn add`) on a route that streams from Groq. It has its own `package.json`, `.env.example` and README, and imports nothing from the website.
- **Favicon**: the site has an icon now, two speech bubbles on the teal accent (`icon.svg`, `favicon.ico`, and `apple-icon.png` for iPhone home screens).
- **Phone header**: the header links are in a menu on small screens.

### Changed

- **Demo video**: re-recorded for the live demo (42 seconds, no captions).
- **Theme**: the chosen theme is kept when you switch language.
- **Links**: only external links open in a new tab.
- **Docs**: the internal planning files (the implementation plan, the audit, the task list, the workflow policy, the status review and the Streamdown spike) are no longer in the repository. The test and CI notes from the workflow file moved to `docs/TESTING.md`.

### Fixed

- `thread` could stop following a streaming reply when late fonts or highlighted code moved the text: the browser's scroll anchoring scrolled up a few pixels, which read as the user scrolling away.

## [0.3.0] - 2026-12-14

The first public release. 0.1 and 0.2 were internal milestones (D1) and were never tagged or published, so everything they built is listed here.

### Added

- **Registry**: 16 items at `https://hiwar-mu.vercel.app/r/{name}.json`, installed with `npx shadcn add @hiwar/<name>`:
  - `thread`, `composer`, `message`, `markdown`, `citation`, `tool-call-card`, `approval-card`, `message-actions`, `user-message`, `attachments` and `dialog`
  - `provider`, `core`, `theme` and `text-input`
  - `ai-sdk-adapter`
- **Direction per block**: each paragraph, list item, heading and quote takes its direction from the majority of its letters, while it streams. Tables keep one direction and isolate cells that run the other way. Code is always left to right (D14).
- **Streaming markdown** with Streamdown: unfinished code fences, tables, links and citations are repaired or held back until whole.
- **Message parts**:
  - tool calls (running, done, failed with Retry)
  - approval requests (approve or reject; Send waits while one is pending)
  - numbered citations with previews and a source list
  - files by picker, paste and drag-and-drop, each checked for type, size and count
- **Conversation actions**: Stop, Retry, Copy, and Edit and resend.
- **Arabic and English** interface strings and screen-reader announcements; Latin or Arabic digits (`numberingSystem`); an Arabic line height.
- **Accessibility**: a full keyboard path, visible focus, reduced motion, and axe on every story and every demo scenario in Arabic and English, light and dark.
- **Phones**: a 375 px layout with safe areas; Enter adds a line on touch screens.
- **AI SDK 7 adapter** (`useHiwarChat`). The UI imports no AI SDK; an ESLint rule enforces it.
- **Site** at hiwar-mu.vercel.app:
  - a home page in Arabic and English
  - the demo, with 13 recorded scenarios (moved to `/{locale}/demo`)
  - English docs: getting started, direction and languages, the AI SDK, and five component pages
  - Storybook at `/storybook`
  - a 52-second demo video
- **License**: MIT, with third-party notices.

### Known limits

- React 19, Tailwind v4 and shadcn's Radix base only.
- Checked with axe and an emulated phone, not yet with a real screen reader or a real iPhone.
- The demo replays recorded replies; there is no live model.
- The docs are in English.

[0.3.0]: https://github.com/Mohamedkhaled68/Hiwar/releases/tag/v0.3.0
