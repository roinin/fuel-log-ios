/* main.js — запуск приложения */
"use strict";

window.FL = window.FL || {};

(function(){
  var bridge = function(){ return window.AndroidFiles && typeof window.AndroidFiles.log === "function" ? window.AndroidFiles : null; };
  function cap(msg){
    try{ return String(msg).slice(0, 1000); }catch(e){ return "?"; }
  }
  function send(level, msg){
    var b = bridge();
    if(b){ try{ b.log(level, cap(msg)); }catch(e){} }
  }
  if(window.console){
    ["log","info","warn","error"].forEach(function(m){
      var orig = console[m];
      if(!orig) return;
      console[m] = function(){
        try{ send(m === "error" || m === "warn" ? m.toUpperCase() : "I", Array.prototype.join.call(arguments, " ")); }catch(e){}
        try{ orig.apply(console, arguments); }catch(e){}
      };
    });
  }
  window.addEventListener("error", function(ev){
    send("E", "uncaught: " + (ev && ev.message ? ev.message : "?"));
  });
  window.addEventListener("unhandledrejection", function(ev){
    send("E", "unhandledrejection: " + (ev && ev.reason ? ev.reason : "?"));
  });
  FL.log = function(level, msg){ send(level, msg); };
})();

function init(){
  FL.tableQuery = "";
  var searchEl = document.getElementById("tableSearch");
  if(searchEl) searchEl.value = "";
  FL.bindEvents();
  FL.initTheme && FL.initTheme();
  FL.initStyle && FL.initStyle();
  FL.store.loadState().then(function(){
    FL.renderAll();
    FL.maybeOnboard && FL.maybeOnboard();
    if(FL.widget){
      FL.widget.push(true);
      FL.widget.markReady();
      FL.widget.consume();
    }
    if(FL.notify){
      FL.notify.consume();
      FL.notify.sync();
    }
    FL.scheduleStartupUpdate && FL.scheduleStartupUpdate();
  });
}

FL.init = init;
document.addEventListener("DOMContentLoaded", init);