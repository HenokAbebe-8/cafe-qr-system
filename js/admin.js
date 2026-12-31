// Owner admin panel: menu, tables with QR codes, staff, today's orders.

const adminMessage = document.getElementById("adminMessage");
let categories = [];
let menuItems = [];
let currentUserId = null;
let calendarMode = "gregorian";

const ethiopianMonths = [
  "Meskerem (መስከረም)", "Tikimt (ጥቅምት)", "Hidar (ኅዳር)", "Tahsas (ታኅሣሥ)",
  "Tir (ጥር)", "Yekatit (የካቲት)", "Megabit (መጋቢት)", "Miyazya (ሚያዝያ)",
  "Ginbot (ግንቦት)", "Sene (ሰኔ)", "Hamle (ሐምሌ)", "Nehase (ነሐሴ)", "Pagumen (ጳጉሜን)"
];

function gregorianToJdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2
    + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}

function ethiopianParts(date) {
  const jdn = gregorianToJdn(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const r = (jdn - 1724221) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  return {
    year: 4 * Math.floor((jdn - 1724221) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460) + 1,
    month: Math.floor(n / 30) + 1,
    day: (n % 30) + 1
  };
}

function ethiopianToGregorian(year, month, day) {
  const jdn = 1724221 + 365 * (year - 1) + Math.floor(year / 4) + 30 * (month - 1) + (day - 1);
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor(1461 * d / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const dayG = e - Math.floor((153 * m + 2) / 5) + 1;
  const monthG = m + 3 - 12 * Math.floor(m / 10);
  const yearG = 100 * b + d - 4800 + Math.floor(m / 10);
  return new Date(yearG, monthG - 1, dayG);
}

function ethiopianDateText(date) {
  const parts = ethiopianParts(date);
  return `${ethiopianMonths[parts.month - 1]} ${parts.day}, ${parts.year} EC`;
}

function money(value) { return `${Number(value).toFixed(0)} ETB`; }
function showMessage(text) { adminMessage.textContent = text; }

async function uploadMenuImage(file) {
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
  const path = `${Date.now()}-${safeName}`;
  const { error } = await supabaseClient.storage
    .from("menu-images")
    .upload(path, file);
  if (error) throw error;
  const { data } = supabaseClient.storage
    .from("menu-images")
    .getPublicUrl(path);
  return data.publicUrl;
}

async function requireOwner() {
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
  if (error || !data || data.role !== "owner") {
    showMessage("Only the owner can open this page.");
    return false;
  }
  currentUserId = sessionData.session.user.id;
  return true;
}

async function loadMenuAdmin() {
  const [categoryResult, menuResult] = await Promise.all([
    supabaseClient.from("categories").select("*").order("sort_order"),
    supabaseClient.from("menu_items").select("*").order("id")
  ]);
  if (categoryResult.error || menuResult.error) {
    showMessage((categoryResult.error || menuResult.error).message);
    return;
  }
  categories = categoryResult.data || [];
  menuItems = menuResult.data || [];

  document.getElementById("itemCategory").innerHTML = categories
    .map((category) => `<option value="${category.id}">${category.name}</option>`)
    .join("");

  document.getElementById("adminMenu").innerHTML = menuItems.map((item) => {
    const category = categories.find((c) => c.id === item.category_id);
    return `<article class="menu-card">
      <h3>${item.name} ${item.name_am ? `(${item.name_am})` : ""}</h3>
      <p>${category ? category.name : ""} - ${item.description || ""}</p>
      <p class="price">${money(item.price)}${item.half_price ? ` / Half ${money(item.half_price)}` : ""}</p>
      <p>${item.available ? "Available" : "Sold out"}${item.is_daily_special ? " - Daily special" : ""}</p>
      <button type="button" data-toggle-available="${item.id}">${item.available ? "Mark Sold Out" : "Mark Available"}</button>
      <button type="button" data-toggle-special="${item.id}">${item.is_daily_special ? "Remove Special" : "Make Daily Special"}</button>
      <button type="button" data-edit-price="${item.id}">Change Price</button>
      <button type="button" data-change-image="${item.id}">Change Image</button>
      <button type="button" data-half-price="${item.id}">Half Price</button>
      <button type="button" data-delete-item="${item.id}">Delete</button>
    </article>`;
  }).join("");

  document.querySelectorAll("[data-toggle-available]").forEach((button) => {
    button.onclick = async () => {
      const item = menuItems.find((m) => m.id === Number(button.dataset.toggleAvailable));
      await supabaseClient.from("menu_items")
        .update({ available: !item.available }).eq("id", item.id);
      loadMenuAdmin();
    };
  });
  document.querySelectorAll("[data-toggle-special]").forEach((button) => {
    button.onclick = async () => {
      const item = menuItems.find((m) => m.id === Number(button.dataset.toggleSpecial));
      await supabaseClient.from("menu_items")
        .update({ is_daily_special: !item.is_daily_special }).eq("id", item.id);
      loadMenuAdmin();
    };
  });
  document.querySelectorAll("[data-edit-price]").forEach((button) => {
    button.onclick = async () => {
      const item = menuItems.find((m) => m.id === Number(button.dataset.editPrice));
      const price = prompt(`New price for ${item.name} (ETB)`, item.price);
      if (price === null) return;
      const { error } = await supabaseClient.from("menu_items")
        .update({ price: Number(price) }).eq("id", item.id);
      if (error) showMessage(error.message);
      loadMenuAdmin();
    };
  });
  document.querySelectorAll("[data-change-image]").forEach((button) => {
    button.onclick = () => {
      const item = menuItems.find((m) => m.id === Number(button.dataset.changeImage));
      const picker = document.createElement("input");
      picker.type = "file";
      picker.accept = "image/*";
      picker.onchange = async () => {
        if (!picker.files.length) return;
        try {
          showMessage("Uploading image...");
          const imageUrl = await uploadMenuImage(picker.files[0]);
          const { error } = await supabaseClient.from("menu_items")
            .update({ image_url: imageUrl }).eq("id", item.id);
          if (error) throw error;
          showMessage("Image changed.");
          loadMenuAdmin();
        } catch (error) {
          showMessage(error.message);
        }
      };
      picker.click();
    };
  });
  document.querySelectorAll("[data-half-price]").forEach((button) => {
    button.onclick = async () => {
      const item = menuItems.find((m) => m.id === Number(button.dataset.halfPrice));
      const value = prompt(`Half price for ${item.name} (ETB). Empty = no half option`, item.half_price || "");
      if (value === null) return;
      const { error } = await supabaseClient.from("menu_items")
        .update({ half_price: value.trim() === "" ? null : Number(value) }).eq("id", item.id);
      if (error) showMessage(error.message);
      loadMenuAdmin();
    };
  });
  document.querySelectorAll("[data-delete-item]").forEach((button) => {
    button.onclick = async () => {
      const item = menuItems.find((m) => m.id === Number(button.dataset.deleteItem));
      if (!confirm(`Delete ${item.name}?`)) return;
      const { error } = await supabaseClient.from("menu_items")
        .delete().eq("id", item.id);
      if (error) showMessage(error.message + " Tip: mark it sold out instead.");
      loadMenuAdmin();
    };
  });
}

document.getElementById("addItemForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  let imageUrl = document.getElementById("itemImage").value.trim() || null;
  const imageFile = document.getElementById("itemImageFile").files[0];
  if (imageFile) {
    try {
      showMessage("Uploading image...");
      imageUrl = await uploadMenuImage(imageFile);
    } catch (error) {
      showMessage(error.message);
      return;
    }
  }
  const { error } = await supabaseClient.from("menu_items").insert({
    category_id: Number(document.getElementById("itemCategory").value),
    name: document.getElementById("itemName").value.trim(),
    name_am: document.getElementById("itemNameAm").value.trim() || null,
    description: document.getElementById("itemDescription").value.trim(),
    price: Number(document.getElementById("itemPrice").value),
    half_price: document.getElementById("itemHalfPrice").value === "" ? null : Number(document.getElementById("itemHalfPrice").value),
    image_url: imageUrl,
    available: true,
    is_daily_special: document.getElementById("itemSpecial").checked
  });
  if (error) { showMessage(error.message); return; }
  event.target.reset();
  showMessage("Menu item added.");
  loadMenuAdmin();
});

document.getElementById("addCategoryForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const { error } = await supabaseClient.from("categories").insert({
    name: document.getElementById("categoryName").value.trim(),
    name_am: document.getElementById("categoryNameAm").value.trim() || null,
    sort_order: categories.length + 1
  });
  if (error) { showMessage(error.message); return; }
  event.target.reset();
  showMessage("Category added.");
  loadMenuAdmin();
});

async function loadTables() {
  const { data: tables, error } = await supabaseClient
    .from("restaurant_tables")
    .select("*")
    .order("table_number");
  if (error) { showMessage(error.message); return; }

  const base = window.location.origin + window.location.pathname.replace("admin.html", "index.html");
  document.getElementById("adminTables").innerHTML = tables.map((table) => {
    const link = `${base}?table=${table.table_number}`;
    const qr = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(link)}`;
    return `<article class="menu-card">
      <h3>Table ${table.table_number}</h3>
      <img src="${qr}" alt="QR code for table ${table.table_number}">
      <p><a href="${link}" target="_blank">${link}</a></p>
    </article>`;
  }).join("");
}

document.getElementById("addTableForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const { error } = await supabaseClient.from("restaurant_tables").insert({
    table_number: Number(document.getElementById("newTableNumber").value)
  });
  if (error) { showMessage(error.message); return; }
  event.target.reset();
  showMessage("Table added. Print its QR code.");
  loadTables();
});

async function loadStaff() {
  const { data: staff, error } = await supabaseClient
    .from("staff")
    .select("user_id, role, created_at")
    .order("created_at");
  if (error) { showMessage(error.message); return; }

  document.getElementById("adminStaff").innerHTML = staff.map((person) => {
    const isMe = person.user_id === currentUserId;
    const buttons = isMe
      ? "<p><strong>This is you. Your role cannot be changed here.</strong></p>"
      : `<button type="button" data-role-chef="${person.user_id}">Make Chef</button>
         <button type="button" data-role-owner="${person.user_id}">Make Owner</button>
         <button type="button" class="cancel-button" data-remove-staff="${person.user_id}">Remove Staff</button>`;
    return `<article class="menu-card">
      <h3>${person.role}${isMe ? " (you)" : ""}</h3>
      <p>${person.user_id}</p>
      ${buttons}
    </article>`;
  }).join("");

  document.querySelectorAll("[data-role-chef]").forEach((button) => {
    button.onclick = async () => {
      await supabaseClient.from("staff").update({ role: "chef" })
        .eq("user_id", button.dataset.roleChef);
      loadStaff();
    };
  });
  document.querySelectorAll("[data-remove-staff]").forEach((button) => {
    button.onclick = async () => {
      if (!confirm("Remove this staff member? They will lose kitchen/admin access.")) return;
      const { error } = await supabaseClient.from("staff").delete()
        .eq("user_id", button.dataset.removeStaff);
      showMessage(error ? error.message : "Staff removed. They can no longer enter kitchen or admin.");
      loadStaff();
    };
  });
  document.querySelectorAll("[data-role-owner]").forEach((button) => {
    button.onclick = async () => {
      await supabaseClient.from("staff").update({ role: "owner" })
        .eq("user_id", button.dataset.roleOwner);
      loadStaff();
    };
  });
}

document.getElementById("addStaffForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const { error } = await supabaseClient.from("staff").insert({
    user_id: document.getElementById("staffUserId").value.trim(),
    role: document.getElementById("staffRole").value
  });
  if (error) { showMessage(error.message); return; }
  event.target.reset();
  showMessage("Staff added.");
  loadStaff();
});

async function loadTodayOrders() {
  const dateInput = document.getElementById("historyDate");
  const start = dateInput && dateInput.value
    ? new Date(`${dateInput.value}T00:00:00`)
    : new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const { data: orders, error } = await supabaseClient
    .from("orders")
    .select("id, status, cancelled_by, note, total_amount, created_at, restaurant_tables(table_number), order_items(quantity, unit_price, portion, menu_items(name))")
    .gte("created_at", start.toISOString())
    .lt("created_at", end.toISOString())
    .order("created_at", { ascending: false });
  if (error) { showMessage(error.message); return; }

  const total = orders
    .filter((order) => order.status !== "cancelled")
    .reduce((sum, order) => sum + Number(order.total_amount || 0), 0);

  const dayLabel = calendarMode === "ethiopian"
    ? ethiopianDateText(start)
    : start.toLocaleDateString();
  document.getElementById("todaySummary").textContent =
    `${dayLabel}: ${orders.length} orders, ${money(total)} total (cash)`;
  document.getElementById("todayOrders").innerHTML = orders.map((order) => {
    const items = (order.order_items || []).map((item) =>
      `${item.menu_items ? item.menu_items.name : "Item"}${item.portion === "half" ? " (Half)" : ""} x ${item.quantity}`
    ).join(", ");
    const time = new Date(order.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return `<div class="cart-row">
      <span>#${order.id} Table ${order.restaurant_tables ? order.restaurant_tables.table_number : "?"} - ${order.status}${order.status === "cancelled" && order.cancelled_by ? ` by ${order.cancelled_by}` : ""} - ${time}<br>
      <small>${items}${order.note ? ` | Note: ${order.note}` : ""}</small></span>
      <strong>${money(order.total_amount)}</strong>
    </div>`;
  }).join("") || "<p>No orders on this day.</p>";
}

function fillEthiopianPicker() {
  const yearSelect = document.getElementById("ethYear");
  const monthSelect = document.getElementById("ethMonth");
  const daySelect = document.getElementById("ethDay");
  if (!yearSelect || yearSelect.options.length) return;
  const today = ethiopianParts(new Date());
  for (let y = today.year - 5; y <= today.year + 1; y++) {
    yearSelect.add(new Option(y, y));
  }
  ethiopianMonths.forEach((name, index) => monthSelect.add(new Option(name, index + 1)));
  for (let d = 1; d <= 30; d++) daySelect.add(new Option(d, d));
  yearSelect.value = today.year;
  monthSelect.value = today.month;
  daySelect.value = today.day;
}

document.querySelectorAll("[data-calendar]").forEach((button) => {
  button.onclick = () => {
    calendarMode = button.dataset.calendar;
    document.querySelectorAll("[data-calendar]").forEach((b) =>
      b.classList.toggle("selected", b === button));
    const ethPicker = document.getElementById("ethPicker");
    const gregPicker = document.getElementById("historyDate");
    if (ethPicker) ethPicker.hidden = calendarMode !== "ethiopian";
    if (gregPicker) gregPicker.hidden = calendarMode === "ethiopian";
    fillEthiopianPicker();
    loadTodayOrders();
  };
});

const ethShowButton = document.getElementById("ethShow");
if (ethShowButton) {
  ethShowButton.onclick = () => {
    const year = Number(document.getElementById("ethYear").value);
    const month = Number(document.getElementById("ethMonth").value);
    const day = Number(document.getElementById("ethDay").value);
    const gregorian = ethiopianToGregorian(year, month, day);
    document.getElementById("historyDate").value =
      gregorian.toLocaleDateString("en-CA");
    loadTodayOrders();
  };
}

const historyDateInput = document.getElementById("historyDate");
if (historyDateInput) {
  historyDateInput.value = new Date().toLocaleDateString("en-CA");
  historyDateInput.addEventListener("change", loadTodayOrders);
}

async function loadCafeName() {
  const { data, error } = await supabaseClient
    .from("cafe_settings").select("*").eq("id", 1).single();
  if (error || !data) return;
  document.getElementById("cafeNameInput").value = data.cafe_name || "";
  document.getElementById("cafeNameAmInput").value = data.cafe_name_am || "";
}

const cafeNameForm = document.getElementById("cafeNameForm");
if (cafeNameForm) {
  cafeNameForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { error } = await supabaseClient.from("cafe_settings").update({
      cafe_name: document.getElementById("cafeNameInput").value.trim(),
      cafe_name_am: document.getElementById("cafeNameAmInput").value.trim() || null
    }).eq("id", 1);
    showMessage(error ? error.message : "Cafe name saved.");
  });
}

document.getElementById("logoutButton").onclick = async () => {
  await supabaseClient.auth.signOut();
  window.location.href = "login.html";
};

requireOwner().then((ok) => {
  if (!ok) return;
  loadMenuAdmin();
  loadTables();
  loadStaff();
  loadTodayOrders();
  loadCafeName();
  loadMonthlyReport();
});

// Monthly report
async function loadMonthlyReport() {
  const box = document.getElementById("monthlyReport");
  const monthInput = document.getElementById("reportMonth");
  if (!box || !monthInput) return;
  const now = new Date();
  if (!monthInput.value) {
    monthInput.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }
  let start, end, reportTitle;
  const ethYearSelect = document.getElementById("reportEthYear");
  const ethMonthSelect = document.getElementById("reportEthMonth");
  if (calendarMode === "ethiopian" && ethYearSelect && ethMonthSelect && ethYearSelect.value) {
    const ethYear = Number(ethYearSelect.value);
    const ethMonth = Number(ethMonthSelect.value);
    start = ethiopianToGregorian(ethYear, ethMonth, 1);
    end = ethMonth === 13
      ? ethiopianToGregorian(ethYear + 1, 1, 1)
      : ethiopianToGregorian(ethYear, ethMonth + 1, 1);
    reportTitle = `${ethiopianMonths[ethMonth - 1]} ${ethYear} EC`;
  } else {
    const [year, month] = monthInput.value.split("-").map(Number);
    start = new Date(year, month - 1, 1);
    end = new Date(year, month, 1);
    reportTitle = monthInput.value;
  }
  box.innerHTML = "<p>Loading report...</p>";
  const { data: orders, error } = await supabaseClient
    .from("orders")
    .select("id, status, cancelled_by, total_amount, created_at, order_items(quantity, unit_price, portion, menu_items(name))")
    .gte("created_at", start.toISOString())
    .lt("created_at", end.toISOString())
    .order("created_at", { ascending: true });
  if (error) { box.innerHTML = `<p>${error.message}</p>`; return; }

  const paid = orders.filter((o) => o.status !== "cancelled");
  const cancelled = orders.filter((o) => o.status === "cancelled");
  const totalCash = paid.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const cancelledCash = cancelled.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const byCustomer = cancelled.filter((o) => o.cancelled_by === "customer").length;
  const byChef = cancelled.filter((o) => o.cancelled_by === "chef").length;
  const average = paid.length ? Math.round(totalCash / paid.length) : 0;

  const itemTotals = new Map();
  const dayTotals = new Map();
  paid.forEach((order) => {
    const orderDate = new Date(order.created_at);
    const day = calendarMode === "ethiopian" ? ethiopianDateText(orderDate) : `day ${orderDate.getDate()}`;
    dayTotals.set(day, (dayTotals.get(day) || 0) + Number(order.total_amount || 0));
    (order.order_items || []).forEach((item) => {
      const name = item.menu_items ? item.menu_items.name : "Item";
      const key = item.portion === "half" ? `${name} (Half)` : name;
      const old = itemTotals.get(key) || { quantity: 0, money: 0 };
      old.quantity += item.quantity;
      old.money += item.quantity * Number(item.unit_price || 0);
      itemTotals.set(key, old);
    });
  });
  const bestItems = [...itemTotals.entries()].sort((a, b) => b[1].quantity - a[1].quantity).slice(0, 5);
  const bestDay = [...dayTotals.entries()].sort((a, b) => b[1] - a[1])[0];

  box.innerHTML = `
    <p><strong>${reportTitle}</strong></p>
    <p><strong>Total cash: ${totalCash} ETB</strong></p>
    <p>Orders: ${paid.length} paid, ${cancelled.length} cancelled (${byCustomer} by customer, ${byChef} by chef)</p>
    <p>Cancelled money: ${cancelledCash} ETB</p>
    <p>Average order: ${average} ETB</p>
    ${bestDay ? `<p>Best day: ${bestDay[0]} - ${bestDay[1]} ETB</p>` : ""}
    <h3>Best selling items</h3>
    ${bestItems.length ? bestItems.map(([name, v]) => `<div class="order-row"><span>${name}</span><strong>${v.quantity} sold - ${v.money} ETB</strong></div>`).join("") : "<p>No sales this month.</p>"}
  `;
}

const reportMonthInput = document.getElementById("reportMonth");
if (reportMonthInput) reportMonthInput.addEventListener("change", loadMonthlyReport);


// Monthly report Ethiopian month picker
function setupReportEthPicker() {
  const yearSelect = document.getElementById("reportEthYear");
  const monthSelect = document.getElementById("reportEthMonth");
  const picker = document.getElementById("reportEthPicker");
  const gregInput = document.getElementById("reportMonth");
  if (!yearSelect || !monthSelect) return;
  const today = ethiopianParts(new Date());
  for (let y = today.year - 2; y <= today.year + 1; y++) yearSelect.add(new Option(y, y));
  ethiopianMonths.forEach((name, index) => monthSelect.add(new Option(name, index + 1)));
  yearSelect.value = today.year;
  monthSelect.value = today.month;
  const sync = () => {
    if (picker) picker.hidden = calendarMode !== "ethiopian";
    if (gregInput) gregInput.hidden = calendarMode === "ethiopian";
  };
  document.querySelectorAll("[data-calendar]").forEach((button) => {
    button.addEventListener("click", () => { sync(); loadMonthlyReport(); });
  });
  yearSelect.addEventListener("change", loadMonthlyReport);
  monthSelect.addEventListener("change", loadMonthlyReport);
  sync();
}
setupReportEthPicker();
