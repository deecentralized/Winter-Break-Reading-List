<div align="center">

# Winter Break Reading List

*Craving the nostalgic feeling of getting cozy with a book? A curated winter reading shelf where anyone can browse picks and add their own recommendations.*

**[Visit the live site →](https://winter-break-reading.vercel.app/)**

<br />

<a href="https://winter-break-reading.vercel.app/">
  <img src="./og-image.jpg" alt="Winter Break Reading List preview" width="100%" />
</a>

</div>

---

### Walkthrough

<div align="center">
  <a href="./demo.mp4">
    <img src="./demo.gif" alt="Winter Break Reading List walkthrough" width="100%" />
  </a>
  <p><em><a href="./demo.mp4">Watch / download the full HD walkthrough with sound (demo.mp4)</a></em></p>
</div>

### What's inside

- **Curated winter shelves** with editorial covers, category filters, and tap-to-read synopses
- **Light & dark mode** with subtle tactile UI sound effects
- **Community recommendations** — visitors can search for any book (auto-fetching covers and synopses) and add their pick to the shelf
- **Quick book links** straight to Amazon, Bookshop, and Goodreads

<details>
<summary><strong>Project structure &amp; deployment</strong></summary>

<br />

```text
├── index.html               # Frontend (shelves, filters, dark mode, recommendations modal)
├── api/
│   ├── recommendations.js   # GET / POST / DELETE reader picks via @vercel/blob
│   └── book-search.js       # Autocomplete search via Google Books & Open Library
├── covers/                  # Curated book cover art
├── sfx/                     # UI sound effects
├── og-image.jpg             # Social preview & banner
├── demo.gif                 # README walkthrough preview
├── demo.mp4                 # Full HD walkthrough with sound
├── vercel.json              # Vercel routing and cache headers
└── package.json
```

**Environment variables on Vercel:**
- `BLOB_READ_WRITE_TOKEN` — Vercel Blob store token for persisting reader recommendations
- `ADMIN_DELETE_TOKEN` — Admin token checked on `DELETE /api/recommendations`

</details>
