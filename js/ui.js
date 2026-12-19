/* ui.js — общие примитивы интерфейса: диалоги, тосты, буфер обмена, тема */
"use strict";

window.FL = window.FL || {};

/* ---- переиспользуемый рендер «разбивки» (стоимость владения / топливо / расходы) ---- */
function breakdownRows(host, groups, totalFmt){
  var keys = Object.keys(groups).sort(function(a, b){ return groups[b].amount - groups[a].amount; });
  if(!keys.length){
    host.innerHTML = '<div class="breakdown-empty">Нет данных.</div>';
    return;
  }
  var total = 0;
  keys.forEach(function(k){ total += groups[k].amount; });
  host.innerHTML = keys.map(function(k){
    var d = groups[k];
    var share = total > 0 ? d.amount / total * 100 : 0;
    return '<div class="fuel-row">' +
      '<span class="swatch" style="background:' + d.color + '"></span>' +
      '<span class="fuel-name">' + FL.esc(d.label) + ' <span class="fuel-meta">· ' + d.count + " " + FL.plural(d.count, "запись", "записи", "записей") + '</span></span>' +
      '<span class="fuel-share">' + FL.fmt(share, 0) + "%</span>" +
      '<div class="track"><i style="width:' + Math.max(2, share).toFixed(1) + "%;background:" + d.color + '"></i></div>' +
      '<span class="fuel-meta">' + (totalFmt ? totalFmt(d.amount) : FL.fmt(d.amount, 0) + " ₽") + "</span>" +
      "</div>";
  }).join("");
}

FL.toast = function(text){
  var host = FL.el("toast");
  if(!host){ return; }
  host.textContent = text;
  host.classList.add("show");
  clearTimeout(FL.toast.timer);
  FL.toast.timer = setTimeout(function(){ host.classList.remove("show"); }, 2800);
};

FL.openDialog = function(d){
  if(!d){ return; }
  if(typeof d.showModal === "function"){ d.showModal(); }
  else{ d.setAttribute("open", ""); }
};

FL.closeDialog = function(d){
  if(!d){ return; }
  if(typeof d.close === "function"){ d.close(); }
  else{ d.removeAttribute("open"); }
};

/* Откат копирования для старых WebView: execCommand по скрытому textarea. */
function copyLegacy(text, okText){
  var ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  var ok = false;
  try{ ok = document.execCommand("copy"); }catch(err){}
  document.body.removeChild(ta);
  if(ok){ FL.toast(okText || "Скопировано"); return true; }
  FL.toast("Не удалось скопировать — выделите текст вручную");
  return false;
}

FL.copyText = function(text, okText){
  function done(){ FL.toast(okText || "Скопировано"); }
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(done, function(){ copyLegacy(text, okText); });
  }else{
    copyLegacy(text, okText);
  }
};
function shareText(title, text){
  if(window.AndroidFiles && typeof window.AndroidFiles.shareText === "function"){
    try{ window.AndroidFiles.shareText(title, text); return; }catch(err){}
  }
  if(navigator.share){
    navigator.share({title: title, text: text}).catch(function(){ });
    return;
  }
  copyLegacy(text);
  FL.toast("Системный обмен недоступен — лог скопирован");
}

/* mailto ограничен длиной URL в WebView/почтовом клиенте: тело режем ДО
   кодирования, иначе обрезается percent-последовательность и письмо ломается. */
function mailtoHref(to, subject, text){
  var head = "mailto:" + encodeURIComponent(to) + "?subject=" + encodeURIComponent(subject) + "&body=";
  var body = String(text == null ? "" : text);
  var enc = encodeURIComponent(body);
  var room = Math.max(0, 1900 - head.length);
  if(enc.length > room){
    var keep = Math.floor(body.length * room / enc.length);
    enc = encodeURIComponent(body.slice(0, keep)) + encodeURIComponent("…");
  }
  return head + enc;
}

function emailText(to, subject, text){
  if(window.AndroidFiles && typeof window.AndroidFiles.emailText === "function"){
    try{ window.AndroidFiles.emailText(to, subject, text); return true; }catch(err){}
  }
  try{
    window.location.href = mailtoHref(to, subject, text);
    return true;
  }catch(err){}
  return false;
}

function systemIsNight(){
  try{
    if(window.AndroidTheme && typeof window.AndroidTheme.isNight === "function"){
      return !!window.AndroidTheme.isNight();
    }
  }catch(err){}
  try{
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }catch(err){}
  return false;
}

function applyTheme(mode){
  var root = document.documentElement;
  var actual = mode;
  if(mode !== "dark" && mode !== "light"){
    actual = systemIsNight() ? "dark" : "light";
  }
  root.setAttribute("data-theme", actual);
  FL.themeMode = mode;
  FL.themeActual = actual;
  FL.lsSet("fuel-log.theme", mode);
  FL.lsSet("fuel-log.themeActual", actual);
  var sel = FL.el("themeSelect");
  if(sel) sel.value = mode;
  FL.log && FL.log("I", "theme: mode=" + mode + " actual=" + actual +
    " system=" + (systemIsNight() ? "dark" : "light"));
}

// Вызывается из Java при onConfigurationChanged
FL.applyThemeFromSystem = function(){
  var mode = FL.themeMode || "auto";
  if(mode === "dark" || mode === "light") return;
  applyTheme("auto");
};

function initTheme(){
  var saved = FL.lsGet("fuel-log.theme", "");
  applyTheme(saved === "dark" || saved === "light" ? saved : "auto");
  if(!initTheme.bound && window.matchMedia){
    try{
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var onChange = function(){ FL.applyThemeFromSystem(); };
      if(mq.addEventListener) mq.addEventListener("change", onChange);
      else if(mq.addListener) mq.addListener(onChange);
      initTheme.bound = true;
    }catch(err){}
  }
}

/* Стиль главного экрана (2.0.1): хранится только в localStorage fuel-log.style */
function initStyle(){
  var saved = FL.lsGet("fuel-log.style", "");
  var cur = FL.DEFAULT_STYLE || "classic";
  if(FL.STYLES){
    for(var i = 0; i < FL.STYLES.length; i++){
      if(FL.STYLES[i].id === saved){ cur = saved; break; }
    }
  }
  FL.styleMode = cur;
}
