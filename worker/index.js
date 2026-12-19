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
    text: "✨ GOLD MARKET\nПривет! Здесь можно посмотреть каталог Gold, добавить пакет в корзину и отправить заявку. После отправки мы свяжемся с тобой в Telegram.",
    reply_markup: homeKeyboard(isAdmin)
  });
}
async function showCatalog(env, chatId, userId) {
  const keyboard = [
    [{ text: "🧮 Своё количество", callback_data: "calc" }],
    ...PACKAGES.map(p => [{ text: "➕ " + p.title, callback_data: "add:" + p.amount }]),
    [{ text: "🧺 Корзина", callback_data: "cart" }, { text: "⬅️ Меню", callback_data: "home" }]
  ];
  return ui(env, chatId, userId, { text: "🛍 КАТАЛОГ GOLD\nМинимальное количество для расчёта — 50 Gold. Нажми «Своё количество» и введи нужное количество. Расчёт носит информационный характер.", reply_markup: { inline_keyboard: keyboard } });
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

const ADMIN_LOGIN_HTML = (error = false) => "<!doctype html><html lang='ru'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>GOLD MARKET · Admin</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#10110f;color:#f3f5ee;font:15px system-ui;padding:20px}main{width:min(100%,390px);padding:30px;border:1px solid #30352b;border-radius:22px;background:#191d17}small{color:#c5ff50;letter-spacing:.15em;font-weight:800}h1{margin:12px 0 8px}p{color:#aeb7a4;line-height:1.5}input,button{width:100%;padding:14px;border-radius:12px;font:inherit}input{margin:14px 0;background:#10130f;color:white;border:1px solid #394132}button{border:0;background:#c5ff50;color:#15190e;font-weight:800;cursor:pointer}.err{color:#ff9c8f;min-height:20px}</style><main><small>GOLD MARKET</small><h1>Админ-панель</h1><p>Введи пароль администратора.</p><form method='post' action='/admin/login'><input type='password' name='password' placeholder='Пароль' autocomplete='current-password' required><div class='err'>" + (error ? "Неверный пароль." : "") + "</div><button>Войти</button></form></main></html>";
const ADMIN_APP_HTML = "<!doctype html><html lang='ru'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>GOLD MARKET · Admin</title><style>*{box-sizing:border-box}body{margin:0;background:#10110f;color:#f1f4eb;font:14px system-ui}header{display:flex;justify-content:space-between;padding:18px max(20px,calc((100vw - 1100px)/2));background:#171b14;border-bottom:1px solid #30372a}.brand{font-weight:900;letter-spacing:.08em}.brand span{color:#c5ff50}button{cursor:pointer;border:1px solid #38402f;background:#20251c;color:#eaf0df;border-radius:10px;padding:10px 13px;font:inherit}main{max-width:1100px;margin:30px auto;padding:0 20px}h1{margin:0 0 6px}.muted{color:#a1ab96}.stats{display:flex;gap:10px;margin:20px 0}.stat,.panel{background:#191d17;border:1px solid #2c3425;border-radius:15px}.stat{padding:13px 18px}.stat b{display:block;font-size:22px;color:#c5ff50}.layout{display:grid;grid-template-columns:1fr 1fr;gap:15px}.panel{overflow:hidden}.panel h2{font-size:15px;margin:0;padding:16px;border-bottom:1px solid #2b3325}.order{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #2a3025;border-radius:0;background:transparent;padding:14px}.order:hover{background:#242b1e}.order strong{display:block;margin-bottom:5px}.tag{display:inline-block;padding:4px 8px;border-radius:20px;background:#303a27;color:#d7f8a0;font-size:11px}.detail{padding:18px;white-space:pre-line;line-height:1.6}.actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:16px}.primary{background:#c5ff50;color:#14180e;border:0;font-weight:800}.contact{color:#c5ff50}.empty{padding:22px;color:#a1ab96}#notice{color:#c5ff50;min-height:20px;margin:12px 0}@media(max-width:700px){.layout{grid-template-columns:1fr}header{padding:15px 18px}}</style><header><div class='brand'>GOLD <span>MARKET</span> / ADMIN</div><form method='post' action='/admin/logout'><button>Выйти</button></form></header><main><h1>Обращения</h1><div class='muted'>Заявки и связь с пользователями</div><div class='stats'><div class='stat'><b id='total'>—</b>Всего</div><div class='stat'><b id='new'>—</b>Новых</div><button id='refresh'>Обновить</button></div><div id='notice'></div><div class='layout'><section class='panel'><h2>Последние заявки</h2><div id='orders'><div class='empty'>Загрузка…</div></div></section><section class='panel'><h2>Детали</h2><div id='detail' class='detail'>Выбери заявку слева.</div></section></div></main><script>const $=id=>document.getElementById(id),names={demo:'Новая',reviewed:'Проверена',cancelled:'Отменена'};let rows=[],selected=null;function node(tag,cls,txt){let n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}function draw(){let root=$('orders');root.replaceChildren();if(!rows.length){root.append(node('div','empty','Заявок пока нет.'));return}rows.forEach(o=>{let b=node('button','order',null);b.type='button';b.append(node('strong','','#'+o.id.slice(0,8)+' · '+Number(o.total_gold||0).toLocaleString('ru-RU')+' Gold'),node('div','muted',(o.telegram_username?'@'+o.telegram_username:'Без username')+' · '+(o.created_at||'')),node('span','tag',names[o.status]||o.status));b.onclick=()=>{selected=o.id;draw();detail()};root.append(b)})}function detail(){let root=$('detail');root.replaceChildren();let o=rows.find(x=>x.id===selected);if(!o){root.textContent='Выбери заявку слева.';return}root.append(node('h3','','Заявка #'+o.id),node('p','','Количество: '+o.total_gold+' Gold'));let items=[];try{items=JSON.parse(o.items_json||'[]')}catch{}root.append(node('p','',items.map(x=>x.amount+' Gold × '+x.quantity).join('\\n')),node('p','','Статус: '+(names[o.status]||o.status)),node('p','','Дата: '+(o.created_at||'—')));let p=node('p');p.append(document.createTextNode('Telegram: '));if(o.telegram_username&&/^[A-Za-z0-9_]{5,32}$/.test(o.telegram_username)){let a=node('a','contact','@'+o.telegram_username);a.href='https://t.me/'+o.telegram_username;a.target='_blank';a.rel='noopener noreferrer';p.append(a)}else p.append(document.createTextNode('username не указан'));root.append(p);let a=node('div','actions');[['demo','Новая'],['reviewed','Проверена'],['cancelled','Отменена']].forEach(([st,label])=>{let b=node('button',st===o.status?'primary':'',label);b.onclick=()=>update(o.id,st);a.append(b)});root.append(a)}async function load(){let r=await fetch('/admin/api/orders',{cache:'no-store'});if(r.status===401){location.href='/admin';return}if(!r.ok){$('notice').textContent='Ошибка загрузки заявок';return}let d=await r.json();rows=d.orders||[];$('total').textContent=d.total??rows.length;$('new').textContent=rows.filter(x=>x.status==='demo').length;if(!rows.some(x=>x.id===selected))selected=rows[0]?.id||null;draw();detail()}async function update(id,status){let r=await fetch('/admin/api/orders/'+encodeURIComponent(id)+'/status',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({status})});$('notice').textContent=r.ok?'Статус обновлён.':'Не удалось изменить статус.';if(r.ok)load()}$('refresh').onclick=load;load();</script></html>";
function b64url(bytes){let x="";for(const b of bytes)x+=String.fromCharCode(b);return btoa(x).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
async function hmac(value,secret){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return b64url(new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(value))))}
function same(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0}
async function adminSessionValid(request,env){if(!env.ADMIN_SESSION_SECRET)return false;const c=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("gm_admin="))?.slice(9);if(!c)return false;const [ts,sig]=c.split("."),n=Number(ts),now=Math.floor(Date.now()/1000);if(!Number.isSafeInteger(n)||n>now+60||now-n>43200||!sig)return false;return same(sig,await hmac("gold-market-admin:"+ts,env.ADMIN_SESSION_SECRET))}
async function adminPasswordValid(given,expected){const e=new TextEncoder(),[a,b]=await Promise.all([crypto.subtle.digest("SHA-256",e.encode(String(given))),crypto.subtle.digest("SHA-256",e.encode(String(expected)))]);return same(b64url(new Uint8Array(a)),b64url(new Uint8Array(b)))}
function adminRedirect(cookie){return new Response(null,{status:303,headers:{Location:"/admin","Cache-Control":"no-store",...(cookie?{"Set-Cookie":cookie}:{})}})}
async function adminApi(request,env,url){if(!await adminSessionValid(request,env))return json({error:"unauthorized"},401);if(url.pathname==="/admin/api/orders"&&request.method==="GET"){const r=await env.DB.prepare("SELECT id, items_json, total_gold, status, created_at, telegram_username FROM demo_orders ORDER BY created_at DESC LIMIT 100").all(),c=await env.DB.prepare("SELECT COUNT(*) AS n FROM demo_orders").first();return json({orders:r.results||[],total:c?.n||0})}const m=url.pathname.match(/^\/admin\/api\/orders\/([0-9a-f-]+)\/status$/i);if(m&&request.method==="POST"){let b;try{b=await request.json()}catch{return json({error:"invalid_json"},400)}if(!STATUSES.includes(b.status))return json({error:"invalid_status"},400);const r=await env.DB.prepare("UPDATE demo_orders SET status = ? WHERE id = ?").bind(b.status,m[1]).run();if(!r.meta?.changes)return json({error:"not_found"},404);return json({ok:true})}return json({error:"not_found"},404)}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/admin" && request.method === "GET") {
      if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return new Response("Admin secrets are not configured.", {status:503});
      const ok = await adminSessionValid(request,env);
      return new Response(ok ? ADMIN_APP_HTML : ADMIN_LOGIN_HTML(url.searchParams.get("error")==="1"),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","content-security-policy":"default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}});
    }
    if (url.pathname === "/admin/login" && request.method === "POST") {
      if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return new Response("Admin secrets are not configured.",{status:503});
      let form;try{form=await request.formData()}catch{return adminRedirect()}
      if(!await adminPasswordValid(form.get("password")||"",env.ADMIN_PASSWORD))return new Response(null,{status:303,headers:{Location:"/admin?error=1","Cache-Control":"no-store"}});
      const ts=String(Math.floor(Date.now()/1000)),sig=await hmac("gold-market-admin:"+ts,env.ADMIN_SESSION_SECRET);
      return adminRedirect("gm_admin="+ts+"."+sig+"; Path=/admin; Max-Age=43200; HttpOnly; Secure; SameSite=Strict");
    }
    if (url.pathname === "/admin/logout" && request.method === "POST") return adminRedirect("gm_admin=; Path=/admin; Max-Age=0; HttpOnly; Secure; SameSite=Strict");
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
        if (session?.action === "calculate_gold" && !text.startsWith("/")) {
          const amount = Number(text.replace(/[  ,_]/g, ""));
          await env.DB.prepare("DELETE FROM bot_sessions WHERE telegram_user_id = ?").bind(String(userId)).run();
          if (!Number.isSafeInteger(amount) || amount < 50 || amount > 1000000) {
            await tg(env, "sendMessage", { chat_id: chatId, text: "Введи целое число от 50 до 1 000 000 Gold." });
          } else {
            const price = (amount * 0.6).toFixed(2).replace(/\\.00$/, "");
            await ui(env, chatId, userId, { text: "Расчётная сумма: " + price + " ₽\nВопросы по расчёту: @durovn0thing", reply_markup: { inline_keyboard: [[{ text: "Профиль @durovn0thing", url: "https://t.me/durovn0thing" }]] } });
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