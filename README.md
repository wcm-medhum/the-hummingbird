# The Hummingbird

Website for *The Hummingbird* (formerly *Ascensus*), the medical humanities journal of Weill Cornell Medicine.
Live at https://wcm-medhum.github.io/the-hummingbird/

Built with SvelteKit 3. Every push to `main` deploys automatically via GitHub Actions.

## Working on the site

```sh
npm install      # once, after cloning
npm run dev      # local preview at http://localhost:5173
```

## Adding an edition

1. Put the PDF in `static/editions/`, named `<year>-<journal>-<volume>.pdf`, e.g. `2026-hummingbird-02.pdf`.
   Keep it under 100 MB (GitHub's limit).
2. Run `npm run editions` to make the flipbook page images.
   This needs poppler installed (Mac: `brew install poppler`).
3. Add an entry for it in `src/lib/editions.ts`.
4. Commit everything (the PDF, the new `static/editions/<name>/` folder, and `src/lib/edition-pages.json`) and push.
