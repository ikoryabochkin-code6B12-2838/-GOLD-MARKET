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

async function ui(env, chatId, userId, payload) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS bot_ui_messages (telegram_user_id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, message_id INTEGER NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
  const saved = await env.DB.prepare("SELECT chat_id, message_id FROM bot_ui_messages WHERE telegram_user_id = ?").bind(String(userId)).first();
  const targetChat = String(chatId);
  if (saved && String(saved.chat_id) === targetChat) {
    try {
      const edited = await tg(env, "editMessageText", { ...payload, chat_id: chatId, message_id: saved.message_id });
      return edited;
    } catch (e) {
      if (String(e.message || e).includes("message is not modified")) return;
    }
  }
  const sent = await tg(env, "sendMessage", { ...payload, chat_id: chatId });
  await env.DB.prepare("INSERT INTO bot_ui_messages (telegram_user_id, chat_id, message_id, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT(telegram_user_id) DO UPDATE SET chat_id=excluded.chat_id, message_id=excluded.message_id, updated_at=CURRENT_TIMESTAMP")
    .bind(String(userId), targetChat, sent.message_id).run();
  return sent;
}
async function rememberUi(env, chatId, userId, messageId) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS bot_ui_messages (telegram_user_id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, message_id INTEGER NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
  await env.DB.prepare("INSERT INTO bot_ui_messages (telegram_user_id, chat_id, message_id, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT(telegram_user_id) DO UPDATE SET chat_id=excluded.chat_id, message_id=excluded.message_id, updated_at=CURRENT_TIMESTAMP")
    .bind(String(userId), String(chatId), messageId).run();
}

async function sendHome(env, chatId, userId) {
  const isAdmin = String(userId) === String(env.TELEGRAM_ADMIN_ID || "");
  return ui(env, chatId, userId, {
    text: "✨ GOLD MARKET\\nПривет! Здесь можно посмотреть каталог Gold, добавить пакет в корзину и отправить заявку. После отправки мы свяжемся с тобой в Telegram.",
    reply_markup: homeKeyboard(isAdmin)
  });
}
async function showCatalog(env, chatId, userId) {
  const keyboard = [
    [{ text: "🧮 Своё количество", callback_data: "calc" }],
    ...PACKAGES.map(p => [{ text: "➕ " + p.title, callback_data: "add:" + p.amount }]),
    [{ text: "🧺 Корзина", callback_data: "cart" }, { text: "⬅️ Меню", callback_data: "home" }]
  ];
  return ui(env, chatId, userId, { text: "🛍 КАТАЛОГ GOLD\\n\\nМинимальное количество для расчёта — 50 Gold. Нажми «Своё количество» и введи нужное количество. Расчёт носит информационный характер.", reply_markup: { inline_keyboard: keyboard } });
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
  if (!cart.length) return ui(env, chatId, userId, { text: "🧺 Корзина пока пуста.", reply_markup: { inline_keyboard: [[{ text: "Открыть каталог", callback_data: "catalog" }], [{ text: "⬅️ Меню", callback_data: "home" }]] } });
  const total = cart.reduce((s, x) => s + x.amount * x.quantity, 0);
  const lines = cart.map(x => "• " + x.amount.toLocaleString("ru-RU") + " Gold × " + x.quantity).join("\n");
  const rows = cart.map(x => [
    { text: "−", callback_data: "qty:" + x.amount + ":-1" },
    { text: x.amount + " Gold · " + x.quantity, callback_data: "noop" },
    { text: "+", callback_data: "qty:" + x.amount + ":1" }
  ]);
  rows.push([{ text: "🗑 Очистить", callback_data: "clearcart" }]);
  rows.push([{ text: "✅ Отправить заявку", callback_data: "checkout" }]);
  rows.push([{ text: "⬅️ Меню", callback_data: "home" }]);
  return ui(env, chatId, userId, { text: "🧺 ТВОЯ КОРЗИНА\n" + lines + "\nИтого: " + total.toLocaleString("ru-RU") + " Gold\nКоличество Gold в заявке.", reply_markup: { inline_keyboard: rows } });
}
async function createDemoOrder(env, chatId, userId, username) {
  const cart = await getCart(env, userId);
  if (!cart.length) return showCart(env, chatId, userId);
  const total = cart.reduce((sum, x) => sum + x.amount * x.quantity, 0);
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO demo_orders (id, items_json, total_gold, status, telegram_user_id, telegram_username) VALUES (?, ?, ?, 'demo', ?, ?)")
    .bind(id, JSON.stringify(cart), total, String(userId), username || null).run();
  await saveCart(env, userId, []);
  await env.DB.prepare("DELETE FROM bot_sessions WHERE telegram_user_id = ?").bind(String(userId)).run();
  return tg(env, "sendMessage", { chat_id: chatId, text: "✅ Заявка создана!\nНомер: #" + id.slice(0, 8) + "\nКонтакт: " + (username ? "@" + username : "не указан") + "\nСостав: " + cart.map(x => x.amount + " Gold × " + x.quantity).join(", ") + "\nИтого: " + total + " Gold\nЗаявка сохранена. Мы свяжемся с тобой в Telegram для уточнения деталей.", reply_markup: { inline_keyboard: [[{ text: "📦 Мои заявки", callback_data: "myorders" }], [{ text: "⬅️ Главное меню", callback_data: "home" }]] } });
}
async function showMyOrders(env, chatId, userId) {
  const r = await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at FROM demo_orders WHERE telegram_user_id = ? ORDER BY created_at DESC LIMIT 10").bind(String(userId)).all();
  const orders = r.results || [];
  if (!orders.length) return ui(env, chatId, userId, { text: "📦 У тебя пока нет заявок.", reply_markup: { inline_keyboard: [[{ text: "Открыть каталог", callback_data: "catalog" }], [{ text: "⬅️ Меню", callback_data: "home" }]] } });
  const body = orders.map(o => {
    const items = JSON.parse(o.items_json || "[]").map(x => x.amount + " Gold × " + x.quantity).join(", ");
    return "• #" + o.id.slice(0, 8) + "\n  " + items + "\n  Статус: " + (STATUS_LABEL[o.status] || o.status) + "\n  " + o.created_at;
  }).join("\n");
  return tg(env, "sendMessage", { chat_id: chatId, text: "📦 ТВОИ ПОСЛЕДНИЕ ЗАЯВКИ\n" + body, reply_markup: { inline_keyboard: [[{ text: "⬅️ Меню", callback_data: "home" }]] } });
}
async function showAdmin(env, chatId, userId) {
  if (!env.TELEGRAM_ADMIN_ID || String(userId) !== String(env.TELEGRAM_ADMIN_ID)) {
    return ui(env, chatId, userId, { text: "⛔ Нет доступа. Админ-панель доступна только владельцу бота." });
  }
  const r = await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at, telegram_username FROM demo_orders ORDER BY created_at DESC LIMIT 10").all();
  const orders = r.results || [];
  if (!orders.length) return tg(env, "sendMessage", { chat_id: chatId, text: "🔐 Админ-панель\nЗаявок пока нет.", reply_markup: { inline_keyboard: [[{ text: "⬅️ Меню", callback_data: "home" }]] } });
  const keyboard = [];
  for (const o of orders) {
    const itemText = JSON.parse(o.items_json || "[]").map(x => x.amount + "×" + x.quantity).join(", ");
    keyboard.push([{ text: "#" + o.id.slice(0, 8) + " · " + itemText + " · " + (o.telegram_username ? "@" + o.telegram_username : "без username"), callback_data: "order:" + o.id }]);
  }
  keyboard.push([{ text: "🔄 Обновить", callback_data: "admin" }, { text: "⬅️ Меню", callback_data: "home" }]);
  return tg(env, "sendMessage", { chat_id: chatId, text: "🔐 АДМИН-ПАНЕЛЬ\nПоследние 10 заявок. Нажми на заявку, чтобы открыть детали и изменить статус.\nВсего: " + (await env.DB.prepare("SELECT COUNT(*) AS n FROM demo_orders").first()).n, reply_markup: { inline_keyboard: keyboard } });
}
async function showOrder(env, chatId, userId, id) {
  if (!env.TELEGRAM_ADMIN_ID || String(userId) !== String(env.TELEGRAM_ADMIN_ID)) return;
  const o = await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at, telegram_username, telegram_user_id FROM demo_orders WHERE id = ?").bind(id).first();
  if (!o) return ui(env, chatId, userId, { text: "Заявка не найдена." });
  const items = JSON.parse(o.items_json || "[]").map(x => x.amount + " Gold × " + x.quantity).join("\n");
  const keyboard = [
    ...(o.telegram_username ? [[{ text: "✉️ Написать @" + o.telegram_username, url: "https://t.me/" + encodeURIComponent(o.telegram_username) }]] : []),
    [{ text: "🆕 Новая", callback_data: "set:" + id + ":demo" }, { text: "✅ Проверена", callback_data: "set:" + id + ":reviewed" }],
    [{ text: "❌ Отменена", callback_data: "set:" + id + ":cancelled" }],
    [{ text: "⬅️ К заявкам", callback_data: "admin" }]
  ];
  return tg(env, "sendMessage", { chat_id: chatId, text: "ЗАЯВКА #" + id + "\n" + items + "\nИтого: " + o.total_gold + " Gold\nКонтакт: " + (o.telegram_username ? "@" + o.telegram_username : "username не указан") + "\nTelegram ID: " + (o.telegram_user_id || "старый заказ без ID") + "\nСтатус: " + (STATUS_LABEL[o.status] || o.status) + "\nДата: " + o.created_at, reply_markup: { inline_keyboard: keyboard } });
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
  if (data === "catalog") return showCatalog(env, chatId, userId);
  if (data === "cart") return showCart(env, chatId, userId);
  if (data === "myorders") return showMyOrders(env, chatId, userId);
  if (data === "about") return ui(env, chatId, userId, { text: "GOLD MARKET — Telegram-каталог. Здесь можно выбрать пакет Gold и отправить заявку. Заявки обрабатываются вручную через Telegram.", reply_markup: { inline_keyboard: [[{ text: "⬅️ Меню", callback_data: "home" }]] } });
  if (data === "calc") {
    await env.DB.prepare("INSERT INTO bot_sessions (telegram_user_id, action) VALUES (?, 'calculate_gold') ON CONFLICT(telegram_user_id) DO UPDATE SET action='calculate_gold', updated_at=CURRENT_TIMESTAMP").bind(String(userId)).run();
    return tg(env, "sendMessage", { chat_id: chatId, text: "Введи количество Gold (минимум 50). Например: 175", reply_markup: { force_reply: true, input_field_placeholder: "Количество Gold" } });
  }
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
    const username = cb.from?.username ? String(cb.from.username).replace(/^@/, "") : "";
    if (!username) {
      await env.DB.prepare("INSERT INTO bot_sessions (telegram_user_id, action) VALUES (?, 'checkout_username') ON CONFLICT(telegram_user_id) DO UPDATE SET action='checkout_username'").bind(String(userId)).run();
      return tg(env, "sendMessage", { chat_id: chatId, text: "Чтобы ты мог связаться с пользователем, укажи свой Telegram username (например, @myname). Не отправляй телефон, пароль или коды.", reply_markup: { force_reply: true, input_field_placeholder: "@username" } });
    }
    return createDemoOrder(env, chatId, userId, username);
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
        const session = await env.DB.prepare("SELECT action FROM bot_sessions WHERE telegram_user_id = ?").bind(String(userId)).first();
        if (session?.action === "calculate_gold" && !text.startsWith("/")) {
          const amount = Number(text.replace(/[  ,_]/g, ""));
          await env.DB.prepare("DELETE FROM bot_sessions WHERE telegram_user_id = ?").bind(String(userId)).run();
          if (!Number.isSafeInteger(amount) || amount < 50 || amount > 1000000) {
            await tg(env, "sendMessage", { chat_id: chatId, text: "Введи целое число от 50 до 1 000 000 Gold." });
          } else {
            const price = (amount * 0.6).toFixed(2).replace(/\\.00$/, "");
            await ui(env, chatId, userId, { text: "Расчётная сумма: " + price + " ₽\\nВопросы по расчёту: @durovn0thing", reply_markup: { inline_keyboard: [[{ text: "Профиль @durovn0thing", url: "https://t.me/durovn0thing" }]] } });
          }
        } else if (session?.action === "checkout_username" && !text.startsWith("/")) {
          const username = text.trim().replace(/^@/, "");
          if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) {
            await tg(env, "sendMessage", { chat_id: chatId, text: "Не похоже на Telegram username. Введи @username (5–32 символа, латинские буквы, цифры и подчёркивание)." });
          } else {
            await createDemoOrder(env, chatId, userId, username);
          }
        } else if (text === "/id") {
          await tg(env, "sendMessage", { chat_id: chatId, text: "Твой Telegram ID: " + userId + "\nЧтобы включить админ-доступ, добавь этот номер в Cloudflare Worker Secrets как TELEGRAM_ADMIN_ID." });
        } else if (text.startsWith("/start") || text === "/menu") await sendHome(env, chatId, userId);
        else if (text === "/catalog") await showCatalog(env, chatId, userId);
        else if (text === "/cart") await showCart(env, chatId, userId);
        else if (text === "/orders") await showMyOrders(env, chatId, userId);
        else if (text === "/admin") await showAdmin(env, chatId, userId);
        else await sendHome(env, chatId, userId);
      }
      return json({ ok: true });
    }
    return new Response(null, { status: 404 });
  }
};