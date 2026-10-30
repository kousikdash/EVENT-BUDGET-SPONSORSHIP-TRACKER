// State Management
const state = {
  authenticatedUser: null,
  activeEventId: "stf2026",
  events: {
    stf2026: {
      badge: "STF26",
      title: "Spring Tech Fest 2026",
      sponsorshipInflow: 12000,
      categories: [
        { name: "Venue & Permits", allocated: 5000, spent: 4200 },
        { name: "Food & Catering", allocated: 4500, spent: 4800 },
        { name: "Marketing & Swag", allocated: 3500, spent: 1500 },
        { name: "Sound & A/V", allocated: 2000, spent: 0 }
      ],
      transactions: []
    },
    amg2026: {
      badge: "AMG26",
      title: "Annual Music Gala",
      sponsorshipInflow: 0,
      categories: [
        { name: "Venue & Permits", allocated: 4950, spent: 0 },
        { name: "Food & Catering", allocated: 4800, spent: 0 },
        { name: "Marketing & Swag", allocated: 3375, spent: 0 },
        { name: "Sound & A/V", allocated: 1875, spent: 0 }
      ],
      transactions: []
    }
  },
  transactionType: "EXPENSE",
  // Interactive Chart State
  chart: {
    hoveredIndex: -1,
    hoveredType: null, // 'allocated' | 'spent'
    animProgress: 0,
    animFrameId: null,
    barHitboxes: []
  }
};

document.addEventListener("DOMContentLoaded", () => {
  setupLogin();
});

async function openApplication() {
  try {
    state.events = await EventLedgerDatabase.initialize(state.events);
  } catch (error) {
    console.error("Unable to load event data:", error);
    showToast(error.message, "error");
    return;
  }

  if (!state.events[state.activeEventId]) {
    state.activeEventId = Object.keys(state.events)[0];
  }

  setupNavigation();
  setupEventSelector();
  setupTransactionForm();
  setupModal();
  setupLiveChartEvents();

  // Resize listener with slight debounce for smooth chart redraws
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(triggerChartAnimation, 100);
  });
  refreshDashboard();
  document.getElementById("loginView").classList.add("app-hidden");
  document.getElementById("appContainer").classList.remove("app-hidden");
  showToast("Local demo mode: API authentication is bypassed. Do not expose this server.", "error");
}

function setupLogin() {
  const loginSubmitBtn = document.getElementById("loginSubmitBtn");
  const loginView = document.getElementById("loginView");
  const appContainer = document.getElementById("appContainer");
  const logoutBtn = document.getElementById("logoutBtn");

  const performLogin = async () => {
    const emailInput = document.getElementById("loginEmail").value.trim();
    const passInput = document.getElementById("loginPassword").value.trim();

    if (!emailInput || !passInput) {
      showToast("Please enter email and password!", "error");
      return;
    }

    const role = document.querySelector('input[name="userRole"]:checked').value;
    const name = emailInput.includes("@") ? emailInput.split("@")[0].replace(".", " ") : emailInput;
    state.authenticatedUser = { name, role };

    document.getElementById("displayUserName").textContent = name;
    document.getElementById("displayUserRole").textContent = role;
    await openApplication();
  };

  loginSubmitBtn.addEventListener("click", performLogin);
  document.getElementById("loginPassword").addEventListener("keypress", event => {
    if (event.key === "Enter") performLogin();
  });

  logoutBtn.addEventListener("click", () => {
    state.authenticatedUser = null;
    appContainer.classList.add("app-hidden");
    loginView.classList.remove("app-hidden");
    showToast("Logged out successfully.");
  });
}

function getActiveEvent() {
  return state.events[state.activeEventId];
}

function formatINR(value) {
  return "₹" + Math.abs(value).toLocaleString("en-IN");
}

function setupNavigation() {
  const tabs = document.querySelectorAll(".tab-btn");
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      tabs.forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".view-section").forEach(s => s.classList.remove("active"));

      tab.classList.add("active");
      const target = tab.getAttribute("data-tab");
      document.getElementById(target).classList.add("active");

      if (target === "dashboard") {
        setTimeout(triggerChartAnimation, 100);
      }
    });
  });

  document.getElementById("navToLedgerBtn").addEventListener("click", () => {
    document.querySelector('[data-tab="ledger"]').click();
  });
}

function setupEventSelector() {
  const selector = document.getElementById("eventSelector");
  selector.addEventListener("change", (e) => {
    state.activeEventId = e.target.value;
    refreshDashboard();
  });

  document.getElementById("createEventBtn").addEventListener("click", async () => {
    const title = window.prompt("Enter the new event name:");
    if (!title || !title.trim()) return;

    const id = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "event"}-${Date.now()}`;
    const categories = getActiveEvent().categories.map(category => ({
      name: category.name,
      allocated: 0,
      spent: 0
    }));
    const event = {
      badge: title.trim().replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase() || "EVENT",
      title: title.trim(),
      sponsorshipInflow: 0,
      categories,
      transactions: []
    };

    try {
      await EventLedgerDatabase.createEvent(id, event);
      state.events[id] = event;
      state.activeEventId = id;
      renderEventSelector();
      refreshDashboard();
      showToast("Event created successfully.");
    } catch (error) {
      console.error("Unable to create event:", error);
      showToast(error.message, "error");
    }
  });

  document.getElementById("deleteEventBtn").addEventListener("click", async () => {
    if (Object.keys(state.events).length <= 1) {
      showToast("At least one event must remain.", "error");
      return;
    }
    if (!window.confirm(`Delete "${getActiveEvent().title}" and all its transactions?`)) return;

    try {
      await EventLedgerDatabase.deleteEvent(state.activeEventId);
      delete state.events[state.activeEventId];
      state.activeEventId = Object.keys(state.events)[0];
      renderEventSelector();
      refreshDashboard();
      showToast("Event deleted successfully.");
    } catch (error) {
      console.error("Unable to delete event:", error);
      showToast(error.message, "error");
    }
  });
  renderEventSelector();
}

function renderEventSelector() {
  const selector = document.getElementById("eventSelector");
  selector.replaceChildren();
  for (const [id, event] of Object.entries(state.events)) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = event.title;
    selector.appendChild(option);
  }
  selector.value = state.activeEventId;
  document.getElementById("deleteEventBtn").disabled = Object.keys(state.events).length <= 1;
}

function refreshDashboard() {
  const evt = getActiveEvent();

  document.getElementById("eventBadge").textContent = evt.badge;
  document.getElementById("currentEventTitle").textContent = evt.title;

  const totalAllocated = evt.categories.reduce((acc, c) => acc + c.allocated, 0);
  const totalSpent = evt.categories.reduce((acc, c) => acc + c.spent, 0);
  const netSurplus = evt.sponsorshipInflow - totalSpent;
  const isOverspent = evt.categories.some(c => c.spent > c.allocated);

  const alertChip = document.getElementById("headerAlertChip");
  if (isOverspent) alertChip.classList.remove("hidden");
  else alertChip.classList.add("hidden");

  document.getElementById("kpiSponsorship").textContent = formatINR(evt.sponsorshipInflow);
  document.getElementById("kpiAllocated").textContent = formatINR(totalAllocated);
  document.getElementById("kpiCategoriesCount").textContent = `Across ${evt.categories.length} categories`;
  document.getElementById("kpiSpent").textContent = formatINR(totalSpent);
  document.getElementById("kpiSpentPercent").textContent = `${Math.round((totalSpent / (totalAllocated || 1)) * 100)}% of allocation`;
  
  const surplusEl = document.getElementById("kpiSurplus");
  surplusEl.textContent = `${netSurplus >= 0 ? '+' : '-'}${formatINR(netSurplus)}`;
  surplusEl.className = `kpi-value ${netSurplus >= 0 ? 'positive' : 'negative'}`;

  const widgetStatus = document.getElementById("widgetStatusBadge");
  if (isOverspent) {
    widgetStatus.className = "widget-status-badge negative";
    widgetStatus.textContent = "🚨 Overspend detected in category allocations.";
  } else {
    widgetStatus.className = "widget-status-badge positive";
    widgetStatus.textContent = "🟢 All event categories within balanced limits.";
  }

  renderCategories();
  triggerChartAnimation();
  populateCategorySelect();
  renderLedger();
  renderRebalanceHealth();
}

function renderCategories() {
  const evt = getActiveEvent();
  const container = document.getElementById("categoryContainer");
  container.innerHTML = "";

  evt.categories.forEach((cat, idx) => {
    const percent = Math.round((cat.spent / cat.allocated) * 100);
    const isOver = cat.spent > cat.allocated;
    const remaining = cat.allocated - cat.spent;

    const card = document.createElement("div");
    card.className = "cat-card";
    card.innerHTML = `
      <div class="cat-header">
        <span class="cat-name">
          ${cat.name} 
          ${isOver ? '<span class="badge-over">⚠️ Overspent</span>' : ''}
        </span>
        <span class="cat-figures">${formatINR(cat.spent)} / ${formatINR(cat.allocated)}</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill ${isOver ? 'over' : ''}" id="pfill-${idx}"></div>
      </div>
      <div class="cat-footer">
        <span>${remaining >= 0 ? 'Remaining: ' + formatINR(remaining) : 'Exceeded by: ' + formatINR(Math.abs(remaining))}</span>
        <span>${percent}% utilized</span>
      </div>
    `;
    container.appendChild(card);

    setTimeout(() => {
      const fill = document.getElementById(`pfill-${idx}`);
      if (fill) fill.style.width = `${Math.min(percent, 100)}%`;
    }, 60 * idx);
  });
}

/* ==========================================================================
   LIVE INTERACTIVE CANVAS CHART ENGINE
   ========================================================================== */

function triggerChartAnimation() {
  if (state.chart.animFrameId) cancelAnimationFrame(state.chart.animFrameId);
  
  let start = null;
  const duration = 600; // ms

  function step(timestamp) {
    if (!start) start = timestamp;
    const progress = Math.min((timestamp - start) / duration, 1);
    
    // Ease-out cubic formula
    state.chart.animProgress = 1 - Math.pow(1 - progress, 3);
    drawChart();

    if (progress < 1) {
      state.chart.animFrameId = requestAnimationFrame(step);
    }
  }

  state.chart.animFrameId = requestAnimationFrame(step);
}

function setupLiveChartEvents() {
  const canvas = document.getElementById("budgetChart");
  if (!canvas) return;

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    let foundHover = false;
    state.chart.barHitboxes.forEach((hb) => {
      if (mouseX >= hb.x && mouseX <= hb.x + hb.w && mouseY >= hb.y && mouseY <= hb.y + hb.h) {
        state.chart.hoveredIndex = hb.index;
        state.chart.hoveredType = hb.type;
        state.chart.mouseX = mouseX;
        state.chart.mouseY = mouseY;
        foundHover = true;
      }
    });

    if (!foundHover) {
      state.chart.hoveredIndex = -1;
      state.chart.hoveredType = null;
    }

    drawChart();
  });

  canvas.addEventListener("mouseleave", () => {
    state.chart.hoveredIndex = -1;
    state.chart.hoveredType = null;
    drawChart();
  });
}

function drawChart() {
  const canvas = document.getElementById("budgetChart");
  if (!canvas || !canvas.parentElement) return;

  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = rect.height;

  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const evt = getActiveEvent();
  const padding = 35;
  const chartHeight = canvas.height - 45;
  const numGroups = evt.categories.length;
  const groupWidth = (canvas.width - padding * 2) / numGroups;
  const barWidth = Math.min(28, groupWidth / 3.2);

  // Dynamic max value computation
  const maxCategoryVal = Math.max(...evt.categories.map(c => Math.max(c.allocated, c.spent)), 5000);
  const maxValue = Math.ceil(maxCategoryVal / 1000) * 1000 + 1000;

  state.chart.barHitboxes = [];

  // 1. Draw Grid Lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.fillStyle = "#64748b";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "left";

  for (let i = 0; i <= 4; i++) {
    const yVal = Math.round((maxValue / 4) * i);
    const yPos = chartHeight - (chartHeight / 4) * i + 15;
    
    ctx.beginPath();
    ctx.moveTo(padding, yPos);
    ctx.lineTo(canvas.width - padding, yPos);
    ctx.stroke();

    ctx.fillText(`₹${yVal}`, 5, yPos + 3);
  }

  const progress = state.chart.animProgress || 1;

  // 2. Render Bars & Collect Hitboxes
  evt.categories.forEach((cat, i) => {
    const groupX = padding + 20 + i * groupWidth + groupWidth / 6;

    // Allocated Budget Bar
    const rawAllocH = (cat.allocated / maxValue) * chartHeight;
    const allocH = rawAllocH * progress;
    const allocY = chartHeight - allocH + 15;
    const isAllocHovered = state.chart.hoveredIndex === i && state.chart.hoveredType === "allocated";

    state.chart.barHitboxes.push({
      x: groupX,
      y: allocY,
      w: barWidth,
      h: allocH,
      index: i,
      type: "allocated"
    });

    const purpleGrad = ctx.createLinearGradient(0, allocY, 0, chartHeight + 15);
    purpleGrad.addColorStop(0, isAllocHovered ? "#c084fc" : "#a855f7");
    purpleGrad.addColorStop(1, isAllocHovered ? "#7e22ce" : "#6d28d9");

    ctx.fillStyle = purpleGrad;
    ctx.beginPath();
    ctx.roundRect(groupX, allocY, barWidth, allocH, [4, 4, 0, 0]);
    ctx.fill();

    // Actual Spent Bar
    const rawSpentH = (cat.spent / maxValue) * chartHeight;
    const spentH = rawSpentH * progress;
    const spentY = chartHeight - spentH + 15;
    const isOver = cat.spent > cat.allocated;
    const isSpentHovered = state.chart.hoveredIndex === i && state.chart.hoveredType === "spent";

    state.chart.barHitboxes.push({
      x: groupX + barWidth + 5,
      y: spentY,
      w: barWidth,
      h: spentH,
      index: i,
      type: "spent"
    });

    const spentGrad = ctx.createLinearGradient(0, spentY, 0, chartHeight + 15);
    if (isOver) {
      spentGrad.addColorStop(0, isSpentHovered ? "#f87171" : "#ef4444");
      spentGrad.addColorStop(1, isSpentHovered ? "#b91c1c" : "#991b1b");
    } else {
      spentGrad.addColorStop(0, isSpentHovered ? "#34d399" : "#10b981");
      spentGrad.addColorStop(1, isSpentHovered ? "#059669" : "#047857");
    }

    ctx.fillStyle = spentGrad;
    ctx.beginPath();
    ctx.roundRect(groupX + barWidth + 5, spentY, barWidth, spentH, [4, 4, 0, 0]);
    ctx.fill();

    // X-Axis Category Name Labels
    ctx.fillStyle = (isAllocHovered || isSpentHovered) ? "#f8fafc" : "#94a3b8";
    ctx.font = (isAllocHovered || isSpentHovered) ? "bold 11px sans-serif" : "11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(cat.name.split(" ")[0], groupX + barWidth, chartHeight + 34);
  });

  // 3. Render Tooltip on Hover
  if (state.chart.hoveredIndex !== -1 && state.chart.hoveredType) {
    const cat = evt.categories[state.chart.hoveredIndex];
    const isAllocated = state.chart.hoveredType === "allocated";
    const val = isAllocated ? cat.allocated : cat.spent;
    const label = isAllocated ? "Allocated Budget" : "Actual Spent";

    const tooltipText1 = `${cat.name}`;
    const tooltipText2 = `${label}: ${formatINR(val)}`;

    ctx.font = "bold 12px sans-serif";
    const w1 = ctx.measureText(tooltipText1).width;
    ctx.font = "11px sans-serif";
    const w2 = ctx.measureText(tooltipText2).width;

    const boxW = Math.max(w1, w2) + 24;
    const boxH = 46;

    let tipX = state.chart.mouseX + 12;
    let tipY = state.chart.mouseY - 50;

    if (tipX + boxW > canvas.width - 10) tipX = state.chart.mouseX - boxW - 12;
    if (tipY < 10) tipY = state.chart.mouseY + 15;

    // Background Glass Box
    ctx.fillStyle = "rgba(15, 23, 42, 0.95)";
    ctx.strokeStyle = isAllocated ? "#a855f7" : (cat.spent > cat.allocated ? "#ef4444" : "#10b981");
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.roundRect(tipX, tipY, boxW, boxH, [8]);
    ctx.fill();
    ctx.stroke();

    // Text Content
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(tooltipText1, tipX + 12, tipY + 18);

    ctx.fillStyle = isAllocated ? "#c084fc" : (cat.spent > cat.allocated ? "#f87171" : "#34d399");
    ctx.font = "11px sans-serif";
    ctx.fillText(tooltipText2, tipX + 12, tipY + 36);
  }
}

function setupTransactionForm() {
  const expenseBtn = document.getElementById("typeExpenseBtn");
  const inflowBtn = document.getElementById("typeInflowBtn");
  const recordTxBtn = document.getElementById("recordTxBtn");

  expenseBtn.addEventListener("click", () => {
    state.transactionType = "EXPENSE";
    expenseBtn.className = "toggle-btn active";
    inflowBtn.className = "toggle-btn";
    recordTxBtn.textContent = "💸 Record Expense";
    recordTxBtn.style.background = "linear-gradient(135deg, #10b981, #059669)";
  });

  inflowBtn.addEventListener("click", () => {
    state.transactionType = "INFLOW";
    inflowBtn.className = "toggle-btn active inflow";
    expenseBtn.className = "toggle-btn";
    recordTxBtn.textContent = "💎 Record Sponsorship";
    recordTxBtn.style.background = "linear-gradient(135deg, #06b6d4, #0891b2)";
  });

  recordTxBtn.addEventListener("click", async () => {
    const evt = getActiveEvent();
    const categoryName = document.getElementById("categorySelect").value;
    const amountVal = parseFloat(document.getElementById("amountInput").value);
    const descVal = document.getElementById("descriptionInput").value.trim();

    if (!amountVal || amountVal <= 0 || !descVal) {
      showToast("Please enter valid amount & description!", "error");
      return;
    }

    const updatedEvent = {
      ...evt,
      categories: evt.categories.map(category => ({ ...category })),
      transactions: [...evt.transactions]
    };

    if (state.transactionType === "EXPENSE") {
      const cat = updatedEvent.categories.find(c => c.name === categoryName);
      if (cat) cat.spent += amountVal;
    } else {
      updatedEvent.sponsorshipInflow += amountVal;
    }

    updatedEvent.transactions.unshift({
      id: Date.now(),
      type: state.transactionType,
      category: categoryName,
      amount: amountVal,
      desc: descVal,
      date: new Date().toISOString().split('T')[0],
      user: state.authenticatedUser ? state.authenticatedUser.name : "Alex Vance"
    });

    recordTxBtn.disabled = true;
    try {
      await EventLedgerDatabase.saveEvent(state.activeEventId, updatedEvent);
      state.events[state.activeEventId] = updatedEvent;
    } catch (error) {
      console.error("Unable to save transaction to the server database:", error);
      showToast("Could not save this transaction to the server. Please try again.", "error");
      return;
    } finally {
      recordTxBtn.disabled = false;
    }

    showToast(`Transaction of ${formatINR(amountVal)} recorded!`);
    document.getElementById("amountInput").value = "";
    document.getElementById("descriptionInput").value = "";

    refreshDashboard();
  });
}

function populateCategorySelect() {
  const evt = getActiveEvent();
  const select = document.getElementById("categorySelect");
  select.innerHTML = "";

  evt.categories.forEach(cat => {
    const opt = document.createElement("option");
    opt.value = cat.name;
    opt.textContent = `${cat.name} (${formatINR(cat.allocated)} allocated)`;
    select.appendChild(opt);
  });
}

function renderLedger() {
  const evt = getActiveEvent();
  const list = document.getElementById("ledgerList");
  document.getElementById("ledgerCount").textContent = evt.transactions.length;
  list.innerHTML = "";

  if (evt.transactions.length === 0) {
    list.innerHTML = `<div class="muted-text" style="text-align:center; padding: 24px;">No transactions recorded for this event yet.</div>`;
    return;
  }

  evt.transactions.forEach(t => {
    const item = document.createElement("div");
    item.className = "ledger-item";
    item.innerHTML = `
      <div>
        <div class="item-desc">${t.desc}</div>
        <div class="item-meta">${t.category} • ${t.date} • By ${t.user}</div>
      </div>
      <div class="item-amount ${t.type.toLowerCase()}">
        ${t.type === "EXPENSE" ? '-' : '+'}${formatINR(t.amount)}
      </div>
    `;
    list.appendChild(item);
  });
}

function renderRebalanceHealth() {
  const evt = getActiveEvent();
  const list = document.getElementById("rebalanceHealthList");
  const alert = document.getElementById("rebalanceAlertBanner");
  list.innerHTML = "";

  let overspendFound = false;

  evt.categories.forEach(cat => {
    const isOver = cat.spent > cat.allocated;
    const diff = cat.spent - cat.allocated;
    if (isOver) overspendFound = true;

    const item = document.createElement("div");
    item.className = "health-item";
    item.innerHTML = `
      <div>
        <strong>${cat.name}</strong>
        <div class="muted-text">Allocated: ${formatINR(cat.allocated)} | Spent: ${formatINR(cat.spent)}</div>
      </div>
      <span style="color:${isOver ? 'var(--accent-red)' : 'var(--accent-emerald)'}; font-weight:700;">
        ${isOver ? `Overspent +${formatINR(diff)}` : `Under by ${formatINR(Math.abs(diff))}`}
      </span>
    `;
    list.appendChild(item);
  });

  if (overspendFound) alert.classList.add("active");
  else alert.classList.remove("active");
}

function setupModal() {
  const modal = document.getElementById("rebalanceModal");
  document.getElementById("openWizardBtn").addEventListener("click", () => {
    modal.classList.add("active");
  });
  document.getElementById("closeWizardBtn").addEventListener("click", () => {
    modal.classList.remove("active");
  });
  document.getElementById("executeWizardBtn").addEventListener("click", () => {
    modal.classList.remove("active");
    showToast("Reallocation executed successfully!");
  });
}

// Animated Toast Notifications
function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  toast.className = "toast";
  
  if (type === "error") {
    toast.style.background = "rgba(239, 68, 68, 0.95)";
    toast.style.color = "#ffffff";
  }

  toast.textContent = `${type === "error" ? '⚠️' : '✅'} ${message}`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = "slideIn 0.3s ease reverse forwards";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}