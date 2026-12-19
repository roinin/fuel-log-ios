/* sw.js — офлайн-кэш веб-сборки «Топливо».
   Шаблон: build_pwa.py подставляет номер сборки и список файлов.
   Номер сборки меняется при любом изменении файлов, поэтому телефон
   в сети скачивает новую версию сам. Данные журнала здесь не хранятся —
   они лежат в IndexedDB/localStorage, кэш содержит только файлы приложения. */
"use strict";

var BUILD = "2.3.5-069003ed30";
var CACHE = "fuel-log-" + BUILD;
var FILES = ["./", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "manifest.webmanifest"];

self.addEventListener("install", function(ev){
  ev.waitUntil(
    caches.open(CACHE).then(function(cache){
      /* cache: "no-cache" — сверить с сервером, чтобы не сохранить старый файл,
         но не скачивать заново то, что только что загрузила страница. */
      return cache.addAll(FILES.map(function(f){ return new Request(f, {cache: "no-cache"}); }));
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
    /* Любой переход внутри приложения — это страница приложения из кэша. */
    ev.respondWith(
      caches.match("./", {cacheName: CACHE}).then(function(hit){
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
