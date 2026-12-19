/* settings.js — настройки, «Что нового», политика конфиденциальности, поддержка автора */
"use strict";

window.FL = window.FL || {};

function renderLogMeta(){
  var host = FL.el("logMeta");
  if(!host) return;
  if(!(window.AndroidFiles && typeof window.AndroidFiles.getLog === "function")){
    host.textContent = "";
    return;
  }
  var t = "";
  try{ t = window.AndroidFiles.getLog() || ""; }catch(err){}
  t = t.trim();
  if(!t){
    host.textContent = "пусто";
    return;
  }
  var lines = t.split(/\r?\n/).length;
  var bytes = t.length;
  try{ bytes = new Blob([t]).size; }catch(err){}
  var size = bytes < 1024 ? bytes + " Б" : FL.fmt(bytes / 1024, 1) + " КБ";
  var cap = FL.SYSTEM.LOG_MAX_BYTES ? " из " + FL.fmt(FL.SYSTEM.LOG_MAX_BYTES / 1024, 0) + " КБ" : "";
  host.textContent = lines + " " + FL.plural(lines, "строка", "строки", "строк") + " · " + size + cap;
}

function openSettings(){
  FL.log && FL.log("I", "screen: settings");
  FL.el("appVersion").textContent = FL.APP_VERSION;
  renderLogMeta();
  initTheme();
  renderStyleSelect();
  FL.el("autoBackupToggle").checked = FL.lsGet("fuel-log.autoBackup", "") === "1";
  FL.el("btnBackupNow").disabled = !FL.report.canAutoBackup();
  var nt = FL.el("notifyToggle");
  if(nt){
    var hasNotify = window.AndroidNotify && typeof window.AndroidNotify.isEnabled === "function";
    nt.disabled = !hasNotify;
    nt.checked = hasNotify ? (function(){
      try { return !!window.AndroidNotify.isEnabled(); } catch(e){ return false; }
    })() : false;
  }
  var groups = FL.CHANGELOG || [];
  if(FL.STORE_BUILD){
    groups = groups.filter(function(g){ return FL.report.compareVersions(g.version, "2.0.0") >= 0; });
  }
  FL.el("changelog").innerHTML = groups.map(function(g, i){
    var open = i === 0 ? " open" : "";
    return '<li class="changelog-group' + open + '" id="clg-' + i + '">' +
      '<button type="button" class="changelog-group-title" aria-expanded="' + (i === 0 ? "true" : "false") + '" data-clg="' + i + '">' +
      '<span class="changelog-toggle">' + (i === 0 ? "−" : "+") + "</span>" +
      'Версия ' + FL.esc(g.version) +
      (g.date ? ' <span class="changelog-date">' + FL.esc(g.date) + "</span>" : "") +
      "</button>" +
      '<ul class="changelog-body">' + (g.items || []).map(function(x){ return "<li>" + FL.esc(x) + "</li>"; }).join("") + "</ul>" +
      "</li>";
  }).join("");
  FL.toggleChangelog = function(i){
    var g = FL.el("clg-" + i);
    if(!g) return;
    var open = g.classList.contains("open");
    var t = g.querySelector(".changelog-group-title");
    var s = g.querySelector(".changelog-toggle");
    if(open){
      g.classList.remove("open");
      if(s) s.textContent = "+";
      if(t) t.setAttribute("aria-expanded", "false");
    }else{
      g.classList.add("open");
      if(s) s.textContent = "−";
      if(t) t.setAttribute("aria-expanded", "true");
    }
  };
  FL.el("settingsScreen").hidden = false;
}

function renderStyleSelect(){
  var sel = FL.el("styleSelect");
  if(!sel) return;
  var cur = FL.styleMode || FL.DEFAULT_STYLE || "classic";
  sel.innerHTML = (FL.STYLES || []).map(function(s){
    return '<option value="' + FL.esc(s.id) + '"' + (s.id === cur ? " selected" : "") + ">" +
      FL.esc(s.name) + "</option>";
  }).join("");
  renderStyleDesc();
}

function renderStyleDesc(){
  var host = FL.el("styleDesc");
  if(!host) return;
  var cur = FL.styleMode || FL.DEFAULT_STYLE || "classic";
  var item = null;
  (FL.STYLES || []).forEach(function(s){ if(s.id === cur) item = s; });
  host.textContent = (item && item.desc ? item.desc + ". " : "") +
    "Применяется сразу; данные журнала не меняются.";
}

function closeSettingsSheets(){
  ["dataBackupDialog", "dataImportDialog", "changelogDialog"].forEach(function(id){
    var d = FL.el(id);
    if(d) FL.closeDialog(d);
  });
}

function closeSettings(){
  closeSettingsSheets();
  FL.el("settingsScreen").hidden = true;
}

function openPrivacy(){
  FL.log && FL.log("I", "screen: privacy");
  FL.openDialog(FL.el("privacyDialog"));
}

/* ---- Поддержка автора: СБП в приложении, остальные способы — на странице проекта ---- */
function openDonate(){
  FL.log && FL.log("I", "screen: donate");
  var d = FL.el("donateDialog");
  FL.openDialog(d);
  if(d && typeof d.focus === "function"){ try{ d.focus(); }catch(err){} }
}
function closeDonate(){ FL.closeDialog(FL.el("donateDialog")); }
function openDonateUrl(url){
  if(!url){ FL.toast("Ссылка на перевод не настроена"); return; }
  if(window.AndroidFiles && typeof window.AndroidFiles.openUrl === "function"){
    try{ window.AndroidFiles.openUrl(url); return; }catch(err){}
  }
  try{ window.open(url, "_blank"); }catch(err){}
}
function openDonatePay(){
  var url = (FL.DONATE && (FL.DONATE.payUrl || FL.DONATE.sbp)) || "";
  if(!url){ FL.toast("Способы перевода пока не настроены"); return; }
  openDonateUrl(url);
}
