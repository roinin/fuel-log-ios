/* core.js — утилиты: DOM, форматирование, числа, слова, экранирование */
"use strict";

window.FL = window.FL || {};

FL.el = function(id){ return document.getElementById(id); };

/* Единая точка записи ошибок. console.error уже перехвачен в main.js и уходит
   в AndroidFiles.log с уровнем E, поэтому второй вызов моста здесь не нужен:
   иначе каждая ошибка пишется в лог дважды. */
FL.err = function(code, where, details){
  var d = details;
  if(d instanceof Error) d = d.message;
  else if(d !== null && typeof d === "object"){
    try{ d = JSON.stringify(d); }catch(e){ d = String(d); }
  }
  var msg = "[" + code + "] " + (where || "?") +
    (d === undefined || d === null || d === "" ? "" : ": " + d);
  if(window.console && console.error){
    try{ console.error(msg); return; }catch(e){}
  }
  if(FL.log) FL.log("E", msg);
};
var _errSeen = {};
/* Повторяющиеся сбои не должны вытеснять из лога (200 КБ) всё остальное. */
FL.errOnce = function(key, code, where, details, ttlMs){
  var t = Date.now(), ttl = ttlMs || 60000;
  if(_errSeen[key] && t - _errSeen[key] < ttl) return;
  _errSeen[key] = t;
  FL.err(code, where, details);
};

/* Размер data-URL в байтах без декодирования. */
FL.photoBytes = function(dataUrl){
  var s = typeof dataUrl === "string" ? dataUrl : "";
  var i = s.indexOf(",");
  return i < 0 ? 0 : Math.floor((s.length - i - 1) * 3 / 4);
};

/* Общее ожидание закрытых диалогов для одноразовых стартовых задач. */
FL.whenDialogsFree = function(fn, initialDelayMs){
  var tries = 0;
  var tick = function(){
    if(document.querySelector("dialog[open]")){
      if(tries < FL.SYSTEM.DIALOG_RETRIES){
        tries++;
        setTimeout(tick, FL.SYSTEM.DIALOG_RETRY_MS);
        return;
      }
      FL.log && FL.log("I", "whenDialogsFree: gave up (dialog busy)");
      return;
    }
    fn();
  };
  setTimeout(tick, initialDelayMs === undefined ? FL.SYSTEM.DIALOG_INITIAL_MS : initialDelayMs);
};

FL.nfCache = {};
FL.fmt = function(v, d){
  if(v === null || v === undefined || !isFinite(v)) return "—";
  d = d || 0;
  if(!FL.nfCache[d]) FL.nfCache[d] = new Intl.NumberFormat("ru-RU", {minimumFractionDigits:d, maximumFractionDigits:d});
  return FL.nfCache[d].format(v);
};

FL.esc = function(s){
  return String(s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c];
  });
};

FL.uid = function(){ return "e" + Date.now().toString(36) + Math.random().toString(36).slice(2,6); };

FL.pad2 = function(n){ return n < 10 ? "0" + n : "" + n; };

FL.isoLocal = function(d){
  return d.getFullYear() + "-" + FL.pad2(d.getMonth()+1) + "-" + FL.pad2(d.getDate()) + "T" + FL.pad2(d.getHours()) + ":" + FL.pad2(d.getMinutes());
};

FL.dateShort = function(iso){
  var d = new Date(iso);
  if(isNaN(d.getTime())) return "";
  return FL.pad2(d.getDate()) + "." + FL.pad2(d.getMonth()+1);
};

FL.dateFull = function(iso){
  var d = new Date(iso);
  if(isNaN(d.getTime())) return "";
  return FL.pad2(d.getDate()) + "." + FL.pad2(d.getMonth()+1) + "." + d.getFullYear();
};

FL.timeOf = function(e){ return new Date(e.date).getTime() || 0; };

FL.num = function(v){ var n = parseFloat(v); return isFinite(n) ? n : null; };

FL.plural = function(n, one, few, many){
  var m10 = n % 10, m100 = n % 100;
  if(m10 === 1 && m100 !== 11) return one;
  if(m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

FL.dateStamp = function(d){ return d.getFullYear() + "-" + FL.pad2(d.getMonth() + 1) + "-" + FL.pad2(d.getDate()); };

FL.monthShort = function(m){
  return ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"][m];
};

/* localStorage может быть недоступен или переполнен: доступ только через эти
   обёртки, чтобы одна ошибка хранилища не ломала обработчик события. */
FL.lsGet = function(key, fallback){
  try{
    var v = localStorage.getItem(key);
    return v === null ? (fallback === undefined ? null : fallback) : v;
  }catch(err){
    FL.errOnce("lsg:" + key, "LS_GET_FAILED", key, err);
    return fallback === undefined ? null : fallback;
  }
};
FL.lsSet = function(key, value){
  try{ localStorage.setItem(key, value); return true; }
  catch(err){
    FL.errOnce("lss:" + key, "LS_SET_FAILED", key, err);
    return false;
  }
};