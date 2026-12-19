/* events.js — подписки на события интерфейса (bindEvents) */
"use strict";

window.FL = window.FL || {};

/* ---- Обработчики событий ---- */
function bindEvents(){
  var on = function(id, ev, fn){
    var node = FL.el(id);
    if(!node){ FL.log && FL.log("W", "bind: element #" + id + " not found"); return; }
    node.addEventListener(ev, fn);
  };
  var fab = FL.el("fab"), fabTag = null;
  if(fab){
    // Состояние жеста изолировано в объекте fabTag (§4: защита гонки долгого/короткого нажатия).
    fabTag = { timer: null, pressing: false, recording: false };
    var fabClearTimer = function(){
      if(fabTag.timer){ clearTimeout(fabTag.timer); fabTag.timer = null; }
    };
    var fabStopRec = function(){ fabClearTimer(); if(fabTag.recording){ fabTag.recording = false; FL.voice.stopVoice(); } };
    var fabRelease = function(){
      fabTag.pressing = false;
      fabClearTimer();
      if(fabTag.recording){ fabTag.recording = false; FL.voice.stopVoice(); return; }
      openWizard(null);
    };
    fab.addEventListener("pointerdown", function(e){
      e.preventDefault();
      fabTag.pressing = true;
      fabTag.timer = setTimeout(function(){
        if(!fabTag.pressing) return;
        fabTag.recording = true;
        FL.log && FL.log("I", "fab: long press -> startVoice");
        FL.voice.startVoice();
      }, 520);
    });
    fab.addEventListener("pointerup", function(){
      FL.log && FL.log("I", "fab: release " + (fabTag.recording ? "-> stopVoice" : "-> openWizard"));
      fabRelease();
    });
    fab.addEventListener("pointerleave", function(){ fabStopRec(); });
    fab.addEventListener("pointercancel", function(){ fabStopRec(); });
    fab.addEventListener("contextmenu", function(e){ e.preventDefault(); });
    // Сброс записи при сворачивании/потере фокуса, чтобы распознавание не зависло фоновым.
    document.addEventListener("visibilitychange", function(){ if(document.hidden) fabStopRec(); });
    window.addEventListener("blur", function(){ fabStopRec(); });
  }

  on("sheetClose", "click", closeWizard);
  on("wizBack", "click", function(){
    if(wiz.step > 0){ wiz.step--; renderWizard(); }
  });
  on("wizNext", "click", wizNext);
  on("wizBody", "click", function(ev){
    var f = ev.target.closest("[data-fuel]");
    if(f){ wiz.data.fuel = f.dataset.fuel; if(wiz.data.fuel2 === wiz.data.fuel) wiz.data.fuel2 = ""; renderWizard(); return; }
    var f2 = ev.target.closest("[data-fuel2]");
    if(f2){
      wiz.data.fuel2 = f2.dataset.fuel2 || "";
      if(!wiz.data.fuel2){ wiz.data.vol2 = null; wiz.data.ppl2 = null; }
      renderWizard();
      return;
    }
    var b = ev.target.closest("[data-full]");
    if(b){ wiz.data.full = b.dataset.full === "1"; renderWizard(); }
  });
  on("wizBody", "keydown", function(ev){
    if(ev.key === "Enter"){ ev.preventDefault(); wizNext(); }
  });
  on("sheetWrap", "click", function(ev){
    if(ev.target === FL.el("sheetWrap")) closeWizard();
  });

  on("btnSettings", "click", openSettings);
  on("settingsBack", "click", closeSettings);
  on("btnPrivacy", "click", openPrivacy);
  on("privacyClose", "click", function(){ FL.closeDialog(FL.el("privacyDialog")); });

  on("donateBtnMain", "click", openDonate);
  on("donateBtnSettings", "click", openDonate);
  on("donateBtnReminders", "click", openDonate);
  on("donateBtnExpenses", "click", openDonate);
  on("donateClose", "click", closeDonate);
  on("donatePay", "click", openDonatePay);
  on("donateDialog", "click", function(ev){
    var d = FL.el("donateDialog");
    if(!d || ev.target !== d) return;
    var r = d.getBoundingClientRect();
    if(ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom){ closeDonate(); }
  });
  on("themeSelect", "change", function(ev){ applyTheme(ev.target.value); });
  on("styleSelect", "change", function(ev){
    FL.styleMode = ev.target.value;
    FL.lsSet("fuel-log.style", ev.target.value);
    FL.log && FL.log("I", "style: -> " + ev.target.value);
    FL.renderByStyle();
    renderStyleDesc();
  });
  on("btnDataBackupOpen", "click", function(){ FL.openDialog(FL.el("dataBackupDialog")); });
  on("btnDataImportOpen", "click", function(){ FL.openDialog(FL.el("dataImportDialog")); });
  on("dataBackupClose", "click", function(){ FL.closeDialog(FL.el("dataBackupDialog")); });
  on("dataImportClose", "click", function(){ FL.closeDialog(FL.el("dataImportDialog")); });
  on("btnChangelogOpen", "click", function(){ FL.openDialog(FL.el("changelogDialog")); });
  on("changelogClose", "click", function(){ FL.closeDialog(FL.el("changelogDialog")); });
  on("btnUpdate", "click", checkUpdate);
  on("updateCancel", "click", function(){ FL.closeDialog(FL.el("updateDialog")); });
  on("updateInstall", "click", installUpdate);
  on("changelog", "click", function(ev){
    var b = ev.target.closest("[data-clg]");
    if(b && FL.toggleChangelog) FL.toggleChangelog(+b.dataset.clg);
  });
  on("btnHelp", "click", function(){
    FL.el("sheetTitle").textContent = "Как писать";
    FL.el("wizDots").innerHTML = "";
    FL.el("wizBody").innerHTML = helpContent();
    FL.el("wizBack").style.visibility = "hidden";
    FL.el("wizNext").textContent = "Понятно";
    FL.el("sheetWrap").hidden = false;
    wiz.help = true;
  });

  var segBtns = document.querySelectorAll(".seg button");
  for(var si = 0; si < segBtns.length; si++){
    (function(b){
      b.addEventListener("click", function(){
        FL.chartMode = b.getAttribute("data-mode");
        var all = document.querySelectorAll(".seg button");
        for(var i = 0; i < all.length; i++) all[i].setAttribute("aria-pressed", all[i] === b ? "true" : "false");
        FL.log && FL.log("I", "chart: -> " + FL.chartMode);
        renderMainChart(FL.analyze.analyze());
      });
    })(segBtns[si]);
  }

  on("tableBody", "click", function(ev){
    var thumb = ev.target.closest("img[data-photo]");
    if(thumb){
      var rec = null;
      FL.entries.forEach(function(x){ if(x.id === thumb.dataset.photo) rec = x; });
      if(rec && rec.photo) openPhoto(rec.photo);
      return;
    }
    var btn = ev.target.closest("button[data-act]");
    if(!btn) return;
    var id = btn.dataset.id;
    if(btn.dataset.act === "edit"){ openEdit(id); return; }
    var victim = null;
    FL.entries.forEach(function(x){ if(x.id === id) victim = x; });
    if(!victim) return;
    if(confirm("Удалить запись от " + FL.dateFull(victim.date) + " («" + FL.fmt(victim.vol, 1) + " " + FL.fuelUnit(victim.fuel) + " " + victim.fuel + "»)? Действие необратимо.")) deleteEntry(id);
  });

  on("editCancel", "click", function(){ FL.closeDialog(FL.el("editDialog")); });
  on("photoClose", "click", function(){ FL.closeDialog(FL.el("photoDialog")); });
  on("voiceAnswerClose", "click", function(){ FL.closeDialog(FL.el("voiceAnswerDialog")); });
  on("btnVehicle", "click", openGarage);
  on("btnExpenses", "click", openExpenses);
  on("expensesBack", "click", closeExpenses);
  on("expAdd", "click", function(){ openExpense(null); });
  on("btnAddExpense", "click", function(){ openExpense(null); });
  on("expenseCancel", "click", function(){ FL.closeDialog(FL.el("expenseDialog")); });
  on("expenseForm", "submit", function(ev){
    ev.preventDefault();
    var f = ev.target;
    var amount = FL.num(f.elements.amount.value);
    if(amount === null || amount <= 0){ FL.toast("Введите сумму"); return; }
    var d = f.elements.date.value || FL.isoLocal(new Date()).slice(0, 10);
    var payload = {
      vehicleId: FL.activeVehicleId,
      date: d + "T09:00",
      category: FL.EXPENSE_BY_ID[f.elements.category.value] ? f.elements.category.value : "other",
      amount: amount,
      odo: FL.num(f.elements.odo.value),
      note: (f.elements.note.value || "").trim().slice(0, 200)
    };
    var editId = f.dataset.editId;
    if(editId){
      FL.expenses.forEach(function(x){ if(x.id === editId){ for(var k in payload) x[k] = payload[k]; } });
    }else{
      payload.id = FL.uid();
      FL.expenses.push(payload);
    }
    f.dataset.editId = "";
    commit();
    FL.log && FL.log("I", "expense: " + (editId ? "edit id=" + editId : "add id=" + (payload.id || "?")) + " amount=" + amount + " cat=" + payload.category + " date=" + d);
    renderExpensesScreen();
    FL.closeDialog(FL.el("expenseDialog"));
    FL.toast("Расход сохранён");
  });
  on("expTableBody", "click", function(ev){
    var btn = ev.target.closest("button[data-exp-act]");
    if(!btn) return;
    var id = btn.dataset.expId;
    if(btn.dataset.expAct === "edit"){ openExpense(id); return; }
    if(btn.dataset.expAct === "del" && confirm("Удалить расход?")){ deleteExpense(id); }
  });
  on("btnReminders", "click", openReminders);
  on("remindersBack", "click", closeReminders);
  on("reminderAdd", "click", function(){ openReminder(null); });
  on("reminderCancel", "click", function(){ FL.closeDialog(FL.el("reminderDialog")); });
  on("reminderForm", "submit", function(ev){
    ev.preventDefault();
    var f = ev.target;
    var title = (f.elements.title.value || "").trim();
    if(!title){ FL.toast("Введите название"); return; }
    var payload = {
      vehicleId: FL.activeVehicleId,
      type: FL.REMINDER_BY_ID[f.elements.type.value] ? f.elements.type.value : "other",
      title: title.slice(0, 80),
      dueDate: f.elements.dueDate.value || "",
      dueOdo: FL.num(f.elements.dueOdo.value),
      everyKm: FL.num(f.elements.everyKm.value),
      everyMonths: FL.num(f.elements.everyMonths.value),
      note: (f.elements.note.value || "").trim().slice(0, 200),
      doneDate: ""
    };
    var editId = f.dataset.editId;
    var existing = null;
    if(editId) FL.reminders.forEach(function(r){ if(r.id === editId) existing = r; });
    var a = FL.analyze.analyze();
    var today10 = FL.isoLocal(new Date()).slice(0, 10);
    if(payload.everyMonths > 0 && !payload.dueDate && !(existing && existing.lastDone)){
      payload.lastDone = today10;
    }
    if(payload.everyKm > 0 && payload.dueOdo === null && !(existing && existing.lastOdo !== null) && a.odoMax !== null){
      payload.lastOdo = a.odoMax;
    }
    if(editId){
      FL.reminders.forEach(function(r){ if(r.id === editId){ for(var k in payload) r[k] = payload[k]; } });
      if(FL.notify && FL.notify.clearSnooze) FL.notify.clearSnooze(editId);
    }else{
      payload.id = FL.uid();
      FL.reminders.push(payload);
    }
    f.dataset.editId = "";
    commit();
    FL.log && FL.log("I", "reminder: " + (editId ? "edit id=" + editId : "add id=" + (payload.id || "?")) + " type=" + payload.type + " title=" + payload.title);
    renderRemindersScreen();
    FL.closeDialog(FL.el("reminderDialog"));
    FL.toast("Напоминание сохранено");
  });
  on("remindersList", "click", function(ev){
    var btn = ev.target.closest("button[data-rem-act]");
    if(!btn) return;
    var id = btn.dataset.remId;
    if(btn.dataset.remAct === "done"){ completeReminder(id); return; }
    if(btn.dataset.remAct === "edit"){ openReminder(id); return; }
    if(btn.dataset.remAct === "del" && confirm("Удалить напоминание?")){ deleteReminder(id); }
  });
  on("garageDone", "click", closeGarage);
  on("garageList", "click", function(ev){
    var btn = ev.target.closest("[data-veh]");
    if(btn) setActiveVehicle(btn.dataset.veh);
  });
  on("garageAdd", "click", function(){ openVehicle(null); });
  on("garageEdit", "click", function(){ openVehicle(FL.activeVehicleId); });
  on("garageDelete", "click", function(){
    if(FL.vehicles.length <= 1){ FL.toast("Единственное авто удалить нельзя"); return; }
    var cnt = FL.store.vehicleEntriesCount(FL.activeVehicleId);
    var expCnt = FL.store.activeExpenses().length;
    var remCnt = FL.store.activeReminders().length;
    var parts = [];
    if(cnt) parts.push(cnt + " " + FL.plural(cnt, "запись", "записи", "записей"));
    if(expCnt) parts.push(expCnt + " " + FL.plural(expCnt, "расход", "расхода", "расходов"));
    if(remCnt) parts.push(remCnt + " " + FL.plural(remCnt, "напоминание", "напоминания", "напоминаний"));
    var msg = "Удалить «" + FL.store.vehicleLabel(FL.vehicle) + "»" +
      (parts.length ? " вместе с " + parts.join(", ") : "") + "? Действие необратимо.";
    if(!confirm(msg)) return;
    var gone = FL.activeVehicleId, name = FL.store.vehicleLabel(FL.vehicle);
    var c = FL.store.purgeVehicle(gone);
    FL.store.clearLastAdded();
    commit();
    renderGarage();
    FL.log && FL.log("I", "vehicle: delete id=" + gone + " name=" + name +
      " entries=" + c.entries + " expenses=" + c.expenses + " reminders=" + c.reminders +
      ", left=" + FL.vehicles.length);
    FL.toast("Авто удалено");
  });
  on("vehicleCancel", "click", function(){ FL.closeDialog(FL.el("vehicleDialog")); });
  on("vehicleForm", "input", updateVehicleNote);
  on("vehicleForm", "submit", function(ev){
    ev.preventDefault();
    var f = ev.target;
    var tank = FL.num(f.elements.tank.value);
    var extra = FL.num(f.elements.extra.value);
    var tank2 = FL.num(f.elements.tank2.value);
    var ratio = FL.num(f.elements.ratio.value);
    var fuel = FL.store.normalizeFuel(f.elements.fuel.value) || "АИ-95";
    var fuel2 = FL.store.normalizeFuel(f.elements.fuel2.value);
    if(fuel2 === fuel) fuel2 = "";
    var data = {
      name: f.elements.name.value.trim().slice(0, 40),
      model: f.elements.model.value.trim().slice(0, 60),
      tank: tank !== null && tank > 0 ? tank : 60,
      extra: extra !== null && extra >= 0 ? extra : 0,
      tank2: fuel2 && tank2 !== null && tank2 > 0 ? tank2 : 0,
      fuel: fuel,
      fuel2: fuel2,
      ratio: FL.store.normalizeRatio(ratio)
    };
    /* Канистры у электромобиля нет, а кВт·ч не приводится к литрам: иначе
       ёмкость батареи выросла бы на «после отсечки», а расход — на ratio. */
    if(FL.isEnergy(fuel)) data.extra = 0;
    if(FL.isEnergy(fuel) || FL.isEnergy(fuel2)) data.ratio = 1;
    if(FL.editingVehicleId && FL.store.getVehicleById(FL.editingVehicleId)){
      var v = FL.store.getVehicleById(FL.editingVehicleId);
      v.name = data.name;
      v.model = data.model;
      v.tank = data.tank;
      v.extra = data.extra;
      v.tank2 = data.tank2;
      v.fuel = data.fuel;
      v.fuel2 = data.fuel2;
      v.ratio = data.ratio;
    }else{
      var nv = FL.store.normalizeVehicle({id:"v" + Date.now().toString(36) + Math.random().toString(36).slice(2,4), name:data.name, model:data.model, tank:data.tank, extra:data.extra, tank2:data.tank2, fuel:data.fuel, fuel2:data.fuel2, ratio:data.ratio});
      FL.vehicles.push(nv);
      FL.activeVehicleId = nv.id;
    }
    FL.editingVehicleId = null;
    FL.store.syncVehicle();
    commit();
    renderGarage();
    FL.log && FL.log("I", "vehicle: save id=" + FL.vehicle.id + " name=" + FL.store.vehicleLabel(FL.vehicle) + " tank=" + FL.vehicle.tank + " extra=" + FL.vehicle.extra +
      " fuel=" + FL.vehicle.fuel + (FL.vehicle.fuel2 ? " fuel2=" + FL.vehicle.fuel2 + " tank2=" + FL.vehicle.tank2 + " ratio=" + FL.vehicle.ratio : ""));
    FL.closeDialog(FL.el("vehicleDialog"));
    FL.toast("Авто: " + FL.store.vehicleLabel(FL.vehicle) + ", " +
      (FL.isEnergy(FL.vehicle.fuel) ? "батарея " : "бак ") + FL.fmt(FL.vehicle.tank, 0) + " " + FL.fuelUnit(FL.vehicle.fuel) +
      (FL.vehicle.fuel2 ? " + " + FL.vehicle.fuel2 + " " + FL.fmt(FL.vehicle.tank2, 0) + " " + FL.fuelUnit(FL.vehicle.fuel2) : ""));
  });
  on("editForm", "submit", function(ev){
    ev.preventDefault();
    var f = ev.target;
    var d = f.elements.date.value;
    var target = null;
    FL.entries.forEach(function(x){ if(x.id === FL.editingId) target = x; });
    if(target){
      var prev = new Date(target.date);
      var prevOk = !isNaN(prev.getTime());
      target.date = (d || FL.isoLocal(new Date()).slice(0,10)) + "T" +
        FL.pad2(prevOk ? prev.getHours() : 9) + ":" +
        FL.pad2(prevOk ? prev.getMinutes() : 0);
      var odo = FL.num(f.elements.odo.value);
      target.odo = odo === null ? null : odo;
      target.vol = Math.max(0.1, FL.num(f.elements.vol.value) || target.vol);
      target.fuel = FL.FUEL_COLORS[f.elements.fuel.value] ? f.elements.fuel.value : "АИ-95";
      var vol2 = f.elements.vol2 ? FL.num(f.elements.vol2.value) : null;
      var fuel2 = f.elements.fuel2 ? FL.store.normalizeFuel(f.elements.fuel2.value) : "";
      if(vol2 !== null && vol2 > 0 && fuel2 && fuel2 !== target.fuel){
        target.vol2 = vol2;
        target.fuel2 = fuel2;
      }else{
        target.vol2 = 0;
        target.fuel2 = "";
      }
      var cost = FL.num(f.elements.cost.value);
      target.cost = cost === null ? null : cost;
      target.full = !!f.elements.full.checked;
      target.station = FL.store.normalizeStation(f.elements.station ? f.elements.station.value : "");
      delete target.demo;
      commit();
      FL.log && FL.log("I", "editEntry: id=" + FL.editingId + " vol=" + target.vol + (target.vol2 ? " vol2=" + target.vol2 : "") + " fuel=" + target.fuel + " odo=" + target.odo + " full=" + target.full + " station=" + (target.station ? target.station.length : 0));
    }
    FL.closeDialog(FL.el("editDialog"));
  });

  var tableSearchTimer = null;
  on("tableSearch", "input", function(ev){
    FL.tableQuery = ev.target.value;
    clearTimeout(tableSearchTimer);
    tableSearchTimer = setTimeout(function(){ renderTable(FL.analyze.analyze()); }, 150);
  });
  on("btnBackupNow", "click", function(){
    var ok = FL.report.autoBackup(true);
    if(ok){ closeSettings(); }
    else{ FL.el("btnBackupNow").disabled = !FL.report.canAutoBackup(); }
  });
  on("btnPdf", "click", function(){ FL.report.printReport(); });
  on("btnJsonExport", "click", function(){ FL.report.exportJsonManual(); closeSettings(); });
  on("btnCsvExport",  "click", function(){ FL.report.exportCsv();      closeSettings(); });
  on("btnXlsExport",  "click", function(){ FL.report.exportExcel();    closeSettings(); });
  on("btnCloudBackup", "click", function(){ FL.saf.backup(); });
  on("btnCloudShare", "click", function(){ FL.saf.share(); });
  on("btnCloudRestore", "click", function(){ FL.saf.openRestore(); });
  on("safRestoreConfirm", "click", function(){ FL.saf.confirmRestore(); });
  on("safRestoreCancel", "click", function(){ FL.saf.cancelRestore(); });
  on("safErrorClose", "click", function(){ FL.closeDialog(FL.el("safErrorDialog")); });
  var safRestoreDialog = FL.el("safRestoreDialog");
  if(safRestoreDialog) safRestoreDialog.addEventListener("close", function(){
    if(FL.saf && FL.saf._pending){
      FL.saf._pending = null;
      FL.log && FL.log("I", "saf restore: dismissed");
    }
  });

  /* Годовой обзор «Мой год на дороге» (2.1.1). Экран только читает данные. */
  on("btnYear", "click", function(){ FL.year.open(); });
  on("yearBannerOpen", "click", function(){ FL.year.open(); });
  on("yearBack", "click", function(){ FL.year.close(); });
  on("yearClose", "click", function(){ FL.year.close(); });
  on("yearShare", "click", function(){ FL.year.shareCard(); });
  on("yearSave", "click", function(){ FL.year.saveCard(); });
  on("yearSwitch", "click", function(ev){
    var btn = ev.target.closest ? ev.target.closest("button[data-year]") : null;
    if(btn) FL.year.render(Number(btn.getAttribute("data-year")));
  });
  /* Закрытие действует только на текущую сессию: в праздничный период плашка
     возвращается при каждом запуске. Значение в localStorage не пишем. */
  on("yearBannerHide", "click", function(){
    FL.yearBannerDismissed = true;
    FL.el("yearBanner").hidden = true;
  });
  var yearDialog = FL.el("yearDialog");
  if(yearDialog) yearDialog.addEventListener("close", function(){ FL.year.stop(); });
  document.addEventListener("visibilitychange", function(){
    if(document.hidden){ if(FL.year) FL.year.stop(); return; }
    if(FL.renderYearBanner) FL.renderYearBanner();
  });
  window.addEventListener("pagehide", function(){ FL.year.stop(); });
  on("autoBackupToggle", "change", function(ev){
    FL.lsSet("fuel-log.autoBackup", ev.target.checked ? "1" : "0");
    if(ev.target.checked) FL.report.autoBackup(true);
  });
  on("notifyToggle", "change", function(ev){
    if(!FL.notify) return;
    var on = !!ev.target.checked;
    FL.notify.setEnabled(on);
    if(on) FL.notify.requestPermission();
    FL.log && FL.log("I", "notify: toggle " + (on ? "on" : "off"));
  });
  on("btnUndo", "click", function(){ undoLast(); closeSettings(); });
  on("btnImport", "click", function(){ FL.el("fileImport").click(); });
  on("btnImportCsv", "click", function(){ FL.el("fileImportCsv").click(); });
  function readImportFile(file, done){
    var reader = new FileReader();
    reader.onload = function(){
      var text = String(reader.result || "");
      if(text.indexOf("\ufffd") >= 0){
        var alt = new FileReader();
        alt.onload = function(){ done(String(alt.result || "")); };
        alt.onerror = function(){ done(text); };
        alt.readAsText(file, "windows-1251");
        return;
      }
      done(text);
    };
    reader.onerror = function(){
      FL.log && FL.log("E", "import: read failed");
      FL.toast("Не удалось открыть файл");
    };
    reader.readAsText(file, "utf-8");
  }
  on("btnShowLog", "click", function(){
    if(window.AndroidFiles && typeof window.AndroidFiles.getLog === "function"){
      var t = window.AndroidFiles.getLog();
      var txt = FL.el("logText");
      txt.textContent = (t && t.trim()) ? t : "Логов пока нет.";
      var d = FL.el("logDialog");
      FL.openDialog(d);
    }else{
      FL.toast("Логи доступны в Android-приложении");
    }
  });
  on("logClose", "click", function(){ FL.closeDialog(FL.el("logDialog")); });
  on("logCopy", "click", function(){
    var txt = FL.el("logText").textContent || "";
    if(!txt){ FL.toast("Логов пока нет"); return; }
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(function(){ FL.toast("Лог скопирован"); })
        .catch(function(){ copyLegacy(txt); });
    }else{
      copyLegacy(txt);
    }
  });
  on("logShare", "click", function(){
    var txt = FL.el("logText").textContent || "";
    if(!txt){ FL.toast("Логов пока нет"); return; }
    shareText("Лог топливо", txt);
  });
  on("logClear", "click", function(){
    if(window.AndroidFiles && typeof window.AndroidFiles.clearLog === "function"){
      window.AndroidFiles.clearLog();
    }
    FL.el("logText").textContent = "Логов пока нет.";
    renderLogMeta();
    FL.toast("Лог очищен");
  });
  on("logMail", "click", function(){
    var txt = FL.el("logText").textContent || "";
    if(!txt || txt === "Логов пока нет."){ FL.toast("Логов пока нет"); return; }
    var now = new Date();
    var iso = FL.isoLocal(now);
    var body = "Топливо " + FL.APP_VERSION + "\n" +
      "Дата: " + FL.dateFull(iso) + " " + FL.pad2(now.getHours()) + ":" + FL.pad2(now.getMinutes()) + "\n\n" +
      txt;
    var subject = "Топливо: лог " + FL.APP_VERSION + " от " + FL.dateFull(iso);
    FL.log && FL.log("I", "logMail: sending " + txt.length + " chars to " + FL.ADMIN_EMAIL);
    if(!emailText(FL.ADMIN_EMAIL, subject, body)){
      FL.toast("Почтовое приложение не найдено");
      return;
    }
    FL.toast("Открываю почту…");
  });
  on("onboardRestore", "click", function(){
    dropDemo();
    markOnboarded();
    FL.closeDialog(FL.el("onboardingDialog"));
    FL.el("fileImport").click();
  });
  on("onboardStart", "click", function(){
    dropDemo();
    markOnboarded();
    FL.closeDialog(FL.el("onboardingDialog"));
    FL.toast("Добавляйте заправки кнопкой «+»");
  });
  on("btnReset", "click", function(){
    var total = FL.entries.length + FL.expenses.length + FL.reminders.length;
    if(!total) return;
    if(confirm("Удалить все " + total + " записей, расходов и напоминаний? Действие необратимо.")){
      FL.entries = [];
      FL.expenses = [];
      FL.reminders = [];
      FL.store.clearLastAdded();
      FL.log && FL.log("I", "reset: cleared " + total + " records, vehicle=" + FL.vehicle.id);
      commit();
      closeSettings();
      FL.toast("Все записи удалены");
    }
  });
  on("btnClearDemo", "click", function(){
    dropDemo();
    FL.toast("Демонстрационные записи удалены");
  });
  on("fileImport", "change", function(ev){
    var file = ev.target.files && ev.target.files[0];
    if(!file) return;
    var now = Date.now();
    if(window.__importGuard && now - window.__importGuard < 1500){ ev.target.value = ""; return; }
    window.__importGuard = now;
    readImportFile(file, function(text){
      try{ importAnyText(String(text)); }
      catch(err){
        FL.err("IMPORT_FAILED", "fileImport", err);
        FL.toast("Не получилось прочитать файл — нужен JSON или CSV");
      }
      ev.target.value = "";
    });
  });
  on("fileRestore", "change", function(ev){
    var file = ev.target.files && ev.target.files[0];
    if(!file) return;
    readImportFile(file, function(text){
      ev.target.value = "";
      FL.saf.handleRestoreText(String(text));
    });
  });
  on("fileImportCsv", "change", function(ev){
    var file = ev.target.files && ev.target.files[0];
    if(!file) return;
    var now = Date.now();
    if(window.__importGuard && now - window.__importGuard < 1500){ ev.target.value = ""; return; }
    window.__importGuard = now;
    readImportFile(file, function(text){
      try{ importCsvText(String(text)); }
      catch(err){
        FL.err("CSV_IMPORT_FAILED", "fileImportCsv", err);
        FL.toast("Не получилось прочитать CSV — проверьте колонки и разделитель");
      }
      ev.target.value = "";
    });
  });
  window.__fuLogImportText = function(text){
    var now = Date.now();
    if(window.__importGuard && now - window.__importGuard < 1500){ FL.log && FL.log("D", "import: duplicate native import skipped"); return; }
    window.__importGuard = now;
    try{ importAnyText(String(text)); }
    catch(err){
      FL.err("IMPORT_FAILED", "nativeImport", err);
      FL.toast("Не получилось прочитать файл — нужен JSON или CSV");
    }
  };
  var resizeTimer = null, lastW = 0;
  var onResize = function(){
    var host = FL.el("chartMain");
    if(!host) return;
    var w = host.clientWidth;
    if(Math.abs(w - lastW) < 2) return;
    lastW = w;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function(){ renderMainChart(FL.analyze.analyze()); renderMonths(); }, 140);
  };
  var mainChart = FL.el("chartMain");
  if(window.ResizeObserver && mainChart){
    var ro = new ResizeObserver(onResize);
    ro.observe(mainChart);
    var monthsChart = FL.el("chartMonths");
    if(monthsChart) ro.observe(monthsChart);
  }else{
    window.addEventListener("resize", onResize);
  }
}

