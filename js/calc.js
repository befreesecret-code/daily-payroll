// 급여 계산기: 근무 기록 + 설정(세율, 계산식)으로 한 사람의 급여를 계산한다.
App.Calc = (function () {
  const DB = App.DB, F = App.Formula;

  function dayHours(S) { return Number(S.work.dayHours) || 8; }
  // 기록 한 줄에 쓰는 금액: 그날만 다르게 적은 단가가 있으면 그것, 없으면 그 날짜에 그 사람에게 적용되는 금액
  function rateOf(r, w) { return (r.rate !== undefined && r.rate !== null && r.rate !== "") ? Number(r.rate) : DB.rateAt(w, r.date); }

  // 기록 한 줄의 금액 (일급·시급만. 주급·월급은 0)
  function recAmount(r, w, S) {
    const dh = dayHours(S), rate = rateOf(r, w);
    if (w.payType === "hourly") return (r.hours ? Number(r.hours) : (Number(r.days) || 0) * dh) * rate;
    if (w.payType === "daily") return (r.days ? Number(r.days) : (Number(r.hours) || 0) / dh) * rate;
    return 0;
  }

  // 기본급과 날짜별 정리
  function basic(w, recs, S) {
    S = S || DB.settings();
    const byDate = {};
    recs.forEach(r => {
      const d = byDate[r.date] || (byDate[r.date] = { date: r.date, days: 0, hours: 0, amount: 0, sites: [], memos: [], rates: [] });
      d.days += Number(r.days) || 0; d.hours += Number(r.hours) || 0;
      d.amount += recAmount(r, w, S);
      if (r.site && d.sites.indexOf(r.site) < 0) d.sites.push(r.site);
      if (r.memo) d.memos.push(r.memo);
      const rt = rateOf(r, w); if (d.rates.indexOf(rt) < 0) d.rates.push(rt);
    });
    const days = Object.keys(byDate).sort().map(k => byDate[k]);
    const sumDays = days.reduce((s, d) => s + d.days, 0), sumHours = days.reduce((s, d) => s + d.hours, 0);
    const asOf = days.length ? days[days.length - 1].date : App.today(); // 이 계산의 기준 날짜 (마지막으로 일한 날)
    const rate = DB.rateAt(w, asOf);
    let amount = 0, desc = "", weeks = 0, months = 0;
    if (w.payType === "weekly") {
      const set = {}; days.forEach(d => set[App.weekStartOf(d.date, S.work.weekStart)] = 1);
      weeks = Object.keys(set).length; amount = rate * weeks;
      desc = "주급 " + App.won(rate) + " × " + weeks + "주";
      days.forEach(d => d.amount = days.length ? amount / days.length : 0);
    } else if (w.payType === "monthly") {
      const set = {}; days.forEach(d => set[d.date.slice(0, 7)] = 1);
      months = Object.keys(set).length; amount = rate * months;
      desc = "월급 " + App.won(rate) + " × " + months + "달";
      days.forEach(d => d.amount = days.length ? amount / days.length : 0);
    } else {
      amount = days.reduce((s, d) => s + d.amount, 0);
      const sameRate = days.every(d => d.rates.length === 1 && d.rates[0] === rate);
      if (w.payType === "hourly") {
        const h = recs.reduce((s, r) => s + (r.hours ? Number(r.hours) : (Number(r.days) || 0) * dayHours(S)), 0);
        desc = sameRate ? "시급 " + App.won(rate) + " × " + App.dec(h) + "시간" : "날마다 다른 시급 × 시간을 더함 (" + App.dec(h) + "시간)";
      } else {
        const dd = recs.reduce((s, r) => s + (r.days ? Number(r.days) : (Number(r.hours) || 0) / dayHours(S)), 0);
        desc = sameRate ? "일급 " + App.won(rate) + " × " + App.dec(dd) + "일" : "날마다 다른 일급 × 일수를 더함 (" + App.dec(dd) + "일)";
      }
    }
    amount = Math.round(amount);
    return { days, amount, desc, sumDays, sumHours, workDays: days.length, weeks, months, asOf, rate };
  }

  function varName(name) { return String(name || "").replace(/[^A-Za-z0-9_가-힣ㄱ-ㆎ·]/g, ""); }

  // 식에서 쓸 수 있는 이름 목록 (설정 화면 도움말용)
  function varList(S) {
    S = S || DB.settings();
    const base = [
      ["기본급", "단가 × 일한 양"], ["단가", "근로자에게 정해 둔 금액"], ["근무일수", "일한 날의 수"], ["공수", "일수 칸에 적은 값의 합"],
      ["근무시간", "시간 칸에 적은 값의 합"], ["하루시간", "하루 기본 근무시간"], ["지급합계", "지급 항목을 모두 더한 값"],
      ["과세급여", "지급합계에서 세금 안 매기는 돈을 뺀 값"], ["보험적용", "국민연금·건강보험을 떼야 하면 1, 아니면 0"],
      ["일급여", "그날 하루의 급여 (일별합 안에서만)"], ["일수", "그날의 일수 (일별합 안에서만)"], ["시간", "그날의 시간 (일별합 안에서만)"]
    ];
    return {
      base,
      consts: S.consts.map(c => [c.key, c.memo || ""]),
      items: S.items.map(i => varName(i.name)).filter((v, i, a) => a.indexOf(v) === i)
    };
  }

  // 한 사람 계산. adj = { extras:{id:금액}, over:{항목id:금액} }
  function compute(w, recs, S, adj) {
    S = S || DB.settings(); adj = adj || {};
    const b = basic(w, recs, S);
    const vars = DB.constsFor(b.asOf); // 세율·기준값은 일한 해의 것을 쓴다
    S.items.forEach(i => { const n = varName(i.name); if (!(n in vars)) vars[n] = 0; });
    S.extras.forEach(x => vars[varName(x.name)] = 0);
    Object.assign(vars, {
      기본급: b.amount, 단가: b.rate, 근무일수: b.workDays, 공수: b.sumDays, 근무시간: b.sumHours,
      하루시간: dayHours(S), 주수: b.weeks, 개월수: b.months, 지급합계: 0, 과세급여: 0
    });
    const ins = w.ins || "자동";
    vars.보험적용 = ins === "항상 떼기" ? 1 : ins === "떼지 않기" ? 0 : (b.workDays >= (vars.보험기준일수 || 8) ? 1 : 0);

    const dayCtx = b.days.map(d => ({ 일급여: d.amount, 일수: d.days, 시간: d.hours }));
    const lines = [], warnings = [];
    const applies = it => it.on !== false && (!it.types || !it.types.length || it.types.indexOf(w.type) >= 0);
    const over = adj.over || {}, ex = adj.extras || {};

    function runItems(kind) {
      S.items.filter(it => it.kind === kind && applies(it)).forEach(it => {
        const line = { id: it.id, name: it.name, kind, formula: it.formula, memo: it.memo || "", nontax: !!it.nontax };
        if (over[it.id] !== undefined && over[it.id] !== null && over[it.id] !== "") {
          line.amount = Math.round(Number(over[it.id]) || 0); line.manual = true;
        } else {
          const r = F.check(it.formula, { vars, days: dayCtx });
          if (r.ok) line.amount = Math.round(r.value);
          else { line.amount = 0; line.error = r.error; warnings.push({ level: "error", text: it.name + " 계산식에 문제가 있어요: " + r.error }); }
        }
        if (kind === "ded" && line.amount < 0) line.amount = 0;
        vars[varName(it.name)] = line.amount;
        lines.push(line);
      });
      S.extras.filter(x => x.kind === kind).forEach(x => {
        const a = Math.round(Number(ex[x.id]) || 0);
        vars[varName(x.name)] = a;
        if (a) lines.push({ id: x.id, name: x.name, kind, amount: a, extra: true, nontax: !!x.nontax });
      });
    }

    runItems("pay");
    const payTotal = lines.filter(l => l.kind === "pay").reduce((s, l) => s + l.amount, 0);
    const nontax = lines.filter(l => l.kind === "pay" && l.nontax).reduce((s, l) => s + l.amount, 0);
    vars.지급합계 = payTotal; vars.과세급여 = payTotal - nontax;
    // 수당 등이 있으면 날짜별 급여에도 고르게 나눠 넣는다 (일용직 세금은 하루 단위로 계산하므로)
    const baseSum = b.days.reduce((s, d) => s + d.amount, 0);
    dayCtx.forEach((d, i) => {
      d.일급여 = baseSum > 0 ? b.days[i].amount * (vars.과세급여 / baseSum) : (dayCtx.length ? vars.과세급여 / dayCtx.length : 0);
    });
    runItems("ded");
    const dedTotal = lines.filter(l => l.kind === "ded").reduce((s, l) => s + l.amount, 0);

    // 알림
    const feat = S.features;
    const dh = dayHours(S), min = vars.최저시급 || 0;
    const hourly = w.payType === "hourly" ? b.rate : w.payType === "daily" ? b.rate / dh : 0;
    if (feat.alertMinWage && min && hourly > 0 && hourly < min) {
      warnings.push({ level: "warn", text: "시급으로 바꾸면 " + App.won(hourly) + "이에요. " + b.asOf.slice(0, 4) + "년 최저임금(" + App.won(min) + ")보다 적어요." });
    }
    if (!(b.rate > 0) && !b.days.some(d => d.amount > 0)) warnings.push({ level: "warn", text: "단가(금액)가 0원이에요. 급여 → 근로자 등록에서 금액을 적어 주세요." });
    if (feat.alertIns && w.type === "daily" && ins === "자동" && vars.보험적용) {
      warnings.push({ level: "info", text: b.workDays + "일 일해서 국민연금·건강보험을 뗐어요. (기준: " + vars.보험기준일수 + "일 이상)" });
    }

    // 일용직 소득세가 0원일 때, 왜 0원인지 한 줄로 알려 준다
    const td = lines.filter(l => l.id === "tax_d" && !l.manual && !l.error)[0];
    if (td && td.amount === 0 && dayCtx.length) {
      const raw = dayCtx.reduce((s, d) => s + Math.max(0, d.일급여 - vars.일용공제) * vars.일용세율 * (1 - vars.일용세액공제율), 0);
      td.why = raw <= 0 ? "하루 급여가 " + App.won(vars.일용공제) + " 이하라서 세금이 없어요."
        : raw < vars.소액부징수기준 ? "계산된 세금이 " + App.won(Math.floor(raw)) + "으로 " + App.won(vars.소액부징수기준) + "보다 적어서 떼지 않아요."
        : "";
    }

    return {
      wid: w.id, basic: b, lines, vars, rate: b.rate, asOf: b.asOf,
      payTotal, nontax, taxable: payTotal - nontax, dedTotal, net: payTotal - dedTotal, warnings
    };
  }

  // 기간 계산. period = { from, to }
  function periodKey(p) { return p.from + "~" + p.to; }
  function run(period, S) {
    S = S || DB.settings();
    const recs = DB.recordsBetween(period.from, period.to);
    const byW = {};
    recs.forEach(r => (byW[r.wid] || (byW[r.wid] = [])).push(r));
    const adjAll = DB.adjust()[periodKey(period)] || {};
    return DB.workers().filter(w => byW[w.id]).map(w => {
      const res = compute(w, byW[w.id], S, adjAll[w.id]);
      res.worker = w;
      return res;
    });
  }

  // 한 줄 설명 (명세서 '계산 방법')
  function explain(res) {
    const out = ["기본급 = " + res.basic.desc + " = " + App.won(res.basic.amount)];
    res.lines.forEach(l => {
      if (l.id === "basic" || !l.amount) return;
      if (l.extra) out.push(l.name + " = " + App.won(l.amount) + " (직접 입력)");
      else if (l.manual) out.push(l.name + " = " + App.won(l.amount) + " (직접 고침)");
      else out.push(l.name + " = " + App.won(l.amount) + (l.memo ? " (" + l.memo + ")" : ""));
    });
    return out;
  }

  return { recAmount, basic, compute, run, periodKey, varName, varList, explain, dayHours };
})();
