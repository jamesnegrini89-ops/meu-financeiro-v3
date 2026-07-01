/**
 * dashboard.js
 * Cálculos e renderização do painel principal.
 */
(function () {
  "use strict";

  const Data = window.FinanceData;

  function getSelectedMonth() {
    const field = document.getElementById("dashboard-month");
    return field?.value || Data.getCurrentMonth();
  }

  function calculateMonthTotals(month) {
    return Data.getTransactionsByMonth(month).reduce(
      (totals, transaction) => {
        totals[transaction.type] += transaction.amount;
        return totals;
      },
      { income: 0, expense: 0, investment: 0 }
    );
  }

  function renderTotals(month) {
    const totals = calculateMonthTotals(month);
    const balance = totals.income - totals.expense - totals.investment;

    document.getElementById("total-income").textContent = Data.formatCurrency(totals.income);
    document.getElementById("total-expense").textContent = Data.formatCurrency(totals.expense);
    document.getElementById("total-investment").textContent = Data.formatCurrency(totals.investment);

    const balanceElement = document.getElementById("balance");
    balanceElement.textContent = Data.formatCurrency(balance);
    balanceElement.classList.toggle("negative", balance < 0);

    return { ...totals, balance };
  }

  function renderRecentTransactions() {
    const container = document.getElementById("recent-transactions");
    const transactions = Data.getTransactions()
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      .slice(0, 5);

    if (!transactions.length) {
      container.innerHTML = '<div class="empty-state">Nenhuma transação registrada.</div>';
      return;
    }

    container.innerHTML = transactions.map(transaction => {
      const icon = transaction.type === "income" ? "💰" : transaction.type === "investment" ? "📈" : "💸";
      const sign = transaction.type === "income" ? "+" : "−";
      const valueClass = `value-${transaction.type}`;
      const plannedBadge = transaction.status === "planned"
        ? '<span class="status-badge">Planejada</span>'
        : "";

      return `
        <div class="list-item">
          <div class="item-icon">${icon}</div>
          <div>
            <div class="item-title">${Data.escapeHTML(transaction.description)}</div>
            <div class="item-meta">
              ${Data.formatDate(transaction.date)} · ${Data.escapeHTML(transaction.category)}
              ${plannedBadge}
            </div>
          </div>
          <div class="item-right">
            <div class="item-value ${valueClass}">${sign} ${Data.formatCurrency(transaction.amount)}</div>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderCategoryChart(month) {
    const container = document.getElementById("category-chart");
    const categories = Object.entries(Data.getExpensesByCategory(month))
      .sort((a, b) => b[1] - a[1]);

    const total = categories.reduce((sum, [, value]) => sum + value, 0);

    if (!categories.length || total <= 0) {
      container.innerHTML = '<div class="empty-state">Não há despesas neste mês.</div>';
      return;
    }

    container.innerHTML = categories.map(([category, value]) => {
      const percentage = (value / total) * 100;

      return `
        <div class="chart-row">
          <div class="chart-row-top">
            <span>${Data.escapeHTML(category)}</span>
            <strong>${Data.formatCurrency(value)} · ${Math.round(percentage)}%</strong>
          </div>
          <div class="chart-track">
            <div class="chart-bar" style="width:${Math.max(2, percentage)}%"></div>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderInsights(month, totals) {
    const container = document.getElementById("dashboard-insights");
    const state = Data.getState();
    const limit = Data.toNumber(state.settings.monthlyLimit);
    const insights = [];
    const savingRate = totals.income > 0
      ? ((totals.income - totals.expense) / totals.income) * 100
      : 0;

    if (!Data.getTransactions().length) {
      insights.push({
        title: "Comece registrando",
        text: "Adicione receitas e despesas para receber análises automáticas."
      });
    }

    if (limit > 0) {
      const use = (totals.expense / limit) * 100;
      if (use > 100) {
        insights.push({
          title: "Limite excedido",
          text: `As despesas ultrapassaram o limite geral em ${Data.formatCurrency(totals.expense - limit)}.`
        });
      } else if (use >= 80) {
        insights.push({
          title: "Atenção ao orçamento",
          text: `Você já utilizou ${Math.round(use)}% do limite mensal geral.`
        });
      } else {
        insights.push({
          title: "Orçamento controlado",
          text: `Ainda restam ${Data.formatCurrency(Math.max(0, limit - totals.expense))} no limite geral.`
        });
      }
    }

    if (totals.income > 0) {
      insights.push({
        title: savingRate >= 20 ? "Boa margem de poupança" : "Margem para melhorar",
        text: `A diferença entre receitas e despesas corresponde a aproximadamente ${Math.round(savingRate)}% das receitas.`
      });
    }

    const categoryEntries = Object.entries(Data.getExpensesByCategory(month)).sort((a, b) => b[1] - a[1]);
    if (categoryEntries.length) {
      insights.push({
        title: "Maior categoria",
        text: `${categoryEntries[0][0]} concentrou ${Data.formatCurrency(categoryEntries[0][1])} em despesas.`
      });
    }

    container.innerHTML = insights.slice(0, 3).map(insight => `
      <div class="insight">
        <strong>${Data.escapeHTML(insight.title)}</strong>
        <p>${Data.escapeHTML(insight.text)}</p>
      </div>
    `).join("");
  }

  function updateDashboard() {
    const monthField = document.getElementById("dashboard-month");
    if (!monthField.value) {
      monthField.value = Data.getCurrentMonth();
    }

    const month = getSelectedMonth();
    const totals = renderTotals(month);
    renderRecentTransactions();
    renderCategoryChart(month);
    renderInsights(month, totals);
  }

  function init() {
    document.getElementById("dashboard-month").addEventListener("change", updateDashboard);
    updateDashboard();
  }

  window.FinanceDashboard = {
    init,
    updateDashboard,
    calculateMonthTotals
  };
})();
