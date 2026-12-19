/* update.js (веб-сборка) — обновление через service worker.
   APK здесь не скачивается: новая версия файлов приходит с сайта сама,
   когда телефон в сети, и открывается при следующем запуске приложения. */
"use strict";

window.FL = window.FL || {};

function checkUpdate(){
  if(!("serviceWorker" in navigator) || !FL.swReg){
    FL.toast("Обновления загружаются автоматически при открытии приложения в сети");
    return;
  }
  if(navigator.onLine === false){
    FL.toast("Нет интернета — проверьте обновление позже");
    return;
  }
  var btn = FL.el("btnUpdate");
  if(btn) btn.disabled = true;
  var reg = FL.swReg;
  reg.update().then(function(){
    if(btn) btn.disabled = false;
    if(reg.installing || reg.waiting){
      FL.toast("Загружается новая версия — закройте и снова откройте приложение");
    }else{
      FL.toast("У вас последняя версия " + FL.APP_VERSION);
    }
  }).catch(function(err){
    if(btn) btn.disabled = false;
    FL.log && FL.log("E", "checkUpdate: " + err);
    FL.toast("Не удалось проверить обновление");
  });
}

function installUpdate(){}

function scheduleStartupUpdate(){}

FL.checkUpdate = checkUpdate;
