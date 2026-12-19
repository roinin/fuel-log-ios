/* notify.js — локальные уведомления о напоминаниях.
   Данные остаются в IndexedDB; здесь только расчёт расписания и мост AndroidNotify. */
"use strict";

window.FL = window.FL || {};

FL.notify = (function(){
  var MS_DAY = 86400000;
  var SENT_MAX = 32;

  function bridge(){
    return (window.AndroidNotify && typeof window.AndroidNotify.sync === "function")
      ? window.AndroidNotify : null;
  }

  function cfg(){
    return FL.NOTIFY || { leadDays: 2, leadKm: 500, snoozeDays: 3 };
  }

  function snoozeMap(){
    try {
      var m = JSON.parse(FL.lsGet("fuel-log.notifySnooze", "{}") || "{}");
      return (m && typeof m === "object" && !(m instanceof Array)) ? m : {};
    } catch(e){ return {}; }
  }
  function saveSnoozeMap(m){
    try { FL.lsSet("fuel-log.notifySnooze", JSON.stringify(m)); } catch(e){}
  }

  function clearSnooze(id){
    if(!id) return false;
    var m = snoozeMap();
    if(!Object.prototype.hasOwnProperty.call(m, id)) return false;
    delete m[id];
    saveSnoozeMap(m);
    return true;
  }

  /* Уже отправленные km-цели. Храним массив ключей (одно уведомление на цель),
     а не одну строку: иначе при нескольких напоминаниях с пробегом первое
     срабатывало бы снова после каждой записи. */
  function sentKm(){
    var raw = FL.lsGet("fuel-log.notifyKm", "[]") || "[]";
    try {
      var a = JSON.parse(raw);
      if(a && typeof a === "object" && typeof a.length === "number") return a;
    } catch(e){}
    return raw && raw.charAt(0) !== "[" ? [raw] : [];
  }
  function addSentKm(keys){
    if(!keys || !keys.length) return;
    var list = sentKm();
    for(var i = 0; i < keys.length; i++){
      if(list.indexOf(keys[i]) < 0) list.push(keys[i]);
    }
    list = list.slice(-SENT_MAX);
    try { FL.lsSet("fuel-log.notifyKm", JSON.stringify(list)); } catch(e){}
  }

  function sampleReminders(){
    if(FL.store && typeof FL.store.activeReminders === "function") return FL.store.activeReminders();
    return FL.reminders || [];
  }

  /* Список будущих триггеров: [{id, at, title, text, kmKey?}].
     Чистая функция от состояния — тестируется без DOM (test/notify.test.js). */
  function buildTriggers(reminders, a, now, snooze){
    var out = [], c = cfg(), sent = sentKm();
    if(!reminders || !reminders.length) return out;
    for(var i = 0; i < reminders.length; i++){
      var r = reminders[i];
      if(r.doneDate) continue;
      var due = FL.analyze.reminderDue(r);
      var title = r.title || "Напоминание";
      var until = snooze && snooze[r.id];
      if(until && until > now){
        out.push({id: r.id, at: until, title: title,
          text: "Отложено · " + (FL.analyze.reminderTarget(r) || "без срока")});
        continue;
      }
      if(due.date){
        var dd = new Date(due.date + "T09:00").getTime();
        if(isFinite(dd)){
          var at = dd - (c.leadDays || 0) * MS_DAY;
          if(at > now){
            out.push({id: r.id, at: at, title: title,
              text: "Срок " + FL.dateFull(due.date + "T09:00")});
          }
        }
      }
      if(due.odo !== null && a && a.odoMax !== null){
        var left = due.odo - a.odoMax;
        if(left > 0 && left <= (c.leadKm || 0)){
          var key = r.id + "|" + due.odo;
          if(sent.indexOf(key) < 0){
            out.push({id: r.id, at: now + 2000, title: title, kmKey: key,
              text: "Осталось " + FL.fmt(left) + " км до " + FL.fmt(due.odo) + " км"});
          }
        }
      }
    }
    return out;
  }

  function sync(){
    var b = bridge();
    if(!b) return false;
    var enabled = false;
    try { enabled = !!b.isEnabled(); } catch(e){ enabled = false; }
    if(!enabled) return true;
    var list = [];
    try {
      var a = FL.analyze.analyze(), now = Date.now();
      var snooze = snoozeMap(), dirty = false;
      for(var id in snooze){
        if(!Object.prototype.hasOwnProperty.call(snooze, id)) continue;
        if(snooze[id] <= now){ delete snooze[id]; dirty = true; }
      }
      if(dirty) saveSnoozeMap(snooze);
      list = buildTriggers(sampleReminders(), a, now, snooze);
    } catch(e){
      FL.err && FL.err("NOTIFY_BUILD", "buildTriggers", e);
      return false;
    }
    var kmKeys = [];
    var payload = list.map(function(t){
      if(t.kmKey) kmKeys.push(t.kmKey);
      return {id: t.id, at: t.at, title: t.title, text: t.text};
    });
    try {
      b.sync(JSON.stringify(payload));
      addSentKm(kmKeys);
      FL.log && FL.log("I", "notify: sync " + payload.length);
      return true;
    } catch(e){
      FL.err && FL.err("NOTIFY_SYNC", "sync", e);
      return false;
    }
  }

  function completeReminderSafe(id){
    if(!id) return false;
    var exists = false;
    (FL.reminders || []).forEach(function(r){ if(r.id === id) exists = true; });
    if(!exists) return false;
    clearSnooze(id);
    if(typeof completeReminder === "function") completeReminder(id);
    return true;
  }

  function snoozeReminder(id){
    if(!id) return false;
    var m = snoozeMap();
    m[id] = Date.now() + (cfg().snoozeDays || 3) * MS_DAY;
    saveSnoozeMap(m);
    FL.log && FL.log("I", "notify: snooze id=" + id);
    sync();
    return true;
  }

  function consume(){
    var b = bridge();
    if(!b || typeof b.takeAction !== "function") return false;
    var act = "";
    try { act = b.takeAction() || ""; } catch(e){ act = ""; }
    if(!act) return false;
    var p = String(act).split("|");
    if(p[0] === "reminders"){
      if(typeof openReminders === "function") openReminders();
      return true;
    }
    var id = p.length > 1 ? p[1] : "";
    if(!id) return false;
    if(p[0] === "done") return completeReminderSafe(id);
    if(p[0] === "snooze") return snoozeReminder(id);
    return false;
  }

  function setEnabled(on){
    var b = bridge();
    if(!b || typeof b.setEnabled !== "function") return false;
    try { b.setEnabled(!!on); } catch(e){
      FL.err && FL.err("NOTIFY_ENABLE", "setEnabled", e);
      return false;
    }
    if(on) sync();
    return true;
  }

  function requestPermission(){
    var b = bridge();
    if(b && typeof b.requestPermission === "function"){
      try { b.requestPermission(); } catch(e){}
    }
  }

  window.__flNotifyAction = function(){
    try { consume(); } catch(e){ FL.err && FL.err("NOTIFY_ACTION", "consume", e); }
  };

  window.__flNotifyPerm = function(granted){
    try {
      if(granted){
        sync();
        return;
      }
      if(!granted && FL.el){
        var t = FL.el("notifyToggle");
        if(t) t.checked = false;
        FL.toast && FL.toast("Уведомления запрещены в настройках Android");
        setEnabled(false);
      }
    } catch(e){}
  };

  return {
    buildTriggers: buildTriggers,
    sync: sync,
    consume: consume,
    snooze: snoozeReminder,
    clearSnooze: clearSnooze,
    setEnabled: setEnabled,
    requestPermission: requestPermission
  };
})();
