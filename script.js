// --- persistence ---
function loadExpenses() {
    try {
        return JSON.parse(localStorage.getItem("expenses") || "[]");
    } catch {
        return [];
    }
}

function saveExpenses() {
    localStorage.setItem("expenses", JSON.stringify(expenses));
}

function makeId() {
  return (globalThis.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadExpenses() {
  try {
    return JSON.parse(localStorage.getItem("expenses") || "[]");
  } catch {
    return [];
  }
}

function saveExpenses() {
  localStorage.setItem("expenses", JSON.stringify(expenses));
}



// --- state ---
const expenses = loadExpenses();
const page = document.body.dataset.page || "add";

// --- common elements (exist on both pages) ---
const totalBox = document.querySelector(".total .summary-amount");
const recurringMonthBox = document.querySelector(".recurring-month .summary-amount");
const recurringYearBox = document.querySelector(".recurring-year .summary-amount");

const oneTimeBox = document.querySelector(".onetime .summary-amount");

const categoryList = document.querySelector(".category-breakdown-list");
const recentList = document.querySelector(".recent-expenses-list");

// --- form elements (only exist on add page) ---
const amountInput = document.getElementById("amount");
const categoryInput = document.getElementById("category");
const descriptionInput = document.getElementById("description");
const addButton = document.querySelector(".add-expense");
const exportBtn = document.querySelector(".export-button");
const importBtn = document.querySelector(".import-button");
const payerInput = document.getElementById("payer");


// Only wire the add button if the form exists on the page
if (addButton && amountInput && categoryInput && descriptionInput) {
    addButton.addEventListener("click", () => {
        const payer = payerInput?.value || "";
        const amount = parseFloat(amountInput.value);
        const category = categoryInput.value;
        const description = descriptionInput.value;
        const type = document.querySelector('input[name="expense-type"]:checked')?.value;

        if (!amount || !type) return;

        const expense = {
            id: (globalThis.crypto && crypto.randomUUID)
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            payer, 
            amount,
            category,
            description,
            type,
            date: new Date().toISOString()
        };

        expenses.unshift(expense);
        saveExpenses();

        renderAll();

        amountInput.value = "";
        descriptionInput.value = "";
        const checked = document.querySelector('input[name="expense-type"]:checked');
        if (checked) checked.checked = false;
    });
}

// Delete (works on both pages if recent list is present)
if (recentList) {
    recentList.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-delete-id]");
        if (!btn) return;

        const id = btn.getAttribute("data-delete-id");
        const index = expenses.findIndex(x => x.id === id);
        if (index === -1) return;
    

        expenses.splice(index, 1);
        saveExpenses();
        renderAll();
    });
}

function updateSummary() {
    let total = 0;
    let monthly = 0;
    let yearly = 0;
    let oneTime = 0;

    expenses.forEach(e => {
    total += e.amount;

    if (e.type === "Monthly") monthly += e.amount;
    else if (e.type === "Yearly") yearly += e.amount;
    else oneTime += e.amount;
});
totalBox.textContent = `CHF ${total.toFixed(2)}`;
if (recurringMonthBox) recurringMonthBox.textContent = `CHF ${monthly.toFixed(2)}`;
if (recurringYearBox) recurringYearBox.textContent = `CHF ${yearly.toFixed(2)}`;
oneTimeBox.textContent = `CHF ${oneTime.toFixed(2)}`;
}

function updateCategoryBreakdown() {
    if (!categoryList) return;

    const totals = {};
    expenses.forEach(e => {
        totals[e.category] = (totals[e.category] || 0) + e.amount;
    });

    categoryList.innerHTML = "";

    Object.entries(totals).forEach(([category, amount]) => {
        categoryList.innerHTML += `
            <div class="row">
                <span>${category}</span>
                <span>CHF ${amount.toFixed(2)}</span>
            </div>
        `;
    });
}

function updateRecentExpenses() {
    if (!recentList) return;

    recentList.innerHTML = "";

    const list = (page === "overview") ? expenses : expenses.slice(0, 5);

    list.forEach(e => {
        const dateStr = e.date ? new Date(e.date).toLocaleDateString() : "";
        const desc = e.description || "No description";
        const payerText = e.payer ? ` • ${e.payer}` : "";

        recentList.innerHTML += `
            <div class="row">
                <span>${dateStr} • ${e.category} • ${e.type}${payerText} • ${desc}</span>
                <span class="row-right">
                    <span>CHF ${e.amount.toFixed(2)}</span>
                    <button class="delete-expense" type="button" data-delete-id="${e.id}">Delete</button>
                </span>
            </div>
        `;
    });
}

function renderAll() {
    updateSummary();
    updateCategoryBreakdown();
    updateRecentExpenses();
}

// ---------- Export / Import (JSON) ----------

// Create a hidden file input for importing JSON
const importFileInput = document.createElement("input");
importFileInput.type = "file";
importFileInput.accept = "application/json";
importFileInput.style.display = "none";
document.body.appendChild(importFileInput);

// EXPORT: download expenses as JSON file
exportBtn?.addEventListener("click", () => {
    const payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        expenses
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `budget-tracker-${date}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    URL.revokeObjectURL(url);
});

// IMPORT: choose a JSON file and load it into the app (replaces current data)
importBtn?.addEventListener("click", () => {
    importFileInput.value = ""; // allow importing same file twice
    importFileInput.click();
});

importFileInput.addEventListener("change", async () => {
    const file = importFileInput.files?.[0];
    if (!file) return;

    try {
        const text = await file.text();
        const data = JSON.parse(text);

        // Accept either { expenses: [...] } or just [...]
        const importedExpenses = Array.isArray(data) ? data : data?.expenses;

        if (!Array.isArray(importedExpenses)) return;

        // Minimal validation/normalization
        const cleaned = importedExpenses
            .filter(e => e && typeof e === "object")
            .map(e => ({
                id: (typeof e.id === "string" && e.id.trim()) ? e.id : makeId(),
                payer: e.payer ? String(e.payer) : "",
                amount: Number(e.amount) || 0,
                category: String(e.category || "Other"),
                description: e.description ? String(e.description) : "",
                type: String(e.type || "One-time"),
                date: e.date ? new Date(e.date) : new Date()
            }))
            .filter(e => e.amount > 0);

        // Replace current in-memory array (keep same reference)
        expenses.splice(0, expenses.length, ...cleaned);

        // Refresh UI
        saveExpenses();
        updateSummary();
        updateCategoryBreakdown();
        updateRecentExpenses();
    } catch {
        // Invalid JSON / unexpected format -> do nothing
    }
});

// Initial render (so overview page shows saved data immediately)
renderAll();