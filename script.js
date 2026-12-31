/* =========================================================
   FinTrack - Personal Finance Dashboard
   1. Helpers   2. Data & storage   3. Calculations
   4. Rendering 5. Charts           6. Forms & buttons
   7. Accounts  8. Assets & debts   9. Net worth
   10. Debt calculator  11. Health score  12. Simulator
   13. Reports  14. Backup
   ========================================================= */
'use strict';

/* ---------- 1. Helpers ---------- */
const STORAGE_KEY = 'fintrack-data-v1';
const CATEGORIES = ['Food', 'Shopping', 'Transport', 'Education', 'Entertainment', 'Bills', 'Health', 'Other'];
const COLORS = ['#7c4ddb', '#e0568a', '#2f80ed', '#14a077', '#e59a17', '#dc4c4c', '#17a2b8', '#8a84a3'];
const MAX_AMOUNT = 1000000000;
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];
const ASSET_CATEGORIES = ['Cash & Bank', 'Emergency Fund', 'Fixed Deposit', 'Mutual Funds', 'Stocks', 'Gold', 'Retirement', 'Property', 'Vehicle', 'Other'];
const INVESTMENTS = ['Fixed Deposit', 'Mutual Funds', 'Stocks', 'Gold', 'Retirement'];
const PAGE_TITLES = {
  dashboard: 'Dashboard', income: 'Income', expenses: 'Expenses', budget: 'Budget',
  savings: 'Savings Tracker', accounts: 'Accounts & Transfers', assets: 'Assets', liabilities: 'Liabilities',
  networth: 'Net Worth', debtcalc: 'Debt Payoff Calculator', health: 'Financial Health Score', simulator: 'Financial Simulator', transactions: 'Transaction History', reports: 'Reports & Analytics', profile: 'Profile & Settings'
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = (n) => String(n).padStart(2, '0');

// Dates are built from local time, so "today" is correct in every time zone
const dateString = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => dateString(new Date());
const thisMonth = () => today().slice(0, 7);

function monthShift(offset) {
  const now = new Date();
  return dateString(new Date(now.getFullYear(), now.getMonth() + offset, 1)).slice(0, 7);
}
function monthName(key, short) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: short ? 'short' : 'long', year: 'numeric' });
}
function niceDate(value) {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
// Adds calendar months, keeping the day inside the month (31 Jan + 1 = 28/29 Feb)
function addMonths(value, count) {
  const [y, m, d] = value.split('-').map(Number);
  const last = new Date(y, m - 1 + count + 1, 0).getDate();
  return dateString(new Date(y, m - 1 + count, Math.min(d, last)));
}
const monthIndex = (value) => Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));
const isDate = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  return dateString(new Date(y, m - 1, d)) === v;
};
// Stops text typed by the user from being read as HTML
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function money(value) {
  const locale = data.currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, { style: 'currency', currency: data.currency, maximumFractionDigits: 2 }).format(value);
}
// Adds money in whole paise/cents to avoid errors such as 0.1 + 0.2
const sum = (list) => list.reduce((total, item) => total + Math.round(item.amount * 100), 0) / 100;
const minus = (a, ...rest) => rest.reduce((t, n) => t - Math.round(n * 100), Math.round(a * 100)) / 100;

/* ---------- 2. Data & storage ---------- */
const mainAccount = () => ({ id: 'main', name: 'Main account', opening: 0 });

function sampleData() {
  const transactions = [];
  const todayDay = new Date().getDate();
  // Six months of examples. Current-month dates never go past today.
  for (let offset = -5; offset <= 0; offset++) {
    const month = monthShift(offset);
    const day = (d) => month + '-' + pad(offset === 0 ? Math.min(d, todayDay) : d);
    const extra = (offset + 5) * 350;
    const add = (type, title, amount, d, category, note = '') =>
      transactions.push({ id: makeId(), type, title, amount, date: day(d), category, note, account: 'main' });

    add('income', 'Salary', 65000, 1, 'Salary', 'Monthly salary');
    if (offset % 2 === 0) add('income', 'Freelance', 8000 + extra, 14, 'Freelance', 'Website project');
    add('expense', 'House rent', 14000, 3, 'Bills');
    add('expense', 'Car loan EMI', 8500, 5, 'Bills');
    add('expense', 'Education loan EMI', 3000, 6, 'Education');
    add('expense', 'Electricity and internet', 2600 + extra / 5, 7, 'Bills');
    add('expense', 'Groceries', 6200 + extra, 9, 'Food');
    add('expense', 'Metro and fuel', 2400, 12, 'Transport');
    add('expense', 'Clothes', 2800 + extra, 18, 'Shopping');
    add('expense', 'Online course', 1500, 20, 'Education');
    add('expense', 'Movie night', 900, 24, 'Entertainment');
  }

  const goal = (name, target, parts, months, monthly) => ({
    id: makeId(), name, target, monthly, targetDate: addMonths(today(), months),
    history: parts.map(([offset, amount]) => ({ amount, account: 'main', date: offset === 0 ? today() : monthShift(offset) + '-05' }))
  });
  const asset = (name, category, value, monthsAgo) => ({ id: makeId(), name, category, value, date: addMonths(today(), -monthsAgo) });
  const debt = (name, original, outstanding, rate, emi, dueDay) =>
    ({ id: makeId(), name, original, outstanding, rate, emi, due: addMonths(thisMonth() + '-' + pad(dueDay), 1) });
  const transfer = (to, amount, offset, note) =>
    ({ id: makeId(), from: 'main', to, amount, date: monthShift(offset) + '-02', note });

  // Eleven earlier months of net-worth history (the current month is recorded live)
  const snapshots = {};
  for (let offset = -11; offset < 0; offset++) {
    snapshots[monthShift(offset)] = { assets: 940000 + offset * 9000, liabilities: 370000 - offset * 8200 };
  }

  return {
    transactions,
    goals: [
      goal('Emergency fund', 100000, [[-4, 15000], [-2, 15000], [0, 10000]], 12, 6000),
      goal('New laptop', 70000, [[-3, 12000], [-1, 10000]], 8, 5000),
      goal('Goa holiday', 30000, [[-1, 8000]], 10, 2500)
    ],
    budgets: { [thisMonth()]: 55000 },
    accounts: [mainAccount(), { id: 'bank', name: 'Savings account', opening: 0 }, { id: 'cash', name: 'Cash', opening: 0 }],
    transfers: [transfer('bank', 10000, -2, 'Monthly set-aside'), transfer('cash', 3000, -1, 'ATM withdrawal')],
    assets: [
      asset('Savings bank balance', 'Cash & Bank', 85000, 30),
      asset('Index fund', 'Mutual Funds', 180000, 26),
      asset('Fixed deposit', 'Fixed Deposit', 120000, 14),
      asset('Gold', 'Gold', 90000, 40),
      asset('Car', 'Vehicle', 450000, 24)
    ],
    liabilities: [debt('Car loan', 450000, 280000, 9.5, 8500, 5), debt('Education loan', 150000, 90000, 8, 3000, 6)],
    snapshots,
    profile: { name: 'Alex Kumar', email: 'alex@example.com' },
    currency: 'INR',
    theme: 'light'
  };
}

// Upgrades data saved by the earlier version without changing any existing records
function migrate(saved) {
  saved.budgets = saved.budgets || {};
  if (!Array.isArray(saved.accounts) || !saved.accounts.length) saved.accounts = [mainAccount()];
  if (!saved.accounts.some((a) => a.id === 'main')) saved.accounts.unshift(mainAccount());
  ['transfers', 'assets', 'liabilities'].forEach((key) => { if (!Array.isArray(saved[key])) saved[key] = []; });
  saved.snapshots = saved.snapshots || {};
  saved.transactions.forEach((t) => { t.account = t.account || 'main'; });
  saved.goals.forEach((g) => {
    g.history = g.history || [];
    g.history.forEach((h) => { h.account = h.account || 'main'; });
    g.targetDate = g.targetDate || '';
    g.monthly = g.monthly || 0;
  });
  if (!CURRENCIES.includes(saved.currency)) saved.currency = 'INR';
  return saved;
}

function loadData() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    const saved = JSON.parse(raw);
    if (saved && Array.isArray(saved.transactions) && Array.isArray(saved.goals) && saved.profile) {
      // Keep one untouched copy of the old data, just in case
      if (!saved.accounts) localStorage.setItem(STORAGE_KEY + '-before-upgrade', raw);
      return migrate(saved);
    }
  } catch (error) {
    console.warn('Could not read saved data', error);
  }
  // Never silently overwrite data that could not be read
  try { if (raw) localStorage.setItem(STORAGE_KEY + '-unreadable', raw); } catch (error) { /* storage blocked */ }
  return null;
}

let data = loadData() || sampleData();

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    toast('This browser is blocking storage, so changes will not be saved.');
  }
}

/* ---------- 3. Calculations ---------- */
const ofType = (type) => data.transactions.filter((t) => t.type === type);
const inMonth = (list, month) => list.filter((t) => t.date.startsWith(month));
const newestFirst = (list) => [...list].sort((a, b) => b.date.localeCompare(a.date));
const goalSaved = (goal) => sum(goal.history);
const totalSaved = () => sum(data.goals.map((g) => ({ amount: goalSaved(g) })));
const balance = () => minus(sum(data.accounts.map((a) => ({ amount: a.opening }))) + sum(ofType('income')), sum(ofType('expense')), totalSaved());

// Money in one account: opening + income - expenses - goal savings +/- transfers
function accountBalance(id, ignoreTransfer) {
  const moves = [{ amount: data.accounts.find((a) => a.id === id)?.opening || 0 }];
  data.transactions.filter((t) => t.account === id).forEach((t) => moves.push({ amount: t.type === 'income' ? t.amount : -t.amount }));
  data.goals.forEach((g) => g.history.filter((h) => h.account === id).forEach((h) => moves.push({ amount: -h.amount })));
  data.transfers.filter((t) => t.id !== ignoreTransfer).forEach((t) => {
    if (t.from === id) moves.push({ amount: -t.amount });
    if (t.to === id) moves.push({ amount: t.amount });
  });
  return sum(moves);
}
const accountName = (id) => data.accounts.find((a) => a.id === id)?.name || 'Deleted account';

const totalAssets = () => sum(data.assets.map((a) => ({ amount: a.value })));
const totalDebts = () => sum(data.liabilities.map((l) => ({ amount: l.outstanding })));
const totalEmi = () => sum(data.liabilities.map((l) => ({ amount: l.emi })));
const netWorth = () => minus(totalAssets(), totalDebts());

function monthSummary(month) {
  const income = sum(inMonth(ofType('income'), month));
  const expense = sum(inMonth(ofType('expense'), month));
  const saved = sum(inMonth(data.goals.flatMap((g) => g.history), month));
  return { income, expense, saved };
}
function categoryTotals(list) {
  return CATEGORIES
    .map((name, i) => ({ name, color: COLORS[i], total: sum(list.filter((t) => t.category === name)) }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
}
function budgetStatus(month) {
  const limit = data.budgets[month] || 0;
  const spent = sum(inMonth(ofType('expense'), month));
  const percent = limit ? (spent / limit) * 100 : 0;
  return { limit, spent, percent, left: minus(limit, spent) };
}
function budgetAlert(month) {
  const b = budgetStatus(month);
  if (!b.limit) return '';
  if (b.spent > b.limit) {
    return `<div class="alert danger" role="alert">⚠ Budget exceeded for ${monthName(month)}: you are over by ${money(-b.left)}.</div>`;
  }
  if (b.percent >= 80) {
    return `<div class="alert warning" role="alert">⚠ You have used ${Math.floor(b.percent)}% of your ${monthName(month)} budget. ${money(b.left)} left.</div>`;
  }
  return '';
}

/* ---------- 4. Rendering ---------- */
function tableHtml(list, showType) {
  if (!list.length) return '<p class="empty">No records to show yet.</p>';
  const rows = list.map((t) => {
    const isIncome = t.type === 'income';
    const description = isIncome ? (t.note || t.title) : t.title;
    return `<tr>
      <td data-label="Date">${niceDate(t.date)}</td>
      <td data-label="Description"><span>${escapeHtml(description)}<span class="note">${escapeHtml(accountName(t.account))}</span></span></td>
      <td data-label="Category"><span class="badge">${escapeHtml(t.category)}</span></td>
      ${showType ? `<td data-label="Type">${isIncome ? 'Income' : 'Expense'}</td>` : ''}
      <td data-label="Amount" class="num ${isIncome ? 'green' : 'red'}">${isIncome ? '+' : '−'}${money(t.amount)}</td>
      <td data-label="Actions"><span class="actions">
        <button type="button" class="btn btn-ghost btn-small" data-action="edit" data-id="${t.id}">Edit</button>
        <button type="button" class="btn btn-ghost btn-small red" data-action="delete" data-id="${t.id}">Delete</button>
      </span></td>
    </tr>`;
  }).join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th>Date</th><th>Description</th><th>Category</th>${showType ? '<th>Type</th>' : ''}<th class="num">Amount</th><th class="num">Actions</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

// Fills a <select> and keeps the current choice when possible
function setOptions(select, options, fallback) {
  const previous = select.value;
  select.innerHTML = options.map(([v, label]) => `<option value="${escapeHtml(v)}">${escapeHtml(label)}</option>`).join('');
  const values = options.map(([v]) => v);
  select.value = values.includes(previous) ? previous : fallback;
}

function updateSelects() {
  const months = new Set(Object.keys(data.budgets));
  for (let i = 0; i < 12; i++) months.add(monthShift(-i));
  data.transactions.forEach((t) => months.add(t.date.slice(0, 7)));
  const monthOptions = [...months].sort().reverse().map((m) => [m, monthName(m)]);

  $$('.month-select').forEach((s) => setOptions(s, monthOptions, thisMonth()));
  const accountOptions = data.accounts.map((a) => [a.id, a.name]);
  $$('.account-select').forEach((s) => setOptions(s, accountOptions, (s.hasAttribute('data-second') && data.accounts[1] ? data.accounts[1] : data.accounts[0]).id));
  const years = [...new Set([thisMonth(), ...data.transactions.map((t) => t.date)].map((d) => d.slice(0, 4)))].sort().reverse();
  setOptions($('#reportYear'), years.map((y) => [y, y]), thisMonth().slice(0, 4));
  setOptions($('#calcLiability'), [['', 'Enter values myself'], ...data.liabilities.map((l) => [l.id, l.name])], '');
  setOptions($('#filterMonth'), [['', 'All months'], ...monthOptions], '');
  setOptions($('#pieMonth'), [['', 'All time'], ...monthOptions], '');
  const categories = [...new Set([...CATEGORIES, ...data.transactions.map((t) => t.category)])];
  setOptions($('#filterCategory'), [['', 'All categories'], ...categories.map((c) => [c, c])], '');
}

function renderDashboard() {
  const first = data.profile.name.split(' ')[0];
  $('#welcome').textContent = `Welcome back, ${first}!`;
  $('#todayText').textContent = `Here is your money at a glance, ${niceDate(today())}.`;
  $('#totalBalance').textContent = money(balance());
  $('#totalBalance').className = balance() < 0 ? 'red' : '';
  $('#totalIncome').textContent = money(sum(ofType('income')));
  $('#totalExpense').textContent = money(sum(ofType('expense')));
  $('#totalSavings').textContent = money(totalSaved());
  $('#dashAlert').innerHTML = budgetAlert(thisMonth());

  const m = monthSummary($('#dashMonth').value);
  $('#monthStats').innerHTML = [
    ['Income', m.income, 'green'], ['Expenses', m.expense, 'red'],
    ['Saved to goals', m.saved, 'blue'], ['Left over', minus(m.income, m.expense, m.saved), 'purple']
  ].map(([label, value, color]) => `<div><span class="muted">${label}</span><strong class="${color}">${money(value)}</strong></div>`).join('');

  $('#recentTable').innerHTML = tableHtml(newestFirst(data.transactions).slice(0, 5), true);
  $('#dashNetWorth').textContent = money(netWorth());
  $('#dashAssets').textContent = money(totalAssets());
  $('#dashDebts').textContent = `Liabilities: ${money(totalDebts())}`;
  const health = healthScore();
  $('#dashScore').textContent = health.ready ? `${health.score} / 100` : 'Not enough data';
}

function renderHistories() {
  $('#incomeTable').innerHTML = tableHtml(newestFirst(ofType('income')), false);
  $('#expenseTable').innerHTML = tableHtml(newestFirst(ofType('expense')), false);
  $('#incomeSum').textContent = 'Total: ' + money(sum(ofType('income')));
  $('#expenseSum').textContent = 'Total: ' + money(sum(ofType('expense')));
}

function filteredTransactions() {
  const query = $('#search').value.trim().toLowerCase();
  const type = $('#filterType').value;
  const category = $('#filterCategory').value;
  const month = $('#filterMonth').value;
  return newestFirst(data.transactions).filter((t) =>
    (!query || [t.title, t.note, t.category].join(' ').toLowerCase().includes(query)) &&
    (!type || t.type === type) &&
    (!category || t.category === category) &&
    (!month || t.date.startsWith(month)));
}
function renderTransactions() {
  const list = filteredTransactions();
  $('#resultCount').textContent = `Showing ${list.length} of ${data.transactions.length} transactions`;
  $('#allTable').innerHTML = tableHtml(list, true);
}

function renderBudget() {
  const month = $('#budgetMonth').value;
  const b = budgetStatus(month);
  $('#budgetTotal').textContent = b.limit ? money(b.limit) : 'Not set';
  $('#budgetSpent').textContent = money(b.spent);
  $('#budgetLeft').textContent = b.limit ? money(b.left) : '—';
  $('#budgetLeft').className = b.left < 0 && b.limit ? 'red' : 'green';
  $('#budgetPercent').textContent = b.limit ? `${b.percent.toFixed(1)}%` : 'No budget set';
  const bar = $('#budgetBar');
  bar.style.width = Math.min(b.percent, 100) + '%';
  bar.className = b.spent > b.limit && b.limit ? 'over' : b.percent >= 80 ? 'warn' : '';
  $('#budgetAlert').innerHTML = budgetAlert(month);
  $('#removeBudget').disabled = !b.limit;

  const totals = categoryTotals(inMonth(ofType('expense'), month));
  $('#categoryBars').innerHTML = totals.length ? totals.map((c) => {
    const share = (c.total / (b.limit || b.spent)) * 100;
    return `<div class="bar-row"><div><span>${c.name}</span><span>${money(c.total)} (${share.toFixed(1)}% of ${b.limit ? 'budget' : 'spending'})</span></div>
      <div class="progress"><span style="width:${Math.min(share, 100)}%;background:${c.color}"></span></div></div>`;
  }).join('') : '<p class="empty">No expenses in this month.</p>';
}

function renderSavings() {
  $('#goalList').innerHTML = data.goals.length ? data.goals.map((g) => {
    const saved = goalSaved(g);
    const percent = Math.min((saved / g.target) * 100, 100);
    return `<article class="card goal">
      <h3>${escapeHtml(g.name)}</h3>
      <p><strong>${money(saved)}</strong> <span class="muted">of ${money(g.target)}</span></p>
      <div class="progress"><span style="width:${percent}%"></span></div>
      <p class="muted">${Math.floor(percent)}% · ${saved >= g.target ? 'Goal reached 🎉' : money(minus(g.target, saved)) + ' to go'}</p>
      ${projectionHtml(g)}
      <div class="filters">
        <button type="button" class="btn btn-primary btn-small" data-action="deposit" data-id="${g.id}">Add money</button>
        <button type="button" class="btn btn-ghost btn-small" data-action="withdraw" data-id="${g.id}" ${saved <= 0 ? 'disabled' : ''}>Withdraw</button>
        <button type="button" class="btn btn-ghost btn-small" data-action="edit-goal" data-id="${g.id}">Edit</button>
        <button type="button" class="btn btn-ghost btn-small red" data-action="delete-goal" data-id="${g.id}">Delete</button>
      </div>
    </article>`;
  }).join('') : '<div class="card empty">No savings goals yet. Create your first one above.</div>';

  const target = sum(data.goals.map((g) => ({ amount: g.target })));
  const saved = totalSaved();
  $('#savingsReport').innerHTML = data.goals.length
    ? `<p>You have saved <strong>${money(saved)}</strong> of <strong>${money(target)}</strong> (${Math.floor((saved / target) * 100)}%) across ${data.goals.length} goal(s).</p>` +
      data.goals.map((g) => `<p class="muted">${escapeHtml(g.name)}: ${money(goalSaved(g))} of ${money(g.target)}</p>`).join('')
    : '<p class="empty">No savings goals yet.</p>';
}

function renderProfile() {
  const { name, email } = data.profile;
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  $('#avatar').textContent = initials;
  $('#avatarLarge').textContent = initials;
  $('#profileName').textContent = name;
  $('#profileEmail').textContent = email;
  $('#profileStats').textContent = `${data.transactions.length} transactions · ${data.goals.length} savings goals`;
  const form = $('#profileForm');
  form.elements.name.value = name;
  form.elements.email.value = email;
  $('#currency').value = data.currency;
  $('#themeToggle').textContent = data.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
}

function renderPieSummary() {
  const month = $('#pieMonth').value;
  const totals = categoryTotals(inMonth(ofType('expense'), month));
  const all = sum(totals.map((c) => ({ amount: c.total })));
  $('#pieSummary').innerHTML = totals.length
    ? totals.map((c) => `<p class="muted">${c.name}: ${money(c.total)} (${((c.total / all) * 100).toFixed(1)}%)</p>`).join('')
    : '<p class="empty">No expenses for this period.</p>';
}

// Refreshes every part of the app after any change
function renderAll() {
  document.body.classList.toggle('dark', data.theme === 'dark');
  updateSelects();
  renderDashboard();
  renderHistories();
  renderTransactions();
  renderBudget();
  fillBudgetInput();
  renderSavings();
  renderProfile();
  renderPieSummary();
  renderAccounts();
  renderAssets();
  renderLiabilities();
  renderNetWorth();
  renderHealth();
  renderSimulator();
  renderReport();
  renderDebtResult();
  renderCharts();
}
function commit(message) {
  recordSnapshot();
  saveData();
  renderAll();
  if (message) toast(message);
}

/* ---------- 5. Charts (drawn as SVG, so they work offline and print sharply) ---------- */
function shortNumber(n) {
  const units = data.currency === 'INR' ? [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'k']] : [[1e9, 'B'], [1e6, 'M'], [1e3, 'k']];
  const unit = units.find(([size]) => Math.abs(n) >= size);
  return unit ? +(n / unit[0]).toFixed(2) + unit[1] : String(+n.toFixed(2));
}
const legendHtml = (items) => `<div class="legend">${items.map((i) => `<span><i style="background:${i.color}"></i>${escapeHtml(i.name)}</span>`).join('')}</div>`;

/* type: 'bar' | 'line' | 'pie'. series: [{ name, color, values, dashed }]. A null value leaves a gap. */
function drawChart(id, { type, labels, series, colors, stacked }, hasData = true) {
  const box = document.getElementById(id);
  if (!box) return;
  if (!hasData) { box.innerHTML = '<div class="chart-message">No data to chart yet.</div>'; return; }
  const W = Math.max(box.clientWidth || 600, 260);
  const H = Math.max((box.clientHeight || 300) - 34, 180);
  const tip = (text) => `<title>${escapeHtml(text)}</title>`;

  if (type === 'pie') {
    const values = series[0].values;
    const total = values.reduce((a, b) => a + b, 0);
    const cx = W / 2, cy = H / 2, r = Math.min(W, H) / 2 - 4;
    let angle = -Math.PI / 2;
    const point = (a) => `${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}`;
    const slices = values.map((v, i) => {
      const next = angle + (v / total) * Math.PI * 2;
      const label = tip(`${labels[i]}: ${money(v)} (${((v / total) * 100).toFixed(1)}%)`);
      const shape = v === total
        ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${colors[i]}">${label}</circle>`
        : `<path d="M${cx} ${cy}L${point(angle)}A${r} ${r} 0 ${next - angle > Math.PI ? 1 : 0} 1 ${point(next)}Z" fill="${colors[i]}">${label}</path>`;
      angle = next;
      return shape;
    }).join('');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${slices}</svg>` + legendHtml(labels.map((name, i) => ({ name, color: colors[i] })));
    return;
  }

  // Y axis range: bars always include zero
  const all = stacked
    ? labels.map((_, i) => series.reduce((t, s) => t + (s.values[i] || 0), 0))
    : series.flatMap((s) => s.values).filter((v) => v !== null);
  let low = Math.min(...all, 0), high = Math.max(...all, 0);
  if (type === 'line' && Math.min(...all) > 0) low = Math.min(...all) * 0.9;
  if (high === low) high = low + 1;
  const rough = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].find((n) => n * power >= rough) * power;
  low = Math.floor(low / step) * step;
  high = Math.ceil(high / step) * step;

  const left = 52, right = 8, top = 8, bottom = 24;
  const plotW = W - left - right, plotH = H - top - bottom;
  const y = (v) => top + plotH - ((v - low) / (high - low)) * plotH;
  const slot = plotW / labels.length;
  const x = (i) => left + slot * (i + 0.5);
  let svg = '';
  for (let v = low; v <= high + step / 2; v += step) {
    svg += `<line class="gridline" x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${shortNumber(v)}</text>`;
  }
  const every = Math.ceil(58 / slot); // skip labels on narrow screens
  labels.forEach((label, i) => {
    if ((labels.length - 1 - i) % every === 0) svg += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${escapeHtml(label)}</text>`;
  });

  if (type === 'bar') {
    const width = Math.min((slot * 0.7) / (stacked ? 1 : series.length), 42);
    labels.forEach((label, i) => {
      let base = 0;
      series.forEach((s, j) => {
        const v = s.values[i] || 0;
        const from = stacked ? base : 0, to = from + v;
        base = to;
        const bx = stacked ? x(i) - width / 2 : x(i) - (width * series.length) / 2 + width * j;
        svg += `<rect x="${bx}" y="${Math.min(y(from), y(to))}" width="${Math.max(width - 2, 1)}" height="${Math.abs(y(from) - y(to))}" rx="3" fill="${s.color}">${tip(`${label} · ${s.name}: ${money(v)}`)}</rect>`;
      });
    });
  } else {
    series.forEach((s) => {
      let path = '', pen = 'M', dots = '';
      s.values.forEach((v, i) => {
        if (v === null) { pen = 'M'; return; }
        path += `${pen}${x(i)} ${y(v)}`;
        pen = 'L';
        dots += `<circle cx="${x(i)}" cy="${y(v)}" r="${labels.length > 24 ? 2 : 4}" fill="${s.color}">${tip(`${labels[i]} · ${s.name}: ${money(v)}`)}</circle>`;
      });
      svg += `<path d="${path}" fill="none" stroke="${s.color}" stroke-width="2.5" ${s.dashed ? 'stroke-dasharray="6 5"' : ''}/>${dots}`;
    });
  }
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${svg}</svg>` + legendHtml(series);
}

function incomeExpenseChart(id, months) {
  const summaries = months.map(monthSummary);
  drawChart(id, {
    type: 'bar',
    labels: months.map((m) => monthName(m, true).replace(/ 20/, " '")),
    series: [
      { name: 'Income', color: '#7c4ddb', values: summaries.map((s) => s.income) },
      { name: 'Expenses', color: '#c4aaf5', values: summaries.map((s) => s.expense) }
    ]
  }, summaries.some((s) => s.income || s.expense));
}
const lastMonths = (count) => Array.from({ length: count }, (_, i) => monthShift(i - count + 1));

// Draws only the charts on the page you are looking at (hidden elements have no size)
function renderCharts() {
  const page = currentPage();
  if (page === 'dashboard') incomeExpenseChart('dashChart', lastMonths(6));
  if (page === 'networth') netWorthChart('nwChart');
  if (page === 'debtcalc') debtChart();
  if (page === 'simulator') simulatorCharts();
  if (page !== 'reports') return;

  reportChart();
  incomeExpenseChart('barChart', lastMonths(6));
  const totals = categoryTotals(inMonth(ofType('expense'), $('#pieMonth').value));
  drawChart('pieChart', { type: 'pie', labels: totals.map((c) => c.name), colors: totals.map((c) => c.color), series: [{ values: totals.map((c) => c.total) }] }, totals.length > 0);
  drawChart('savingsChart', {
    type: 'bar', stacked: true,
    labels: data.goals.map((g) => g.name.length > 14 ? g.name.slice(0, 13) + '…' : g.name),
    series: [
      { name: 'Saved', color: '#7c4ddb', values: data.goals.map(goalSaved) },
      { name: 'Remaining', color: '#c4aaf5', values: data.goals.map((g) => Math.max(minus(g.target, goalSaved(g)), 0)) }
    ]
  }, data.goals.length > 0);
}

/* ---------- 6. Navigation, forms and buttons ---------- */
let activePage = 'dashboard';
const currentPage = () => activePage;

function showPage(name) {
  activePage = PAGE_TITLES[name] ? name : 'dashboard';
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === 'page-' + activePage));
  $$('.sidebar a').forEach((a) => a.classList.toggle('active', a.dataset.page === activePage));
  $('#pageTitle').textContent = PAGE_TITLES[activePage];
  closeMenu();
  window.scrollTo(0, 0);
  renderCharts();
}
function goTo(name) {
  try { history.pushState(null, '', '#' + name); } catch (error) { /* some previews block this */ }
  showPage(name);
}
function closeMenu() {
  $('#sidebar').classList.remove('open');
  $('#overlay').classList.remove('show');
}

let toastTimer;
function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 2600);
}

/* Validation: each function returns an error message, or '' if the value is fine */
function checkAmount(value) {
  const text = String(value).trim();
  if (!text) return 'Please enter an amount.';
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return 'Enter a positive number with up to 2 decimals.';
  if (Number(text) <= 0) return 'Amount must be greater than zero.';
  if (Number(text) > MAX_AMOUNT) return 'That amount is too large.';
  return '';
}
function checkDate(value) {
  if (!value) return 'Please choose a date.';
  if (value < '2000-01-01') return 'Date must be in the year 2000 or later.';
  if (value > today()) return 'Date cannot be in the future.';
  return '';
}
function checkTransaction(values) {
  if (!values.title.trim()) return 'Please enter a name or source.';
  return checkAmount(values.amount) || checkDate(values.date);
}
const formValues = (form) => Object.fromEntries(new FormData(form));
const showError = (form, message) => { form.querySelector('.error').textContent = message; };

function buildTransaction(type, values, id) {
  const title = values.title.trim();
  return {
    id, type, title,
    amount: Number(values.amount),
    date: values.date,
    category: type === 'income' ? title : values.category,
    note: (values.note || '').trim(),
    account: values.account || 'main'
  };
}

function handleAdd(form, type) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const values = formValues(form);
    const error = checkTransaction(values);
    showError(form, error);
    if (error) return;
    data.transactions.push(buildTransaction(type, values, makeId()));
    form.reset();
    form.elements.date.value = today();
    commit(type === 'income' ? 'Income added' : 'Expense added');
  });
}

/* ----- Popup ----- */
let modalSubmit = null;
let modalOpener = null;

function openModal(title, fieldsHtml, buttonText, onSubmit, danger) {
  modalOpener = document.activeElement;
  modalSubmit = onSubmit;
  $('#modalTitle').textContent = title;
  $('#modalForm').innerHTML = `${fieldsHtml}<p class="error" role="alert"></p>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" data-close>Cancel</button>
      <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${buttonText}</button>
    </div>`;
  $('#modal').hidden = false;
  const firstField = $('#modalForm input, #modalForm select') || $('#modalForm [data-close]');
  firstField.focus();
}
function closeModal() {
  $('#modal').hidden = true;
  modalSubmit = null;
  if (modalOpener && modalOpener.isConnected) modalOpener.focus();
}
const confirmAction = (title, message, buttonText, action) =>
  openModal(title, `<p>${escapeHtml(message)}</p>`, buttonText, () => { action(); return ''; }, true);

const field = (label, name, type, value, max) =>
  `<label>${label}<input name="${name}" type="${type}" value="${escapeHtml(value)}" ${type === 'number' ? 'step="0.01" min="0"' : 'maxlength="80"'} ${max ? `max="${max}"` : ''}></label>`;
const selectField = (label, name, options, selected) =>
  `<label>${label}<select name="${name}">${options.map(([v, text]) => `<option value="${escapeHtml(v)}" ${v === selected ? 'selected' : ''}>${escapeHtml(text)}</option>`).join('')}</select></label>`;

/* ----- Transaction buttons ----- */
function editTransaction(id) {
  const t = data.transactions.find((x) => x.id === id);
  if (!t) return;
  const isIncome = t.type === 'income';
  let fields = field(isIncome ? 'Income source' : 'Expense name', 'title', 'text', t.title) +
    field('Amount', 'amount', 'number', t.amount) + field('Date', 'date', 'date', t.date, today());
  fields += isIncome ? field('Description', 'note', 'text', t.note)
    : selectField('Category', 'category', CATEGORIES.map((c) => [c, c]), t.category);
  fields += selectField('Account', 'account', data.accounts.map((a) => [a.id, a.name]), t.account);

  openModal(isIncome ? 'Edit income' : 'Edit expense', fields, 'Save changes', (values) => {
    const error = checkTransaction(values);
    if (error) return error;
    const updated = buildTransaction(t.type, values, t.id);
    if (!isIncome) updated.note = t.note;
    Object.assign(t, updated);
    commit('Record updated');
    return '';
  });
}
function deleteTransaction(id) {
  const t = data.transactions.find((x) => x.id === id);
  if (!t) return;
  confirmAction('Delete record?', `"${t.title}" of ${money(t.amount)} will be removed.`, 'Delete', () => {
    data.transactions = data.transactions.filter((x) => x.id !== id);
    commit('Record deleted');
  });
}

/* ----- Savings goal buttons ----- */
// Saved amount that came from one account (withdrawals go back where the money came from)
const savedFrom = (goal, account) => sum(goal.history.filter((h) => h.account === account));

function moveMoney(id, withdraw) {
  const goal = data.goals.find((g) => g.id === id);
  if (!goal) return;
  const available = (a) => withdraw ? savedFrom(goal, a.id) : Math.max(accountBalance(a.id), 0);
  const options = data.accounts.filter((a) => !withdraw || available(a) > 0)
    .map((a) => [a.id, `${a.name} (${withdraw ? 'saved' : 'available'}: ${money(available(a))})`]);
  const fields = selectField(withdraw ? 'Return to account' : 'From account', 'account', options, options[0]?.[0]) + field('Amount', 'amount', 'number', '');
  openModal(withdraw ? 'Withdraw money' : 'Add money', fields, withdraw ? 'Withdraw' : 'Add money', (values) => {
    const error = checkAmount(values.amount);
    if (error) return error;
    const amount = Number(values.amount);
    const account = data.accounts.find((a) => a.id === values.account);
    if (!account || amount > available(account)) return withdraw ? 'You cannot withdraw more than you saved from this account.' : 'This is more than the account balance.';
    goal.history.push({ amount: withdraw ? -amount : amount, date: today(), account: account.id });
    commit(withdraw ? 'Money returned to balance' : 'Savings updated');
    return '';
  });
}
// Returns an error for the optional target date and monthly contribution
function checkPlan(values, oldDate) {
  if (values.targetDate && values.targetDate !== oldDate && (!isDate(values.targetDate) || values.targetDate <= today())) return 'Target date must be in the future.';
  return values.monthly ? checkNumber(values.monthly, 'monthly contribution') : '';
}
function editGoal(id) {
  const goal = data.goals.find((g) => g.id === id);
  if (!goal) return;
  const fields = field('Goal name', 'name', 'text', goal.name) + field('Target amount', 'target', 'number', goal.target) +
    field('Target date', 'targetDate', 'date', goal.targetDate) + field('Desired monthly contribution', 'monthly', 'number', goal.monthly || '');
  openModal('Edit goal', fields, 'Save changes', (values) => {
    if (!values.name.trim()) return 'Please enter a goal name.';
    const error = checkAmount(values.target) || checkPlan(values, goal.targetDate);
    if (error) return error;
    Object.assign(goal, { name: values.name.trim(), target: Number(values.target), targetDate: values.targetDate, monthly: Number(values.monthly) || 0 });
    commit('Goal updated');
    return '';
  });
}
/* ----- Goal projection ----- */
function goalPlan(goal) {
  const remaining = Math.max(minus(goal.target, goalSaved(goal)), 0);
  const monthsLeft = goal.targetDate ? Math.max(monthIndex(goal.targetDate) - monthIndex(today()), 1) : 0;
  const needed = monthsLeft ? Math.ceil((remaining / monthsLeft) * 100) / 100 : 0;
  const months = goal.monthly ? Math.ceil(remaining / goal.monthly) : 0;
  const finish = months && months <= 1200 ? addMonths(today(), months).slice(0, 7) : '';
  let status = 'Add a date and monthly amount';
  if (!remaining) status = 'Reached';
  else if (goal.targetDate && goal.targetDate < today()) status = 'Behind schedule';
  else if (goal.targetDate && goal.monthly) status = months <= monthsLeft ? 'On track' : 'Behind schedule';
  return { remaining, needed, finish, status };
}
function projectionHtml(goal) {
  const p = goalPlan(goal);
  const tone = p.status === 'Behind schedule' ? 'bad' : p.status === 'On track' || p.status === 'Reached' ? 'good' : '';
  return `<p class="muted">Target date: ${goal.targetDate ? niceDate(goal.targetDate) : 'not set'}<br>
    Required per month: ${p.remaining && goal.targetDate ? money(p.needed) : '—'}<br>
    Your monthly plan: ${goal.monthly ? money(goal.monthly) : 'not set'}<br>
    Estimated completion: ${p.remaining ? (p.finish ? monthName(p.finish) : '—') : 'done'}</p>
    <p><span class="badge ${tone}">${p.status}</span></p>`;
}

function deleteGoal(id) {
  const goal = data.goals.find((g) => g.id === id);
  if (!goal) return;
  confirmAction('Delete goal?', `"${goal.name}" will be removed and ${money(goalSaved(goal))} goes back to your balance.`, 'Delete', () => {
    data.goals = data.goals.filter((g) => g.id !== id);
    commit('Goal deleted');
  });
}

/* ----- Export ----- */
function exportCsv() {
  const list = filteredTransactions();
  if (!list.length) { toast('There is nothing to export.'); return; }
  // A leading apostrophe stops spreadsheet apps running typed text as a formula
  const cell = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [['Date', 'Description', 'Category', 'Type', 'Amount']]
    .concat(list.map((t) => [t.date, t.type === 'income' ? (t.note || t.title) : t.title, t.category, t.type, t.amount]));
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'transactions.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast('CSV downloaded');
}

function toggleTheme() {
  data.theme = data.theme === 'dark' ? 'light' : 'dark';
  commit();
}
function fillBudgetInput() {
  const form = $('#budgetForm');
  form.elements.amount.value = data.budgets[$('#budgetMonth').value] || '';
  showError(form, '');
}

/* ----- Connect everything when the page loads ----- */
function init() {
  $$('.category-select').forEach((s) => { s.innerHTML = CATEGORIES.map((c) => `<option>${c}</option>`).join(''); });
  $$('#incomeForm input[type="date"], #expenseForm input[type="date"], input[data-past]').forEach((input) => { input.value = today(); input.max = today(); });
  $('#debtForm').elements.start.value = addMonths(today(), 1);
  $('#assetCategory').innerHTML = ASSET_CATEGORIES.map((c) => `<option>${escapeHtml(c)}</option>`).join('');

  // Page links
  $$('a[data-page]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); goTo(a.dataset.page); }));
  window.addEventListener('popstate', () => showPage(location.hash.slice(1)));

  // Mobile menu
  $('#menuBtn').addEventListener('click', () => { $('#sidebar').classList.add('open'); $('#overlay').classList.add('show'); });
  $('#overlay').addEventListener('click', closeMenu);

  // Quick buttons on the dashboard
  $$('[data-quick]').forEach((button) => button.addEventListener('click', () => {
    const type = button.dataset.quick;
    goTo({ income: 'income', expense: 'expenses', transfer: 'accounts' }[type]);
    $(`#${type}Form input[name="${type === 'transfer' ? 'amount' : 'title'}"]`).focus();
  }));

  handleAdd($('#incomeForm'), 'income');
  handleAdd($('#expenseForm'), 'expense');

  $('#budgetForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    const error = checkAmount(form.elements.amount.value);
    showError(form, error);
    if (error) return;
    data.budgets[$('#budgetMonth').value] = Number(form.elements.amount.value);
    commit('Budget saved');
  });
  $('#removeBudget').addEventListener('click', () => {
    delete data.budgets[$('#budgetMonth').value];
    commit('Budget removed');
  });
  $('#budgetMonth').addEventListener('change', () => { renderBudget(); fillBudgetInput(); });

  $('#goalForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    const values = formValues(form);
    const error = !values.name.trim() ? 'Please enter a goal name.' : checkAmount(values.target) || checkPlan(values);
    showError(form, error);
    if (error) return;
    data.goals.push({ id: makeId(), name: values.name.trim(), target: Number(values.target), history: [], targetDate: values.targetDate, monthly: Number(values.monthly) || 0 });
    form.reset();
    commit('Goal created');
  });

  $('#profileForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    let error = '';
    if (name.length < 2) error = 'Name must have at least 2 characters.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) error = 'Please enter a valid email address.';
    showError(form, error);
    if (error) return;
    data.profile = { name, email };
    commit('Profile saved');
  });

  // Edit / delete / goal buttons are created by JavaScript, so listen on the whole page
  const actions = {
    edit: editTransaction,
    delete: deleteTransaction,
    deposit: (id) => moveMoney(id, false),
    withdraw: (id) => moveMoney(id, true),
    'edit-goal': editGoal,
    'delete-goal': deleteGoal,
    'edit-account': editAccount,
    'delete-account': deleteAccount,
    'edit-transfer': editTransfer,
    'delete-transfer': (id) => removeItem('transfers', id, 'transfer'),
    'edit-asset': editAsset,
    'delete-asset': (id) => removeItem('assets', id, 'asset'),
    'edit-liability': editLiability,
    'delete-liability': (id) => removeItem('liabilities', id, 'liability')
  };
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (button) actions[button.dataset.action](button.dataset.id);
    if (event.target.closest('[data-close]') || event.target.id === 'modal') closeModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { if (!$('#modal').hidden) closeModal(); closeMenu(); }
  });
  $('#modalForm').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!modalSubmit) return;
    const error = modalSubmit(formValues(event.target));
    if (error) showError(event.target, error);
    else closeModal();
  });

  // Filters
  $('#search').addEventListener('input', renderTransactions);
  ['#filterType', '#filterCategory', '#filterMonth'].forEach((id) => $(id).addEventListener('change', renderTransactions));
  $('#clearFilters').addEventListener('click', () => {
    ['#search', '#filterType', '#filterCategory', '#filterMonth'].forEach((id) => { $(id).value = ''; });
    renderTransactions();
  });
  $('#exportBtn').addEventListener('click', exportCsv);

  $('#dashMonth').addEventListener('change', renderDashboard);
  $('#pieMonth').addEventListener('change', () => { renderPieSummary(); renderCharts(); });

  // Settings
  $('#themeBtn').addEventListener('click', toggleTheme);
  $('#themeToggle').addEventListener('click', toggleTheme);
  $('#currency').addEventListener('change', (e) => { data.currency = e.target.value; commit('Currency updated'); });
  $('#sampleBtn').addEventListener('click', () => confirmAction('Restore sample data?', 'Your current data will be replaced.', 'Restore', () => {
    data = sampleData();
    commit('Sample data restored');
  }));
  $('#clearBtn').addEventListener('click', () => confirmAction('Clear all data?', 'All transactions, goals, budgets, accounts, transfers, assets, liabilities and net-worth history will be deleted.', 'Clear', () => {
    Object.assign(data, { transactions: [], goals: [], budgets: {}, accounts: [mainAccount()], transfers: [], assets: [], liabilities: [], snapshots: {} });
    commit('All data cleared');
  }));

  initAccounts();
  initAssetsAndDebts();
  initCalculator();
  initSimulator();
  initReports();
  initBackup();

  recordSnapshot();
  saveData();
  renderAll();
  showPage(location.hash.slice(1) || 'dashboard');

  // Redraw charts when the window size or orientation changes
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(renderCharts, 150); });
}

/* ---------- Shared helpers for the new sections ---------- */
// Like checkAmount, but zero is allowed
function checkNumber(value, label, max = MAX_AMOUNT) {
  const text = String(value).trim();
  if (!text) return `Please enter the ${label}.`;
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return `The ${label} must be 0 or more, with up to 2 decimals.`;
  if (Number(text) > max) return `The ${label} is too large.`;
  return '';
}
const signed = (value) => (value > 0 ? '+' : value < 0 ? '−' : '') + money(Math.abs(value));
const tone = (value) => (value < 0 ? 'red' : value > 0 ? 'green' : '');

// columns: [label, isNumber]. rows: arrays of ready-made (already escaped) HTML.
function simpleTable(columns, rows, emptyText = 'No records to show yet.') {
  if (!rows.length) return `<p class="empty">${emptyText}</p>`;
  return `<div class="table-wrap"><table><thead><tr>${columns.map(([c, n]) => `<th class="${n ? 'num' : ''}">${c}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((v, i) => `<td data-label="${columns[i][0]}" class="${columns[i][1] ? 'num' : ''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const rowButtons = (kind, id) => `<span class="actions">
  <button type="button" class="btn btn-ghost btn-small" data-action="edit-${kind}" data-id="${id}">Edit</button>
  <button type="button" class="btn btn-ghost btn-small red" data-action="delete-${kind}" data-id="${id}">Delete</button></span>`;
const statsHtml = (items) => `<div class="mini-stats">${items.map(([label, value, color = '']) => `<div><span class="muted">${label}</span><strong class="${color}">${value}</strong></div>`).join('')}</div>`;

function removeItem(list, id, word) {
  const item = data[list].find((x) => x.id === id);
  if (!item) return;
  confirmAction(`Delete ${word}?`, `${item.name ? `"${item.name}"` : `This ${word} of ${money(item.amount)}`} will be removed.`, 'Delete', () => {
    data[list] = data[list].filter((x) => x.id !== id);
    commit(`${word[0].toUpperCase() + word.slice(1)} deleted`);
  });
}
// Validates a form, then runs `save`. `check` returns an error message or ''.
function onSubmit(selector, check, save) {
  $(selector).addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    const values = formValues(form);
    const error = check(values);
    showError(form, error);
    if (!error) save(values, form);
  });
}
function resetForm(form) {
  form.reset();
  form.querySelectorAll('input[data-past]').forEach((i) => { i.value = today(); });
}

/* ---------- 7. Accounts and transfers ---------- */
function checkAccountName(name, id) {
  if (!name.trim()) return 'Please enter an account name.';
  return data.accounts.some((a) => a.id !== id && a.name.toLowerCase() === name.trim().toLowerCase()) ? 'You already have an account with this name.' : '';
}
function checkTransfer(v, id) {
  if (v.from === v.to) return 'Choose two different accounts (add one if you only have one).';
  const error = checkAmount(v.amount) || checkDate(v.date);
  if (error) return error;
  const available = accountBalance(v.from, id);
  return Number(v.amount) > available ? `Not enough money in ${accountName(v.from)} (available: ${money(available)}).` : '';
}
const transferFrom = (v, id) => ({ id, from: v.from, to: v.to, amount: Number(v.amount), date: v.date, note: v.note.trim() });

function renderAccounts() {
  $('#accountList').innerHTML = data.accounts.map((a) => {
    const value = accountBalance(a.id);
    return `<article class="card goal"><h3>${escapeHtml(a.name)}</h3>
      <p class="amount-big ${value < 0 ? 'red' : ''}">${money(value)}</p>
      <p class="muted">Opening balance: ${money(a.opening)}</p>
      <div class="filters">
        <button type="button" class="btn btn-ghost btn-small" data-action="edit-account" data-id="${a.id}">Edit</button>
        ${a.id === 'main' ? '' : `<button type="button" class="btn btn-ghost btn-small red" data-action="delete-account" data-id="${a.id}">Delete</button>`}
      </div></article>`;
  }).join('');
  $('#transferTable').innerHTML = simpleTable(
    [['Date'], ['From'], ['To'], ['Description'], ['Amount', true], ['Actions', true]],
    newestFirst(data.transfers).map((t) => [niceDate(t.date), escapeHtml(accountName(t.from)), escapeHtml(accountName(t.to)), escapeHtml(t.note || '—'), money(t.amount), rowButtons('transfer', t.id)]),
    'No transfers yet.');
}
function editAccount(id) {
  const a = data.accounts.find((x) => x.id === id);
  if (!a) return;
  openModal('Edit account', field('Account name', 'name', 'text', a.name) + field('Opening balance', 'opening', 'number', a.opening), 'Save changes', (v) => {
    const error = checkAccountName(v.name, id) || checkNumber(v.opening, 'opening balance');
    if (error) return error;
    Object.assign(a, { name: v.name.trim(), opening: Number(v.opening) });
    commit('Account updated');
    return '';
  });
}
function deleteAccount(id) {
  const used = data.transactions.some((t) => t.account === id) || data.transfers.some((t) => t.from === id || t.to === id) ||
    data.goals.some((g) => g.history.some((h) => h.account === id));
  if (used) { toast('This account has records. Delete or move them first.'); return; }
  removeItem('accounts', id, 'account');
}
function editTransfer(id) {
  const t = data.transfers.find((x) => x.id === id);
  if (!t) return;
  const options = data.accounts.map((a) => [a.id, a.name]);
  const fields = selectField('From account', 'from', options, t.from) + selectField('To account', 'to', options, t.to) +
    field('Amount', 'amount', 'number', t.amount) + field('Date', 'date', 'date', t.date, today()) + field('Description', 'note', 'text', t.note);
  openModal('Edit transfer', fields, 'Save changes', (v) => {
    const error = checkTransfer(v, id);
    if (error) return error;
    Object.assign(t, transferFrom(v, id));
    commit('Transfer updated');
    return '';
  });
}
function initAccounts() {
  onSubmit('#transferForm', checkTransfer, (v, form) => {
    data.transfers.push(transferFrom(v, makeId()));
    form.elements.amount.value = '';
    form.elements.note.value = '';
    commit('Transfer completed');
  });
  onSubmit('#accountForm', (v) => checkAccountName(v.name) || (v.opening ? checkNumber(v.opening, 'opening balance') : ''), (v, form) => {
    data.accounts.push({ id: makeId(), name: v.name.trim(), opening: Number(v.opening) || 0 });
    form.reset();
    commit('Account added');
  });
}

/* ---------- 8. Assets and liabilities ---------- */
function checkAsset(v) {
  if (!v.name.trim()) return 'Please enter an asset name.';
  return checkNumber(v.value, 'current value') || checkDate(v.date);
}
const assetFrom = (v, id) => ({ id, name: v.name.trim(), category: v.category, value: Number(v.value), date: v.date });
function checkLiability(v) {
  if (!v.name.trim()) return 'Please enter a loan name.';
  const error = checkNumber(v.outstanding, 'outstanding amount') || checkNumber(v.rate, 'interest rate', 100) || checkNumber(v.emi, 'monthly EMI');
  if (error) return error;
  return isDate(v.due) && v.due >= '2000-01-01' ? '' : 'Please choose a valid due date.';
}
const liabilityFrom = (v, id, original) => ({
  id, name: v.name.trim(), outstanding: Number(v.outstanding), rate: Number(v.rate), emi: Number(v.emi), due: v.due,
  original: Math.max(original || 0, Number(v.outstanding))
});
// The EMI repeats monthly, so show the first due date that is today or later
function nextDue(l) {
  let count = Math.max(monthIndex(today()) - monthIndex(l.due), 0);
  if (addMonths(l.due, count) < today()) count++;
  return addMonths(l.due, count);
}
function payoffOf(l) {
  return amortize(l.outstanding, l.rate, l.emi);
}

function renderAssets() {
  $('#assetSum').textContent = 'Total: ' + money(totalAssets());
  $('#assetTable').innerHTML = simpleTable(
    [['Asset'], ['Category'], ['Purchased'], ['Current value', true], ['Actions', true]],
    newestFirst(data.assets).map((a) => [escapeHtml(a.name), `<span class="badge">${escapeHtml(a.category)}</span>`, niceDate(a.date), money(a.value), rowButtons('asset', a.id)]),
    'No assets yet. Add your first one above.');
}
function debtRows(withButtons) {
  return data.liabilities.map((l) => {
    const p = payoffOf(l);
    const paid = l.original ? Math.round((1 - l.outstanding / l.original) * 100) : 0;
    const row = [
      `<span>${escapeHtml(l.name)}<span class="note">${paid}% repaid</span></span>`, money(l.outstanding), l.rate + '%', money(l.emi),
      l.outstanding ? niceDate(nextDue(l)) : 'Paid off',
      p ? (p.months ? monthName(addMonths(nextDue(l), p.months - 1).slice(0, 7)) : 'Paid off') : '<span class="red">EMI too low</span>',
      p ? money(p.interest) : '—'
    ];
    return withButtons ? [...row, rowButtons('liability', l.id)] : row;
  });
}
const DEBT_COLUMNS = [['Loan'], ['Outstanding', true], ['Rate', true], ['EMI', true], ['Next due'], ['Debt-free'], ['Interest left', true]];

function renderLiabilities() {
  const total = totalDebts();
  $('#debtTotal').textContent = money(total);
  $('#debtEmi').textContent = money(totalEmi());
  $('#debtRate').textContent = total ? (data.liabilities.reduce((t, l) => t + l.rate * l.outstanding, 0) / total).toFixed(2) + '%' : '—';
  $('#liabilityTable').innerHTML = simpleTable([...DEBT_COLUMNS, ['Actions', true]], debtRows(true), 'No liabilities. Add loans or card balances above.');
}
function editAsset(id) {
  const a = data.assets.find((x) => x.id === id);
  if (!a) return;
  const fields = field('Asset name', 'name', 'text', a.name) + selectField('Category', 'category', ASSET_CATEGORIES.map((c) => [c, c]), a.category) +
    field('Current value', 'value', 'number', a.value) + field('Purchase date', 'date', 'date', a.date, today());
  openModal('Edit asset', fields, 'Save changes', (v) => {
    const error = checkAsset(v);
    if (error) return error;
    Object.assign(a, assetFrom(v, id));
    commit('Asset updated');
    return '';
  });
}
function editLiability(id) {
  const l = data.liabilities.find((x) => x.id === id);
  if (!l) return;
  const fields = field('Loan name', 'name', 'text', l.name) + field('Outstanding amount', 'outstanding', 'number', l.outstanding) +
    field('Interest rate (% per year)', 'rate', 'number', l.rate) + field('Monthly EMI', 'emi', 'number', l.emi) + field('Due date', 'due', 'date', l.due);
  openModal('Edit liability', fields, 'Save changes', (v) => {
    const error = checkLiability(v);
    if (error) return error;
    Object.assign(l, liabilityFrom(v, id, l.original));
    commit('Liability updated');
    return '';
  });
}
function initAssetsAndDebts() {
  onSubmit('#assetForm', checkAsset, (v, form) => {
    data.assets.push(assetFrom(v, makeId()));
    resetForm(form);
    commit('Asset added');
  });
  onSubmit('#liabilityForm', checkLiability, (v, form) => {
    data.liabilities.push(liabilityFrom(v, makeId()));
    form.reset();
    commit('Liability added');
  });
}

/* ---------- 9. Net worth ---------- */
// One snapshot per month; the current month is updated on every change
function recordSnapshot() {
  const month = thisMonth();
  if (!data.assets.length && !data.liabilities.length && !data.snapshots[month] && !Object.keys(data.snapshots).length) return;
  data.snapshots[month] = { assets: totalAssets(), liabilities: totalDebts() };
}
// The last 12 months. Skipped months repeat the previous snapshot; earlier months are empty.
function netWorthHistory() {
  const months = lastMonths(12);
  let last = null;
  Object.keys(data.snapshots).sort().forEach((m) => { if (m < months[0]) last = data.snapshots[m]; });
  return months.map((month) => {
    last = data.snapshots[month] || last;
    return { month, assets: last ? last.assets : null, liabilities: last ? last.liabilities : null, net: last ? minus(last.assets, last.liabilities) : null };
  });
}
function netWorthChart(id) {
  const history = netWorthHistory();
  drawChart(id, {
    type: 'line',
    labels: history.map((h) => monthName(h.month, true).replace(/ 20/, " '")),
    series: [{ name: 'Net worth', color: '#7c4ddb', values: history.map((h) => h.net) }]
  }, history.some((h) => h.net !== null));
}
function netWorthTable() {
  const known = netWorthHistory().filter((h) => h.net !== null);
  return simpleTable([['Month'], ['Assets', true], ['Liabilities', true], ['Net worth', true], ['Change', true]],
    known.map((h, i) => {
      const change = i ? minus(h.net, known[i - 1].net) : 0;
      return [monthName(h.month), money(h.assets), money(h.liabilities), money(h.net), i ? `<span class="${tone(change)}">${signed(change)}</span>` : '—'];
    }).reverse(), 'Add assets or liabilities to start tracking net worth.');
}
function renderNetWorth() {
  const known = netWorthHistory().filter((h) => h.net !== null);
  $('#nwNow').textContent = money(netWorth());
  $('#nwNow').className = netWorth() < 0 ? 'red' : '';
  const show = (selector, from) => {
    const change = from ? minus(netWorth(), from.net) : null;
    $(selector).textContent = change === null ? 'No history yet' : signed(change);
    $(selector).className = change === null ? '' : tone(change);
  };
  show('#nwMonth', known[known.length - 2]);
  show('#nwYear', known.length > 1 ? known[0] : null);
  $('#nwTable').innerHTML = netWorthTable();
}

/* ---------- 10. Debt payoff calculator ---------- */
function emiFor(principal, rate, months) {
  const r = rate / 1200;
  const emi = r ? (principal * r) / (1 - (1 + r) ** -months) : principal / months;
  return Math.ceil(emi * 100 - 1e-6) / 100;
}
// Month-by-month repayment in paise. Returns null if the loan would never be paid off.
function amortize(principal, rate, payment) {
  let left = Math.round(principal * 100), interest = 0, months = 0;
  const pay = Math.round(payment * 100);
  const balances = [principal];
  while (left > 0) {
    const charge = Math.round((left * rate) / 1200);
    if (pay <= charge || months >= 1200) return null;
    left = Math.max(left + charge - pay, 0);
    interest += charge;
    months++;
    balances.push(left / 100);
  }
  return { months, interest: interest / 100, total: (Math.round(principal * 100) + interest) / 100, balances };
}

let calc = null; // last calculator result
const duration = (m) => [Math.floor(m / 12) && `${Math.floor(m / 12)} yr`, m % 12 && `${m % 12} mo`].filter(Boolean).join(' ') || '0 mo';

function checkDebt(v) {
  let error = checkAmount(v.amount) || checkNumber(v.rate, 'interest rate', 100);
  if (error) return error;
  if (v.emi) error = checkAmount(v.emi);
  else if (!/^\d+$/.test(v.months) || Number(v.months) < 1 || Number(v.months) > 600) error = 'Enter a term of 1 to 600 months, or your current EMI.';
  if (!error && v.extra) error = checkNumber(v.extra, 'extra payment');
  if (!error && !isDate(v.start)) error = 'Please choose the first payment date.';
  return error;
}
function renderDebtResult() {
  const box = $('#calcResult');
  if (!calc) { box.innerHTML = ''; return; }
  const { normal, faster, emi, extra, start } = calc;
  const end = (plan) => niceDate(addMonths(start, plan.months - 1));
  box.innerHTML = `<div class="card">
    ${statsHtml([['Monthly EMI', money(emi), 'purple'], ['Total interest', money(normal.interest), 'red'], ['Total repayment', money(normal.total)], ['Debt-free date', end(normal), 'green']])}
    ${simpleTable([['Comparison'], ['Normal EMI', true], ['With extra payment', true]], [
      ['Monthly payment', money(emi), money(emi + extra)],
      ['Time to repay', duration(normal.months), duration(faster.months)],
      ['Total interest', money(normal.interest), money(faster.interest)],
      ['Total repayment', money(normal.total), money(faster.total)],
      ['Debt-free date', end(normal), end(faster)]
    ])}
    <p class="note"><strong>${extra ? `Paying ${money(extra)} extra each month saves ${money(minus(normal.interest, faster.interest))} in interest and finishes ${duration(normal.months - faster.months)} sooner.` : 'Enter an extra monthly payment to see how much you could save.'}</strong></p>
    <h3 class="sub">Remaining balance</h3><div class="chart-box" id="calcChart" role="img" aria-label="Loan balance over time"></div>
    <p class="muted">Estimate using monthly reducing-balance interest. Your lender's fees and rounding may differ.</p></div>`;
}
function debtChart() {
  if (!calc) return;
  const { normal, faster } = calc;
  const step = Math.max(Math.ceil(normal.months / 12), 1);
  const points = [];
  for (let m = 0; m < normal.months; m += step) points.push(m);
  points.push(normal.months);
  drawChart('calcChart', {
    type: 'line',
    labels: points.map((m) => `M${m}`),
    series: [
      { name: 'Normal EMI', color: '#7c4ddb', values: points.map((m) => normal.balances[m]) },
      { name: 'With extra', color: '#14a077', dashed: true, values: points.map((m) => faster.balances[m] || 0) }
    ]
  });
}
function initCalculator() {
  onSubmit('#debtForm', checkDebt, (v, form) => {
    const amount = Number(v.amount), rate = Number(v.rate), extra = Number(v.extra) || 0;
    const emi = v.emi ? Number(v.emi) : emiFor(amount, rate, Number(v.months));
    const normal = amortize(amount, rate, emi);
    if (!normal) { calc = null; renderDebtResult(); showError(form, 'This EMI is too low to ever repay the loan. Increase it.'); return; }
    calc = { normal, faster: amortize(amount, rate, emi + extra), emi, extra, start: v.start };
    renderDebtResult();
    debtChart();
  });
  $('#calcLiability').addEventListener('change', (e) => {
    const l = data.liabilities.find((x) => x.id === e.target.value);
    if (!l) return;
    const el = $('#debtForm').elements;
    el.amount.value = l.outstanding;
    el.rate.value = l.rate;
    el.emi.value = l.emi;
    el.months.value = '';
    el.start.value = nextDue(l);
  });
}

/* ---------- 11. Financial health score ---------- */
// Average of up to 3 recent complete months; if there are none, the latest months with records
function averages() {
  const active = [...new Set(data.transactions.map((t) => t.date.slice(0, 7)))].sort();
  let months = lastMonths(4).slice(0, 3).filter((m) => active.includes(m));
  if (!months.length) months = active.slice(-3);
  const avg = (key) => months.length ? Math.round((months.reduce((t, m) => t + monthSummary(m)[key], 0) / months.length) * 100) / 100 : 0;
  return { months, income: avg('income'), expense: avg('expense') };
}
function healthScore() {
  const { months, income, expense } = averages();
  const clamp = (n) => Math.min(Math.max(n, 0), 1);
  const percent = (n) => (n * 100).toFixed(1) + '%';

  const savingsRate = income ? (income - expense) / income : 0;
  const emergency = sum(data.goals.filter((g) => /emergency/i.test(g.name)).map((g) => ({ amount: goalSaved(g) }))) +
    sum(data.assets.filter((a) => a.category === 'Emergency Fund').map((a) => ({ amount: a.value })));
  const cover = expense ? emergency / expense : 0;
  const emi = totalEmi();
  const dti = income ? emi / income : emi ? 1 : 0;
  const invested = sum(data.assets.filter((a) => INVESTMENTS.includes(a.category)).map((a) => ({ amount: a.value })));
  const investRatio = totalAssets() ? invested / totalAssets() : 0;
  const target = sum(data.goals.map((g) => ({ amount: g.target })));
  const progress = target ? sum(data.goals.map((g) => ({ amount: Math.min(goalSaved(g), g.target) }))) / target : 0;

  const items = [
    { name: 'Savings rate', weight: 30, part: clamp(savingsRate / 0.2), value: income ? percent(savingsRate) : 'No income yet',
      rule: '(Income − expenses) ÷ income. Full marks at 20% or more.',
      tip: 'Aim to keep at least 20% of income. Review your largest expense categories and set a monthly budget.' },
    { name: 'Emergency fund', weight: 20, part: clamp(cover / 6), value: `${cover.toFixed(1)} months`,
      rule: 'Money in goals with "emergency" in the name, plus assets in the Emergency Fund category, ÷ monthly expenses. Full marks at 6 months.',
      tip: `Build your emergency fund towards 6 months of expenses (${money(expense * 6)}).` },
    { name: 'Debt-to-income', weight: 25, part: emi ? clamp((0.5 - dti) / 0.3) : 1, value: income || !emi ? percent(dti) : 'No income yet',
      rule: 'Total monthly EMI ÷ monthly income. Full marks at 20% or less, none at 50% or more.',
      tip: 'Bring EMIs below 20% of income. Pay off the highest-interest debt first and avoid new loans.' },
    { name: 'Investment ratio', weight: 15, part: clamp(investRatio / 0.4), value: percent(investRatio),
      rule: 'Fixed deposits, mutual funds, stocks, gold and retirement assets ÷ total assets. Full marks at 40% or more.',
      tip: 'Once your emergency fund is in place, consider investing regularly so more of your assets can grow.' },
    { name: 'Goal progress', weight: 10, part: clamp(progress), value: percent(progress),
      rule: 'Total saved towards goals ÷ total of all targets.',
      tip: data.goals.length ? 'Add to your goals every month.' : 'Create a savings goal and start adding to it.' }
  ];
  items.forEach((i) => { i.points = i.part * i.weight; });
  return { ready: months.length > 0, months, items, score: Math.round(items.reduce((t, i) => t + i.points, 0)) };
}
function renderHealth() {
  const h = healthScore();
  const rating = h.score >= 80 ? 'Excellent' : h.score >= 60 ? 'Good' : h.score >= 40 ? 'Fair' : 'Needs attention';
  $('#healthScore').textContent = h.ready ? `${h.score} / 100 · ${rating}` : 'Not enough data';
  $('#healthBar').style.width = (h.ready ? h.score : 0) + '%';
  $('#healthBar').className = h.score < 40 ? 'over' : h.score < 60 ? 'warn' : '';
  $('#healthBasis').textContent = h.ready ? `Income and expenses are monthly averages for ${h.months.map((m) => monthName(m)).join(', ')}.` : 'Add some income and expenses to get a score.';
  $('#healthIndicators').innerHTML = h.ready ? h.items.map((i) => `<article class="card goal"><h3>${i.name}</h3>
    <p class="amount-big">${i.value}</p><div class="progress"><span style="width:${i.part * 100}%"></span></div>
    <p class="muted">${i.points.toFixed(1)} of ${i.weight} points</p></article>`).join('') : '';
  const tips = h.items.filter((i) => i.part < 0.999).sort((a, b) => (b.weight - b.points) - (a.weight - a.points));
  $('#healthTips').innerHTML = !h.ready ? '<li>Record your income and expenses first.</li>'
    : tips.length ? tips.map((i) => `<li><strong>${i.name}:</strong> ${i.tip}</li>`).join('') : '<li>Great work. Every indicator has full marks.</li>';
  $('#healthMethod').innerHTML = simpleTable([['Indicator'], ['Weight', true], ['How it is measured']], h.items.map((i) => [i.name, i.weight + '%', i.rule])) +
    '<p class="muted note">Each indicator earns points in proportion to how close it is to full marks, and the five are added up. These limits are simple rules of thumb used by this app, not a credit score or financial advice.</p>';
}

/* ---------- 12. Financial simulator ---------- */
let plan = { save: 0, cut: 0, once: 0 };
// Savings and net worth after each of the next 60 months
function project({ save, cut, once }) {
  const { income, expense } = averages();
  const monthly = income - expense + save + cut;
  const start = balance() + totalSaved();
  // Each loan shrinks as its EMI is paid
  const loans = data.liabilities.map((l) => ({ ...l, left: l.outstanding }));
  const points = [];
  for (let m = 0; m <= 60; m++) {
    if (m) loans.forEach((l) => { if (l.left > 0) l.left = Math.max(l.left * (1 + l.rate / 1200) - l.emi, 0); });
    const added = once + monthly * m;
    const debts = loans.reduce((t, l) => t + l.left, 0);
    points.push({ savings: Math.round((start + added) * 100) / 100, net: Math.round((totalAssets() + added - debts) * 100) / 100 });
  }
  return { monthly, points };
}
function renderSimulator() {
  const current = project({ save: 0, cut: 0, once: 0 });
  const sim = project(plan);
  const { income, expense } = averages();
  $('#simBasis').textContent = `Based on average monthly income of ${money(income)} and expenses of ${money(expense)}. Current path: ${signed(current.monthly)} a month; simulated: ${signed(sim.monthly)}. ` +
    'Assumes income, spending and asset values stay the same, EMIs are already part of your expenses, and no interest or investment returns on savings.';
  $('#simCards').innerHTML = [1, 3, 5].map((y) => {
    const s = sim.points[y * 12], c = current.points[y * 12];
    return `<article class="card"><p class="muted">In ${y} year${y > 1 ? 's' : ''}</p><h3 class="${s.savings < 0 ? 'red' : ''}">${money(s.savings)}</h3>
      <p class="muted">savings · net worth ${money(s.net)}</p><p class="${tone(minus(s.savings, c.savings))}">${signed(minus(s.savings, c.savings))} vs current path</p></article>`;
  }).join('');
  $('#simTable').innerHTML = simpleTable(
    [['When'], ['Savings now', true], ['Savings simulated', true], ['Net worth now', true], ['Net worth simulated', true], ['Gain', true]],
    [0, 1, 3, 5].map((y) => {
      const c = current.points[y * 12], s = sim.points[y * 12];
      return [y ? `${y} year${y > 1 ? 's' : ''}` : 'Today', money(c.savings), money(s.savings), money(c.net), money(s.net), signed(minus(s.net, c.net))];
    }));
}
function simulatorCharts() {
  const current = project({ save: 0, cut: 0, once: 0 }).points;
  const sim = project(plan).points;
  const months = Array.from({ length: 11 }, (_, i) => i * 6);
  [['simSavingsChart', 'savings'], ['simWorthChart', 'net']].forEach(([id, key]) => drawChart(id, {
    type: 'line',
    labels: months.map((m) => `${m / 12}y`),
    series: [
      { name: 'Current', color: '#c4aaf5', values: months.map((m) => current[m][key]) },
      { name: 'Simulated', color: '#7c4ddb', values: months.map((m) => sim[m][key]) }
    ]
  }));
}
function initSimulator() {
  onSubmit('#simForm', (v) => {
    for (const [key, label] of [['save', 'extra savings'], ['cut', 'expense reduction'], ['once', 'one-time income']]) {
      const error = v[key] ? checkNumber(v[key], label) : '';
      if (error) return error;
    }
    return Number(v.cut) > averages().expense ? `You cannot cut more than your monthly expenses (${money(averages().expense)}).` : '';
  }, (v) => {
    plan = { save: Number(v.save) || 0, cut: Number(v.cut) || 0, once: Number(v.once) || 0 };
    renderSimulator();
    simulatorCharts();
    toast('Simulation updated');
  });
  $('#simReset').addEventListener('click', () => {
    $('#simForm').reset();
    showError($('#simForm'), '');
    plan = { save: 0, cut: 0, once: 0 };
    renderSimulator();
    simulatorCharts();
  });
}

/* ---------- 13. Reports ---------- */
const rate = (income, expense) => income ? ((income - expense) / income * 100).toFixed(1) + '%' : '—';
const totalsOf = (list) => ({ income: sum(list.filter((t) => t.type === 'income')), expense: sum(list.filter((t) => t.type === 'expense')) });
const summaryStats = (list, extra = []) => {
  const t = totalsOf(list);
  return statsHtml([['Income', money(t.income), 'green'], ['Expenses', money(t.expense), 'red'], ['Net', signed(minus(t.income, t.expense)), tone(t.income - t.expense)], ['Savings rate', rate(t.income, t.expense)], ...extra]);
};
const categoryReport = (list) => {
  const totals = categoryTotals(list.filter((t) => t.type === 'expense'));
  const all = totals.reduce((t, c) => t + c.total, 0);
  return '<h4>Spending by category</h4>' + simpleTable([['Category'], ['Amount', true], ['Share', true]],
    totals.map((c) => [c.name, money(c.total), (c.total / all * 100).toFixed(1) + '%']), 'No expenses in this period.');
};
const sourceReport = (list) => {
  const incomes = list.filter((t) => t.type === 'income');
  const sources = [...new Set(incomes.map((t) => t.category))];
  return '<h4>Income by source</h4>' + simpleTable([['Source'], ['Amount', true]],
    sources.map((s) => [escapeHtml(s), money(sum(incomes.filter((t) => t.category === s)))]), 'No income in this period.');
};
const monthlyTable = (months) => '<h4>Month by month</h4>' + simpleTable([['Month'], ['Income', true], ['Expenses', true], ['Net', true], ['Savings rate', true]],
  months.map((m) => {
    const s = monthSummary(m);
    return [monthName(m), money(s.income), money(s.expense), signed(minus(s.income, s.expense)), rate(s.income, s.expense)];
  }));
const chartSlot = '<div class="chart-box" id="reportChart" role="img" aria-label="Report chart"></div>';
const yearMonths = (year) => Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`).filter((m) => m <= thisMonth());

const REPORTS = {
  monthly() {
    const month = $('#reportMonth').value;
    const list = inMonth(data.transactions, month);
    const b = budgetStatus(month);
    return [`Monthly financial report: ${monthName(month)}`,
      summaryStats(list, [['Saved to goals', money(monthSummary(month).saved), 'blue'], ['Budget used', b.limit ? b.percent.toFixed(1) + '%' : 'No budget']]) +
      categoryReport(list) + sourceReport(list) +
      '<h4>Transactions</h4>' + simpleTable([['Date'], ['Description'], ['Category'], ['Amount', true]],
        newestFirst(list).map((t) => [niceDate(t.date), escapeHtml(t.type === 'income' ? t.note || t.title : t.title), escapeHtml(t.category), `${t.type === 'income' ? '+' : '−'}${money(t.amount)}`]))];
  },
  yearly() {
    const year = $('#reportYear').value;
    const list = inMonth(data.transactions, year);
    return [`Yearly financial report: ${year}`, summaryStats(list) + chartSlot + monthlyTable(yearMonths(year)) + categoryReport(list) + sourceReport(list)];
  },
  cashflow() {
    const months = lastMonths(12);
    const list = data.transactions.filter((t) => months.includes(t.date.slice(0, 7)));
    return ['Income vs expense analysis: last 12 months', summaryStats(list) + chartSlot + monthlyTable(months) + sourceReport(list) + categoryReport(list)];
  },
  balance() {
    const categories = [...new Set(data.assets.map((a) => a.category))];
    return ['Assets vs liabilities report',
      statsHtml([['Total assets', money(totalAssets()), 'green'], ['Total liabilities', money(totalDebts()), 'red'], ['Net worth', money(netWorth()), tone(netWorth())], ['Debt-to-asset ratio', totalAssets() ? (totalDebts() / totalAssets() * 100).toFixed(1) + '%' : '—']]) +
      chartSlot + '<h4>Assets by category</h4>' + simpleTable([['Category'], ['Value', true]],
        categories.map((c) => [escapeHtml(c), money(sum(data.assets.filter((a) => a.category === c).map((a) => ({ amount: a.value }))))])) +
      '<h4>Liabilities</h4>' + simpleTable([['Loan'], ['Outstanding', true]], data.liabilities.map((l) => [escapeHtml(l.name), money(l.outstanding)]))];
  },
  networth() {
    return ['Net-worth report', statsHtml([['Assets', money(totalAssets())], ['Liabilities', money(totalDebts())], ['Net worth', money(netWorth()), tone(netWorth())]]) + chartSlot + '<h4>Changes over time</h4>' + netWorthTable()];
  },
  savings() {
    return ['Savings progress report', statsHtml([['Saved in goals', money(totalSaved()), 'blue'], ['Total targets', money(sum(data.goals.map((g) => ({ amount: g.target }))))]]) +
      simpleTable([['Goal'], ['Saved', true], ['Target', true], ['Progress', true], ['Needed monthly', true], ['Estimated finish'], ['Status']],
        data.goals.map((g) => {
          const p = goalPlan(g);
          return [escapeHtml(g.name), money(goalSaved(g)), money(g.target), Math.floor(Math.min(goalSaved(g) / g.target, 1) * 100) + '%',
            g.targetDate && p.remaining ? money(p.needed) : '—', p.finish && p.remaining ? monthName(p.finish) : '—', p.status];
        }), 'No savings goals yet.')];
  },
  debt() {
    return ['Debt repayment report', statsHtml([['Outstanding', money(totalDebts()), 'red'], ['Monthly EMI', money(totalEmi())]]) +
      simpleTable(DEBT_COLUMNS, debtRows(false), 'You have no liabilities.') +
      '<p class="muted note">Debt-free dates assume the same EMI and interest rate until the loan is repaid.</p>'];
  }
};
function renderReport() {
  const type = $('#reportType').value;
  $('#reportMonth').hidden = type !== 'monthly';
  $('#reportYear').hidden = type !== 'yearly';
  const [title, body] = REPORTS[type]();
  $('#reportSheet').innerHTML = `<div class="report-head"><h3>${title}</h3><p class="muted">FinTrack · ${escapeHtml(data.profile.name)} · generated ${niceDate(today())}</p></div>${body}`;
}
function reportChart() {
  const type = $('#reportType').value;
  if (type === 'yearly') incomeExpenseChart('reportChart', yearMonths($('#reportYear').value));
  if (type === 'cashflow') incomeExpenseChart('reportChart', lastMonths(12));
  if (type === 'networth') netWorthChart('reportChart');
  if (type === 'balance') {
    drawChart('reportChart', { type: 'bar', labels: ['Assets', 'Liabilities'], series: [{ name: 'Amount', color: '#7c4ddb', values: [totalAssets(), totalDebts()] }] }, totalAssets() + totalDebts() > 0);
  }
}
function initReports() {
  ['#reportType', '#reportMonth', '#reportYear'].forEach((id) => $(id).addEventListener('change', () => { renderReport(); reportChart(); }));
  $('#printBtn').addEventListener('click', () => window.print());
}

/* ---------- 14. JSON backup and restore ---------- */
// Checks a backup file and returns a clean copy. Throws an Error that explains what is wrong.
function readBackup(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch (error) { throw new Error('the file is not valid JSON.'); }
  const src = parsed && parsed.app === 'FinTrack' ? parsed.data : parsed;
  if (!src || !Array.isArray(src.transactions) || !Array.isArray(src.goals) || !src.profile) throw new Error('this is not a FinTrack backup.');

  const need = (ok, what) => { if (!ok) throw new Error(`invalid ${what}.`); };
  const num = (v, what) => { need(typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_AMOUNT, what); return v; };
  const str = (v, what, optional) => { need(typeof v === 'string' && v.length <= 200 && (optional || v.trim()), what); return v; };
  const id = (v) => { need(typeof v === 'string' && /^[\w-]{1,60}$/.test(v), 'record id'); return v; };
  const date = (v, what) => { need(isDate(v), what); return v; };
  const list = (v, what) => { need(v === undefined || (Array.isArray(v) && v.every((x) => x && typeof x === 'object')), what); return v || []; };
  const unique = (items, what) => { need(new Set(items.map((i) => i.id)).size === items.length, `${what} (repeated id)`); return items; };

  const accounts = unique(list(src.accounts, 'accounts').map((a) => ({ id: id(a.id), name: str(a.name, 'account name'), opening: num(a.opening, 'opening balance') })), 'accounts');
  if (!accounts.some((a) => a.id === 'main')) accounts.unshift(mainAccount());
  const account = (v) => { const key = v === undefined ? 'main' : v; need(accounts.some((a) => a.id === key), 'account reference'); return key; };

  const transactions = unique(list(src.transactions, 'transactions').map((t) => {
    need(t.type === 'income' || t.type === 'expense', 'transaction type');
    const category = str(t.category, 'category');
    need(t.type === 'income' || CATEGORIES.includes(category), 'expense category');
    return { id: id(t.id), type: t.type, title: str(t.title, 'title'), amount: num(t.amount, 'amount'), date: date(t.date, 'transaction date'), category, note: str(t.note || '', 'note', true), account: account(t.account) };
  }), 'transactions');
  const goals = unique(list(src.goals, 'goals').map((g) => {
    need(num(g.target, 'goal target') > 0, 'goal target');
    return {
      id: id(g.id), name: str(g.name, 'goal name'), target: g.target, monthly: num(g.monthly || 0, 'monthly contribution'),
      targetDate: g.targetDate ? date(g.targetDate, 'target date') : '',
      history: list(g.history, 'goal history').map((h) => {
        need(typeof h.amount === 'number' && Number.isFinite(h.amount) && Math.abs(h.amount) <= MAX_AMOUNT, 'goal amount');
        return { amount: h.amount, date: date(h.date, 'goal date'), account: account(h.account) };
      })
    };
  }), 'goals');
  const transfers = unique(list(src.transfers, 'transfers').map((t) => {
    need(t.from !== t.to, 'transfer (same account)');
    return { id: id(t.id), from: account(t.from), to: account(t.to), amount: num(t.amount, 'transfer amount'), date: date(t.date, 'transfer date'), note: str(t.note || '', 'note', true) };
  }), 'transfers');
  const assets = unique(list(src.assets, 'assets').map((a) => {
    need(ASSET_CATEGORIES.includes(a.category), 'asset category');
    return { id: id(a.id), name: str(a.name, 'asset name'), category: a.category, value: num(a.value, 'asset value'), date: date(a.date, 'purchase date') };
  }), 'assets');
  const liabilities = unique(list(src.liabilities, 'liabilities').map((l) => ({
    id: id(l.id), name: str(l.name, 'loan name'), outstanding: num(l.outstanding, 'outstanding amount'), rate: num(l.rate, 'interest rate'),
    emi: num(l.emi, 'EMI'), due: date(l.due, 'due date'), original: num(l.original ?? l.outstanding, 'original amount')
  })), 'liabilities');

  const budgets = {}, snapshots = {};
  Object.entries(src.budgets || {}).forEach(([m, v]) => { need(isDate(m + '-01'), 'budget month'); budgets[m] = num(v, 'budget'); });
  Object.entries(src.snapshots || {}).forEach(([m, v]) => {
    need(isDate(m + '-01') && v, 'snapshot month');
    snapshots[m] = { assets: Number(v.assets), liabilities: Number(v.liabilities) };
    need(Number.isFinite(snapshots[m].assets) && Number.isFinite(snapshots[m].liabilities), 'net-worth snapshot');
  });
  need(CURRENCIES.includes(src.currency || 'INR'), 'currency');

  return {
    transactions, goals, budgets, accounts, transfers, assets, liabilities, snapshots,
    profile: { name: str(src.profile.name, 'profile name'), email: str(src.profile.email || '', 'email', true) },
    currency: src.currency || 'INR',
    theme: src.theme === 'dark' ? 'dark' : 'light'
  };
}
function importStatus(message, ok) {
  const box = $('#importStatus');
  box.textContent = message;
  box.className = 'status ' + (ok ? 'ok' : 'fail');
  if (message) toast(message);
}
function exportJson() {
  const backup = { app: 'FinTrack', version: 2, exportedAt: new Date().toISOString(), data };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  link.download = `fintrack-backup-${today()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  importStatus('Backup downloaded.', true);
}
async function importJson(file) {
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('the file is larger than 5 MB.');
    const restored = readBackup(await file.text());
    confirmAction('Restore this backup?', `It has ${restored.transactions.length} transactions, ${restored.goals.length} goals, ${restored.assets.length} assets and ${restored.liabilities.length} liabilities. Your current data will be replaced.`, 'Restore', () => {
      data = restored;
      calc = null;
      commit();
      importStatus('Backup restored successfully.', true);
    });
  } catch (error) {
    importStatus('Import failed: ' + error.message + ' Nothing was changed.', false);
  }
}
function initBackup() {
  $('#jsonExportBtn').addEventListener('click', exportJson);
  $('#jsonImportBtn').addEventListener('click', () => $('#jsonFile').click());
  $('#jsonFile').addEventListener('change', (e) => {
    if (e.target.files[0]) importJson(e.target.files[0]);
    e.target.value = ''; // allows choosing the same file again
  });
}

init();
