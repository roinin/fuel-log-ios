/* saf.js — резервная копия и восстановление через системный файловый менеджер (SAF) */
"use strict";

window.FL = window.FL || {};

/* Имя файла по шаблону FuelLog_Backup_YYYY-MM-DD_HH-mm.json (локальное время). */
function safBackupName(d){
  d = d || new Date();
  return "FuelLog_Backup_" + d.getFullYear() + "-" + FL.pad2(d.getMonth() + 1) + "-" + FL.pad2(d.getDate()) +
    "_" + FL.pad2(d.getHours()) + "-" + FL.pad2(d.getMinutes()) + ".json";
}

/* Разбирает файл копии в одном из форматов:
   — плоский объект {app, version, timestamp, entries, vehicles, ...} (текущий экспорт);
   — конверт {app, version, timestamp, data:{entries, ...}} (формат из ТЗ);
   — старый массив записей.
   Бросает ошибку, если структура не похожа на резервную копию. */
function safParseBackup(text){
  var raw = String(text == null ? "" : text).replace(/^\ufeff/, "").trim();
  if(!raw) throw new Error("empty");
  var root = JSON.parse(raw);
  var data = null;
  if(Array.isArray(root)){
    data = {entries: root, expenses: [], reminders: [], vehicles: []};
  }else if(root && typeof root === "object"){
    if(Array.isArray(root.entries)){
      data = root;
    }else if(root.data && typeof root.data === "object" && !Array.isArray(root.data) && Array.isArray(root.data.entries)){
      data = root.data;
    }
  }
  if(!data) throw new Error("bad format");
  var entries = Array.isArray(data.entries) ? data.entries : [];
  var expenses = Array.isArray(data.expenses) ? data.expenses : [];
  var reminders = Array.isArray(data.reminders) ? data.reminders : [];
  var vehicles = Array.isArray(data.vehicles) ? data.vehicles : (data.vehicle ? [data.vehicle] : []);
  return {
    data: {
      entries: entries,
      expenses: expenses,
      reminders: reminders,
      vehicles: vehicles,
      activeVehicleId: typeof data.activeVehicleId === "string" ? data.activeVehicleId : ""
    },
    counts: {
      entries: entries.length,
      expenses: expenses.length,
      reminders: reminders.length,
      vehicles: vehicles.length
    }
  };
}

function safStripPhotos(list){
  var dropped = 0;
  (list || []).forEach(function(item){
    if(item && item.photo && FL.photoBytes(item.photo) > FL.SYSTEM.MAX_PHOTO_BYTES){
      item.photo = "";
      dropped++;
    }
  });
  return dropped;
}

function safShowError(message){
  var txt = FL.el("safErrorText");
  if(txt) txt.textContent = message;
  var d = FL.el("safErrorDialog");
  if(d){ FL.openDialog(d); return; }
  FL.toast(message);
}

function safBackup(){
  if(FL.saf._busy) return;
  var name = safBackupName(new Date());
  var payload;
  try{
    payload = FL.report.backupPayload();
  }catch(err){
    FL.err("SAF_BACKUP_FAILED", "backup: payload", err);
    safShowError("Не удалось подготовить данные для резервной копии");
    return;
  }
  FL.log && FL.log("I", "saf backup: " + name + " (" + payload.length + " chars)");
  if(window.AndroidFiles && typeof window.AndroidFiles.safSave === "function"){
    FL.saf._busy = true;
    try{
      window.AndroidFiles.safSave(name, "application/json", payload);
    }catch(err){
      FL.saf._busy = false;
      FL.err("SAF_BACKUP_FAILED", "safSave", err);
      safShowError("Не удалось сохранить файл. Проверьте доступное место в хранилище или выберите другую папку");
    }
    return;
  }
  FL.report.download(name, payload, "application/json;charset=utf-8");
  closeSettings();
  FL.toast(FL.isIOS ? "Выберите, куда сохранить копию" : "Резервная копия успешно сохранена");
}

function safShare(){
  if(FL.saf._busy) return;
  var name = safBackupName(new Date());
  var payload;
  try{
    payload = FL.report.backupPayload();
  }catch(err){
    FL.err("SAF_SHARE_FAILED", "share: payload", err);
    safShowError("Не удалось подготовить данные для резервной копии");
    return;
  }
  FL.log && FL.log("I", "saf share: " + name + " (" + payload.length + " chars)");
  if(window.AndroidFiles && typeof window.AndroidFiles.shareFile === "function"){
    try{
      if(window.AndroidFiles.shareFile(name, "application/json", toBase64(payload)) === true){
        FL.log && FL.log("I", "saf share: chooser opened");
        return;
      }
      FL.log && FL.log("E", "saf share: shareFile returned false");
    }catch(err){
      FL.log && FL.log("E", "saf share: " + (err && err.message ? err.message : err));
    }
  }
  FL.report.download(name, payload, "application/json;charset=utf-8");
  closeSettings();
  FL.toast("Файл сохранён — отправьте его в облако вручную");
}

function safOpenRestore(){
  FL.log && FL.log("I", "saf restore: pick file");
  if(window.AndroidFiles && typeof window.AndroidFiles.safOpen === "function"){
    try{
      window.AndroidFiles.safOpen();
      return;
    }catch(err){
      FL.err("SAF_OPEN_FAILED", "safOpenRestore", err);
      safShowError("Не удалось открыть выбор файла. Попробуйте ещё раз");
      return;
    }
  }
  var input = FL.el("fileRestore");
  if(input){ input.click(); return; }
  FL.toast("Выбор файла доступен в Android-приложении");
}

function safHandleRestoreText(text){
  var parsed;
  try{
    parsed = safParseBackup(text);
  }catch(err){
    FL.err("SAF_BAD_BACKUP", "restore", err);
    safShowError("Неверный формат файла");
    return;
  }
  FL.saf._pending = parsed;
  var note = FL.el("safRestoreText");
  if(note){
    var c = parsed.counts;
    note.textContent = "Восстановление из резервной копии заменит все текущие записи в приложении. " +
      "В файле: заправок — " + c.entries + ", расходов — " + c.expenses +
      ", напоминаний — " + c.reminders + ", автомобилей — " + c.vehicles + ". Продолжить?";
  }
  FL.openDialog(FL.el("safRestoreDialog"));
}

function safConfirmRestore(){
  var pending = FL.saf._pending;
  FL.saf._pending = null;
  FL.closeDialog(FL.el("safRestoreDialog"));
  if(!pending) return;
  try{
    var data = pending.data;
    var dropped = safStripPhotos(data.entries) + safStripPhotos(data.expenses);
    if(dropped) FL.log && FL.log("W", "saf restore: dropped " + dropped + " oversize photos");
    FL.store.applyData(data);
    FL.store.clearLastAdded();
    commit();
    renderGarage();
    markOnboarded();
    try{ FL.closeDialog(FL.el("onboardingDialog")); }catch(err){}
    closeSettings();
    FL.toast("Данные восстановлены из резервной копии");
    FL.log && FL.log("I", "saf restore: entries=" + FL.entries.length + " expenses=" + FL.expenses.length +
      " reminders=" + FL.reminders.length + " vehicles=" + FL.vehicles.length);
  }catch(err){
    FL.err("SAF_RESTORE_FAILED", "confirmRestore", err);
    safShowError("Не удалось восстановить данные из файла");
  }
}

function safCancelRestore(){
  var had = !!FL.saf._pending;
  FL.saf._pending = null;
  FL.closeDialog(FL.el("safRestoreDialog"));
  if(had) FL.log && FL.log("I", "saf restore: cancelled");
}

window.__flSafExportDone = function(ok, code){
  FL.saf._busy = false;
  if(ok){
    FL.log && FL.log("I", "saf backup: saved");
    closeSettings();
    FL.toast(FL.isIOS ? "Выберите, куда сохранить копию" : "Резервная копия успешно сохранена");
    return;
  }
  if(code === "cancel"){
    FL.log && FL.log("I", "saf backup: cancelled");
    return;
  }
  FL.err("SAF_BACKUP_FAILED", "safSave", code || "unknown");
  safShowError("Не удалось сохранить файл. Проверьте доступное место в хранилище или выберите другую папку");
};

window.__flSafImportText = function(text){
  FL.log && FL.log("I", "saf restore: file read, " + String(text == null ? "" : text).length + " chars");
  safHandleRestoreText(text);
};

window.__flSafImportError = function(code){
  if(code === "cancel"){
    FL.log && FL.log("I", "saf restore: pick cancelled");
    return;
  }
  FL.err("SAF_READ_FAILED", "safOpen", code || "unknown");
  safShowError("Не удалось прочитать файл. Попробуйте выбрать другой файл");
};

FL.saf = {
  backup: safBackup,
  backupName: safBackupName,
  share: safShare,
  openRestore: safOpenRestore,
  handleRestoreText: safHandleRestoreText,
  confirmRestore: safConfirmRestore,
  cancelRestore: safCancelRestore,
  parseBackup: safParseBackup,
  _pending: null,
  _busy: false
};
