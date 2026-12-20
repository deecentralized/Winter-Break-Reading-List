# Winter Break Reading List

Craving the nostalgic feeling of getting cozy with a book? A curated winter reading list where anyone can browse recommendations and add their own.

Live site: https://winter-break-reading.vercel.app/

## Project structure

- `index.html` — Static frontend (book grid, category filters, synopses, and reader recommendations modal)
- `api/recommendations.js` — Vercel serverless function for reading, submitting, and deleting reader recommendations (backed by `@vercel/blob`)
- `api/book-search.js` — Vercel serverless function for book lookup autocomplete
- `covers/` — Book cover images
- `sfx/` — UI sound effects
- `vercel.json` — Vercel routing and cache headers

## Environment variables (for Vercel deployment)

- `BLOB_READ_WRITE_TOKEN` — Vercel Blob store token for persisting reader recommendations
- `ADMIN_DELETE_TOKEN` — Admin token checked on `DELETE /api/recommendations`
