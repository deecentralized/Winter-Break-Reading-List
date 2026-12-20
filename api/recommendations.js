const { put, list, del } = require("@vercel/blob");
const crypto = require("crypto");
const PREFIX = "recs/";
const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);

async function findCover(title, author) {
  try {
    const q = new URLSearchParams({ title, author, limit: "5", fields: "cover_i,cover_edition_key" });
    const r = await fetch("https://openlibrary.org/search.json?" + q, { signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    const d = (j.docs || []).find((x) => x.cover_i);
    if (d) return "https://covers.openlibrary.org/b/id/" + d.cover_i + "-L.jpg";
  } catch (e) {}
  try {
    const q = encodeURIComponent("intitle:" + title + " inauthor:" + author);
    const r = await fetch("https://www.googleapis.com/books/v1/volumes?maxResults=3&q=" + q, { signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    for (const it of j.items || []) {
      const l = it.volumeInfo && it.volumeInfo.imageLinks;
      const u = l && (l.thumbnail || l.smallThumbnail);
      if (u) return u.replace("http://", "https://").replace("&edge=curl", "").replace("zoom=1", "zoom=2");
    }
  } catch (e) {}
  return null;
}


// Hand-written synopses for books already on the shelf (checked by hand); everything else is fetched.
const KNOWN = {
  "the alchemist|paulo coelho": "Santiago, a young Andalusian shepherd, dreams of treasure hidden near the Egyptian pyramids and sets out across the desert to find it. Along the way he meets a king, a crystal merchant and an alchemist who teach him to listen to his heart and follow his Personal Legend. A short, fable-like novel about dreams, destiny and the journey itself.",
  "dune|frank herbert": "On the desert planet Arrakis, the only source of the universe's most precious substance, the spice melange, young Paul Atreides watches his noble family be betrayed and destroyed. Fleeing into the deep desert, he joins the Fremen and rises to lead them in a holy war. A sweeping epic of politics, religion, ecology and power.",
  "leviathan by thomas hobbes|thomas hobbes": "Written during the English Civil War, Hobbes's 1651 masterpiece argues that without government, human life would be “solitary, poor, nasty, brutish, and short.” To escape that state of nature, people agree to a social contract, handing power to an absolute sovereign who keeps the peace. A founding text of modern political philosophy.",
  "le petit prince|antoine de saint-exupéry": "A pilot stranded in the Sahara meets a mysterious little prince who has traveled from a tiny asteroid, leaving behind a beloved, vain rose. As the prince recounts his visits to planets ruled by strange grown-ups, the story becomes a gentle, poetic meditation on love, loss and what truly matters. “What is essential is invisible to the eye.”",
};
const key = (t, a) => String(t).toLowerCase().trim() + "|" + String(a).toLowerCase().trim();
function tidy(text) {
  let t = String(text || "").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
  if (t.length < 60) return "";
  const parts = t.match(/[^.!?]+[.!?]+["”']?/g) || [t];
  let out = "";
  for (const p of parts) { if ((out + p).length > 300 && out.length >= 120) break; out += p; if (out.length >= 220) break; }
  out = out.trim();
  if (out.length > 320) { out = out.slice(0, 300); out = out.slice(0, out.lastIndexOf(" ")) + "…"; }
  return out;
}
async function findSynopsis(title, author) {
  const k = KNOWN[key(title, author)]; if (k) return k;
  try {
    const q = encodeURIComponent("intitle:" + title + " inauthor:" + author);
    const r = await fetch("https://www.googleapis.com/books/v1/volumes?maxResults=5&printType=books&q=" + q, { signal: AbortSignal.timeout(5000) });
    const j = await r.json();
    for (const it of j.items || []) { const d = tidy(it.volumeInfo && it.volumeInfo.description); if (d) return d; }
  } catch (e) {}
  try {
    const q = new URLSearchParams({ title, author, limit: "3", fields: "key" });
    const r = await fetch("https://openlibrary.org/search.json?" + q, { signal: AbortSignal.timeout(5000) });
    const j = await r.json();
    for (const d of j.docs || []) {
      const w = await (await fetch("https://openlibrary.org" + d.key + ".json", { signal: AbortSignal.timeout(5000) })).json();
      const t = tidy(typeof w.description === "string" ? w.description : w.description && w.description.value);
      if (t) return t;
    }
  } catch (e) {}
  return "";
}
function upgradeCover(u) {
  if (!u) return u;
  return String(u).replace(/^(https:\/\/covers\.openlibrary\.org\/b\/.+)-[SM]\.jpg(\?|$)/, "$1-L.jpg$2")
    .replace(/(books\.google\.com\/.*)zoom=1/, "$1zoom=2").replace("&edge=curl", "");
}
async function backfill(items) {
  await Promise.all(items.map(async (it) => {
    let changed = false;
    const up = upgradeCover(it.cover); if (up !== it.cover) { it.cover = up; changed = true; }
    if (!it.synopsis) { const syn = await findSynopsis(it.title, it.author); if (syn) { it.synopsis = syn; changed = true; } }
    if (!changed) return;
    try { await put(PREFIX + it.id + ".json", JSON.stringify(it), { access: "public", contentType: "application/json", addRandomSuffix: false, allowOverwrite: true }); } catch (e) {}
  }));
  return items;
}

async function readAll() {
  const out = [];
  let cursor;
  do {
    const r = await list({ prefix: PREFIX, cursor, limit: 1000 });
    for (const b of r.blobs) out.push(b);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  const items = await Promise.all(out.map(async (b) => {
    try { const r = await fetch(b.url); return await r.json(); } catch (e) { return null; }
  }));
  return items.filter(Boolean).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
}

async function body(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  return {};
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "GET") return res.status(200).json({ items: await backfill(await readAll()) });
    if (req.method === "POST") {
      const b = await body(req);
      if (clean(b.website, 200)) return res.status(200).json({ ok: true });
      const title = clean(b.title, 160), author = clean(b.author, 120);
      if (!title || !author) return res.status(400).json({ error: "Title and author are required." });
      const picked = /^https:\/\/(covers\.openlibrary\.org|books\.google\.com)\//.test(String(b.coverUrl || "")) ? clean(b.coverUrl, 400) : "";
      const [cover0, synopsis] = await Promise.all([picked ? Promise.resolve(picked) : findCover(title, author), findSynopsis(title, author)]);
      const item = {
        id: crypto.randomUUID(),
        title, author,
        name: clean(b.name, 60) || "Anonymous",
        note: clean(b.note, 200),
        cover: upgradeCover(cover0), synopsis,
        createdAt: new Date().toISOString(),
      };
      await put(PREFIX + item.id + ".json", JSON.stringify(item), { access: "public", contentType: "application/json", addRandomSuffix: false });
      return res.status(201).json({ item });
    }
    if (req.method === "DELETE") {
      const token = req.headers["x-admin-token"] || "";
      const expected = process.env.ADMIN_DELETE_TOKEN || "";
      const a = Buffer.from(String(token)), e = Buffer.from(expected);
      if (!expected || a.length !== e.length || !crypto.timingSafeEqual(a, e)) return res.status(401).json({ error: "Unauthorized" });
      const id = clean(req.query.id, 80);
      if (!/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ error: "Bad id" });
      const r = await list({ prefix: PREFIX + id });
      if (!r.blobs.length) return res.status(404).json({ error: "Not found" });
      await del(r.blobs.map((x) => x.url));
      return res.status(200).json({ ok: true });
    }
    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: "Server error" });
  }
};
