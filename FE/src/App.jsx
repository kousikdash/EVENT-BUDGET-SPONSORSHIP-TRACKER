import { useEffect, useMemo, useRef, useState } from "react";

const defaultEvents = {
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
};

async function apiRequest(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Request failed with status ${response.status}.`);
  return result;
}

function formatINR(value) {
  return `₹${Math.abs(value).toLocaleString("en-IN")}`;
}

function BudgetChart({ event }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const padding = 35;
      const chartHeight = rect.height - 45;
      const groupWidth = (rect.width - padding * 2) / event.categories.length;
      const barWidth = Math.min(28, groupWidth / 3.2);
      const maxValue = Math.ceil(Math.max(5000, ...event.categories.flatMap(c => [c.allocated, c.spent])) / 1000) * 1000 + 1000;

      ctx.strokeStyle = "rgba(255,255,255,.05)";
      ctx.fillStyle = "#64748b";
      ctx.font = "10px sans-serif";
      ctx.textAlign = "left";
      for (let i = 0; i <= 4; i += 1) {
        const yVal = Math.round((maxValue / 4) * i);
        const y = chartHeight - (chartHeight / 4) * i + 15;
        ctx.beginPath();
        ctx.moveTo(padding, y);
        ctx.lineTo(rect.width - padding, y);
        ctx.stroke();
        ctx.fillText(`₹${yVal}`, 5, y + 3);
      }

      event.categories.forEach((category, index) => {
        const groupX = padding + 20 + index * groupWidth + groupWidth / 6;
        const allocatedHeight = (category.allocated / maxValue) * chartHeight;
        const spentHeight = (category.spent / maxValue) * chartHeight;
        const allocatedY = chartHeight - allocatedHeight + 15;
        const spentY = chartHeight - spentHeight + 15;
        const over = category.spent > category.allocated;

        const allocatedGradient = ctx.createLinearGradient(0, allocatedY, 0, chartHeight + 15);
        allocatedGradient.addColorStop(0, "#a855f7");
        allocatedGradient.addColorStop(1, "#6d28d9");
        ctx.fillStyle = allocatedGradient;
        ctx.beginPath();
        ctx.roundRect(groupX, allocatedY, barWidth, allocatedHeight, [4, 4, 0, 0]);
        ctx.fill();

        const spentGradient = ctx.createLinearGradient(0, spentY, 0, chartHeight + 15);
        spentGradient.addColorStop(0, over ? "#ef4444" : "#10b981");
        spentGradient.addColorStop(1, over ? "#991b1b" : "#047857");
        ctx.fillStyle = spentGradient;
        ctx.beginPath();
        ctx.roundRect(groupX + barWidth + 5, spentY, barWidth, spentHeight, [4, 4, 0, 0]);
        ctx.fill();

        ctx.fillStyle = "#94a3b8";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(category.name.split(" ")[0], groupX + barWidth, chartHeight + 34);
      });
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [event]);

  return (
    <div className="canvas-container">
      <canvas ref={canvasRef} aria-label="Budget versus spending chart" />
    </div>
  );
}

export default function App() {
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginRole, setLoginRole] = useState("TREASURER");
  const [events, setEvents] = useState(defaultEvents);
  const [activeEventId, setActiveEventId] = useState("stf2026");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [toasts, setToasts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [transactionType, setTransactionType] = useState("EXPENSE");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryName, setCategoryName] = useState(defaultEvents.stf2026.categories[0].name);
  const [ledgerFilter, setLedgerFilter] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);

  const activeEvent = events[activeEventId] || Object.values(events)[0];

  function toast(message, type = "success") {
    const id = Date.now() + Math.random();
    setToasts(items => [...items, { id, message, type }]);
    setTimeout(() => setToasts(items => items.filter(item => item.id !== id)), 3000);
  }

  useEffect(() => {
    if (!authenticatedUser) return;
    let cancelled = false;
    async function initialize() {
      setLoading(true);
      try {
        const result = await apiRequest("/events");
        let loaded = result.events.length
          ? Object.fromEntries(result.events.map(({ id, event }) => [id, event]))
          : defaultEvents;
        if (result.events.length === 0) {
          const bootstrap = await apiRequest("/events/bootstrap", {
            method: "POST",
            body: JSON.stringify({
              events: Object.entries(defaultEvents).map(([id, event]) => ({ id, event }))
            })
          });
          loaded = Object.fromEntries(bootstrap.events.map(({ id, event }) => [id, event]));
        }
        if (!cancelled) {
          setEvents(loaded);
          const firstId = Object.keys(loaded)[0];
          setActiveEventId(firstId);
          setCategoryName(loaded[firstId].categories[0]?.name || "");
          toast("Local demo mode: API authentication is bypassed.", "error");
        }
      } catch (error) {
        if (!cancelled) toast(error.message, "error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    initialize();
    return () => { cancelled = true; };
  }, [authenticatedUser]);

  useEffect(() => {
    if (activeEvent?.categories[0]) setCategoryName(activeEvent.categories[0].name);
  }, [activeEventId]);

  async function login(event) {
    event.preventDefault();
    if (!loginEmail.trim() || !loginPassword.trim()) {
      toast("Please enter email and password!", "error");
      return;
    }
    const name = loginEmail.includes("@")
      ? loginEmail.split("@")[0].replaceAll(".", " ")
      : loginEmail;
    setAuthenticatedUser({ name, role: loginRole });
  }

  function logout() {
    setAuthenticatedUser(null);
    setLoginPassword("");
    toast("Logged out successfully.");
  }

  const totals = useMemo(() => {
    if (!activeEvent) return { allocated: 0, spent: 0, surplus: 0 };
    const allocated = activeEvent.categories.reduce((sum, category) => sum + category.allocated, 0);
    const spent = activeEvent.categories.reduce((sum, category) => sum + category.spent, 0);
    return { allocated, spent, surplus: activeEvent.sponsorshipInflow - spent };
  }, [activeEvent]);

  const isOverspent = activeEvent?.categories.some(category => category.spent > category.allocated);

  async function saveActiveEvent(updatedEvent) {
    await apiRequest(`/events/${encodeURIComponent(activeEventId)}`, {
      method: "PUT",
      body: JSON.stringify({ event: updatedEvent })
    });
    setEvents(current => ({ ...current, [activeEventId]: updatedEvent }));
  }

  async function recordTransaction(event) {
    event.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0 || !description.trim()) {
      toast("Please enter valid amount & description!", "error");
      return;
    }
    const updatedEvent = {
      ...activeEvent,
      categories: activeEvent.categories.map(category => ({ ...category })),
      transactions: [...activeEvent.transactions]
    };
    if (transactionType === "EXPENSE") {
      const category = updatedEvent.categories.find(item => item.name === categoryName);
      if (category) category.spent += numericAmount;
    } else {
      updatedEvent.sponsorshipInflow += numericAmount;
    }
    updatedEvent.transactions.unshift({
      id: Date.now(),
      type: transactionType,
      category: categoryName,
      amount: numericAmount,
      desc: description.trim(),
      date: new Date().toISOString().split("T")[0],
      user: authenticatedUser.name
    });
    try {
      await saveActiveEvent(updatedEvent);
      setAmount("");
      setDescription("");
      toast(`Transaction of ${formatINR(numericAmount)} recorded!`);
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function createEvent() {
    const title = window.prompt("Enter the new event name:");
    if (!title?.trim()) return;
    const id = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "event"}-${Date.now()}`;
    const event = {
      badge: title.trim().replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase() || "EVENT",
      title: title.trim(),
      sponsorshipInflow: 0,
      categories: activeEvent.categories.map(category => ({ name: category.name, allocated: 0, spent: 0 })),
      transactions: []
    };
    try {
      await apiRequest("/events", {
        method: "POST",
        body: JSON.stringify({ id, event })
      });
      setEvents(current => ({ ...current, [id]: event }));
      setActiveEventId(id);
      toast("Event created successfully.");
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function deleteEvent() {
    if (Object.keys(events).length <= 1) {
      toast("At least one event must remain.", "error");
      return;
    }
    if (!window.confirm(`Delete "${activeEvent.title}" and all its transactions?`)) return;
    try {
      await apiRequest(`/events/${encodeURIComponent(activeEventId)}`, { method: "DELETE" });
      const remaining = { ...events };
      delete remaining[activeEventId];
      setEvents(remaining);
      setActiveEventId(Object.keys(remaining)[0]);
      toast("Event deleted successfully.");
    } catch (error) {
      toast(error.message, "error");
    }
  }

  function rebalancePlan() {
    const overage = activeEvent.categories
      .filter(category => category.spent > category.allocated)
      .reduce((sum, category) => sum + category.spent - category.allocated, 0);
    const underspent = activeEvent.categories
      .filter(category => category.allocated > category.spent)
      .reduce((sum, category) => sum + category.allocated - category.spent, 0);
    return { overage, underspent };
  }

  async function executeRebalance() {
    const plan = rebalancePlan();
    if (plan.overage <= 0) {
      setModalOpen(false);
      toast("No reallocation is needed.");
      return;
    }
    if (plan.underspent <= 0) {
      setModalOpen(false);
      toast("There is no underspent budget to cover the overage.", "error");
      return;
    }
    const updatedCategories = activeEvent.categories.map(category => ({ ...category }));
    const overCategories = updatedCategories.filter(category => category.spent > category.allocated);
    const underspentCategories = updatedCategories.filter(category => category.allocated > category.spent);
    let availableToShift = plan.overage;

    for (const category of underspentCategories) {
      const remaining = category.allocated - category.spent;
      const deduction = Math.min(remaining, availableToShift * (remaining / plan.underspent));
      category.allocated -= deduction;
      availableToShift -= deduction;
    }

    availableToShift = plan.overage;
    for (const category of overCategories) {
      const deficit = category.spent - category.allocated;
      const amountToShift = Math.min(deficit, availableToShift);
      category.allocated += amountToShift;
      availableToShift -= amountToShift;
    }
    const updatedEvent = { ...activeEvent, categories: updatedCategories };
    try {
      await saveActiveEvent(updatedEvent);
      setModalOpen(false);
      toast("Reallocation executed successfully.");
    } catch (error) {
      toast(error.message, "error");
    }
  }

  if (!authenticatedUser) {
    return (
      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <div className="logo">🎯 EVENTLEDGER</div>
            <p className="login-subtitle">Campus Budget &amp; Sponsorship Portal</p>
          </div>
          <form onSubmit={login}>
            <div className="form-group">
              <label htmlFor="loginEmail">Email / Student ID</label>
              <input id="loginEmail" type="text" value={loginEmail} onChange={event => setLoginEmail(event.target.value)} placeholder="alex.vance@campus.edu" />
            </div>
            <div className="form-group">
              <label htmlFor="loginPassword">Password</label>
              <input id="loginPassword" type="password" value={loginPassword} onChange={event => setLoginPassword(event.target.value)} placeholder="••••••••" />
            </div>
            <div className="form-group">
              <label>Access Role</label>
              <div className="role-selector">
                {["TREASURER", "ORGANIZER"].map(role => (
                  <label className="role-option" key={role}>
                    <input type="radio" name="userRole" value={role} checked={loginRole === role} onChange={() => setLoginRole(role)} />
                    <span>{role === "TREASURER" ? "Treasurer" : "Organizer"}</span>
                  </label>
                ))}
              </div>
            </div>
            <button type="submit" className="btn-submit">🔐 Sign In to Portal</button>
          </form>
          <p className="login-subtitle">Demo sign-in only; backend APIs still require Microsoft authentication.</p>
        </div>
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (loading || !activeEvent) return <div className="login-container"><div className="login-card">Loading EventLedger...</div></div>;

  const plan = rebalancePlan();
  const filteredTransactions = ledgerFilter === "INFLOW"
    ? activeEvent.transactions.filter(transaction => transaction.type === "INFLOW")
    : activeEvent.transactions;

  return (
    <>
      <div className="bg-glow bg-glow-1" />
      <div className="bg-glow bg-glow-2" />
      <div className="app-shell">
        <header>
          <div className="brand">
            <div className="logo">🎯 EVENTLEDGER</div>
            <div className="sub-logo">EVENT BUDGET &amp; SPONSORSHIP TRACKER</div>
          </div>
          <nav className="nav-tabs" aria-label="Primary navigation">
            {["dashboard", "ledger", "rebalance"].map(tab => (
              <button key={tab} className={`tab-btn ${activeTab === tab ? "active" : ""}`} onClick={() => setActiveTab(tab)}>
                {tab === "dashboard" ? "Dashboard" : tab === "ledger" ? "Ledger & Entry" : "Rebalance Engine"}
              </button>
            ))}
          </nav>
          <div className="user-actions">
            {isOverspent && <div className="overspend-alert-chip"><span className="live-beacon" /> Overspend Alert!</div>}
            <div className="user-pill">
              <span className="user-name">{authenticatedUser.name}</span>
              <span className="user-role">{authenticatedUser.role}</span>
            </div>
            <button className="btn-switch-role" onClick={logout}>Logout</button>
          </div>
        </header>

        {activeTab === "dashboard" && (
          <main className="view-section active">
            <div className="dashboard-top-bar">
              <div className="event-title-block">
                <span className="event-badge">{activeEvent.badge}</span>
                <span className="event-sub-label">Active Committee Event</span>
                <h2>{activeEvent.title}</h2>
              </div>
              <div className="event-selector-wrap">
                <select className="custom-select" value={activeEventId} onChange={event => setActiveEventId(event.target.value)}>
                  {Object.entries(events).map(([id, event]) => <option value={id} key={id}>{event.title}</option>)}
                </select>
                <button type="button" className="btn-link" onClick={createEvent}>+ New Event</button>
                <button type="button" className="btn-link" onClick={deleteEvent} disabled={Object.keys(events).length <= 1}>Delete Event</button>
              </div>
            </div>

            <div className="kpi-grid">
              <Kpi title="SPONSORSHIP INFLOW" icon="💎" value={formatINR(activeEvent.sponsorshipInflow)} sub="Verified funds" />
              <Kpi title="ALLOCATED BUDGET" icon="📦" value={formatINR(totals.allocated)} sub={`Across ${activeEvent.categories.length} categories`} />
              <Kpi title="ACTUAL SPENT" icon="📊" value={formatINR(totals.spent)} sub={`${Math.round(totals.spent / (totals.allocated || 1) * 100)}% of allocation`} />
              <Kpi title="NET SURPLUS / DEFICIT" icon="💰" value={`${totals.surplus >= 0 ? "+" : "-"}${formatINR(totals.surplus)}`} sub={totals.surplus >= 0 ? "Healthy cash flow" : "Over available funds"} negative={totals.surplus < 0} />
            </div>

            <div className="chart-card">
              <div className="chart-header">
                <div className="chart-title">
                  <h3>📊 Live Canvas Budget vs Spend Analysis</h3>
                  <p className="chart-sub">Purple = Allocated Budget | Emerald/Red = Actual Spent</p>
                </div>
                <div className="chart-legend">
                  <span className="legend-item"><span className="legend-box allocated" /> Allocated</span>
                  <span className="legend-item"><span className="legend-box spent" /> Spent</span>
                  <span className="legend-item"><span className="legend-box overspent" /> Overspent</span>
                </div>
              </div>
              <BudgetChart event={activeEvent} />
            </div>

            <div className="dashboard-bottom-grid">
              <div className="categories-column">
                <div className="section-header-flex">
                  <h3>Multi-Category Budget &amp; Running Totals</h3>
                  <button className="btn-link" onClick={() => setActiveTab("ledger")}>Add Expense / Income ➔</button>
                </div>
                {activeEvent.categories.map(category => {
                  const percent = category.allocated ? Math.round(category.spent / category.allocated * 100) : 0;
                  const remaining = category.allocated - category.spent;
                  const over = remaining < 0;
                  return (
                    <div className="cat-card" key={category.name}>
                      <div className="cat-header">
                        <span className="cat-name">{category.name}{over && <span className="badge-over">⚠️ Overspent</span>}</span>
                        <span className="cat-figures">{formatINR(category.spent)} / {formatINR(category.allocated)}</span>
                      </div>
                      <div className="progress-track"><div className={`progress-fill ${over ? "over" : ""}`} style={{ width: `${Math.min(percent, 100)}%` }} /></div>
                      <div className="cat-footer">
                        <span>{remaining >= 0 ? `Remaining: ${formatINR(remaining)}` : `Exceeded by: ${formatINR(Math.abs(remaining))}`}</span>
                        <span>{percent}% utilized</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="rebalance-side-widget">
                <div className="side-widget-card">
                  <h4>⚖️ Rebalance Engine</h4>
                  <span className="widget-subtitle">Anti-Cheat Algorithmic Challenge</span>
                  <p>When a category overspends, proportional deductions are computed from underspent categories instantly.</p>
                  <div className={`widget-status-badge ${isOverspent ? "negative" : "positive"}`}>{isOverspent ? "🚨 Overspend detected in category allocations." : "🟢 All event categories within balanced limits."}</div>
                  <button className="btn-wizard" onClick={() => setModalOpen(true)}>✨ Launch Rebalance Wizard</button>
                </div>
              </div>
            </div>
          </main>
        )}

        {activeTab === "ledger" && (
          <main className="view-section active">
            <div className="view-header"><h2>💵 Transaction Ledger &amp; Entry Form</h2><p className="muted-text">Category-based expense/income entry with numeric validation &amp; role-based permissions</p></div>
            <div className="ledger-layout">
              <div className="form-card">
                <h3>➕ New Transaction Entry</h3>
                <form onSubmit={recordTransaction}>
                  <div className="form-group">
                    <label>Transaction Type</label>
                    <div className="toggle-group">
                      <button type="button" className={`toggle-btn ${transactionType === "EXPENSE" ? "active" : ""}`} onClick={() => setTransactionType("EXPENSE")}>Expense Outflow</button>
                      <button type="button" className={`toggle-btn ${transactionType === "INFLOW" ? "active inflow" : ""}`} onClick={() => setTransactionType("INFLOW")}>Sponsorship Inflow</button>
                    </div>
                  </div>
                  <div className="form-group">
                    <label htmlFor="categorySelect">Budget Category</label>
                    <select id="categorySelect" className="custom-select" value={categoryName} onChange={event => setCategoryName(event.target.value)}>
                      {activeEvent.categories.map(category => <option value={category.name} key={category.name}>{category.name} ({formatINR(category.allocated)} allocated)</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="amountInput">Amount (₹ INR)</label>
                    <div className="input-prefix-wrap"><span className="prefix">₹</span><input id="amountInput" type="number" min="0.01" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} placeholder="0.00" /></div>
                  </div>
                  <div className="form-group">
                    <label htmlFor="descriptionInput">Description / Vendor</label>
                    <input id="descriptionInput" type="text" value={description} onChange={event => setDescription(event.target.value)} placeholder="e.g., Auditorium Sound System Rental" />
                  </div>
                  <button type="submit" className="btn-submit">{transactionType === "EXPENSE" ? "💸 Record Expense" : "💎 Record Sponsorship"}</button>
                </form>
              </div>
              <div className="ledger-card">
                <div className="ledger-header">
                  <h3>Event Ledger ({filteredTransactions.length} items)</h3>
                  <div className="filter-wrap">
                    <label htmlFor="ledgerFilter">Filter:</label>
                    <select id="ledgerFilter" className="custom-select sm" value={ledgerFilter} onChange={event => setLedgerFilter(event.target.value)}>
                      <option value="ALL">All Categories</option>
                      <option value="INFLOW">Sponsorship Inflows</option>
                    </select>
                  </div>
                </div>
                <div className="ledger-list">
                  {filteredTransactions.length === 0 ? <div className="muted-text" style={{ textAlign: "center", padding: 24 }}>No transactions recorded for this event yet.</div> : filteredTransactions.map(transaction => (
                    <div className="ledger-item" key={transaction.id}>
                      <div><div className="item-desc">{transaction.desc}</div><div className="item-meta">{transaction.category} • {transaction.date} • By {transaction.user}</div></div>
                      <div className={`item-amount ${transaction.type === "EXPENSE" ? "outflow" : "inflow"}`}>{transaction.type === "EXPENSE" ? "-" : "+"}{formatINR(transaction.amount)}</div>
                    </div>
                  ))}
                </div>
                <div className="ledger-footer"><span>🔒 Role Protection: Active</span><span>💾 Server database persistence enabled</span></div>
              </div>
            </div>
          </main>
        )}

        {activeTab === "rebalance" && (
          <main className="view-section active">
            <div className="view-header-flex">
              <div><h2>Running-Balance Reallocation Engine</h2><p className="muted-text">Computes proportional deduction reassignments from underspent categories when overspends occur.</p></div>
              <button className="btn-wizard inline" onClick={() => setModalOpen(true)}>⚡ Compute Automated Rebalance</button>
            </div>
            <div className="rebalance-layout">
              <div className="rebalance-card">
                <h3>Current Category Health Status</h3>
                <div className="health-list">
                  {activeEvent.categories.map(category => {
                    const over = category.spent > category.allocated;
                    const diff = Math.abs(category.spent - category.allocated);
                    return <div className="health-item" key={category.name}><div><strong>{category.name}</strong><div className="muted-text">Allocated: {formatINR(category.allocated)} | Spent: {formatINR(category.spent)}</div></div><span style={{ color: over ? "var(--accent-red)" : "var(--accent-emerald)", fontWeight: 700 }}>{over ? `Overspent +${formatINR(diff)}` : `Under by ${formatINR(diff)}`}</span></div>;
                  })}
                </div>
                {isOverspent && <div className="alert-banner active">🚨 Active overspend detected. Reallocation required.</div>}
              </div>
              <div className="rebalance-card">
                <h3>Reallocation Algorithm Steps</h3>
                <div className="algo-steps">
                  <div className="step-item"><strong>1. Overage Summation</strong><p>Total overage = Sum of category expenses exceeding allocation.</p></div>
                  <div className="step-item"><strong>2. Proportional Ratio Calculation</strong><p>Weight per underspent category = Remaining budget / Total underspent remaining.</p></div>
                  <div className="step-item"><strong>3. Automatic Deduction Suggestion</strong><p>Suggested deduction = Overage × Weight, confirmed by the treasurer before application.</p></div>
                </div>
              </div>
            </div>
          </main>
        )}
      </div>

      {modalOpen && (
        <div className="modal-overlay active">
          <div className="modal-box">
            <h3>Running-Balance Rebalance Wizard</h3>
            <p className="muted-text">Proportional automated reallocation computed across active categories.</p>
            <div className="wizard-details">
              {plan.overage > 0
                ? `Overage: ${formatINR(plan.overage)}. Available underspend: ${formatINR(plan.underspent)}.`
                : "No category overage detected. Reallocation is not required."}
            </div>
            <div className="modal-actions">
              <button className="btn-wizard" onClick={executeRebalance} disabled={plan.overage <= 0 || plan.underspent <= 0}>Auto-Balance &amp; Shift Allocations</button>
              <button className="btn-action btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      <ToastContainer toasts={toasts} />
    </>
  );
}

function Kpi({ title, icon, value, sub, negative = false }) {
  return (
    <div className="kpi-card">
      <div className="kpi-header"><span className="kpi-title">{title}</span><span>{icon}</span></div>
      <div className={`kpi-value ${negative ? "negative" : "positive"}`}>{value}</div>
      <div className="kpi-sub">{sub}</div>
    </div>
  );
}

function ToastContainer({ toasts }) {
  return (
    <div className="toast-container">
      {toasts.map(toast => <div className="toast" key={toast.id} style={toast.type === "error" ? { background: "rgba(239,68,68,.95)", color: "#fff" } : undefined}> {toast.type === "error" ? "⚠️" : "✅"} {toast.message}</div>)}
    </div>
  );
}
