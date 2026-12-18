const BOT_USERNAME = "goldshopso2bbot";
const BOT_URL = "https://t.me/" + BOT_USERNAME;
const PACKAGES = [
  { amount: 100, title: "100 Gold" },
  { amount: 500, title: "500 Gold" },
  { amount: 1000, title: "1 000 Gold" },
  { amount: 2500, title: "2 500 Gold" }
];
const STATUSES = ["demo", "reviewed", "cancelled"];
const STATUS_LABEL = { demo: "Новая", reviewed: "Проверена", cancelled: "Отменена" };
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
async function tg(env, method, payload) {
  const r = await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/" + method, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload)
  });
  const d = await r.json();
  if (!r.ok || !d.ok) throw new Error("telegram_" + method + "_failed");
  return d.result;
}
const homeKeyboard = (isAdmin) => ({
  inline_keyboard: [
    [{ text: "🛍 Каталог", callback_data: "catalog" }, { text: "🧺 Корзина", callback_data: "cart" }],
    [{ text: "📦 Мои заявки", callback_data: "myorders" }, { text: "ℹ️ О проекте", callback_data: "about" }],
    ...(isAdmin ? [[{ text: "🔐 Админ-панель", callback_data: "admin" }]] : [])
  ]
});
async function sendHome(env, chatId, userId, editMessageId) {
  const isAdmin = String(userId) === String(env.TELEGRAM_ADMIN_ID || "");
  const payload = {
    chat_id: chatId,
    text: "✨ GOLD MARKET\n\nПривет! Здесь можно посмотреть демонстрационный каталог, собрать корзину и создать тестовую заявку.\n\n⚠️ Это демо: оплаты и передачи игровой валюты нет.",
    reply_markup: homeKeyboard(isAdmin)
  };
  if (editMessageId) {
    try { return await tg(env, "editMessageText", { ...payload, message_id: editMessageId }); }
    catch {}
  }
  return tg(env, "sendMessage", payload);
}
async function showCatalog(env, chatId, messageId) {
  const keyboard = PACKAGES.map(p => [{ text: "➕ " + p.title, callback_data: "add:" + p.amount }]);
  keyboard.push([{ text: "🧺 Корзина", callback_data: "cart" }, { text: "⬅️ Меню", callback_data: "home" }]);
  return tg(env, "sendMessage", { chat_id: chatId, text: "🛍 ДЕМО-КАТАЛОГ\n\nВыбери пакет, чтобы добавить его в тестовую корзину:", reply_markup: { inline_keyboard: keyboard } });
}
async function getCart(env, userId) {
  const row = await env.DB.prepare("SELECT cart_json FROM bot_carts WHERE telegram_user_id = ?").bind(String(userId)).first();
  try { return row ? JSON.parse(row.cart_json) : []; } catch { return []; }
}
async function saveCart(env, userId, cart) {
  await env.DB.prepare("INSERT INTO bot_carts (telegram_user_id, cart_json, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(telegram_user_id) DO UPDATE SET cart_json=excluded.cart_json, updated_at=CURRENT_TIMESTAMP")
    .bind(String(userId), JSON.stringify(cart)).run();
}
async function showCart(env, chatId, userId) {
  const cart = await getCart(env, userId);
  if (!cart.length) return tg(env, "sendMessage", { chat_id: chatId, text: "🧺 Корзина пока пуста.", reply_markup: { inline_keyboard: [[{ text: "Открыть каталог", callback_data: "catalog" }], [{ text: "⬅️ Меню", callback_data: "home" }]] } });
  const total = cart.reduce((s, x) => s + x.amount * x.quantity, 0);
  const lines = cart.map(x => "• " + x.amount.toLocaleString("ru-RU") + " Gold × " + x.quantity).join("\n");
  const rows = cart.map(x => [
    { text: "−", callback_data: "qty:" + x.amount + ":-1" },
    { text: x.amount + " Gold · " + x.quantity, callback_data: "noop" },
    { text: "+", callback_data: "qty:" + x.amount + ":1" }
  ]);
  rows.push([{ text: "🗑 Очистить", callback_data: "clearcart" }]);
  rows.push([{ text: "✅ Создать демо-заявку", callback_data: "checkout" }]);
  rows.push([{ text: "⬅️ Меню", callback_data: "home" }]);
  return tg(env, "sendMessage", { chat_id: chatId, text: "🧺 ТВОЯ КОРЗИНА\n\n" + lines + "\n\nИтого: " + total.toLocaleString("ru-RU") + " Gold\n\nЭто демонстрационная сумма, не цена к оплате.", reply_markup: { inline_keyboard: rows } });
}
async function showMyOrders(env, chatId, userId) {
  const r = await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at FROM demo_orders WHERE telegram_user_id = ? ORDER BY created_at DESC LIMIT 10").bind(String(userId)).all();
  const orders = r.results || [];
  if (!orders.length) return tg(env, "sendMessage", { chat_id: chatId, text: "📦 У тебя пока нет заявок.", reply_markup: { inline_keyboard: [[{ text: "Открыть каталог", callback_data: "catalog" }], [{ text: "⬅️ Меню", callback_data: "home" }]] } });
  const body = orders.map(o => {
    const items = JSON.parse(o.items_json || "[]").map(x => x.amount + " Gold × " + x.quantity).join(", ");
    return "• #" + o.id.slice(0, 8) + "\n  " + items + "\n  Статус: " + (STATUS_LABEL[o.status] || o.status) + "\n  " + o.created_at;
  }).join("\n\n");
  return tg(env, "sendMessage", { chat_id: chatId, text: "📦 ТВОИ ПОСЛЕДНИЕ ЗАЯВКИ\n\n" + body, reply_markup: { inline_keyboard: [[{ text: "⬅️ Меню", callback_data: "home" }]] } });
}
async function showAdmin(env, chatId, userId) {
  if (!env.TELEGRAM_ADMIN_ID || String(userId) !== String(env.TELEGRAM_ADMIN_ID)) {
    return tg(env, "sendMessage", { chat_id: chatId, text: "⛔ Нет доступа. Админ-панель доступна только владельцу бота." });
  }
  const r = await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at FROM demo_orders ORDER BY created_at DESC LIMIT 10").all();
  const orders = r.results || [];
  if (!orders.length) return tg(env, "sendMessage", { chat_id: chatId, text: "🔐 Админ-панель\n\nЗаявок пока нет.", reply_markup: { inline_keyboard: [[{ text: "⬅️ Меню", callback_data: "home" }]] } });
  const keyboard = [];
  for (const o of orders) {
    const itemText = JSON.parse(o.items_json || "[]").map(x => x.amount + "×" + x.quantity).join(", ");
    keyboard.push([{ text: "#" + o.id.slice(0, 8) + " · " + itemText + " · " + (STATUS_LABEL[o.status] || o.status), callback_data: "order:" + o.id }]);
  }
  keyboard.push([{ text: "🔄 Обновить", callback_data: "admin" }, { text: "⬅️ Меню", callback_data: "home" }]);
  return tg(env, "sendMessage", { chat_id: chatId, text: "🔐 АДМИН-ПАНЕЛЬ\n\nПоследние 10 заявок. Нажми на заявку, чтобы изменить статус.\nВсего: " + (await env.DB.prepare("SELECT COUNT(*) AS n FROM demo_orders").first()).n, reply_markup: { inline_keyboard: keyboard } });
}
async function showOrder(env, chatId, userId, id) {
  if (!env.TELEGRAM_ADMIN_ID || String(userId) !== String(env.TELEGRAM_ADMIN_ID)) return;
  const o = await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at FROM demo_orders WHERE id = ?").bind(id).first();
  if (!o) return tg(env, "sendMessage", { chat_id: chatId, text: "Заявка не найдена." });
  const items = JSON.parse(o.items_json || "[]").map(x => x.amount + " Gold × " + x.quantity).join("\n");
  const keyboard = [
    [{ text: "🆕 Новая", callback_data: "set:" + id + ":demo" }, { text: "✅ Проверена", callback_data: "set:" + id + ":reviewed" }],
    [{ text: "❌ Отменена", callback_data: "set:" + id + ":cancelled" }],
    [{ text: "⬅️ К заявкам", callback_data: "admin" }]
  ];
  return tg(env, "sendMessage", { chat_id: chatId, text: "ЗАЯВКА #" + id + "\n\n" + items + "\n\nИтого: " + o.total_gold + " Gold\nСтатус: " + (STATUS_LABEL[o.status] || o.status) + "\nДата: " + o.created_at, reply_markup: { inline_keyboard: keyboard } });
}
async function answerCallback(env, id, text) {
  try { await tg(env, "answerCallbackQuery", { callback_query_id: id, text }); } catch {}
}
async function handleCallback(env, cb) {
  const data = String(cb.data || "");
  const userId = cb.from?.id;
  const chatId = cb.message?.chat?.id;
  if (!userId || !chatId) return;
  await answerCallback(env, cb.id, "");
  if (data === "home") return sendHome(env, chatId, userId);
  if (data === "catalog") return showCatalog(env, chatId, cb.message?.message_id);
  if (data === "cart") return showCart(env, chatId, userId);
  if (data === "myorders") return showMyOrders(env, chatId, userId);
  if (data === "about") return tg(env, "sendMessage", { chat_id: chatId, text: "GOLD MARKET — демонстрационный Telegram-каталог. Заявки сохраняются в Cloudflare D1. Оплата, продажа и передача Gold не выполняются.", reply_markup: { inline_keyboard: [[{ text: "⬅️ Меню", callback_data: "home" }]] } });
  if (data === "admin") return showAdmin(env, chatId, userId);
  if (data === "noop") return;
  if (data.startsWith("add:")) {
    const amount = Number(data.split(":")[1]);
    if (!PACKAGES.some(p => p.amount === amount)) return;
    const cart = await getCart(env, userId);
    const item = cart.find(x => x.amount === amount);
    if (item) item.quantity = Math.min(10, item.quantity + 1);
    else cart.push({ amount, quantity: 1 });
    await saveCart(env, userId, cart);
    await answerCallback(env, cb.id, "Добавлено в корзину");
    return showCart(env, chatId, userId);
  }
  if (data.startsWith("qty:")) {
    const [, amountRaw, deltaRaw] = data.split(":");
    const amount = Number(amountRaw), delta = Number(deltaRaw);
    const cart = await getCart(env, userId);
    const item = cart.find(x => x.amount === amount);
    if (item) item.quantity += delta;
    await saveCart(env, userId, cart.filter(x => x.quantity > 0 && x.quantity <= 10));
    return showCart(env, chatId, userId);
  }
  if (data === "clearcart") { await saveCart(env, userId, []); return showCart(env, chatId, userId); }
  if (data === "checkout") {
    const cart = await getCart(env, userId);
    if (!cart.length) return showCart(env, chatId, userId);
    const total = cart.reduce((s, x) => s + x.amount * x.quantity, 0);
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO demo_orders (id, items_json, total_gold, status, telegram_user_id) VALUES (?, ?, ?, 'demo', ?)")
      .bind(id, JSON.stringify(cart), total, String(userId)).run();
    await saveCart(env, userId, []);
    return tg(env, "sendMessage", { chat_id: chatId, text: "✅ Демо-заявка создана!\n\nНомер: #" + id.slice(0, 8) + "\nСостав: " + cart.map(x => x.amount + " Gold × " + x.quantity).join(", ") + "\nИтого: " + total + " Gold\n\nЗаявка сохранена в базе данных. Это тестовая запись — оплата и выдача не производятся.", reply_markup: { inline_keyboard: [[{ text: "📦 Мои заявки", callback_data: "myorders" }], [{ text: "⬅️ Главное меню", callback_data: "home" }]] } });
  }
  if (data.startsWith("order:")) return showOrder(env, chatId, userId, data.slice(6));
  if (data.startsWith("set:")) {
    if (!env.TELEGRAM_ADMIN_ID || String(userId) !== String(env.TELEGRAM_ADMIN_ID)) return;
    const [, id, status] = data.split(":");
    if (!STATUSES.includes(status)) return;
    await env.DB.prepare("UPDATE demo_orders SET status = ? WHERE id = ?").bind(status, id).run();
    await answerCallback(env, cb.id, "Статус обновлён");
    return showOrder(env, chatId, userId, id);
  }
}
async function setupTelegram(env) {
  const base = "https://gold-market-api.ikoryabochkin.workers.dev/telegram/webhook";
  await tg(env, "setWebhook", { url: base, secret_token: env.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ["message", "callback_query"] });
  await tg(env, "setMyCommands", { commands: [
    { command: "start", description: "Главное меню" },
    { command: "catalog", description: "Открыть каталог" },
    { command: "cart", description: "Открыть корзину" },
    { command: "orders", description: "Мои заявки" },
    { command: "admin", description: "Админ-панель (владелец)" },
    { command: "id", description: "Показать мой Telegram ID" }
  ] });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      try { await env.DB.prepare("SELECT 1").first(); return json({ ok: true, service: "GOLD MARKET Telegram bot", database: "connected", mini_app: false }); }
      catch { return json({ ok: false, error: "database_unavailable" }, 503); }
    }
    if (url.pathname === "/telegram/setup" && request.method === "GET") {
      if (!env.BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) return json({ error: "missing_bot_secrets" }, 503);
      try { await setupTelegram(env); return json({ ok: true, bot: BOT_USERNAME, mini_app: false }); }
      catch { return json({ error: "telegram_setup_failed" }, 502); }
    }
    if (url.pathname === "/telegram/webhook" && request.method === "POST") {
      if (!env.BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET || request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.TELEGRAM_WEBHOOK_SECRET) return json({ error: "unauthorized" }, 401);
      let update;
      try { update = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
      if (update.callback_query) {
        try { await handleCallback(env, update.callback_query); } catch {}
        return json({ ok: true });
      }
      const m = update.message;
      if (m?.chat?.id) {
        const chatId = m.chat.id, userId = m.from?.id;
        const text = String(m.text || "").trim();
        if (text === "/id") {
          await tg(env, "sendMessage", { chat_id: chatId, text: "Твой Telegram ID: " + userId + "\n\nЧтобы включить админ-доступ, добавь этот номер в Cloudflare Worker Secrets как TELEGRAM_ADMIN_ID." });
        } else if (text.startsWith("/start") || text === "/menu") await sendHome(env, chatId, userId);
        else if (text === "/catalog") await showCatalog(env, chatId);
        else if (text === "/cart") await showCart(env, chatId, userId);
        else if (text === "/orders") await showMyOrders(env, chatId, userId);
        else if (text === "/admin") await showAdmin(env, chatId, userId);
        else await sendHome(env, chatId, userId);
      }
      return json({ ok: true });
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response("<!doctype html><html lang='ru'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>GOLD MARKET</title><body style='margin:0;background:#101114;color:#f3e8cf;font:16px Arial;display:grid;min-height:100vh;place-items:center;text-align:center'><main><h1>GOLD MARKET</h1><p>Бот работает прямо в Telegram. Mini App отключён.</p><p><a style='color:#e8bd62' href='" + BOT_URL + "'>Открыть Telegram-бота</a></p></main></body></html>", { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    return json({ error: "not_found" }, 404);
  }
};