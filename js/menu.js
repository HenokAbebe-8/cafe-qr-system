// Customer menu page
// Table number comes from the QR link, example: index.html?table=5

const params = new URLSearchParams(window.location.search);
const tableNumber = Number(params.get("table") || 1);

let language = "en";
let categories = [];
let menuItems = [];
let cart = new Map();
let selectedPortion = new Map();
let cafeSettings = null;
let currentOrderId = null;
let statusTimer = null;

const words = {
  en: {
    cafe: "Cafe Menu", table: "Table", special: "Daily Special",
    cart: "Your Order", empty: "Your cart is empty.",
    note: "Note (example: no sugar)", total: "Total",
    send: "Send Order", waiter: "Call Waiter", soldOut: "Sold out", half: "Half", full: "Full", cancelOrder: "Cancel Order", cancelConfirm: "Cancel this order?", tooLate: "Too late to cancel. Chef already accepted. Please call the waiter.",
    loading: "Loading menu...", loadError: "Menu could not load. Check internet and refresh.",
    sent: "Order sent. Please wait.", waiterSent: "Waiter called. Please wait.",
    status: { new: "Order received", preparing: "Preparing your order", ready: "Your order is ready", done: "Order finished. Thank you!", cancelled: "Order cancelled" }
  },
  am: {
    cafe: "የካፌ ምናሌ", table: "ጠረጴዛ", special: "የዛሬ ልዩ",
    cart: "ትዕዛዝዎ", empty: "ጋሪዎ ባዶ ነው።",
    note: "ማስታወሻ (ለምሳሌ፡ ስኳር አይጨመር)", total: "ድምር",
    send: "ትዕዛዝ ላክ", waiter: "አስተናጋጅ ጥራ", soldOut: "አልቋል", half: "ግማሽ", full: "ሙሉ", cancelOrder: "ትዕዛዙን ሰርዝ", cancelConfirm: "ይህን ትዕዛዝ መሰረዝ ይፈልጋሉ?", tooLate: "ለመሰረዝ ዘግይቷል። ሼፉ ተቀብሏል። እባክዎ አስተናጋጁን ይጥሩ።",
    loading: "ምናሌው እየተጫነ ነው...", loadError: "ምናሌው አልተጫነም። ኢንተርኔትዎን ይፈትሹ።",
    sent: "ትዕዛዙ ተልኳል። እባክዎ ይጠብቁ።", waiterSent: "አስተናጋጁ ተጠርቷል። እባክዎ ይጠብቁ።",
    status: { new: "ትዕዛዙ ደርሷል", preparing: "ትዕዛዝዎ እየተዘጋጀ ነው", ready: "ትዕዛዝዎ ዝግጁ ነው", done: "ትዕዛዙ ተጠናቋል። እናመሰግናለን!", cancelled: "ትዕዛዙ ተሰርዟል" }
  }
};

const $ = (id) => document.getElementById(id);

function t() { return words[language]; }
function itemName(item) { return language === "am" && item.name_am ? item.name_am : item.name; }
function categoryName(category) { return language === "am" && category.name_am ? category.name_am : category.name; }
function money(value) { return `${Number(value).toFixed(0)} ETB`; }

function setTexts() {
  $("cafeName").textContent = cafeSettings
    ? (language === "am" && cafeSettings.cafe_name_am ? cafeSettings.cafe_name_am : cafeSettings.cafe_name)
    : t().cafe;
  document.title = $("cafeName").textContent;
  $("tableLabel").textContent = `${t().table} ${tableNumber}`;
  $("specialTitle").textContent = t().special;
  $("cartTitle").textContent = t().cart;
  $("noteLabel").textContent = t().note;
  $("totalLabel").textContent = t().total;
  $("orderButton").textContent = t().send;
  $("waiterButton").textContent = t().waiter;
  $("cancelButton").textContent = t().cancelOrder;
  $("languageButton").textContent = language === "en" ? "አማርኛ" : "English";
}

function portionOf(item) {
  return item.half_price ? (selectedPortion.get(item.id) || "full") : "full";
}
function priceOf(item, portion) {
  return portion === "half" && item.half_price ? Number(item.half_price) : Number(item.price);
}
function cartKey(itemId, portion) { return `${itemId}:${portion}`; }

function changeQuantity(itemId, change) {
  const item = menuItems.find((menuItem) => menuItem.id === itemId);
  const key = cartKey(itemId, portionOf(item));
  const next = (cart.get(key) || 0) + change;
  if (next <= 0) cart.delete(key);
  else cart.set(key, Math.min(next, 50));
  renderMenu();
  renderCart();
}

function menuCard(item) {
  const portion = portionOf(item);
  const quantity = cart.get(cartKey(item.id, portion)) || 0;
  const image = item.image_url ? `<img src="${item.image_url}" alt="">` : "";
  const portionButtons = item.half_price && item.available
    ? `<div class="portion-row">
         <button type="button" data-portion-half="${item.id}" ${portion === "half" ? 'class="selected"' : ""}>${t().half} ${money(item.half_price)}</button>
         <button type="button" data-portion-full="${item.id}" ${portion === "full" ? 'class="selected"' : ""}>${t().full} ${money(item.price)}</button>
       </div>`
    : "";
  const action = item.available
    ? `<div class="quantity-row">
         <button type="button" data-minus="${item.id}">-</button>
         <span class="quantity">${quantity}</span>
         <button type="button" data-plus="${item.id}">+</button>
       </div>`
    : `<p class="sold-out">${t().soldOut}</p>`;

  return `<article class="menu-card">
    ${image}
    <h3>${itemName(item)}</h3>
    <p>${item.description || ""}</p>
    <p class="price">${money(priceOf(item, portion))}</p>
    ${portionButtons}
    ${action}
  </article>`;
}

function bindQuantityButtons() {
  document.querySelectorAll("[data-plus]").forEach((button) => {
    button.onclick = () => changeQuantity(Number(button.dataset.plus), 1);
  });
  document.querySelectorAll("[data-minus]").forEach((button) => {
    button.onclick = () => changeQuantity(Number(button.dataset.minus), -1);
  });
  document.querySelectorAll("[data-portion-half]").forEach((button) => {
    button.onclick = () => { selectedPortion.set(Number(button.dataset.portionHalf), "half"); renderMenu(); };
  });
  document.querySelectorAll("[data-portion-full]").forEach((button) => {
    button.onclick = () => { selectedPortion.set(Number(button.dataset.portionFull), "full"); renderMenu(); };
  });
}

function renderMenu() {
  const specials = menuItems.filter((item) => item.is_daily_special && item.available);
  $("specialSection").hidden = specials.length === 0;
  $("specialItems").innerHTML = specials.map(menuCard).join("");

  $("menu").innerHTML = categories.map((category) => {
    const items = menuItems.filter((item) => item.category_id === category.id);
    if (!items.length) return "";
    return `<h2 class="category-title">${categoryName(category)}</h2>
      <div class="menu-grid">${items.map(menuCard).join("")}</div>`;
  }).join("");

  bindQuantityButtons();
}

function cartTotal() {
  let total = 0;
  for (const [key, quantity] of cart) {
    const [itemId, portion] = key.split(":");
    const item = menuItems.find((menuItem) => menuItem.id === Number(itemId));
    if (item) total += priceOf(item, portion) * quantity;
  }
  return total;
}

function renderCart() {
  if (!cart.size) {
    $("cartItems").innerHTML = `<p>${t().empty}</p>`;
  } else {
    $("cartItems").innerHTML = [...cart.entries()].map(([key, quantity]) => {
      const [itemId, portion] = key.split(":");
      const item = menuItems.find((menuItem) => menuItem.id === Number(itemId));
      const portionLabel = item.half_price ? ` (${portion === "half" ? t().half : t().full})` : "";
      return `<div class="cart-row"><span>${itemName(item)}${portionLabel} x ${quantity}</span><strong>${money(priceOf(item, portion) * quantity)}</strong></div>`;
    }).join("");
  }
  $("cartTotal").textContent = money(cartTotal());
  $("orderButton").disabled = cart.size === 0;
}

async function loadMenu() {
  setTexts();
  $("message").textContent = t().loading;

  const [categoryResult, menuResult, settingsResult] = await Promise.all([
    supabaseClient.from("categories").select("*").order("sort_order"),
    supabaseClient.from("menu_items").select("*").order("id"),
    supabaseClient.from("cafe_settings").select("*").eq("id", 1).single()
  ]);
  if (!settingsResult.error) cafeSettings = settingsResult.data;
  setTexts();

  if (categoryResult.error || menuResult.error) {
    console.error(categoryResult.error || menuResult.error);
    $("message").textContent = t().loadError;
    return;
  }

  categories = categoryResult.data || [];
  menuItems = menuResult.data || [];
  $("message").textContent = "";
  renderMenu();
  renderCart();
}

async function checkOrderStatus() {
  if (!currentOrderId) return;
  const { data, error } = await supabaseClient.rpc("get_order_status", {
    p_order_id: currentOrderId
  });
  if (error || !data || !data.length) return;

  const order = data[0];
  const waiting = order.estimated_minutes ? ` (${order.estimated_minutes} min)` : "";
  $("orderStatus").hidden = false;
  $("orderStatus").textContent = `${t().status[order.status] || order.status}${waiting}`;
  $("cancelButton").hidden = !["new", "pending"].includes(order.status);

  if (order.status === "done" || order.status === "cancelled") {
    clearInterval(statusTimer);
  }
}

async function sendOrder() {
  $("orderButton").disabled = true;
  const items = [...cart.entries()].map(([key, quantity]) => {
    const [menuItemId, portion] = key.split(":");
    return { menu_item_id: Number(menuItemId), quantity, portion };
  });

  const { data, error } = await supabaseClient.rpc("create_order", {
    p_table_number: tableNumber,
    p_note: $("orderNote").value,
    p_items: items
  });

  if (error) {
    console.error(error);
    $("orderStatus").hidden = false;
    $("orderStatus").textContent = error.message;
    $("orderButton").disabled = false;
    return;
  }

  currentOrderId = data;
  cart.clear();
  $("orderNote").value = "";
  renderMenu();
  renderCart();
  $("orderStatus").hidden = false;
  $("orderStatus").textContent = t().sent;
  clearInterval(statusTimer);
  statusTimer = setInterval(checkOrderStatus, 5000);
  checkOrderStatus();
}

async function cancelOrder() {
  if (!currentOrderId || !confirm(t().cancelConfirm)) return;
  const { data, error } = await supabaseClient.rpc("cancel_order", {
    p_order_id: currentOrderId
  });
  if (error) {
    $("orderStatus").textContent = error.message;
    return;
  }
  if (data === "too_late") {
    $("orderStatus").textContent = t().tooLate;
    $("cancelButton").hidden = true;
    return;
  }
  $("cancelButton").hidden = true;
  checkOrderStatus();
}

async function callWaiter() {
  const { data: table, error: tableError } = await supabaseClient
    .from("restaurant_tables")
    .select("id")
    .eq("table_number", tableNumber)
    .single();

  if (tableError) {
    $("orderStatus").hidden = false;
    $("orderStatus").textContent = tableError.message;
    return;
  }

  const { error } = await supabaseClient.from("waiter_calls").insert({
    table_id: table.id,
    reason: "Customer called waiter",
    status: "new"
  });

  $("orderStatus").hidden = false;
  $("orderStatus").textContent = error ? error.message : t().waiterSent;
}

$("languageButton").onclick = () => {
  language = language === "en" ? "am" : "en";
  setTexts();
  renderMenu();
  renderCart();
  checkOrderStatus();
};
$("orderButton").onclick = sendOrder;
$("waiterButton").onclick = callWaiter;
$("cancelButton").onclick = cancelOrder;

loadMenu();
