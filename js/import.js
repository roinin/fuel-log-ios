/* import.js — импорт JSON: разбор файла и защита от двойной обработки */
"use strict";

window.FL = window.FL || {};

/* Одинаковые заправки/расходы/напоминания определяются по естественному ключу:
   так повторный импорт того же файла не плодит дубли. */
function sameEntry(x, e){
  return x.vehicleId === e.vehicleId && x.vol === e.vol && x.date === e.date && x.odo === e.odo;
}
function hasEntryDup(e){
  return (FL.entries || []).some(function(x){ return sameEntry(x, e); });
}
function sameExpense(y, x){
  return y.vehicleId === x.vehicleId && y.amount === x.amount && y.date === x.date && y.category === x.category;
}
function sameReminder(z, r){
  return z.vehicleId === r.vehicleId && z.title === r.title && z.dueDate === r.dueDate;
}

function importTextFile(text){
  var raw = String(text || "").replace(/^\ufeff/, "").trim();
  if(!raw) throw new Error("empty");
  var data = JSON.parse(raw);
  var arr;
  if(Array.isArray(data)){
    arr = data;
    data = {entries: arr, expenses: [], reminders: []};
  }else if(Array.isArray(data.entries)){
    arr = data.entries;
    if(!Array.isArray(data.expenses)) data.expenses = [];
    if(!Array.isArray(data.reminders)) data.reminders = [];
  }else{
    throw new Error("bad format");
  }
  var hadDemo = (FL.entries || []).some(function(e){ return e.demo; });
  if(hadDemo && arr.some(function(e){ return e && !e.demo; })){
    var droppedDemo = FL.store.dropDemo();
    if(droppedDemo) FL.log && FL.log("I", "import: dropped " + droppedDemo + " demo entries before import");
  }
  if(Array.isArray(data.vehicles) && data.vehicles.length){
    data.vehicles.forEach(function(rawV){
      var v = FL.store.normalizeVehicle(rawV);
      if(!FL.store.getVehicleById(v.id)) FL.vehicles.push(v);
    });
    if(typeof data.activeVehicleId === "string" && FL.store.getVehicleById(data.activeVehicleId)) FL.activeVehicleId = data.activeVehicleId;
    FL.store.syncVehicle();
  }
  var addedEntries = 0, addedExpenses = 0, addedReminders = 0, skipped = 0, photosDropped = 0;
  data.expenses.forEach(function(rawX){
    var x = FL.store.normalizeExpense(rawX);
    if(!x){ skipped++; return; }
    if(x.photo && FL.photoBytes(x.photo) > FL.SYSTEM.MAX_PHOTO_BYTES){
      FL.errOnce("photo-import-exp", "PHOTO_TOO_LARGE", "importExpense", FL.photoBytes(x.photo));
      x.photo = "";
      photosDropped++;
    }
    if(!FL.store.getVehicleById(x.vehicleId)) x.vehicleId = FL.activeVehicleId;
    if(FL.expenses.some(function(y){ return sameExpense(y, x); })){ skipped++; return; }
    FL.expenses.push(x);
    addedExpenses++;
  });
  arr.forEach(function(rawE){
    var e = FL.store.normalizeEntry(rawE);
    if(!e){ skipped++; return; }
    if(e.photo && FL.photoBytes(e.photo) > FL.SYSTEM.MAX_PHOTO_BYTES){
      FL.errOnce("photo-import-entry", "PHOTO_TOO_LARGE", "importEntry", FL.photoBytes(e.photo));
      e.photo = "";
      photosDropped++;
    }
    if(!FL.store.getVehicleById(e.vehicleId)) e.vehicleId = FL.activeVehicleId;
    if(hasEntryDup(e)){ skipped++; return; }
    delete e.demo;
    FL.entries.push(e);
    addedEntries++;
  });
  var activeCount = FL.entries.filter(function(e){ return e.vehicleId === FL.activeVehicleId; }).length;
  if(activeCount === 0 && FL.entries.length){
    var best = FL.store.bestVehicleByEntries();
    if(best){
      FL.activeVehicleId = best;
      FL.store.syncVehicle();
      FL.log && FL.log("I", "import: active vehicle -> " + best);
    }
  }
  data.reminders.forEach(function(rawR){
    var r = FL.store.normalizeReminder(rawR);
    if(!r){ skipped++; return; }
    if(!FL.store.getVehicleById(r.vehicleId)) r.vehicleId = FL.activeVehicleId;
    if(FL.reminders.some(function(z){ return sameReminder(z, r); })){ skipped++; return; }
    FL.reminders.push(r);
    addedReminders++;
  });
  commit();
  renderGarage();
  var total = addedEntries + addedExpenses + addedReminders;
  var msg = "Импорт: добавлено " + total;
  if(total > 0){
    var parts = [];
    if(addedEntries) parts.push("заправок " + addedEntries);
    if(addedExpenses) parts.push("расходов " + addedExpenses);
    if(addedReminders) parts.push("напоминаний " + addedReminders);
    msg += " (" + parts.join(", ") + ")";
  }
  if(skipped) msg += ", уже было " + skipped;
  if(photosDropped) msg += ", фото отброшено: " + photosDropped;
  FL.toast(msg);
  FL.log && FL.log("I", "import: entries+" + addedEntries + " expenses+" + addedExpenses + " reminders+" + addedReminders + " skipped=" + skipped);
  markOnboarded();
  try{ FL.closeDialog(FL.el("onboardingDialog")); }catch(err){}
}
function splitCsvLine(line, delim){
  var out = [], cur = "", quote = false;
  for(var i = 0; i < line.length; i++){
    var ch = line.charAt(i);
    if(ch === '"'){
      if(quote && line.charAt(i + 1) === '"'){ cur += '"'; i++; }
      else quote = !quote;
    }else if(ch === delim && !quote){
      out.push(cur); cur = "";
    }else{
      cur += ch;
    }
  }
  out.push(cur);
  return out.map(function(x){ return x.trim(); });
}
function csvNum(v){
  if(v === null || v === undefined) return null;
  var s = String(v).replace(/\u00a0/g, " ").replace(/\s+/g, "").replace(",", ".");
  if(!s) return null;
  var n = parseFloat(s);
  return isFinite(n) ? n : null;
}
function csvDate(v){
  var s = String(v || "").trim();
  if(!s) return "";
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ]?(\d{2})?:?(\d{2})?/);
  if(m) return m[1] + "-" + m[2] + "-" + m[3] + "T" + (m[4] || "09") + ":" + (m[5] || "00");
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
  if(m){
    var y = m[3].length === 2 ? "20" + m[3] : m[3];
    return y + "-" + FL.pad2(+m[2]) + "-" + FL.pad2(+m[1]) + "T09:00";
  }
  return "";
}
function csvBool(v){
  return /^(1|да|yes|true|полный|полная|\+)$/i.test(String(v || "").trim());
}
function csvColumnIndex(head){
  var idx = {vehicle:-1, date:-1, odo:-1, vol:-1, vol2:-1, fuel:-1, fuel2:-1, full:-1, cost:-1, price:-1, station:-1};
  head.forEach(function(h, i){
    var k = String(h).toLowerCase().replace(/[ё]/g, "е");
    if(idx.vehicle < 0 && /автомобил|машин|vehicle|^авто$|транспорт/.test(k)) idx.vehicle = i;
    else if(idx.date < 0 && /дата|date/.test(k)) idx.date = i;
    else if(idx.station < 0 && /азс|станция|station|место/.test(k)) idx.station = i;
    else if(idx.odo < 0 && /пробег|odo|километр/.test(k)) idx.odo = i;
    else if(idx.vol2 < 0 && /литр[а-яё]*\s*2|объем\s*2|vol2|^газ$|^gas$/.test(k)) idx.vol2 = i;
    /* «кВт·ч» как колонка объёма — только если это не цена и не сумма:
       «Цена за кВт·ч» иначе стала бы объёмом и ушла в литры. */
    else if(idx.vol < 0 && /квт|kwh/.test(k) && !/цена|стоим|сумм|price|₽|руб/.test(k)) idx.vol = i;
    else if(idx.vol < 0 && /объем|литр|vol|количество/.test(k)) idx.vol = i;
    else if(idx.fuel2 < 0 && /топливо\s*2|fuel2/.test(k)) idx.fuel2 = i;
    else if(idx.fuel < 0 && /топлив|fuel|бензин|марка/.test(k)) idx.fuel = i;
    else if(idx.full < 0 && /полн|full/.test(k)) idx.full = i;
    else if(idx.cost < 0 && /сумм|стоим|cost/.test(k)) idx.cost = i;
    else if(idx.price < 0 && /цена|price|руб|₽/.test(k)) idx.price = i;
  });
  /* Если отдельной колонки суммы нет — цена выступает суммой (старое поведение). */
  if(idx.cost < 0 && idx.price >= 0) idx.cost = idx.price;
  return idx;
}
function findVehicleByLabel(name){
  var key = String(name || "").trim().toUpperCase().replace(/Ё/g, "Е");
  if(!key) return null;
  var found = null;
  (FL.vehicles || []).forEach(function(v){
    if(found) return;
    var lbl = FL.store.vehicleLabel(v).toUpperCase().replace(/Ё/g, "Е");
    if(lbl === key || String(v.id).toUpperCase().replace(/Ё/g, "Е") === key) found = v.id;
  });
  return found;
}
function importCsvText(text){
  var raw = String(text || "").replace(/^\ufeff/, "").trim();
  if(!raw) throw new Error("empty");
  var lines = raw.split(/\r?\n/).filter(function(l){ return l.trim(); });
  if(!lines.length) throw new Error("empty");
  var delim = [";", "\t", ","].map(function(d){
    return {d: d, n: lines[0].split(d).length};
  }).sort(function(a, b){ return b.n - a.n; })[0].d;
  var rows = lines.map(function(l){ return splitCsvLine(l, delim); });
  if(!rows.length) throw new Error("empty");
  var idx = csvColumnIndex(rows[0]);
  var hasHead = idx.date >= 0 && idx.vol >= 0;
  if(hasHead) rows.shift();
  if(!hasHead) idx = {vehicle:-1, date:0, odo:1, vol:2, vol2:-1, fuel:3, fuel2:-1, full:4, cost:5, price:-1, station:-1};
  var added = 0, skipped = 0;
  rows.forEach(function(cells){
    var vol = csvNum(cells[idx.vol]);
    var date = csvDate(cells[idx.date]);
    if(!(vol > 0) || !date){ skipped++; return; }
    var vol2 = idx.vol2 >= 0 ? csvNum(cells[idx.vol2]) : null;
    if(!(vol2 > 0)) vol2 = 0;
    var fuel2 = idx.fuel2 >= 0 ? cells[idx.fuel2] : "";
    if(vol2 > 0 && !fuel2) fuel2 = FL.vehicle.fuel2 || "";
    var targetVid = FL.activeVehicleId;
    if(idx.vehicle >= 0){
      var matched = findVehicleByLabel(cells[idx.vehicle]);
      if(matched) targetVid = matched;
    }
    var e = FL.store.normalizeEntry({
      vehicleId: targetVid,
      date: date,
      odo: idx.odo >= 0 ? csvNum(cells[idx.odo]) : null,
      vol: vol,
      vol2: vol2,
      fuel: idx.fuel >= 0 ? cells[idx.fuel] : "",
      fuel2: fuel2,
      full: idx.full >= 0 ? csvBool(cells[idx.full]) : false,
      cost: idx.cost >= 0 ? csvNum(cells[idx.cost]) : null,
      station: idx.station >= 0 ? cells[idx.station] : "",
      photo: ""
    });
    if(!e){ skipped++; return; }
    if(hasEntryDup(e)){ skipped++; return; }
    FL.entries.push(e);
    added++;
  });
  commit();
  var msg = "CSV: добавлено " + added + (skipped ? ", пропущено " + skipped : "");
  FL.toast(msg);
  FL.log && FL.log("I", "importCsv: added=" + added + " skipped=" + skipped + " delim='" + (delim === "\t" ? "tab" : delim) + "'");
  return {added: added, skipped: skipped};
}
function importAnyText(text){
  var raw = String(text || "").replace(/^\ufeff/, "").trim();
  if(!raw) throw new Error("empty");
  if(raw.charAt(0) === "{" || raw.charAt(0) === "[") return importTextFile(raw);
  return importCsvText(raw);
}
FL.importCsvText = importCsvText;
FL.importAnyText = importAnyText;
