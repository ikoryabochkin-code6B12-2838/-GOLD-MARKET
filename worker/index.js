const HTML = "<!doctype html>\n<html lang=\"ru\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n  <meta name=\"theme-color\" content=\"#101114\">\n  <meta name=\"description\" content=\"GOLD MARKET — демонстрационный каталог Standoff 2 Gold.\">\n  <title>GOLD MARKET</title>\n  <link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n  <link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n  <link href=\"https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap\" rel=\"stylesheet\">\n  <link rel=\"stylesheet\" href=\"./style.css\">\n  <script src=\"https://telegram.org/js/telegram-web-app.js\"></script>\n</head>\n<body>\n  <div class=\"app-shell\">\n    <header class=\"topbar\">\n      <a class=\"brand\" href=\"#\" aria-label=\"GOLD MARKET — главная\">\n        <span class=\"brand-mark\">G</span>\n        <span class=\"brand-name\">GOLD<span>MARKET</span></span>\n      </a>\n      <button class=\"profile-button\" id=\"profileButton\" aria-label=\"Профиль\"><span id=\"avatar\">U</span></button>\n    </header>\n\n    <main>\n      <section class=\"hero\">\n        <div class=\"hero-copy\">\n          <div class=\"eyebrow\"><span class=\"live-dot\"></span> DIGITAL MARKETPLACE</div>\n          <h1>Твоя игра.<br><em>Твой GOLD.</em></h1>\n          <p>Каталог игровых пакетов в одном месте.</p>\n          <a class=\"hero-link\" href=\"#catalog\">Открыть каталог <span>↘</span></a>\n        </div>\n        <div class=\"coin-art\" aria-hidden=\"true\">\n          <div class=\"coin-halo\"></div><div class=\"coin\"><span>G</span></div>\n          <div class=\"coin-spark spark-one\">✦</div><div class=\"coin-spark spark-two\">✧</div>\n        </div>\n        <div class=\"hero-index\">GM / 001</div>\n      </section>\n\n      <section class=\"section-head\" id=\"catalog\">\n        <div><div class=\"eyebrow muted\">ВЫБИРАЙ СВОЙ ПАКЕТ</div><h2>Каталог <span>Gold</span></h2></div>\n        <span class=\"catalog-count\">04 ПАКЕТА</span>\n      </section>\n\n      <section class=\"product-grid\" id=\"productGrid\" aria-live=\"polite\"></section>\n\n      <section class=\"info-strip\">\n        <span class=\"info-icon\">i</span>\n        <p><strong>Демонстрационная версия.</strong> Заказы здесь тестовые: оплата и передача Gold не выполняются.</p>\n      </section>\n\n      <section class=\"orders-section\" id=\"orders\">\n        <div class=\"section-head compact\"><div><div class=\"eyebrow muted\">ТВОЯ АКТИВНОСТЬ</div><h2>Мои <span>заказы</span></h2></div></div>\n        <div id=\"ordersList\" class=\"orders-list\"><div class=\"empty-state\">Пока заказов нет. Выбери пакет в каталоге.</div></div>\n      </section>\n    </main>\n\n    <nav class=\"bottom-nav\" aria-label=\"Основная навигация\">\n      <a class=\"nav-item active\" href=\"#\"><span>⌂</span>Главная</a>\n      <a class=\"nav-item\" href=\"#catalog\"><span>◇</span>Каталог</a>\n      <a class=\"nav-item\" href=\"#orders\"><span>▤</span>Заказы</a>\n      <button class=\"nav-item cart-nav\" id=\"cartButton\"><span>▱<b id=\"cartCount\">0</b></span>Корзина</button>\n    </nav>\n  </div>\n\n  <div class=\"toast\" id=\"toast\" role=\"status\"></div>\n  <div class=\"modal-backdrop\" id=\"cartModal\" aria-hidden=\"true\">\n    <section class=\"cart-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"cartTitle\">\n      <div class=\"modal-handle\"></div>\n      <div class=\"modal-heading\"><div><div class=\"eyebrow muted\">ПЕРЕД СОЗДАНИЕМ</div><h2 id=\"cartTitle\">Корзина</h2></div><button class=\"icon-button\" id=\"closeCart\" aria-label=\"Закрыть\">×</button></div>\n      <div id=\"cartItems\" class=\"cart-items\"></div>\n      <button class=\"primary-button full\" id=\"checkoutButton\">Создать тестовый заказ <span>→</span></button>\n      <p class=\"modal-note\">Это учебный сценарий без оплаты и выдачи игровой валюты.</p>\n    </section>\n  </div>\n\n  <script src=\"./app.js\"></script>\n</body>\n</html>";
const CSS = ":root{color-scheme:dark;--bg:#101114;--panel:#191a1f;--panel2:#202127;--gold:#e8bd62;--gold2:#f5d894;--muted:#85858e;--line:rgba(255,255,255,.085);--text:#f4f1e9}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:radial-gradient(ellipse at 80% 0%,rgba(153,111,42,.13),transparent 34%),var(--bg);color:var(--text);font-family:'DM Sans',sans-serif;min-height:100vh}.app-shell{width:min(100%,560px);margin:auto;padding:0 20px 112px;overflow:hidden}.topbar{height:76px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line)}.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--text)}.brand-mark{width:34px;height:34px;display:grid;place-items:center;border:1px solid rgba(232,189,98,.65);border-radius:11px;color:var(--gold);font:700 20px 'Space Grotesk';transform:rotate(-5deg)}.brand-name{font:700 14px 'Space Grotesk';letter-spacing:1.6px}.brand-name span{color:var(--gold);margin-left:3px}.profile-button,.icon-button{border:1px solid var(--line);background:var(--panel2);color:var(--text);width:38px;height:38px;border-radius:50%;font-weight:700}.profile-button span{color:var(--gold)}.hero{position:relative;min-height:264px;margin:20px 0 34px;padding:27px 22px;border:1px solid rgba(232,189,98,.19);border-radius:22px;background:linear-gradient(115deg,#24211b 0%,#1b1b1f 53%,#16171c 100%);overflow:hidden}.hero-copy{position:relative;z-index:2;max-width:65%}.eyebrow{font-size:9px;font-weight:800;letter-spacing:2px;color:var(--gold);display:flex;align-items:center;gap:8px}.live-dot{width:6px;height:6px;border-radius:50%;background:#83c99a;box-shadow:0 0 10px #83c99a}.hero h1{font:700 clamp(32px,8vw,43px)/1.04 'Space Grotesk';letter-spacing:-1.8px;margin:20px 0 10px}.hero h1 em{font-style:normal;color:var(--gold)}.hero p{color:#aaa8a1;font-size:12px;line-height:1.6;max-width:190px;margin:0 0 20px}.hero-link{display:inline-flex;align-items:center;gap:12px;color:var(--gold2);font-size:11px;font-weight:700;text-decoration:none}.hero-link span{font-size:17px}.coin-art{position:absolute;width:180px;height:180px;right:-12px;top:42px;display:grid;place-items:center}.coin-halo{position:absolute;width:155px;height:155px;border-radius:50%;border:1px solid rgba(232,189,98,.2);box-shadow:0 0 45px rgba(232,189,98,.1),inset 0 0 35px rgba(232,189,98,.08)}.coin{width:112px;height:112px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 34% 27%,#fff0b5 0,#e9bd62 22%,#9a6826 68%,#533916 100%);box-shadow:0 15px 35px #0009,inset 0 0 0 5px rgba(255,244,198,.35),inset 0 0 0 9px rgba(101,64,19,.35);transform:rotate(-15deg)}.coin:before{content:'';position:absolute;inset:14px;border:1px solid rgba(91,56,16,.5);border-radius:50%}.coin span{font:700 61px 'Space Grotesk';color:#6b461b;text-shadow:0 2px 1px #ffedb2}.coin-spark{position:absolute;color:var(--gold2)}.spark-one{right:25px;top:10px;font-size:22px}.spark-two{left:5px;bottom:26px;font-size:18px}.hero-index{position:absolute;right:17px;bottom:14px;color:#77716a;font:600 9px 'Space Grotesk';letter-spacing:1.4px}.section-head{display:flex;justify-content:space-between;align-items:end;margin:0 2px 17px}.muted{color:#85858e}.section-head h2,.modal-heading h2{font:700 25px 'Space Grotesk';letter-spacing:-.8px;margin:6px 0 0}.section-head h2 span,.modal-heading h2 span{color:var(--gold)}.catalog-count{font:700 9px 'Space Grotesk';letter-spacing:1px;color:#777780;padding-bottom:5px}.product-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.product-card{position:relative;min-height:174px;padding:15px;border:1px solid var(--line);border-radius:17px;background:linear-gradient(145deg,#202127,#17181c);overflow:hidden;transition:transform .2s,border-color .2s}.product-card:active{transform:scale(.98)}.product-card.featured{border-color:rgba(232,189,98,.42);background:linear-gradient(145deg,#30291e,#1b1b1f)}.product-tag{font-size:8px;letter-spacing:1.2px;color:var(--gold);font-weight:800}.gold-symbol{height:64px;display:flex;align-items:center;justify-content:center;position:relative}.mini-coin{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(145deg,#fff0b7,#d6a64c 60%,#80551e);color:#67451c;font:700 28px 'Space Grotesk';box-shadow:0 7px 17px #0008,inset 0 0 0 3px #fff5ce88}.product-card h3{margin:2px 0 0;font:700 20px 'Space Grotesk'}.product-card p{margin:2px 0 12px;color:var(--muted);font-size:10px}.add-button{width:100%;height:34px;border:1px solid rgba(232,189,98,.38);border-radius:10px;background:rgba(232,189,98,.1);color:var(--gold2);font:700 10px 'DM Sans';cursor:pointer}.add-button:hover{background:rgba(232,189,98,.18)}.info-strip{display:flex;gap:11px;align-items:flex-start;margin:20px 0 34px;padding:13px;border:1px solid rgba(232,189,98,.16);border-radius:13px;background:rgba(232,189,98,.045)}.info-icon{flex:0 0 18px;width:18px;height:18px;border:1px solid #a78345;border-radius:50%;display:grid;place-items:center;color:var(--gold);font-size:11px}.info-strip p{margin:0;color:#a6a4a0;font-size:10px;line-height:1.55}.info-strip strong{color:#e8d6b1}.compact{margin-bottom:13px}.orders-section{margin-bottom:15px}.orders-list{display:grid;gap:9px}.empty-state{padding:18px;border:1px dashed #37373d;border-radius:13px;color:#85858e;text-align:center;font-size:11px}.order-row{display:flex;justify-content:space-between;align-items:center;padding:13px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}.order-row strong{font-size:12px}.order-row small{display:block;color:var(--muted);font-size:9px;margin-top:4px}.status-demo{font-size:9px;color:var(--gold);padding:6px 8px;border-radius:20px;background:#e8bd6215}.bottom-nav{position:fixed;z-index:5;bottom:0;left:50%;transform:translateX(-50%);width:min(100%,560px);padding:11px 16px calc(11px + env(safe-area-inset-bottom));display:flex;justify-content:space-around;background:rgba(20,21,25,.94);border-top:1px solid var(--line);backdrop-filter:blur(18px)}.nav-item{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;color:#777780;text-decoration:none;background:none;border:0;font:600 9px 'DM Sans';min-width:55px}.nav-item>span{font-size:19px;line-height:22px}.nav-item.active{color:var(--gold)}.cart-nav b{position:absolute;top:-3px;right:-10px;min-width:15px;height:15px;padding:0 4px;display:grid;place-items:center;border-radius:9px;background:var(--gold);color:#20180b;font-size:8px}.toast{position:fixed;z-index:10;left:50%;bottom:88px;transform:translate(-50%,12px);padding:10px 15px;border:1px solid #51432b;border-radius:30px;background:#28231a;color:#f1d69c;font-size:11px;opacity:0;pointer-events:none;transition:.2s}.toast.show{opacity:1;transform:translate(-50%,0)}.modal-backdrop{position:fixed;z-index:8;inset:0;display:flex;align-items:flex-end;justify-content:center;background:#0009;opacity:0;pointer-events:none;transition:opacity .2s}.modal-backdrop.open{opacity:1;pointer-events:auto}.cart-modal{width:min(100%,560px);padding:12px 20px calc(22px + env(safe-area-inset-bottom));border:1px solid var(--line);border-radius:24px 24px 0 0;background:#191a1f;transform:translateY(25px);transition:transform .25s}.open .cart-modal{transform:translateY(0)}.modal-handle{width:38px;height:4px;border-radius:4px;background:#555;margin:0 auto 20px}.modal-heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}.modal-heading h2{font-size:24px}.icon-button{font-size:22px;cursor:pointer}.cart-items{display:grid;gap:9px;max-height:35vh;overflow:auto;margin-bottom:15px}.cart-line{display:flex;align-items:center;justify-content:space-between;padding:11px;border-radius:12px;background:var(--panel2)}.cart-line strong{font-size:12px}.cart-line small{display:block;color:var(--muted);font-size:10px;margin-top:3px}.qty-controls{display:flex;align-items:center;gap:10px}.qty-controls button{width:27px;height:27px;border:1px solid var(--line);border-radius:8px;background:#30313a;color:var(--gold);font-size:16px}.primary-button{height:47px;border:0;border-radius:12px;background:linear-gradient(100deg,#e7bd68,#f2d89e);color:#21190d;font:800 12px 'DM Sans';cursor:pointer}.primary-button span{font-size:17px;margin-left:8px}.full{width:100%}.modal-note{text-align:center;color:#777780;font-size:9px;line-height:1.5;margin:11px 8px 0}@media(min-width:520px){.hero{min-height:290px;padding:34px}.coin-art{right:18px;top:50px;transform:scale(1.12)}.product-card{min-height:190px;padding:17px}}@media(max-width:360px){.app-shell{padding-left:14px;padding-right:14px}.hero{padding:22px 17px}.coin-art{right:-40px;opacity:.8}.hero-copy{max-width:72%}.hero h1{font-size:31px}}";
const APP = "const products = [\n  { id: \"g100\", amount: 100, label: \"STARTER\", note: \"Для первого знакомства\" },\n  { id: \"g500\", amount: 500, label: \"POPULAR\", note: \"Популярный пакет\", featured: true },\n  { id: \"g1000\", amount: 1000, label: \"PLUS\", note: \"Больше возможностей\" },\n  { id: \"g2500\", amount: 2500, label: \"MAX\", note: \"Большой пакет\" }\n];\n\nconst cart = new Map();\nconst orders = [];\nconst $ = (selector) => document.querySelector(selector);\nconst moneyLabel = (amount) => amount.toLocaleString(\"ru-RU\") + \" Gold\";\n\nfunction renderProducts() {\n  $(\"#productGrid\").innerHTML = products.map((product) => `\n    <article class=\"product-card ${product.featured ? \"featured\" : \"\"}\">\n      <div class=\"product-tag\">${product.label}</div>\n      <div class=\"gold-symbol\"><div class=\"mini-coin\">G</div></div>\n      <h3>${moneyLabel(product.amount)}</h3>\n      <p>${product.note}</p>\n      <button class=\"add-button\" data-add=\"${product.id}\">Добавить в корзину +</button>\n    </article>\n  `).join(\"\");\n}\n\nfunction renderCart() {\n  const count = [...cart.values()].reduce((sum, qty) => sum + qty, 0);\n  $(\"#cartCount\").textContent = count;\n  const entries = [...cart.entries()];\n  $(\"#cartItems\").innerHTML = entries.length ? entries.map(([id, qty]) => {\n    const product = products.find((item) => item.id === id);\n    return `<div class=\"cart-line\">\n      <div><strong>${moneyLabel(product.amount)}</strong><small>${product.note}</small></div>\n      <div class=\"qty-controls\">\n        <button data-change=\"${id}\" data-delta=\"-1\" aria-label=\"Уменьшить\">−</button>\n        <strong>${qty}</strong>\n        <button data-change=\"${id}\" data-delta=\"1\" aria-label=\"Увеличить\">+</button>\n      </div>\n    </div>`;\n  }).join(\"\") : '<div class=\"empty-state\">Корзина пока пуста</div>';\n  $(\"#checkoutButton\").disabled = entries.length === 0;\n  $(\"#checkoutButton\").style.opacity = entries.length ? \"1\" : \".45\";\n}\n\nfunction renderOrders() {\n  $(\"#ordersList\").innerHTML = orders.length ? orders.map((order) => `\n    <div class=\"order-row\">\n      <div><strong>Заказ #${order.id}</strong><small>${order.items} · ${order.date}</small></div>\n      <span class=\"status-demo\">ТЕСТОВЫЙ</span>\n    </div>`\n  ).join(\"\") : '<div class=\"empty-state\">Пока заказов нет. Выбери пакет в каталоге.</div>';\n}\n\nlet toastTimer;\nfunction toast(message) {\n  const element = $(\"#toast\");\n  element.textContent = message;\n  element.classList.add(\"show\");\n  clearTimeout(toastTimer);\n  toastTimer = setTimeout(() => element.classList.remove(\"show\"), 2100);\n}\n\nfunction openCart() {\n  $(\"#cartModal\").classList.add(\"open\");\n  $(\"#cartModal\").setAttribute(\"aria-hidden\", \"false\");\n  renderCart();\n}\nfunction closeCart() {\n  $(\"#cartModal\").classList.remove(\"open\");\n  $(\"#cartModal\").setAttribute(\"aria-hidden\", \"true\");\n}\n\n$(\"#productGrid\").addEventListener(\"click\", (event) => {\n  const button = event.target.closest(\"[data-add]\");\n  if (!button) return;\n  const id = button.dataset.add;\n  cart.set(id, (cart.get(id) || 0) + 1);\n  renderCart();\n  toast(\"Добавлено в корзину\");\n});\n\n$(\"#cartItems\").addEventListener(\"click\", (event) => {\n  const button = event.target.closest(\"[data-change]\");\n  if (!button) return;\n  const id = button.dataset.change;\n  const next = (cart.get(id) || 0) + Number(button.dataset.delta);\n  if (next <= 0) cart.delete(id); else cart.set(id, next);\n  renderCart();\n});\n\n$(\"#cartButton\").addEventListener(\"click\", openCart);\n$(\"#closeCart\").addEventListener(\"click\", closeCart);\n$(\"#cartModal\").addEventListener(\"click\", (event) => {\n  if (event.target === $(\"#cartModal\")) closeCart();\n});\n\n$(\"#checkoutButton\").addEventListener(\"click\", async () => {\n  if (!cart.size) return;\n  const orderItems = [...cart.entries()].map(([id, quantity]) => {\n    const product = products.find((item) => item.id === id);\n    return { amount: product.amount, quantity };\n  });\n  const button = $(\"#checkoutButton\");\n  button.disabled = true;\n  button.textContent = \"Создаём...\";\n  try {\n    const response = await fetch(\"https://gold-market-api.ikoryabochkin.workers.dev/api/orders\", {\n      method: \"POST\",\n      headers: { \"content-type\": \"application/json\" },\n      body: JSON.stringify({ items: orderItems })\n    });\n    const result = await response.json();\n    if (!response.ok || !result.ok) throw new Error(result.error || \"api_error\");\n    const order = {\n      id: result.order.id.slice(0, 8).toUpperCase(),\n      items: result.order.items.map((item) => `${item.amount} Gold × ${item.quantity}`).join(\", \"),\n      date: new Intl.DateTimeFormat(\"ru-RU\", { day: \"2-digit\", month: \"short\", hour: \"2-digit\", minute: \"2-digit\" }).format(new Date())\n    };\n    orders.unshift(order);\n    cart.clear();\n    renderCart();\n    renderOrders();\n    closeCart();\n    toast(\"Тестовый заказ сохранён на сервере\");\n    $(\"#orders\").scrollIntoView({ behavior: \"smooth\", block: \"start\" });\n  } catch (error) {\n    console.error(error);\n    toast(\"API пока недоступен. Попробуй позже.\");\n  } finally {\n    button.textContent = \"Создать тестовый заказ\";\n    renderCart();\n  }\n});\n\nconst tg = window.Telegram?.WebApp;\nif (tg) {\n  tg.ready();\n  tg.expand();\n  try {\n    const firstName = tg.initDataUnsafe?.user?.first_name;\n    if (firstName) {\n      $(\"#avatar\").textContent = firstName.trim().charAt(0).toUpperCase();\n      $(\"#profileButton\").title = firstName;\n    }\n  } catch (_) {\n    // The demo remains usable outside Telegram.\n  }\n}\n\nrenderProducts();\nrenderCart();\nrenderOrders();";

const allowed = new Set([100, 500, 1000, 2500]);
const jsonHeaders = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type"
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: jsonHeaders });


async function telegramRequest(env, method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error("telegram_api_error");
  return result;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/style.css" && request.method === "GET") {
      return new Response(CSS, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=300" } });
    }
    if (url.pathname === "/app.js" && request.method === "GET") {
      return new Response(APP, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=300" } });
    }
    if ((url.pathname === "/" || url.pathname === "/index.html") && request.method === "GET") {
      return new Response(HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: jsonHeaders });


    // One-click bootstrap: this endpoint only registers this fixed webhook and /start command.
    // It never returns or exposes either secret. Remove this route after activation if desired.
    if (url.pathname === "/telegram/setup" && request.method === "GET") {
      if (!env.BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
        return json({ error: "missing_bot_secrets" }, 503);
      }
      try {
        const webhook = await telegramRequest(env, "setWebhook", {
          url: "https://gold-market-api.ikoryabochkin.workers.dev/telegram/webhook",
          secret_token: env.TELEGRAM_WEBHOOK_SECRET,
          allowed_updates: ["message"]
        });
        await telegramRequest(env, "setMyCommands", {
          commands: [{ command: "start", description: "Открыть GOLD MARKET" }]
        });
        return json({ ok: true, webhook: webhook.result, bot_commands: true });
      } catch {
        return json({ error: "telegram_setup_failed" }, 502);
      }
    }

    if (url.pathname === "/telegram/webhook" && request.method === "POST") {
      if (!env.BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET ||
          request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.TELEGRAM_WEBHOOK_SECRET) {
        return json({ error: "unauthorized" }, 401);
      }
      let update;
      try { update = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
      const message = update.message;
      if (message?.chat?.id) {
        const chatId = message.chat.id;
        const text = String(message.text || "").trim();
        const firstName = String(message.from?.first_name || "друг").slice(0, 40);
        const reply = text.startsWith("/start")
          ? `Привет, ${firstName}! Добро пожаловать в GOLD MARKET.\\n\\nЭто демонстрационный каталог: заказы тестовые, оплата и передача Gold не выполняются.`
          : "Открой каталог кнопкой ниже. Это демонстрационная версия без оплаты и выдачи игровой валюты.";
        await telegramRequest(env, "sendMessage", {
          chat_id: chatId,
          text: reply,
          reply_markup: {
            inline_keyboard: [[{
              text: "Открыть GOLD MARKET",
              web_app: { url: "https://gold-market-api.ikoryabochkin.workers.dev/" }
            }]]
          }
        });
      }
      return json({ ok: true });
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      try {
        await env.DB.prepare("SELECT 1").first();
        return json({ ok: true, service: "GOLD MARKET demo", database: "connected", mode: "demo-only" });
      } catch {
        return json({ ok: false, error: "database_unavailable" }, 503);
      }
    }

    if (url.pathname === "/api/orders" && request.method === "POST") {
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
      return json({ ok: true, mode: "demo-only", order: { id, items, totalGold: total, status: "demo" } }, 201);
    }

    return json({ error: "not_found" }, 404);
  }
};
