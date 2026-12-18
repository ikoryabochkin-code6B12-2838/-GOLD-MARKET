const jsonHeaders = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const allowedPackages = new Set([100, 500, 1000, 2500]);
const allowedStatuses = new Set(["demo", "reviewed", "cancelled"]);
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...jsonHeaders, ...extra } });

function base64Url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\\+/g, "-").replace(/\\//g, "_");
}
function fromBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
async function signingKey(secret) {
  return crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]
  );
}
async function makeSession(secret) {
  const expires = Math.floor(Date.now() / 1000) + 60 * 60 * 12;
  const data = String(expires);
  const key = await signingKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return data + "." + base64Url(signature);
}
async function validSession(request, env) {
  if (!env.ADMIN_SESSION_SECRET) return false;
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("gm_admin="));
  if (!match) return false;
  const token = decodeURIComponent(match.slice("gm_admin=".length));
  const parts = token.split(".");
  if (parts.length !== 2 || !/^\\d+$/.test(parts[0])) return false;
  if (Number(parts[0]) < Math.floor(Date.now() / 1000)) return false;
  try {
    const key = await signingKey(env.ADMIN_SESSION_SECRET);
    return await crypto.subtle.verify("HMAC", key, fromBase64Url(parts[1]), new TextEncoder().encode(parts[0]));
  } catch {
    return false;
  }
}
async function requireAdmin(request, env) {
  return validSession(request, env);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/admin" || path === "/admin/") {
      return env.ASSETS.fetch(new Request(new URL("/admin.html", request.url), request));
    }

    if (path === "/api/health" && request.method === "GET") {
      try {
        await env.DB.prepare("SELECT 1").first();
        return json({ ok: true, service: "GOLD MARKET demo", database: "connected", mode: "demo-only" });
      } catch {
        return json({ ok: false, error: "database_unavailable" }, 503);
      }
    }

    if (path === "/api/orders" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
      if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 4) {
        return json({ error: "invalid_items" }, 400);
      }
      const items = [];
      let total = 0;
      for (const item of body.items) {
        const amount = Number(item.amount);
        const quantity = Number(item.quantity);
        if (!allowedPackages.has(amount) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
          return json({ error: "invalid_item" }, 400);
        }
        items.push({ amount, quantity });
        total += amount * quantity;
      }
      const id = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO demo_orders (id, items_json, total_gold, status) VALUES (?, ?, ?, 'demo')"
      ).bind(id, JSON.stringify(items), total).run();
      return json({ ok: true, mode: "demo-only", order: { id, items, totalGold: total, status: "demo" } }, 201);
    }

    if (path === "/api/admin/login" && request.method === "POST") {
      if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) {
        return json({ error: "admin_secrets_missing" }, 503);
      }
      let body;
      try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
      if (typeof body.password !== "string" || body.password.length > 256 || body.password !== env.ADMIN_PASSWORD) {
        return json({ error: "invalid_credentials" }, 401);
      }
      const token = await makeSession(env.ADMIN_SESSION_SECRET);
      return json({ ok: true }, 200, {
        "set-cookie": "gm_admin=" + encodeURIComponent(token) + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=43200"
      });
    }

    if (path === "/api/admin/logout" && request.method === "POST") {
      return json({ ok: true }, 200, {
        "set-cookie": "gm_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"
      });
    }

    if (path === "/api/admin/orders" && request.method === "GET") {
      if (!(await requireAdmin(request, env))) return json({ error: "unauthorized" }, 401);
      const result = await env.DB.prepare(
        "SELECT id, items_json, total_gold, status, created_at FROM demo_orders ORDER BY created_at DESC LIMIT 300"
      ).all();
      const orders = (result.results || []).map((row) => ({
        id: row.id,
        items: JSON.parse(row.items_json || "[]"),
        total_gold: row.total_gold,
        status: row.status,
        created_at: row.created_at
      }));
      return json({ ok: true, orders });
    }

    if (path.startsWith("/api/admin/orders/") && request.method === "PATCH") {
      if (!(await requireAdmin(request, env))) return json({ error: "unauthorized" }, 401);
      const id = decodeURIComponent(path.slice("/api/admin/orders/".length));
      if (!id || id.length > 64) return json({ error: "invalid_order_id" }, 400);
      let body;
      try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
      if (!allowedStatuses.has(body.status)) return json({ error: "invalid_status" }, 400);
      const result = await env.DB.prepare("UPDATE demo_orders SET status = ? WHERE id = ?")
        .bind(body.status, id).run();
      if (!result.meta?.changes) return json({ error: "order_not_found" }, 404);
      return json({ ok: true, id, status: body.status });
    }

    return env.ASSETS.fetch(request);
  }
};