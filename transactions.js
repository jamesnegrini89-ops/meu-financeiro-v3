/**
 * transactions.js
 * Cadastro, edição, exclusão, filtros e listagem de transações.
 */
(function () {
  "use strict";

  const Data = window.FinanceData;

  const elements = {};

  function cacheElements() {
    elements.modal = document.getElementById("transaction-modal");
    elements.form = document.getElementById("transaction-form");
    elements.modalTitle = document.getElementById("transaction-modal-title");
    elements.id = document.getElementById("trans-id");
    elements.type = document.getElementById("trans-type");
    elements.category = document.getElementById("trans-category");
    elements.value = document.getElementById("trans-value");
    elements.date = document.getElementById("trans-date");
    elements.account = document.getElementById("trans-account");
    elements.status = document.getElementById("trans-status");
    elements.description = document.getElementById("trans-description");
    elements.list = document.getElementById("transactions-list");
    elements.filterType = document.getElementById("filter-type");
    elements.filterCategory = document.getElementById("filter-category");
    elements.filterMonth = document.getElementById("filter-month");
    elements.filterSearch = document.getElementById("filter-search");
    elements.filteredTotal = document.getElementById("filtered-total");
  }

  function openModal(transaction = null) {
    elements.form.reset();
    elements.id.value = "";
    elements.date.value = Data.getToday();
    elements.type.value = "expense";
    elements.status.value = "paid";
    updateCategoryOptions("expense");

    if (transaction) {
      elements.modalTitle.textContent = "Editar transação";
      elements.id.value = transaction.id;
      elements.type.value = transaction.type;
      updateCategoryOptions(transaction.type, transaction.category);
      elements.value.value = transaction.amount;
      elements.date.value = transaction.date;
      elements.account.value = transaction.account || "";
      elements.status.value = transaction.status || "paid";
      elements.description.value = transaction.description || "";
    } else {
      elements.modalTitle.textContent = "Nova transação";
    }

    elements.modal.classList.add("open");
    elements.modal.setAttribute("aria-hidden", "false");
    setTimeout(() => elements.value.focus(), 50);
  }

  function closeModal() {
    elements.modal.classList.remove("open");
    elements.modal.setAttribute("aria-hidden", "true");
  }

  function updateCategoryOptions(type, selectedCategory = "") {
    const options = Data.categories[type] || Data.categories.expense;
    elements.category.innerHTML = options.map(category => `
      <option value="${Data.escapeHTML(category)}">${Data.escapeHTML(category)}</option>
    `).join("");

    if (selectedCategory && !options.includes(selectedCategory)) {
      const customOption = document.createElement("option");
      customOption.value = selectedCategory;
      customOption.textContent = selectedCategory;
      elements.category.appendChild(customOption);
    }

    elements.category.value = selectedCategory || options[0];
  }

  function populateFilterCategories() {
    const allCategories = new Set([
      ...Data.categories.income,
      ...Data.categories.expense,
      ...Data.categories.investment,
      ...Data.getTransactions().map(transaction => transaction.category)
    ]);

    const currentValue = elements.filterCategory.value || "all";
    elements.filterCategory.innerHTML = '<option value="all">Todas</option>' +
      [...allCategories]
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map(category => `<option value="${Data.escapeHTML(category)}">${Data.escapeHTML(category)}</option>`)
        .join("");

    elements.filterCategory.value = [...allCategories].includes(currentValue) ? currentValue : "all";
  }

  function validateTransaction(transaction) {
    if (!transaction.description.trim()) {
      throw new Error("Informe uma descrição.");
    }

    if (!transaction.category) {
      throw new Error("Selecione uma categoria.");
    }

    if (!transaction.date) {
      throw new Error("Informe a data.");
    }

    if (transaction.amount <= 0) {
      throw new Error("O valor deve ser maior que zero.");
    }
  }

  function saveTransaction(event) {
    event.preventDefault();

    const id = Data.toNumber(elements.id.value);
    const transaction = {
      id: id || Data.generateId(),
      type: elements.type.value,
      category: elements.category.value,
      amount: Math.abs(Data.toNumber(elements.value.value)),
      date: elements.date.value,
      description: elements.description.value.trim(),
      account: elements.account.value.trim(),
      status: elements.status.value,
      note: ""
    };

    try {
      validateTransaction(transaction);

      Data.updateState(state => {
        const index = state.transactions.findIndex(item => item.id === id);
        if (index >= 0) {
          state.transactions[index] = transaction;
        } else {
          state.transactions.push(transaction);
        }
      });

      closeModal();
      window.FinanceApp.showToast(id ? "Transação atualizada." : "Transação adicionada.");
    } catch (error) {
      alert(error.message);
    }
  }

  function getFilteredTransactions() {
    const type = elements.filterType.value;
    const category = elements.filterCategory.value;
    const month = elements.filterMonth.value;
    const search = elements.filterSearch.value.trim().toLowerCase();

    return Data.getTransactions()
      .filter(transaction => {
        const typeMatches =
          type === "all" ||
          (type === "planned" && transaction.status === "planned") ||
          (type !== "planned" && transaction.type === type && transaction.status !== "planned");

        const categoryMatches = category === "all" || transaction.category === category;
        const monthMatches = !month || Data.getMonthFromDate(transaction.date) === month;
        const searchMatches = !search || [
          transaction.description,
          transaction.category,
          transaction.account
        ].some(value => String(value || "").toLowerCase().includes(search));

        return typeMatches && categoryMatches && monthMatches && searchMatches;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  }

  function renderTransactions() {
    populateFilterCategories();
    const transactions = getFilteredTransactions();

    const signedTotal = transactions.reduce((total, transaction) => {
      if (transaction.type === "income") return total + transaction.amount;
      return total - transaction.amount;
    }, 0);

    elements.filteredTotal.textContent = Data.formatCurrency(signedTotal);
    elements.filteredTotal.className = signedTotal < 0 ? "value-expense" : "value-income";

    if (!transactions.length) {
      elements.list.innerHTML = '<div class="empty-state">Nenhuma transação encontrada.</div>';
      return;
    }

    elements.list.innerHTML = transactions.map(transaction => {
      const icon = transaction.type === "income" ? "💰" : transaction.type === "investment" ? "📈" : "💸";
      const sign = transaction.type === "income" ? "+" : "−";
      const valueClass = `value-${transaction.type}`;
      const plannedBadge = transaction.status === "planned"
        ? '<span class="status-badge">Planejada</span>'
        : "";

      return `
        <div class="list-item" data-id="${transaction.id}">
          <div class="item-icon">${icon}</div>

          <div>
            <div class="item-title">${Data.escapeHTML(transaction.description)}</div>
            <div class="item-meta">
              ${Data.formatDate(transaction.date)} · ${Data.escapeHTML(transaction.category)}
              ${transaction.account ? ` · ${Data.escapeHTML(transaction.account)}` : ""}
              ${plannedBadge}
            </div>
          </div>

          <div class="item-right">
            <div class="item-value ${valueClass}">${sign} ${Data.formatCurrency(transaction.amount)}</div>
            <div class="item-actions">
              <button class="action-button" data-action="edit" type="button" title="Editar">✏️</button>
              <button class="action-button" data-action="delete" type="button" title="Excluir">🗑️</button>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  function editTransaction(id) {
    const transaction = Data.getTransactions().find(item => item.id === id);
    if (transaction) {
      openModal(transaction);
    }
  }

  function deleteTransaction(id) {
    const transaction = Data.getTransactions().find(item => item.id === id);
    if (!transaction) return;

    const confirmed = confirm(`Excluir a transação "${transaction.description}"?`);
    if (!confirmed) return;

    Data.updateState(state => {
      state.transactions = state.transactions.filter(item => item.id !== id);
    });

    window.FinanceApp.showToast("Transação excluída.");
  }

  function handleListClick(event) {
    const button = event.target.closest("[data-action]");
    const item = event.target.closest("[data-id]");
    if (!button || !item) return;

    const id = Data.toNumber(item.dataset.id);
    if (button.dataset.action === "edit") editTransaction(id);
    if (button.dataset.action === "delete") deleteTransaction(id);
  }

  function clearFilters() {
    elements.filterType.value = "all";
    elements.filterCategory.value = "all";
    elements.filterMonth.value = Data.getCurrentMonth();
    elements.filterSearch.value = "";
    renderTransactions();
  }

  function init() {
    cacheElements();
    elements.filterMonth.value = Data.getCurrentMonth();

    document.getElementById("open-transaction-modal").addEventListener("click", () => openModal());
    elements.form.addEventListener("submit", saveTransaction);
    elements.type.addEventListener("change", () => updateCategoryOptions(elements.type.value));
    elements.list.addEventListener("click", handleListClick);

    [elements.filterType, elements.filterCategory, elements.filterMonth]
      .forEach(element => element.addEventListener("change", renderTransactions));

    elements.filterSearch.addEventListener("input", renderTransactions);
    document.getElementById("clear-filters").addEventListener("click", clearFilters);

    renderTransactions();
  }

  window.FinanceTransactions = {
    init,
    renderTransactions,
    openModal,
    closeModal
  };
})();
