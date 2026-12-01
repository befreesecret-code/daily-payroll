// 명세서·출력: 급여대장, 급여명세서 인쇄, 명세서 양식 편집(워드처럼), 신고 자료, 집계
(function () {
  const DB = App.DB, Calc = App.Calc, esc = App.esc;
  const st = { dept: "", pid: "", ym: App.thisMonth(), year: App.today().slice(0, 4) };

  // ───── 급여명세서 만들기 ─────
  const Slip = {
    // 양식에 넣을 수 있는 정보 이름들
    names() {
      const S = DB.settings();
      return {
        "회사·기간": ["회사명", "사업자번호", "대표자", "회사주소", "회사전화", "기간", "지급일"],
        "근로자": ["이름", "부서", "부서코드", "부서이름", "구분", "급여형태", "단가"].concat(S.fields.filter(f => ["name", "dept", "type", "payType", "rate"].indexOf(f.id) < 0).map(f => f.label.replace(/\s/g, ""))),
        "근무·금액": ["근무일수", "공수", "근무시간", "지급합계", "공제합계", "실지급액"].concat(S.items.map(i => Calc.varName(i.name)).filter((v, i, a) => a.indexOf(v) === i)),
        "표": ["지급내역표", "공제내역표", "근무내역표", "계산방법"]
      };
    },
    // 명세서에 쓸 근로자 정보: 저장할 때의 정보에, 그때 비어 있던 칸은 지금 근로자 정보로 채운다
    who(row) {
      const w = Object.assign({}, row.worker), now = DB.worker(row.worker.id);
      if (now) Object.keys(now).forEach(k => { if ((w[k] === undefined || w[k] === "") && now[k] !== undefined) w[k] = now[k]; });
      return w;
    },
    // 카카오톡·문자에 붙여넣을 글자 명세서
    text(pr, row) {
      const S = DB.settings(), w = Slip.who(row), co = S.company.name || "";
      const ls = kind => row.lines.filter(l => l.kind === kind && (l.amount || l.id === "basic")).map(l => l.name + " " + App.won(l.amount));
      return [(co ? "[" + co + "] " : "") + pr.title + " 급여명세서", w.name + " 님, 수고하셨습니다.", "",
        "기간: " + (pr.from === pr.to ? pr.from : pr.from + " ~ " + pr.to), "지급일: " + (pr.payDate || ""),
        "근무: " + row.basic.workDays + "일" + (row.basic.sumHours ? " · " + App.dec(row.basic.sumHours) + "시간" : ""), "",
        "[지급]"].concat(ls("pay"), ["지급 합계 " + App.won(row.payTotal), "", "[공제]"], ls("ded").length ? ls("ded") : ["없음"], ["공제 합계 " + App.won(row.dedTotal), "",
        "실제 받는 돈: " + App.won(row.net)], (row.explain || []).length ? ["", "[계산 방법]"].concat(row.explain.map(x => "- " + x)) : []).join("\n");
    },
    render(tpl, pr, row) {
      const S = DB.settings(), w = Slip.who(row), c = S.company, v = {};
      Object.assign(v, { 회사명: c.name, 사업자번호: c.bizNo, 대표자: c.ceo, 회사주소: c.address, 회사전화: c.phone,
        기간: pr.from === pr.to ? pr.from : pr.from + " ~ " + pr.to, 지급일: pr.payDate,
        이름: w.name, 구분: DB.typeName(w.type), 급여형태: DB.payTypeName(w.payType), 단가: App.won(row.rate !== undefined ? row.rate : w.rate),
        근무일수: row.basic.workDays + "일", 공수: App.dec(row.basic.sumDays), 근무시간: row.basic.sumHours ? App.dec(row.basic.sumHours) + "시간" : "-",
        지급합계: App.won(row.payTotal), 공제합계: App.won(row.dedTotal), 실지급액: App.won(row.net) });
      const dp = DB.dept(w.dept);
      Object.assign(v, { 부서: DB.deptLabel(w.dept), 부서코드: dp ? dp.code : "", 부서이름: dp ? dp.name : "" });
      S.fields.forEach(f => { const k = f.label.replace(/\s/g, ""); if (!(k in v)) v[k] = w[f.id] === undefined ? "" : (f.type === "money" ? App.won(w[f.id]) : w[f.id]); });
      S.items.forEach(i => { const k = Calc.varName(i.name); if (!(k in v)) v[k] = App.won(0); });
      row.lines.forEach(l => { v[Calc.varName(l.name)] = App.won(row.lines.filter(x => x.name === l.name).reduce((s, x) => s + x.amount, 0)); });
      const tbl = kind => {
        const ls = row.lines.filter(l => l.kind === kind && (l.amount || l.id === "basic"));
        return '<table><thead><tr><th>항목</th><th>금액</th></tr></thead><tbody>' + (ls.length ? ls.map(l => "<tr><td>" + esc(l.name) + '</td><td style="text-align:right">' + App.won(l.amount) + "</td></tr>").join("") : '<tr><td colspan="2" style="text-align:center">없음</td></tr>') + "</tbody></table>";
      };
      const blocks = {
        지급내역표: tbl("pay"), 공제내역표: tbl("ded"),
        근무내역표: '<table><thead><tr><th>날짜</th><th>일수</th><th>시간</th><th>근무 장소</th></tr></thead><tbody>' + row.basic.days.map(d => "<tr><td>" + App.dateLabel(d.date) + '</td><td style="text-align:center">' + (d.days ? App.dec(d.days) : "") + '</td><td style="text-align:center">' + (d.hours ? App.dec(d.hours) : "") + "</td><td>" + esc(d.sites.join(", ")) + "</td></tr>").join("") + "</tbody></table>",
        계산방법: "<ul>" + (row.explain || []).map(x => "<li>" + esc(x) + "</li>").join("") + "</ul>"
      };
      return String(tpl || "").replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, k) => {
        k = k.replace(/\s/g, "");
        if (k in blocks) return blocks[k];
        return k in v ? esc(v[k] === null || v[k] === undefined ? "" : v[k]) : "";
      });
    },
    // 미리보기용 가짜 자료
    sample() {
      const S = DB.settings();
      const w = { id: "x", name: "홍길동", type: "daily", payType: "daily", rate: 200000, birth: "1980-05-17", phone: "010-1234-5678" };
      const recs = [1, 2, 3, 4, 5].map(d => ({ date: App.thisMonth() + "-0" + d, wid: "x", days: 1, site: "1현장" }));
      const r = Calc.compute(w, recs, S, {}); r.worker = w; r.explain = Calc.explain(r);
      return { pr: { from: App.thisMonth() + "-01", to: App.thisMonth() + "-05", payDate: App.today() }, row: r };
    }
  };
  App.Slip = Slip;

  function deptSelect() {
    if (!DB.depts().length) { st.dept = ""; return ""; }
    if (st.dept && st.dept !== "-" && !DB.dept(st.dept)) st.dept = "";
    return '<select data-dept title="부서로 걸러 보기">' + App.Workers.deptOptions(st.dept, false, "모든 부서") + '<option value="-"' + (st.dept === "-" ? " selected" : "") + ">부서 없는 사람</option></select>";
  }
  // 급여대장 줄 중에서 고른 부서만. [{r, i(원래 번호)}]
  const deptRowsOf = pr => pr.rows.map((r, i) => ({ r, i })).filter(x => DB.inDept(x.r.worker, st.dept));

  function payrollPicker() {
    const list = DB.payrolls().slice().reverse();
    if (!list.some(p => p.id === st.pid)) st.pid = list.length ? list[0].id : "";
    return '<select data-pid>' + list.map(p => '<option value="' + p.id + '"' + (p.id === st.pid ? " selected" : "") + ">" + esc(p.title) + " (" + p.rows.length + "명, " + p.from + " ~ " + p.to + ")</option>").join("") + "</select>";
  }
  const curPayroll = () => DB.payrolls().filter(p => p.id === st.pid)[0] || null;
  const noPayroll = '<p class="empty">저장된 급여대장이 없어요. <a href="#pay/calc">급여 계산</a>에서 <b>급여 확정 저장</b>을 누르면 여기에 나타나요.</p>';

  // ───── 1. 급여대장 ─────
  function ledgerTab(el) {
    function draw() {
      if (!DB.payrolls().length) { el.innerHTML = noPayroll; return; }
      const picker = payrollPicker(), pr = curPayroll(), sel = deptSelect();
      const xs = deptRowsOf(pr), rows = xs.map(x => x.r);
      const L = App.Payroll.ledger(rows);
      const paid = rows.filter(r => r.paid), left = rows.filter(r => !r.paid).reduce((s, r) => s + r.net, 0);
      el.innerHTML = '<div class="toolbar">' + picker + sel + '<span class="grow"></span><button class="btn" data-print>인쇄</button><button class="btn" data-xlsx>엑셀로 내려받기</button><button class="btn" data-bank>이체 목록 엑셀</button><button class="btn danger" data-del>이 급여대장 지우기</button></div>' +
        '<p class="sum-line">급여 주는 날 <b>' + esc(pr.payDate) + "</b> · 준 사람 <b>" + paid.length + " / " + rows.length + "명</b> · 아직 안 준 돈 <b>" + App.won(left) + '</b> <button class="btn small" data-allpaid>모두 줬어요</button> · 명세서 준 사람 <b>' + rows.filter(r => r.sent).length + " / " + rows.length + '명</b> <a class="btn small" href="#pay/slips"><i data-ic=phone></i> 명세서 보내기</a></p>' +
        (rows.length ? '<div class="table-wrap">' + App.Payroll.ledgerHtml(L, { pre: { head: "줬어요", cell: i => '<input type="checkbox" data-paid="' + xs[i].i + '" ' + (xs[i].r.paid ? "checked" : "") + ">" } }) + "</div>" : '<p class="empty">이 급여대장에는 고른 부서의 사람이 없어요.</p>') +
        '<p class="muted small">돈을 준 사람은 "줬어요" 칸을 눌러 표시해 두세요. 이 급여대장은 저장할 때의 금액 그대로예요. 다시 계산하려면 급여 계산에서 새로 저장해 주세요.</p>' +
        (sel && rows.length ? '<h3>부서별 합계</h3>' + App.Payroll.deptSummaryHtml(rows) : "");
    }
    el.onchange = e => {
      if (e.target.matches("[data-pid]")) { st.pid = e.target.value; draw(); }
      if (e.target.matches("[data-dept]")) { st.dept = e.target.value; draw(); }
      if (e.target.matches("[data-paid]")) { curPayroll().rows[+e.target.getAttribute("data-paid")].paid = e.target.checked; DB.savePayrolls(); draw(); }
    };
    el.onclick = e => {
      const pr = curPayroll(); if (!pr) return;
      const rows = deptRowsOf(pr).map(x => x.r), L = App.Payroll.ledger(rows), hasDept = DB.depts().length > 0;
      const tag = st.dept ? "_" + (st.dept === "-" ? "부서없음" : DB.dept(st.dept).code) : "";
      if (e.target.closest("[data-allpaid]")) { rows.forEach(r => r.paid = true); DB.savePayrolls(); draw(); }
      else if (e.target.closest("[data-xlsx]")) App.Xlsx.save("급여대장_" + pr.from + "_" + pr.to + tag + ".xlsx", [{ name: "급여대장", rows: [L.head].concat(L.body, [L.total]) }].concat(hasDept ? [App.Payroll.deptSheet(rows)] : []));
      else if (e.target.closest("[data-bank]")) {
        const miss = rows.filter(r => !r.worker.account).length;
        App.Xlsx.save("이체목록_" + pr.payDate + tag + ".xlsx", [{ name: "이체", rows: [["은행", "계좌번호", "받는 사람", "금액", "메모"]].concat(rows.filter(r => r.net > 0).map(r => [r.worker.bank || "", r.worker.account || "", r.worker.name, r.net, pr.title])) }]);
        if (miss) App.toast("계좌번호가 없는 사람이 " + miss + "명 있어요. 급여 → 근로자 항목에서 '은행', '계좌번호'를 켜고 적어 주세요.", 5000);
      }
      else if (e.target.closest("[data-print]")) App.print('<div class="print-doc"><h2>' + esc(pr.title) + "</h2><p>" + esc(DB.settings().company.name) + " · " + pr.from + " ~ " + pr.to + " · 급여 주는 날 " + esc(pr.payDate) + (st.dept ? " · " + esc(st.dept === "-" ? "부서 없는 사람" : DB.deptLabel(st.dept)) : "") + "</p>" + App.Payroll.ledgerHtml(L) + (hasDept ? "<h3>부서별 합계</h3>" + App.Payroll.deptSummaryHtml(rows) : "") + "</div>");
      else if (e.target.closest("[data-del]")) App.ask("'" + pr.title + "' 급여대장을 지울까요?\n(근무 기록은 지워지지 않아요)", "지우기", true).then(ok => { if (ok) { const a = DB.payrolls(); a.splice(a.indexOf(pr), 1); DB.savePayrolls(); App.Ledger.syncPayroll(); draw(); } });
    };
    draw();
  }

  // ───── 2. 급여명세서: 인쇄, 휴대폰으로 보내기, 준 날 기록 ─────
  // 줄마다 sent: { date, how } — 근로자에게 준 날과 방법 (임금명세서는 급여를 줄 때 같이 줘야 한다. 근로기준법 제48조)
  const HOW_ALL = "그림 묶음 저장";
  // 법으로 꼭 들어가야 하는 것이 양식에 있는지 (근로기준법 시행령 제27조의2)
  function slipChecks(tpl, rows) {
    const has = k => new RegExp("\\{\\{\\s*" + k + "\\s*\\}\\}").test(tpl || "");
    const miss = [];
    if (!has("이름")) miss.push("이름");
    if (!has("생년월일") && !has("사원번호")) miss.push("생년월일(또는 사원번호처럼 사람을 알아볼 정보)");
    if (!has("지급일")) miss.push("지급일");
    if (!has("지급내역표")) miss.push("지급 내역(항목별 금액)");
    if (!has("공제내역표")) miss.push("공제 내역(항목별 금액)");
    if (!has("계산방법")) miss.push("계산 방법");
    const out = [];
    if (miss.length) out.push("명세서 양식에 꼭 들어가야 하는 것이 빠졌어요: <b>" + miss.join(", ") + '</b>. <a href="#base/template">명세서 양식</a>에서 넣어 주세요.');
    if (has("생년월일")) {
      const no = rows.filter(r => !Slip.who(r).birth).map(r => r.worker.name);
      if (no.length) out.push("생년월일이 비어 있는 사람: <b>" + no.map(esc).join(", ") + '</b>. 명세서에는 사람을 알아볼 수 있는 정보(생년월일 등)가 있어야 해요. <a href="#pay/fields">근로자 항목</a>에서 "생년월일"을 켜고 적어 주세요.');
    }
    return out;
  }
  function slipTab(el) {
    let pick = {}, view = 0;
    function draw() {
      if (!DB.payrolls().length) { el.innerHTML = noPayroll; return; }
      const picker = payrollPicker(), pr = curPayroll(), tpl = DB.settings().template, sel = deptSelect();
      const xs = deptRowsOf(pr);
      if (!xs.some(x => x.i === view)) view = xs.length ? xs[0].i : 0;
      const sentN = xs.filter(x => x.r.sent).length, late = pr.payDate && pr.payDate <= App.today() && sentN < xs.length;
      const row = pr.rows[view], chk = slipChecks(tpl, xs.map(x => x.r));
      el.innerHTML = '<div class="toolbar">' + picker + sel + '<span class="grow"></span><button class="btn" data-edit>양식 고치기</button><button class="btn" data-zip><i data-ic=tray></i> 고른 사람 그림 한꺼번에 저장</button><button class="btn" data-print><i data-ic=printer></i> 고른 사람 인쇄 / PDF</button></div>' +
        '<p class="sum-line">명세서 준 사람 <b>' + sentN + " / " + xs.length + "명</b> · 급여 주는 날 <b>" + esc(pr.payDate || "-") + "</b>" + (late ? ' <span class="tag warn">급여 주는 날이 지났어요</span>' : sentN === xs.length && xs.length ? ' <span class="tag blue">모두 줬어요</span>' : "") + "</p>" +
        (late ? '<div class="warn-box small">급여명세서는 급여를 줄 때 같이 줘야 해요. 안 주면 500만 원 이하 과태료예요. (직원이 5명이 안 되는 가게도 똑같아요) 사람을 눌러 <b>휴대폰으로 보내기</b>를 해 보세요.</div>' : "") +
        (chk.length ? '<div class="info-box small"><ul>' + chk.map(x => "<li>" + x + "</li>").join("") + "</ul></div>" : "") +
        '<div class="slip-layout"><div class="card slip-people"><label class="check"><input type="checkbox" data-all checked> <b>모두 고르기</b></label>' +
        xs.map(({ r, i }) => '<div class="person' + (i === view ? " on" : "") + '" data-i="' + i + '"><input type="checkbox" data-ck="' + i + '" ' + (pick[i] === false ? "" : "checked") + "> <span>" + esc(r.worker.name) + "</span>" + (r.sent ? '<span class="sent-mark" title="' + esc(r.sent.date + " · " + r.sent.how) + '">' + App.icon("check") + "</span>" : "") + '<small class="muted">' + App.won(r.net) + "</small></div>").join("") + (xs.length ? "" : '<p class="muted small">고른 부서의 사람이 없어요.</p>') + "</div>" +
        '<div class="slip-main">' + (xs.length ? '<div class="slip-acts"><div><b>' + esc(row.worker.name) + "</b> 님 명세서 " + (row.sent ? '<span class="tag blue">' + esc((+row.sent.date.slice(5, 7)) + "/" + (+row.sent.date.slice(8)) + " " + row.sent.how) + "</span>" : '<span class="tag warn">아직 안 줌</span>') + '</div><span class="grow"></span>' +
          '<label class="check small"><input type="checkbox" data-gave ' + (row.sent ? "checked" : "") + "> 줬어요</label>" +
          '<button class="btn" data-copy><i data-ic=doc></i> 글자로 복사</button><button class="btn primary" data-send><i data-ic=phone></i> 휴대폰으로 보내기</button></div>' : "") +
        '<div class="slip-paper"><div class="slip">' + (xs.length ? Slip.render(tpl, pr, row) : "") + "</div></div></div></div>" +
        '<p class="muted small">이름을 누르면 그 사람의 명세서를 미리 볼 수 있어요. <b>휴대폰으로 보내기</b>를 누르면 명세서를 그림으로 만들어 카카오톡·문자로 보낼 수 있어요. 보내거나 복사하면 "준 날"이 저절로 기록돼요. 종이로 줬다면 <b>줬어요</b>에 체크하세요.</p>';
    }
    const mark = (r, how) => { r.sent = { date: App.today(), how }; };
    el.onchange = e => {
      if (e.target.matches("[data-pid]")) { st.pid = e.target.value; pick = {}; view = 0; draw(); }
      else if (e.target.matches("[data-dept]")) { st.dept = e.target.value; draw(); }
      else if (e.target.matches("[data-all]")) { deptRowsOf(curPayroll()).forEach(x => pick[x.i] = e.target.checked); el.querySelectorAll("[data-ck]").forEach(c => c.checked = e.target.checked); }
      else if (e.target.matches("[data-ck]")) pick[e.target.getAttribute("data-ck")] = e.target.checked;
      else if (e.target.matches("[data-gave]")) { const r = curPayroll().rows[view]; if (e.target.checked) mark(r, "직접 줌"); else delete r.sent; DB.savePayrolls(); draw(); if (App.drawMenu) App.drawMenu(); }
    };
    el.onclick = async e => {
      if (e.target.closest("[data-edit]")) { App.go("base/template"); return; }
      const pr = curPayroll(), tpl = DB.settings().template, S = DB.settings();
      const chosen = () => deptRowsOf(pr).filter(x => pick[x.i] !== false).map(x => x.r);
      if (e.target.closest("[data-print]")) {
        const rows = chosen();
        if (!rows.length) { App.toast("인쇄할 사람을 골라 주세요."); return; }
        App.print(rows.map(r => '<div class="slip slip-page">' + Slip.render(tpl, pr, r) + "</div>").join(""));
        setTimeout(() => App.toast("종이로 줬다면 사람마다 '줬어요'에 체크해 두세요.", 3500), 800);
        return;
      }
      if (e.target.closest("[data-zip]")) {
        const rows = chosen(), btn = e.target.closest("[data-zip]");
        if (!rows.length) { App.toast("저장할 사람을 골라 주세요."); return; }
        btn.disabled = true;
        try {
          const files = [];
          for (let i = 0; i < rows.length; i++) {
            App.toast("그림을 만드는 중이에요… (" + (i + 1) + " / " + rows.length + ")", 60000);
            const img = await App.Share.image(Slip.render(tpl, pr, rows[i]));
            files.push({ name: "급여명세서_" + App.Share.safe(rows[i].worker.name) + ".png", blob: img.blob });
          }
          App.download("급여명세서_" + App.Share.safe(pr.title) + ".zip", await App.Share.zip(files));
          rows.forEach(r => mark(r, HOW_ALL)); DB.savePayrolls(); draw(); if (App.drawMenu) App.drawMenu();
          App.toast(rows.length + "명의 명세서 그림을 한 파일(zip)로 저장했어요. 파일을 풀어서 한 사람씩 보내 주세요. 보낸 것으로 표시해 두었어요.", 6000);
        } catch (err) { App.toast("그림을 만들지 못했어요. 인쇄 창에서 'PDF로 저장'을 써 주세요.", 5000); console.error(err); }
        finally { btn.disabled = false; }
        return;
      }
      const row = pr && pr.rows[view];
      if (row && e.target.closest("[data-copy]")) {
        const ok = await App.Share.copyText(Slip.text(pr, row));
        if (ok) { mark(row, "글자 복사"); DB.savePayrolls(); draw(); if (App.drawMenu) App.drawMenu(); App.toast("복사했어요. 카카오톡 대화창에 붙여넣기(Ctrl+V) 하세요.", 3500); }
        else App.toast("복사하지 못했어요. 휴대폰으로 보내기를 써 주세요.");
        return;
      }
      if (row && e.target.closest("[data-send]")) {
        const who = Slip.who(row), co = S.company.name || "";
        App.Share.modal({
          title: row.worker.name + " 님 급여명세서 보내기",
          name: "급여명세서_" + App.Share.safe(row.worker.name) + "_" + App.Share.safe(pr.title) + ".png",
          make: () => App.Share.image(Slip.render(tpl, pr, row)).then(r => r.blob),
          text: Slip.text(pr, row), phone: who.phone, smsBody: Slip.text(pr, row),
          shareText: (co ? "[" + co + "] " : "") + pr.title + " 급여명세서",
          onSent(how) { mark(row, how); DB.savePayrolls(); draw(); if (App.drawMenu) App.drawMenu(); }
        });
        return;
      }
      const p = e.target.closest(".person");
      if (p && !e.target.matches("input")) { view = +p.getAttribute("data-i"); draw(); }
    };
    draw();
  }

  // ───── 3. 명세서 양식 편집 (워드처럼) ─────
  function tplTab(el) {
    const S = DB.settings();
    const names = Slip.names();
    el.innerHTML =
      '<div class="editor-bar">' +
        '<button data-cmd="bold" title="굵게"><b>가</b></button><button data-cmd="italic" title="기울임"><i>가</i></button><button data-cmd="underline" title="밑줄"><u>가</u></button>' +
        '<select data-size title="글자 크기"><option value="">크기</option><option value="1">아주 작게</option><option value="2">작게</option><option value="3">보통</option><option value="4">조금 크게</option><option value="5">크게</option><option value="6">아주 크게</option></select>' +
        '<label class="color" title="글자 색">색<input type="color" data-color value="#d32f2f"></label>' +
        '<span class="sep"></span>' +
        '<button data-cmd="justifyLeft" title="왼쪽 맞춤"><i data-ic=alignl></i></button><button data-cmd="justifyCenter" title="가운데 맞춤"><i data-ic=alignc></i></button><button data-cmd="justifyRight" title="오른쪽 맞춤"><i data-ic=alignr></i></button>' +
        '<span class="sep"></span>' +
        '<button data-block="h1">큰 제목</button><button data-block="h3">작은 제목</button><button data-block="p">보통 글</button>' +
        '<span class="sep"></span>' +
        '<button data-table>표 넣기</button><button data-row="add">줄 추가</button><button data-row="del">줄 삭제</button><button data-col="add">칸 추가</button><button data-col="del">칸 삭제</button><button data-hr>가로줄</button>' +
        '<span class="sep"></span>' +
        '<select data-ins><option value="">＋ 정보 넣기</option>' + Object.keys(names).map(g => '<optgroup label="' + g + '">' + names[g].map(n => "<option>" + esc(n) + "</option>").join("") + "</optgroup>").join("") + "</select>" +
        '<span class="sep"></span><button data-cmd="undo" title="되돌리기"><i data-ic=undo></i></button><button data-cmd="redo" title="다시 하기"><i data-ic=redo></i></button>' +
      "</div>" +
      '<div class="slip-layout two-papers"><div><p class="muted small">여기를 눌러 워드처럼 고쳐요. <b>{{이름}}</b> 처럼 생긴 글자는 명세서를 뽑을 때 진짜 내용으로 바뀌어요.</p><div class="slip-paper"><div class="slip" contenteditable="true" data-ed></div></div></div>' +
      '<div><p class="muted small">미리보기 (연습용 자료로 채운 모습)</p><div class="slip-paper"><div class="slip" data-pv></div></div></div></div>' +
      '<div class="toolbar"><button class="btn danger" data-reset>처음 양식으로 되돌리기</button><span class="grow"></span><span class="muted small" data-state></span><button class="btn primary" data-save>양식 저장</button></div>';
    const ed = el.querySelector("[data-ed]"), pv = el.querySelector("[data-pv]"), state = el.querySelector("[data-state]");
    ed.innerHTML = S.template;
    const sample = Slip.sample();
    let range = null, dirty = false;
    const preview = () => { pv.innerHTML = Slip.render(ed.innerHTML, sample.pr, sample.row); };
    const changed = () => { dirty = true; state.textContent = "아직 저장하지 않았어요"; preview(); };
    const keep = () => { const s = window.getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
    const back = () => { ed.focus(); if (range) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(range); } };
    const cmd = (c, v) => { back(); document.execCommand(c, false, v); keep(); changed(); };
    const cellAt = () => { let n = range ? range.startContainer : null; while (n && n !== ed) { if (n.nodeType === 1 && (n.tagName === "TD" || n.tagName === "TH")) return n; n = n.parentNode; } return null; };
    ed.addEventListener("keyup", keep); ed.addEventListener("mouseup", keep); ed.addEventListener("input", changed);
    el.querySelector(".editor-bar").addEventListener("mousedown", e => { if (e.target.closest("button")) e.preventDefault(); });
    el.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-cmd")) cmd(b.getAttribute("data-cmd"));
      else if (b.hasAttribute("data-block")) cmd("formatBlock", "<" + b.getAttribute("data-block") + ">");
      else if (b.hasAttribute("data-hr")) cmd("insertHorizontalRule");
      else if (b.hasAttribute("data-table")) {
        App.modal({ title: "표 넣기", body: '<div class="form"><label class="row"><span>줄 수</span><input class="num" data-r value="3"></label><label class="row"><span>칸 수</span><input class="num" data-c value="2"></label></div>', buttons: [{ label: "취소" }, { label: "넣기", primary: true, onClick(m) {
          const r = Math.min(30, Math.max(1, App.toNum(m.body.querySelector("[data-r]").value) || 3)), c = Math.min(10, Math.max(1, App.toNum(m.body.querySelector("[data-c]").value) || 2));
          let h = "<table><tbody>"; for (let i = 0; i < r; i++) { h += "<tr>"; for (let j = 0; j < c; j++) h += i === 0 ? "<th>제목</th>" : "<td>&nbsp;</td>"; h += "</tr>"; } h += "</tbody></table><p><br></p>";
          m.close(); cmd("insertHTML", h);
        } }] });
      }
      else if (b.hasAttribute("data-row") || b.hasAttribute("data-col")) {
        const td = cellAt(); if (!td) { App.toast("먼저 표 안의 칸을 눌러 주세요."); return; }
        const tr = td.parentNode, tb = tr.parentNode, ci = Array.prototype.indexOf.call(tr.children, td);
        if (b.getAttribute("data-row") === "add") { const n = tr.cloneNode(true); Array.prototype.forEach.call(n.children, c => c.innerHTML = "&nbsp;"); tb.insertBefore(n, tr.nextSibling); }
        else if (b.getAttribute("data-row") === "del") { if (tb.children.length > 1) tr.remove(); else tr.closest("table").remove(); range = null; }
        else if (b.getAttribute("data-col") === "add") Array.prototype.forEach.call(tr.closest("table").querySelectorAll("tr"), r => { const ref = r.children[ci]; if (!ref) return; const n = document.createElement(ref.tagName); n.innerHTML = "&nbsp;"; r.insertBefore(n, ref.nextSibling); });
        else { Array.prototype.forEach.call(tr.closest("table").querySelectorAll("tr"), r => { if (r.children.length > 1 && r.children[ci]) r.children[ci].remove(); }); range = null; }
        changed();
      }
      else if (b.hasAttribute("data-save")) { S.template = ed.innerHTML; DB.saveSettings(); dirty = false; state.textContent = "저장했어요 ✓"; App.toast("양식을 저장했어요."); }
      else if (b.hasAttribute("data-reset")) App.ask("처음 양식으로 되돌릴까요?\n지금까지 고친 양식은 사라져요.", "되돌리기", true).then(ok => { if (ok) { ed.innerHTML = DB.DEFAULT_TEMPLATE; S.template = DB.DEFAULT_TEMPLATE; DB.saveSettings(); preview(); state.textContent = "처음 양식으로 되돌렸어요"; } });
    };
    el.onchange = e => {
      const t = e.target;
      if (t.matches("[data-size]") && t.value) { cmd("fontSize", t.value); t.value = ""; }
      else if (t.matches("[data-color]")) cmd("foreColor", t.value);
      else if (t.matches("[data-ins]") && t.value) { cmd("insertText", "{{" + t.value + "}}"); t.value = ""; }
    };
    preview();
  }

  // ───── 4. 신고 자료 ─────
  function filingTab(el) {
    function data() {
      const ym = st.ym, p = { from: ym + "-01", to: ym + "-" + App.pad2(App.monthDays(ym)) };
      const res = Calc.run(p);
      const amt = (r, id) => r.lines.filter(l => l.name === id).reduce((s, l) => s + l.amount, 0);
      const daily = res.filter(r => r.worker.type === "daily").map(r => [r.worker.name, r.worker.rrn || "", r.worker.phone || "", r.basic.days.map(d => +d.date.slice(8)).join(", "), r.basic.workDays, r.basic.sumHours || "", r.payTotal, r.nontax, amt(r, "소득세"), amt(r, "지방소득세"), amt(r, "고용보험")]);
      const free = res.filter(r => r.worker.type === "free").map(r => [r.worker.name, r.worker.rrn || "", r.payTotal, amt(r, "소득세"), amt(r, "지방소득세")]);
      return { daily, free, dh: ["이름", "주민등록번호", "연락처", "일한 날짜", "근로일수", "근로시간", "보수총액(지급액)", "비과세", "소득세", "지방소득세", "고용보험"], fh: ["이름", "주민등록번호", "지급액", "소득세", "지방소득세"] };
    }
    function tbl(head, rows) {
      if (!rows.length) return '<p class="empty">해당하는 사람이 없어요.</p>';
      return '<div class="table-wrap"><table class="tbl"><thead><tr>' + head.map(h => "<th>" + h + "</th>").join("") + "</tr></thead><tbody>" + rows.map(r => "<tr>" + r.map((c, i) => "<td" + (typeof c === "number" ? ' class="r"' : "") + ">" + (typeof c === "number" ? App.num(c) : esc(c)) + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
    }
    function draw() {
      const d = data(), next = App.addMonths(st.ym, 1), nm = +next.slice(5);
      el.innerHTML = '<div class="toolbar"><div class="month-nav"><button class="btn icon" data-m="-1"><i data-ic=left></i></button><b>' + App.monthLabel(st.ym) + '</b><button class="btn icon" data-m="1"><i data-ic=right></i></button></div><span class="grow"></span><button class="btn" data-xlsx>엑셀로 내려받기</button></div>' +
        '<div class="info-box"><b>' + App.monthLabel(st.ym) + " 일한 것, 언제까지 신고하나요?</b><ul>" +
        "<li><b>" + nm + "월 15일까지</b> — 근로내용확인신고 (근로복지공단 고용·산재보험 토탈서비스)</li>" +
        "<li><b>" + nm + "월 말일까지</b> — 일용근로소득 지급명세서 (국세청 홈택스). 급여를 준 달의 다음 달 말일이에요. 세금이 0원이어도 내야 해요.</li>" +
        "<li><b>" + nm + "월 10일까지</b> — 뗀 세금(원천세) 신고·납부 (홈택스)</li></ul>" +
        '<span class="small">이 표는 신고할 때 옮겨 적기 쉽게 정리한 것이에요. 실제 신고는 홈택스·토탈서비스에서 직접 하거나 세무사에게 맡겨 주세요. 주민등록번호 칸이 비어 있으면 급여 → 근로자 항목에서 "주민등록번호"를 켜고 적어 주세요.</span></div>' +
        "<h3>일용직</h3>" + tbl(d.dh, d.daily) + "<h3>프리랜서 (사업소득 3.3%)</h3>" + tbl(d.fh, d.free);
    }
    el.onclick = e => {
      const m = e.target.closest("[data-m]"); if (m) { st.ym = App.addMonths(st.ym, +m.getAttribute("data-m")); draw(); return; }
      if (e.target.closest("[data-xlsx]")) { const d = data(); App.Xlsx.save("신고자료_" + st.ym + ".xlsx", [{ name: "일용직", rows: [d.dh].concat(d.daily) }, { name: "프리랜서", rows: [d.fh].concat(d.free) }]); }
    };
    draw();
  }

  // ───── 5. 집계 ─────
  function sumTab(el) {
    const S = DB.settings();
    function draw() {
      const ym = st.ym, recs = DB.recordsBetween(ym + "-01", ym + "-31");
      const site = {};
      recs.forEach(r => {
        const k = r.site || "(장소 없음)", w = DB.worker(r.wid); if (!w) return;
        const s = site[k] || (site[k] = { people: {}, days: 0, hours: 0, amt: 0 });
        s.people[r.wid] = 1; s.days += Number(r.days) || 0; s.hours += Number(r.hours) || 0; s.amt += Calc.recAmount(r, w, S);
      });
      const sk = Object.keys(site).sort();
      const hasDept = DB.depts().length > 0, sel = deptSelect();
      // 이 달 부서별 (근무 기록 기준, 세금 떼기 전 기본급)
      const md = {};
      recs.forEach(r => {
        const w = DB.worker(r.wid); if (!w) return;
        const d = DB.dept(w.dept), k = d ? d.id : "-";
        const x = md[k] || (md[k] = { code: d ? d.code : "", name: d ? d.name : "(부서 없음)", people: {}, days: {}, sumDays: 0, hours: 0, amt: 0 });
        x.people[r.wid] = 1; x.days[r.wid + r.date] = 1; x.sumDays += Number(r.days) || 0; x.hours += Number(r.hours) || 0; x.amt += Calc.recAmount(r, w, S);
      });
      const mk = DB.depts().map(d => d.id).concat(["-"]).filter(k => md[k]);
      // 올해 사람별·달별 금액
      const y = st.year, all = DB.recordsBetween(y + "-01-01", y + "-12-31"), byW = {};
      all.forEach(r => { const m = +r.date.slice(5, 7); ((byW[r.wid] || (byW[r.wid] = {}))[m] || (byW[r.wid][m] = [])).push(r); });
      const yrowsAll = DB.workers().filter(w => byW[w.id]).map(w => { const a = []; let t = 0; for (let m = 1; m <= 12; m++) { const v = byW[w.id][m] ? Calc.basic(w, byW[w.id][m], S).amount : 0; a.push(v); t += v; } return { w, a, t }; });
      const yrows = yrowsAll.filter(r => DB.inDept(r.w, st.dept));
      // 올해 부서별·달별
      const yd = {};
      yrowsAll.forEach(r => { const d = DB.dept(r.w.dept), k = d ? d.id : "-"; const x = yd[k] || (yd[k] = { label: d ? DB.deptLabel(d.id) : "(부서 없음)", a: Array(12).fill(0), t: 0 }); r.a.forEach((v, i) => x.a[i] += v); x.t += r.t; });
      const yk = DB.depts().map(d => d.id).concat(["-"]).filter(k => yd[k]);
      const months = Array.from({ length: 12 }, (_, i) => "<th>" + (i + 1) + "월</th>").join("");
      const sumRow = (label, list) => { const a = Array(12).fill(0); let t = 0; list.forEach(r => { r.a.forEach((v, i) => a[i] += v); t += r.t; }); return "<tfoot><tr><td" + (label[1] ? ' colspan="2"' : "") + ">" + label[0] + "</td>" + a.map(v => "<td class='r'>" + (v ? App.num(v) : "") + "</td>").join("") + "<td class='r'>" + App.num(t) + "</td></tr></tfoot>"; };
      el.innerHTML = '<div class="toolbar"><div class="month-nav"><button class="btn icon" data-m="-1"><i data-ic=left></i></button><b>' + App.monthLabel(ym) + '</b><button class="btn icon" data-m="1"><i data-ic=right></i></button></div><span class="grow"></span><button class="btn" data-xlsx>엑셀로 내려받기</button></div>' +
        (hasDept ? "<h3>부서별 (" + App.monthLabel(ym) + ")</h3>" +
          (mk.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>부서코드</th><th>부서 이름</th><th>사람 수</th><th>일한 날(사람×날)</th><th>일수 합</th><th>시간 합</th><th>금액(기본급)</th></tr></thead><tbody>' +
            mk.map(k => { const x = md[k]; return "<tr><td>" + esc(x.code) + "</td><td>" + esc(x.name) + "</td><td class='r'>" + Object.keys(x.people).length + "명</td><td class='r'>" + Object.keys(x.days).length + "</td><td class='r'>" + App.dec(x.sumDays) + "</td><td class='r'>" + App.dec(x.hours) + "</td><td class='r'>" + App.num(x.amt) + "</td></tr>"; }).join("") +
            "</tbody><tfoot><tr><td colspan='2'>합계</td><td class='r'>" + mk.reduce((s, k) => s + Object.keys(md[k].people).length, 0) + "명</td><td class='r'>" + mk.reduce((s, k) => s + Object.keys(md[k].days).length, 0) + "</td><td class='r'>" + App.dec(mk.reduce((s, k) => s + md[k].sumDays, 0)) + "</td><td class='r'>" + App.dec(mk.reduce((s, k) => s + md[k].hours, 0)) + "</td><td class='r'>" + App.num(mk.reduce((s, k) => s + md[k].amt, 0)) + "</td></tr></tfoot></table></div>" : '<p class="empty">이 달에는 기록이 없어요.</p>') : "") +
        "<h3>근무 장소별 (" + App.monthLabel(ym) + ")</h3>" +
        (sk.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>근무 장소</th><th>사람 수</th><th>일수 합</th><th>시간 합</th><th>금액(기본급)</th></tr></thead><tbody>' + sk.map(k => "<tr><td>" + esc(k) + "</td><td class='r'>" + Object.keys(site[k].people).length + "</td><td class='r'>" + App.dec(site[k].days) + "</td><td class='r'>" + App.dec(site[k].hours) + "</td><td class='r'>" + App.num(site[k].amt) + "</td></tr>").join("") + "</tbody></table></div>" : '<p class="empty">이 달에는 기록이 없어요.</p>') +
        '<h3>한 해 금액 <select data-year>' + [0, 1, 2, 3].map(i => { const yy = String(+App.today().slice(0, 4) - i); return "<option" + (yy === y ? " selected" : "") + ">" + yy + "</option>"; }).join("") + "</select></h3>" +
        (hasDept && yk.length ? "<h4>부서별</h4>" + '<div class="table-wrap"><table class="tbl"><thead><tr><th>부서</th>' + months + "<th>합계</th></tr></thead><tbody>" + yk.map(k => "<tr><td>" + esc(yd[k].label) + "</td>" + yd[k].a.map(v => "<td class='r'>" + (v ? App.num(v) : "") + "</td>").join("") + "<td class='r'><b>" + App.num(yd[k].t) + "</b></td></tr>").join("") + "</tbody>" + sumRow(["합계"], yk.map(k => yd[k])) + "</table></div>" : "") +
        "<h4>사람별 " + sel + "</h4>" +
        (yrows.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>이름</th>' + (hasDept ? "<th>부서</th>" : "") + months + "<th>합계</th></tr></thead><tbody>" + yrows.map(r => "<tr><td>" + esc(r.w.name) + "</td>" + (hasDept ? "<td>" + esc(DB.deptLabel(r.w.dept)) + "</td>" : "") + r.a.map(v => "<td class='r'>" + (v ? App.num(v) : "") + "</td>").join("") + "<td class='r'><b>" + App.num(r.t) + "</b></td></tr>").join("") + "</tbody>" + sumRow(["합계", hasDept], yrows) + "</table></div>" : '<p class="empty">이 해에는 기록이 없어요.</p>') +
        "<p class='muted small'>금액은 세금을 떼기 전 기본급이에요. (일급·시급·주급·월급 기준)" + (hasDept ? " 부서는 지금 근로자에게 정해진 부서로 묶어요." : "") + "</p>";
      // 엑셀용
      el._sheets = () => {
        const sh = [];
        if (hasDept) sh.push({ name: "부서별 " + ym, rows: [["부서코드", "부서 이름", "사람 수", "일한 날", "일수 합", "시간 합", "금액(기본급)"]].concat(mk.map(k => { const x = md[k]; return [x.code, x.name, Object.keys(x.people).length, Object.keys(x.days).length, x.sumDays, x.hours, x.amt]; })) });
        sh.push({ name: "장소별 " + ym, rows: [["근무 장소", "사람 수", "일수 합", "시간 합", "금액(기본급)"]].concat(sk.map(k => [k, Object.keys(site[k].people).length, site[k].days, site[k].hours, site[k].amt])) });
        const mh = Array.from({ length: 12 }, (_, i) => (i + 1) + "월");
        if (hasDept) sh.push({ name: y + " 부서별", rows: [["부서"].concat(mh, ["합계"])].concat(yk.map(k => [yd[k].label].concat(yd[k].a, [yd[k].t]))) });
        sh.push({ name: y + " 사람별", rows: [["이름", "부서"].concat(mh, ["합계"])].concat(yrows.map(r => [r.w.name, DB.deptLabel(r.w.dept)].concat(r.a, [r.t]))) });
        return sh;
      };
    }
    el.onclick = e => {
      const m = e.target.closest("[data-m]"); if (m) { st.ym = App.addMonths(st.ym, +m.getAttribute("data-m")); draw(); return; }
      if (e.target.closest("[data-xlsx]")) App.Xlsx.save("집계_" + st.ym + ".xlsx", el._sheets());
    };
    el.onchange = e => {
      if (e.target.matches("[data-year]")) { st.year = e.target.value; draw(); }
      if (e.target.matches("[data-dept]")) { st.dept = e.target.value; draw(); }
    };
    draw();
  }

  // 다른 화면에서 "이 급여대장을 보여 줘" 할 때
  App.Reports = { show(pid) { st.pid = pid; st.dept = ""; } };

  App.screen("pay/ledger", ledgerTab);
  App.screen("pay/slips", slipTab);
  App.screen("base/template", tplTab);
  App.screen("pay/filing", filingTab);
  App.screen("pay/summary", sumTab);
})();
