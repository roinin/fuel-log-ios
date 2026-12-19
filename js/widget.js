/* widget.js — снимок для виджетов рабочего стола.
   Виджет только читает: здесь нет commit(), saveState() и записи в хранилище. */
"use strict";

window.FL = window.FL || {};

FL.widget = (function(){
  var ready = false;
  var lastJson = "";

  function bridge(){
    return (window.AndroidWidget && typeof window.AndroidWidget.pushState === "function")
      ? window.AndroidWidget : null;
  }

  function realCount(){
    var list = (FL.store && FL.store.activeList) ? FL.store.activeList() : [];
    var n = 0;
    for(var i = 0; i < list.length; i++) if(!list[i].demo) n++;
    return n;
  }

  function unitShort(label){ return FL.fuelUnit(label) + "/100"; }

  function clampPct(v){
    v = Math.round(v || 0);
    return v < 0 ? 0 : (v > 100 ? 100 : v);
  }

  function deltaText(f){
    if(!f) return "";
    if(f.delta === null || f.delta === undefined){
      return (f.ff && f.ff.length) ? "первый замер" : "";
    }
    return (f.delta <= 0 ? "▼ " : "▲ ") + FL.fmt(Math.abs(f.delta), 2);
  }

  function deltaDir(f){
    if(!f || f.delta === null || f.delta === undefined) return 0;
    return f.delta > 0 ? 1 : -1;
  }

  function tankText(label, pct){
    return FL.tankPlace(label) + " " + Math.round(pct) + "%";
  }

  function rangeText(range){
    if(range === null || range === undefined || !isFinite(range)) return "";
    return "~" + FL.fmt(Math.round(range / 10) * 10) + " км";
  }

  function trendValues(a){
    var out = [], ff = (a && a.featured && a.featured.ff) || [];
    for(var i = 0; i < ff.length; i++){
      var s = ff[i];
      if(s && !s.incomplete && s.l100 !== null && isFinite(s.l100)){
        out.push(Math.round(s.l100 * 100) / 100);
      }
    }
    return out.slice(-8);
  }

  function fuelRow(a, label){
    var list = (a && a.byFuel) || [];
    for(var i = 0; i < list.length; i++) if(list[i].label === label) return list[i];
    return null;
  }

  /* Только собственные метки справочника: иначе строка вида "toString" или
     "__proto__" из внешнего deep link прошла бы проверку по прототипу. */
  function knownFuel(label){
    return !!(label && FL.FUEL_COLORS &&
      Object.prototype.hasOwnProperty.call(FL.FUEL_COLORS, label));
  }

  function build(){
    var a = FL.analyze.analyze();
    var est = FL.analyze.tankEstimate ? FL.analyze.tankEstimate(a) : null;
    var v = FL.vehicle || {};
    var f = a.featured || null;
    var real = realCount() > 0;
    var label = f ? f.label : (v.fuel || "АИ-95");
    var avg = (f && f.avg !== null) ? f.avg : null;
    var tr = real ? trendValues(a) : [];
    var top = 0, i;
    for(i = 0; i < tr.length; i++) if(tr[i] > top) top = tr[i];
    if(real && avg !== null && avg > top) top = avg;
    var gaugeMax = Math.max(4, Math.ceil((top + 2) / 2) * 2);
    var cap2 = est && est.cap2 > 0;

    var primary = {
      label: label,
      color: knownFuel(label) ? FL.FUEL_COLORS[label] : "",
      avgText: real && avg !== null ? FL.fmt(avg, 2) : "—",
      unitText: real ? unitShort(label) : "",
      deltaText: real ? deltaText(f) : "",
      deltaDir: real ? deltaDir(f) : 0,
      pct: est ? clampPct(est.pct) : 0,
      tankText: real && est ? tankText(label, est.pct) : "",
      rangeText: real && est ? rangeText(est.range) : "",
      gaugeValue: real && avg !== null ? avg : 0,
      gaugeMax: gaugeMax
    };

    var second = null;
    if(v.fuel2 && real){
      var row = fuelRow(a, v.fuel2);
      var sAvg = (row && row.avg !== null) ? row.avg : null;
      second = {
        label: v.fuel2,
        color: knownFuel(v.fuel2) ? FL.FUEL_COLORS[v.fuel2] : "",
        avgText: sAvg !== null ? FL.fmt(sAvg, 2) : "—",
        unitText: unitShort(v.fuel2),
        pct: cap2 ? clampPct(est.pct2) : 0,
        tankText: cap2 ? tankText(v.fuel2, est.pct2) : "",
        rangeText: cap2 ? rangeText(est.range2) : ""
      };
    }

    return {v: 1, hasData: real, primary: primary, second: second, trend: tr};
  }

  function push(force){
    var b = bridge();
    if(!b) return false;
    var json;
    try{ json = JSON.stringify(build()); }
    catch(e){ FL.err("WIDGET_SNAPSHOT", "build", e); return false; }
    if(!force && json === lastJson) return true;
    try{
      b.pushState(json);
      lastJson = json;
      FL.log && FL.log("I", "widget: push " + json.length + "B");
      return true;
    }catch(e){
      FL.err("WIDGET_PUSH", "pushState", e);
      return false;
    }
  }

  function openAction(act){
    var parts = String(act).split("|");
    if(parts[0] === "voice"){
      FL.log && FL.log("I", "widget: voice");
      FL.voice.startVoice();
      return true;
    }
    if(parts[0] === "add"){
      var fuel = parts.length > 1 ? parts[1] : "";
      var prefill = {};
      if(fuel && FL.vehicle && fuel === FL.vehicle.fuel2){
        prefill.focusSecond = true;
      }else if(knownFuel(fuel)){
        prefill.fuel = fuel;
      }
      FL.log && FL.log("I", "widget: add fuel=" + (fuel || "-"));
      FL.openWizard(prefill);
      return true;
    }
    return false;
  }

  /* Действие забирается один раз; если открыт диалог — ждём его закрытия,
     чтобы мастер не лёг поверх онбординга или настроек. */
  function consume(){
    if(!ready) return false;
    var b = window.AndroidWidget;
    if(!b || typeof b.takeAction !== "function") return false;
    var act = "";
    try{ act = b.takeAction() || ""; }catch(e){ act = ""; }
    if(!act) return false;
    /* Мастер уже открыт — не сбрасываем введённые значения повторным тапом. */
    var sheet = FL.el("sheetWrap");
    if(sheet && !sheet.hidden){
      FL.log && FL.log("I", "widget: ignored, wizard already open");
      return true;
    }
    if(document.querySelector("dialog[open]")){
      FL.whenDialogsFree(function(){ openAction(act); }, 250);
    }else{
      openAction(act);
    }
    return true;
  }

  function markReady(){ ready = true; }

  window.__flWidgetAction = function(){
    try{ consume(); }catch(e){ FL.err("WIDGET_ACTION", "consume", e); }
  };

  return {build: build, push: push, consume: consume, markReady: markReady};
})();
