# srikresna.tech

Personal website, engineering writing, reading shelf, live ListenBrainz music log, and interactive Polaroid guestbook built with Astro 7, Tailwind CSS v4, TypeScript, and Cloudflare Workers + KV via Alchemy.

## Stack

- **Framework**: Astro 7 (static prerendering + Satori/Sharp build-time OG cards)
- **Styling**: Tailwind CSS v4 with per-section paper stocks, margin annotations, and analog ink SVG filters
- **Music Log**: ListenBrainz public v1 API + Cover Art Archive / Spotify oEmbed thumbnails (no paid API key required)
- **Runtime & Storage**: Cloudflare Workers static assets with edge API routes (`/api/music`, `/api/guestbook`, `/api/reactions`) backed by Cloudflare Workers KV
- **Infrastructure**: Alchemy (`alchemy.run.ts`)

## Architecture

```text
src/
├── components/        UI primitives and section components (blog, books, guestbook, home, projects)
├── content/           Markdown content collections (blog posts, books, projects)
├── data/              Single-source site identity, navigation, palette, links, changelog, CV
├── dev/               Local Vite API middleware mirroring Cloudflare Worker endpoints
├── layouts/           Layout, SubpageLayout, ArticleLayout
├── pages/             Routes and build-time OG image generators (/og/*.png)
├── plugins/           Markdown HAST plugin for margin annotations
├── scripts/           Modular client islands (sound, guestbook/, reactions/, annotations, music)
├── styles/            Design tokens (paper, typography, shadows, layout) and component stylesheets
├── utils/             Domain logic, ListenBrainz client, validation schemas, paper math, OG renderer
├── worker/            Modular Cloudflare Worker handlers (music, guestbook, reactions, http)
└── worker.ts          Thin Worker entrypoint router
```

## Local Development

```bash
cp .env.example .env
npm install
npm run dev
```

Set `LISTENBRAINZ_USERNAME` in `.env` (defaults to `srikresna`). Local `/api/guestbook` and `/api/reactions` persist in `.astro/*-dev.json` (gitignored), so interactive features work locally without Cloudflare bindings.

## Checks & Build

```bash
npx astro check
npm run build
```

## Deployment

```bash
npx alchemy --no-input deploy --stage prod --yes
```
