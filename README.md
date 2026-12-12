# Paperlane web

The web app for [Paperlane](https://github.com/<your-account>/paperlane), an
open-source engine that turns documents into checked, structured data. React,
[Astryx](https://github.com/meta/astryx) and Vite, run with Bun.

## Run it

You need the [backend](https://github.com/<your-account>/paperlane) and
[Bun](https://bun.sh) 1.3+.

**With the backend (simplest).** Clone this repository into the backend's `web/`
folder. `./scripts/start.sh` then builds it and serves it from the API.

```bash
git clone https://github.com/<your-account>/paperlane-web web
```

**On its own, with hot reload.** Start the backend on `127.0.0.1:8700`, then:

```bash
bun install
bun run dev      # http://localhost:5199
```

The dev server forwards `/api`, `/admin` and `/health` to the backend (change the
address in `vite.config.ts`). Sign in with an API key from the backend.

```bash
bun run build    # type check and build into dist/
```

## Layout

| Path | Contents |
|---|---|
| `src/App.tsx` | navigation and hash routes |
| `src/api.ts` | API client and types |
| `src/pages/Statements.tsx`, `Review.tsx` | bank statements |
| `src/pages/Records.tsx`, `RecordReview.tsx` | other document types; screens are built from the server's fields |
| `src/pages/Playground.tsx`, `src/ResultView.tsx` | convert and extract |
| `src/schema.tsx` | schema builder |

## Conventions

Use Astryx components and tokens rather than raw elements and custom CSS; see
`AGENTS.md`. Keep new screens working in light and dark themes.

Contributions are welcome: open an issue for anything large, keep pull requests
small, and make sure `bun run build` passes. MIT licensed.
