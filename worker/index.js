const allowed = new Set([100, 500, 1000, 2500]);

const headers = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type"
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      try {
        await env.DB.prepare("SELECT 1").first();
        return json({
          ok: true,
          service: "GOLD MARKET demo API",
          database: "connected",
          mode: "demo-only"
        });
      } catch {
        return json({ ok: false, error: "database_unavailable" }, 503);
      }
    }

    if (url.pathname === "/api/orders" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "invalid_json" }, 400);
      }

      if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 4) {
        return json({ error: "invalid_items" }, 400);
      }

      const items = [];
      let total = 0;

      for (const item of body.items) {
        const amount = Number(item.amount);
        const quantity = Number(item.quantity);

        if (!allowed.has(amount) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
          return json({ error: "invalid_item" }, 400);
        }

        items.push({ amount, quantity });
        total += amount * quantity;
      }

      const id = crypto.randomUUID();

      await env.DB.prepare(
        "INSERT INTO demo_orders (id, items_json, total_gold, status) VALUES (?, ?, ?, 'demo')"
      ).bind(id, JSON.stringify(items), total).run();

      return json({
        ok: true,
        mode: "demo-only",
        order: { id, items, totalGold: total, status: "demo" }
      }, 201);
    }

    return json({ error: "not_found" }, 404);
  }
};
