# Third-party notices

Hiwar's own code is under the [MIT license](LICENSE). This file lists the code and assets from other people that the repository or its deploy contains, and what their licenses ask.

## In the repository

| What | Where | From | License |
|---|---|---|---|
| Button component | `components/ui/button.tsx` | [shadcn/ui](https://github.com/shadcn-ui/ui), added by `shadcn add button` | MIT, Copyright (c) 2023 shadcn |

The registry does not contain this file. Items that need a button list shadcn's `button` as a dependency, so `shadcn add` fetches it from shadcn/ui.

## In the deployed site only

| What | Where | License |
|---|---|---|
| IBM Plex Sans, IBM Plex Mono, Noto Sans Arabic (demo fonts, D6) | Downloaded by `next/font/google` at build time and served with the site | SIL Open Font License 1.1 |
| Nunito Sans (Storybook's own interface font) | `public/storybook/`, built by Storybook and not committed | SIL Open Font License 1.1 |

The kit itself ships no fonts. Components read `--font-sans` and `--font-mono`, and each app chooses its own fonts.

## npm dependencies

Installing registry items adds npm packages to your app. Each comes with its own license in `node_modules`, and none of their code is copied into this repository. As of v0.4.0 (the registry items' dependencies have not changed since v0.3.0):

- **MIT:** `react`, `next`, `radix-ui`, `use-stick-to-bottom`, `tw-animate-css`, `zod`, `cn`, `shadcn`
- **Apache-2.0:** `streamdown`, `@streamdown/code`, `ai`, `@ai-sdk/react`, `class-variance-authority`
- **ISC:** `lucide-react`

## Media

The screenshots in `docs/images/` and the video in `public/demo/` were made from Hiwar's own demo, using its own recorded conversations (`fixtures/`). They are covered by the same MIT license.
