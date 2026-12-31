// Chef kitchen screen: live orders from Supabase Realtime.

const ordersBox = document.getElementById("orders");
const waiterBox = document.getElementById("waiterCalls");
const kitchenMessage = document.getElementById("kitchenMessage");
let knownOrderIds = new Set();
let firstLoad = true;

function money(value) { return `${Number(value).toFixed(0)} ETB`; }
function timeText(value) {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

let audioContext = null;
let ringTimer = null;
let soundEnabled = false;

function enableSound() {
  const button = document.getElementById("soundButton");
  if (soundEnabled) {
    soundEnabled = false;
    if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
    if (button) button.textContent = "Enable Sound";
    return;
  }
  try {
    audioContext = audioContext || new AudioContext();
    audioContext.resume();
    soundEnabled = true;
    beep();
    if (button) button.textContent = "Sound On - Tap to Turn Off";
  } catch (error) {
    console.log("Sound blocked by browser", error);
  }
}

function beep() {
  if (!soundEnabled) return;
  try {
    audioContext = audioContext || new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume();
    [0, 0.35, 0.7].forEach((delay) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.frequency.value = 880;
      gain.gain.value = 0.25;
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(audioContext.currentTime + delay);
      oscillator.stop(audioContext.currentTime + delay + 0.25);
    });
  } catch (error) {
    console.log("Sound blocked by browser", error);
  }
}

function updateRing(orders) {
  const waiting = soundEnabled && orders.some((order) => ["new", "pending"].includes(order.status));
  if (waiting && !ringTimer) {
    beep();
    ringTimer = setInterval(beep, 5000);
  }
  if (!waiting && ringTimer) {
    clearInterval(ringTimer);
    ringTimer = null;
  }
}

const soundButton = document.getElementById("soundButton");
if (soundButton) soundButton.addEventListener("click", enableSound);

async function requireStaff() {
  const { data: sessionData } = await supabaseClient.auth.getSession();
  if (!sessionData.session) {
    window.location.href = "login.html";
    return false;
  }

  const { data, error } = await supabaseClient
    .from("staff")
    .select("role")
    .eq("user_id", sessionData.session.user.id)
    .single();

  if (error || !data || !["owner", "chef"].includes(data.role)) {
    kitchenMessage.textContent = "This account is not staff.";
    await supabaseClient.auth.signOut();
    return false;
  }
  return true;
}

async function loadOrders() {
  const { data: orders, error } = await supabaseClient
    .from("orders")
    .select("id, status, note, total_amount, estimated_minutes, created_at, restaurant_tables(table_number), order_items(quantity, unit_price, portion, menu_items(name))")
    .in("status", ["new", "pending", "preparing", "accepted", "ready"])
    .order("created_at", { ascending: true });

  if (error) {
    kitchenMessage.textContent = error.message;
    return;
  }

  const newIds = orders.map((order) => order.id);
  const hasNewOrder = newIds.some((id) => !knownOrderIds.has(id));
  if (!firstLoad && hasNewOrder) beep();
  updateRing(orders);
  knownOrderIds = new Set(newIds);
  firstLoad = false;

  if (!orders.length) {
    ordersBox.innerHTML = "<p>No orders now.</p>";
    return;
  }

  ordersBox.innerHTML = orders.map((order) => {
    const tableNumber = order.restaurant_tables ? order.restaurant_tables.table_number : "?";
    const items = (order.order_items || []).map((item) =>
      `<li>${item.menu_items ? item.menu_items.name : "Item"}${item.portion === "half" ? " (Half)" : ""} x ${item.quantity}</li>`
    ).join("");
    const note = order.note ? `<p><strong>Note:</strong> ${order.note}</p>` : "";

    let buttons = "";
    if (["new", "pending"].includes(order.status)) {
      buttons = `
        <label>Waiting minutes
          <input type="number" min="1" max="120" value="10" id="minutes-${order.id}">
        </label>
        <button type="button" data-action="preparing" data-id="${order.id}">Accept / Preparing</button>
        <button type="button" data-action="cancelled" data-id="${order.id}">Cancel Order</button>`;
    } else if (["preparing", "accepted"].includes(order.status)) {
      buttons = `<button type="button" data-action="ready" data-id="${order.id}">Ready</button>
        <button type="button" data-action="cancelled" data-id="${order.id}">Cancel Order</button>`;
    } else if (order.status === "ready") {
      buttons = `<button type="button" data-action="done" data-id="${order.id}">Done / Served</button>`;
    }

    return `<article class="menu-card">
      <h3>Table ${tableNumber} - Order #${order.id}</h3>
      <p>${timeText(order.created_at)} - Status: <strong>${order.status}</strong></p>
      <ul>${items}</ul>
      ${note}
      <p class="price">${money(order.total_amount)}</p>
      ${buttons}
    </article>`;
  }).join("");

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.onclick = () => updateOrder(Number(button.dataset.id), button.dataset.action);
  });
}

async function updateOrder(orderId, status) {
  if (status === "cancelled" && !confirm(`Cancel order #${orderId}?`)) return;
  const changes = { status, updated_at: new Date().toISOString() };
  if (status === "cancelled") changes.cancelled_by = "chef";
  if (status === "preparing") {
    const input = document.getElementById(`minutes-${orderId}`);
    changes.estimated_minutes = input ? Number(input.value) || null : null;
  }

  const { error } = await supabaseClient
    .from("orders")
    .update(changes)
    .eq("id", orderId);

  if (error) kitchenMessage.textContent = error.message;
  loadOrders();
}

async function loadWaiterCalls() {
  const { data: calls, error } = await supabaseClient
    .from("waiter_calls")
    .select("id, reason, created_at, restaurant_tables(table_number)")
    .eq("status", "new")
    .order("created_at", { ascending: true });

  if (error) return;
  if (!calls.length) {
    waiterBox.innerHTML = "<p>No waiter calls.</p>";
    return;
  }

  waiterBox.innerHTML = calls.map((call) => {
    const tableNumber = call.restaurant_tables ? call.restaurant_tables.table_number : "?";
    return `<article class="menu-card">
      <h3>Table ${tableNumber} calls waiter</h3>
      <p>${timeText(call.created_at)} - ${call.reason || ""}</p>
      <button type="button" data-waiter-done="${call.id}">Done</button>
    </article>`;
  }).join("");

  document.querySelectorAll("[data-waiter-done]").forEach((button) => {
    button.onclick = async () => {
      await supabaseClient.from("waiter_calls")
        .update({ status: "done" })
        .eq("id", Number(button.dataset.waiterDone));
      loadWaiterCalls();
    };
  });
}

document.getElementById("logoutButton").onclick = async () => {
  await supabaseClient.auth.signOut();
  window.location.href = "login.html";
};

requireStaff().then((ok) => {
  if (!ok) return;
  loadOrders();
  loadWaiterCalls();

  supabaseClient
    .channel("kitchen-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, loadOrders)
    .on("postgres_changes", { event: "*", schema: "public", table: "waiter_calls" }, loadWaiterCalls)
    .subscribe();
});
