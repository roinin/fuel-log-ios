/* store-pwa.js — надёжное сохранение журнала на iPhone. Подключается сразу после
   store.js и только в веб-сборке (pwa/build_pwa.py), в APK не попадает.

   Safari может оборвать соединение с IndexedDB, пока приложение свёрнуто
   (WebKit bugs 197050, 273827). store.js держит одно соединение на весь сеанс,
   поэтому после обрыва запись попадала только в localStorage, а при следующем
   запуске загружалась старая версия из IndexedDB. Здесь:
   1) после сбоя база открывается заново и операция повторяется;
   2) у каждой записи есть отметка времени, при запуске берётся более новая копия;
   3) если не сработали оба хранилища, пользователь видит предупреждение. */
"use strict";

(function(){
  var STAMP_KEY = "fuel-log.savedAt";
  var TIMEOUT_MS = 5000;
  var rawGet = dbGet, rawSave = saveState;
  var stamp = Number(FL.lsGet(STAMP_KEY, "0")) || 0;
  var queue = Promise.resolve();

  function reconnect(){
    var old = dbPromise;
    dbPromise = null;
    if(old) old.then(function(db){ try{ if(db) db.close(); }catch(e){} });
  }
  /* Зависшая операция приравнивается к сбою: иначе ждали бы её вечно. */
  function withTimeout(promise, onTimeout){
    return new Promise(function(resolve){
      var t = setTimeout(function(){ resolve(onTimeout()); }, TIMEOUT_MS);
      promise.then(function(v){ clearTimeout(t); resolve(v); },
        function(){ clearTimeout(t); resolve(onTimeout()); });
    });
  }

  function putOnce(key, value){
    return withTimeout(dbOpen().then(function(db){
      if(!db) return false;
      return new Promise(function(resolve){
        try{
          var tx = db.transaction("kv", "readwrite");
          tx.objectStore("kv").put(value, key);
          tx.oncomplete = function(){ resolve(true); };
          tx.onerror = tx.onabort = function(){ resolve(false); };
        }catch(err){ resolve(false); }
      });
    }), function(){ return false; });
  }
  /* Очередь: повтор старой записи не должен лечь поверх более новой. */
  dbPut = function(key, value){
    if(key === "state"){
      stamp = Math.max(Date.now(), stamp + 1);
      value.savedAt = stamp;
    }
    queue = queue.then(function(){ return putOnce(key, value); }).then(function(ok){
      if(ok) return true;
      reconnect();
      return putOnce(key, value);
    }).then(function(ok){
      if(!ok){
        FL.errOnce("dbput:" + key, "DB_WRITE_FAILED", key, "after reconnect");
        if(key === "state" && !FL.storageOk){
          FL.storageWarning = "Не удалось сохранить журнал на телефоне. Сделайте резервную копию в настройках и освободите место.";
          FL.toast && FL.toast(FL.storageWarning);
        }
      }
      return ok;
    });
    return queue;
  };

  saveState = function(source){
    rawSave(source); /* localStorage — сразу, IndexedDB — через dbPut выше */
    if(FL.storageOk) FL.lsSet(STAMP_KEY, String(stamp));
  };

  function getOnce(key){
    return withTimeout(rawGet(key), function(){ storage.readFailed = true; return null; });
  }
  dbGet = function(key){
    return getOnce(key).then(function(v){
      if(storage.db === "ok" && !storage.readFailed) return v;
      reconnect();
      return getOnce(key);
    }).then(function(v){
      if(key !== "state") return v;
      var local = readLegacy();
      var localStamp = Number(FL.lsGet(STAMP_KEY, "0")) || 0;
      if(local && localStamp > ((v && v.savedAt) || 0)){
        FL.log && FL.log("W", "store: localStorage copy is newer, using it");
        dbPut("state", local);
        return local;
      }
      return v;
    });
  };

  /* При первом запуске store.js кладёт примеры без сброса кэша расчётов,
     и главный экран показывал «нет данных» поверх загруженных примеров. */
  var rawLoad = loadState;
  loadState = function(){
    return rawLoad().then(function(v){ touch("load"); return v; });
  };

  FL._db.get = dbGet;
  FL._db.put = dbPut;
  FL.store.saveState = saveState;
  FL.store.loadState = loadState;
})();
