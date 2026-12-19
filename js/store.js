/* store.js — состояние приложения, IndexedDB, нормализация данных, сохранение */
"use strict";

window.FL = window.FL || {};

FL.entries = [];
FL.expenses = [];
FL.reminders = [];
FL.vehicles = [];
FL.activeVehicleId = FL.DEFAULT_VEHICLE_ID;
FL.vehicle = {id:FL.DEFAULT_VEHICLE_ID, name:"Мой автомобиль", model:"", tank:FL.SYSTEM.DEFAULT_TANK_L, extra:FL.SYSTEM.DEFAULT_EXTRA_L, tank2:0, fuel:"АИ-95", fuel2:"", ratio:1};
FL.editingVehicleId = null;
FL.storageOk = true;

/* id попадает в HTML-атрибуты (data-id, data-photo). Импортированный файл мог
   содержать кавычки и произвольную разметку, поэтому id нормализуется до
   безопасного токена, а недоверенное значение заменяется новым. */
function safeId(v){
  var s = typeof v === "string" ? v.trim() : "";
  return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : "";
}

var DB_NAME = "fuel-log", DB_VERSION = 1, dbPromise = null;
/* «Неизвестно» отличается от «пусто»: при сбое нельзя засевать демо. */
var storage = {db:"unknown", reason:"", readFailed:false};
FL.storage = storage;
function dbOpen(){
  if(dbPromise) return dbPromise;
  dbPromise = new Promise(function(resolve){
    if(!window.indexedDB){ storage.db = "missing"; storage.reason = "no-indexeddb"; resolve(null); return; }
    var req;
    try{ req = indexedDB.open(DB_NAME, DB_VERSION); }
    catch(err){
      storage.db = "failed"; storage.reason = "open-exception";
      FL.err("DB_OPEN_FAILED", "dbOpen", err);
      resolve(null);
      return;
    }
    req.onupgradeneeded = function(){
      var db = req.result;
      if(!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if(!db.objectStoreNames.contains("snap")) db.createObjectStore("snap", {keyPath: "ts"});
    };
    req.onsuccess = function(){ storage.db = "ok"; resolve(req.result); };
    req.onerror = function(){
      storage.db = "failed";
      storage.reason = (req.error && req.error.name) || "open";
      FL.err("DB_OPEN_FAILED", "dbOpen", storage.reason);
      resolve(null);
    };
    req.onblocked = function(){
      storage.db = "blocked"; storage.reason = "blocked";
      FL.err("DB_OPEN_FAILED", "dbOpen", "blocked");
      resolve(null);
    };
  });
  return dbPromise;
}
function dbGet(key){
  return dbOpen().then(function(db){
    if(!db) return null;
    return new Promise(function(resolve){
      try{
        var r = db.transaction("kv", "readonly").objectStore("kv").get(key);
        r.onsuccess = function(){ storage.readFailed = false; resolve(r.result || null); };
        r.onerror = function(){
          storage.readFailed = true;
          FL.errOnce("dbget:" + key, "DB_READ_FAILED", key, r.error);
          resolve(null);
        };
      }catch(err){
        storage.readFailed = true;
        FL.errOnce("dbget-exc:" + key, "DB_READ_FAILED", key, err);
        resolve(null);
      }
    });
  });
}
function dbPut(key, value){
  return dbOpen().then(function(db){
    if(!db) return false;
    return new Promise(function(resolve){
      try{
        var tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").put(value, key);
        tx.oncomplete = function(){ resolve(true); };
        tx.onerror = function(){
          FL.errOnce("dbput:" + key, "DB_WRITE_FAILED", key, tx.error);
          resolve(false);
        };
      }catch(err){
        FL.errOnce("dbput-exc:" + key, "DB_WRITE_FAILED", key, err);
        resolve(false);
      }
    });
  });
}
function dbSnapshot(data){
  if(!FL.SYSTEM.DB_SNAPSHOTS) return Promise.resolve();
  return dbOpen().then(function(db){
    if(!db) return;
    return new Promise(function(resolve){
      try{
        var tx = db.transaction("snap", "readwrite");
        var store = tx.objectStore("snap");
        store.put({ts: Date.now(), state: data});
        store.getAllKeys().onsuccess = function(ev){
          var keys = ev.target.result.slice().sort(function(a, b){ return a - b; });
          while(keys.length > FL.SYSTEM.DB_SNAPSHOTS){ store.delete(keys.shift()); }
        };
        tx.oncomplete = function(){ resolve(); };
        tx.onerror = function(){ resolve(); };
      }catch(err){ resolve(); }
    });
  });
}
function dbLatestSnapshot(){
  return dbOpen().then(function(db){
    if(!db) return null;
    return new Promise(function(resolve){
      try{
        var r = db.transaction("snap", "readonly").objectStore("snap").openCursor(null, "prev");
        r.onsuccess = function(ev){ var c = ev.target.result; resolve(c ? c.value : null); };
        r.onerror = function(){ resolve(null); };
      }catch(err){
        FL.errOnce("snap-read", "SNAPSHOT_READ_FAILED", "dbLatestSnapshot", err);
        resolve(null);
      }
    });
  });
}
FL._db = {open: dbOpen, get: dbGet, put: dbPut, snapshot: dbSnapshot, latestSnapshot: dbLatestSnapshot};

function readLegacy(){
  try{
    var raw = FL.lsGet(FL.LS_KEY, null);
    if(!raw) return null;
    var data = JSON.parse(raw);
    return (data && Array.isArray(data.entries)) ? data : null;
  }catch(err){
    FL.errOnce("legacy-read", "LEGACY_READ_FAILED", "readLegacy", err);
    return null;
  }
}

function defaultVehicle(){
  return {id:FL.DEFAULT_VEHICLE_ID, name:"Мой автомобиль", model:"", tank:FL.SYSTEM.DEFAULT_TANK_L, extra:FL.SYSTEM.DEFAULT_EXTRA_L, tank2:0, fuel:"АИ-95", fuel2:"", ratio:1};
}
/* Метка топлива из файла/формы: только известные значения, старые алиасы — по
   таблице. Регистр не важен: CSV «газ» и голос «кВтч» раньше молча
   превращались в «АИ-95», потому что метка искалась по точному совпадению. */
function normalizeFuel(v){
  if(typeof v !== "string") return "";
  var s = v.trim();
  if(!s) return "";
  if(FL.FUEL_COLORS[s]) return s;
  if(FL.FUEL_ALIASES[s]) return FL.FUEL_ALIASES[s];
  var low = s.toLowerCase();
  for(var i = 0; i < FL.FUELS.length; i++){
    if(FL.FUELS[i].label.toLowerCase() === low) return FL.FUELS[i].label;
  }
  if(FL.FUEL_ALIASES[low]) return FL.FUEL_ALIASES[low];
  return "";
}
function normalizeRatio(v){
  var r = FL.num(v);
  if(r === null || !isFinite(r) || r <= 0) return 1;
  return Math.min(3, Math.max(0.3, r));
}
function normalizeVehicle(v){
  var base = defaultVehicle();
  if(!v || typeof v !== "object") return base;
  var tank = FL.num(v.tank), extra = FL.num(v.extra);
  var tank2 = FL.num(v.tank2);
  var fuel = normalizeFuel(v.fuel) || base.fuel;
  var fuel2 = normalizeFuel(v.fuel2);
  if(fuel2 === fuel) fuel2 = "";
  return {
    id: safeId(v.id) || FL.uid(),
    name: typeof v.name === "string" ? v.name.slice(0, 40) : base.name,
    model: typeof v.model === "string" ? v.model.slice(0, 60) : base.model,
    tank: tank !== null && tank > 0 ? tank : base.tank,
    extra: extra !== null && extra >= 0 ? extra : base.extra,
    tank2: tank2 !== null && tank2 >= 0 ? tank2 : 0,
    fuel: fuel,
    fuel2: fuel2,
    ratio: normalizeRatio(v.ratio)
  };
}
function normalizeVehicles(list){
  var seen = {};
  var out = (Array.isArray(list) ? list : []).map(normalizeVehicle).filter(function(v){
    if(seen[v.id]) return false;
    seen[v.id] = true;
    return true;
  });
  if(!out.some(function(v){ return v.id === FL.DEFAULT_VEHICLE_ID; })) out.unshift(defaultVehicle());
  return out;
}
function getVehicleById(id){
  for(var i = 0; i < FL.vehicles.length; i++) if(FL.vehicles[i].id === id) return FL.vehicles[i];
  return null;
}
function syncVehicle(){
  FL.vehicle = getVehicleById(FL.activeVehicleId) || FL.vehicles[0] || defaultVehicle();
  FL.activeVehicleId = FL.vehicle.id;
  return FL.vehicle;
}

/* Удаляет авто вместе с его данными. Раньше расходы и напоминания оставались
   и при следующей загрузке applyData переназначал их на активное авто. */
function purgeVehicle(id){
  var out = {vehicle:0, entries:0, expenses:0, reminders:0};
  if(!id) return out;
  var before = FL.vehicles.length;
  FL.vehicles = FL.vehicles.filter(function(v){ return v.id !== id; });
  out.vehicle = before - FL.vehicles.length;
  before = FL.entries.length;
  FL.entries = FL.entries.filter(function(e){ return e.vehicleId !== id; });
  out.entries = before - FL.entries.length;
  before = FL.expenses.length;
  FL.expenses = FL.expenses.filter(function(x){ return x.vehicleId !== id; });
  out.expenses = before - FL.expenses.length;
  before = FL.reminders.length;
  FL.reminders = FL.reminders.filter(function(r){ return r.vehicleId !== id; });
  out.reminders = before - FL.reminders.length;
  if(!FL.vehicles.length) FL.vehicles = [defaultVehicle()];
  if(FL.activeVehicleId === id) FL.activeVehicleId = FL.vehicles[0].id;
  syncVehicle();
  return out;
}

function sanitizePhoto(p){
  return typeof p === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(p) ? p : "";
}
/* АЗС — свободный текст. Обрезаем, схлопываем пробелы, снимаем кавычки.
   Регистр НЕ меняем: в записи остаётся то, что ввёл пользователь, а для
   сравнения станций есть stationKey (верхний регистр, Ё→Е). */
function normalizeStation(v){
  if(typeof v !== "string") return "";
  var s = v.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  s = s.replace(/^["'«»„“”]+|["'«»„“”]+$/g, "").trim();
  return s.slice(0, 40);
}
function stationKey(v){
  return normalizeStation(v).toUpperCase().replace(/Ё/g, "Е");
}
/* Последняя указанная АЗС у активного авто — подсказка для новой записи.
   Демо-записи и пустые станции пропускаем: иначе подставится пример. */
function lastStation(){
  var list = FL.store.activeList().slice().sort(function(a, b){
    return (FL.timeOf(b) - FL.timeOf(a)) || ((b.odo || 0) - (a.odo || 0));
  });
  for(var i = 0; i < list.length; i++){
    if(list[i].demo) continue;
    var s = normalizeStation(list[i].station);
    if(s) return s;
  }
  return "";
}
function normalizeEntry(e){
  if(!e || typeof e !== "object") return null;
  var vol = FL.num(e.vol);
  if(vol === null || vol <= 0) return null;
  var out = {
    id: safeId(e.id) || FL.uid(),
    vehicleId: safeId(e.vehicleId) || FL.DEFAULT_VEHICLE_ID,
    date: typeof e.date === "string" && e.date ? e.date : FL.isoLocal(new Date()),
    odo: FL.num(e.odo),
    vol: vol,
    fuel: normalizeFuel(e.fuel) || "АИ-95",
    full: !!e.full,
    cost: FL.num(e.cost),
    photo: sanitizePhoto(e.photo),
    station: normalizeStation(e.station),
    vol2: 0,
    fuel2: ""
  };
  /* Второе топливо в той же заправке (бензин + газ). Поле необязательное:
     старые записи и однотопливные авто остаются без изменений. */
  var vol2 = FL.num(e.vol2);
  var fuel2 = normalizeFuel(e.fuel2);
  if(vol2 !== null && vol2 > 0 && vol2 <= 400 && fuel2 && fuel2 !== out.fuel){
    out.vol2 = vol2;
    out.fuel2 = fuel2;
  }
  if(e.demo) out.demo = true;
  return out;
}
function normalizeReminder(r){
  if(!r || typeof r !== "object") return null;
  var title = typeof r.title === "string" ? r.title.trim().slice(0, 80) : "";
  if(!title) return null;
  return {
    id: safeId(r.id) || FL.uid(),
    vehicleId: safeId(r.vehicleId) || FL.DEFAULT_VEHICLE_ID,
    type: FL.REMINDER_BY_ID[r.type] ? r.type : "other",
    title: title,
    dueDate: typeof r.dueDate === "string" ? r.dueDate : "",
    dueOdo: FL.num(r.dueOdo),
    everyKm: FL.num(r.everyKm),
    everyMonths: FL.num(r.everyMonths),
    lastDone: typeof r.lastDone === "string" ? r.lastDone.slice(0, 10) : "",
    lastOdo: FL.num(r.lastOdo),
    note: typeof r.note === "string" ? r.note.slice(0, 200) : "",
    doneDate: typeof r.doneDate === "string" ? r.doneDate : ""
  };
}
function normalizeExpense(e){
  if(!e || typeof e !== "object") return null;
  var amount = FL.num(e.amount);
  if(amount === null || amount <= 0) return null;
  return {
    id: safeId(e.id) || FL.uid(),
    vehicleId: safeId(e.vehicleId) || FL.DEFAULT_VEHICLE_ID,
    date: typeof e.date === "string" && e.date ? e.date : FL.isoLocal(new Date()),
    category: FL.EXPENSE_BY_ID[e.category] ? e.category : "other",
    amount: amount,
    odo: FL.num(e.odo),
    note: typeof e.note === "string" ? e.note.slice(0, 200) : "",
    photo: sanitizePhoto(e.photo)
  };
}

function seedDemo(){
  var spec = [
    [78, 41200, 43.2, "АИ-95",  true,  62.40],
    [71, 41710, 41.8, "АИ-95",  true,  62.40],
    [64, 42240, 44.6, "АИ-95",  true,  63.10],
    [57, 42790, 45.9, "АИ-G100", true,  68.90],
    [50, 43260, 38.0, "АИ-95",  false, 63.50],
    [44, 43730, 37.5, "АИ-95",  true,  63.50],
    [37, 44250, 43.0, "АИ-95",  true,  64.20],
    [29, 44810, 44.8, "АИ-95",  true,  64.20],
    [21, 45340, 42.1, "АИ-G100", true,  70.10],
    [13, 45890, 45.3, "АИ-95",  true,  65.00],
    [5,  46430, 43.7, "АИ-95",  true,  65.00]
  ];
  var base = new Date();
  base.setHours(9, 20, 0, 0);
  return spec.map(function(s){
    var d = new Date(base.getTime());
    d.setDate(d.getDate() - s[0]);
    return {
      id: FL.uid(),
      vehicleId: FL.DEFAULT_VEHICLE_ID,
      date: FL.isoLocal(d),
      odo: s[1],
      vol: s[2],
      fuel: s[3],
      full: s[4],
      cost: Math.round(s[2] * s[5]),
      demo: true
    };
  });
}

function bestVehicleByEntries(){
  var counts = {}, best = null, bestN = 0;
  (FL.entries || []).forEach(function(e){ counts[e.vehicleId] = (counts[e.vehicleId] || 0) + 1; });
  FL.vehicles.forEach(function(v){
    var n = counts[v.id] || 0;
    if(n > bestN){ best = v.id; bestN = n; }
  });
  return best;
}

function applyData(data){
  FL.entries = (data.entries || []).map(normalizeEntry).filter(Boolean);
  FL.expenses = (data.expenses || []).map(normalizeExpense).filter(Boolean);
  FL.reminders = (data.reminders || []).map(normalizeReminder).filter(Boolean);
  FL.vehicles = normalizeVehicles(data.vehicles || (data.vehicle ? [data.vehicle] : []));
  var explicit = typeof data.activeVehicleId === "string" && getVehicleById(data.activeVehicleId);
  /* Сохраняем выбор пользователя, даже если у выбранного авто пока нет записей:
     переключение на «авто с наибольшим числом записей» сбрасывало выбор.
     bestVehicleByEntries — только как запасной вариант, когда сохранённого нет. */
  FL.activeVehicleId = explicit
    ? data.activeVehicleId
    : (bestVehicleByEntries() || FL.vehicles[0].id);
  syncVehicle();
  FL.entries.forEach(function(e){ if(!getVehicleById(e.vehicleId)) e.vehicleId = FL.activeVehicleId; });
  FL.expenses.forEach(function(x){ if(!getVehicleById(x.vehicleId)) x.vehicleId = FL.activeVehicleId; });
  FL.reminders.forEach(function(r){ if(!getVehicleById(r.vehicleId)) r.vehicleId = FL.activeVehicleId; });
  touch("applyData");
}

var _revision = 0;
function revision(){ return _revision; }
function touch(source){
  _revision++;
  if(FL.analyze && FL.analyze.invalidate) FL.analyze.invalidate();
  FL.log && FL.log("I", "store: touch " + (source || "?") + " rev=" + _revision);
  return _revision;
}

function saveState(source){
  var data = {entries: FL.entries, expenses: FL.expenses, reminders: FL.reminders, vehicles: FL.vehicles, activeVehicleId: FL.activeVehicleId, vehicle: FL.vehicle};
  var nE = (FL.entries || []).length, nX = (FL.expenses || []).length, nR = (FL.reminders || []).length;
  var first = nE ? String(FL.entries[0].id || "") : "-";
  FL.log && FL.log("I", "store: save len=" + nE + " exp=" + nX + " rem=" + nR +
    " first=" + first + " src=" + (source || "unknown") + " rev=" + _revision);
  if(nE === 0){
    FL.log && FL.log("W", "store: save EMPTY entries! src=" + (source || "unknown") + " stack=" +
      (new Error().stack || "").split("\n").slice(1, 4).join(" | "));
  }
  if(FL.storageOk){
    var packed = "";
    try{ packed = JSON.stringify(data); }catch(err){ packed = ""; }
    if(!packed || !FL.lsSet(FL.LS_KEY, packed)){
      FL.storageOk = false;
      FL.log && FL.log("W", "store: localStorage full, storage disabled");
    }
  }
  dbPut("state", data).then(function(ok){
    if(!ok) FL.log && FL.log("E", "store: dbPut failed src=" + (source || "unknown"));
  });
  dbSnapshot(data);
}

function hasEntries(d){ return !!(d && Array.isArray(d.entries) && d.entries.length); }

function loadState(){
  return dbGet("state").then(function(stored){
    if(stored && Array.isArray(stored.entries)){
      var memLen = (FL.entries || []).length;
      if(!stored.entries.length && memLen){
        FL.log && FL.log("W", "store: load got empty state, kept memory len=" + memLen);
        reportActiveMismatch();
        return;
      }
      applyData(stored);
      reportActiveMismatch();
      return;
    }
    var legacy = readLegacy();
    if(hasEntries(legacy)){
      FL.log && FL.log("I", "store: load from legacy len=" + legacy.entries.length);
      applyData(legacy);
      saveState("load:legacy");
      reportActiveMismatch();
      return;
    }
    if(!stored && !legacy){
      if(storage.db !== "ok" || storage.readFailed){
        FL.storageWarning = "Хранилище недоступно (" + (storage.reason || "read failed") +
          ") — журнал не загружен. Сохраните копию и перезапустите приложение, прежде чем добавлять записи.";
        FL.err(storage.db !== "ok" ? "DB_OPEN_FAILED" : "DB_READ_FAILED",
          "loadState", storage.db + "/" + storage.reason);
        return;
      }
      return dbLatestSnapshot().then(function(snap){
        if(snap){
          applyData(snap.state);
          var n = (snap.state && snap.state.entries) ? snap.state.entries.length : 0;
          FL.storageWarning = "Основная запись не найдена — журнал восстановлен из локальной копии" +
            (n ? "" : " (копия пустая)") + ".";
          FL.log && FL.log("I", "store: restored from snapshot ts=" + snap.ts + " len=" + n);
          saveState("load:snapshot");
          return;
        }
        FL.log && FL.log("I", "store: first run, seeding demo");
        FL.entries = seedDemo();
        FL.expenses = [];
        FL.reminders = [];
        FL.vehicles = [defaultVehicle()];
        FL.activeVehicleId = FL.DEFAULT_VEHICLE_ID;
        syncVehicle();
        saveState("load:seed");
      });
    }
    FL.log && FL.log("W", "store: nothing to load, staying empty (db=" + !!stored + " legacy=" + !!legacy + ")");
  }).catch(function(err){
    FL.log && FL.log("E", "store: load failed " + (err && err.message ? err.message : err) +
      ", keep memory len=" + (FL.entries || []).length);
    var legacy = readLegacy();
    if(hasEntries(legacy) && legacy.entries.length > (FL.entries || []).length){
      FL.log && FL.log("W", "store: fallback to legacy len=" + legacy.entries.length);
      applyData(legacy);
    }
  });
}

function activeListCount(){
  var n = 0;
  (FL.entries || []).forEach(function(e){ if(e.vehicleId === FL.activeVehicleId) n++; });
  return n;
}

function reportActiveMismatch(){
  var all = (FL.entries || []).length;
  if(!all) return;
  var act = activeListCount();
  if(act === 0){
    var byVeh = {};
    FL.entries.forEach(function(e){ byVeh[e.vehicleId] = (byVeh[e.vehicleId] || 0) + 1; });
    FL.log && FL.log("W", "store: active vehicle " + FL.activeVehicleId +
      " has 0 entries of " + all + "; by vehicle: " + JSON.stringify(byVeh));
  }
}

/* Возвращает число удалённых демо-записей. Без saveState и рендера:
   вызывающий сам решает, когда делать commit (важно для импорта). */
function dropDemo(){
  var before = FL.entries.length;
  FL.entries = FL.entries.filter(function(e){ return !e.demo; });
  return before - FL.entries.length;
}

/* Одна заправка двух видов сохраняется двумя записями (2.0.23), поэтому
   «Отменить» должно снимать весь пакет: храним список id, а не один id. */
var _lastAddedIds = [];
function noteAdded(id){
  if(Object.prototype.toString.call(id) === "[object Array]") _lastAddedIds = id.filter(Boolean);
  else _lastAddedIds = id ? [id] : [];
}
function lastAdded(){ return _lastAddedIds.length ? _lastAddedIds[_lastAddedIds.length - 1] : null; }
function lastAddedList(){ return _lastAddedIds.slice(); }
function clearLastAdded(){ _lastAddedIds = []; }

FL.store = {
  defaultVehicle: defaultVehicle,
  normalizeEntry: normalizeEntry,
  applyData: applyData,
  normalizeFuel: normalizeFuel,
  normalizeStation: normalizeStation,
  stationKey: stationKey,
  lastStation: lastStation,
  normalizeRatio: normalizeRatio,
  normalizeVehicle: normalizeVehicle,
  normalizeVehicles: normalizeVehicles,
  getVehicleById: getVehicleById,
  syncVehicle: syncVehicle,
  normalizeReminder: normalizeReminder,
  normalizeExpense: normalizeExpense,
  saveState: saveState,
  loadState: loadState,
  revision: revision,
  touch: touch,
  purgeVehicle: purgeVehicle,
  dropDemo: dropDemo,
  noteAdded: noteAdded,
  lastAdded: lastAdded,
  lastAddedList: lastAddedList,
  clearLastAdded: clearLastAdded,
  activeList: function(){ return FL.entries.filter(function(e){ return e.vehicleId === FL.activeVehicleId; }); },
  vehicleEntriesCount: function(id){ return FL.entries.filter(function(e){ return e.vehicleId === id; }).length; },
  bestVehicleByEntries: bestVehicleByEntries,
  vehicleLabel: function(v){
    var parts = [v.name, v.model].filter(function(x){ return x && x.trim(); });
    return parts.length ? parts.join(" · ") : "без названия";
  },
  activeExpenses: function(){ return FL.expenses.filter(function(x){ return x.vehicleId === FL.activeVehicleId; }); },
  activeReminders: function(){ return FL.reminders.filter(function(r){ return r.vehicleId === FL.activeVehicleId; }); },
  sanitizePhoto: sanitizePhoto,
  expenseLabel: function(id){ return FL.EXPENSE_BY_ID[id] ? FL.EXPENSE_BY_ID[id].label : "Прочее"; },
  expenseColor: function(id){ return FL.EXPENSE_BY_ID[id] ? FL.EXPENSE_BY_ID[id].color : "#6d776e"; }
};