/**
 * app.js
 * Controlador principal, navegação, saúde, metas, backups e PWA.
 */
(function () {
  "use strict";

  const Data = window.FinanceData;
  let toastTimer = null;
  let deferredInstallPrompt = null;
  let serviceWorkerRegistration = null;

  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
  }

  function showView(viewName) {
    document.querySelectorAll(".view").forEach(view => {
      view.classList.toggle("active", view.id === `${viewName}-view`);
    });

    document.querySelectorAll("[data-view-target]").forEach(button => {
      button.classList.toggle("active", button.dataset.viewTarget === viewName);
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  }

  function applyTheme() {
    const state = Data.getState();
    document.documentElement.dataset.theme = state.settings.theme;
    document.getElementById("app-name-title").textContent = state.settings.appName;
    document.title = state.settings.appName;
  }

  function toggleTheme() {
    Data.updateState(state => {
      state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
    });
  }

  function refreshAll() {
    applyTheme();
    window.FinanceDashboard.updateDashboard();
    window.FinanceTransactions.renderTransactions();
    window.FinanceBudget.renderBudget();
    renderHealth();
    renderGoals();
    loadSettings();
  }

  // ---------------- Saúde ----------------

  function calculateHealthScore(log) {
    if (!log) return 0;

    const scores = [];

    if (log.waterMl !== "" && log.waterMl != null) {
      scores.push(Math.min(100, (Data.toNumber(log.waterMl) / 2000) * 100));
    }

    if (log.sleepHours !== "" && log.sleepHours != null) {
      const hours = Data.toNumber(log.sleepHours);
      scores.push(hours >= 7 && hours <= 9 ? 100 : hours >= 6 && hours <= 10 ? 70 : 35);
    }

    if (log.exerciseMin !== "" && log.exerciseMin != null) {
      scores.push(Math.min(100, (Data.toNumber(log.exerciseMin) / 30) * 100));
    }

    if (log.mood) {
      scores.push((Data.toNumber(log.mood) / 5) * 100);
    }

    if (log.stress) {
      scores.push(((6 - Data.toNumber(log.stress)) / 5) * 100);
    }

    if (!scores.length) return 0;
    return Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length);
  }

  function calculateNoImpulseStreak() {
    const health = Data.getState().health;
    let streak = 0;
    const date = new Date(`${Data.getToday()}T12:00:00`);

    for (let index = 0; index < 366; index += 1) {
      const key = date.toISOString().slice(0, 10);
      if (health[key]?.noImpulse) {
        streak += 1;
        date.setDate(date.getDate() - 1);
      } else {
        break;
      }
    }

    return streak;
  }

  function loadHealthForm(date) {
    const log = Data.getState().health[date] || {};

    document.getElementById("health-water").value = log.waterMl ?? "";
    document.getElementById("health-sleep").value = log.sleepHours ?? "";
    document.getElementById("health-exercise").value = log.exerciseMin ?? "";
    document.getElementById("health-mood").value = log.mood ?? "";
    document.getElementById("health-stress").value = log.stress ?? "";
    document.getElementById("health-note").value = log.note ?? "";
    document.getElementById("health-no-impulse").checked = Boolean(log.noImpulse);
  }

  function saveHealth(event) {
    event.preventDefault();

    const date = document.getElementById("health-date").value;
    if (!date) {
      alert("Informe a data do registro.");
      return;
    }

    const log = {
      waterMl: document.getElementById("health-water").value === ""
        ? ""
        : Data.toNumber(document.getElementById("health-water").value),
      sleepHours: document.getElementById("health-sleep").value === ""
        ? ""
        : Data.toNumber(document.getElementById("health-sleep").value),
      exerciseMin: document.getElementById("health-exercise").value === ""
        ? ""
        : Data.toNumber(document.getElementById("health-exercise").value),
      mood: document.getElementById("health-mood").value,
      stress: document.getElementById("health-stress").value,
      note: document.getElementById("health-note").value.trim(),
      noImpulse: document.getElementById("health-no-impulse").checked
    };

    Data.updateState(state => {
      state.health[date] = log;
    });

    showToast("Registro de saúde salvo.");
  }

  function deleteHealth(date) {
    if (!confirm(`Excluir o registro de ${Data.formatDate(date)}?`)) return;

    Data.updateState(state => {
      delete state.health[date];
    });

    showToast("Registro de saúde excluído.");
  }

  function renderHealth() {
    const state = Data.getState();
    const today = Data.getToday();
    const todayLog = state.health[today] || {};

    document.getElementById("health-score").textContent = calculateHealthScore(todayLog);
    document.getElementById("health-today-water").textContent = `${Data.toNumber(todayLog.waterMl)} ml`;
    document.getElementById("health-today-sleep").textContent = `${Data.toNumber(todayLog.sleepHours)} h`;
    document.getElementById("health-today-exercise").textContent = `${Data.toNumber(todayLog.exerciseMin)} min`;
    document.getElementById("health-streak").textContent = `${calculateNoImpulseStreak()} dias`;

    const history = document.getElementById("health-history");
    const entries = Object.entries(state.health)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 14);

    if (!entries.length) {
      history.innerHTML = '<div class="empty-state">Nenhum registro de saúde.</div>';
      return;
    }

    history.innerHTML = entries.map(([date, log]) => `
      <div class="list-item" data-health-date="${date}">
        <div class="item-icon">♥</div>
        <div>
          <div class="item-title">${Data.formatDate(date)}</div>
          <div class="item-meta">
            ${Data.toNumber(log.waterMl)} ml ·
            ${Data.toNumber(log.sleepHours)} h de sono ·
            ${Data.toNumber(log.exerciseMin)} min de atividade
            ${log.noImpulse ? " · sem compra por impulso" : ""}
          </div>
        </div>
        <div class="item-right">
          <div class="item-value">${calculateHealthScore(log)} pts</div>
          <div class="item-actions">
            <button class="action-button" data-health-action="delete" type="button">🗑️ Excluir</button>
          </div>
        </div>
      </div>
    `).join("");
  }

  // ---------------- Metas ----------------

  function resetGoalForm() {
    document.getElementById("goal-form").reset();
    document.getElementById("goal-id").value = "";
    document.getElementById("goal-current").value = 0;
    document.getElementById("goal-monthly").value = 0;
  }

  function openGoalModal(goal = null) {
    resetGoalForm();

    if (goal) {
      document.getElementById("goal-id").value = goal.id;
      document.getElementById("goal-name").value = goal.name;
      document.getElementById("goal-target").value = goal.target;
      document.getElementById("goal-current").value = goal.current;
      document.getElementById("goal-monthly").value = goal.monthly;
      document.getElementById("goal-deadline").value = goal.deadline || "";
    }

    openModal("goal-modal");
  }

  function saveGoal(event) {
    event.preventDefault();

    const id = Data.toNumber(document.getElementById("goal-id").value);
    const goal = {
      id: id || Data.generateId(),
      name: document.getElementById("goal-name").value.trim(),
      target: Math.abs(Data.toNumber(document.getElementById("goal-target").value)),
      current: Math.abs(Data.toNumber(document.getElementById("goal-current").value)),
      monthly: Math.abs(Data.toNumber(document.getElementById("goal-monthly").value)),
      deadline: document.getElementById("goal-deadline").value
    };

    if (!goal.name || goal.target <= 0) {
      alert("Informe o nome e um valor-alvo maior que zero.");
      return;
    }

    Data.updateState(state => {
      const index = state.goals.findIndex(item => item.id === id);
      if (index >= 0) state.goals[index] = goal;
      else state.goals.push(goal);
    });

    closeModal("goal-modal");
    showToast(id ? "Meta atualizada." : "Meta criada.");
  }

  function editGoal(id) {
    const goal = Data.getState().goals.find(item => item.id === id);
    if (goal) openGoalModal(goal);
  }

  function deleteGoal(id) {
    const goal = Data.getState().goals.find(item => item.id === id);
    if (!goal || !confirm(`Excluir a meta "${goal.name}"?`)) return;

    Data.updateState(state => {
      state.goals = state.goals.filter(item => item.id !== id);
    });

    showToast("Meta excluída.");
  }

  function renderGoals() {
    const container = document.getElementById("goals-list");
    const goals = Data.getState().goals;

    if (!goals.length) {
      container.innerHTML = '<div class="empty-state">Nenhuma meta financeira cadastrada.</div>';
      return;
    }

    container.innerHTML = goals.map(goal => {
      const percentage = goal.target > 0 ? Math.min(100, (goal.current / goal.target) * 100) : 0;
      const remaining = Math.max(0, goal.target - goal.current);
      const estimatedMonths = goal.monthly > 0 ? Math.ceil(remaining / goal.monthly) : 0;

      return `
        <div class="goal-item" data-goal-id="${goal.id}">
          <div class="goal-row-top">
            <strong>${Data.escapeHTML(goal.name)}</strong>
            <span>${Math.round(percentage)}%</span>
          </div>

          <div class="goal-details">
            ${Data.formatCurrency(goal.current)} de ${Data.formatCurrency(goal.target)}
            ${goal.deadline ? ` · prazo ${Data.formatDate(goal.deadline)}` : ""}
            ${estimatedMonths ? ` · estimativa ${estimatedMonths} meses` : ""}
          </div>

          <div class="progress-track" style="margin-top:9px">
            <div class="progress-bar safe" style="width:${percentage}%"></div>
          </div>

          <div class="item-actions">
            <button class="action-button" data-goal-action="edit" type="button">✏️ Editar</button>
            <button class="action-button" data-goal-action="delete" type="button">🗑️ Excluir</button>
          </div>
        </div>
      `;
    }).join("");
  }

  // ---------------- Configurações e backup ----------------

  function loadSettings() {
    const settings = Data.getState().settings;
    document.getElementById("setting-app-name").value = settings.appName;
    document.getElementById("setting-initial-balance").value = settings.initialBalance;
    document.getElementById("setting-monthly-limit").value = settings.monthlyLimit;
  }

  function saveSettings() {
    const appName = document.getElementById("setting-app-name").value.trim() || "Meu Financeiro";
    const initialBalance = Data.toNumber(document.getElementById("setting-initial-balance").value);
    const monthlyLimit = Math.abs(Data.toNumber(document.getElementById("setting-monthly-limit").value));

    Data.updateState(state => {
      state.settings.appName = appName;
      state.settings.initialBalance = initialBalance;
      state.settings.monthlyLimit = monthlyLimit || 2500;
    });

    showToast("Configurações salvas.");
  }

  async function handleImportJSON(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      await Data.importJSON(file);
      showToast("Backup importado com sucesso.");
    } catch (error) {
      alert(error.message);
    } finally {
      event.target.value = "";
    }
  }

  function resetData() {
    const firstConfirmation = confirm(
      "Apagar todas as transações, orçamentos, metas e registros de saúde deste aparelho?"
    );
    if (!firstConfirmation) return;

    const secondConfirmation = confirm(
      "Esta ação não pode ser desfeita sem um backup. Confirma a exclusão?"
    );
    if (!secondConfirmation) return;

    Data.clearState();
    showToast("Todos os dados foram apagados.");
  }

  // ---------------- PWA e atualizações ----------------

  function setupInstallPrompt() {
    const installButton = document.getElementById("install-app-btn");

    window.addEventListener("beforeinstallprompt", event => {
      event.preventDefault();
      deferredInstallPrompt = event;
      installButton.hidden = false;
    });

    installButton.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;

      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installButton.hidden = true;
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      installButton.hidden = true;
      showToast("Aplicativo instalado.");
    });
  }

  function showUpdateBanner(registration) {
    serviceWorkerRegistration = registration;
    document.getElementById("update-banner").hidden = false;
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("./service-worker.js").then(registration => {
      serviceWorkerRegistration = registration;
      registration.update();

      if (registration.waiting) {
        showUpdateBanner(registration);
      }

      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        if (!worker) return;

        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            showUpdateBanner(registration);
          }
        });
      });
    }).catch(error => {
      console.error("Falha ao registrar o Service Worker:", error);
    });

    document.getElementById("update-app-btn").addEventListener("click", () => {
      const waiting = serviceWorkerRegistration?.waiting;
      if (waiting) {
        waiting.postMessage({ type: "SKIP_WAITING" });
      } else {
        window.location.reload();
      }
    });

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      window.location.reload();
    });
  }

  // ---------------- Inicialização ----------------

  function bindEvents() {
    document.querySelectorAll("[data-view-target]").forEach(button => {
      button.addEventListener("click", () => showView(button.dataset.viewTarget));
    });

    document.querySelectorAll("[data-close-modal]").forEach(button => {
      button.addEventListener("click", () => closeModal(button.dataset.closeModal));
    });

    document.querySelectorAll(".modal").forEach(modal => {
      modal.addEventListener("click", event => {
        if (event.target === modal) closeModal(modal.id);
      });
    });

    document.getElementById("theme-toggle").addEventListener("click", toggleTheme);

    document.getElementById("health-date").addEventListener("change", event => {
      loadHealthForm(event.target.value);
    });

    document.getElementById("health-form").addEventListener("submit", saveHealth);

    document.getElementById("health-history").addEventListener("click", event => {
      const button = event.target.closest("[data-health-action]");
      const item = event.target.closest("[data-health-date]");
      if (button && item && button.dataset.healthAction === "delete") {
        deleteHealth(item.dataset.healthDate);
      }
    });

    document.getElementById("open-goal-modal").addEventListener("click", () => openGoalModal());
    document.getElementById("goal-form").addEventListener("submit", saveGoal);

    document.getElementById("goals-list").addEventListener("click", event => {
      const button = event.target.closest("[data-goal-action]");
      const item = event.target.closest("[data-goal-id]");
      if (!button || !item) return;

      const id = Data.toNumber(item.dataset.goalId);
      if (button.dataset.goalAction === "edit") editGoal(id);
      if (button.dataset.goalAction === "delete") deleteGoal(id);
    });

    document.getElementById("save-settings").addEventListener("click", saveSettings);
    document.getElementById("export-json").addEventListener("click", () => {
      Data.exportJSON();
      showToast("Backup JSON criado.");
    });

    document.getElementById("import-json").addEventListener("click", () => {
      document.getElementById("import-json-file").click();
    });

    document.getElementById("import-json-file").addEventListener("change", handleImportJSON);

    document.getElementById("export-csv").addEventListener("click", () => {
      Data.exportTransactionsCSV();
      showToast("Arquivo CSV criado.");
    });

    document.getElementById("reset-app-data").addEventListener("click", resetData);

    window.addEventListener("finance:data-changed", refreshAll);
  }

  function init() {
    applyTheme();

    const healthDate = document.getElementById("health-date");
    healthDate.value = Data.getToday();
    loadHealthForm(healthDate.value);

    window.FinanceDashboard.init();
    window.FinanceTransactions.init();
    window.FinanceBudget.init();

    bindEvents();
    renderHealth();
    renderGoals();
    loadSettings();
    setupInstallPrompt();
    registerServiceWorker();
  }

  window.FinanceApp = {
    init,
    showView,
    showToast,
    openModal,
    closeModal,
    refreshAll
  };

  document.addEventListener("DOMContentLoaded", init);
})();
