const products = [
  { id: "g100", amount: 100, label: "STARTER", note: "Для первого знакомства" },
  { id: "g500", amount: 500, label: "POPULAR", note: "Популярный пакет", featured: true },
  { id: "g1000", amount: 1000, label: "PLUS", note: "Больше возможностей" },
  { id: "g2500", amount: 2500, label: "MAX", note: "Большой пакет" }
];

const cart = new Map();
const orders = [];
const $ = (selector) => document.querySelector(selector);
const moneyLabel = (amount) => amount.toLocaleString("ru-RU") + " Gold";

function renderProducts() {
  $("#productGrid").innerHTML = products.map((product) => `
    <article class="product-card ${product.featured ? "featured" : ""}">
      <div class="product-tag">${product.label}</div>
      <div class="gold-symbol"><div class="mini-coin">G</div></div>
      <h3>${moneyLabel(product.amount)}</h3>
      <p>${product.note}</p>
      <button class="add-button" data-add="${product.id}">Добавить в корзину +</button>
    </article>
  `).join("");
}

function renderCart() {
  const count = [...cart.values()].reduce((sum, qty) => sum + qty, 0);
  $("#cartCount").textContent = count;
  const entries = [...cart.entries()];
  $("#cartItems").innerHTML = entries.length ? entries.map(([id, qty]) => {
    const product = products.find((item) => item.id === id);
    return `<div class="cart-line">
      <div><strong>${moneyLabel(product.amount)}</strong><small>${product.note}</small></div>
      <div class="qty-controls">
        <button data-change="${id}" data-delta="-1" aria-label="Уменьшить">−</button>
        <strong>${qty}</strong>
        <button data-change="${id}" data-delta="1" aria-label="Увеличить">+</button>
      </div>
    </div>`;
  }).join("") : '<div class="empty-state">Корзина пока пуста</div>';
  $("#checkoutButton").disabled = entries.length === 0;
  $("#checkoutButton").style.opacity = entries.length ? "1" : ".45";
}

function renderOrders() {
  $("#ordersList").innerHTML = orders.length ? orders.map((order) => `
    <div class="order-row">
      <div><strong>Заказ #${order.id}</strong><small>${order.items} · ${order.date}</small></div>
      <span class="status-demo">ТЕСТОВЫЙ</span>
    </div>`
  ).join("") : '<div class="empty-state">Пока заказов нет. Выбери пакет в каталоге.</div>';
}

let toastTimer;
function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 2100);
}

function openCart() {
  $("#cartModal").classList.add("open");
  $("#cartModal").setAttribute("aria-hidden", "false");
  renderCart();
}
function closeCart() {
  $("#cartModal").classList.remove("open");
  $("#cartModal").setAttribute("aria-hidden", "true");
}

$("#productGrid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const id = button.dataset.add;
  cart.set(id, (cart.get(id) || 0) + 1);
  renderCart();
  toast("Добавлено в корзину");
});

$("#cartItems").addEventListener("click", (event) => {
  const button = event.target.closest("[data-change]");
  if (!button) return;
  const id = button.dataset.change;
  const next = (cart.get(id) || 0) + Number(button.dataset.delta);
  if (next <= 0) cart.delete(id); else cart.set(id, next);
  renderCart();
});

$("#cartButton").addEventListener("click", openCart);
$("#closeCart").addEventListener("click", closeCart);
$("#cartModal").addEventListener("click", (event) => {
  if (event.target === $("#cartModal")) closeCart();
});

$("#checkoutButton").addEventListener("click", async () => {
  if (!cart.size) return;
  const orderItems = [...cart.entries()].map(([id, quantity]) => {
    const product = products.find((item) => item.id === id);
    return { amount: product.amount, quantity };
  });
  const button = $("#checkoutButton");
  button.disabled = true;
  button.textContent = "Создаём...";
  try {
    const response = await fetch("https://gold-market-api.ikoryabochkin.workers.dev/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: orderItems })
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || "api_error");
    const order = {
      id: result.order.id.slice(0, 8).toUpperCase(),
      items: result.order.items.map((item) => `${item.amount} Gold × ${item.quantity}`).join(", "),
      date: new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date())
    };
    orders.unshift(order);
    cart.clear();
    renderCart();
    renderOrders();
    closeCart();
    toast("Тестовый заказ сохранён на сервере");
    $("#orders").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    console.error(error);
    toast("API пока недоступен. Попробуй позже.");
  } finally {
    button.textContent = "Создать тестовый заказ";
    renderCart();
  }
});

const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  try {
    const firstName = tg.initDataUnsafe?.user?.first_name;
    if (firstName) {
      $("#avatar").textContent = firstName.trim().charAt(0).toUpperCase();
      $("#profileButton").title = firstName;
    }
  } catch (_) {
    // The demo remains usable outside Telegram.
  }
}

renderProducts();
renderCart();
renderOrders();