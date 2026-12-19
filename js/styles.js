/* styles.js — альтернативные стили главного экрана: Слои, Баки, Диагностика, Сравнение, Пульт */
"use strict";

window.FL = window.FL || {};

/* ===== Стили главного экрана (2.0.1) ===== */
function maxTankCap(){
  return FL.analyze.maxTank ? FL.analyze.maxTank() : 60;
}
/* Единица главного вида: у электромобиля это кВт·ч, и подписывать его
   «л/100 км» нельзя. */
function styleFuel(a){
  return (a && a.featured && a.featured.label) ||
         (a && a.byFuel && a.byFuel[0] ? a.byFuel[0].label : "");
}
function styleUnit(a){ return FL.fuelUnit(styleFuel(a)); }
function stylePer100(a){ return FL.fuelPer100(styleFuel(a)); }
function stylePrice(a){ return FL.fuelPriceUnit(styleFuel(a)); }
/* Подпись «Залито»: фактический объём плюс расшифровка второго топлива. */
function fillsSub(a){
  var text = a.fills + " " + FL.plural(a.fills, "заправка", "заправки", "заправок") + " · по всем";
  if(a.totalVol2 > 0 && FL.vehicle.fuel2){
    text += " · " + FL.vehicle.fuel2 + " " + FL.fmt(a.totalVol2, 1) + " " + FL.fuelUnit(FL.vehicle.fuel2);
  }
  if(a.totalEnergy > 0 && a.totalLitres > 0){
    text += " · " + FL.fmt(a.totalEnergy, 1) + " кВт·ч";
  }
  return text;
}
function segStats(a, segs){
  var list = FL.store.activeList().slice().sort(function(x, y){ return FL.timeOf(x) - FL.timeOf(y); });
  var vol = 0, vol2 = 0, dist = 0, cost = 0, costVol = 0, fills = 0, mixed = false;
  segs.forEach(function(s){
    vol += s.vol;
    vol2 += s.vol2 || 0;
    dist += s.dist;
    var i0 = list.indexOf(s.from), i1 = list.indexOf(s.to);
    for(var k = i0 + 1; i0 >= 0 && k <= i1; k++){
      var e = list[k];
      if(!e) break;
      fills++;
      /* 2.2.1: сумму чека не выбрасываем (иначе «Траты» занизятся), но цену
         единицы из смеси литров и кВт·ч не выводим. */
      if(e.cost !== null){
        cost += e.cost;
        if(e.vol2 > 0) mixed = true;
        else costVol += e.vol;
      }
    }
  });
  return {
    vol: vol, vol2: vol2, dist: dist, fills: fills,
    /* 2.0.25: только литры своего вида — второй вид в подписи, но не в л/100. */
    l100: dist > 0 ? vol / dist * 100 : null,
    ppl: (!mixed && costVol > 0) ? cost / costVol : null,
    cost: cost > 0 ? cost : null,
    perKm: (dist > 0 && cost > 0) ? cost / dist : null
  };
}
function prevStats(a){
  if(!a.ff.length) return null;
  var segs = a.ff.slice(0, a.ff.length - 1);
  if(!segs.length) return null;
  return segStats(a, segs);
}
function curStats(a){
  if(!a.ff.length) return null;
  return segStats(a, [a.ff[a.ff.length - 1]]);
}
function stylePrev(a){
  var p = prevStats(a);
  return p && p.l100 !== null ? p.l100 : null;
}

function esc(s){ return FL.esc(s); }

function renderGaugesStyle(a){
  var host = FL.el("dashAlt");
  var prev = stylePrev(a);
  var parts = [];
  if(a.ff.length){
    parts = a.ff.slice(-6).map(function(s){ var h = FL.analyze.segmentHigh(s.l100, a.avg); return {v: s.l100, hi: h, tip: s.label + " " + FL.fmt(s.l100, 1) + (h ? " · проверьте" : "")}; });
  }else if(a.rows.length){
    parts = a.rows.filter(function(r){ return r.l100 !== null; }).slice(-6).map(function(r){
      var h = FL.analyze.segmentHigh(r.l100, a.avg);
      return {v: r.l100, hi: h, tip: FL.dateShort(r.e.date) + " " + FL.fmt(r.l100, 1) + (h ? " · проверьте" : "")};
    });
  }
  var bars = parts.length ? parts.map(function(p){
    // Высота нормируется по шкале 4…16 л/100 км и ограничивается 20…96 %:
    // при большом расходе столбик раньше вылезал из блока.
    var hgt = Math.max(20, Math.min(96, 35 + (p.v - 4) / 12 * 60));
    return "<i" + (p.hi ? " class='hi'" : "") + " title='" + esc(p.tip) + "' style='height:" + hgt.toFixed(1) + "%'></i>";
  }).join("") : "";
  var avgHtml = a.avg === null ? "—" : FL.fmt(a.avg, 2);
  var legend = "";
  if(a.avg !== null){
    legend = "<div class='st-layers-legend'><span><s style='background:#6c7363'></s>прошлый " + (prev === null ? "—" : FL.fmt(prev, 2)) + "</span>" +
      "<span><s style='background:#e8c547'></s>текущий " + avgHtml + "</span></div>" +
      "<div class='st-layers-legend'><span><s style='background:var(--danger)'></s>выше среднего на " + anomalyMarginPct() + "% — проверьте</span></div>";
  }
  host.innerHTML =
    "<section class='panel'>" +
      "<div class='hero-copy' style='padding:16px 18px'>" +
        "<div class='eyebrow'>Средний расход</div>" +
        "<div class='hero-value'><span class='big num' style='font-size:46px'>" + avgHtml + "</span><span class='unit'>" + esc(stylePer100(a)) + "</span></div>" +
        legend +
      "</div>" +
      "<div class='st-perfill' id='stPerfill'>" + bars + "</div>" +
      "<div class='hero-meta' style='padding:0 18px 14px'>" +
        "<span class='pill" + (a.delta !== null && a.delta > 0 ? " up" : (a.delta !== null && a.delta < 0 ? " down" : "")) + "'>" +
        (a.delta === null ? (a.ff.length ? "первый замер" : "нет данных") : (a.delta > 0 ? "▲ " : "▼ ") + FL.fmt(Math.abs(a.delta), 2) + " к прошлому отрезку") +
        "</span><span id='methodNote2' class=''>" + FL.analyze.methodLabel(a) + "</span></div>" +
    "</section>" +
    "<div class='st-grid'>" +
      stTile("Пробег", a.totalDist === null || a.totalDist <= 0 ? "—" : FL.fmt(a.totalDist), "км", a.odoMin !== null ? FL.fmt(a.odoMin) + " → " + FL.fmt(a.odoMax) + " км" : "укажите пробег") +
      stTile("Залито", a.fills ? FL.fmt(a.totalEnergy > 0 && !a.totalLitres ? a.totalEnergy : a.totalLitres, 1) : "—", styleUnit(a), a.fills ? fillsSub(a) : "пока пусто") +
      stTile("Расходы", a.totalCost ? FL.fmt(Math.round(a.totalCost)) : "—", "₽", a.fills ? "по всем · чек " + FL.fmt(Math.round(a.totalCost / FL.analyze.countCosted()), 0) + " ₽" : "—") +
      stTile("Цена км", a.costPerKm === null ? "—" : FL.fmt(a.costPerKm, 2), "₽/км", a.avgPrice === null ? "—" : "по полным · " + (priceOwner(a) ? priceOwner(a) + " " : "") + FL.fmt(a.avgPrice, 2) + " " + stylePrice(a)) +
    "</div>" + basisNoteHtml(a);
}
function stTile(l, v, u, sub){
  return "<div class='st-tile panel'><div class='tl'>" + esc(l) + "</div><div class='tv'>" + v + (u ? "<small>" + esc(u) + "</small>" : "") + "</div><div class='ts'>" + esc(sub || "") + "</div></div>";
}
/* При двух видах топлива avgPrice — цена доминантного вида, поэтому подпись
   называет вид: иначе «средняя цена 78,34 ₽/л» выглядит общей для бензина и газа. */
function priceOwner(a){
  if(!a || !a.byFuel || a.byFuel.length < 2) return "";
  var f = a.featured || a.byFuel[0];
  return f ? f.label : "";
}

function renderBucketsStyle(a){
  var host = FL.el("dashAlt");
  var cap = maxTankCap();
  /* У электромобиля «баки» — это батареи: считаем кВт·ч, а не литры.
     Раньше фолбэк a.totalLitres || a.totalVol молча делил кВт·ч на литры. */
  var energy = styleFuel(a) && FL.isEnergy(styleFuel(a));
  var vol = energy ? (a.totalEnergy || 0) : (a.totalLitres || 0);
  var unit = styleUnit(a);
  var word = energy ? "заряда" : "бака";
  var money = Math.round(a.totalCost || 0);
  var full = Math.floor(vol / cap), rem = vol - full * cap;
  var tanks = [];
  for(var i = 0; i < full; i++) tanks.push(1);
  if(rem > 0.05) tanks.push(rem / cap);
  if(!tanks.length) tanks.push(0);
  while(tanks.length < 3) tanks.push(0);
  var barRows = tanks.map(function(w, idx){
    var cls = w > 0.9 ? "on" : (w > 0 ? "p" : "");
    return "<i class='" + cls + "' title='" + (energy ? "Батарея " : "Бак ") + (idx + 1) + " · " + FL.fmt(w * cap, 1) + " " + esc(unit) + "'></i>";
  }).join("");
  var primary = a.featured || (a.byFuel && a.byFuel[0]) || null;
  var avgHtml = primary && primary.avg !== null ? FL.fmt(primary.avg, 2) : "—";
  host.innerHTML =
    "<section class='panel'>" +
      "<div class='hero-copy' style='padding:16px 18px'>" +
        "<div class='eyebrow'>Сожжено за период</div>" +
        "<div class='st-big'>" + FL.fmt(vol / cap, 1) + " <small>" + word + " · " + FL.fmt(vol, 1) + " " + esc(unit) + "</small></div>" +
        "<span class='st-pill'>≈ " + FL.fmt(money, 0) + " ₽</span>" +
        "<div class='st-tanks'>" + barRows + "</div>" +
        "<div class='hero-meta'><span id='methodNote3'>" + (energy ? "Батарея " : "Бак ") + FL.fmt(cap, 0) + " " + esc(unit) + " · средний расход " + avgHtml + " " + esc(stylePer100(a)) + "</span></div>" +
      "</div>" +
    "</section>" +
    "<div class='st-grid'>" +
      stTile(energy ? "Полных зарядов" : "Полных баков", String(full), "", rem > 0.05 ? "и ещё " + FL.fmt(rem, 1) + " " + unit : "ровно по " + word) +
      stTile("Дорога до дачи", "≈ " + FL.fmt(cap, 0) + " " + unit, "", "1 " + word + " · ≈ " + FL.fmt(Math.round(cap * (a.avgPrice || 0)), 0) + " ₽") +
      stTile("До работы и обратно", "≈ " + FL.fmt(Math.max(3.4, (primary ? primary.avg : 0) / 100 * 40), 1), unit, "на день") +
      stTile("Стоимость", FL.fmt(money, 0), "₽", "за " + a.fills + " " + FL.plural(a.fills, "заправку", "заправки", "заправок")) +
    "</div>" + basisNoteHtml(a);
}

function renderDiagnosticStyle(a){
  var host = FL.el("dashAlt");
  var avgHtml = a.avg === null ? "—" : FL.fmt(a.avg, 2);
  var prev = stylePrev(a);
  var margin = anomalyMarginPct();
  var growPct = (prev && a.avg !== null && prev > 0) ? (a.avg - prev) / prev * 100 : 0;
  var warn = a.avg !== null && prev !== null && growPct > margin;
  var alerts = "";
  if(warn){
    alerts += "<div class='st-alert warn'><div class='at'>Расход выше вашего среднего на " + FL.fmt(growPct, 0) + "% — проверьте</div>" +
      "Давление в шинах и воздушный фильтр — частые причины роста." +
      "<div class='af'>Сейчас " + avgHtml + " " + esc(stylePer100(a)) + " · прошлые отрезки " + FL.fmt(prev, 2) + "</div></div>";
  }else if(a.avg !== null){
    alerts += "<div class='st-alert info'><div class='at'>Расход на уровне вашего среднего</div>" +
      "Сейчас " + avgHtml + " " + esc(stylePer100(a)) + (prev !== null ? " · прошлые отрезки " + FL.fmt(prev, 2) : "") + ".</div>";
  }
  /* Совет про прогрев относится к двигателю: электромобилю он не подходит. */
  if(!FL.isEnergy(styleFuel(a))){
    alerts += "<div class='st-alert info'><div class='at'>Короткие поездки и зимний прогрев</div>" +
      "Дорога короче 5 км и долгий прогрев на месте поднимают средний расход на 1–3 л/100 км: двигатель не успевает выйти на рабочую температуру. Зимой это нормально." +
      "<div class='af'>Совет: не грейте долго на месте, начинайте движение плавно.</div></div>";
  }
  alerts += "<div class='st-alert info'><div class='at'>Цена " + (a.avgPrice === null ? "—" : FL.fmt(a.avgPrice, 2) + " " + stylePrice(a)) + "</div>" +
    "Средний чек " + FL.fmt(Math.round(a.totalCost || 0), 0) + " ₽ за период." +
    "<div class='af'>" + a.fills + " " + FL.plural(a.fills, "заправка", "заправки", "заправок") + " с ценой</div></div>";
  host.innerHTML =
    "<section class='panel'>" +
      "<div class='hero-copy' style='padding:16px 18px'>" +
        "<div class='eyebrow'>Средний расход</div>" +
        "<div class='hero-value'><span class='big num' style='font-size:46px'>" + avgHtml + "</span><span class='unit'>" + esc(stylePer100(a)) + "</span></div>" +
        "<div class='alerts' style='margin-top:14px'>" + alerts + "</div>" +
      "</div>" +
    "</section>" +
    "<div class='st-grid'>" +
      stTile("Пробег", a.totalDist === null || a.totalDist <= 0 ? "—" : FL.fmt(a.totalDist), "км", a.odoMin !== null ? FL.fmt(a.odoMin) + " → " + FL.fmt(a.odoMax) + " км" : "укажите пробег") +
      stTile("Залито", a.fills ? FL.fmt(a.totalEnergy > 0 && !a.totalLitres ? a.totalEnergy : a.totalLitres, 1) : "—", styleUnit(a), a.fills ? fillsSub(a) : "пока пусто") +
      stTile("Расходы", a.totalCost ? FL.fmt(Math.round(a.totalCost)) : "—", "₽", "по всем · чеков " + FL.analyze.countCosted()) +
      stTile("Цена км", a.costPerKm === null ? "—" : FL.fmt(a.costPerKm, 2), "₽/км", a.avgPrice === null ? "—" : "по полным · " + (priceOwner(a) ? priceOwner(a) + " " : "") + FL.fmt(a.avgPrice, 2) + " " + stylePrice(a)) +
    "</div>" + basisNoteHtml(a);
}

function renderCompareStyle(a){
  var host = FL.el("dashAlt");
  var past = prevStats(a), now = curStats(a);
  function cmpRow(name, valA, valB, fmt2){
    var A = (valA === null || valA === undefined) ? "—" : (fmt2 ? fmt2(valA) : FL.fmt(valA, 2));
    var B = (valB === null || valB === undefined) ? "—" : (fmt2 ? fmt2(valB) : FL.fmt(valB, 2));
    var d = (valA !== null && valA !== undefined && valB !== null && valB !== undefined) ? valB - valA : null;
    var cls = d === null ? "" : (d >= 0 ? "st-delta-up" : "st-delta-down");
    var sym = d === null ? "" : (d >= 0 ? "▲ " : "▼ ");
    var txt = d === null ? "" : (Math.abs(d) >= 1000 ? FL.fmt(Math.round(Math.abs(d) / 1000)) + "к" : FL.fmt(Math.round(Math.abs(d) * 100) / 100, Math.abs(d) < 10 ? 2 : 0));
    return "<div class='st-cmp-row'><span>" + esc(name) + "</span><b>" + A + "</b><b>" + B + "</b><b class='" + cls + "'>" + sym + txt + "</b></div>";
  }
  var rows = cmpRow("Расход", past && past.l100, now && now.l100) +
    cmpRow("Цена", past && past.ppl, now && now.ppl) +
    cmpRow("Траты", past && past.cost, now && now.cost, function(v){ return FL.fmt(Math.round(v / 1000)) + "к ₽"; }) +
    cmpRow("Пробег", past && past.dist, now && now.dist, function(v){ return FL.fmt(v) + " км"; }) +
    cmpRow("Цена км", past && past.perKm, now && now.perKm);
  var note = (past && now) ? "прошлые отрезки ↦ последний" : "нужно два отрезка полного бака";
  host.innerHTML =
    "<div class='panel'>" +
      "<div class='panel-head'><h2>Сравнение периодов</h2><span class='aside-note'>" + note + "</span></div>" +
      "<div class='st-cmp-head'><span>Показатель</span><b>ранее</b><b>сейчас</b><b>Δ</b></div>" +
      "<div class='st-cmp-rows'>" + rows + "</div>" +
      "</div>" +
    "<div class='st-grid'>" +
      stTile("Заправок сейчас", String(now ? now.fills : 0), "", past ? "в прошлом периоде " + past.fills : "нет прошлого периода") +
      stTile("Средний расход", a.avg === null ? "—" : FL.fmt(a.avg, 2), stylePer100(a), FL.analyze.methodLabel(a)) +
      stTile("Средняя цена", a.avgPrice === null ? "—" : FL.fmt(a.avgPrice, 2), stylePrice(a), "по всем заправкам" + (priceOwner(a) ? " · " + priceOwner(a) : "")) +
      stTile("Цена километра", a.costPerKm === null ? "—" : FL.fmt(a.costPerKm, 2), "₽/км", FL.analyze.methodLabel(a) + " · всего " + FL.fmt(a.totalCost ? Math.round(a.totalCost) : 0, 0) + " ₽") +
    "</div>" + basisNoteHtml(a);
}

function renderPanelStyle(a){
  var host = FL.el("dashAlt");
  var out = "";
  var prev = stylePrev(a);
  var drift = (prev !== null && a.avg !== null) ? a.avg - prev : null;
  var pls = [];
  if(a.avg === null){
    pls.push({cls:"ok", title:"Нет данных о расходе", d:"Добавьте две заправки с пробегом — появится оценка."});
  }else if(drift !== null && drift < 0){
    pls.push({cls:"ok", title:"Расход в норме", d:"Сейчас " + FL.fmt(a.avg, 2) + " " + esc(stylePer100(a)) + " · ниже прошлого на " + FL.fmt(Math.abs(drift), 2)});
  }else if(drift !== null && drift > anomalyMarginPct() * 0.01 * prev){
    pls.push({cls:"warn", title:"Расход растёт — проверьте", d:"Сейчас " + FL.fmt(a.avg, 2) + " " + esc(stylePer100(a)) + ", выше среднего на " + FL.fmt(drift / prev * 100, 0) + "%"});
  }else{
    pls.push({cls:"ok", title:"Расход в норме", d:"Сейчас " + FL.fmt(a.avg, 2) + " " + esc(stylePer100(a)) + " — в пределах вашего среднего"});
  }
  pls.push({cls:a.avgPrice !== null && a.avgPrice > 60 ? "warn" : "ok", title:"Цена " + (a.avgPrice === null ? "топлива" : FL.fmt(a.avgPrice, 2) + " " + stylePrice(a)), d:a.avgPrice === null ? "нет данных о цене" : "≈ " + FL.fmt(Math.round(a.totalCost || 0), 0) + " ₽ за период"});
  var hot = FL.store.activeReminders().filter(function(r){ return FL.analyze.reminderStatus(r, a).level > 0; });
  pls.push({cls: hot.length ? "bad" : "ok", title: hot.length ? "Пора по срокам" : "Сроки в норме", d: hot.length ? hot.slice(0,3).map(function(r){ return esc(r.title) + " — " + esc(FL.analyze.reminderStatus(r, a).text); }).join("; ") : "напоминания не горят"});
  out = pls.map(function(p){
    return "<div class='st-pl " + p.cls + "'><div class='q'><span class='dot'></span>" + esc(p.title) + "</div><div class='d'>" + p.d + "</div></div>";
  }).join("");
  if(out){
    host.innerHTML = "<div class='panel'><div class='panel-head'><h2>Пульт</h2><span class='aside-note'>Три ответа вместо отчёта</span></div><div style='padding:12px 16px 16px'>" + out + "</div></div>" + basisNoteHtml(a);
  }else{
    host.innerHTML = "<div class='st-empty'>Нет данных — добавьте заправки.</div>";
  }
}
