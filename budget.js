/**
 * budget.js
 * Orçamentos mensais por categoria e barras de progresso.
 */
(function () {
  "use strict";

  const Data = window.FinanceData;
  const elements = {};

  function cacheElements() {
    elements.modal = document.getElementById("budget-modal");
    elements.form = document.getElementById("budget-form");
    elements.id = document.getElementById("budget-id");
    elements.category = document.getElementById("budget-category");
    elements.value = document.getElementById("budget-value");
    elements.month = document.getElementById("budget-month");
    elements.viewMonth = document.getElementById("budget-view-month");
    elements.list = document.getElementById("budget-categories");
    elements.total = document.getElementById("budget-total");
    elements.spent = document.getElementById("budget-spent");
    elements.available = document.getElementById("budget-available");
  }

  function populateCategories(selected = "") {
    const categories = Data.categories.expense;
    elements.category.innerHTML = categories.map(category => `
      <option value="${Data.escapeHTML(category)}">${Data.escapeHTML(category)}</option>
    `).join("");

    if (selected && !categories.includes(selected)) {
      const option = document.createElement("option");
      option.value = selected;
      option.textContent = selected;
      elements.category.appendChild(option);
    }

    elements.category.value = selected || categories[0];
  }

  function openModal(budget = null) {
    elements.form.reset();
    elements.id.value = "";
    elements.month.value = elements.viewMonth.value || Data.getCurrentMonth();
    populateCategories();

    if (budget) {
      elements.id.value = budget.id;
      elements.value.value = budget.value;
      elements.month.value = budget.month;
      populateCategories(budget.category);
    }

    elements.modal.classList.add("open");
    elements.modal.setAttribute("aria-hidden", "false");
    setTimeout(() => elements.value.focus(), 50);
  }

  function closeModal() {
    elements.modal.classList.remove("open");
    elements.modal.setAttribute("aria-hidden", "true");
  }

  function saveBudget(event) {
    event.preventDefault();

    const id = Data.toNumber(elements.id.value);
    const budget = {
      id: id || Data.generateId(),
      category: elements.category.value,
      value: Math.abs(Data.toNumber(elements.value.value)),
      month: elements.month.value
    };

    if (!budget.category || !budget.month || budget.value <= 0) {
      alert("Preencha a categoria, o mês e um valor maior que zero.");
      return;
    }

    Data.updateState(state => {
      const sameCategoryIndex = state.budgets.findIndex(item =>
        item.month === budget.month &&
        item.category === budget.category &&
        item.id !== id
      );

      const editIndex = state.budgets.findIndex(item => item.id === id);

      if (editIndex >= 0) {
        state.budgets[editIndex] = budget;
      } else if (sameCategoryIndex >= 0) {
        state.budgets[sameCategoryIndex] = {
          ...state.budgets[sameCategoryIndex],
          value: budget.value
        };
      } else {
        state.budgets.push(budget);
      }
    });

    elements.viewMonth.value = budget.month;
    closeModal();
    window.FinanceApp.showToast(id ? "Orçamento atualizado." : "Orçamento salvo.");
  }

  function getProgressClass(percentage) {
    if (percentage > 90) return "danger";
    if (percentage >= 70) return "warning";
    return "safe";
  }

  function renderBudget() {
    const month = elements.viewMonth.value || Data.getCurrentMonth();
    const budgets = Data.getBudgets()
      .filter(budget => budget.month === month)
      .sort((a, b) => a.category.localeCompare(b.category, "pt-BR"));

    const spentByCategory = Data.getExpensesByCategory(month);
    const totalBudget = budgets.reduce((sum, budget) => sum + budget.value, 0);
    const totalSpent = Object.values(spentByCategory).reduce((sum, value) => sum + value, 0);
    const available = totalBudget - totalSpent;

    elements.total.textContent = Data.formatCurrency(totalBudget);
    elements.spent.textContent = Data.formatCurrency(totalSpent);
    elements.available.textContent = Data.formatCurrency(available);
    elements.available.classList.toggle("negative", available < 0);

    if (!budgets.length) {
      elements.list.innerHTML = `
        <div class="empty-state">
          Nenhum orçamento definido para ${Data.escapeHTML(Data.formatMonth(month))}.
        </div>
      `;
      return;
    }

    elements.list.innerHTML = budgets.map(budget => {
      const spent = spentByCategory[budget.category] || 0;
      const percentage = budget.value > 0 ? (spent / budget.value) * 100 : 0;
      const barWidth = Math.min(100, Math.max(0, percentage));
      const progressClass = getProgressClass(percentage);
      const alertIcon = percentage > 100 ? " ⚠️" : "";

      return `
        <div class="budget-item" data-budget-id="${budget.id}">
          <div class="budget-row-top">
            <strong>${Data.escapeHTML(budget.category)}${alertIcon}</strong>
            <span>${Math.round(percentage)}%</span>
          </div>

          <div class="budget-details">
            ${Data.formatCurrency(spent)} gastos de ${Data.formatCurrency(budget.value)}
          </div>

          <div class="progress-track" style="margin-top:9px">
            <div class="progress-bar ${progressClass}" style="width:${barWidth}%"></div>
          </div>

          <div class="item-actions">
            <button class="action-button" data-budget-action="edit" type="button">✏️ Editar</button>
            <button class="action-button" data-budget-action="delete" type="button">🗑️ Excluir</button>
          </div>
        </div>
      `;
    }).join("");
  }

  function editBudget(id) {
    const budget = Data.getBudgets().find(item => item.id === id);
    if (budget) openModal(budget);
  }

  function deleteBudget(id) {
    const budget = Data.getBudgets().find(item => item.id === id);
    if (!budget) return;

    if (!confirm(`Excluir o orçamento de ${budget.category}?`)) return;

    Data.updateState(state => {
      state.budgets = state.budgets.filter(item => item.id !== id);
    });

    window.FinanceApp.showToast("Orçamento excluído.");
  }

  function handleListClick(event) {
    const button = event.target.closest("[data-budget-action]");
    const item = event.target.closest("[data-budget-id]");
    if (!button || !item) return;

    const id = Data.toNumber(item.dataset.budgetId);
    if (button.dataset.budgetAction === "edit") editBudget(id);
    if (button.dataset.budgetAction === "delete") deleteBudget(id);
  }

  function init() {
    cacheElements();
    elements.viewMonth.value = Data.getCurrentMonth();
    elements.month.value = Data.getCurrentMonth();
    populateCategories();

    document.getElementById("open-budget-modal").addEventListener("click", () => openModal());
    elements.form.addEventListener("submit", saveBudget);
    elements.viewMonth.addEventListener("change", renderBudget);
    elements.list.addEventListener("click", handleListClick);

    renderBudget();
  }

  window.FinanceBudget = {
    init,
    renderBudget,
    openModal,
    closeModal
  };
})();
