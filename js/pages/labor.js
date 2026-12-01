// 회계 > 보고서 > 인건비 비율 (acct/labor): 매출에서 인건비가 차지하는 몫
// 인건비 비율 = 인건비 ÷ 매출 × 100. 장부(매출)와 급여(인건비)가 한곳에 있어서 바로 계산할 수 있다.
// 두 가지 기준: work(일한 날 기준: 그 달에 일한 근무 기록으로 계산한 급여) / book(장부 기준: 장부의 인건비 항목에 적힌 날)
App.Labor = (function () {
  const DB = App.DB, LG = App.Ledger;
  const G = () => DB.settings().ledger;
  const inSet = (arr, v) => (arr || []).indexOf(v) >= 0;
  const txDept = (t, dept) => !dept || (dept === "-" ? !(t.dept && DB.dept(t.dept)) : t.dept === dept);
  const lastDay = ym => ym + "-" + App.pad2(App.monthDays(ym));

  // 사장님이 내는 4대보험 어림: 국민연금·건강보험·장기요양은 근로자와 같은 금액, 고용보험은 근로자 몫 + 0.25%(150명 미만 가게). 산재보험은 업종마다 달라 뺀다
  function bossIns(r) {
    const amt = n => r.lines.filter(l => l.kind === "ded" && l.name === n).reduce((s, l) => s + l.amount, 0);
    const er = DB.constVal("고용보험율", r.asOf) || 0.009;
    return Math.round(amt("국민연금") + amt("건강보험") + amt("장기요양보험") + amt("고용보험") * (er + 0.0025) / er);
  }
  // 한 달 계산. opt: { basis, dept, res(미리 계산한 급여) }
  function month(ym, opt) {
    opt = opt || {};
    const g = G(), basis = opt.basis || g.laborBasis || "work", dept = opt.dept || "";
    const list = LG.month(ym);
    const salesTx = list.filter(t => t.kind === "in" && inSet(g.laborSales, t.cat) && txDept(t, dept));
    const out = { ym, basis, sales: 0, labor: 0, pay: 0, boss: 0, manual: 0, people: 0, byDaySales: {}, byDayLabor: {} };
    salesTx.forEach(t => { out.sales += t.amount; out.byDaySales[t.date] = (out.byDaySales[t.date] || 0) + t.amount; });
    const laborTx = list.filter(t => t.kind === "out" && inSet(g.laborCats, t.cat) && txDept(t, dept));
    if (basis === "book") {
      laborTx.forEach(t => { out.labor += t.amount; out.byDayLabor[t.date] = (out.byDayLabor[t.date] || 0) + t.amount; });
      out.pay = out.labor;
    } else {
      const res = (opt.res || App.Calc.run({ from: ym + "-01", to: lastDay(ym) })).filter(r => DB.inDept(r.worker, dept));
      res.forEach(r => {
        const b = g.laborBoss ? bossIns(r) : 0, tot = r.payTotal + b, base = r.basic.amount, days = r.basic.days;
        out.pay += r.payTotal; out.boss += b; out.people++;
        days.forEach(d => { const share = base > 0 ? d.amount / base : 1 / days.length; out.byDayLabor[d.date] = (out.byDayLabor[d.date] || 0) + tot * share; });
      });
      // 장부에 손으로 적은 인건비 (급여대장에서 저절로 온 것은 이미 근무 기록으로 셌으니 뺀다)
      laborTx.filter(t => String(t.src || "").indexOf("payroll:") !== 0).forEach(t => { out.manual += t.amount; out.byDayLabor[t.date] = (out.byDayLabor[t.date] || 0) + t.amount; });
      out.labor = out.pay + out.boss + out.manual;
    }
    out.labor = Math.round(out.labor);
    out.ratio = out.sales > 0 ? out.labor / out.sales * 100 : null;
    out.goal = Number(g.laborGoal) || 0;
    out.room = out.goal && out.sales ? Math.round(out.sales * out.goal / 100 - out.labor) : null; // 목표까지 남은 인건비 (모자라면 음수)
    return out;
  }
  const pctText = r => (r === null || r === undefined ? "-" : (Math.round(r * 10) / 10) + "%");
  return { month, bossIns, pctText };
})();

(function () {
  const DB = App.DB, LB = App.Labor, esc = App.esc;
  const st = { ym: App.thisMonth(), dept: "" };
  const G = () => DB.settings().ledger;
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];

  function chart(list) {
    const max = Math.max(1, ...list.map(c => Math.max(c.a, c.b)));
    return '<div class="chart"><div class="legend"><span><i class="s1"></i>매출</span><span><i class="s2"></i>인건비</span><span class="grow"></span><span class="muted">막대 위에 마우스를 올리면 숫자가 보여요</span></div><div class="cols">' +
      list.map(c => '<div class="col' + (c.on ? " on" : "") + '" data-ym="' + c.ym + '" data-tip="' + esc(c.tip) + '"><div class="col-bars"><i class="s1" style="height:' + (c.a ? Math.max(1.5, c.a / max * 100) : 0) + '%"></i><i class="s2" style="height:' + (c.b ? Math.max(1.5, c.b / max * 100) : 0) + '%"></i></div><span class="col-x">' + esc(c.label) + "</span></div>").join("") + "</div></div>";
  }
  const state = (r, goal) => r === null ? '<span class="muted">-</span>' : goal && r > goal ? '<span class="tag warn">목표보다 높아요</span>' : '<span class="tag blue">목표 안</span>';

  function screen(el) {
    function draw() {
      const g = G(), basis = g.laborBasis || "work", goal = Number(g.laborGoal) || 0, ym = st.ym;
      if (st.dept && st.dept !== "-" && !DB.dept(st.dept)) st.dept = "";
      const opt = { basis, dept: st.dept };
      const cur = LB.month(ym, opt);
      // 12달: 고른 달까지
      const months = []; for (let i = 11; i >= 0; i--) months.push(App.addMonths(ym, -i));
      const rows = months.map(m => (m === ym ? cur : LB.month(m, opt)));
      const any = rows.some(r => r.sales || r.labor);
      const over = goal && cur.ratio !== null && cur.ratio > goal;
      const deptSel = DB.depts().length ? '<select data-dept title="부서로 걸러 보기">' + App.Workers.deptOptions(st.dept, false, "모든 부서") + '<option value="-"' + (st.dept === "-" ? " selected" : "") + ">부서 없는 것</option></select>" : "";
      // 요일별 (고른 달)
      const dw = DOW.map(() => ({ n: 0, s: 0, l: 0 }));
      for (let d = 1; d <= App.monthDays(ym); d++) {
        const date = ym + "-" + App.pad2(d), s = cur.byDaySales[date] || 0, l = cur.byDayLabor[date] || 0;
        if (!s && !l) continue;
        const x = dw[App.dow(date)]; x.n++; x.s += s; x.l += l;
      }
      const order = [1, 2, 3, 4, 5, 6, 0];
      // 부서별 (고른 달)
      let deptHtml = "";
      if (DB.depts().length && !st.dept) {
        const res = App.Calc.run({ from: ym + "-01", to: ym + "-" + App.pad2(App.monthDays(ym)) });
        const ds = DB.depts().map(d => ({ id: d.id, label: DB.deptLabel(d.id) })).concat([{ id: "-", label: "부서 없음" }]);
        const dr = ds.map(d => Object.assign({ label: d.label }, LB.month(ym, { basis, dept: d.id, res }))).filter(r => r.sales || r.labor);
        if (dr.length) deptHtml = '<div class="card"><h2>부서별 (' + App.monthLabel(ym) + ')</h2><div class="table-wrap"><table class="tbl"><thead><tr><th>부서</th><th class="r">매출</th><th class="r">인건비</th><th class="r">인건비 비율</th><th></th></tr></thead><tbody>' +
          dr.map(r => "<tr><td>" + esc(r.label) + '</td><td class="r">' + App.num(r.sales) + '</td><td class="r">' + App.num(r.labor) + '</td><td class="r"><b>' + LB.pctText(r.ratio) + "</b></td><td>" + state(r.ratio, goal) + "</td></tr>").join("") +
          '</tbody></table></div><p class="muted small">부서별 매출은 장부에 부서를 골라 적은 것만 세요. 매출에 부서를 적지 않으면 "부서 없음"으로 모여요.</p></div>';
      }
      el.innerHTML =
        '<div class="toolbar"><div class="month-nav"><button class="btn icon" data-m="-1"><i data-ic=left></i></button><b>' + App.monthLabel(ym) + '</b><button class="btn icon" data-m="1"><i data-ic=right></i></button></div>' +
        '<div class="seg" title="인건비를 어떻게 셀까요"><button data-basis="work" class="' + (basis === "work" ? "on" : "") + '">일한 날 기준</button><button data-basis="book" class="' + (basis === "book" ? "on" : "") + '">장부 기준</button></div>' + deptSel +
        '<span class="grow"></span><button class="btn" data-set><i data-ic=gear></i> 목표·항목 설정</button></div>' +
        '<div class="cards">' +
          '<div class="card stat"><div class="stat-label">' + (+ym.slice(5)) + '월 매출</div><div class="stat-value">' + App.won(cur.sales) + "</div></div>" +
          '<div class="card stat"><div class="stat-label">' + (+ym.slice(5)) + '월 인건비</div><div class="stat-value">' + App.won(cur.labor) + '</div><small class="muted">' + (basis === "work" ? cur.people + "명 · 세금 떼기 전 급여" + (cur.boss ? " + 사장님 4대보험 " + App.num(cur.boss) + "원" : "") + (cur.manual ? " + 장부에 적은 인건비 " + App.num(cur.manual) + "원" : "") : "장부의 인건비 항목 합계") + "</small></div>" +
          '<div class="card stat ' + (over ? "warn-stat" : "hl") + '"><div class="stat-label">인건비 비율</div><div class="stat-value">' + LB.pctText(cur.ratio) + "</div><small>" + (cur.ratio === null ? "이 달 매출이 아직 없어요" : "매출 100원 중 " + Math.round(cur.ratio) + "원이 인건비") + "</small></div>" +
          '<div class="card stat"><div class="stat-label">목표 ' + (goal ? goal + "% 이하" : "(없음)") + '</div><div class="stat-value small">' + (cur.room === null ? "-" : cur.room >= 0 ? App.won(cur.room) + " 여유" : App.won(-cur.room) + " 넘음") + '</div><small class="muted">' + (cur.room === null ? "목표를 정하면 알려 드려요" : "이 매출이면 인건비는 " + App.won(Math.round(cur.sales * goal / 100)) + "까지") + "</small></div>" +
        "</div>" +
        (over ? '<div class="warn-box">' + App.monthLabel(ym) + " 인건비 비율이 <b>" + LB.pctText(cur.ratio) + "</b>로 목표(" + goal + "%)보다 높아요. 요일별 표에서 매출에 비해 사람이 많이 붙는 날이 있는지 살펴보세요.</div>" : "") +
        '<div class="card"><h2>달마다 매출과 인건비</h2>' + (any ? chart(rows.map(r => ({ ym: r.ym, on: r.ym === ym, label: (+r.ym.slice(5)) + "월", a: r.sales, b: r.labor, tip: App.monthLabel(r.ym) + " · 매출 " + App.won(r.sales) + " · 인건비 " + App.won(r.labor) + " · 비율 " + LB.pctText(r.ratio) }))) : '<p class="empty">매출이나 근무 기록이 아직 없어요.</p>') +
          '<div class="table-wrap"><table class="tbl hover"><thead><tr><th>달</th><th class="r">매출</th><th class="r">인건비</th><th class="r">인건비 비율</th><th class="r">목표까지</th><th></th></tr></thead><tbody>' +
          rows.slice().reverse().map(r => '<tr data-ym="' + r.ym + '"' + (r.ym === ym ? ' class="sub"' : "") + "><td>" + App.monthLabel(r.ym) + '</td><td class="r">' + App.num(r.sales) + '</td><td class="r">' + App.num(r.labor) + '</td><td class="r"><b>' + LB.pctText(r.ratio) + '</b></td><td class="r">' + (r.room === null ? "-" : (r.room >= 0 ? App.num(r.room) + " 여유" : '<span class="bad-text">' + App.num(-r.room) + " 넘음</span>")) + "</td><td>" + state(r.ratio, goal) + "</td></tr>").join("") +
          '</tbody></table></div><p class="muted small">줄을 누르면 그 달을 자세히 봐요.</p></div>' +
        '<div class="card"><h2>요일별 (' + App.monthLabel(ym) + ')</h2>' + (dw.some(x => x.n) ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>요일</th><th class="r">날 수</th><th class="r">하루 평균 매출</th><th class="r">하루 평균 인건비</th><th class="r">인건비 비율</th><th></th></tr></thead><tbody>' +
          order.map(i => { const x = dw[i], r = x.s ? x.l / x.s * 100 : null; return x.n ? "<tr><td>" + DOW[i] + '요일</td><td class="r">' + x.n + '일</td><td class="r">' + App.num(x.s / x.n) + '</td><td class="r">' + App.num(x.l / x.n) + '</td><td class="r"><b>' + LB.pctText(r) + "</b></td><td>" + state(r, goal) + "</td></tr>" : ""; }).join("") +
          "</tbody></table></div>" + (basis === "book" ? '<p class="muted small">장부 기준은 급여를 준 날에 인건비가 몰려서 요일별로는 맞지 않아요. 요일별은 "일한 날 기준"으로 보세요.</p>' : '<p class="muted small">일한 날마다 그날 일한 사람의 급여를 나눠 셌어요. 비율이 높은 요일은 매출에 비해 사람이 많이 붙은 날이에요.</p>') : '<p class="muted">이 달에는 매출이나 근무 기록이 없어요.</p>') + "</div>" +
        deptHtml +
        '<div class="card help-card"><h2>어떻게 계산하나요?</h2><ul class="steps small">' +
          "<li><b>인건비 비율 = 인건비 ÷ 매출 × 100</b>. 매출이 100만 원이고 인건비가 30만 원이면 30%예요.</li>" +
          "<li><b>일한 날 기준</b>(추천): 그 달에 일한 근무 기록으로 계산한 급여(세금 떼기 전)예요. 아직 급여를 주지 않은 이번 달도 바로 볼 수 있어요. 장부에 손으로 적은 인건비도 더해요.</li>" +
          "<li><b>장부 기준</b>: 장부의 인건비 항목에 적힌 금액이에요. 급여를 준 날(대개 다음 달)에 들어가요.</li>" +
          "<li>매출은 장부의 <b>" + esc(G().laborSales.map(id => App.Ledger.catName(id)).join(", ")) + "</b> 항목이에요. 퇴직금 적립과 산재보험은 빠져 있어요." + (G().laborBoss ? " 사장님이 내는 국민연금·건강보험·고용보험 어림은 더했어요." : " 사장님이 내는 4대보험은 '목표·항목 설정'에서 더할 수 있어요.") + "</li>" +
          "<li>좋은 비율은 업종과 가게마다 달라요. 지난달들과 비교해서 우리 가게에 맞는 목표를 정해 보세요.</li></ul></div>";
    }
    el.onclick = e => {
      const m = e.target.closest("[data-m]"); if (m) { st.ym = App.addMonths(st.ym, +m.getAttribute("data-m")); draw(); return; }
      const b = e.target.closest("[data-basis]"); if (b) { G().laborBasis = b.getAttribute("data-basis"); DB.saveSettings(); draw(); return; }
      const row = e.target.closest("[data-ym]"); if (row) { st.ym = row.getAttribute("data-ym"); draw(); return; }
      if (e.target.closest("[data-set]")) settings(draw);
    };
    el.onchange = e => { if (e.target.matches("[data-dept]")) { st.dept = e.target.value; draw(); } };
    draw();
  }

  function settings(after) {
    const g = G(), LG = App.Ledger;
    const ck = (kind, arr, attr) => LG.cats(kind, true).filter(c => !c.personal).map(c => '<label class="check"><input type="checkbox" ' + attr + '="' + c.id + '" ' + ((arr || []).indexOf(c.id) >= 0 ? "checked" : "") + "> " + esc(c.name) + "</label>").join("");
    App.modal({ title: "인건비 비율 설정", body: '<div class="form">' +
      '<label class="row"><span>목표 비율</span><div class="ct-pair"><input class="num w60" data-goal inputmode="numeric" value="' + (Number(g.laborGoal) || "") + '"><span>% 이하</span></div><small class="muted">넘으면 홈과 이 화면에서 알려 드려요. 비워 두면 목표 없이 봐요</small></label>' +
      '<div class="row"><span>매출로 볼 항목</span><div class="ct-ins">' + ck("in", g.laborSales, "data-sale") + "</div></div>" +
      '<div class="row"><span>인건비로 볼 항목</span><div class="ct-ins">' + ck("out", g.laborCats, "data-lab") + '</div></div><small class="muted">장부 기준일 때, 그리고 일한 날 기준에서 "장부에 손으로 적은 인건비"를 셀 때 써요</small>' +
      '<label class="row check"><input type="checkbox" data-boss ' + (g.laborBoss ? "checked" : "") + '> <span>사장님이 내는 4대보험 어림을 인건비에 더하기 <small class="muted">(국민연금·건강보험은 근로자와 같은 금액, 고용보험은 조금 더. 일한 날 기준에서만)</small></span></label>' +
      "</div>", buttons: [{ label: "취소" }, { label: "저장", primary: true, onClick(m) {
        const q = s => [].slice.call(m.body.querySelectorAll(s));
        const sales = q("[data-sale]").filter(x => x.checked).map(x => x.getAttribute("data-sale"));
        if (!sales.length) { App.toast("매출로 볼 항목을 하나 이상 골라 주세요."); return; }
        g.laborSales = sales; g.laborCats = q("[data-lab]").filter(x => x.checked).map(x => x.getAttribute("data-lab"));
        g.laborGoal = Math.max(0, Math.min(100, App.toNum(m.body.querySelector("[data-goal]").value) || 0));
        g.laborBoss = m.body.querySelector("[data-boss]").checked;
        DB.saveSettings(); m.close(); App.toast("저장했어요."); after();
      } }] });
  }

  App.screen("acct/labor", screen);
})();
