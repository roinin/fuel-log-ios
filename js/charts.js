/* charts.js — SVG-графики: линейный, столбчатый, спидометр расхода */
"use strict";

window.FL = window.FL || {};

function r1(v){ return Math.round(v * 10) / 10; }
function niceTicks(min, max, count){
  if(!isFinite(min) || !isFinite(max)){ min = 0; max = 1; }
  if(min === max){ max = max + 1; min = min - 1; }
  var span = max - min, raw = span / count;
  var mag = Math.pow(10, Math.floor(Math.log10(raw)));
  var norm = raw / mag;
  var step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  var start = Math.floor(min / step) * step;
  var end = Math.ceil(max / step) * step;
  var out = [];
  for(var v = start; v <= end + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}
function linePath(p){
  if(!p.length) return "";
  if(p.length === 1) return "M" + r1(p[0][0]) + " " + r1(p[0][1]);
  var d = "M" + r1(p[0][0]) + " " + r1(p[0][1]);
  for(var i = 0; i < p.length - 1; i++){
    var p0 = p[i-1] || p[i], p1 = p[i], p2 = p[i+1], p3 = p[i+2] || p2;
    var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    var c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += " C" + r1(c1x) + " " + r1(c1y) + " " + r1(c2x) + " " + r1(c2y) + " " + r1(p2[0]) + " " + r1(p2[1]);
  }
  return d;
}
function renderLine(host, pts, o){
  o = o || {};
  var w = Math.max(host.clientWidth || 640, 240);
  var h = o.height || 264;
  if(!pts.length){
    host.innerHTML = '<div class="chart-empty">' + (o.empty || "Пока нет данных для графика") + "</div>";
    return;
  }
  var pad = {l:46, r:18, t:18, b:32};
  var iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  var vals = pts.map(function(p){ return p.y; });
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  if(o.zero) lo = 0;
  var ticks = niceTicks(lo, hi, 4);
  lo = ticks[0]; hi = ticks[ticks.length - 1];
  var X = function(i){ return pts.length === 1 ? pad.l + iw / 2 : pad.l + iw * i / (pts.length - 1); };
  var Y = function(v){ return pad.t + ih - (v - lo) / (hi - lo) * ih; };

  var g = "";
  ticks.forEach(function(t){
    var y = r1(Y(t));
    g += '<line class="grid" x1="' + pad.l + '" y1="' + y + '" x2="' + (w - pad.r) + '" y2="' + y + '"/>';
    g += '<text class="axis" x="' + (pad.l - 10) + '" y="' + (y + 4) + '" text-anchor="end">' + (o.fmtY ? o.fmtY(t) : t) + "</text>";
  });

  var xy = pts.map(function(p, i){ return [X(i), Y(p.y)]; });
  var d = linePath(xy);
  var base = pad.t + ih;
  var area = d + " L" + r1(xy[xy.length-1][0]) + " " + base + " L" + r1(xy[0][0]) + " " + base + " Z";
  var gid = "grad" + (host.id || "c") + Math.round(w);

  var s = '<svg viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + FL.esc(o.label || "График") + '">';
  s += '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">';
  s += '<stop offset="0%" stop-color="' + (o.color || "#146c4a") + '" stop-opacity=".26"/>';
  s += '<stop offset="100%" stop-color="' + (o.color || "#146c4a") + '" stop-opacity="0"/>';
  s += "</linearGradient></defs>";
  s += g;
  s += '<path d="' + area + '" fill="url(#' + gid + ')"/>';
  s += '<path d="' + d + '" fill="none" stroke="' + (o.color || "#146c4a") + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';

  if(o.avg !== null && o.avg !== undefined && isFinite(o.avg)){
    var ay = r1(Y(o.avg));
    var avgText = o.fmtAvg || (o.fmtY ? o.fmtY(o.avg) : FL.fmt(o.avg, 2));
    s += '<line x1="' + pad.l + '" y1="' + ay + '" x2="' + (w - pad.r) + '" y2="' + ay + '" stroke="var(--amber)" stroke-width="1.4" stroke-dasharray="5 5" opacity=".75"/>';
    s += '<text class="val" x="' + (w - pad.r) + '" y="' + (ay - 7) + '" text-anchor="end" fill="var(--amber)" stroke="var(--surface)" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round">средний ' + avgText + "</text>";
  }

  var maxLabels = Math.max(2, Math.floor(iw / 62));
  var stepL = Math.max(1, Math.ceil(pts.length / maxLabels));
  pts.forEach(function(p, i){
    var showLabel = (i % stepL === 0) || i === pts.length - 1;
    if(showLabel && i === pts.length - 1 && (pts.length - 1) % stepL !== 0 && (pts.length - 1) % stepL < stepL * 0.55){
      showLabel = true;
    }
    if(showLabel){
      s += '<text class="xl" x="' + r1(X(i)) + '" y="' + (h - 10) + '" text-anchor="' + (i === 0 ? "start" : i === pts.length-1 ? "end" : "middle") + '">' + FL.esc(p.label) + "</text>";
    }
    var cx = r1(X(i)), cy = r1(Y(p.y));
    s += '<g><circle cx="' + cx + '" cy="' + cy + '" r="8" fill="transparent"/>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="3.2" fill="#fcfdf9" stroke="' + (o.color || "#146c4a") + '" stroke-width="2"/>';
    if(p.tip) s += "<title>" + FL.esc(p.tip) + "</title>";
    s += "</g>";
  });
  s += "</svg>";
  host.innerHTML = s;
}
function renderBars(host, items, o){
  o = o || {};
  var w = Math.max(host.clientWidth || 400, 240);
  var h = o.height || 196;
  if(!items.length){
    host.innerHTML = '<div class="chart-empty">Нет данных</div>';
    return;
  }
  var pad = {l:46, r:14, t:16, b:30};
  var iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  var max = Math.max.apply(null, items.map(function(i){ return i.value; })) || 1;
  var ticks = niceTicks(0, max, 3);
  var top = ticks[ticks.length - 1];
  var Y = function(v){ return pad.t + ih - v / top * ih; };
  var slot = iw / items.length;
  var bw = Math.min(52, slot * 0.56);
  var s = '<svg viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + FL.esc(o.label || "Столбчатый график") + '">';
  ticks.forEach(function(t){
    var y = r1(Y(t));
    if(t > 0) s += '<line class="grid" x1="' + pad.l + '" y1="' + y + '" x2="' + (w - pad.r) + '" y2="' + y + '"/>';
    s += '<text class="axis" x="' + (pad.l - 9) + '" y="' + (y + 4) + '" text-anchor="end">' + (o.fmtY ? o.fmtY(t) : t) + "</text>";
  });
  items.forEach(function(it, i){
    var x = pad.l + slot * i + (slot - bw) / 2;
    var y = Y(it.value);
    var hh = Math.max(2, pad.t + ih - y);
    s += '<g><rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(bw) + '" height="' + r1(hh) + '" rx="4" fill="' + (o.color || "#146c4a") + '" opacity=".82"/>';
    if(it.tip) s += "<title>" + FL.esc(it.tip) + "</title>";
    s += "</g>";
    s += '<text class="xl" x="' + r1(x + bw/2) + '" y="' + (h - 10) + '" text-anchor="middle">' + FL.esc(it.label) + "</text>";
    if(items.length <= 8){
      s += '<text class="val" x="' + r1(x + bw/2) + '" y="' + r1(y - 6) + '" text-anchor="middle">' + (o.fmtVal ? o.fmtVal(it.value) : FL.fmt(it.value)) + "</text>";
    }
  });
  s += "</svg>";
  host.innerHTML = s;
}
function bindGaugeClick(host){
  if(host._gaugeBound) return;
  host._gaugeBound = true;
  host.addEventListener("click", function(ev){
    if(ev && ev.preventDefault) ev.preventDefault();
    // убрать фокус, чтобы при тапе не появлялось выделение элемента
    if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if(FL.animateGauge) FL.animateGauge();
  });
}
/* ---- Спидометр расхода -----------------------------------------------------
   Скелет SVG (фоновая дуга, деления, подписи, центр) строится один раз.
   При обновлении данных двигаются только группы стрелок (transform) и
   цветные дуги (stroke-dashoffset) — innerHTML по кадрам не пересобирается,
   поэтому движение плавное и на слабых WebView.
   Шкала всегда начинается с 0, шаг делений 2, верхняя граница кратна 2 и
   растёт под максимальный расход с запасом в одно деление.
   Цвет стрелки и подписи — реальные цвета и названия вида топлива:
   renderGauge принимает {v, label, color}; числа поддерживаются для
   обратной совместимости (тогда цвета янтарь/синий). */
var GAUGE_W = 300, GAUGE_H = 172, GAUGE_CX = 150, GAUGE_CY = 148, GAUGE_R = 108;
var GAUGE_ARC = Math.PI * GAUGE_R;
var GAUGE_EASE = "cubic-bezier(.25,.6,.35,1)";

function gaugeVal(x){
  if(x === null || x === undefined) return null;
  if(typeof x === "number") return isFinite(x) ? x : null;
  return (typeof x.v === "number" && isFinite(x.v)) ? x.v : null;
}
function gaugeColor(x, fallback){
  return (x && typeof x === "object" && x.color) ? x.color : fallback;
}
function gaugeLabel(x){
  return (x && typeof x === "object" && x.label) ? x.label : "";
}
function gaugeScale(vals){
  var step = 2, max = step, refs = [];
  for(var i = 0; i < vals.length; i++){
    if(typeof vals[i] === "number" && isFinite(vals[i])) refs.push(vals[i]);
  }
  if(refs.length){
    max = Math.max(step, Math.ceil((Math.max.apply(null, refs) + step) / step) * step);
  }
  return {min: 0, max: max, step: step};
}
function gaugePoint(a, r){
  return [GAUGE_CX + r * Math.cos(a), GAUGE_CY + r * Math.sin(a)];
}
function gaugeArcPath(r){
  return "M" + (GAUGE_CX - r) + " " + GAUGE_CY + " A" + r + " " + r + " 0 0 1 " + (GAUGE_CX + r) + " " + GAUGE_CY;
}
function gaugeAria(primary, secondary){
  var v1 = gaugeVal(primary), v2 = gaugeVal(secondary);
  if(v1 === null) return "Расход ещё не рассчитан";
  var word = FL.isEnergy(gaugeLabel(primary)) ? "киловатт-часа" : "литра";
  var t = "Средний расход " + (gaugeLabel(primary) || "первого топлива") + " " + FL.fmt(v1, 1) + " " + word + " на 100 километров";
  if(v2 !== null) t += ", " + (gaugeLabel(secondary) || "второго топлива") + " " + FL.fmt(v2, 1);
  return t;
}
function gaugeNeedleMarkup(slot, color, len, width){
  return '<g class="needleg" id="gn' + slot + '" style="transform-origin:' + GAUGE_CX + "px " + GAUGE_CY +
    "px;transition:transform .6s " + GAUGE_EASE + '">' +
    '<line x1="' + GAUGE_CX + '" y1="' + GAUGE_CY + '" x2="' + (GAUGE_CX - len) + '" y2="' + GAUGE_CY +
    '" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round"/></g>';
}
function buildGauge(host, n1, n2, sc){
  var has2 = n2.v !== null;
  var R2 = GAUGE_R - 15;
  var s = '<svg viewBox="0 0 ' + GAUGE_W + " " + GAUGE_H + '" role="img" aria-label="' + FL.esc(gaugeAria(n1, n2)) + '">';
  s += '<path d="' + gaugeArcPath(GAUGE_R) + '" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="13" stroke-linecap="round"/>';
  if(has2){
    s += '<path d="' + gaugeArcPath(R2) + '" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="9" stroke-linecap="round"/>';
  }
  /* дуги растут от левого края: dashoffset = длина дуги - заполненная часть.
     Второй вид — по внутреннему радиусу, чтобы дуги не перекрывали друг друга. */
  s += '<path class="gauge-arc" id="ga1" d="' + gaugeArcPath(GAUGE_R) + '" fill="none" stroke="' + n1.color +
    '" stroke-width="13" stroke-linecap="round" style="stroke-dasharray:' + GAUGE_ARC + " " + GAUGE_ARC +
    ";stroke-dashoffset:" + GAUGE_ARC + ";transition:stroke-dashoffset .6s " + GAUGE_EASE + '"/>';
  s += '<path class="gauge-arc" id="ga2" d="' + gaugeArcPath(R2) + '" fill="none" stroke="' + n2.color +
    '" stroke-width="9" stroke-linecap="round" style="stroke-dasharray:' + (Math.PI * R2) + " " + (Math.PI * R2) +
    ";stroke-dashoffset:" + (Math.PI * R2) + ";transition:stroke-dashoffset .6s " + GAUGE_EASE + '"/>';
  s += gaugeNeedleMarkup(1, n1.color, GAUGE_R - 24, 3);
  s += gaugeNeedleMarkup(2, n2.color, GAUGE_R - 38, 2.2);
  s += '<circle id="ghub" cx="' + GAUGE_CX + '" cy="' + GAUGE_CY + '" r="5.5" fill="' + n1.color + '"/>';
  s += '<circle cx="' + GAUGE_CX + '" cy="' + GAUGE_CY + '" r="2" fill="#0f1410"/>';
  for(var v = sc.min; v <= sc.max + 1e-6; v += sc.step){
    var a = Math.PI + (v - sc.min) / (sc.max - sc.min) * Math.PI;
    var t1 = gaugePoint(a, GAUGE_R + 3), t2 = gaugePoint(a, GAUGE_R + 11), tl = gaugePoint(a, GAUGE_R + 25);
    s += '<line x1="' + r1(t1[0]) + '" y1="' + r1(t1[1]) + '" x2="' + r1(t2[0]) + '" y2="' + r1(t2[1]) + '" stroke="rgba(255,255,255,.24)" stroke-width="1.4"/>';
    s += '<text class="g-tick" x="' + r1(tl[0]) + '" y="' + r1(tl[1] + 3.5) + '" text-anchor="middle">' + v + "</text>";
  }
  s += "</svg>";
  host.innerHTML = s;
}
function setGaugeTransition(host, id, prop, on){
  var n = host.querySelector("#" + id);
  if(!n) return;
  n.style.transition = on ? prop + " .6s " + GAUGE_EASE : "none";
}
function setGaugeTransitions(host, on){
  setGaugeTransition(host, "gn1", "transform", on);
  setGaugeTransition(host, "gn2", "transform", on);
  setGaugeTransition(host, "ga1", "stroke-dashoffset", on);
  setGaugeTransition(host, "ga2", "stroke-dashoffset", on);
}
function flushGauge(host){
  if(!window.getComputedStyle) return;
  var ids = ["gn1", "ga1"];
  for(var i = 0; i < ids.length; i++){
    var n = host.querySelector("#" + ids[i]);
    if(n) window.getComputedStyle(n).transform;
  }
}
function setGaugeNeedle(host, slot, v, sc){
  var g = host.querySelector("#gn" + slot);
  var a = host.querySelector("#ga" + slot);
  var ok = typeof v === "number" && isFinite(v);
  if(g) g.style.display = ok ? "" : "none";
  if(a) a.style.display = ok ? "" : "none";
  if(!ok || !sc) return;
  var f = (Math.min(Math.max(v, sc.min), sc.max) - sc.min) / (sc.max - sc.min);
  var r = slot === 1 ? GAUGE_R : GAUGE_R - 15;
  var len = slot === 1 ? GAUGE_ARC : Math.PI * r;
  if(g) g.style.transform = "rotate(" + r1(f * 180) + "deg)";
  if(a) a.style.strokeDashoffset = String(r1(len - f * len));
}
function applyGaugeNeedles(host, v1, v2){
  var sc = host._gaugeScale;
  if(!sc) return;
  setGaugeNeedle(host, 1, v1, sc);
  setGaugeNeedle(host, 2, v2, sc);
}
/* Движение стрелок без пересборки SVG. instant — мгновенно (сброс в 0),
   иначе с CSS-переходом. */
function updateGaugeNeedles(v1, v2, instant){
  var host = FL.el("gauge");
  if(!host || !host._gaugeScale) return;
  var a = (typeof v1 === "number" && isFinite(v1)) ? v1 : null;
  var b = (typeof v2 === "number" && isFinite(v2)) ? v2 : null;
  if(instant){
    setGaugeTransitions(host, false);
    applyGaugeNeedles(host, a, b);
    flushGauge(host);
    return;
  }
  setGaugeTransitions(host, true);
  applyGaugeNeedles(host, a, b);
}
function renderGauge(primary, secondary){
  var host = FL.el("gauge");
  if(!host) return;
  var n1 = {v: gaugeVal(primary), label: gaugeLabel(primary), color: gaugeColor(primary, "#f0a92a")};
  var n2 = {v: gaugeVal(secondary), label: gaugeLabel(secondary), color: gaugeColor(secondary, "#4aa3df")};
  var sc = gaugeScale([n1.v, n2.v]);
  var sig = [n1.label, n1.color, n2.v === null ? "" : n2.label, n2.v === null ? "" : n2.color,
    sc.min, sc.max, sc.step].join("|");
  host._gaugeScale = sc;
  if(host._gaugeSig !== sig){
    host._gaugeSig = sig;
    buildGauge(host, n1, n2, sc);
    setGaugeTransitions(host, false);
    applyGaugeNeedles(host, n1.v, n2.v);
    flushGauge(host);
    setGaugeTransitions(host, true);
  }else{
    var svg = host.querySelector("svg");
    if(svg) svg.setAttribute("aria-label", gaugeAria(n1, n2));
    updateGaugeNeedles(n1.v, n2.v);
  }
  bindGaugeClick(host);
}
FL.charts = {
  renderLine: renderLine,
  renderBars: renderBars,
  renderGauge: renderGauge,
  updateGaugeNeedles: updateGaugeNeedles
};
