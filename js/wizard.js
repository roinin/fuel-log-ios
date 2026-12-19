/* wizard.js — мастер ввода, фото чека, справка «Как писать» */
"use strict";

window.FL = window.FL || {};

function readPhoto(file, cb){
  if(!file || !/^image\//.test(file.type)){ FL.toast("Нужен файл изображения"); return; }
  var reader = new FileReader();
  reader.onload = function(){
    var img = new Image();
    img.onload = function(){
      var max = 1000, w = img.width, h = img.height;
      if(w > h && w > max){ h = Math.round(h * max / w); w = max; }
      else if(h >= w && h > max){ w = Math.round(w * max / h); h = max; }
      try{
        var c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        var q = 0.65, out = c.toDataURL("image/jpeg", q);
        while(FL.photoBytes(out) > FL.SYSTEM.MAX_PHOTO_BYTES && q > 0.3){
          q = Math.round((q - 0.1) * 100) / 100;
          out = c.toDataURL("image/jpeg", q);
        }
        if(FL.photoBytes(out) > FL.SYSTEM.MAX_PHOTO_BYTES){
          FL.toast("Фото слишком большое — выберите меньшее");
          return;
        }
        cb(out);
      }catch(err){
        FL.err("PHOTO_FAILED", "readPhoto", err);
        FL.toast("Не удалось обработать фото");
      }
    };
    img.onerror = function(){ FL.toast("Не удалось открыть фото"); };
    img.src = reader.result;
  };
  reader.onerror = function(){ FL.toast("Не удалось прочитать файл"); };
  reader.readAsDataURL(file);
}
function openPhoto(src){
  var img = FL.el("photoImage");
  if(!img || !src) return;
  img.src = src;
  var d = FL.el("photoDialog");
  FL.openDialog(d);
}
function helpContent(){
  return '<div class="wiz-body" style="justify-content:flex-start">' +
    '<div class="wiz-v">Как вносить заправку</div>' +
    '<div style="font-size:13.5px;color:var(--ink-2);line-height:1.5">' +
    'Нажмите <b>«+»</b> — откроется пошаговый ввод: пробег, объём (литры или кВт·ч), топливо, цена за единицу, полный бак или нет, АЗС. Сумма считается сама.' +
    '<br><br>Удерживайте <b>«+»</b> и говорите одной фразой: «пробег сорок тысяч пятьсот пятнадцать, сорок один литр девяносто пятого, полный, семьдесят восемь рублей». Числа можно словами.' +
    '<br><br>Если что-то не распозналось, откроется тот же пошаговый ввод с подставленными значениями — поправьте и сохраните.' +
    '</div></div>';
}

/* ---- Мастер ввода ---- */
var wiz = {step: 0, data: {odo: null, vol: null, fuel: "АИ-95", ppl: null, full: true, photo: null, vol2: null, fuel2: "", ppl2: null, station: ""}};
function wizVehicleFuel(){ return (FL.vehicle && FL.vehicle.fuel) || "АИ-95"; }
function wizVehicleFuel2(){ return (FL.vehicle && FL.vehicle.fuel2) || ""; }
/* «КВт·ч» показываем только тому, у кого он есть в настройках авто или уже
   выбран в записи: бензиновому авто энергетический вид в списке не нужен. */
function wizFuelAllowed(f){
  if(!FL.isEnergy(f)) return true;
  var car = [wizVehicleFuel(), wizVehicleFuel2()];
  return car.indexOf(f) >= 0 || !!(wiz.data && (wiz.data.fuel === f || wiz.data.fuel2 === f));
}
function openWizard(prefill){
  var carFuel = wizVehicleFuel(), carFuel2 = wizVehicleFuel2();
  /* Если у авто два вида, основным всегда идёт топливо из настроек, а не метка
     прошлой записи: иначе после заправки газом «основным» становился газ,
     второе поле исчезало и газовый объём было некуда вписать (2.0.23). */
  wiz.data = {
    odo: null, vol: null, fuel: carFuel2 ? carFuel : (lastFuel() || carFuel), ppl: null, full: true, photo: null,
    vol2: null, fuel2: carFuel2, ppl2: null, station: FL.store.lastStation()
  };
  if(prefill){
    for(var k in prefill){ if(prefill[k] !== null && prefill[k] !== undefined) wiz.data[k] = prefill[k]; }
  }
  /* Фолбэк — топливо авто, а не «АИ-95»: у электромобиля основной вид другой. */
  if(!FL.FUEL_COLORS[wiz.data.fuel]) wiz.data.fuel = FL.FUEL_COLORS[carFuel] ? carFuel : "АИ-95";
  if(wiz.data.fuel2 && (!FL.FUEL_COLORS[wiz.data.fuel2] || wiz.data.fuel2 === wiz.data.fuel)){
    wiz.data.fuel2 = "";
  }
  wiz.step = 0;
  wiz.help = false;
  wiz.odoOk = false;
  FL.el("sheetWrap").hidden = false;
  renderWizard();
}
function closeWizard(){ FL.el("sheetWrap").hidden = true; }
function wizFuelOptions(selected, second){
  var out = [];
  if(second) out.push({label:"Нет", value:"", on:!selected});
  for(var i = 0; i < FL.FUEL_LIST.length; i++){
    var f = FL.FUEL_LIST[i];
    if(second && f === wiz.data.fuel) continue;
    if(!wizFuelAllowed(f)) continue;
    out.push({label:f, value:f, on:selected === f});
  }
  var attr = second ? "data-fuel2" : "data-fuel";
  return out.map(function(o){
    return '<button type="button" class="fuel-opt ' + (o.on ? "on" : "") + '" ' + attr + '="' + FL.esc(o.value) + '">' + FL.esc(o.label) + "</button>";
  }).join("");
}
function wizNumberField(id, value, unit){
  var v = (value !== null && value !== undefined ? FL.num(value) : null);
  return '<label class="field"><input id="' + FL.esc(id) + '" type="number" inputmode="decimal" step="0.01" value="' + (v !== null ? v : "") + '"><span class="unit">' + FL.esc(unit) + "</span></label>";
}
function renderWizard(){
  var d = wiz.data, s = wiz.step, html = "";
  var dots = "";
  for(var i = 0; i < 5; i++) dots += '<i class="' + (i <= s ? "on" : "") + '"></i>';
  FL.el("wizDots").innerHTML = dots;

  if(s === 0){
    var lastOdo = FL.analyze.maxOdoValue();
    var odoVal = (d.odo !== null ? FL.num(d.odo) : null);
    html = '<div class="wiz-q">Пробег сейчас</div>' +
      '<label class="field"><input id="wizInput" type="number" inputmode="numeric" step="1" value="' + (odoVal !== null ? odoVal : "") + '"><span class="unit">км</span></label>' +
      (lastOdo !== null ? '<div class="wiz-hint">в прошлый раз: ' + FL.fmt(lastOdo) + ' км — поправьте, если больше</div>' : "");
  }else if(s === 1){
    var u1 = FL.fuelUnit(d.fuel), u2 = FL.fuelUnit(d.fuel2);
    html = '<div class="wiz-q">Сколько залито' + (d.fuel2 ? " · " + FL.esc(d.fuel) : "") + "</div>" +
      wizNumberField("wizInput", d.vol, u1);
    if(d.fuel2){
      html += '<div class="wiz-q wiz-sub">Второе топливо · ' + FL.esc(d.fuel2) + "</div>" +
        wizNumberField("wizInput2", d.vol2, u2) +
        '<div class="wiz-hint">Заполните только то топливо, которое заливали. Пустое поле — значит этого топлива в чеке нет.</div>';
    }
  }else if(s === 2){
    html = '<div class="wiz-q">Топливо</div><div class="fuel-grid">' + wizFuelOptions(d.fuel, false) + "</div>";
    if(wizVehicleFuel2()){
      html += '<div class="wiz-q wiz-sub">Второе топливо</div><div class="fuel-grid">' + wizFuelOptions(d.fuel2, true) + "</div>";
    }
  }else if(s === 3){
    /* Цена спрашивается только для того топлива, у которого есть объём:
       при заправке одним газом поле бензина не показываем и не требуем. */
    if(d.vol > 0){
      var pu1 = FL.fuelUnit(d.fuel);
      var sum = (d.ppl !== null && d.vol) ? d.ppl * d.vol : null;
      html += '<div class="wiz-q">Цена за ' + FL.esc(pu1) + (d.fuel2 ? " · " + FL.esc(d.fuel) : "") + "</div>" +
        wizNumberField("wizInput", d.ppl, "₽/" + pu1) +
        (sum ? '<div class="wiz-hint">' + FL.esc(d.fuel) + ": " + FL.fmt(d.vol, 1) + " " + FL.esc(pu1) + " ≈ " + FL.fmt(Math.round(sum)) + " ₽</div>" : "");
    }
    if(d.vol2 > 0){
      var pu2 = FL.fuelUnit(d.fuel2);
      var sum2 = (d.ppl2 !== null && d.vol2) ? d.ppl2 * d.vol2 : null;
      html += '<div class="wiz-q' + (d.vol > 0 ? " wiz-sub" : "") + '">Цена за ' + FL.esc(pu2) + ' · ' + FL.esc(d.fuel2) + "</div>" +
        wizNumberField("wizInput2", d.ppl2, "₽/" + pu2) +
        (sum2 ? '<div class="wiz-hint">' + FL.esc(d.fuel2) + ": " + FL.fmt(d.vol2, 1) + " " + FL.esc(pu2) + " ≈ " + FL.fmt(Math.round(sum2)) + " ₽</div>" : "");
    }
    if(d.vol > 0 && d.vol2 > 0 && (d.ppl !== null || d.ppl2 !== null)){
      var total = (d.ppl || 0) * d.vol + (d.ppl2 || 0) * d.vol2;
      html += '<div class="wiz-hint">итого за чек ≈ ' + FL.fmt(Math.round(total)) + " ₽</div>";
    }
  }else{
    html = '<div class="wiz-q">Бак</div><div class="two-big">' +
      '<button type="button" class="' + (d.full ? "on" : "") + '" data-full="1">Полный</button>' +
      '<button type="button" class="' + (!d.full ? "on" : "") + '" data-full="0">Неполный</button></div>' +
      '<label class="field"><input id="wizStation" type="text" maxlength="40" placeholder="Лукойл, М-4" value="' + FL.esc(d.station || "") + '"><span class="unit">АЗС</span></label>' +
      '<div class="wiz-photo">' +
        '<label class="ghost">Сфотографировать<input type="file" id="wizPhotoCam" accept="image/*" capture="environment" hidden></label>' +
        '<label class="ghost">Из файлов<input type="file" id="wizPhoto" accept="image/*" hidden></label>' +
      '</div>' +
      (d.photo ? '<div class="wiz-hint">Фото чека прикреплено</div><img class="photo-view" style="max-height:150px" src="' + FL.esc(d.photo) + '" alt="Фото чека">' : "");
  }
  FL.el("wizBody").innerHTML = html;
  var bindPhoto = function(id){
    var inp = FL.el(id);
    if(!inp) return;
    inp.onchange = function(ev){
      var file = ev.target.files && ev.target.files[0];
      if(!file) return;
      readPhoto(file, function(dataUrl){ wiz.data.photo = dataUrl; FL.log && FL.log("I", "photo: attached chars=" + dataUrl.length); renderWizard(); });
    };
  };
  bindPhoto("wizPhoto");
  bindPhoto("wizPhotoCam");
  /* Поле АЗС живёт вне wiz.data до сохранения, а шаг 4 перерисовывается при
     «Полный/Неполный» и прикреплении фото — без синхронизации набранное
     терялось (баг 2.2.0). */
  var stInp = FL.el("wizStation");
  if(stInp) stInp.oninput = function(){ wiz.data.station = stInp.value; };
  FL.el("wizBack").style.visibility = s === 0 ? "hidden" : "visible";
  FL.el("wizNext").textContent = s === 4 ? "Сохранить" : "Далее";
  var inp = FL.el("wizInput") || FL.el("wizInput2");
  if(inp){ setTimeout(function(){ inp.focus(); if(s === 0){ try{ inp.select(); }catch(err){} } }, 80); }
  /* Виджет «Два топлива»: тап «+ Газ» открывает мастер и ставит курсор
     во второе поле, чтобы не искать его вручную. */
  if(s === 1 && wiz.data.focusSecond){
    var inp2 = FL.el("wizInput2");
    if(inp2){
      wiz.data.focusSecond = false;
      setTimeout(function(){ inp2.focus(); }, 80);
    }
  }
}
function wizNext(){
  var d = wiz.data, s = wiz.step;
  if(wiz.help){ closeWizard(); wiz.help = false; return; }
  if(s === 0){
    var v = parseFloat((FL.el("wizInput") || {}).value);
    if(!isFinite(v) || v <= 0){ FL.log && FL.log("W", "wizard: step0 invalid odo '" + ((FL.el("wizInput") || {}).value) + "'"); FL.toast("Введите пробег"); return; }
    if(FL.analyze.maxOdoValue() !== null && v < FL.analyze.maxOdoValue()){ FL.log && FL.log("W", "wizard: odo " + v + " < last " + FL.analyze.maxOdoValue()); FL.toast("Пробег меньше прошлого (" + FL.fmt(FL.analyze.maxOdoValue()) + " км)"); return; }
    var jump = FL.analyze.maxOdoValue() !== null ? v - FL.analyze.maxOdoValue() : 0;
    if(jump > 3000 && !wiz.odoOk){
      wiz.odoOk = true;
      FL.log && FL.log("W", "wizard: big odo jump " + jump + " km, needs confirm");
      FL.toast("С прошлой заправки " + FL.fmt(jump) + " км — нажмите «Далее» ещё раз, если так и есть");
      return;
    }
    wiz.odoOk = false;
    d.odo = v;
    FL.log && FL.log("I", "wizard: step0 odo=" + v);
  }else if(s === 1){
    var volMax = (FL.PARSE_LIMITS && FL.PARSE_LIMITS.VOL_MAX) || 400;
    var volRaw = parseFloat((FL.el("wizInput") || {}).value);
    var vol2El = FL.el("wizInput2");
    var vol2Raw = vol2El ? parseFloat(vol2El.value) : NaN;
    d.vol = isFinite(volRaw) && volRaw > 0 ? Math.min(volMax, volRaw) : 0;
    d.vol2 = (d.fuel2 && isFinite(vol2Raw) && vol2Raw > 0) ? Math.min(volMax, vol2Raw) : 0;
    if(!(d.vol > 0) && !(d.vol2 > 0)){
      FL.log && FL.log("W", "wizard: step1 no volumes");
      FL.toast("Введите объём хотя бы одного топлива");
      return;
    }
    if(!(d.vol2 > 0)) d.ppl2 = null;
    FL.log && FL.log("I", "wizard: step1 vol=" + d.vol + (d.vol2 ? " vol2=" + d.vol2 : ""));
  }else if(s === 3){
    if(d.vol > 0){
      var ppl = parseFloat((FL.el("wizInput") || {}).value);
      if(!isFinite(ppl) || ppl <= 0){
        FL.log && FL.log("W", "wizard: step3 invalid ppl");
        FL.toast("Введите цену за " + FL.fuelUnit(d.fuel));
        return;
      }
      d.ppl = ppl;
    }else{
      d.ppl = null;
    }
    if(d.vol2 > 0){
      var ppl2El = FL.el("wizInput2");
      var ppl2 = ppl2El ? parseFloat(ppl2El.value) : NaN;
      if(!isFinite(ppl2) || ppl2 <= 0){
        FL.log && FL.log("W", "wizard: step3 invalid ppl2");
        FL.toast("Введите цену за " + FL.fuelUnit(d.fuel2) + " · " + d.fuel2);
        return;
      }
      d.ppl2 = ppl2;
    }else{
      d.ppl2 = null;
    }
    FL.log && FL.log("I", "wizard: step3 ppl=" + d.ppl + (d.vol2 > 0 ? " ppl2=" + d.ppl2 : ""));
  }else if(s === 4){
    var stEl = FL.el("wizStation");
    d.station = FL.store.normalizeStation(stEl ? stEl.value : "");
  }
  if(s < 4){ wiz.step++; renderWizard(); return; }
  /* Одна строка журнала — один вид топлива: цена литра, литры и расход
     считаются по каждому виду отдельно, пробег у строк может совпадать. */
  var date = FL.isoLocal(new Date());
  var photo = FL.store.sanitizePhoto(d.photo);
  var station = FL.store.normalizeStation(d.station);
  var list = [];
  if(d.vol > 0){
    list.push({id: FL.uid(), date: date, odo: d.odo, vol: d.vol, fuel: d.fuel,
      full: d.full, cost: Math.round(d.ppl * d.vol * 100) / 100, photo: photo, station: station});
  }
  if(d.vol2 > 0){
    /* Фото чека храним один раз — на первой строке пары (лимит 2 МБ). */
    list.push({id: FL.uid(), date: date, odo: d.odo, vol: d.vol2, fuel: d.fuel2 || wizVehicleFuel2(),
      full: d.full, cost: Math.round(d.ppl2 * d.vol2 * 100) / 100, photo: list.length ? "" : photo, station: station});
  }
  FL.saveEntries ? FL.saveEntries(list) : FL.saveEntry(list[0]);
  FL.log && FL.log("I", "wizard: SAVED odo=" + d.odo + " rows=" +
    list.map(function(e){ return e.fuel + " " + e.vol + "×" + (e.cost || 0); }).join(" + ") +
    " full=" + d.full);
  closeWizard();
}
