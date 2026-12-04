// ecopathcerwally.com: la página y sus archivos viven en GitHub (commit fijo en REV).
// Para publicar un cambio: commit + push, y actualizar REV aquí.
const REV = "__REV__";
const REPO = "nexeralanrevelescoronado-sketch/vidadebarrio-imagenes";
const SRC = [
  "https://cdn.jsdelivr.net/gh/" + REPO + "@" + REV + "/ecopathcerwally/",
  "https://raw.githubusercontent.com/" + REPO + "/" + REV + "/ecopathcerwally/"
];
const OK = /^(?:[dm]\/\d{3}\.webp|poster-[dm]\.webp|aire\.(?:webp|mp4)|fraunces\.woff2)$/;
const TYPES = { webp: "image/webp", mp4: "video/mp4", woff2: "font/woff2" };
const BASE = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
};
const PAGES = {};

function json(o, s) {
  return new Response(JSON.stringify(o), { status: s || 200, headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, BASE) });
}
function clean(v, n) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
}
async function pull(name) {
  for (const src of SRC) {
    let r;
    try { r = await fetch(src + name); } catch (e) { continue; }
    if (!r.ok) continue;
    const buf = await r.arrayBuffer();
    if (buf.byteLength > 0 && buf.byteLength < 3000000) return buf;
  }
  return null;
}
async function b64(s) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  let t = ""; for (const b of d) t += String.fromCharCode(b);
  return "'sha256-" + btoa(t) + "'";
}
async function page(env, ctx, file) {
  if (PAGES[file]) return PAGES[file];
  const key = "page:" + REV + ":" + file;
  let html = await env.LEADS.get(key);
  if (!html) {
    const buf = await pull(file);
    if (!buf) return null;
    html = new TextDecoder().decode(buf);
    ctx.waitUntil(env.LEADS.put(key, html));
  }
  const st = [], sc = [];
  for (const m of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) st.push(await b64(m[1]));
  for (const m of html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g)) sc.push(await b64(m[1]));
  const csp = ["default-src 'none'", "img-src 'self' data:", "media-src 'self'", "font-src 'self'", "style-src " + st.join(" "), "style-src-attr 'unsafe-inline'", "script-src " + sc.join(" "), "connect-src 'self'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'"].join("; ");
  PAGES[file] = { html, csp };
  return PAGES[file];
}
async function asset(req, ctx, name) {
  const type = TYPES[name.split(".").pop()];
  const key = new Request("https://ecopathcerwally.com/_a/" + REV + "/" + name);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  let buf = null;
  if (cache) { const hit = await cache.match(key); if (hit) buf = await hit.arrayBuffer(); }
  if (!buf) {
    buf = await pull(name);
    if (!buf) return new Response("archivo no disponible", { status: 502, headers: { "Cache-Control": "no-store" } });
    if (cache) ctx.waitUntil(cache.put(key, new Response(buf.slice(0), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" } })));
  }
  const h = { "Content-Type": type, "Cache-Control": "public, max-age=604800", "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("Range") || "");
  if (m && (m[1] || m[2])) {
    const size = buf.byteLength;
    let a = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    let z = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (a > z || a >= size) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
    h["Content-Range"] = "bytes " + a + "-" + z + "/" + size;
    return new Response(req.method === "HEAD" ? null : buf.slice(a, z + 1), { status: 206, headers: h });
  }
  return new Response(req.method === "HEAD" ? null : buf, { headers: h });
}
export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.hostname === "www.ecopathcerwally.com") { u.hostname = "ecopathcerwally.com"; return Response.redirect(u.toString(), 301); }
    if (u.pathname === "/api/contacto") {
      if (req.method !== "POST") return json({ error: "method" }, 405);
      if ((req.headers.get("content-type") || "").indexOf("application/json") === -1) return json({ error: "type" }, 415);
      if (Number(req.headers.get("content-length") || 0) > 8000) return json({ error: "size" }, 413);
      let b;
      try { b = await req.json(); } catch (e) { return json({ error: "json" }, 400); }
      if (!b || typeof b !== "object") return json({ error: "json" }, 400);
      if (b.web) return json({ ok: true });
      const r = { nombre: clean(b.nombre, 120), empresa: clean(b.empresa, 160), correo: clean(b.correo, 160), mensaje: clean(b.mensaje, 1500) };
      if (!r.nombre || !r.empresa || !/^\S+@\S+\.\S+$/.test(r.correo) || !r.mensaje || !b.ok) return json({ error: "datos" }, 400);
      const ip = req.headers.get("CF-Connecting-IP") || "x";
      const rk = "rl:" + ip;
      const n = Number(await env.LEADS.get(rk)) || 0;
      if (n >= 5) return json({ error: "rate" }, 429);
      await env.LEADS.put(rk, String(n + 1), { expirationTtl: 3600 });
      const now = new Date().toISOString();
      r.fecha = now;
      await env.LEADS.put("lead:" + now + ":" + crypto.randomUUID().slice(0, 8), JSON.stringify(r));
      return json({ ok: true });
    }
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method Not Allowed", { status: 405 });
    if (u.pathname === "/fonts/fraunces.woff2") return asset(req, ctx, "fraunces.woff2");
    if (u.pathname.startsWith("/m/")) {
      const name = u.pathname.slice(3);
      if (!OK.test(name)) return new Response("No encontrado", { status: 404 });
      return asset(req, ctx, name);
    }
    if (u.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /\nSitemap: https://ecopathcerwally.com/sitemap.xml\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
    if (u.pathname === "/sitemap.xml") return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://ecopathcerwally.com/</loc><changefreq>monthly</changefreq><priority>1.0</priority></url><url><loc>https://ecopathcerwally.com/en/</loc><changefreq>monthly</changefreq><priority>0.9</priority></url></urlset>', { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
    const EN = u.pathname === "/en" || u.pathname === "/en/";
    if (u.pathname !== "/" && !EN) return new Response("No encontrado", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    const pg = await page(env, ctx, EN ? "en.html" : "index.html");
    if (!pg) return new Response("Sitio en mantenimiento, vuelve en un momento.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "30", "Cache-Control": "no-store" } });
    return new Response(req.method === "HEAD" ? null : pg.html, { headers: Object.assign({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300", "Content-Security-Policy": pg.csp }, BASE) });
  }
};
