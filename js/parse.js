/* parse.js — разбор текста и голосовых фраз: числа словами, даты, заправка */
"use strict";

window.FL = window.FL || {};

function normalizeText(t){
  return String(t).toLowerCase().replace(/ё/g, "е").replace(/\u00a0/g, " ");
}
var NUM_WORDS = {
  "ноль":0,"нуль":0,"один":1,"одна":1,"одно":1,"два":2,"две":2,"три":3,"четыре":4,"пять":5,"шесть":6,"семь":7,"восемь":8,"девять":9,
  "десять":10,"одиннадцать":11,"двенадцать":12,"тринадцать":13,"четырнадцать":14,"пятнадцать":15,"шестнадцать":16,"семнадцать":17,"восемнадцать":18,"девятнадцать":19,
  "двадцать":20,"тридцать":30,"сорок":40,"пятьдесят":50,"шестьдесят":60,"семьдесят":70,"восемьдесят":80,"девяносто":90,
  "сто":100,"двести":200,"триста":300,"четыреста":400,"пятьсот":500,"шестьсот":600,"семьсот":700,"восемьсот":800,"девятьсот":900
};
var THOUSANDS = {"тысяча":1,"тысячи":1,"тысяч":1,"тысячу":1};
function isNumWord(w){
  var clean = w.replace(/[.,;:!?()«»"]/g, "");
  return NUM_WORDS[clean] !== undefined || THOUSANDS[clean] !== undefined || clean === "запятая";
}
function intFromWords(words){
  var total = 0, cur = 0;
  words.forEach(function(w){
    if(THOUSANDS[w]){ total += (cur || 1) * 1000; cur = 0; }
    else if(NUM_WORDS[w] !== undefined){ cur += NUM_WORDS[w]; }
  });
  return total + cur;
}
function wordsToNumber(words){
  var idx = words.indexOf("запятая");
  if(idx > 0 && idx < words.length - 1){
    return intFromWords(words.slice(0, idx)) + "." + intFromWords(words.slice(idx + 1));
  }
  return String(intFromWords(words));
}
function convertNumbers(text){
  var tokens = text.match(/\s+|\S+/g);
  if(!tokens) return text;
  var out = [];
  for(var i = 0; i < tokens.length; i++){
    if(!/^\s+$/.test(tokens[i]) && isNumWord(tokens[i])){
      var words = [], end = i, j = i;
      while(j < tokens.length){
        if(/^\s+$/.test(tokens[j])){ j++; continue; }
        if(!isNumWord(tokens[j])) break;
        var clean = tokens[j].replace(/[«»"()]/g, "");
        words.push(clean.replace(/[.,;:!?]/g, ""));
        end = j;
        var terminated = /[,;.!?]$/.test(clean);
        j++;
        if(terminated) break;
      }
      out.push(wordsToNumber(words));
      i = end;
    }else{
      out.push(tokens[i]);
    }
  }
  return out.join("");
}
function mergeThousands(t){
  var prev;
  do{
    prev = t;
    t = t.replace(/(^|[^\d.,-])(\d{1,3})[ \u2009](\d{3})(?![\d.,-])/g, "$1$2$3");
    t = t.replace(/(^|[^\d.,-])(\d{1,3})[,.](\d{3})(?![\d.,-])/g, "$1$2$3");
    t = t.replace(/(^|[^\d.,])(\d{1,3})-(\d{3})(?![\d.,])/g, "$1$2$3");
  }while(t !== prev);
  return t;
}
/* «78 рублей 77 копеек» — одна цена, а не два числа. Без склейки копейки
   отбрасывались, и сумма считалась по целой цене: 27 л × 78 = 2106 вместо
   2126,79. Дробь уже с разделителем («78,5 рублей 30 копеек») оставляем как
   есть — копейки тогда только уточнение. */
function mergeKopecks(t){
  return t.replace(/(\d+)([.,]\d{1,2})?\s*(руб(?:л[а-я]*)?|р\.?|₽)\s*(?:и\s+)?(\d{1,2})\s*коп(?:ейк[а-я]*|еек|\.)?(?![а-я])/g,
    function(all, rub, frac, word, kop){
      var val = frac ? rub + frac : rub + "." + (kop.length < 2 ? "0" + kop : kop);
      return val + " " + word;
    });
}
function parseDateText(text, now){
  var d;
  if(/позавчера/.test(text)){
    d = new Date(now.getTime()); d.setDate(d.getDate() - 2); return d;
  }
  if(/вчера/.test(text)){
    d = new Date(now.getTime()); d.setDate(d.getDate() - 1); return d;
  }
  var m = text.match(/(?:^|[^\d])(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?!\d)/);
  if(m){
    var day = parseInt(m[1], 10), mon = parseInt(m[2], 10);
    var year = m[3] ? parseInt(m[3], 10) : now.getFullYear();
    if(year < 100) year += 2000;
    if(day >= 1 && day <= 31 && mon >= 1 && mon <= 12){
      var dt = new Date(year, mon - 1, day, now.getHours(), now.getMinutes());
      if(!isNaN(dt.getTime()) && dt.getDate() === day) return dt;
    }
  }
  return now;
}

function speakFuelNames(t){
  return t
    .replace(/девяносто[\s-]*(пят[а-я]*|пять)(?![а-я])/g, "аи-95")
    .replace(/девяносто[\s-]*(восьм[а-я]*)(?![а-я])/g, "аи-98")
    .replace(/девяносто[\s-]*(втор[а-я]*)(?![а-я])/g, "аи-92")
    .replace(/(\bаи[\s-]*)?сот[а-я]*\b/g, "аи-100");
}

/* Объёмы, привязанные к названиям топлива: «40 литров 95-го», «газ 30 л».
   Каждый объём отдаётся ближайшему упоминанию топлива, поэтому заправку
   двумя видами можно распознать и в любом порядке слов. */
function fuelVolumes(text){
  var fuels = [];
  for(var i = 0; i < FL.FUELS.length; i++){
    var f = FL.FUELS[i];
    var m = f.re.exec(text);
    if(m) fuels.push({label: f.label, start: m.index, end: m.index + m[0].length});
  }
  if(fuels.length < 2) return [];

  var vols = [], re = /(\d+(?:[.,]\d+)?)\s*(?:литр[а-я]*|л|квт[\s·.\-]*ч|kwh)(?![а-я])/g, vm;
  while((vm = re.exec(text))){
    vols.push({vol: parseFloat(vm[1].replace(",", ".")), start: vm.index, end: vm.index + vm[0].length});
  }
  if(!vols.length) return [];

  /* Пары «топливо — объём» и выбор один-к-одному: при «95-й 40 литров,
     92-й 30 литров» локальная близость обманывает, а минимум суммарного
     расстояния даёт верное соответствие. */
  var pairs = [];
  fuels.forEach(function(f, fi){
    vols.forEach(function(v, vi){
      var d = v.start >= f.end ? v.start - f.end : (f.start >= v.end ? f.start - v.end : 0);
      if(d <= FL.PARSE_LIMITS.FUEL_VOL_WINDOW) pairs.push({fi: fi, vi: vi, d: d});
    });
  });

  var best = {count: -1, dist: Infinity, assign: []};
  var used = [];
  var stack = [];
  var dfs = function(fi, count, dist){
    if(fi === fuels.length){
      if(count > best.count || (count === best.count && dist < best.dist)){
        best = {count: count, dist: dist, assign: stack.slice()};
      }
      return;
    }
    dfs(fi + 1, count, dist);
    for(var pi = 0; pi < pairs.length; pi++){
      var p = pairs[pi];
      if(p.fi !== fi || used[p.vi]) continue;
      used[p.vi] = true;
      stack.push(p);
      dfs(fi + 1, count + 1, dist + p.d);
      stack.pop();
      used[p.vi] = false;
    }
  };
  dfs(0, 0, 0);

  var out = [];
  best.assign.forEach(function(p){
    out.push({label: fuels[p.fi].label, vol: vols[p.vi].vol, index: fuels[p.fi].start});
  });
  return out;
}

function parseFill(raw){
  var text = mergeKopecks(mergeThousands(convertNumbers(speakFuelNames(normalizeText(raw)))));
  var now = new Date();
  var res = {date: parseDateText(text, now), vol:null, vol2:null, odo:null, cost:null, ppl:null, fuel:null, fuel2:null, full:null, raw:text};
  var fuelSpan = null;
  for(var fi = 0; fi < FL.FUELS.length; fi++){
    var fm = text.match(FL.FUELS[fi].re);
    if(fm){
      res.fuel = FL.FUELS[fi].label;
      fuelSpan = [fm.index, fm.index + fm[0].length];
      break;
    }
  }
  if(/(не\s*полн|неполн|частичн|пол\s*бака|полбака|не\s*до\s*полн)/.test(text)) res.full = false;
  else if(/(полн|до\s*полн|под\s*пробку|полный\s*бак)/.test(text)) res.full = true;

  var numRe = /(\d+(?:[.,]\d+)?)/g, m, nums = [];
  while((m = numRe.exec(text))){
    if(fuelSpan && m.index >= fuelSpan[0] && m.index < fuelSpan[1]) continue;
    var val = parseFloat(m[0].replace(",", "."));
    if(!isFinite(val)) continue;
    var after = text.slice(m.index + m[0].length, m.index + m[0].length + FL.PARSE_LIMITS.NUM_CONTEXT).replace(/^\s+/, "");
    var before = text.slice(Math.max(0, m.index - FL.PARSE_LIMITS.NUM_CONTEXT), m.index);
    var role = null;
    if(/^за\s+литр|^за\s+квт|^₽\s*\/\s*л|^₽\s*\/\s*квт|^р\s*\/\s*л|^\/\s*л/.test(after)) role = "ppl";
    else if(/^(л|литр|литра|литров|л\.)(?![а-я])/.test(after) && val <= FL.PARSE_LIMITS.VOL_MAX_STATED) role = "vol";
    else if(/^(квт[\s·.\-]*ч|kwh|киловатт)(?![а-я])/.test(after) && val <= FL.PARSE_LIMITS.VOL_MAX_STATED) role = "vol";
    else if(/^(р|руб|руб\.|рублей|рубля|₽)(?![а-я])/.test(after)) role = "money";
    else if(/^(км|km)(?![а-я])/.test(after)) role = "odo";
    else if(/(пробег|одометр|спидометр|показани[ея]|общий|пробегу)\s*[:\-]?\s*$/.test(before)) role = "odo";
    else if(/(по|цена|стоимость\s*литра)\s*$/.test(before)) role = "ppl";
    else if(/(на|за|итого|сумма|заплатил|отдал|стоило)\s*$/.test(before)) role = "cost";
    nums.push({val: val, role: role, idx: m.index});
  }

  var pick = function(role){
    for(var i = 0; i < nums.length; i++) if(nums[i].role === role) return nums[i].val;
    return null;
  };
  var hasExplicitMoney = nums.some(function(n){ return n.role === "money"; });
  res.vol = pick("vol");
  res.cost = pick("cost");
  res.ppl = pick("ppl");
  res.odo = pick("odo");

  nums.forEach(function(n){
    if(n.role !== "money") return;
    if(n.val <= FL.PARSE_LIMITS.PPL_MAX){
      if(res.ppl === null) res.ppl = n.val;
      else if(res.cost === null) res.cost = n.val;
    }else if(res.cost === null){
      res.cost = n.val;
    }
  });

  var km = text.match(/(?:залил|залито|заправил\w*|вошло|объем|объём|количество)\D{0,12}(\d+(?:[.,]\d+)?)/);
  if(res.vol === null && km) res.vol = parseFloat(km[1].replace(",", "."));
  var kmo = text.match(/(?:пробег|одометр|спидометр)\D{0,12}(\d+(?:[.,]\d+)?)/);
  if(res.odo === null && kmo) res.odo = parseFloat(kmo[1].replace(",", "."));
  /* Ключевое слово суммы должно быть отдельным словом: иначе «залил» и «газа»
     дают ложное «за» и сумма берётся из литров или пробега. */
  var kmc = text.match(/(?:^|\s)(?:на|за|заплатил|отдал|стоимость|сумма|итого|чек)\s+\D{0,8}(\d+(?:[.,]\d+)?)/);
  if(res.cost === null && kmc) res.cost = parseFloat(kmc[1].replace(",", "."));

  var maxOdo = null;
  FL.store.activeList().forEach(function(e){ if(e.odo !== null && (maxOdo === null || e.odo > maxOdo)) maxOdo = e.odo; });

  var rest = nums.filter(function(n){ return !n.role; }).sort(function(a, b){ return b.val - a.val; });
  rest.forEach(function(n){
    if(res.odo === null && n.val >= FL.PARSE_LIMITS.ODO_BIG){ res.odo = n.val; return; }
    var looksOdo = n.val >= FL.PARSE_LIMITS.ODO_HINT && (maxOdo === null || n.val > maxOdo);
    if(res.odo === null && looksOdo){ res.odo = n.val; return; }
    if(hasExplicitMoney){ return; }
    if(res.ppl === null && res.cost === null && n.val >= FL.PARSE_LIMITS.PPL_MIN && n.val <= FL.PARSE_LIMITS.PPL_MAX){ res.ppl = n.val; return; }
    if(res.vol === null && n.val > 0 && n.val <= FL.PARSE_LIMITS.VOL_MAX_STATED){ res.vol = n.val; return; }
    if(res.cost === null){ res.cost = n.val; return; }
  });
  if(res.ppl !== null && res.ppl > FL.PARSE_LIMITS.PPL_MAX){
    if(res.cost === null) res.cost = res.ppl;
    res.ppl = null;
  }

  if(res.cost === null && res.ppl !== null && res.vol !== null) res.cost = res.ppl * res.vol;
  if(res.vol !== null && res.cost !== null) res.ppl = res.cost / res.vol;
  if(res.vol !== null && res.ppl !== null && res.cost === null) res.cost = res.ppl * res.vol;

  /* Два вида топлива в одной фразе: «40 литров 95-го и 30 литров газа».
     Основным считается тот, что уже распознан, иначе первый по тексту. */
  var explicitPpl = nums.some(function(n){ return n.role === "ppl"; });
  var mentions = fuelVolumes(text).filter(function(m){ return m.vol !== null && m.vol > 0 && m.vol <= FL.PARSE_LIMITS.VOL_MAX; });
  if(mentions.length >= 2){
    var primary = null, secondary = null, mi;
    for(mi = 0; mi < mentions.length; mi++){
      if(mentions[mi].label === res.fuel){ primary = mentions[mi]; break; }
    }
    if(!primary) primary = mentions[0];
    for(mi = 0; mi < mentions.length; mi++){
      if(mentions[mi] !== primary && mentions[mi].label !== primary.label){ secondary = mentions[mi]; break; }
    }
    if(secondary){
      res.fuel = primary.label;
      res.vol = primary.vol;
      res.fuel2 = secondary.label;
      res.vol2 = secondary.vol;
      if(res.cost !== null && !explicitPpl) res.ppl = null;
    }
  }

  if(res.vol !== null && (res.vol <= 0 || res.vol > FL.PARSE_LIMITS.VOL_MAX)) res.vol = null;
  if(res.vol2 !== null && (res.vol2 <= 0 || res.vol2 > FL.PARSE_LIMITS.VOL_MAX)){ res.vol2 = null; res.fuel2 = null; }
  if(res.vol2 === null) res.fuel2 = null;
  if(res.odo !== null && (res.odo < 0 || res.odo > FL.PARSE_LIMITS.ODO_MAX)) res.odo = null;
  if(res.cost !== null && (res.cost <= 0 || res.cost > FL.PARSE_LIMITS.COST_MAX)) res.cost = null;
  return res;
}

FL.parse = {
  normalizeText: normalizeText,
  parseFill: parseFill,
  parseDateText: parseDateText,
  convertNumbers: convertNumbers
};