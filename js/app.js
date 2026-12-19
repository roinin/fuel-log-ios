/* app.js — точка сборки: режимы экрана и публичный API модулей */
"use strict";

window.FL = window.FL || {};

FL.chartMode = "consumption";
FL.tableQuery = "";

FL.openWizard = openWizard;
FL.saveEntry = saveEntry;
FL.saveEntries = saveEntries;
FL.renderAll = renderAll;
FL.renderYearBanner = renderYearBanner;
FL.openReminders = openReminders;
FL.bindEvents = bindEvents;
FL.lastFuel = lastFuel;
FL.initTheme = initTheme;
FL.initStyle = initStyle;
FL.renderByStyle = renderByStyle;
FL.renderStyleSelect = renderStyleSelect;
FL.maybeOnboard = maybeOnboard;
