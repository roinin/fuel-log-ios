/* sw.js — офлайн-кэш веб-сборки «Топливо».
   Шаблон: build_pwa.py подставляет номер сборки и список файлов.
   Номер сборки меняется при любом изменении файлов, поэтому телефон
   в сети скачивает новую версию сам. Данные журнала здесь не хранятся —
   они лежат в IndexedDB/localStorage, кэш содержит только файлы приложения. */
"use strict";

var BUILD = "2.3.5-83593410b0";
var CACHE = "fuel-log-" + BUILD;
var FILES = ["./", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "index.html", "js/analyze.js", "js/app.js", "js/charts.js", "js/config.js", "js/core.js", "js/dashboard.js", "js/entries.js", "js/events.js", "js/import.js", "js/main.js", "js/notify.js", "js/parse.js", "js/pwa.js", "js/report.js", "js/saf.js", "js/screens.js", "js/settings.js", "js/store-pwa.js", "js/store.js", "js/styles.js", "js/ui.js", "js/update.js", "js/voice.js", "js/widget.js", "js/wizard.js", "js/year.js", "manifest.webmanifest", "pwa.css", "styles.css"];

self.addEventListener("install", function(ev){
  ev.waitUntil(
    caches.open(CACHE).then(function(cache){
      /* cache: "reload" — мимо HTTP-кэша, чтобы не сохранить старый файл. */
      return cache.addAll(FILES.map(function(f){ return new Request(f, {cache: "reload"}); }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(ev){
  ev.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){
        if(k.indexOf("fuel-log-") === 0 && k !== CACHE) return caches.delete(k);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(ev){
  var req = ev.request;
  if(req.method !== "GET") return;
  var url = new URL(req.url);
  if(url.origin !== self.location.origin) return; /* внешние адреса не трогаем */

  if(req.mode === "navigate"){
    /* Любой переход внутри приложения — это index.html из кэша. */
    ev.respondWith(
      caches.match("index.html", {cacheName: CACHE}).then(function(hit){
        return hit || fetch(req);
      })
    );
    return;
  }
  ev.respondWith(
    caches.match(req, {cacheName: CACHE, ignoreSearch: true}).then(function(hit){
      return hit || fetch(req);
    })
  );
});
