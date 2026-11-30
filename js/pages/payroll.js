// 급여 계산: 기간을 고르면 근무 기록으로 급여를 계산한다. 사람마다 금액을 고치거나 수당·공제를 더할 수 있다.
(function () {
  const DB = App.DB, Calc = App.Calc, esc = App.esc;
  const st = { dept: "", kind: "month", ym: App.thisMonth(), day: App.today(), from: App.today().slice(0, 8) + "01", to: App.today() };

  function period() {
    const S = DB.settings();
    if (st.kind === "month") return { from: st.ym + "-01", to: st.ym + "-" + App.pad2(App.monthDays(st.ym)), label: App.monthLabel(st.ym) };
    if (st.kind === "week") { const f = App.weekStartOf(st.day, S.work.weekStart); return { from: f, to: App.addDays(f, 6), label: f + " ~ " + App.addDays(f, 6) + " (한 주)" }; }
    if (st.kind === "day") return { from: st.day, to: st.day, label: st.day + " (하루)" };
    const a = st.from <= st.to ? st.from : st.to, b = st.from <= st.to ? st.to : st.from;
    return { from: a, to: b, label: a + " ~ " + b };
  }

  const B = 8; // 급여대장 앞쪽 고정 칸 수 (이름 ~ 시간)
  const NO_DEPT = "(부서 없음)";
  function deptOf(w) { return DB.deptLabel(w.dept) || NO_DEPT; }

  // 부서별 합계. rows: 급여 계산 결과 또는 급여대장 줄
  function deptSummary(rows) {
    const g = {};
    rows.forEach(r => {
      const d = DB.dept(r.worker.dept), k = d ? d.id : "-";
      const x = g[k] || (g[k] = { code: d ? d.code : "", name: d ? d.name : NO_DEPT, people: 0, days: 0, sumDays: 0, sumHours: 0, pay: 0, ded: 0, net: 0 });
      x.people++; x.days += r.basic.workDays; x.sumDays += r.basic.sumDays; x.sumHours += r.basic.sumHours;
      x.pay += r.payTotal; x.ded += r.dedTotal; x.net += r.net;
    });
    const order = DB.depts().map(d => d.id).concat(["-"]);
    return order.filter(k => g[k]).map(k => g[k]);
  }
  const DS_HEAD = ["부서코드", "부서 이름", "사람 수", "일한 날", "일수", "시간", "지급 합계", "공제 합계", "실지급액"];
  function deptRows(list) {
    const rows = list.map(x => [x.code, x.name, x.people, x.days, x.sumDays, x.sumHours, x.pay, x.ded, x.net]);
    const t = ["합계", ""]; for (let i = 2; i < DS_HEAD.length; i++) t.push(rows.reduce((s, r) => s + r[i], 0));
    return { rows, total: t };
  }
  function deptSummaryHtml(rows) {
    const D = deptRows(deptSummary(rows));
    const cell = (v, i) => "<td" + (i >= 2 ? ' class="r"' : "") + ">" + (typeof v === "number" ? (i === 4 || i === 5 ? (v ? App.dec(v) : "") : App.num(v)) + (i === 2 ? "명" : "") : esc(v)) + "</td>";
    return '<div class="table-wrap"><table class="tbl"><thead><tr>' + DS_HEAD.map((h, i) => '<th class="' + (i >= 6 ? "sum" : "") + '">' + h + "</th>").join("") + "</tr></thead><tbody>" +
      D.rows.map(r => "<tr>" + r.map(cell).join("") + "</tr>").join("") + "</tbody><tfoot><tr>" + D.total.map(cell).join("") + "</tr></tfoot></table></div>";
  }
  function deptSheet(rows) { const D = deptRows(deptSummary(rows)); return { name: "부서별", rows: [DS_HEAD].concat(D.rows, [D.total]) }; }

  // 급여대장 표 만들기 (화면·엑셀·인쇄 공용). rows: [{worker, basic, lines, payTotal, dedTotal, net}]
  function ledger(rows) {
    const pay = [], ded = [];
    rows.forEach(r => r.lines.forEach(l => { const a = l.kind === "pay" ? pay : ded; if (a.indexOf(l.name) < 0 && (l.amount || !l.extra)) a.push(l.name); }));
    const used = name => rows.some(r => r.lines.some(l => l.name === name && l.amount));
    const payC = pay.filter(n => n === "기본급" || used(n)), dedC = ded.filter(used);
    const head = ["이름", "부서", "구분", "급여 형태", "단가", "일한 날", "일수", "시간"].concat(payC, ["지급 합계"], dedC, ["공제 합계", "실지급액"]);
    const amt = (r, name, kind) => r.lines.filter(l => l.name === name && l.kind === kind).reduce((s, l) => s + l.amount, 0);
    const body = rows.map(r => [r.worker.name, deptOf(r.worker), DB.typeName(r.worker.type), DB.payTypeName(r.worker.payType), Number(r.rate !== undefined ? r.rate : r.worker.rate) || 0, r.basic.workDays, r.basic.sumDays, r.basic.sumHours]
      .concat(payC.map(n => amt(r, n, "pay")), [r.payTotal], dedC.map(n => amt(r, n, "ded")), [r.dedTotal, r.net]));
    const total = ["합계", "", "", "", "", "", "", ""];
    for (let i = B; i < head.length; i++) total.push(body.reduce((s, b) => s + (Number(b[i]) || 0), 0));
    total[6] = body.reduce((s, b) => s + b[6], 0); total[7] = body.reduce((s, b) => s + b[7], 0);
    return { head, body, total, payCount: payC.length, dedCount: dedC.length };
  }
  function ledgerHtml(L, opt) {
    opt = opt || {};
    const cell = (v, i) => "<td" + (i >= 4 ? ' class="r"' : "") + ">" + (typeof v === "number" ? (i === 6 || i === 7 ? (v ? App.dec(v) : "") : App.num(v)) : esc(v)) + "</td>";
    return '<table class="tbl ' + (opt.cls || "") + '"><thead><tr>' + (opt.pre ? "<th>" + opt.pre.head + "</th>" : "") + L.head.map((h, i) => '<th class="' + (i === B + L.payCount ? "sum" : i >= L.head.length - 2 ? "sum" : "") + '">' + esc(h) + "</th>").join("") + "</tr></thead><tbody>" +
      L.body.map((b, ri) => "<tr" + (opt.rowAttr ? " " + opt.rowAttr(ri) : "") + ">" + (opt.pre ? "<td>" + opt.pre.cell(ri) + "</td>" : "") + b.map(cell).join("") + "</tr>").join("") +
      "</tbody><tfoot><tr>" + (opt.pre ? "<td></td>" : "") + L.total.map(cell).join("") + "</tr></tfoot></table>";
  }

  // 한 사람 자세히 보기·고치기
  function detail(res, p, onDone) {
    const S = DB.settings(), w = res.worker, key = Calc.periodKey(p);
    const all = DB.adjust(), adj = (all[key] && all[key][w.id]) || { extras: {}, over: {} };
    const body = document.createElement("div");
    function draw(r) {
      const exv = adj.extras || {};
      const line = l => '<tr><td>' + esc(l.name) + (l.nontax ? ' <span class="tag">세금 안 매김</span>' : "") + '</td><td><input class="num w100" data-ov="' + l.id + '" inputmode="numeric" value="' + (l.manual ? App.num(l.amount) : "") + '"></td><td class="muted small" data-why="' + l.id + '"></td></tr>';
      const ex = kind => S.extras.filter(x => x.kind === kind).map(x => "<tr><td>" + esc(x.name) + (x.nontax ? ' <span class="tag">세금 안 매김</span>' : "") + '</td><td><input class="num w100" data-ex="' + x.id + '" inputmode="numeric" value="' + (exv[x.id] ? App.num(exv[x.id]) : "") + '"></td><td class="muted small">직접 적는 항목</td></tr>').join("");
      const lines = kind => r.lines.filter(l => l.kind === kind && !l.extra).map(line).join("");
      body.innerHTML =
        '<p class="muted">' + esc(w.name) + " · " + esc(DB.typeName(w.type)) + " · " + DB.payTypeName(w.payType) + " " + App.won(res.rate) + " · " + esc(p.label) + "</p>" +
        "<div data-warn></div>" +
        '<div class="two"><div><h4>주는 돈</h4><table class="tbl form-tbl"><tbody>' + lines("pay") + ex("pay") + '</tbody><tfoot><tr><td>지급 합계</td><td class="r"><b data-tot="payTotal"></b></td><td></td></tr></tfoot></table></div>' +
        '<div><h4>떼는 돈</h4><table class="tbl form-tbl"><tbody>' + lines("ded") + ex("ded") + '</tbody><tfoot><tr><td>공제 합계</td><td class="r"><b data-tot="dedTotal"></b></td><td></td></tr></tfoot></table></div></div>' +
        '<p class="net-line">실제 받는 돈 <b data-tot="net"></b></p>' +
        '<p class="muted small">금액 칸에 숫자를 적으면 그 금액으로 바뀌어요. 칸을 비우면 자동으로 계산해요. 계산식은 기초등록 → 계산 방법에서 바꿀 수 있어요.</p>' +
        "<details><summary>근무 내역 " + r.basic.workDays + '일 보기</summary><div class="table-wrap" style="max-height:220px"><table class="tbl"><thead><tr><th>날짜</th><th>일수</th><th>시간</th><th>금액</th><th>근무 장소</th><th>메모</th></tr></thead><tbody>' +
        r.basic.days.map(d => "<tr><td>" + App.dateLabel(d.date) + "</td><td class='r'>" + (d.days ? App.dec(d.days) : "") + "</td><td class='r'>" + (d.hours ? App.dec(d.hours) : "") + "</td><td class='r'>" + App.num(d.amount) + "</td><td>" + esc(d.sites.join(", ")) + "</td><td>" + esc(d.memos.join(" / ")) + "</td></tr>").join("") + "</tbody></table></div></details>";
      update(r);
    }
    // 숫자만 다시 채운다 (입력 칸은 그대로 두어서, 적는 도중에 칸이 사라지지 않게)
    function update(r) {
      body.querySelector("[data-warn]").innerHTML = r.warnings.map(x => '<p class="' + (x.level === "info" ? "info-box" : "warn-box") + '">' + esc(x.text) + "</p>").join("");
      r.lines.forEach(l => {
        if (l.extra) return;
        const inp = body.querySelector('[data-ov="' + l.id + '"]'), why = body.querySelector('[data-why="' + l.id + '"]');
        if (!inp) return;
        if (!l.manual) inp.placeholder = App.num(l.amount);
        why.innerHTML = l.error ? '<span class="bad-text">계산식 오류: ' + esc(l.error) + "</span>" : l.manual ? "직접 고친 금액이에요 (칸을 비우면 자동 계산)" : l.id === "basic" ? esc(r.basic.desc) : esc(l.why || l.memo || "");
      });
      ["payTotal", "dedTotal", "net"].forEach(k => { body.querySelector('[data-tot="' + k + '"]').textContent = App.won(r[k]); });
    }
    function read() {
      const a = { extras: {}, over: {} };
      body.querySelectorAll("[data-ex]").forEach(i => { const v = App.toNum(i.value); if (v) a.extras[i.getAttribute("data-ex")] = v; });
      body.querySelectorAll("[data-ov]").forEach(i => { const v = App.toNum(i.value); if (v !== null) a.over[i.getAttribute("data-ov")] = v; });
      return a;
    }
    function recompute() {
      const recs = DB.recordsBetween(p.from, p.to).filter(r => r.wid === w.id);
      const r = Calc.compute(w, recs, S, read()); r.worker = w; update(r);
    }
    draw(res);
    body.addEventListener("input", e => { if (e.target.matches("[data-ex],[data-ov]")) recompute(); });
    App.modal({
      title: w.name + " 님 급여", body, wide: true, buttons: [
        { label: "고친 것 모두 되돌리기", left: true, onClick(m) { if (all[key]) { delete all[key][w.id]; DB.saveAdjust(); } m.close(); onDone(); } },
        { label: "취소" },
        { label: "저장", primary: true, onClick(m) { (all[key] || (all[key] = {}))[w.id] = read(); DB.saveAdjust(); m.close(); onDone(); } }
      ]
    });
  }

  // 급여 확정 → 급여대장으로 저장
  function confirmSave(results, p, onDone) {
    const body = '<div class="form">' +
      '<label class="row"><span>급여대장 이름</span><input data-title value="' + esc(p.label + " 급여") + '"></label>' +
      '<label class="row"><span>급여 주는 날</span><input type="date" data-pay value="' + App.today() + '"></label></div>' +
      '<p class="muted small">' + results.length + "명의 급여를 지금 계산된 금액 그대로 저장해요. 저장한 뒤에는 근무 기록이나 설정을 바꿔도 이 급여대장은 바뀌지 않아요. '급여명세서'에서 명세서를 뽑을 수 있어요.</p>";
    App.modal({
      title: "급여 확정 저장", body, buttons: [{ label: "취소" }, {
        label: "저장", primary: true, onClick(m) {
          const pr = {
            id: App.uid("p"), title: m.body.querySelector("[data-title]").value.trim() || p.label + " 급여", from: p.from, to: p.to, label: p.label,
            payDate: m.body.querySelector("[data-pay]").value || App.today(), created: App.today(),
            rows: results.map(r => ({
              worker: JSON.parse(JSON.stringify(r.worker)), basic: r.basic, lines: r.lines.map(l => ({ id: l.id, name: l.name, kind: l.kind, amount: l.amount, memo: l.memo, extra: l.extra, manual: l.manual, nontax: l.nontax, why: l.why })),
              payTotal: r.payTotal, nontax: r.nontax, taxable: r.taxable, dedTotal: r.dedTotal, net: r.net, rate: r.rate, explain: Calc.explain(r), paid: false
            }))
          };
          const same = DB.payrolls().filter(x => x.from === p.from && x.to === p.to);
          const go = () => { DB.payrolls().push(pr); DB.savePayrolls(); const led = App.Ledger.syncPayroll(); m.close(); App.toast(led ? "급여대장에 저장하고, 장부에 인건비로 적었어요." : "급여대장에 저장했어요.", 3500); onDone(pr); };
          if (same.length) App.ask("같은 기간의 급여대장이 이미 " + same.length + "개 있어요.\n하나 더 저장할까요?", "하나 더 저장").then(ok => ok && go()); else go();
        }
      }]
    });
  }

  App.Payroll = { ledger, ledgerHtml, period, deptSummary, deptSummaryHtml, deptSheet, deptOf };

  App.screen("pay/calc", function (el) {
      let results = [], off = {};
      function draw() {
        const p = period();
        const hasDept = DB.depts().length > 0;
        if (!hasDept || (st.dept && st.dept !== "-" && !DB.dept(st.dept))) st.dept = "";
        results = Calc.run(p).filter(r => DB.inDept(r.worker, st.dept));
        const shown = results.filter(r => !off[r.worker.id]);
        const L = ledger(results);
        const warn = [];
        results.forEach(r => r.warnings.forEach(x => { if (x.level !== "info") warn.push(esc(r.worker.name) + ": " + esc(x.text)); }));
        const sum = k => shown.reduce((s, r) => s + r[k], 0);
        el.innerHTML =
          '<div class="card"><div class="toolbar">' +
            '<div class="seg">' + [["month", "한 달"], ["week", "한 주"], ["day", "하루"], ["custom", "날짜 직접"]].map(k => '<button data-kind="' + k[0] + '" class="' + (st.kind === k[0] ? "on" : "") + '">' + k[1] + "</button>").join("") + "</div>" +
            (st.kind === "month" ? '<div class="month-nav"><button class="btn icon" data-m="-1"><i data-ic=left></i></button><b>' + App.monthLabel(st.ym) + '</b><button class="btn icon" data-m="1"><i data-ic=right></i></button></div>'
              : st.kind === "custom" ? '<input type="date" data-d="from" value="' + st.from + '"> ~ <input type="date" data-d="to" value="' + st.to + '">'
              : '<button class="btn icon" data-step="-1"><i data-ic=left></i></button><input type="date" data-d="day" value="' + st.day + '"><button class="btn icon" data-step="1"><i data-ic=right></i></button>') +
            (st.kind === "month" ? "" : '<span class="muted">' + esc(p.label) + "</span>") +
            (hasDept ? '<span class="grow"></span><select data-dept>' + App.Workers.deptOptions(st.dept, false, "모든 부서") + '<option value="-"' + (st.dept === "-" ? " selected" : "") + ">부서 없는 사람</option></select>" : "") + "</div>" +
            (st.kind !== "month" ? '<p class="info-box">국민연금·건강보험은 한 달 기준으로 정해져요. 한 달보다 짧게 계산하면 그 기간에 일한 날 수만 보고 판단하니, 필요하면 사람을 눌러 금액을 고쳐 주세요.</p>' : "") +
          "</div>" +
          (results.length ?
            '<div class="cards">' +
              '<div class="card stat"><div class="stat-label">받는 사람</div><div class="stat-value">' + shown.length + "명</div></div>" +
              '<div class="card stat"><div class="stat-label">주는 돈 합계</div><div class="stat-value">' + App.won(sum("payTotal")) + "</div></div>" +
              '<div class="card stat"><div class="stat-label">떼는 돈 합계</div><div class="stat-value">' + App.won(sum("dedTotal")) + "</div></div>" +
              '<div class="card stat hl"><div class="stat-label">실제 주는 돈</div><div class="stat-value">' + App.won(sum("net")) + "</div></div>" +
            "</div>" +
            (warn.length ? '<div class="warn-box"><b>확인해 주세요</b><ul>' + warn.map(x => "<li>" + x + "</li>").join("") + "</ul></div>" : "") +
            '<div class="card"><div class="toolbar"><b>급여 계산 결과</b><span class="grow"></span><button class="btn" data-xlsx>엑셀로 내려받기</button><button class="btn primary" data-confirm>급여 확정 저장</button></div>' +
            '<div class="table-wrap">' + ledgerHtml(L, { cls: "hover", pre: { head: "넣기", cell: i => '<input type="checkbox" data-inc="' + results[i].worker.id + '" ' + (off[results[i].worker.id] ? "" : "checked") + ">" }, rowAttr: i => 'data-w="' + results[i].worker.id + '"' }) + "</div>" +
            '<p class="muted small">사람을 누르면 계산 과정을 보고, 금액을 고치거나 식대·가불금 같은 것을 더할 수 있어요. 금액이 맞으면 <b>급여 확정 저장</b>을 눌러 급여대장으로 남겨요.</p></div>' +
            (hasDept ? '<div class="card"><h2>부서별 합계</h2>' + deptSummaryHtml(shown) + "</div>" : "")
            : '<p class="empty">' + esc(p.label) + (st.dept ? " · 고른 부서" : "") + '에는 근무 기록이 없어요. <a href="#pay/grid">근무표</a>에 근무 기록을 먼저 적어 주세요.</p>');
      }
      el.onclick = e => {
        const t = e.target;
        const k = t.closest("[data-kind]"); if (k) { st.kind = k.getAttribute("data-kind"); off = {}; draw(); return; }
        const m = t.closest("[data-m]"); if (m) { st.ym = App.addMonths(st.ym, +m.getAttribute("data-m")); off = {}; draw(); return; }
        const s = t.closest("[data-step]"); if (s) { st.day = App.addDays(st.day, +s.getAttribute("data-step") * (st.kind === "week" ? 7 : 1)); off = {}; draw(); return; }
        if (t.matches("[data-inc]")) return;
        if (t.closest("[data-xlsx]")) {
          const p = period(), list = results.filter(r => !off[r.worker.id]), L = ledger(list);
          const sheets = [{ name: "급여", rows: [L.head].concat(L.body, [L.total]) }];
          if (DB.depts().length) sheets.push(deptSheet(list));
          App.Xlsx.save("급여계산_" + p.from + "_" + p.to + ".xlsx", sheets); return;
        }
        if (t.closest("[data-confirm]")) {
          const list = results.filter(r => !off[r.worker.id]);
          if (!list.length) { App.toast("저장할 사람이 없어요."); return; }
          const pp = period();
          if (st.dept) pp.label += " " + (st.dept === "-" ? NO_DEPT : DB.deptLabel(st.dept));
          confirmSave(list, pp, pr => { App.Reports.show(pr.id); App.go("pay/ledger"); }); return;
        }
        const tr = t.closest("tr[data-w]");
        if (tr) { const r = results.filter(x => x.worker.id === tr.getAttribute("data-w"))[0]; if (r) detail(r, period(), draw); }
      };
      el.onchange = e => {
        const d = e.target.getAttribute("data-d");
        if (d) { st[d] = e.target.value || App.today(); off = {}; draw(); return; }
        if (e.target.matches("[data-dept]")) { st.dept = e.target.value; off = {}; draw(); return; }
        if (e.target.matches("[data-inc]")) { off[e.target.getAttribute("data-inc")] = !e.target.checked; draw(); }
      };
      draw();
  });
})();
