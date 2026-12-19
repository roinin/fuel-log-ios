/* dashboard.js — главный экран: показатели, графики, разбивки, таблица, commit.
   Альтернативные стили (Слои, Баки, Диагностика, Сравнение, Пульт) — в styles.js. */
"use strict";

window.FL = window.FL || {};

function emptyJournal(a){
  var total = (FL.entries || []).length;
  var active = (a && a.rows) ? a.rows.length : 0;
  var others = Math.max(0, total - active);
  if(!total){
    return {title: "Журнал пуст — добавьте первую заправку", text: "Нажмите «+» в правом нижнем углу и введите пробег, объём, топливо и цену."};
  }
  if(others > 0){
    return {title: "У этого автомобиля нет записей", text: "Всего " + total + " " + FL.plural(total, "запись", "записи", "записей") + " в других авто. Переключите автомобиль в «Гараже» или нажмите «+»."};
  }
  return {title: "Записей пока нет", text: "Нажмите «+» в правом нижнем углу и введите пробег, объём, топливо и цену."};
}
function basisNote(a){
  var note;
  if(a && a.method === "full"){
    note = "Расход и ₽/км — по полным отрезкам; пробег, объём, траты и цена — по всем заправкам.";
  }else if(a && a.avg !== null){
    note = "Полных баков нет — расход предварительно по всем заправкам с пробегом; пробег, объём, траты и цена — по всем заправкам.";
  }else{
    note = "Расход пока не рассчитан — нужно минимум две заправки с пробегом; пробег, объём, траты и цена — по всем заправкам.";
  }
  if(FL.vehicle && FL.vehicle.fuel2){
    note += " Второе топливо (" + FL.vehicle.fuel2 + ") учитывается отдельно.";
  }
  return note;
}
function basisNoteHtml(a){
  return "<div class='basis-note'>" + FL.esc(basisNote(a)) + "</div>";
}
function anomalyMarginPct(){
  return (FL.ANOMALY && FL.ANOMALY.marginPct) || 25;
}

function renderVehicle(){
  var parts = [FL.vehicle.name, FL.vehicle.model].filter(function(x){ return x && x.trim(); });
  FL.el("brandSub").textContent = parts.length ? parts.join(" · ") : "журнал заправок и расхода";
}
function renderTank(a){
  var est = FL.analyze.tankEstimate(a);
  var line = FL.el("tankLine");
  var line2 = FL.el("tankLine2");
  if(!est){ line.hidden = true; if(line2) line2.hidden = true; return; }
  line.hidden = false;
  var unit1 = FL.fuelUnit(est.fuel), unit2 = FL.fuelUnit(est.fuel2);
  var fuelMeta = [];
  if(est.fuel) fuelMeta.push(est.fuel);
  if(est.fuel2) fuelMeta.push(est.fuel2);
  var who = fuelMeta.length ? " (" + fuelMeta.join(" + ") + ")" : "";
  FL.el("tankNow").innerHTML = FL.tankPlace(est.fuel) + " ≈ <b>" + FL.fmt(est.level, 1) +
    " " + FL.esc(unit1) + "</b>" + who;
  if(est.range !== null && est.level > 1){
    FL.el("tankRange").textContent = "хватит на ~" + FL.fmt(Math.round(est.range / 10) * 10) + " км";
  }else{
    FL.el("tankRange").textContent = "пора на заправку";
  }
  FL.el("tankFill").style.width = Math.max(1.5, Math.min(100, est.pct)).toFixed(1) + "%";
  FL.el("tankMark").style.left = Math.min(98, Math.max(2, FL.vehicle.tank / est.cap * 100)).toFixed(1) + "%";
  var title = FL.isEnergy(est.fuel)
    ? FL.tankWord(est.fuel) + " " + FL.fmt(FL.vehicle.tank, 0) + " " + unit1 + "."
    : "Бак " + FL.fmt(FL.vehicle.tank, 0) + " л по паспорту, до " + FL.fmt(est.cap, 0) + " л под пробку.";
  if(est.cap2 > 0 && line2){
    line2.hidden = false;
    if(FL.el("tankNow2")) FL.el("tankNow2").innerHTML = (est.fuel2 || "Второй бак") + " ≈ <b>" +
      FL.fmt(est.level2, 1) + " " + FL.esc(unit2) + "</b>";
    /* 2.2.1: у второго баланса свой запас хода; пусто — «нет данных», а не
       «пора на заправку». */
    if(FL.el("tankRange2")){
      FL.el("tankRange2").textContent = (est.range2 === null) ? "" :
        "хватит на ~" + FL.fmt(Math.round(est.range2 / 10) * 10) + " км";
    }
    if(FL.el("tankFill2")) FL.el("tankFill2").style.width = Math.max(1.5, Math.min(100, est.pct2)).toFixed(1) + "%";
    if(FL.el("tankMark2")) FL.el("tankMark2").style.left = Math.min(98, Math.max(2, (FL.num(FL.vehicle.tank2) || 0) / est.cap2 * 100)).toFixed(1) + "%";
    title += " " + (est.fuel2 || "Второй бак") + " " + FL.fmt(FL.vehicle.tank2, 0) + " " + unit2 + ".";
  }else if(line2){
    line2.hidden = true;
  }
  line.title = title;
}
function renderKpis(a){
  FL.lastAnalyze = a;
  /* Главная цифра — вид из настроек авто (a.featured), если единицы разные;
     иначе поведение 2.0.x: доминантный по объёму вид. */
  var primary = a.featured || (a.byFuel && a.byFuel[0]) || null;
  var secondary = a.secondary || null;
  var avg = primary && primary.avg !== null ? primary.avg : null;
  FL.el("kpiConsumption").textContent = avg === null ? "—" : FL.fmt(avg, 2);
  var cu = FL.el("kpiConsumptionUnit");
  if(cu) cu.textContent = primary ? FL.fuelPer100(primary.label) : "л / 100 км";
  var method;
  if(!primary || avg === null){
    method = "нужно минимум две заправки с пробегом";
  }else if((a.byFuel || []).length <= 1){
    method = FL.analyze.methodLabel(primary);
  }else if(secondary){
    method = primary.label + " и " + secondary.label + " — " + FL.analyze.methodLabel(primary);
  }else{
    method = primary.label + " — " + FL.analyze.methodLabel(primary);
  }
  FL.el("methodNote").textContent = method;

  var dEl = FL.el("consumptionDelta");
  dEl.className = "pill";
  if(!primary){
    dEl.textContent = "нет данных";
  }else if(primary.delta === null){
    dEl.textContent = primary.ff.length ? "первый замер" : "нет данных";
  }else if(primary.delta <= 0){
    dEl.className = "pill down";
    dEl.textContent = "▼ " + FL.fmt(Math.abs(primary.delta), 2) + " к прошлому отрезку";
  }else{
    dEl.className = "pill up";
    dEl.textContent = "▲ " + FL.fmt(primary.delta, 2) + " к прошлому отрезку";
  }

  FL.el("kpiDistance").textContent = a.totalDist === null || a.totalDist <= 0 ? "—" : FL.fmt(a.totalDist);
  FL.el("kpiDistanceSub").textContent = (a.odoMin !== null && a.odoMax !== null && a.totalDist > 0)
    ? FL.fmt(a.odoMin) + " → " + FL.fmt(a.odoMax) + " км"
    : "укажите пробег в записи";

  /* «Залито»: литры и кВт·ч не складываются — показываем литры, а кВт·ч
     уходят в подпись; у электромобиля наоборот. */
  var volEl = FL.el("kpiVolume"), volU = FL.el("kpiVolumeUnit");
  var bothUnits = a.totalEnergy > 0 && a.totalLitres > 0;
  if(!a.fills){
    volEl.textContent = "—";
    if(volU) volU.textContent = "л";
  }else if(a.totalEnergy > 0 && !a.totalLitres){
    volEl.textContent = FL.fmt(a.totalEnergy, 1);
    if(volU) volU.textContent = "кВт·ч";
  }else{
    volEl.textContent = FL.fmt(a.totalLitres, 1);
    if(volU) volU.textContent = "л";
  }
  var fillsText = a.fills ? a.fills + " " + FL.plural(a.fills, "заправка", "заправки", "заправок") : "пока пусто";
  if(bothUnits) fillsText += " · " + FL.fmt(a.totalEnergy, 1) + " кВт·ч";
  else if(secondary) fillsText += " · " + secondary.label + " " + FL.fmt(secondary.totalVol, 1) + " " + FL.fuelUnit(secondary.label);
  FL.el("kpiFills").textContent = fillsText;

  FL.el("kpiCost").textContent = a.totalCost ? FL.fmt(Math.round(a.totalCost)) : "—";
  FL.el("kpiCostSub").textContent = a.fills ? "по всем заправкам · чек ≈ " + FL.fmt(Math.round(a.totalCost / FL.analyze.countCosted()), 0) + " ₽" : "—";

  /* 2.0.25: если суммы указаны не у всех заправок, «≈» показывает, что цена
     километра неполная — вместо 0,00 ₽/км (было при двух видах без сумм). */
  FL.el("kpiPerKm").textContent = (a.costPartial ? "≈" : "") +
    (a.costPerKm === null ? "—" : FL.fmt(a.costPerKm, 2));
  FL.el("kpiPerKm").title = a.costPartial ? "не у всех заправок указана сумма" : "";
  /* Средняя цена — по каждому виду и со своей единицей: одно «среднее» по
     бензину и кВт·ч не имеет смысла. */
  var priceBits = [];
  (a.byFuel || []).forEach(function(f){
    priceBits.push(f.label + " " + (f.avgPrice === null ? "—" : FL.fmt(f.avgPrice, 2) + " " + FL.fuelPriceUnit(f.label)));
  });
  var priceOwnerUnit = primary && FL.isEnergy(primary.label) ? "кВт·ч" : "литрам";
  FL.el("kpiPriceSub").textContent = !priceBits.length ? "—"
    : (priceBits.length > 1 ? priceBits.join(" · ") : "по всем " + priceOwnerUnit + " · " + priceBits[0]);

  var bn = FL.el("basisNote");
  if(bn) bn.textContent = basisNote(a);

  renderFuelLegend(a);
  FL.charts.renderGauge(gaugeNeedle(primary), gaugeNeedle(secondary));
}
/* Чтение шкалы спидометра по каждому виду: цвет дуги и стрелки = цвет вида,
   число рядом — его расход, подпись — его единица. */
function renderFuelLegend(a){
  var host = FL.el("fuelLegend");
  if(!host) return;
  var list = (a.byFuel || []).filter(function(f){ return f.avg !== null; });
  if(list.length < 2){ host.hidden = true; host.innerHTML = ""; return; }
  host.hidden = false;
  host.innerHTML = list.map(function(f){
    var color = (FL.FUEL_COLORS && FL.FUEL_COLORS[f.label]) || "#146c4a";
    return '<span class="fuel-chip"><i class="dot" style="background:' + color + '"></i>' +
      FL.esc(f.label) + ' <b>' + FL.fmt(f.avg, 2) + '</b>' +
      '<span class="fuel-chip-u">' + FL.esc(FL.fuelPer100(f.label)) + '</span></span>';
  }).join("");
}
function gaugeNeedle(f){
  if(!f || f.avg === null || f.avg === undefined || !isFinite(f.avg)) return null;
  return {
    v: f.avg,
    label: f.label,
    color: (FL.FUEL_COLORS && FL.FUEL_COLORS[f.label]) || "#f0a92a"
  };
}
var _gaugeAnim = null;
function paintGaugeText(a, v1, p){
  if(FL.el("kpiConsumption")) FL.el("kpiConsumption").textContent = FL.fmt(v1, 2);
  /* Цена километра едет к своему же итогу (a.costPerKm), а не считается из
     средней цены литра: при двух видах такая оценка давала не то число,
     которое показывает плашка после анимации. */
  if(FL.el("kpiPerKm") && a.costPerKm !== null){
    FL.el("kpiPerKm").textContent = (a.costPartial ? "≈" : "") +
      FL.fmt(a.costPerKm * (p === undefined ? 1 : p), 2);
  }
}
/* Тап по прибору: стрелки мгновенно уводятся в 0 и едут к цели CSS-переходом,
   цифры «Средний расход» и «Цена километра» досчитываются кадрами. */
function animateGauge(){
  var a = FL.lastAnalyze;
  var primary = a && (a.featured || (a.byFuel && a.byFuel[0])) ? (a.featured || a.byFuel[0]) : null;
  var secondary = a && a.secondary ? a.secondary : null;
  if(!a || !primary || primary.avg === null || !isFinite(primary.avg)) return;
  if(_gaugeAnim) _gaugeAnim();
  var now = function(){ return (window.performance && performance.now) ? performance.now() : Date.now(); };
  var to1 = primary.avg;
  var to2 = (secondary && secondary.avg !== null && isFinite(secondary.avg)) ? secondary.avg : null;
  var DURATION = 600;
  var timer = 0, target = 0, stopped = false;
  FL.charts.updateGaugeNeedles(0, to2 === null ? null : 0, true);
  target = setTimeout(function(){
    if(!stopped) FL.charts.updateGaugeNeedles(to1, to2);
  }, 16);
  var t0 = now();
  var step = function(){
    if(stopped) return;
    var p = Math.min(1, (now() - t0) / DURATION);
    var e = 1 - Math.pow(1 - p, 3);
    paintGaugeText(a, to1 * e, e);
    if(p < 1){ timer = setTimeout(step, 16); return; }
    stopped = true;
    paintGaugeText(a, to1, 1);
    FL.log && FL.log("I", "gauge: animate -> " + FL.fmt(to1, 2) + (to2 === null ? "" : " / " + FL.fmt(to2, 2)));
  };
  _gaugeAnim = function(){ stopped = true; clearTimeout(timer); clearTimeout(target); };
  step();
}
FL.animateGauge = animateGauge;

function renderMainChart(a){
  var host = FL.el("chartMain");
  var pts = [], foot = "";
  var chartFuel = a.featured || (a.byFuel && a.byFuel[0]) || null;
  var per100 = chartFuel ? FL.fuelPer100(chartFuel.label) : "л/100 км";
  var priceUnit = chartFuel ? FL.fuelPriceUnit(chartFuel.label) : "₽/л";
  if(FL.chartMode === "consumption"){
    var src = a.ff.length ? a.ff : a.rows.filter(function(r){ return r.l100 !== null; });
    pts = src.map(function(s){
      var l100 = s.l100;
      var vol = FL.fmt(s.vol, 1) + (s.vol2 ? " + " + FL.fmt(s.vol2, 1) : "") + " " + FL.fuelUnit(chartFuel ? chartFuel.label : "");
      if(s.to){
        return {
          y: l100,
          label: FL.esc(s.label),
          tip: FL.esc(s.label) + " · " + FL.fmt(l100, 2) + " " + per100 + " · " + FL.fmt(s.dist) + " км · " + vol
        };
      }
      return {
        y: l100,
        label: FL.dateShort(s.e.date),
        tip: FL.dateShort(s.e.date) + " · " + FL.fmt(l100, 2) + " " + per100 + " · " + FL.fmt(s.dist) + " км"
      };
    });
    FL.charts.renderLine(host, pts, {
      zero: false, color: "#146c4a", fmtY: function(v){ return FL.fmt(v, 1); }, fmtAvg: FL.fmt(a.avg, 2), avg: a.avg,
      label: "Динамика расхода топлива",
      empty: "Добавьте две заправки с пробегом — появится график расхода."
    });
    if(a.ff.length){
      foot = "<span>" + a.ff.length + " " + FL.plural(a.ff.length, "отрезок", "отрезка", "отрезков") + " полный–полный</span>";
      if(a.best) foot += "<span>минимум " + FL.fmt(a.best.l100, 2) + " · " + FL.dateShort(a.best.to.date) + "</span>";
      if(a.worst) foot += "<span>максимум " + FL.fmt(a.worst.l100, 2) + " · " + FL.dateShort(a.worst.to.date) + "</span>";
    }else{
      foot = "<span>Полных баков пока нет — значения по каждому отрезку приблизительные.</span>";
    }
  }else if(FL.chartMode === "price"){
    var dated = FL.store.activeList().sort(function(x, y){ return FL.timeOf(x) - FL.timeOf(y); });
    pts = dated.map(function(e){
      var volume = e.vol + (e.vol2 || 0);
      var ppl = (e.cost !== null && volume > 0) ? e.cost / volume : null;
      /* Единица в подсказке — своя у каждой строки: у чека с двумя видами
         цена за единицу не выводится, поэтому там «₽/ед.». */
      var unit = e.vol2 ? "₽/ед." : FL.fuelPriceUnit(e.fuel);
      return ppl === null ? null : {
        y: ppl, label: FL.dateShort(e.date),
        tip: FL.dateShort(e.date) + " · " + FL.fmt(ppl, 2) + " " + unit + " · " + e.fuel + (e.vol2 ? " + " + e.fuel2 : "")
      };
    }).filter(Boolean);
    /* При разных единицах общая средняя линия — смесь ₽/л и ₽/кВт·ч,
       поэтому её не рисуем. */
    var chartAvg = a.mixedUnits ? null
      : ((a.avgPriceAll !== null && a.avgPriceAll !== undefined) ? a.avgPriceAll : a.avgPrice);
    FL.charts.renderLine(host, pts, {
      color: "#b4610f", fmtY: function(v){ return FL.fmt(v, 0); }, fmtAvg: FL.fmt(chartAvg, 2), avg: chartAvg,
      label: "Динамика цены топлива",
      empty: "Укажите стоимость топлива — появится график цены."
    });
    var footUnit = a.mixedUnits ? "₽/ед." : priceUnit;
    foot = pts.length ? "<span>последняя " + FL.fmt(pts[pts.length-1].y, 2) + " " + footUnit + "</span><span>первая " + FL.fmt(pts[0].y, 2) + " " + footUnit + "</span>" : "";
  }else if(FL.chartMode === "odo"){
    var d3 = FL.store.activeList().filter(function(e){ return e.odo !== null && e.odo > 0; })
      .sort(function(x, y){ return FL.timeOf(x) - FL.timeOf(y); });
    pts = d3.map(function(e){
      return {
        y: e.odo, label: FL.dateShort(e.date),
        tip: FL.dateShort(e.date) + " · " + FL.fmt(e.odo) + " км"
      };
    });
    FL.charts.renderLine(host, pts, {
      color: "#2c5f8a", fmtY: function(v){ return FL.fmt(v, 0); },
      label: "Накопленный пробег",
      empty: "Внесите заправку с пробегом — появится график пробега."
    });
    if(pts.length >= 2){
      var first = pts[0].y, last = pts[pts.length-1].y;
      foot = "<span>сейчас " + FL.fmt(last) + " км</span><span>пройдено " + FL.fmt(last - first) + " км</span><span>за " + pts.length + " " + FL.plural(pts.length, "запись", "записи", "записей") + "</span>";
    }else if(pts.length === 1){
      foot = "<span>одна точка — " + FL.fmt(pts[0].y) + " км</span>";
    }
  }else{
    var d2 = FL.store.activeList().sort(function(x, y){ return FL.timeOf(x) - FL.timeOf(y); });
    pts = d2.map(function(e){
      return e.cost === null ? null : {
        y: e.cost, label: FL.dateShort(e.date),
        tip: FL.dateShort(e.date) + " · " + FL.fmt(e.cost) + " ₽ · " + FL.fmt(e.vol, 1) + " " + FL.fuelUnit(e.fuel) + " " + e.fuel + (e.vol2 ? " + " + FL.fmt(e.vol2, 1) + " " + FL.fuelUnit(e.fuel2) + " " + e.fuel2 : "")
      };
    }).filter(Boolean);
    FL.charts.renderLine(host, pts, {
      zero: true, color: "#2c5f8a", fmtY: function(v){ return FL.fmt(v, 0); },
      label: "Динамика суммы чека",
      empty: "Укажите стоимость — появится график чеков."
    });
    if(pts.length){
      var avgCheck = pts.reduce(function(s, p){ return s + p.y; }, 0) / pts.length;
      foot = "<span>средний чек " + FL.fmt(Math.round(avgCheck)) + " ₽</span><span>максимум " + FL.fmt(Math.round(Math.max.apply(null, pts.map(function(p){ return p.y; })))) + " ₽</span>";
    }
  }
  FL.el("chartFoot").innerHTML = foot;
}
function renderMonths(){
  var map = {};
  FL.store.activeList().forEach(function(e){
    if(e.cost === null) return;
    var d = new Date(e.date);
    if(isNaN(d.getTime())) return;
    var k = d.getFullYear() + "-" + FL.pad2(d.getMonth()+1);
    if(!map[k]) map[k] = {label: FL.monthShort(d.getMonth()), value: 0, key: k};
    map[k].value += e.cost;
  });
  var items = Object.keys(map).sort().map(function(k){
    var it = map[k];
    return {label: it.label, value: Math.round(it.value), tip: it.label + " · " + FL.fmt(Math.round(it.value)) + " ₽"};
  });
  FL.charts.renderBars(FL.el("chartMonths"), items, {
    color: "#146c4a", fmtY: function(v){ return v >= 1000 ? Math.round(v/1000) + "к" : FL.fmt(v); },
    fmtVal: function(v){ return FL.fmt(Math.round(v/1000)) + "к"; },
    label: "Расходы по месяцам"
  });
}
function renderBreakdown(){
  var host = FL.el("fuelBreakdown");
  var map = {};
  var add = function(key, vol){
    if(!key) return;
    if(!map[key]) map[key] = {vol:0, cost:0, costVol:0, fills:0};
    map[key].vol += vol;
    map[key].fills++;
  };
  FL.store.activeList().forEach(function(e){
    add(e.fuel, e.vol);
    /* Стоимость чека общая: делим её на вид топлива только когда он один,
       иначе ₽/л для каждого вида был бы выдуманным. */
    if(e.cost !== null && !e.vol2){
      map[e.fuel].cost += e.cost;
      map[e.fuel].costVol += e.vol;
    }
    if(e.vol2 > 0) add(e.fuel2, e.vol2);
  });
  var keys = Object.keys(map).sort(function(a, b){ return map[b].vol - map[a].vol; });
  if(!keys.length){
    host.innerHTML = '<div class="breakdown-empty">Нет записей.</div>';
    return;
  }
  /* Литры и кВт·ч нельзя складывать в один объём: при разных единицах доля
     считается по деньгам, а если сумм нет — процент не показываем. */
  var mixed = keys.some(function(k){ return FL.isEnergy(k); }) &&
              keys.some(function(k){ return !FL.isEnergy(k); });
  var totalVol = 0, totalCost = 0;
  keys.forEach(function(k){ totalVol += map[k].vol; totalCost += map[k].cost; });
  var byMoney = mixed && totalCost > 0;
  host.innerHTML = keys.map(function(k){
    var d = map[k];
    var share = byMoney ? (d.cost > 0 ? d.cost / totalCost * 100 : 0)
              : (mixed ? null : (totalVol > 0 ? d.vol / totalVol * 100 : 0));
    var ppl = d.costVol > 0 ? d.cost / d.costVol : null;
    var unit = FL.fuelUnit(k);
    return '<div class="fuel-row">' +
      '<span class="swatch" style="background:' + (FL.FUEL_COLORS[k] || "#146c4a") + '"></span>' +
      '<span class="fuel-name">' + FL.esc(k) + ' <span class="fuel-meta">· ' + d.fills + " " + FL.plural(d.fills, "заправка", "заправки", "заправок") + '</span></span>' +
      '<span class="fuel-share" title="' + (mixed ? (byMoney ? "доля по деньгам" : "доля не считается") : "доля по объёму") + '">' +
        (share === null ? "—" : FL.fmt(share, 0) + "%") + '</span>' +
      '<div class="track"><i style="width:' + (share === null ? 0 : Math.max(2, share)).toFixed(1) + "%;background:" + (FL.FUEL_COLORS[k] || "#146c4a") + '"></i></div>' +
      '<span class="fuel-meta">' + FL.fmt(d.vol, 1) + " " + FL.esc(unit) + " · " + (ppl === null ? "—" : FL.fmt(ppl, 2) + " " + FL.fuelPriceUnit(k)) + "</span>" +
      "</div>";
  }).join("");
}
function renderOwnership(){
  var s = FL.analyze.ownershipStats();
  FL.el("ownTotal").textContent = FL.fmt(s.total, 0) + " ₽";
  FL.el("ownPerKm").textContent = s.perKm === null ? "—" : FL.fmt(s.perKm, 2) + " ₽/км";
  FL.el("ownPerMonth").textContent = FL.fmt(s.perMonth, 0) + " ₽/мес";
  FL.el("ownOther").textContent = FL.fmt(s.other, 0) + " ₽";
  var map = {};
  if(s.fuel > 0) map["__fuel"] = {label:"Топливо", color:"#146c4a", amount:s.fuel, count:FL.store.activeList().length};
  FL.store.activeExpenses().forEach(function(x){
    if(!map[x.category]) map[x.category] = {label:FL.store.expenseLabel(x.category), color:FL.store.expenseColor(x.category), amount:0, count:0};
    map[x.category].amount += x.amount;
    map[x.category].count++;
  });
  breakdownRows(FL.el("ownBreakdown"), map, function(v){ return FL.fmt(v, 0) + " ₽"; });
}

function tableMatches(r, q){
  var e = r.e;
  var hay = [FL.dateShort(e.date), FL.dateFull(e.date), e.fuel, e.fuel2 || "", e.station || "", e.cost === null ? "" : String(e.cost), e.odo === null ? "" : String(e.odo), e.vol2 ? String(e.vol2) : "", e.full ? "полный" : "неполный"].join(" ").toLowerCase();
  return hay.indexOf(q) >= 0;
}
function renderTable(a){
  var body = FL.el("tableBody");
  /* В a.rows лежат и синтетические строки второго топлива (id «<id>.g»):
     у них нет записи, поэтому кнопки правки и удаления молча не работали.
     Показываем только реальные записи; литры второго вида идут в «+». */
  var realIds = {};
  FL.store.activeList().forEach(function(e){ realIds[e.id] = true; });
  var realRows = a.rows.filter(function(r){ return realIds[r.e.id]; });
  var rows = realRows.slice().reverse();
  var q = (FL.tableQuery || "").trim().toLowerCase();
  if(q) rows = rows.filter(function(r){ return tableMatches(r, q); });

  if(!rows.length && realRows.length){
    body.innerHTML = '<tr><td colspan="10" style="text-align:center;color:var(--muted);padding:18px 8px">' +
      'По запросу «' + FL.esc(q) + '» ничего не найдено. Всего записей: ' + realRows.length + '.</td></tr>';
    FL.el("emptyState").hidden = true;
    FL.el("tableWrap").style.display = "";
    FL.el("tableNote").textContent = "0 из " + realRows.length;
    return;
  }

  var has = rows.length > 0;
  var empty = emptyJournal({rows: realRows});
  FL.el("emptyState").innerHTML = "<b>" + FL.esc(empty.title) + "</b>" + FL.esc(empty.text);
  FL.el("emptyState").hidden = has;
  FL.el("tableWrap").style.display = has ? "" : "none";
  FL.el("tableNote").textContent = has ? rows.length + " " + FL.plural(rows.length, "запись", "записи", "записей") : "";
  body.innerHTML = rows.map(function(r){
    var e = r.e;
    var volume = e.vol + (e.vol2 || 0);
    var unit1 = FL.fuelUnit(e.fuel), unit2 = e.vol2 > 0 ? FL.fuelUnit(e.fuel2) : "";
    /* Цена и расход — по своему виду и со своей единицей. Легаси-чек с двумя
       видами помечается «≈»: сумма в нём общая, точную цену из неё не вывести. */
    var ppl = (e.cost !== null && volume > 0) ? e.cost / volume : null;
    var dist = (r.dist && r.dist > 0) ? r.dist : 0;
    var l100 = dist > 0 ? e.vol / dist * 100 : null;
    var l100b = (dist > 0 && e.vol2 > 0) ? e.vol2 / dist * 100 : null;
    var fuelCell = '<span class="fuel-tag"><span class="dot" style="background:' + (FL.FUEL_COLORS[e.fuel] || "#146c4a") + '"></span>' + FL.esc(e.fuel) + "</span>";
    if(e.vol2 > 0){
      fuelCell += ' <span class="fuel-tag"><span class="dot" style="background:' + (FL.FUEL_COLORS[e.fuel2] || "#146c4a") + '"></span>' + FL.esc(e.fuel2) + "</span>";
    }
    var volumeCell = FL.fmt(e.vol, 1) + ' <span class="fuel-meta">' + FL.esc(unit1) + "</span>" +
      (e.vol2 > 0 ? ' <span class="fuel-meta">+' + FL.fmt(e.vol2, 1) + " " + FL.esc(unit2) + "</span>" : "");
    return "<tr>" +
      "<td>" + (e.photo ? '<img class="thumb" src="' + e.photo + '" alt="Чек" data-photo="' + FL.esc(e.id) + '">' : "") + FL.dateShort(e.date) + ' <span class="fuel-meta">' + new Date(e.date).getFullYear() + "</span>" +
        (e.station ? '<div class="fuel-meta station-line">' + FL.esc(e.station) + "</div>" : "") + "</td>" +
      '<td class="ta-r num">' + (e.odo === null ? "—" : FL.fmt(e.odo)) + "</td>" +
      '<td class="ta-r num" style="color:' + (r.dist ? "var(--ink-2)" : "var(--muted)") + '">' + (r.dist ? "+" + FL.fmt(r.dist) : "—") + "</td>" +
      '<td class="ta-r num">' + volumeCell + "</td>" +
      '<td>' + fuelCell + "</td>" +
      '<td><span class="badge ' + (e.full ? "full" : "part") + '">' + (e.full ? "полный" : "неполный") + "</span></td>" +
      '<td class="ta-r num">' + (ppl === null ? "—" : (e.vol2 > 0 ? "≈" : "") + FL.fmt(ppl, 2)) + "</td>" +
      '<td class="ta-r num">' + (e.cost === null ? "—" : FL.fmt(e.cost, 0)) + "</td>" +
      '<td class="ta-r num">' + (l100 === null ? "—" : FL.fmt(l100, 2) + " " + FL.esc(unit1) +
        (l100b === null ? "" : ' <span class="fuel-meta">+' + FL.fmt(l100b, 2) + " " + FL.esc(unit2) + "</span>")) + "</td>" +
      '<td class="row-actions">' +
        '<button class="icon-btn" type="button" data-act="edit" data-id="' + FL.esc(e.id) + '" aria-label="Изменить запись от ' + FL.dateFull(e.date) + '">' + FL.ICON_EDIT + "</button>" +
        '<button class="icon-btn" type="button" data-act="del" data-id="' + FL.esc(e.id) + '" aria-label="Удалить запись от ' + FL.dateFull(e.date) + '">' + FL.ICON_DEL + "</button>" +
      "</td></tr>";
  }).join("");
}
function renderDemoBanner(){
  var hasDemo = FL.store.activeList().some(function(e){ return e.demo; });
  FL.el("demoBanner").hidden = !hasDemo;
}
function renderStorageBanner(){
  var host = FL.el("storageBanner");
  if(!host) return;
  var msg = FL.storageWarning || "";
  host.hidden = !msg;
  if(!msg) return;
  host.innerHTML = "<span>" + FL.esc(msg) + "</span>" +
    '<button type="button" id="btnStorageExport">Сохранить копию</button>';
  var b = FL.el("btnStorageExport");
  if(b) b.onclick = function(){ FL.report.exportJSON(); };
}


/* Сезон плашки «Мой год на дороге»: 1 декабря — 31 января. Закрытие «×»
   живёт только до перезапуска, поэтому после возврата в приложение в
   праздничный период плашка снова видна. Старый ключ
   localStorage["fuel-log.yearBanner"] не читается и не удаляется. */
function yearBannerSeason(now){
  var m = now.getMonth();
  return m === 11 || m === 0;
}
function renderYearBanner(){
  var host = FL.el("yearBanner");
  if(!host) return;
  if(FL.yearBannerDismissed){ host.hidden = true; return; }
  var years = FL.analyze.yearsWithData ? FL.analyze.yearsWithData() : [];
  var show = yearBannerSeason(new Date()) && years.length > 0;
  host.hidden = !show;
  if(!show) return;
  var st = FL.analyze.yearStats(years[0]);
  if(!st || st.empty){ host.hidden = true; return; }
  /* 2.2.1: у гибрида литры и кВт·ч — оба значения, а не только литры. */
  var bits = [];
  if(st.litres > 0) bits.push(FL.fmt(st.litres, 1) + " л");
  if(st.energy > 0) bits.push(FL.fmt(st.energy, 1) + " кВт·ч");
  FL.el("yearBannerText").textContent = "Мой год на дороге: " + st.fills + " " +
    FL.plural(st.fills, "заправка", "заправки", "заправок") + " · " + bits.join(" + ");
}

function renderByStyle(){
  var a = FL.analyze.analyze();
  var style = FL.styleMode || FL.DEFAULT_STYLE || "classic";
  var classic = FL.el("dashClassic"), alt = FL.el("dashAlt");
  if(style === "classic"){
    if(classic) classic.hidden = false;
    if(alt) alt.hidden = true;
    renderVehicle();
    renderKpis(a);
    renderTank(a);
    renderOwnership();
    renderMainChart(a);
    renderMonths();
    renderBreakdown();
    renderTable(a);
  }else{
    if(classic) classic.hidden = true;
    if(alt) alt.hidden = false;
    if(!a.fills && alt){
      var em = emptyJournal(a);
      alt.innerHTML = "<div class='panel'><div class='st-empty'><b>" + FL.esc(em.title) + "</b><div>" + FL.esc(em.text) + "</div></div></div>";
    }else if(style === "gauges") renderGaugesStyle(a);
    else if(style === "buckets") renderBucketsStyle(a);
    else if(style === "diagnostic") renderDiagnosticStyle(a);
    else if(style === "compare") renderCompareStyle(a);
    else if(style === "panel") renderPanelStyle(a);
    else renderGaugesStyle(a);
  }
  renderDemoBanner();
  renderStorageBanner();
  renderReminderBanner();
  renderYearBanner();
}

function renderAll(){
  renderByStyle();
}

function commit(){
  FL.store.touch("commit");
  FL.log && FL.log("I", "commit: saving " + FL.entries.length + " entries, vehicle=" + FL.vehicle.id);
  FL.store.saveState("commit");
  renderAll();
  if(FL.widget) FL.widget.push();
  if(FL.notify) FL.notify.sync();
  FL.report.autoBackup();
}
