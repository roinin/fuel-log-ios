/* year.js — годовой обзор «Мой год на дороге»: агрегаты, снег, гирлянда, PNG */
"use strict";

window.FL = window.FL || {};

var yearState = {year: 0, stats: null, snow: 0, flakes: [], stopSnow: null,
                 countRaf: 0, garland: false, resizeT: 0};
var YEAR_MONTHS = FL.analyze.yearMonths || [];

function yearReduceMotion(){
  try{ return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }
  catch(err){ return false; }
}
function yearNf(v, d){ return FL.fmt(v, d || 0); }
function yearCap(s){ return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
/* Объём года и его подпись: у электромобиля литров нет, есть кВт·ч. */
function yearVolume(st){
  if(st.energy > 0 && !st.litres) return {v: st.energy, label: "кВт·ч"};
  return {v: st.litres, label: "литров"};
}
/* Второй объём года: у гибрида литры и кВт·ч показываются раздельно.
   У чистого электромобиля кВт·ч уже стоят в главной цифре — дублировать
   их плиткой не нужно. */
function yearHybrid(st){ return st.energy > 0 && st.litres > 0; }

function openYear(year){
  var years = FL.analyze.yearsWithData();
  var sel = Number(year) || Number(years[0]) || new Date().getFullYear();
  yearState.year = sel;
  FL.openDialog(FL.el("yearDialog"));
  if(!yearState.garland){ buildGarland(); yearState.garland = true; }
  renderYearSwitcher(years, sel);
  renderYear(sel);
  var d = FL.el("yearDialog");
  if(d) d.scrollTop = 0;
  FL.log && FL.log("I", "year: open " + sel + " fills=" +
    (yearState.stats ? yearState.stats.fills : 0));
}

function closeYear(){
  FL.year.stop();
  FL.closeDialog(FL.el("yearDialog"));
}

function renderYear(year){
  var st = FL.analyze.yearStats(year);
  yearState.year = year;
  yearState.stats = st;
  FL.el("yearBadge").textContent = year;
  FL.el("yearEyebrow").textContent = year;
  FL.el("yearEmpty").hidden = !st.empty;
  FL.el("yearStats").hidden = st.empty;
  FL.el("nyCard").hidden = st.empty;

  if(st.empty){
    FL.el("yearPeriod").textContent = "за этот год записей нет";
    FL.year.stop();
    renderYearSwitcher(FL.analyze.yearsWithData(), year);
    return;
  }

  FL.el("yearPeriod").textContent = FL.dateShort(st.firstDate) + " — " + FL.dateShort(st.lastDate);
  animateFigures(st);

  FL.el("yearDist").textContent = yearNf(st.dist || 0);
  FL.el("yearDistSub").textContent = st.fills + " " +
    FL.plural(st.fills, "заправка", "заправки", "заправок");
  var volYear = yearVolume(st);
  if(FL.el("yearLitresLabel")) FL.el("yearLitresLabel").textContent = volYear.label;
  if(FL.el("yearAvgUnit")) FL.el("yearAvgUnit").textContent = FL.fuelPer100(st.avgLabel || "");
  if(FL.el("yearBestUnit")) FL.el("yearBestUnit").textContent = FL.fuelUnit((st.best && st.best.fuel) || st.avgLabel || "") + "/100";
  var hybrid = yearHybrid(st);
  if(FL.el("yearEnergyTile")) FL.el("yearEnergyTile").hidden = !hybrid;
  if(FL.el("yearEnergy")) FL.el("yearEnergy").textContent = hybrid ? yearNf(st.energy, 1) : "—";
  FL.el("yearAvg").textContent = st.avg === null ? "—" : yearNf(st.avg, 2);
  FL.el("yearCheck").textContent = st.check === null ? "—" : yearNf(st.check);
  FL.el("yearMonth").textContent = st.month === null ? "—" : yearCap(YEAR_MONTHS[st.month]);
  FL.el("yearMonthSub").textContent = st.month === null ? "—" : yearNf(st.monthSum) + " ₽";
  FL.el("yearBest").textContent = st.best ? yearNf(st.best.l100, 2) : "—";
  FL.el("yearBestSub").textContent = st.best
    ? FL.dateShort(st.best.date) + " · " + st.best.fuel : "нет отрезков";
  FL.el("yearPerKm").textContent = st.perKm === null ? "—" : yearNf(st.perKm, 2);
  FL.el("yearPerKmSub").textContent = "+ " + yearNf(st.otherCost) + " ₽ расходов";

  renderYearSwitcher(FL.analyze.yearsWithData(), year);
  startSnow();
  FL.log && FL.log("I", "year: render " + year + " litres=" + yearNf(st.litres, 1) +
    " cost=" + yearNf(st.fuelCost));
}

/* Остановка анимации не должна оставлять полусчёт: если кадры прерваны
   (свернули приложение, закрыли диалог), сразу ставим конечные значения. */
function finishFigures(){
  if(yearState.countRaf){ cancelAnimationFrame(yearState.countRaf); yearState.countRaf = 0; }
  var st = yearState.stats;
  if(!st || st.empty) return;
  FL.el("yearFills").textContent = yearNf(st.fills);
  FL.el("yearLitres").textContent = yearNf(yearVolume(st).v, 1);
  FL.el("yearMoney").textContent = yearNf(st.fuelCost);
}

function animateFigures(st){
  var targets = [
    {el: FL.el("yearFills"), to: st.fills, d: 0},
    {el: FL.el("yearLitres"), to: yearVolume(st).v, d: 1},
    {el: FL.el("yearMoney"), to: st.fuelCost, d: 0}
  ];
  if(yearState.countRaf){ cancelAnimationFrame(yearState.countRaf); yearState.countRaf = 0; }
  if(yearReduceMotion()){
    targets.forEach(function(t){ t.el.textContent = yearNf(t.to, t.d); });
    return;
  }
  var t0 = 0;
  function frame(ts){
    if(!t0) t0 = ts;
    var p = Math.min(1, (ts - t0) / 900), e = 1 - Math.pow(1 - p, 3);
    targets.forEach(function(t){ t.el.textContent = yearNf(t.to * e, t.d); });
    if(p < 1) yearState.countRaf = requestAnimationFrame(frame);
    else{
      targets.forEach(function(t){ t.el.textContent = yearNf(t.to, t.d); });
      yearState.countRaf = 0;
    }
  }
  yearState.countRaf = requestAnimationFrame(frame);
}

function renderYearSwitcher(years, selected){
  var host = FL.el("yearSwitch");
  if(!host) return;
  var list = years.slice(0, 6);
  if(list.indexOf(String(selected)) < 0) list.unshift(String(selected));
  host.innerHTML = list.map(function(y){
    return '<button type="button" data-year="' + FL.esc(y) + '" aria-pressed="' +
      (Number(y) === selected ? "true" : "false") + '">' + FL.esc(y) + "</button>";
  }).join("");
}

/* ── снег и гирлянда ─────────────────────────────────────── */
function buildGarland(){
  var host = FL.el("yearGarland");
  if(!host) return;
  host.innerHTML = "";
  for(var i = 0; i < 13; i++){
    var b = document.createElement("i");
    b.className = "year-bulb" + (i % 3 === 1 ? " b2" : (i % 3 === 2 ? " b3" : ""));
    var p = i / 12;
    b.style.left = (3 + p * 94) + "%";
    b.style.top = (7 + Math.sin(p * Math.PI) * 13) + "px";
    b.style.animationDelay = (i * 0.17).toFixed(2) + "s";
    host.appendChild(b);
  }
}

function startSnow(){
  stopSnow();
  if(yearReduceMotion()) return;
  var card = FL.el("nyCard"), cv = FL.el("yearSnow");
  if(!card || !cv || !cv.getContext || card.hidden) return;
  var w = card.clientWidth, h = card.clientHeight;
  if(!w || !h) return;
  var ctx = cv.getContext("2d");
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(w * dpr));
  cv.height = Math.max(1, Math.round(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  var n = Math.min(70, Math.max(24, Math.round(w / 9)));
  yearState.flakes = [];
  for(var i = 0; i < n; i++){
    yearState.flakes.push({x: Math.random() * w, y: Math.random() * h,
      r: 0.7 + Math.random() * 1.8, s: 0.25 + Math.random() * 0.65});
  }
  var live = true;
  function frame(){
    if(!live) return;
    ctx.clearRect(0, 0, w, h);
    for(var k = 0; k < yearState.flakes.length; k++){
      var f = yearState.flakes[k];
      f.y += f.s;
      f.x += Math.sin((f.y + k * 20) / 46) * 0.25;
      if(f.y > h + 4){ f.y = -4; f.x = Math.random() * w; }
      ctx.beginPath();
      ctx.fillStyle = "rgba(233,244,236," + (0.20 + f.r / 4).toFixed(2) + ")";
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    yearState.snow = requestAnimationFrame(frame);
  }
  yearState.snow = requestAnimationFrame(frame);
  yearState.stopSnow = function(){
    live = false;
    if(yearState.snow){ cancelAnimationFrame(yearState.snow); yearState.snow = 0; }
  };
}
function stopSnow(){
  if(yearState.stopSnow){ yearState.stopSnow(); yearState.stopSnow = null; }
}

/* ── PNG 1080×1920 ───────────────────────────────────────── */
function drawYearCard(st){
  var W = 1080, H = 1920, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  var c = cv.getContext("2d");
  var g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#0a1f16"); g.addColorStop(.55, "#071a12"); g.addColorStop(1, "#0d2a1e");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  var rg = c.createRadialGradient(W * .85, 0, 0, W * .85, 0, 620);
  rg.addColorStop(0, "rgba(240,193,90,.25)"); rg.addColorStop(1, "rgba(240,193,90,0)");
  c.fillStyle = rg; c.fillRect(0, 0, W, 700);

  /* снежинки: статичные, детерминированные */
  var seed = 20260101;
  function rnd(){ seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
  for(var i = 0; i < 90; i++){
    c.beginPath();
    c.fillStyle = "rgba(233,244,236," + (0.12 + rnd() * 0.25).toFixed(2) + ")";
    c.arc(rnd() * W, rnd() * H, 1 + rnd() * 3.5, 0, Math.PI * 2);
    c.fill();
  }

  c.textAlign = "center"; c.fillStyle = "#9fb3a5";
  c.font = "600 30px system-ui, sans-serif";
  c.fillText(String(st.year) + " · ГОД НА ДОРОГЕ", W / 2, 210);

  var volCard = yearVolume(st);
  var volLabel = volCard.label === "кВт·ч" ? "КВТ·Ч" : "ЛИТРОВ";
  var avgUnit = FL.fuelPer100(st.avgLabel || "");
  var bestUnit = FL.fuelUnit((st.best && st.best.fuel) || st.avgLabel || "") + "/100";
  c.fillStyle = "#ffffff";
  c.font = "600 88px system-ui, sans-serif";
  c.fillText(yearNf(st.fills), W * 0.22, 470);
  c.fillText(yearNf(volCard.v, 1), W * 0.5, 470);
  c.fillText(yearNf(st.fuelCost) + " ₽", W * 0.8, 470);

  c.fillStyle = "#9fb3a5"; c.font = "500 26px system-ui, sans-serif";
  c.fillText("ЗАПРАВОК", W * 0.22, 520);
  c.fillText(volLabel, W * 0.5, 520);
  c.fillText("ПОТРАЧЕНО", W * 0.8, 520);

  c.strokeStyle = "rgba(246,215,138,.35)"; c.setLineDash([10, 12]);
  c.beginPath(); c.moveTo(90, 700); c.lineTo(W - 90, 700); c.stroke(); c.setLineDash([]);

  c.fillStyle = "#f6d78a"; c.font = "400 58px Georgia, serif";
  c.fillText("Зелёного света", W / 2, 830);
  c.fillText("и свободных дорог", W / 2, 905);
  c.fillStyle = "#9fb3a5"; c.font = "600 26px system-ui, sans-serif";
  c.fillText("С НОВЫМ ГОДОМ!", W / 2, 990);

  c.strokeStyle = "rgba(255,255,255,.10)";
  c.strokeRect(60, 1080, W - 120, 560);
  var rows = [
    ["Пробег", yearNf(st.dist || 0) + " км"],
    ["Средний расход", (st.avg === null ? "—" : yearNf(st.avg, 2)) + " " + avgUnit],
    ["Средний чек", (st.check === null ? "—" : yearNf(st.check)) + " ₽"],
    ["Самый дорогой месяц", (st.month === null || !YEAR_MONTHS[st.month])
      ? "—" : yearCap(YEAR_MONTHS[st.month]) + " · " + yearNf(st.monthSum) + " ₽"],
    ["Лучший отрезок", st.best ? yearNf(st.best.l100, 2) + " " + bestUnit : "—"],
    ["Цена километра", (st.perKm === null ? "—" : yearNf(st.perKm, 2)) + " ₽/км"]
  ];
  if(yearHybrid(st)) rows.push(["Электричество", yearNf(st.energy, 1) + " кВт·ч"]);
  rows.forEach(function(r, i){
    var y = 1160 + i * 78;
    c.textAlign = "left"; c.fillStyle = "#9fb3a5"; c.font = "500 28px system-ui, sans-serif";
    c.fillText(r[0], 110, y);
    c.textAlign = "right"; c.fillStyle = "#ffffff"; c.font = "600 34px system-ui, sans-serif";
    c.fillText(r[1], W - 110, y);
  });
  c.textAlign = "center"; c.fillStyle = "#6d776e"; c.font = "500 24px system-ui, sans-serif";
  c.fillText("Топливо · журнал заправок", W / 2, H - 70);
  return cv;
}

/* Карточка рисуется один раз для действия: «поделиться» и «сохранить»
   используют один и тот же PNG, поэтому данные не могут разъехаться. */
function yearCard(){
  var st = yearState.stats;
  if(!st || st.empty) return null;
  var cv = null;
  try{ cv = drawYearCard(st); }
  catch(err){ FL.log && FL.log("E", "year: draw " + err); return null; }
  if(!cv) return null;
  var url = cv.toDataURL("image/png");
  return {st: st, name: "fuel-log-" + st.year + ".png",
          b64: url.slice(url.indexOf(",") + 1), url: url};
}

/* Основное действие: системный лист «Поделиться» (мессенджер, почта, файлы). */
function shareYearCard(){
  var card = yearCard();
  if(!card){ FL.toast && FL.toast("За этот год нет данных"); return; }
  if(window.AndroidFiles && typeof window.AndroidFiles.shareFile === "function"){
    try{
      /* true — файл записан и лист открыт; false/undefined/исключение —
         переходим к сохранению, чтобы действие не пропало. */
      if(window.AndroidFiles.shareFile(card.name, "image/png", card.b64) === true) return;
    }catch(err){ FL.log && FL.log("E", "year: share " + err); }
  }
  saveYearCard(card);
}

/* Запасное действие: сохранить PNG в выбранную папку.
   Принимает готовую карточку, чтобы не рисовать её дважды. */
function saveYearCard(card){
  card = card && card.b64 ? card : yearCard();
  if(!card){ FL.toast && FL.toast("За этот год нет данных"); return; }
  if(window.AndroidFiles && typeof window.AndroidFiles.save === "function"){
    try{
      window.AndroidFiles.save(card.name, "image/png", card.b64);
      FL.toast && FL.toast("Картинка сохранена");
      return;
    }catch(err){ FL.log && FL.log("E", "year: save " + err); }
  }
  if(FL.pwaSave && FL.pwaSave(card.name, card.b64, "image/png", true)) return;
  try{
    var a = document.createElement("a");
    a.href = card.url; a.download = card.name;
    document.body.appendChild(a); a.click();
    setTimeout(function(){ a.remove(); }, 0);
  }catch(err){ FL.toast && FL.toast("Браузер заблокировал сохранение"); }
}

FL.year = {
  open: openYear,
  close: closeYear,
  render: renderYear,
  shareCard: shareYearCard,
  saveCard: saveYearCard,
  buildGarland: buildGarland,
  stop: function(){
    stopSnow();
    finishFigures();
  }
};

/* Поворот экрана: пересобрать холст под новую ширину карточки. */
window.addEventListener("resize", function(){
  var d = FL.el("yearDialog");
  if(!d || !d.open) return;
  clearTimeout(yearState.resizeT);
  yearState.resizeT = setTimeout(function(){
    if(yearState.stats && !yearState.stats.empty) startSnow();
  }, 220);
});
