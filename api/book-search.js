const UA = { "User-Agent": "winter-break-reading/1.0 (book autocomplete)" };
async function getJSON(url, ms) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal, headers: UA }); if (!r.ok) return null; return await r.json(); }
  catch (e) { return null; } finally { clearTimeout(t); }
}
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const prefix = (q) => q.replace(/[*?:"()\[\]{}^~!\\]/g, " ").trim() + "*"; // prefix-match the word being typed
const LATIN = /^[\u0000-\u024f\s.,'\u2019&:!?()-]+$/;
function latinAuthor(d) {
  const a = (d.author_name || [])[0] || "";
  if (!a || LATIN.test(a)) return a;
  const alts = d.author_alternative_name || [], cnt = {};
  alts.forEach((x) => { const k = x.toLowerCase(); cnt[k] = (cnt[k] || 0) + 1; });
  const ok = alts.filter((x) => /^[A-Z][a-z]+(?: [A-Z][a-z.]+)+$/.test(x)).sort((x, y) => cnt[y.toLowerCase()] - cnt[x.toLowerCase()]);
  return ok[0] || a;
}
async function olTitles(q) {
  const f = "title,author_name,author_alternative_name,cover_i,first_publish_year,edition_count", pre = prefix(q);
  const qs = [{ title: pre }, { q: pre }, { q }];
  const rs = await Promise.all(qs.map((x) => getJSON("https://openlibrary.org/search.json?" + new URLSearchParams(Object.assign({ limit: "10", fields: f }, x)), 3500)));
  return rs.flatMap((r) => (r && r.docs) || []).map((d) => ({ title: d.title, author: latinAuthor(d), year: d.first_publish_year || null,
    coverUrl: d.cover_i ? "https://covers.openlibrary.org/b/id/" + d.cover_i + "-L.jpg" : null, pop: d.edition_count || 1 }));
}
async function gbTitles(q) {
  const j = await getJSON("https://www.googleapis.com/books/v1/volumes?" + new URLSearchParams({ q, maxResults: "10", printType: "books", orderBy: "relevance" }), 3500);
  return ((j && j.items) || []).map((it) => { const v = it.volumeInfo || {}; const th = v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail);
    return { title: v.title + (v.subtitle ? ": " + v.subtitle : ""), author: (v.authors || [])[0] || "", year: v.publishedDate ? parseInt(v.publishedDate, 10) || null : null,
      coverUrl: th ? th.replace(/^http:/, "https:").replace("&edge=curl", "").replace("zoom=1", "zoom=2") : null, pop: (v.ratingsCount || 0) + 3 }; });
}
const squash = (s) => norm(String(s || "").replace(/['’]/g, ""));
function score(b, q) {
  const art = (x) => x.replace(/^(the|a|an) /, "");
  const t = art(squash(b.title)), nq = art(squash(q)), words = nq.split(" ").filter(Boolean), tw = t.split(" ");
  let sc = 0;
  if (t === nq) sc += 60; else if (t.startsWith(nq)) sc += 40;
  if (words.every((w) => tw.some((x) => x.startsWith(w)))) sc += 25; else sc -= 20;
  if (/summary|workbook|study guide|cliff|notes on|box set|analysis/i.test(b.title)) sc -= 30;
  if (b.coverUrl) sc += 5;
  if (!LATIN.test(b.title) && LATIN.test(q)) sc -= 80; // query in Latin script: drop non-Latin titles
  if (!LATIN.test(b.author)) sc -= 15;
  return sc + Math.min(40, Math.log2(1 + (b.pop || 1)) * 6);
}
async function olAuthors(q) {
  const j = await getJSON("https://openlibrary.org/search/authors.json?" + new URLSearchParams({ q: prefix(q), limit: "8" }), 3500);
  return ((j && j.docs) || []).map((d) => ({ author: d.name, topWork: d.top_work || null }));
}
async function gbAuthors(q) {
  const j = await getJSON("https://www.googleapis.com/books/v1/volumes?" + new URLSearchParams({ q: "inauthor:" + q, maxResults: "10", printType: "books" }), 3500);
  return ((j && j.items) || []).map((it) => { const v = it.volumeInfo || {}; const a = (v.authors || []).find((x) => norm(x).includes(norm(q).split(" ")[0])) || (v.authors || [])[0];
    return { author: a || "", topWork: v.title || null }; });
}
module.exports = async (req, res) => {
  const q = String((req.query && req.query.q) || "").trim().slice(0, 120);
  const mode = String((req.query && req.query.mode) || "title");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  if (q.length < 2) return res.status(200).json([]);
  const seen = new Set(), out = [];
  if (mode === "author") {
    let list = await olAuthors(q); if (!list.length) list = await gbAuthors(q);
    for (const a of list) { const k = norm(a.author); if (!k || seen.has(k)) continue; seen.add(k); out.push(a); if (out.length === 5) break; }
    return res.status(200).json(out);
  }
  const [ol, gb] = await Promise.all([olTitles(q), gbTitles(q.replace(/['’]/g, ""))]);
  const list = ol.concat(gb).filter((b) => b.title && b.author).map((b) => Object.assign(b, { _s: score(b, q) })).sort((x, y) => y._s - x._s);
  for (const b of list) { if (!b.title || !b.author) continue; const k = norm(b.title) + "|" + norm(b.author); if (seen.has(k)) continue; seen.add(k); out.push({ title: b.title, author: b.author, year: b.year, coverUrl: b.coverUrl }); if (out.length === 5) break; }
  return res.status(200).json(out);
};
