# HyperLevel documentation website

The source of [docs.gohyperlevel.com](https://docs.gohyperlevel.com) (Astro + Starlight). The pages themselves live in
[`../docs/`](../docs/README.md) – edit them there; `scripts/sync-docs.mjs` turns them into the site on every build:

- `docs/<page>.md` is the canonical English page; `docs/<page>.de.md` is retained as an English compatibility URL,
- the sidebar comes from the English `docs/README.md`,
- links between pages become site URLs, links outside `docs/` point to GitHub.

Every push to `main` that touches the docs publishes the site on GitHub Pages (`.github/workflows/docs.yml`).

```bash
cd docs-site
npm ci
npm run dev     # http://localhost:4321
npm run build   # static site in dist/
```
