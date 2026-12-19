/* screens.js — экраны расходов, напоминаний, гаража и правка записи */
"use strict";

window.FL = window.FL || {};

/* Списки выбора заполняются из констант один раз за сессию. */
function fillSelectOptions(sel, items){
  if(!sel || sel.options.length) return;
  sel.innerHTML = items.map(function(it){
    return '<option value="' + FL.esc(it.id) + '">' + FL.esc(it.label) + "</option>";
  }).join("");
}
function fillExpenseCategories(){
  fillSelectOptions(FL.el("expenseForm").elements.category, FL.EXPENSE_CATEGORIES);
}
function renderExpensesScreen(){
  var list = FL.store.activeExpenses().slice().sort(function(a, b){ return FL.timeOf(b) - FL.timeOf(a); });
  var total = 0;
  list.forEach(function(x){ total += x.amount; });
  FL.el("expTotal").textContent = FL.fmt(total, 0) + " ₽";
  FL.el("expCount").textContent = String(list.length);
  FL.el("expEmpty").hidden = list.length > 0;
  FL.el("expTableBody").innerHTML = list.map(function(x){
    return "<tr>" +
      '<td class="num">' + FL.dateShort(x.date) + "</td>" +
      '<td><span class="badge" style="background:' + FL.store.expenseColor(x.category) + '22;color:' + FL.store.expenseColor(x.category) + '">' + FL.esc(FL.store.expenseLabel(x.category)) + "</span>" +
      (x.note ? ' <span class="fuel-meta">' + FL.esc(x.note) + "</span>" : "") + "</td>" +
      '<td class="ta-r num">' + FL.fmt(x.amount, 0) + " ₽</td>" +
      '<td class="row-actions">' +
        '<button class="icon-btn" type="button" data-exp-act="edit" data-exp-id="' + FL.esc(x.id) + '" aria-label="Изменить расход">' + FL.ICON_EDIT + "</button>" +
        '<button class="icon-btn" type="button" data-exp-act="del" data-exp-id="' + FL.esc(x.id) + '" aria-label="Удалить расход">' + FL.ICON_DEL + "</button>" +
      "</td></tr>";
  }).join("");
  var map = {};
  list.forEach(function(x){
    if(!map[x.category]) map[x.category] = {label:FL.store.expenseLabel(x.category), color:FL.store.expenseColor(x.category), amount:0, count:0};
    map[x.category].amount += x.amount;
    map[x.category].count++;
  });
  breakdownRows(FL.el("expBreakdown"), map, function(v){ return FL.fmt(v, 0) + " ₽"; });
}
function renderReminderBanner(){
  var a = FL.analyze.analyze();
  var hot = FL.store.activeReminders().filter(function(r){ return FL.analyze.reminderStatus(r, a).level > 0; });
  var host = FL.el("reminderBanner");
  if(!hot.length){ host.hidden = true; host.innerHTML = ""; return; }
  host.hidden = false;
  host.innerHTML = "<span><b>Сроки:</b> " + hot.map(function(r){
    return FL.esc(r.title) + " — " + FL.esc(FL.analyze.reminderStatus(r, a).text);
  }).join("; ") + '</span><button type="button" id="btnOpenReminders">Открыть</button>';
  var b = FL.el("btnOpenReminders");
  if(b) b.onclick = openReminders;
}
function renderRemindersScreen(){
  var a = FL.analyze.analyze();
  var list = FL.store.activeReminders().slice().sort(function(x, y){
    var sx = FL.analyze.reminderStatus(x, a).level, sy = FL.analyze.reminderStatus(y, a).level;
    if(sx !== sy) return sy - sx;
    var dx = FL.analyze.reminderDue(x).date, dy = FL.analyze.reminderDue(y).date;
    var tx = dx ? new Date(dx + "T09:00").getTime() : Infinity;
    var ty = dy ? new Date(dy + "T09:00").getTime() : Infinity;
    return tx - ty;
  });
  var host = FL.el("remindersList");
  if(!list.length){
    host.innerHTML = '<div class="breakdown-empty">Напоминаний пока нет — добавьте ТО, страховку или налог.</div>';
    return;
  }
  host.innerHTML = list.map(function(r){
    var s = FL.analyze.reminderStatus(r, a);
    var color = s.level === 2 ? "#c0392b" : s.level === 1 ? "#b4610f" : "#146c4a";
    return '<div class="fuel-row" style="grid-template-columns:1fr auto">' +
      '<span class="fuel-name">' + FL.esc(r.title) + ' <span class="fuel-meta">· ' + FL.esc(FL.REMINDER_BY_ID[r.type].label) + '</span><br><span class="fuel-meta">' + FL.esc(FL.analyze.reminderTarget(r) || "без срока") + (s.text ? ' · <b style="color:' + color + '">' + FL.esc(s.text) + "</b>" : "") + '</span></span>' +
      '<span class="row-actions">' +
        '<button class="ghost" type="button" data-rem-act="done" data-rem-id="' + FL.esc(r.id) + '">Готово</button>' +
        '<button class="icon-btn" type="button" data-rem-act="edit" data-rem-id="' + FL.esc(r.id) + '" aria-label="Изменить">' + FL.ICON_EDIT + '</button>' +
        '<button class="icon-btn" type="button" data-rem-act="del" data-rem-id="' + FL.esc(r.id) + '" aria-label="Удалить">' + FL.ICON_DEL + '</button>' +
      '</span></div>';
  }).join("");
}
function openExpenses(){ FL.log && FL.log("I", "screen: expenses"); fillExpenseCategories(); renderExpensesScreen(); FL.el("expensesScreen").hidden = false; }
function closeExpenses(){ FL.el("expensesScreen").hidden = true; }
function openExpense(id){
  fillExpenseCategories();
  var form = FL.el("expenseForm");
  var x = null;
  if(id) FL.expenses.forEach(function(it){ if(it.id === id) x = it; });
  FL.el("expenseTitle").textContent = x ? "Изменить расход" : "Новый расход";
  form.dataset.editId = x ? x.id : "";
  form.elements.date.value = x ? x.date.slice(0, 10) : FL.isoLocal(new Date()).slice(0, 10);
  form.elements.category.value = x ? x.category : "to";
  form.elements.amount.value = x ? x.amount : "";
  form.elements.odo.value = x && x.odo !== null ? x.odo : "";
  form.elements.note.value = x ? x.note : "";
  var d = FL.el("expenseDialog");
  FL.openDialog(d);
}
function deleteExpense(id){
  var victim = null;
  FL.expenses.forEach(function(x){ if(x.id === id) victim = x; });
  FL.expenses = FL.expenses.filter(function(x){ return x.id !== id; });
  commit();
  FL.log && FL.log("I", "deleteExpense: id=" + id + (victim ? " amount=" + victim.amount + " cat=" + victim.category : "") + ", total=" + FL.expenses.length);
  renderExpensesScreen();
}
function openReminders(){ FL.log && FL.log("I", "screen: reminders"); fillReminderTypes(); renderRemindersScreen(); FL.el("remindersScreen").hidden = false; }
function closeReminders(){ FL.el("remindersScreen").hidden = true; }
function fillReminderTypes(){
  fillSelectOptions(FL.el("reminderForm").elements.type, FL.REMINDER_TYPES);
}
function openReminder(id){
  fillReminderTypes();
  var f = FL.el("reminderForm");
  var r = null;
  if(id) FL.reminders.forEach(function(it){ if(it.id === id) r = it; });
  FL.el("reminderTitle").textContent = r ? "Изменить напоминание" : "Новое напоминание";
  f.dataset.editId = r ? r.id : "";
  f.elements.title.value = r ? r.title : "";
  f.elements.type.value = r ? r.type : "to";
  f.elements.dueDate.value = r && r.dueDate ? r.dueDate.slice(0, 10) : "";
  f.elements.dueOdo.value = r && r.dueOdo !== null ? r.dueOdo : "";
  f.elements.everyKm.value = r && r.everyKm !== null ? r.everyKm : "";
  f.elements.everyMonths.value = r && r.everyMonths !== null ? r.everyMonths : "";
  f.elements.note.value = r ? r.note : "";
  var d = FL.el("reminderDialog");
  FL.openDialog(d);
}
function completeReminder(id){
  var a = FL.analyze.analyze();
  var today = FL.isoLocal(new Date()).slice(0, 10);
  var curOdo = a.odoMax;
  FL.reminders.forEach(function(r){
    if(r.id !== id) return;
    var byDate = r.everyMonths !== null && r.everyMonths > 0;
    var byOdo = r.everyKm !== null && r.everyKm > 0;
    if(byDate){
      r.lastDone = today;
      if(r.dueDate) r.dueDate = FL.analyze.addMonthsIso(today, r.everyMonths) || r.dueDate;
    }
    if(byOdo){
      if(curOdo !== null) r.lastOdo = curOdo;
      var base = curOdo !== null ? curOdo : r.dueOdo;
      if(base !== null) r.dueOdo = base + r.everyKm;
    }
    if(!byDate && !byOdo) r.doneDate = today;
  });
  if(FL.notify && FL.notify.clearSnooze) FL.notify.clearSnooze(id);
  commit();
  FL.log && FL.log("I", "completeReminder: id=" + id);
  renderRemindersScreen();
  FL.toast("Отмечено готовым");
}
function deleteReminder(id){
  var victim = null;
  FL.reminders.forEach(function(r){ if(r.id === id) victim = r; });
  FL.reminders = FL.reminders.filter(function(r){ return r.id !== id; });
  if(FL.notify && FL.notify.clearSnooze) FL.notify.clearSnooze(id);
  commit();
  FL.log && FL.log("I", "deleteReminder: id=" + id + (victim ? " title=" + victim.title : "") + ", total=" + FL.reminders.length);
  renderRemindersScreen();
}

function openGarage(){
  FL.log && FL.log("I", "screen: garage");
  renderGarage();
  var d = FL.el("garageDialog");
  FL.openDialog(d);
}
function closeGarage(){ FL.closeDialog(FL.el("garageDialog")); }
function vehicleFuelsLine(v){
  var u1 = FL.fuelUnit(v.fuel), u2 = FL.fuelUnit(v.fuel2);
  var cap1 = (FL.num(v.tank) || 0) + (FL.isEnergy(v.fuel) ? 0 : (FL.num(v.extra) || 0));
  var word1 = FL.isEnergy(v.fuel) ? "батарея" : "бак";
  var text = FL.esc(v.fuel || "АИ-95") + " · " + word1 + " " + FL.fmt(cap1, 0) + " " + FL.esc(u1);
  if(v.fuel2){
    var cap2 = FL.num(v.tank2) || 0;
    text += " + " + FL.esc(v.fuel2) + " " + FL.fmt(cap2, 0) + " " + FL.esc(u2);
  }
  return text;
}
function renderGarage(){
  var host = FL.el("garageList");
  host.innerHTML = FL.vehicles.map(function(v){
    var on = v.id === FL.activeVehicleId;
    var cnt = FL.store.vehicleEntriesCount(v.id);
    return '<button type="button" class="garage-item ' + (on ? "on" : "") + '" data-veh="' + FL.esc(v.id) + '" aria-pressed="' + on + '">' +
      '<span class="gv-body"><span class="gv-name">' + FL.esc(v.name || "Без названия") + '</span>' +
      '<span class="gv-meta">' + FL.esc(v.model || "модель не указана") + " · " + vehicleFuelsLine(v) + '</span></span>' +
      '<span class="gv-count">' + cnt + " " + FL.plural(cnt, "запись", "записи", "записей") + "</span>" +
      (on ? '<span class="gv-check">✓</span>' : "") +
      "</button>";
  }).join("");
  FL.el("garageDelete").disabled = FL.vehicles.length <= 1;
}
function setActiveVehicle(id){
  if(!FL.store.getVehicleById(id) || id === FL.activeVehicleId) return;
  FL.activeVehicleId = id;
  FL.store.syncVehicle();
  commit();
  FL.log && FL.log("I", "vehicle: switch -> " + id + " (" + FL.store.vehicleLabel(FL.vehicle) + ")");
  renderGarage();
  FL.toast("Авто: " + FL.store.vehicleLabel(FL.vehicle));
}
function openVehicle(id){
  FL.editingVehicleId = id && FL.store.getVehicleById(id) ? id : null;
  var v = FL.editingVehicleId ? FL.store.getVehicleById(FL.editingVehicleId) : {name:"", model:"", tank:FL.SYSTEM.DEFAULT_TANK_L, extra:FL.SYSTEM.DEFAULT_EXTRA_L, tank2:0, fuel:"АИ-95", fuel2:"", ratio:1};
  var f = FL.el("vehicleForm");
  FL.el("vehicleTitle").textContent = FL.editingVehicleId ? "Изменить авто" : "Новое авто";
  f.elements.name.value = v.name || "";
  f.elements.model.value = v.model || "";
  f.elements.tank.value = v.tank;
  f.elements.extra.value = v.extra;
  if(f.elements.fuel) f.elements.fuel.value = v.fuel || "АИ-95";
  if(f.elements.fuel2) f.elements.fuel2.value = v.fuel2 || "";
  if(f.elements.tank2) f.elements.tank2.value = v.tank2 || 0;
  if(f.elements.ratio) f.elements.ratio.value = v.ratio || 1;
  updateVehicleNote();
  var d = FL.el("vehicleDialog");
  FL.openDialog(d);
}
function updateVehicleNote(){
  var f = FL.el("vehicleForm");
  var tank = FL.num(f.elements.tank.value) || 0;
  var extra = FL.num(f.elements.extra.value) || 0;
  var fuel = f.elements.fuel ? f.elements.fuel.value : "АИ-95";
  var fuel2 = f.elements.fuel2 ? f.elements.fuel2.value : "";
  var tank2 = FL.num(f.elements.tank2 ? f.elements.tank2.value : 0) || 0;
  var ratio = FL.num(f.elements.ratio ? f.elements.ratio.value : 1) || 1;
  var energy = FL.isEnergy(fuel);
  var text = energy
    ? "Основное топливо: батарея " + FL.fmt(tank, 0) + " кВт·ч."
    : "Основное топливо: до " + FL.fmt(tank + extra, 0) + " л под пробку.";
  if(fuel2){
    if(FL.isEnergy(fuel2)){
      text += " " + fuel2 + ": до " + FL.fmt(tank2, 0) + " кВт·ч. Коэффициент не применяется: кВт·ч не переводится в литры.";
    }else{
      text += " " + fuel2 + ": до " + FL.fmt(tank2, 0) + " л, 1 л = " +
        FL.fmt(ratio, 2) + " л " + fuel + ".";
    }
  }else{
    text += " Второе топливо не выбрано — поля ниже не учитываются.";
  }
  /* Подписи полей следуют за единицей: иначе у электромобиля «Бак, л». */
  if(f.elements.extra) f.elements.extra.disabled = energy;
  if(FL.el("tankLabel")) FL.el("tankLabel").textContent = energy ? "Ёмкость батареи, кВт·ч" : "Бак по паспорту, л";
  if(FL.el("tank2Label")) FL.el("tank2Label").textContent = "Ёмкость второго топлива, " + FL.fuelUnit(fuel2 || fuel);
  if(FL.el("ratioRow")) FL.el("ratioRow").hidden = !fuel2 || energy || FL.isEnergy(fuel2);
  if(FL.el("vehicleNote")) FL.el("vehicleNote").textContent = text;
}


function openEdit(id){
  var e = null;
  FL.entries.forEach(function(x){ if(x.id === id) e = x; });
  if(!e) return;
  FL.editingId = id;
  var f = FL.el("editForm");
  f.elements.date.value = e.date.slice(0, 10);
  f.elements.odo.value = e.odo === null ? "" : e.odo;
  f.elements.vol.value = e.vol;
  f.elements.fuel.value = e.fuel;
  f.elements.cost.value = e.cost === null ? "" : e.cost;
  f.elements.full.checked = !!e.full;
  if(f.elements.vol2) f.elements.vol2.value = e.vol2 > 0 ? e.vol2 : "";
  if(f.elements.fuel2) f.elements.fuel2.value = e.fuel2 || "";
  if(f.elements.station) f.elements.station.value = e.station || "";
  var dlg = FL.el("editDialog");
  FL.openDialog(dlg);
}
function deleteEntry(id){
  var victim = null;
  FL.entries.forEach(function(e){ if(e.id === id) victim = e; });
  FL.entries = FL.entries.filter(function(e){ return e.id !== id; });
  commit();
  FL.log && FL.log("I", "deleteEntry: id=" + id + (victim ? " vol=" + victim.vol + " fuel=" + victim.fuel + " odo=" + victim.odo : "") + ", total=" + FL.entries.length);
}
