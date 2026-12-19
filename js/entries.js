/* entries.js — операции с записями: сохранение, отмена, черновики, онбординг */
"use strict";

window.FL = window.FL || {};

function recentEntries(){
  return FL.store.activeList().sort(function(a, b){ return FL.timeOf(b) - FL.timeOf(a); });
}
function lastFuel(){
  var list = recentEntries();
  for(var i = 0; i < list.length; i++) if(!list[i].demo) return list[i].fuel;
  return list.length ? list[0].fuel : null;
}
function lastPpl(){
  var list = recentEntries();
  for(var i = 0; i < list.length; i++){
    var e = list[i];
    if(!e.demo && e.cost && e.vol) return Math.round((e.cost / e.vol) * 100) / 100;
  }
  return null;
}
/* Каждый вид топлива — своя строка журнала (2.0.23): бензин и газ сохраняются
   двумя записями с общим пробегом. Тогда ₽/л и л/100 км считаются по каждому
   виду точно, а не делятся из общего чека, и заправка только газом (или только
   бензином) не требует заполнять второе поле. */
function saveEntries(list){
  var saved = [];
  (list || []).forEach(function(entry){
    if(!entry) return;
    if(!entry.vehicleId) entry.vehicleId = FL.vehicle.id || FL.DEFAULT_VEHICLE_ID;
    /* Нормализация на входе: мастер и голос собирают объект вручную, а объём и
       метка топлива должны быть валидны до записи в базу. */
    var normalized = FL.store.normalizeEntry(entry);
    if(!normalized) return;
    FL.entries.push(normalized);
    saved.push(normalized);
  });
  if(!saved.length){ FL.toast("Проверьте объём — запись не сохранена"); return []; }
  FL.store.noteAdded(saved.map(function(e){ return e.id; }));
  commit();
  var a = FL.analyze.analyze();
  var parts = saved.map(function(e){ return FL.fmt(e.vol, 1) + " " + FL.fuelUnit(e.fuel) + " " + e.fuel; });
  var last = saved[saved.length - 1];
  for(var i = 0; i < a.rows.length; i++){
    if(a.rows[i].e.id === last.id && a.rows[i].l100 !== null) parts.push(FL.fmt(a.rows[i].l100, 2) + " " + FL.fuelPer100(last.fuel));
  }
  FL.log && FL.log("I", "saveEntry: OK ids=" + saved.map(function(e){ return e.id; }).join(",") +
    " rows=" + saved.map(function(e){ return e.fuel + " " + e.vol; }).join(" + ") +
    " odo=" + last.odo + ", total=" + FL.entries.length);
  FL.toast("Записано · " + parts.join(" · "));
  /* У газовой строки свой бак: объём сверяется с tank2, а не с бензиновым. */
  var cap1 = FL.analyze.maxTank(), cap2 = FL.analyze.maxTank2 ? FL.analyze.maxTank2() : 0;
  var gasLabel = FL.vehicle.fuel2 || "";
  var tooMuch = saved.some(function(e){
    var cap = (cap2 > 0 && gasLabel && e.fuel === gasLabel) ? cap2 : cap1;
    return cap > 0 && e.vol > cap + 0.5;
  });
  if(tooMuch){
    setTimeout(function(){ FL.toast("Объём больше бака — проверьте цифры"); }, 2900);
  }
  return saved;
}
function saveEntry(entry){
  var saved = saveEntries([entry]);
  return saved.length ? saved[0] : null;
}
function undoLast(){
  var scoped = FL.store.activeList();
  if(!scoped.length){ FL.toast("Записывать пока нечего"); return; }
  var ids = FL.store.lastAddedList ? FL.store.lastAddedList() : [];
  if(!ids.length){
    var addedId = FL.store.lastAdded();
    ids = addedId ? [addedId] : [];
  }
  var victims = scoped.filter(function(e){ return ids.indexOf(e.id) >= 0; });
  if(!victims.length){
    var list = scoped.slice().sort(function(a, b){ return FL.timeOf(b) - FL.timeOf(a); });
    victims = [list[0]];
  }
  var kill = {};
  victims.forEach(function(v){ kill[v.id] = true; });
  FL.entries = FL.entries.filter(function(e){ return !kill[e.id]; });
  FL.store.clearLastAdded();
  commit();
  FL.log && FL.log("I", "undoLast: removed ids=" + victims.map(function(v){ return v.id; }).join(",") +
    " rows=" + victims.map(function(v){ return v.fuel + " " + v.vol; }).join(" + ") + ", total=" + FL.entries.length);
  FL.toast("Удалено: " + FL.dateShort(victims[0].date) + " · " +
    victims.map(function(v){ return FL.fmt(v.vol, 1) + " " + FL.fuelUnit(v.fuel) + " " + v.fuel; }).join(", "));
}
function markOnboarded(){ FL.lsSet("fuel-log.onboarded", "1"); }
function dropDemo(){
  if(FL.store.dropDemo()) commit();
}
function maybeOnboard(){
  try{
    if(FL.lsGet("fuel-log.onboarded", "") === "1") return;
    var d = FL.el("onboardingDialog");
    FL.openDialog(d);
  }catch(err){
    FL.err("ONBOARD_FAILED", "maybeOnboard", err);
  }
}

