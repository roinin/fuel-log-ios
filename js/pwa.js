/* pwa.js — веб-сборка для iPhone и iPad (приложение на экране «Домой»).
   Подключается только в сборке pwa/build_pwa.py (docs/ios), в APK не попадает.
   Делает четыре вещи:
   1) регистрирует service worker — приложение открывается без интернета;
   2) просит у браузера постоянное хранилище, чтобы журнал не вычищался;
   3) сохраняет файлы (копия, CSV, Excel, картинка года) через меню «Поделиться» iOS;
   4) прячет то, что есть только в Android-приложении, и подсказывает,
      как добавить приложение на экран «Домой». */
"use strict";

window.FL = window.FL || {};

(function(){
  if(window.AndroidFiles) return; /* на всякий случай: в WebView Android ничего не меняем */

  FL.PWA_BUILD = true;

  var ua = navigator.userAgent || "";
  var isIOS = /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); /* iPadOS выдаёт себя за Mac */
  FL.isIOS = isIOS;
  FL.isStandalone = function(){
    return window.navigator.standalone === true ||
      !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  };

  function log(level, msg){ if(FL.log) FL.log(level, msg); }

  /* ---- 1. Service worker: кэш всех файлов приложения ---- */
  var secure = location.protocol === "https:" ||
    location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if("serviceWorker" in navigator && secure){
    window.addEventListener("load", function(){
      navigator.serviceWorker.register("sw.js").then(function(reg){
        FL.swReg = reg;
      }).catch(function(err){ log("E", "sw: register " + err); });
    });
    /* Новая версия ставится в фоне; страница со старыми файлами работает
       до перезапуска, чтобы не терять незаконченный ввод. */
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", function(){
      if(!hadController){ hadController = true; return; }
      FL.toast && FL.toast("Загружена новая версия — она откроется при следующем запуске");
    });
  }

  /* ---- 2. Постоянное хранилище ---- */
  try{
    if(navigator.storage && navigator.storage.persist){
      navigator.storage.persisted().then(function(p){
        return p ? true : navigator.storage.persist();
      }).then(function(ok){ log("I", "storage persist: " + ok); }).catch(function(){});
    }
  }catch(e){}

  /* ---- 3. Сохранение файлов через «Поделиться» ----
     На iPhone ссылка download открывает файл на весь экран, а в режиме
     «экран Домой» из этого просмотра трудно вернуться. Меню «Поделиться»
     даёт «Сохранить в Файлы», iCloud Drive, Яндекс Диск, почту и мессенджеры.
     Возвращает true, если меню открыто; false — пусть работает обычное скачивание. */
  function b64ToBytes(b64){
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for(var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  FL.pwaSave = function(name, content, mime, isBase64){
    if(!isIOS || !navigator.share || !navigator.canShare || !window.File) return false;
    var file;
    try{
      file = new File([isBase64 ? b64ToBytes(content) : content], name, {type: mime || "application/octet-stream"});
      if(!navigator.canShare({files: [file]})) return false;
    }catch(e){ return false; }
    navigator.share({files: [file]}).then(function(){
      log("I", "share: " + name);
    }).catch(function(err){
      if(err && err.name === "AbortError") return; /* пользователь закрыл меню */
      log("E", "share: " + err);
      FL.toast && FL.toast("Не удалось открыть меню «Поделиться»");
    });
    return true;
  };

  /* ---- PDF-отчёт: печать из самой страницы ----
     window.open в режиме «экран Домой» ненадёжен, а печать из фрейма на iOS
     выводит страницу-владельца. Поэтому отчёт кладётся в эту же страницу
     (Shadow DOM — стили не смешиваются) и виден только на печати, см. pwa.css. */
  FL.pwaPrint = function(html){
    if(!isIOS || typeof window.print !== "function") return false;
    try{
      var doc = new DOMParser().parseFromString(html, "text/html");
      var css = [].map.call(doc.querySelectorAll("style"), function(s){ return s.textContent; }).join("\n");
      var old = document.getElementById("pwaPrint");
      if(old) old.remove();
      var host = document.createElement("div");
      host.id = "pwaPrint";
      var root = host.attachShadow({mode: "open"});
      var style = document.createElement("style");
      style.textContent = css.replace(/(^|[},\s])body(?=\s*[{,])/g, "$1.report-body");
      var body = document.createElement("div");
      body.className = "report-body";
      while(doc.body.firstChild) body.appendChild(doc.body.firstChild);
      root.appendChild(style);
      root.appendChild(body);
      document.body.appendChild(host);
      window.print();
      return true;
    }catch(err){
      log("E", "print: " + err);
      return false;
    }
  };

  /* ---- 4. Интерфейс ---- */
  function hideRow(id, wrapperSel){
    var el = document.getElementById(id);
    if(!el) return;
    var box = wrapperSel ? el.closest(wrapperSel) : el;
    (box || el).hidden = true;
    (box || el).style.display = "none";
  }
  function setText(id, main, small){
    var el = document.getElementById(id);
    if(!el) return;
    var m = el.querySelector(".set-action-main");
    if(!m) return;
    m.textContent = main;
    if(small){
      var s = document.createElement("small");
      s.textContent = small;
      m.appendChild(s);
    }
  }

  function adaptUi(){
    document.documentElement.classList.add("pwa");
    if(isIOS) document.documentElement.classList.add("ios");

    /* Автокопия в Downloads и «Сохранить копию сейчас» — только Android. */
    hideRow("autoBackupToggle", ".set-toggle");
    hideRow("autoBackupNote");
    hideRow("btnBackupNow");
    /* «Копия в облако» и «Поделиться в облако» на iPhone — одно и то же меню. */
    hideRow("btnCloudShare");
    setText("btnCloudBackup", "Сохранить резервную копию", "«Файлы», iCloud Drive, Яндекс Диск и др.");
    setText("btnCloudRestore", "Восстановить из резервной копии", "Выбрать файл .json в «Файлах»");
    /* Лог телефона пишет только Android-мост. */
    hideRow("btnShowLog");

    /* Уведомления по расписанию веб-приложению на iOS недоступны. */
    hideRow("notifyToggle", ".set-toggle");
    var nn = document.getElementById("notifyNote");
    if(nn) nn.textContent = "В версии для iPhone уведомлений нет: ближайшие сроки видны на главном экране и в разделе «Сроки».";

    var pdf = document.getElementById("btnPdf");
    var pdfSmall = pdf && pdf.querySelector("small");
    if(pdfSmall && isIOS) pdfSmall.textContent = "Печать → «Поделиться» → «Сохранить в Файлы»";

    var note = document.querySelector("#dataBackupDialog .dialog-note");
    if(note) note.textContent = "Экспорт охватывает весь автопарк; первая колонка — «автомобиль». Файл сохраняется туда, куда вы выберете в меню «Поделиться»: приложение не имеет доступа к вашим аккаунтам и не использует свои серверы.";

    showInstallHint();
  }

  /* Подсказка в Safari: данные вкладки Safari и приложения на экране «Домой»
     хранятся раздельно, поэтому важно сразу перейти в приложение. */
  function showInstallHint(){
    if(!isIOS || FL.isStandalone()) return;
    try{ if(sessionStorage.getItem("fuel-log.pwaHint") === "0") return; }catch(e){}
    var bar = document.createElement("div");
    bar.className = "pwa-hint";
    bar.setAttribute("role", "note");
    bar.innerHTML =
      '<div class="pwa-hint-text"><b>Установите на iPhone:</b> нажмите «Поделиться» ' +
      '<span class="pwa-share" aria-label="значок Поделиться">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>' +
      '</span> → «На экран „Домой“». Записи, сделанные в Safari, в приложение не переносятся — вводите данные уже в нём.</div>' +
      '<button type="button" class="pwa-hint-close" aria-label="Скрыть подсказку">×</button>';
    bar.querySelector("button").addEventListener("click", function(){
      bar.remove();
      try{ sessionStorage.setItem("fuel-log.pwaHint", "0"); }catch(e){}
    });
    document.body.insertBefore(bar, document.body.firstChild);
  }

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", adaptUi);
  else adaptUi();
})();
