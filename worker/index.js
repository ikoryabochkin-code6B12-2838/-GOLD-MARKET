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
    [{ text: "💳 Пополнение Steam", callback_data: "steam" }],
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
    text: "✨ GOLD MARKET\nПривет! Здесь можно посмотреть каталог Gold, добавить пакет в корзину и отправить заявку. После отправки мы свяжемся с тобой в Telegram.",
    reply_markup: homeKeyboard(isAdmin)
  });
}
async function showCatalog(env, chatId, userId) {
  const keyboard = [
    [{ text: "🧮 Указать количество", callback_data: "calc" }],
    ...PACKAGES.map(p => [{ text: "➕ " + p.title, callback_data: "add:" + p.amount }]),
    [{ text: "🧺 Корзина", callback_data: "cart" }, { text: "⬅️ Меню", callback_data: "home" }]
  ];
  return ui(env, chatId, userId, { text: "🛍 КАТАЛОГ GOLD\nУкажи, сколько Gold тебе требуется (от 50 до 1 000 000). После ввода бот автоматически создаст заявку и добавит твой Telegram username.", reply_markup: { inline_keyboard: keyboard } });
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
    const parsed = JSON.parse(o.items_json || "[]");
    const steam = parsed.find(x => x.type === "steam_topup");
    const items = steam ? ("Steam · " + steam.amount + " (" + steam.region + ")") : parsed.map(x => x.amount + " Gold × " + x.quantity).join(", ");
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
    const parsed = JSON.parse(o.items_json || "[]");
    const steam = parsed.find(x => x.type === "steam_topup");
    const itemText = steam ? ("Steam " + steam.amount + " " + steam.region) : parsed.map(x => x.amount + "×" + x.quantity).join(", ");
    keyboard.push([{ text: "#" + o.id.slice(0, 8) + " · " + itemText + " · " + (o.telegram_username ? "@" + o.telegram_username : "без username"), callback_data: "order:" + o.id }]);
  }
  keyboard.push([{ text: "🔄 Обновить", callback_data: "admin" }, { text: "⬅️ Меню", callback_data: "home" }]);
  return tg(env, "sendMessage", { chat_id: chatId, text: "🔐 АДМИН-ПАНЕЛЬ\nПоследние 10 заявок. Нажми на заявку, чтобы открыть детали и изменить статус.\nВсего: " + (await env.DB.prepare("SELECT COUNT(*) AS n FROM demo_orders").first()).n, reply_markup: { inline_keyboard: keyboard } });
}
async function showOrder(env, chatId, userId, id) {
  if (!env.TELEGRAM_ADMIN_ID || String(userId) !== String(env.TELEGRAM_ADMIN_ID)) return;
  const o = await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at, telegram_username, telegram_user_id FROM demo_orders WHERE id = ?").bind(id).first();
  if (!o) return ui(env, chatId, userId, { text: "Заявка не найдена." });
  const parsedItems = JSON.parse(o.items_json || "[]");
  const steam = parsedItems.find(x => x.type === "steam_topup");
  const items = steam ? ("Пополнение Steam\\nРегион: " + steam.region + "\\nСумма: " + steam.amount + " (валюта региона)") : parsedItems.map(x => x.amount + " Gold × " + x.quantity).join("\\n");
  const keyboard = [
    ...(steam?.profile_url ? [[{ text: "🎮 Steam-профиль", url: steam.profile_url }]] : []),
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
  if (data === "steam") {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS steam_drafts (telegram_user_id TEXT PRIMARY KEY, region TEXT, amount REAL, stage TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
    await env.DB.prepare("INSERT INTO steam_drafts (telegram_user_id, stage, updated_at) VALUES (?, 'region', CURRENT_TIMESTAMP) ON CONFLICT(telegram_user_id) DO UPDATE SET region=NULL, amount=NULL, stage='region', updated_at=CURRENT_TIMESTAMP").bind(String(userId)).run();
    await env.DB.prepare("INSERT INTO bot_sessions (telegram_user_id, action) VALUES (?, 'steam_region') ON CONFLICT(telegram_user_id) DO UPDATE SET action='steam_region', updated_at=CURRENT_TIMESTAMP").bind(String(userId)).run();
    return tg(env, "sendMessage", { chat_id: chatId, text: "💳 ПОПОЛНЕНИЕ STEAM\\nУкажи регион магазина Steam (например, Finland / EUR). Не отправляй пароль, коды или данные карты.", reply_markup: { force_reply: true, input_field_placeholder: "Регион Steam" } });
  }
  if (data === "cart") return showCart(env, chatId, userId);
  if (data === "myorders") return showMyOrders(env, chatId, userId);
  if (data === "about") return ui(env, chatId, userId, { text: "GOLD MARKET — Telegram-каталог. Здесь можно выбрать пакет Gold и отправить заявку. Заявки обрабатываются вручную через Telegram.", reply_markup: { inline_keyboard: [[{ text: "⬅️ Меню", callback_data: "home" }]] } });
  if (data === "calc") {
    await env.DB.prepare("INSERT INTO bot_sessions (telegram_user_id, action) VALUES (?, 'calculate_gold') ON CONFLICT(telegram_user_id) DO UPDATE SET action='calculate_gold', updated_at=CURRENT_TIMESTAMP").bind(String(userId)).run();
    return tg(env, "sendMessage", { chat_id: chatId, text: "Сколько Gold тебе требуется? Введи целое число от 50 до 1 000 000. После этого бот автоматически добавит твой Telegram username к заявке.", reply_markup: { force_reply: true, input_field_placeholder: "Количество Gold" } });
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

const ADMIN_LOGIN_HTML = (error = false) => "<!doctype html><html lang='ru'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>GOLD MARKET · Admin</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#10110f;color:#f3f5ee;font:15px system-ui;padding:20px}main{width:min(100%,390px);padding:30px;border:1px solid #30352b;border-radius:22px;background:#191d17}small{color:#c5ff50;letter-spacing:.15em;font-weight:800}h1{margin:12px 0 8px}p{color:#aeb7a4;line-height:1.5}input,button{width:100%;padding:14px;border-radius:12px;font:inherit}input{margin:14px 0;background:#10130f;color:white;border:1px solid #394132}button{border:0;background:#c5ff50;color:#15190e;font-weight:800;cursor:pointer}.err{color:#ff9c8f;min-height:20px}</style><main><small>GOLD MARKET</small><h1>Админ-панель</h1><p>Введи пароль администратора.</p><form method='post' action='/admin/login'><input type='password' name='password' placeholder='Пароль' autocomplete='current-password' required><div class='err'>" + (error ? "Неверный пароль." : "") + "</div><button>Войти</button></form></main></html>";
const ADMIN_APP_HTML = "<!doctype html>\n<html lang=\"ru\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"theme-color\" content=\"#10130f\"><title>GOLD MARKET — Admin</title>\n<style>\n:root{color-scheme:dark;--bg:#0d100c;--panel:#151a13;--panel2:#1b2118;--line:#2b3525;--muted:#9ba891;--text:#f1f5e9;--lime:#c5ff50;--red:#ff9185;--blue:#91d9c5}\n*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 20% -10%,#29351b 0,transparent 38%),var(--bg);color:var(--text);font:14px Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif}button,input,select,textarea{font:inherit}button{cursor:pointer;color:inherit}.shell{min-height:100vh}.sidebar{position:fixed;inset:0 auto 0 0;width:244px;padding:25px 17px;background:#11160f;border-right:1px solid var(--line);display:flex;flex-direction:column;z-index:5}.logo{padding:5px 10px 28px;font-size:17px;font-weight:900;letter-spacing:.08em}.logo i{font-style:normal;color:var(--lime)}.eyebrow{color:#718066;font-size:10px;font-weight:800;letter-spacing:.17em;padding:0 11px 9px}.nav{display:grid;gap:5px}.nav button{border:0;background:transparent;text-align:left;padding:12px;border-radius:11px;color:#aab49f}.nav button.active,.nav button:hover{background:#222b1b;color:var(--lime)}.nav button span{display:inline-block;width:25px}.side-bottom{margin-top:auto;border-top:1px solid var(--line);padding:16px 9px 0;color:var(--muted);font-size:12px;line-height:1.6}.side-bottom b{color:var(--lime)}.main{margin-left:244px;padding:0 34px 50px;max-width:1600px}.topbar{height:76px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);margin-bottom:30px}.crumb{color:var(--muted);font-size:12px}.top-actions{display:flex;align-items:center;gap:10px}.avatar{width:34px;height:34px;border-radius:11px;background:#29351e;color:var(--lime);display:grid;place-items:center;font-weight:900}.btn{border:1px solid #3a4630;background:#20281b;padding:10px 13px;border-radius:10px;transition:.15s}.btn:hover{border-color:#7b9a4c;background:#283321}.btn.primary{background:var(--lime);color:#151b0e;border-color:var(--lime);font-weight:850}.btn.ghost{background:transparent}.btn.danger{color:#ffaaa0;border-color:#57322d;background:#281b19}.btn:disabled{opacity:.5;cursor:not-allowed}.heading{display:flex;justify-content:space-between;align-items:end;gap:15px;margin-bottom:23px}.heading h1{font-size:29px;letter-spacing:-.04em;margin:0 0 6px}.sub{color:var(--muted)}.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-bottom:24px}.stat{background:linear-gradient(145deg,#1a2116,#141912);border:1px solid var(--line);border-radius:15px;padding:17px 18px;min-height:105px}.stat-top{display:flex;justify-content:space-between;color:var(--muted);font-size:12px}.stat strong{display:block;font-size:27px;letter-spacing:-.04em;margin-top:11px}.stat .accent{color:var(--lime)}.toolbar{display:flex;align-items:center;gap:9px;margin-bottom:14px;flex-wrap:wrap}.search{position:relative;flex:1;min-width:210px}.search input{width:100%;background:var(--panel);border:1px solid var(--line);border-radius:11px;padding:12px 14px 12px 38px;color:var(--text);outline:none}.search:before{content:'⌕';position:absolute;left:14px;top:7px;color:var(--muted);font-size:23px}.search input:focus,select:focus,textarea:focus{border-color:#8bab4c;outline:none}.toolbar select{background:var(--panel);color:var(--text);border:1px solid var(--line);padding:12px;border-radius:11px}.content{display:grid;grid-template-columns:minmax(330px,.92fr) minmax(390px,1.08fr);gap:15px;align-items:start}.panel{background:var(--panel);border:1px solid var(--line);border-radius:16px;overflow:hidden}.panel-head{padding:16px 18px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center}.panel-head h2{font-size:14px;margin:0}.counter{font-size:11px;color:var(--muted)}.list{max-height:calc(100vh - 420px);min-height:260px;overflow:auto}.order{display:block;width:100%;text-align:left;background:transparent;border:0;border-bottom:1px solid #242d20;padding:15px 17px}.order:hover{background:#1b2417}.order.selected{background:#222c1b;box-shadow:inset 3px 0 var(--lime)}.order-row{display:flex;justify-content:space-between;gap:10px;align-items:center}.order-id{font-weight:800;font-size:13px}.order-gold{font-weight:800;color:#e7f7d0}.order-meta{color:var(--muted);font-size:11px;margin:7px 0 9px}.tag{display:inline-flex;align-items:center;gap:5px;border-radius:30px;padding:4px 8px;font-size:10px;font-weight:750;background:#2b3523;color:#d6f2a7}.tag.reviewed{background:#1c3831;color:#9de0c9}.tag.cancelled{background:#402522;color:#ffb2a6}.tag:before{content:'';width:5px;height:5px;border-radius:50%;background:currentColor}.list-foot{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;color:var(--muted);font-size:11px}.detail{min-height:400px}.detail-empty{padding:65px 25px;text-align:center;color:var(--muted)}.detail-top{padding:20px;border-bottom:1px solid var(--line)}.detail-topline{display:flex;justify-content:space-between;gap:10px;align-items:center}.detail-top h2{font-size:19px;margin:0;overflow-wrap:anywhere}.detail-date{color:var(--muted);font-size:11px;margin-top:8px}.detail-body{padding:19px}.section-label{font-size:10px;font-weight:850;letter-spacing:.13em;color:#859478;margin:4px 0 12px}.info-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.info{background:#1b2118;border:1px solid #293224;border-radius:11px;padding:12px}.info small{display:block;color:var(--muted);font-size:10px;margin-bottom:6px}.info b{font-size:14px;overflow-wrap:anywhere}.items{margin:17px 0 22px;border:1px solid var(--line);border-radius:12px;overflow:hidden}.item{display:flex;justify-content:space-between;padding:11px 13px;border-bottom:1px solid var(--line)}.item:last-child{border:0}.item span{color:var(--muted)}.contact{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px;background:#1b2118;border:1px solid #293224;border-radius:12px}.contact a{color:var(--lime);text-decoration:none;font-weight:800}.status-actions{display:flex;gap:7px;flex-wrap:wrap;margin:15px 0 23px}.status-actions .btn{font-size:11px;padding:8px 10px}.status-actions .active{border-color:var(--lime);color:var(--lime)}.notes{border-top:1px solid var(--line);padding-top:18px;margin-top:19px}.notes textarea{width:100%;min-height:76px;resize:vertical;background:#10150f;border:1px solid var(--line);border-radius:10px;color:var(--text);padding:11px;outline:none}.note-row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:8px}.note-list{display:grid;gap:8px;margin-top:12px}.note{padding:10px 12px;border-radius:10px;background:#1b2118;color:#d3ddca;white-space:pre-wrap;overflow-wrap:anywhere}.note small{display:block;color:var(--muted);margin-bottom:5px}.empty{padding:30px 18px;text-align:center;color:var(--muted)}.notice{min-height:18px;color:var(--lime);font-size:12px;margin:0 0 10px}.mobile-menu{display:none}.hidden{display:none!important}\n@media(max-width:1120px){.content{grid-template-columns:1fr}.list{max-height:420px}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}}\n@media(max-width:760px){.sidebar{width:100%;height:58px;inset:0 0 auto;position:sticky;padding:0 15px;flex-direction:row;align-items:center;border-right:0;border-bottom:1px solid var(--line)}.logo{padding:0;font-size:15px}.sidebar .eyebrow,.sidebar .nav,.side-bottom{display:none}.main{margin:0;padding:0 14px 35px}.topbar{height:57px;margin-bottom:22px}.mobile-menu{display:block}.heading{align-items:start;flex-direction:column}.heading h1{font-size:25px}.stats{gap:8px}.stat{padding:13px;min-height:88px}.stat strong{font-size:23px}.toolbar{gap:7px}.search{flex-basis:100%}.toolbar select{flex:1;min-width:0}.content{grid-template-columns:minmax(0,1fr)}.detail{min-height:0}.info-grid{grid-template-columns:1fr 1fr}.detail-top,.detail-body{padding:15px}.list{max-height:360px}.top-actions .btn{padding:8px 10px}}\n</style></head><body><div class=\"shell\">\n<aside class=\"sidebar\"><div class=\"logo\">GOLD <i>MARKET</i></div><div class=\"eyebrow\">WORKSPACE</div><nav class=\"nav\"><button class=\"active\" data-kind=\"all\"><span>▦</span>Все заявки</button><button data-kind=\"gold\"><span>🎮</span>Standoff 2</button><button data-kind=\"steam\"><span>💳</span>Steam</button></nav><div class=\"side-bottom\">Панель обращений<br><b>Защищённая сессия</b></div></aside>\n<main class=\"main\"><div class=\"topbar\"><div class=\"crumb\">GOLD MARKET <span style=\"color:#64705a\"> / </span> Администрирование</div><div class=\"top-actions\"><button class=\"btn ghost\" id=\"refresh\">↻ Обновить</button><div class=\"avatar\">GM</div><form method=\"post\" action=\"/admin/logout\"><button class=\"btn\">Выйти</button></form></div></div>\n<div class=\"heading\"><div><h1>Обзор обращений</h1><div class=\"sub\">Все заявки в одном месте. Выбирай обращение, чтобы посмотреть детали.</div></div></div>\n<section class=\"stats\"><div class=\"stat\"><div class=\"stat-top\">Всего заявок <span>◫</span></div><strong id=\"statTotal\">—</strong></div><div class=\"stat\"><div class=\"stat-top\">Новые <span>●</span></div><strong class=\"accent\" id=\"statNew\">—</strong></div><div class=\"stat\"><div class=\"stat-top\">Проверены <span>✓</span></div><strong id=\"statReviewed\">—</strong></div><div class=\"stat\"><div class=\"stat-top\">Отменены <span>—</span></div><strong id=\"statCancelled\">—</strong></div></section>\n<div class=\"toolbar\"><label class=\"search\"><input id=\"search\" type=\"search\" placeholder=\"Поиск по номеру, Telegram или Gold…\" autocomplete=\"off\"></label><select id=\"filter\"><option value=\"all\">Все статусы</option><option value=\"demo\">Новые</option><option value=\"reviewed\">Проверены</option><option value=\"cancelled\">Отменены</option></select><select id=\"sort\"><option value=\"newest\">Сначала новые</option><option value=\"oldest\">Сначала старые</option><option value=\"gold_desc\">Больше Gold</option><option value=\"gold_asc\">Меньше Gold</option></select></div>\n<div id=\"notice\" class=\"notice\" role=\"status\"></div>\n<div class=\"content\"><section class=\"panel\"><div class=\"panel-head\"><h2>Список заявок</h2><span class=\"counter\" id=\"listCount\">—</span></div><div class=\"list\" id=\"orders\"><div class=\"empty\">Загружаем заявки…</div></div><div class=\"list-foot\"><span id=\"pageInfo\">Страница 1</span><div><button class=\"btn\" id=\"prev\">←</button> <button class=\"btn\" id=\"next\">→</button></div></div></section>\n<section class=\"panel detail\" id=\"detail\"><div class=\"detail-empty\">Выбери заявку слева — здесь появятся подробности.</div></section></div></main></div>\n<script>\nconst $=id=>document.getElementById(id),labels={demo:\"Новая\",reviewed:\"Проверена\",cancelled:\"Отменена\"};let rows=[],selected=null,page=1,pages=1,stats={},kind=\"all\";\nfunction node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}\nfunction date(v){if(!v)return \"Дата не указана\";const d=new Date(v.replace(\" \",\"T\")+\"Z\");return isNaN(d)?v:d.toLocaleString(\"ru-RU\",{dateStyle:\"medium\",timeStyle:\"short\"})}\nfunction fmt(v){return Number(v||0).toLocaleString(\"ru-RU\")}\nfunction notice(t){$(\"notice\").textContent=t||\"\"}\nfunction params(){const p=new URLSearchParams({page:String(page),sort:$(\"sort\").value,status:$(\"filter\").value,q:$(\"search\").value.trim(),kind});return p}\nasync function load(keep=true){notice(\"\");if(!keep)page=1;const r=await fetch(\"/admin/api/orders?\"+params(),{cache:\"no-store\"});if(r.status===401){location.href=\"/admin\";return}if(!r.ok){notice(\"Не удалось загрузить данные. Обнови страницу.\");return}const d=await r.json();rows=d.orders||[];pages=d.pages||1;page=d.page||1;stats=d.stats||{};$(\"statTotal\").textContent=fmt(stats.total);$(\"statNew\").textContent=fmt(stats.demo);$(\"statReviewed\").textContent=fmt(stats.reviewed);$(\"statCancelled\").textContent=fmt(stats.cancelled);$(\"listCount\").textContent=fmt(d.filtered)+\" записей\";$(\"pageInfo\").textContent=\"Страница \"+page+\" из \"+pages;$(\"prev\").disabled=page<=1;$(\"next\").disabled=page>=pages;if(!rows.some(x=>x.id===selected))selected=rows[0]?.id||null;drawList();if(selected)await loadDetail(selected);else drawEmpty()}\nfunction drawList(){const root=$(\"orders\");root.replaceChildren();if(!rows.length){root.append(node(\"div\",\"empty\",\"Ничего не найдено. Попробуй изменить поиск или фильтр.\"));return}rows.forEach(o=>{const b=node(\"button\",\"order\"+(selected===o.id?\" selected\":\"\"));b.type=\"button\";const top=node(\"div\",\"order-row\");top.append(node(\"span\",\"order-id\",\"#\"+o.id.slice(0,8)),node(\"span\",\"order-gold\",fmt(o.total_gold)+\" Gold\"));b.append(top,node(\"div\",\"order-meta\",(o.telegram_username?\"@\"+o.telegram_username:\"Без Telegram username\")+\" · \"+date(o.created_at)));b.append(node(\"span\",\"tag \"+o.status,labels[o.status]||o.status));b.addEventListener(\"click\",()=>{selected=o.id;drawList();loadDetail(o.id)});root.append(b)})}\nfunction drawEmpty(){$(\"detail\").innerHTML='<div class=\"detail-empty\">По этому запросу заявок нет.</div>'}\nasync function loadDetail(id){const r=await fetch(\"/admin/api/orders/\"+encodeURIComponent(id),{cache:\"no-store\"});if(r.status===401){location.href=\"/admin\";return}if(!r.ok){notice(\"Не удалось открыть заявку.\");return}const d=await r.json();drawDetail(d.order,d.notes||[])}\nfunction drawDetail(o,notes){const root=$(\"detail\");root.replaceChildren();const head=node(\"div\",\"detail-top\"),line=node(\"div\",\"detail-topline\");line.append(node(\"h2\",\"\",\"Заявка #\"+o.id));line.append(node(\"span\",\"tag \"+o.status,labels[o.status]||o.status));head.append(line,node(\"div\",\"detail-date\",date(o.created_at)));root.append(head);\nconst body=node(\"div\",\"detail-body\");let steamMeta=null;try{steamMeta=JSON.parse(o.items_json||\"[]\").find(x=>x.type===\"steam_topup\")}catch{}if(steamMeta){const sm=node(\"div\",\"contact\");sm.append(node(\"div\",\"section-label\",\"ПОПОЛНЕНИЕ STEAM\"),node(\"div\",\"\",\"Регион: \"+steamMeta.region+\" · Сумма: \"+steamMeta.amount));const sa=node(\"a\",\"\",\"Открыть Steam-профиль ↗\");sa.href=steamMeta.profile_url;sa.target=\"_blank\";sa.rel=\"noopener noreferrer\";sm.append(sa);body.append(sm)}body.append(node(\"div\",\"section-label\",\"ОБЩАЯ ИНФОРМАЦИЯ\"));const grid=node(\"div\",\"info-grid\");[[\"Количество Gold\",fmt(o.total_gold)+\" Gold\"],[\"Telegram ID\",o.telegram_user_id||\"Не указан\"],[\"Username\",o.telegram_username?\"@\"+o.telegram_username:\"Не указан\"],[\"Статус\",labels[o.status]||o.status]].forEach(([a,b])=>{const x=node(\"div\",\"info\");x.append(node(\"small\",\"\",a),node(\"b\",\"\",b));grid.append(x)});body.append(grid);\nbody.append(node(\"div\",\"section-label\",\"\",\"\"));const section=node(\"div\",\"section-label\",\"СОСТАВ ЗАЯВКИ\");body.append(section);const items=node(\"div\",\"items\");let arr=[];try{arr=JSON.parse(o.items_json||\"[]\")}catch{}if(arr.length){arr.forEach(x=>{const it=node(\"div\",\"item\");if(x.type===\"steam_topup\"){it.append(node(\"b\",\"\",\"Пополнение Steam\"),node(\"span\",\"\",\"Регион: \"+x.region+\" · Сумма: \"+x.amount));const a=node(\"a\",\"\",\"Открыть Steam-профиль ↗\");a.href=x.profile_url;a.target=\"_blank\";a.rel=\"noopener noreferrer\";it.append(a)}else it.append(node(\"b\",\"\",fmt(x.amount)+\" Gold\"),node(\"span\",\"\",\"Количество: \"+fmt(x.quantity)));items.append(it)})}else items.append(node(\"div\",\"item\",\"\",\"Состав не указан\"));body.append(items);\nconst contact=node(\"div\",\"contact\");const c=node(\"div\");c.append(node(\"small\",\"muted\",\"TELEGRAM КОНТАКТ\"),node(\"div\",\"\",o.telegram_username?\"@\"+o.telegram_username:\"Username не указан\"));contact.append(c);if(o.telegram_username&&/^[A-Za-z0-9_]{5,32}$/.test(o.telegram_username)){const a=node(\"a\",\"\",\"Открыть профиль ↗\");a.href=\"https://t.me/\"+o.telegram_username;a.target=\"_blank\";a.rel=\"noopener noreferrer\";contact.append(a)}body.append(contact);\nbody.append(node(\"div\",\"section-label\",\"ИЗМЕНИТЬ СТАТУС\"));const actions=node(\"div\",\"status-actions\");[[\"demo\",\"Новая\"],[\"reviewed\",\"Проверена\"],[\"cancelled\",\"Отменена\"]].forEach(([st,label])=>{const b=node(\"button\",\"btn\"+(o.status===st?\" active\":\"\"),label);b.type=\"button\";b.disabled=o.status===st;b.addEventListener(\"click\",()=>updateStatus(o.id,st));actions.append(b)});body.append(actions);\nconst notesBox=node(\"div\",\"notes\");notesBox.append(node(\"div\",\"section-label\",\"ВНУТРЕННЯЯ ЗАМЕТКА\"));const area=node(\"textarea\");area.id=\"noteText\";area.maxLength=1000;area.placeholder=\"Добавь заметку для себя…\";notesBox.append(area);const nr=node(\"div\",\"note-row\");nr.append(node(\"span\",\"counter\",\"До 1000 символов\"));const save=node(\"button\",\"btn primary\",\"Сохранить заметку\");save.type=\"button\";save.addEventListener(\"click\",()=>saveNote(o.id));nr.append(save);notesBox.append(nr);const noteList=node(\"div\",\"note-list\");notes.forEach(n=>{const x=node(\"div\",\"note\");x.append(node(\"small\",\"\",date(n.created_at)),document.createTextNode(n.body));noteList.append(x)});if(!notes.length)noteList.append(node(\"div\",\"counter\",\"Заметок пока нет.\"));notesBox.append(noteList);body.append(notesBox);root.append(body)}\nasync function updateStatus(id,status){const r=await fetch(\"/admin/api/orders/\"+encodeURIComponent(id)+\"/status\",{method:\"POST\",headers:{\"content-type\":\"application/json\"},body:JSON.stringify({status})});if(!r.ok){notice(\"Не удалось изменить статус.\");return}notice(\"Статус обновлён.\");await load()}\nasync function saveNote(id){const area=$(\"noteText\"),body=area.value.trim();if(!body){notice(\"Сначала введи текст заметки.\");return}const r=await fetch(\"/admin/api/orders/\"+encodeURIComponent(id)+\"/notes\",{method:\"POST\",headers:{\"content-type\":\"application/json\"},body:JSON.stringify({body})});if(!r.ok){notice(\"Не удалось сохранить заметку.\");return}notice(\"Заметка сохранена.\");await loadDetail(id)}\ndocument.querySelectorAll(\"[data-kind]\").forEach(b=>b.addEventListener(\"click\",()=>{kind=b.dataset.kind;document.querySelectorAll(\"[data-kind]\").forEach(x=>x.classList.toggle(\"active\",x===b));selected=null;load(false)}));\nlet timer; $(\"search\").addEventListener(\"input\",()=>{clearTimeout(timer);timer=setTimeout(()=>load(false),250)});$(\"filter\").addEventListener(\"change\",()=>load(false));$(\"sort\").addEventListener(\"change\",()=>load(false));$(\"refresh\").addEventListener(\"click\",()=>load());$(\"prev\").addEventListener(\"click\",()=>{if(page>1){page--;load()}});$(\"next\").addEventListener(\"click\",()=>{if(page<pages){page++;load()}});load();\n</script></body></html>";
function b64url(bytes){let x="";for(const b of bytes)x+=String.fromCharCode(b);return btoa(x).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
async function hmac(value,secret){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return b64url(new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(value))))}
function same(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0}
async function adminSessionValid(request,env){if(!env.ADMIN_SESSION_SECRET)return false;const c=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("gm_admin="))?.slice(9);if(!c)return false;const [ts,sig]=c.split("."),n=Number(ts),now=Math.floor(Date.now()/1000);if(!Number.isSafeInteger(n)||n>now+60||now-n>43200||!sig)return false;return same(sig,await hmac("gold-market-admin:"+ts,env.ADMIN_SESSION_SECRET))}
async function adminPasswordValid(given,expected){const e=new TextEncoder(),[a,b]=await Promise.all([crypto.subtle.digest("SHA-256",e.encode(String(given))),crypto.subtle.digest("SHA-256",e.encode(String(expected)))]);return same(b64url(new Uint8Array(a)),b64url(new Uint8Array(b)))}
function adminRedirect(cookie){return new Response(null,{status:303,headers:{Location:"/admin","Cache-Control":"no-store",...(cookie?{"Set-Cookie":cookie}:{})}})}
async function adminApi(request,env,url){
 if(request.method==="POST"&&request.headers.get("Origin")!==url.origin)return json({error:"origin_forbidden"},403);
 if(!await adminSessionValid(request,env))return json({error:"unauthorized"},401);
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_order_notes (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_order_events (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, event_type TEXT NOT NULL, event_value TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 if(url.pathname==="/admin/api/orders"&&request.method==="GET"){
  const q=(url.searchParams.get("q")||"").trim().slice(0,80),status=url.searchParams.get("status")||"all",sort=url.searchParams.get("sort")||"newest",page=Math.max(1,Math.min(1000,Number(url.searchParams.get("page"))||1)),per=20;
  const where=[],args=[],kind=url.searchParams.get("kind")||"all";if(kind==="steam"){where.push("items_json LIKE ?");args.push('%"type":"steam_topup"%')}else if(kind==="gold"){where.push("items_json NOT LIKE ?");args.push('%"type":"steam_topup"%')}if(["demo","reviewed","cancelled"].includes(status)){where.push("status = ?");args.push(status)}
  if(q){where.push("(id LIKE ? OR telegram_username LIKE ? OR telegram_user_id LIKE ? OR CAST(total_gold AS TEXT) LIKE ?)");const like="%"+q+"%";args.push(like,like,like,like)}
  const clause=where.length?" WHERE "+where.join(" AND "):"",order=sort==="oldest"?"created_at ASC":sort==="gold_desc"?"total_gold DESC, created_at DESC":sort==="gold_asc"?"total_gold ASC, created_at DESC":"created_at DESC";
  const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM demo_orders"+clause).bind(...args).first(),filtered=count?.n||0,pages=Math.max(1,Math.ceil(filtered/per)),safePage=Math.min(page,pages),offset=(safePage-1)*per;
  const list=await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at, telegram_username, telegram_user_id FROM demo_orders"+clause+" ORDER BY "+order+" LIMIT ? OFFSET ?").bind(...args,per,offset).all();
  const stats=await env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status='demo' THEN 1 ELSE 0 END) AS demo, SUM(CASE WHEN status='reviewed' THEN 1 ELSE 0 END) AS reviewed, SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled FROM demo_orders").first();
  return json({orders:list.results||[],filtered,total:stats?.total||0,pages,page:safePage,stats:stats||{}});
 }
 const detail=url.pathname.match(/^\/admin\/api\/orders\/([0-9a-f-]+)$/i);
 if(detail&&request.method==="GET"){const o=await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at, telegram_username, telegram_user_id FROM demo_orders WHERE id = ?").bind(detail[1]).first();if(!o)return json({error:"not_found"},404);const notes=await env.DB.prepare("SELECT id, body, created_at FROM admin_order_notes WHERE order_id = ? ORDER BY created_at DESC LIMIT 50").bind(detail[1]).all();const events=await env.DB.prepare("SELECT event_type,event_value,created_at FROM admin_order_events WHERE order_id = ? ORDER BY created_at DESC LIMIT 30").bind(detail[1]).all();return json({order:o,notes:notes.results||[],events:events.results||[]})}
 const statusMatch=url.pathname.match(/^\/admin\/api\/orders\/([0-9a-f-]+)\/status$/i);
 if(statusMatch&&request.method==="POST"){let b;try{b=await request.json()}catch{return json({error:"invalid_json"},400)}if(!STATUSES.includes(b.status))return json({error:"invalid_status"},400);const id=statusMatch[1],old=await env.DB.prepare("SELECT status FROM demo_orders WHERE id = ?").bind(id).first();if(!old)return json({error:"not_found"},404);if(old.status!==b.status){await env.DB.prepare("UPDATE demo_orders SET status = ? WHERE id = ?").bind(b.status,id).run();await env.DB.prepare("INSERT INTO admin_order_events (id,order_id,event_type,event_value) VALUES (?,?,'status',?)").bind(crypto.randomUUID(),id,b.status).run()}return json({ok:true})}
 const noteMatch=url.pathname.match(/^\/admin\/api\/orders\/([0-9a-f-]+)\/notes$/i);
 if(noteMatch&&request.method==="POST"){let b;try{b=await request.json()}catch{return json({error:"invalid_json"},400)}const body=String(b.body||"").trim();if(!body||body.length>1000)return json({error:"invalid_note"},400);const id=noteMatch[1],exists=await env.DB.prepare("SELECT id FROM demo_orders WHERE id = ?").bind(id).first();if(!exists)return json({error:"not_found"},404);await env.DB.prepare("INSERT INTO admin_order_notes (id,order_id,body) VALUES (?,?,?)").bind(crypto.randomUUID(),id,body).run();return json({ok:true})}
 return json({error:"not_found"},404)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/admin" && request.method === "GET") {
      if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return new Response("Admin secrets are not configured.", {status:503});
      const ok = await adminSessionValid(request,env);
      return new Response(ok ? ADMIN_APP_HTML : ADMIN_LOGIN_HTML(url.searchParams.get("error")==="1"),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","content-security-policy":"default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}});
    }
    if (url.pathname === "/admin/login" && request.method === "POST") {
      if (request.headers.get("Origin") !== url.origin) return new Response(null,{status:403});
      if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return new Response("Admin secrets are not configured.",{status:503});
      let form;try{form=await request.formData()}catch{return adminRedirect()}
      if(!await adminPasswordValid(form.get("password")||"",env.ADMIN_PASSWORD))return new Response(null,{status:303,headers:{Location:"/admin?error=1","Cache-Control":"no-store"}});
      const ts=String(Math.floor(Date.now()/1000)),sig=await hmac("gold-market-admin:"+ts,env.ADMIN_SESSION_SECRET);
      return adminRedirect("gm_admin="+ts+"."+sig+"; Path=/admin; Max-Age=43200; HttpOnly; Secure; SameSite=Strict");
    }
    if (url.pathname === "/admin/logout" && request.method === "POST") { if (request.headers.get("Origin") !== url.origin) return new Response(null,{status:403}); return adminRedirect("gm_admin=; Path=/admin; Max-Age=0; HttpOnly; Secure; SameSite=Strict"); }
    if (url.pathname.startsWith("/admin/api/")) return adminApi(request,env,url);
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
        if (session?.action === "steam_region" && !text.startsWith("/")) {
          const region = text.trim().slice(0, 60);
          if (region.length < 2) await tg(env, "sendMessage", { chat_id: chatId, text: "Укажи регион Steam, например Finland / EUR." });
          else {
            await env.DB.prepare("UPDATE steam_drafts SET region = ?, stage = 'amount', updated_at = CURRENT_TIMESTAMP WHERE telegram_user_id = ?").bind(region, String(userId)).run();
            await env.DB.prepare("UPDATE bot_sessions SET action = 'steam_amount', updated_at = CURRENT_TIMESTAMP WHERE telegram_user_id = ?").bind(String(userId)).run();
            await tg(env, "sendMessage", { chat_id: chatId, text: "Введи желаемую сумму числом в валюте региона Steam, например 20.", reply_markup: { force_reply: true, input_field_placeholder: "Сумма" } });
          }
        } else if (session?.action === "steam_amount" && !text.startsWith("/")) {
          const amount = Number(text.replace(",", "."));
          if (!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(text.trim()) || !Number.isFinite(amount) || amount <= 0 || amount > 10000) await tg(env, "sendMessage", { chat_id: chatId, text: "Введи сумму числом от 0,01 до 10 000." });
          else {
            await env.DB.prepare("UPDATE steam_drafts SET amount = ?, stage = 'profile', updated_at = CURRENT_TIMESTAMP WHERE telegram_user_id = ?").bind(amount, String(userId)).run();
            await env.DB.prepare("UPDATE bot_sessions SET action = 'steam_profile', updated_at = CURRENT_TIMESTAMP WHERE telegram_user_id = ?").bind(String(userId)).run();
            await tg(env, "sendMessage", { chat_id: chatId, text: "Отправь ссылку на публичный профиль Steam (steamcommunity.com/id/... или /profiles/...). Пароль и коды не нужны.", reply_markup: { force_reply: true, input_field_placeholder: "Ссылка на профиль Steam" } });
          }
        } else if (session?.action === "steam_profile" && !text.startsWith("/")) {
          const profileUrl = text.trim();
          if (!/^https?:\/\/(?:www\.)?steamcommunity\.com\/(?:id|profiles)\/[A-Za-z0-9_-]+\/?$/i.test(profileUrl)) await tg(env, "sendMessage", { chat_id: chatId, text: "Нужна публичная ссылка вида https://steamcommunity.com/id/имя или https://steamcommunity.com/profiles/ID." });
          else {
            const draft = await env.DB.prepare("SELECT region, amount FROM steam_drafts WHERE telegram_user_id = ?").bind(String(userId)).first();
            if (!draft || !draft.region || !draft.amount) {
              await env.DB.prepare("DELETE FROM bot_sessions WHERE telegram_user_id = ?").bind(String(userId)).run();
              await tg(env, "sendMessage", { chat_id: chatId, text: "Не удалось восстановить заявку. Начни заново через меню Steam." });
            } else {
              const username = m.from?.username ? String(m.from.username).replace(/^@/, "") : "";
              const id = crypto.randomUUID();
              const items = [{ type: "steam_topup", region: draft.region, amount: draft.amount, profile_url: profileUrl }];
              await env.DB.prepare("INSERT INTO demo_orders (id, items_json, total_gold, status, telegram_user_id, telegram_username) VALUES (?, ?, 0, 'demo', ?, ?)").bind(id, JSON.stringify(items), String(userId), username || null).run();
              await env.DB.prepare("DELETE FROM steam_drafts WHERE telegram_user_id = ?").bind(String(userId)).run();
              await env.DB.prepare("DELETE FROM bot_sessions WHERE telegram_user_id = ?").bind(String(userId)).run();
              await tg(env, "sendMessage", { chat_id: chatId, text: "✅ Заявка Steam создана!\\nНомер: #" + id.slice(0, 8) + "\\nРегион: " + draft.region + "\\nСумма: " + draft.amount + " (валюта региона)\\nSteam-профиль: " + profileUrl + "\\nTelegram: " + (username ? "@" + username : "username не указан") + "\\nЭто только заявка для уточнения, пополнение автоматически не выполняется.", reply_markup: { inline_keyboard: [[{ text: "📦 Мои заявки", callback_data: "myorders" }], [{ text: "⬅️ Главное меню", callback_data: "home" }]] } });
            }
          }
        } else if (session?.action === "calculate_gold" && !text.startsWith("/")) {
          const amount = Number(text.replace(/[  ,_]/g, ""));
          await env.DB.prepare("DELETE FROM bot_sessions WHERE telegram_user_id = ?").bind(String(userId)).run();
          if (!Number.isSafeInteger(amount) || amount < 50 || amount > 1000000) {
            await tg(env, "sendMessage", { chat_id: chatId, text: "Введи целое число от 50 до 1 000 000 Gold." });
          } else {
            const username = m.from?.username ? String(m.from.username).replace(/^@/, "") : "";
            const id = crypto.randomUUID();
            const items = [{ amount, quantity: 1 }];
            await env.DB.prepare("INSERT INTO demo_orders (id, items_json, total_gold, status, telegram_user_id, telegram_username) VALUES (?, ?, ?, 'demo', ?, ?)")
              .bind(id, JSON.stringify(items), amount, String(userId), username || null).run();
            await tg(env, "sendMessage", { chat_id: chatId, text: "✅ Заявка создана!\\nНомер: #" + id.slice(0, 8) + "\\nКоличество: " + amount.toLocaleString("ru-RU") + " Gold\\nTelegram: " + (username ? "@" + username : "username не указан") + "\\nТвой Telegram ID сохранён. Мы сможем связаться с тобой по username, если он указан.", reply_markup: { inline_keyboard: [[{ text: "📦 Мои заявки", callback_data: "myorders" }], [{ text: "⬅️ Главное меню", callback_data: "home" }]] } });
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