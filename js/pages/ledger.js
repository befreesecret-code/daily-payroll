// 회계(가게 돈 장부)의 화면들: 한눈에 보기, 매출 마감, 적기, 거래 목록, 전표 입력, 엑셀 올리기, 달력, 받을 돈·줄 돈, 매달 나가는 돈, 보고서 4개
// 어떤 화면이 어느 메뉴에 들어가는지는 js/menu.js, 등록은 이 파일 맨 아래 App.screen(...)
(function () {
  const DB = App.DB, LG = App.Ledger, esc = App.esc;
  const L = () => DB.settings().ledger;
  const st = { ym: App.thisMonth(), year: App.today().slice(0, 4), f: { kind: "", cat: "", method: "", q: "", dept: "" }, quick: { kind: "out", date: App.today(), method: "" }, slip: null };

  // ───── 공용 조각 ─────
  const kindName = k => (k === "in" ? "들어온 돈" : "나간 돈");
  const kindTag = k => '<span class="tag ' + (k === "in" ? "tin" : "tout") + '">' + (k === "in" ? "들어옴" : "나감") + "</span>";
  const opts = (list, v, empty) => (empty !== undefined ? '<option value="">' + empty + "</option>" : "") + list.map(o => "<option" + (o === v ? " selected" : "") + ">" + esc(o) + "</option>").join("");
  const catOpts = (kind, v, empty) => (empty !== undefined ? '<option value="">' + empty + "</option>" : "") + LG.cats(kind).concat(v && LG.cat(v) && LG.cat(v).on === false ? [LG.cat(v)] : []).map(c => '<option value="' + c.id + '"' + (c.id === v ? " selected" : "") + ">" + esc(c.name) + "</option>").join("");
  const partyList = id => '<datalist id="' + id + '">' + LG.partyNames().map(n => '<option value="' + esc(n) + '">').join("") + "</datalist>";
  const hasDept = () => DB.depts().length > 0;
  const deptOpts = (v, empty) => App.Workers.deptOptions(v, false, empty || "(부서 없음)");
  function monthNav() {
    return '<div class="month-nav"><button class="btn icon" data-m="-1"><i data-ic=left></i></button><b>' + App.monthLabel(st.ym) + '</b><button class="btn icon" data-m="1"><i data-ic=right></i></button><button class="btn small" data-m="0">이번 달</button></div>';
  }
  function navClick(e, redraw) {
    const b = e.target.closest("[data-m]"); if (!b) return false;
    const n = +b.getAttribute("data-m");
    st.ym = n === 0 ? App.thisMonth() : App.addMonths(st.ym, n);
    redraw(); return true;
  }
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  // ───── 그림표 ─────
  // 가로 막대: rows [{ label, value, tip }]
  function hbars(rows, cls) {
    const max = Math.max.apply(null, rows.map(r => r.value).concat([1])), total = rows.reduce((s, r) => s + r.value, 0);
    return '<div class="hbars">' + rows.map(r =>
      '<div class="hbar" data-tip="' + esc(r.label + " · " + App.won(r.value) + " (" + pct(r.value, total) + "%)") + '"><span class="hb-label">' + esc(r.label) + '</span><span class="hb-track"><i class="' + (cls || "s1") + '" style="width:' + Math.max(0.5, (r.value / max) * 100) + '%"></i></span><span class="hb-val">' + App.num(r.value) + "</span></div>").join("") + "</div>";
  }
  // 세로 막대 2개씩: cols [{ label, a, b, tip }]  a=들어온 돈, b=나간 돈
  function cols(list, every) {
    const max = Math.max.apply(null, list.map(c => Math.max(c.a, c.b)).concat([1]));
    return '<div class="chart"><div class="legend"><span><i class="s1"></i>들어온 돈</span><span><i class="s2"></i>나간 돈</span><span class="grow"></span><span class="muted">가장 큰 값 ' + App.won(max) + '</span></div><div class="cols">' +
      list.map((c, i) => '<div class="col" data-tip="' + esc(c.tip) + '"><div class="col-bars"><i class="s1" style="height:' + (c.a ? Math.max(1.5, (c.a / max) * 100) : 0) + '%"></i><i class="s2" style="height:' + (c.b ? Math.max(1.5, (c.b / max) * 100) : 0) + '%"></i></div><span class="col-x">' + (!every || i % every === 0 || i === list.length - 1 ? esc(c.label) : "") + "</span></div>").join("") + "</div></div>";
  }

  // ───── 거래 한 줄 적기·고치기 창 ─────
  function txnModal(t, onDone, preset) {
    const isNew = !t, S = L();
    const fromPay = t && t.src && t.src.indexOf("payroll:") === 0, shut = !!t && LG.isLocked(t.date);
    const auto = fromPay || shut; // 고칠 수 없는 기록
    const d = Object.assign({ date: App.today(), kind: "out", cat: "", amount: "", method: S.methods[0], proof: "" }, preset || {}, t || {});
    let vatTouched = !isNew;
    const body = document.createElement("div");
    function draw() {
      body.innerHTML = (shut ? '<p class="info-box"><i data-ic=lock></i> 마감한 달의 기록이라 고칠 수 없어요. 고치려면 회계 → 세무사 자료에서 마감을 풀어 주세요.</p>' : fromPay ? '<p class="info-box">급여대장에서 저절로 만든 기록이에요. 급여대장을 지우거나 다시 저장하면 함께 바뀌어요. 여기서 지우면 다시 생기지 않아요.</p>' : "") +
        '<div class="form">' +
        '<div class="row"><span>구분</span><div class="seg"><button data-kind="in" class="' + (d.kind === "in" ? "on" : "") + '">들어온 돈</button><button data-kind="out" class="' + (d.kind === "out" ? "on" : "") + '">나간 돈</button></div></div>' +
        '<label class="row"><span>날짜</span><input type="date" data-k="date" value="' + esc(d.date) + '"></label>' +
        '<label class="row"><span>항목</span><select data-k="cat">' + catOpts(d.kind, d.cat) + "</select></label>" +
        '<label class="row"><span>금액</span><input class="num" data-k="amount" inputmode="numeric" value="' + (d.amount ? App.num(d.amount) : "") + '" placeholder="예: 55000"></label>' +
        '<label class="row"><span>거래처</span><input data-k="party" list="tm-party" value="' + esc(d.party || "") + '" placeholder="누구에게 받았는지 / 어디에 썼는지"></label>' +
        '<label class="row"><span>결제 방법</span><select data-k="method">' + opts(S.methods, d.method) + "</select></label>" +
        '<label class="row"><span>증빙</span><select data-k="proof">' + opts(S.proofs, d.proof || "없음") + '</select><small class="muted">세금계산서·카드·현금영수증으로 쓴 돈은 부가세를 돌려받을 수 있어요.</small></label>' +
        (S.taxType === "free" ? "" : '<label class="row check"><input type="checkbox" data-k="vat" ' + (d.vat ? "checked" : "") + "> <span>부가세가 들어 있는 금액이에요</span></label>") +
        '<label class="row check"><input type="checkbox" data-k="pending" ' + (d.pending ? "checked" : "") + "> <span>" + (d.kind === "in" ? "아직 못 받았어요 (외상·나중에 받기)" : "아직 안 줬어요 (외상·나중에 주기)") + "</span></label>" +
        '<label class="row" data-due style="' + (d.pending ? "" : "display:none") + '"><span>' + (d.kind === "in" ? "받기로 한 날" : "주기로 한 날") + '</span><input type="date" data-k="due" value="' + esc(d.due || "") + '"></label>' +
        (hasDept() ? '<label class="row"><span>부서</span><select data-k="dept">' + deptOpts(d.dept) + "</select></label>" : "") +
        '<label class="row"><span>메모</span><input data-k="memo" value="' + esc(d.memo || "") + '"></label>' +
        "</div>" + partyList("tm-party");
      if (auto) body.querySelectorAll("input,select,.seg button").forEach(x => x.disabled = true);
    }
    function read() {
      body.querySelectorAll("[data-k]").forEach(i => { const k = i.getAttribute("data-k"); d[k] = i.type === "checkbox" ? i.checked : i.value; });
      if (!vatTouched) d.vat = LG.defaultVat(d);
    }
    body.addEventListener("click", e => { const b = e.target.closest("[data-kind]"); if (b && !auto) { read(); d.kind = b.getAttribute("data-kind"); d.cat = ""; draw(); } });
    body.addEventListener("change", e => {
      const k = e.target.getAttribute("data-k");
      if (k === "vat") vatTouched = true;
      if (k === "pending") { body.querySelector("[data-due]").style.display = e.target.checked ? "" : "none"; }
      if (k === "party" && isNew) { const g = LG.guessCat(e.target.value, d.kind); if (g) body.querySelector('[data-k="cat"]').value = g; }
      if ((k === "proof" || k === "cat") && !vatTouched) { read(); const v = body.querySelector('[data-k="vat"]'); if (v) v.checked = d.vat; }
    });
    draw();
    const buttons = [];
    if (!isNew && !shut) buttons.push({ label: "지우기", danger: true, left: true, onClick(m) { App.ask("이 기록을 지울까요?", "지우기", true).then(ok => { if (ok) { LG.remove([t.id]); m.close(); if (onDone) onDone(); } }); } });
    buttons.push({ label: auto ? "닫기" : "취소" });
    if (!auto) buttons.push({ label: "저장", primary: true, onClick(m) {
      read();
      if (!(App.toNum(d.amount) > 0)) { App.toast("금액을 적어 주세요."); return; }
      if (!App.normDate(d.date)) { App.toast("날짜를 골라 주세요."); return; }
      if (!(isNew ? LG.add(d) : LG.update(t, d))) return; // 마감한 달이면 저장되지 않는다
      m.close(); App.toast("저장했어요."); if (onDone) onDone();
    } });
    const m = App.modal({ title: isNew ? "장부에 적기" : "기록 고치기", body, buttons });
    body.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT" && !auto) m.el.querySelector(".btn.primary").click(); });
  }

  // ───── 오늘 매출 마감: 결제 방법별 매출을 한 번에 ─────
  function dayClose(date, onDone) {
    const S = L();
    const body = document.createElement("div");
    function draw() {
      const have = LG.between(date, date).filter(t => t.kind === "in" && t.cat === "c_sales" && t.src === "close");
      const by = {}; have.forEach(t => by[t.method] = t);
      const fee = LG.between(date, date).filter(t => t.src === "close" && t.kind === "out")[0];
      const others = LG.between(date, date).filter(t => t.kind === "in" && t.src !== "close").reduce((s, t) => s + t.amount, 0);
      body.innerHTML = '<div class="form"><label class="row"><span>날짜</span><input type="date" data-date value="' + date + '"></label>' +
        S.salesMethods.map(m => '<label class="row"><span>' + esc(m) + ' 매출</span><input class="num" data-m="' + esc(m) + '" inputmode="numeric" value="' + (by[m] ? App.num(by[m].amount) : "") + '" placeholder="0"></label>').join("") +
        '<label class="row"><span>떼인 돈 (수수료)</span><input class="num" data-fee inputmode="numeric" value="' + (fee ? App.num(fee.amount) : "") + '" placeholder="0"><small class="muted">배달앱·카드사가 떼어 간 수수료를 알면 적어요. 나간 돈(수수료)으로 따로 적혀요. 몰라도 괜찮아요.</small></label>' +
        '<label class="row"><span>메모</span><input data-memo value="' + esc((have[0] || {}).memo || "") + '" placeholder="예: 비 와서 손님 적음"></label>' +
        (S.salesMethods.indexOf("현금") >= 0 ? '<label class="row"><span>금고의 현금 (세어 본 돈)</span><input class="num" data-cash inputmode="numeric" value="' + ((DB.cash()[date] || {}).counted !== undefined ? App.num(DB.cash()[date].counted) : "") + '" placeholder="안 적어도 돼요"><small class="muted">적으면 장부와 맞는지 바로 알려 줘요.</small></label>' : "") + "</div>" +
        '<p class="small" data-cashmsg></p>' +
        '<p class="net-line">이 날 매출 합계 <b data-sum></b></p>' +
        '<p class="info-box small">매출은 <b>손님이 낸 돈</b>(주문 금액)으로 적어 주세요. 배달앱이나 카드사에서 통장으로 들어온 돈은 수수료를 뗀 금액이라 매출보다 적어요.</p>' +
        '<p class="muted small">' + (have.length ? "이 날은 이미 마감했어요. 숫자를 고치고 저장하면 바뀌어요. " : "") + (others ? "이 날 따로 적어 둔 들어온 돈 " + App.won(others) + "은 그대로 두고 더해져요. " : "") + "칸에 나오는 결제 방법과 거스름돈은 설정 → 장부 설정에서 바꿀 수 있어요.</p>";
      sum();
    }
    // 장부대로라면 금고에 있어야 할 현금 = 거스름돈 + 현금 매출 − 그날 현금으로 쓴 돈
    function cashExpected() {
      const inp = body.querySelector('[data-m="현금"]');
      const spent = LG.between(date, date).filter(t => t.kind === "out" && t.method === "현금" && t.src !== "close").reduce((a, t) => a + t.amount, 0);
      return (Number(S.cashFloat) || 0) + (inp ? App.toNum(inp.value) || 0 : 0) - spent;
    }
    function sum() {
      let s = 0; body.querySelectorAll("[data-m]").forEach(i => s += App.toNum(i.value) || 0); body.querySelector("[data-sum]").textContent = App.won(s);
      const c = body.querySelector("[data-cash]"), msg = body.querySelector("[data-cashmsg]");
      if (!c) return;
      const counted = App.toNum(c.value), exp = cashExpected();
      if (counted === null) { msg.className = "small muted"; msg.textContent = "장부대로라면 금고에 " + App.won(exp) + "이 있어야 해요. (거스름돈 " + App.won(S.cashFloat || 0) + " + 현금 매출 − 현금으로 쓴 돈)"; return; }
      const diff = counted - exp;
      msg.className = diff === 0 ? "ok-box" : "warn-box";
      msg.textContent = diff === 0 ? "✓ 금고의 현금이 장부와 딱 맞아요." : "금고에 " + App.won(Math.abs(diff)) + (diff > 0 ? " 더 있어요." : " 모자라요.") + " (장부대로라면 " + App.won(exp) + ") 빠뜨린 매출이나 지출이 없는지 봐 주세요.";
    }
    body.addEventListener("input", sum);
    body.addEventListener("change", e => { if (e.target.matches("[data-date]") && e.target.value) { date = e.target.value; draw(); } });
    draw();
    const m = App.modal({ title: "매출 마감", body, buttons: [{ label: "취소" }, { label: "저장", primary: true, onClick(mm) {
      if (LG.isLocked(date)) { LG.lockWarn(); return; }
      const memo = body.querySelector("[data-memo]").value.trim();
      const cInp = body.querySelector("[data-cash]"), counted = cInp ? App.toNum(cInp.value) : null;
      if (counted === null) delete DB.cash()[date]; else DB.cash()[date] = { counted, expected: cashExpected() };
      DB.saveCash();
      const old = LG.between(date, date).filter(t => t.src === "close").map(t => t.id);
      if (old.length) LG.remove(old);
      let n = 0;
      body.querySelectorAll("[data-m]").forEach(i => {
        const a = App.toNum(i.value); if (!(a > 0)) return;
        const method = i.getAttribute("data-m");
        LG.add({ date, kind: "in", cat: "c_sales", amount: a, method, proof: method === "현금" ? "없음" : "카드", memo, src: "close" }, true); n++;
      });
      const fa = App.toNum(body.querySelector("[data-fee]").value);
      if (fa > 0) LG.add({ date, kind: "out", cat: "c_fee", amount: fa, method: "배달앱", proof: "없음", memo: "매출에서 떼인 수수료", src: "close" }, true);
      DB.saveTxns(); mm.close(); App.toast(n ? App.dateLabel(date) + " 매출을 적었어요." : "매출을 비웠어요."); if (onDone) onDone();
    } }] });
    body.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT") m.el.querySelector(".btn.primary").click(); });
  }

  // ───── 매출 마감 화면: 한 달 치 마감을 표로 보고, 날짜를 눌러 적는다 ─────
  function closeScreen(el) {
    function draw() {
      const ym = st.ym, S = L(), n = App.monthDays(ym), today = App.today(), cash = DB.cash(), by = {};
      LG.month(ym).forEach(t => {
        const d = by[t.date] || (by[t.date] = { m: {}, fee: 0, other: 0, total: 0, closed: false });
        if (t.src === "close") { d.closed = true; if (t.kind === "in") { d.m[t.method] = (d.m[t.method] || 0) + t.amount; d.total += t.amount; } else d.fee += t.amount; }
        else if (t.kind === "in" && t.cat === "c_sales") d.other += t.amount;
      });
      const days = []; for (let i = 1; i <= n; i++) { const date = ym + "-" + App.pad2(i); if (date <= today) days.push(date); }
      const closed = days.filter(d => by[d] && by[d].closed), tot = closed.reduce((a, d) => a + by[d].total, 0), fee = closed.reduce((a, d) => a + by[d].fee, 0);
      const cashCell = date => { const c = cash[date]; if (!c) return '<span class="muted">-</span>'; const diff = c.counted - c.expected; return diff === 0 ? '<span class="ok-text">✓ 맞아요</span>' : '<span class="bad-text">' + App.num(Math.abs(diff)) + (diff > 0 ? " 남음" : " 모자람") + "</span>"; };
      el.innerHTML = '<div class="toolbar">' + monthNav() + '<span class="grow"></span><button class="btn primary" data-day="' + (ym === App.thisMonth() ? today : ym + "-01") + '"><i data-ic=receipt></i> ' + (ym === App.thisMonth() ? "오늘" : "") + " 매출 마감하기</button></div>" +
        (LG.isLocked(ym + "-01") ? '<p class="info-box"><i data-ic=lock></i> 마감한 달이에요. 고치려면 회계 → 세무사 자료에서 마감을 풀어 주세요.</p>' : "") +
        '<div class="cards"><div class="card stat"><div class="stat-label">마감한 날</div><div class="stat-value">' + closed.length + "일 <small class='muted'>/ " + days.length + '일</small></div></div><div class="card stat"><div class="stat-label">매출 합계</div><div class="stat-value">' + App.won(tot) + '</div></div><div class="card stat"><div class="stat-label">하루 평균</div><div class="stat-value">' + App.won(closed.length ? tot / closed.length : 0) + '</div></div><div class="card stat"><div class="stat-label">떼인 돈 (수수료)</div><div class="stat-value">' + App.won(fee) + "</div></div></div>" +
        (days.length ? '<div class="table-wrap"><table class="tbl hover"><thead><tr><th>날짜</th>' + S.salesMethods.map(m => '<th class="r">' + esc(m) + "</th>").join("") + '<th class="r sum">매출 합계</th><th class="r">떼인 돈</th><th class="r">따로 적은 매출</th><th>현금 맞추기</th><th></th></tr></thead><tbody>' +
          days.slice().reverse().map(date => { const d = by[date] || { m: {}, fee: 0, other: 0, total: 0 }, wd = App.dow(date);
            return '<tr data-day="' + date + '"' + (d.closed ? "" : ' class="dim"') + "><td>" + date.slice(5) + " (" + App.DOW[wd] + ")</td>" + S.salesMethods.map(m => "<td class='r'>" + (d.m[m] ? App.num(d.m[m]) : "") + "</td>").join("") + "<td class='r'><b>" + (d.closed ? App.num(d.total) : "") + "</b></td><td class='r'>" + (d.fee ? App.num(d.fee) : "") + "</td><td class='r'>" + (d.other ? App.num(d.other) : "") + "</td><td>" + cashCell(date) + '</td><td><span class="btn small">' + (d.closed ? "고치기" : "적기") + "</span></td></tr>"; }).join("") +
          "</tbody><tfoot><tr><td>합계</td>" + S.salesMethods.map(m => "<td class='r'>" + App.num(closed.reduce((a, d) => a + (by[d].m[m] || 0), 0)) + "</td>").join("") + "<td class='r'>" + App.num(tot) + "</td><td class='r'>" + App.num(fee) + '</td><td colspan="3"></td></tr></tfoot></table></div>' : '<p class="empty">아직 지나지 않은 달이에요.</p>') +
        '<p class="muted small">날짜를 누르면 그날 매출을 결제 방법별로 한 번에 적어요. 흐리게 보이는 날은 아직 마감하지 않은 날이에요. "현금 맞추기"는 금고의 현금을 세어 적었을 때 장부와 맞는지 보여 줘요.</p>';
    }
    el.onclick = e => { if (navClick(e, draw)) return; const d = e.target.closest("[data-day]"); if (d) dayClose(d.getAttribute("data-day"), draw); };
    draw();
  }

  // ───── 1. 한눈에 보기 ─────
  function overviewTab(el) {
    function draw() {
      const ym = st.ym, list = LG.month(ym), s = LG.summary(list), prev = LG.summary(LG.month(App.addMonths(ym, -1)));
      const S = L(), n = App.monthDays(ym);
      const diff = (a, b) => (b ? '<small class="muted">지난달보다 ' + (a >= b ? "▲ " : "▼ ") + App.num(Math.abs(a - b)) + "원 (" + (a >= b ? "+" : "−") + Math.abs(pct(a - b, b)) + "%)</small>" : '<small class="muted">지난달 기록 없음</small>');
      const days = []; for (let d = 1; d <= n; d++) { const date = ym + "-" + App.pad2(d), x = s.byDay[date] || { in: 0, out: 0 }; days.push({ label: String(d), a: x.in, b: x.out, tip: App.dateLabel(date) + " · 들어온 돈 " + App.won(x.in) + " · 나간 돈 " + App.won(x.out) }); }
      const outCats = LG.cats("out", true).filter(c => !c.personal && s.byCat[c.id]).map(c => ({ label: c.name, value: s.byCat[c.id] })).sort((a, b) => b.value - a.value);
      const methods = Object.keys(s.byMethodIn).map(m => ({ label: m, value: s.byMethodIn[m] })).sort((a, b) => b.value - a.value);
      const six = []; for (let i = 5; i >= 0; i--) { const m = App.addMonths(ym, -i), x = LG.summary(LG.month(m)); six.push({ label: (+m.slice(5)) + "월", a: x.in, b: x.out, tip: App.monthLabel(m) + " · 들어온 돈 " + App.won(x.in) + " · 나간 돈 " + App.won(x.out) + " · 남은 돈 " + App.won(x.profit) }); }
      const all = DB.txns(), pend = LG.summary(all.filter(t => t.pending));
      const vat = LG.vatEstimate(list), issues = LG.proofIssues(list), rec = LG.recurStatus(ym).filter(x => !x.done);
      const held = LG.withheld(ym), notMine = Math.max(0, vat.due || 0) + held;
      const notes = [];
      if (rec.length) notes.push('매달 나가는 돈 ' + rec.length + '건을 아직 ' + (+ym.slice(5)) + '월 장부에 넣지 않았어요. <a href="#acct/recur">넣으러 가기</a>');
      if (issues.length) notes.push('3만원 넘게 썼는데 증빙이 없는 지출이 ' + issues.length + '건 있어요. 세금을 덜 내려면 증빙을 챙겨 주세요. <a href="#acct/tax">세무사 자료에서 보기</a>');
      if (s.personal) notes.push("사업과 상관없는 개인 돈 " + App.won(s.personal) + "은 남은 돈 계산에서 뺐어요.");
      el.innerHTML = '<div class="toolbar">' + monthNav() + '<span class="grow"></span><button class="btn primary" data-close><i data-ic=receipt></i> 매출 마감</button><button class="btn" data-add="out"><i data-ic=plus></i> 나간 돈 적기</button><button class="btn" data-add="in"><i data-ic=plus></i> 들어온 돈 적기</button></div>' +
        (!DB.txns().length ? '<div class="card start"><h2>장부를 시작해 볼까요?</h2><p>날마다 <b>매출 마감</b>으로 그날 번 돈을 적고, 돈을 쓸 때마다 <b>나간 돈 적기</b>를 누르면 돼요. 통장·카드 내역 엑셀이 있으면 <b>엑셀 올리기</b>로 한꺼번에 넣을 수 있어요.</p><div class="toolbar"><button class="btn" data-sample>연습용 장부로 먼저 구경하기</button></div></div>' : "") +
        '<div class="cards">' +
          '<div class="card stat"><div class="stat-label">들어온 돈</div><div class="stat-value">' + App.won(s.in) + "</div>" + diff(s.in, prev.in) + "</div>" +
          '<div class="card stat"><div class="stat-label">나간 돈</div><div class="stat-value">' + App.won(s.out) + "</div>" + diff(s.out, prev.out) + "</div>" +
          '<div class="card stat hl"><div class="stat-label">남은 돈</div><div class="stat-value">' + App.won(s.profit) + '</div><small class="muted">들어온 돈의 ' + pct(s.profit, s.in) + "%</small></div>" +
          '<div class="card stat" data-tip="부가세 어림 ' + App.won(Math.max(0, vat.due || 0)) + " + 급여에서 떼어 둔 세금·보험료 " + App.won(held) + '"><div class="stat-label">내 돈이 아닌 돈 (따로 떼어 두기)</div><div class="stat-value">' + App.won(notMine) + '</div><small class="muted">나중에 낼 부가세 + 급여에서 뗀 세금</small></div>' +
          '<div class="card stat"><div class="stat-label">받을 돈 · 줄 돈</div><div class="stat-value small">' + App.won(pend.recv) + " · " + App.won(pend.pay) + '</div><small class="muted">아직 안 끝난 외상 (전체)</small></div>' +
          (App.Labor && !App.Nav.hidden("acct/labor") ? (lab => '<a class="card stat' + (lab.goal && lab.ratio !== null && lab.ratio > lab.goal ? " warn-stat" : "") + '" href="#acct/labor"><div class="stat-label">인건비 비율</div><div class="stat-value">' + App.Labor.pctText(lab.ratio) + '</div><small class="muted">인건비 ' + App.won(lab.labor) + (lab.goal ? " · 목표 " + lab.goal + "%" : "") + "</small></a>")(App.Labor.month(ym)) : "") +
        "</div>" +
        (S.goal > 0 ? '<div class="card"><div class="goal-head"><b>' + (+ym.slice(5)) + "월 매출 목표</b><span>" + App.won(s.in) + " / " + App.won(S.goal) + " (" + pct(s.in, S.goal) + '%)</span></div><div class="meter" data-tip="목표의 ' + pct(s.in, S.goal) + '%"><i style="width:' + Math.min(100, pct(s.in, S.goal)) + '%"></i></div></div>' : "") +
        (notes.length ? '<div class="warn-box"><b>확인해 주세요</b><ul>' + notes.map(x => "<li>" + x + "</li>").join("") + "</ul></div>" : "") +
        '<div class="card"><h2>날마다 들어온 돈·나간 돈</h2>' + (list.length ? cols(days, 5) : '<p class="empty">이 달에는 기록이 없어요.</p>') + "</div>" +
        '<div class="two"><div class="card"><h2>어디에 썼나요</h2>' + (outCats.length ? hbars(outCats, "s2") : '<p class="muted">나간 돈 기록이 없어요.</p>') + "</div>" +
        '<div class="card"><h2>어떻게 받았나요</h2>' + (methods.length ? hbars(methods, "s1") : '<p class="muted">들어온 돈 기록이 없어요.</p>') + "</div></div>" +
        '<div class="two"><div class="card"><h2>최근 여섯 달</h2>' + cols(six) + "</div>" +
        '<div class="card"><h2>부가세 어림 (' + (+ym.slice(5)) + "월 치)</h2>" + (vat.type === "free" ? '<p class="muted">' + vat.note + "</p>" :
          '<table class="tbl"><tbody><tr><td>매출에 들어 있는 부가세</td><td class="r">' + App.won(vat.salesVat) + '</td></tr><tr><td>쓴 돈에서 돌려받을 부가세</td><td class="r">− ' + App.won(vat.buyVat) + '</td></tr></tbody><tfoot><tr><td>따로 모아 둘 돈</td><td class="r">' + App.won(Math.max(0, vat.due)) + '</td></tr></tfoot></table><p class="muted small">' + vat.note + " 실제 세금은 공제 등에 따라 달라요. 어림한 값이니 참고만 해 주세요. 사업 종류는 설정 → 장부 설정에서 바꿔요.</p>") + "</div></div>";
    }
    el.onclick = e => {
      if (navClick(e, draw)) return;
      const a = e.target.closest("[data-add]"); if (a) { txnModal(null, draw, { kind: a.getAttribute("data-add"), date: st.ym === App.thisMonth() ? App.today() : st.ym + "-01" }); return; }
      if (e.target.closest("[data-close]")) { dayClose(st.ym === App.thisMonth() ? App.today() : st.ym + "-01", draw); return; }
      if (e.target.closest("[data-sample]")) { LG.addSample(); App.toast("연습용 장부를 넣었어요."); draw(); return; }
    };
    draw();
  }

  // ───── 2. 적기·목록 ─────
  // mode: "entry"(들어온 돈·나간 돈 적기: 빠르게 적기 + 방금 적은 것) / "list"(거래 목록: 찾기·고치기)
  function listTab(el, mode) {
    const f = st.f, q = st.quick, S = L();
    function rows() {
      return LG.month(st.ym).filter(t => (!f.kind || t.kind === f.kind) && (!f.cat || t.cat === f.cat) && (!f.method || t.method === f.method) &&
        (!f.dept || (f.dept === "-" ? !t.dept : t.dept === f.dept)) &&
        (!f.q || [t.party, t.memo, LG.catName(t.cat), t.slip].some(x => (x || "").indexOf(f.q) >= 0)))
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    }
    function draw() {
      const list = mode === "entry" ? DB.txns().slice(-15).reverse() : rows(), s = LG.summary(list);
      if (!q.method) q.method = S.methods[0];
      const quickHtml =
        '<div class="card"><div class="toolbar"><h2 style="margin:0">빠르게 적기</h2><span class="grow"></span><button class="btn primary" data-close><i data-ic=receipt></i> 매출 마감 (하루 치 한 번에)</button></div>' +
        '<div class="quick-add ledger-quick"><div class="seg"><button data-qk="in" class="' + (q.kind === "in" ? "on" : "") + '">들어온 돈</button><button data-qk="out" class="' + (q.kind === "out" ? "on" : "") + '">나간 돈</button></div>' +
        '<input type="date" data-q="date" value="' + q.date + '">' +
        '<select data-q="cat">' + catOpts(q.kind, q.cat) + "</select>" +
        '<input class="num" data-q="amount" inputmode="numeric" placeholder="금액">' +
        '<input data-q="party" list="lq-party" placeholder="거래처">' +
        '<select data-q="method">' + opts(S.methods, q.method) + "</select>" +
        '<input data-q="memo" placeholder="메모">' +
        '<button class="btn primary" data-qadd>적기</button><button class="btn" data-more>자세히 적기</button></div>' + partyList("lq-party") +
        '<p class="muted small">금액을 적고 Enter를 누르면 바로 들어가요. 거래처를 적으면 전에 쓰던 항목을 알아서 골라 줘요.</p></div>';
      const toolHtml =
        '<div class="toolbar">' + monthNav() +
          '<select data-f="kind"><option value="">모두</option><option value="in"' + (f.kind === "in" ? " selected" : "") + '>들어온 돈</option><option value="out"' + (f.kind === "out" ? " selected" : "") + ">나간 돈</option></select>" +
          '<select data-f="cat">' + catOpts(f.kind, f.cat, "모든 항목") + "</select>" +
          '<select data-f="method">' + opts(S.methods, f.method, "모든 결제 방법") + "</select>" +
          (hasDept() ? '<select data-f="dept">' + deptOpts(f.dept, "모든 부서") + "</select>" : "") +
          '<input data-f="q" placeholder="찾기" value="' + esc(f.q) + '" style="max-width:140px"><span class="grow"></span>' +
          '<button class="btn primary" data-new><i data-ic=plus></i> 적기</button><button class="btn danger" data-delsel>고른 것 지우기</button><button class="btn" data-xlsx>엑셀로 내려받기</button></div>';
      el.innerHTML = (mode === "entry" ? quickHtml + "<h3>방금 적은 기록 <small class='muted'>(가장 최근 15건 · 줄을 누르면 고칠 수 있어요)</small></h3>" : toolHtml) +
        (list.length ? '<div class="table-wrap"><table class="tbl hover"><thead><tr><th><input type="checkbox" data-ckall></th><th>날짜</th><th>구분</th><th>항목</th><th class="r">금액</th><th>거래처</th><th>결제 방법</th><th>증빙</th>' + (hasDept() ? "<th>부서</th>" : "") + "<th>메모</th></tr></thead><tbody>" +
          list.map(t => '<tr data-id="' + t.id + '"><td><input type="checkbox" data-ck></td><td>' + (mode === "entry" ? t.date : t.date.slice(5)) + " (" + App.DOW[App.dow(t.date)] + ")</td><td>" + kindTag(t.kind) + (t.pending ? ' <span class="tag warn">외상</span>' : "") + "</td><td>" + esc(LG.catName(t.cat)) + "</td><td class='r'><b>" + App.num(t.amount) + "</b></td><td>" + esc(t.party || "") + "</td><td>" + esc(t.method || "") + "</td><td>" + esc(t.proof || "") + "</td>" + (hasDept() ? "<td>" + esc(DB.deptLabel(t.dept)) + "</td>" : "") + "<td>" + (t.src && t.src.indexOf("payroll:") === 0 ? '<span class="tag blue">급여</span> ' : "") + esc(t.memo || "") + "</td></tr>").join("") +
          '</tbody></table></div><p class="sum-line">' + list.length + "건 · 들어온 돈 <b>" + App.won(s.in) + "</b> · 나간 돈 <b>" + App.won(s.out) + "</b> · 남은 돈 <b>" + App.won(s.profit) + "</b>" + (s.personal ? " · 개인 돈 " + App.won(s.personal) + " (계산에서 뺌)" : "") + "</p>"
          : '<p class="empty">' + (mode === "entry" ? "아직 적은 기록이 없어요. 위에서 금액을 적어 보세요." : App.monthLabel(st.ym) + "에는 기록이 없어요.") + "</p>");
      if (mode === "entry") { const sl = el.querySelector(".sum-line"); if (sl) sl.remove(); }
    }
    function quickAdd() {
      const g = k => el.querySelector('[data-q="' + k + '"]');
      const amount = App.toNum(g("amount").value);
      if (!(amount > 0)) { App.toast("금액을 적어 주세요."); g("amount").focus(); return; }
      q.date = g("date").value || App.today(); q.method = g("method").value; q.cat = "";
      if (!LG.add({ date: q.date, kind: q.kind, cat: g("cat").value, amount, party: g("party").value, method: q.method, memo: g("memo").value, proof: q.method === "카드" ? "카드" : "없음" })) return;
      st.ym = q.date.slice(0, 7);
      App.toast(kindName(q.kind) + " " + App.won(amount) + "을 적었어요."); draw(); el.querySelector('[data-q="amount"]').focus();
    }
    el.onclick = e => {
      if (navClick(e, draw)) return;
      const t = e.target;
      const qk = t.closest("[data-qk]"); if (qk) { q.kind = qk.getAttribute("data-qk"); q.cat = ""; draw(); return; }
      if (t.closest("[data-qadd]")) { quickAdd(); return; }
      if (t.closest("[data-new]")) { txnModal(null, draw, { date: st.ym === App.thisMonth() ? App.today() : st.ym + "-01" }); return; }
      if (t.closest("[data-more]")) { txnModal(null, draw, { kind: q.kind, date: el.querySelector('[data-q="date"]').value || App.today(), amount: App.toNum(el.querySelector('[data-q="amount"]').value) || "", party: el.querySelector('[data-q="party"]').value, method: q.method }); return; }
      if (t.closest("[data-close]")) { dayClose(el.querySelector('[data-q="date"]').value || App.today(), draw); return; }
      if (t.matches("[data-ckall]")) { el.querySelectorAll("[data-ck]").forEach(c => c.checked = t.checked); return; }
      if (t.matches("[data-ck]")) return;
      if (t.closest("[data-delsel]")) {
        const ids = Array.prototype.map.call(el.querySelectorAll("[data-ck]:checked"), c => c.closest("tr").getAttribute("data-id"));
        if (!ids.length) { App.toast("지울 줄의 네모 칸을 먼저 눌러 주세요."); return; }
        App.ask(ids.length + "개 기록을 지울까요?", "지우기", true).then(ok => { if (ok) { LG.remove(ids); draw(); } }); return;
      }
      if (t.closest("[data-xlsx]")) { App.Xlsx.save("장부_" + st.ym + ".xlsx", [{ name: st.ym, rows: rawRows(rows().slice().reverse()) }]); return; }
      const tr = t.closest("tr[data-id]"); if (tr) { const x = DB.txns().filter(y => y.id === tr.getAttribute("data-id"))[0]; if (x) txnModal(x, draw); }
    };
    el.onchange = e => {
      const k = e.target.getAttribute("data-f");
      if (k && k !== "q") { f[k] = e.target.value; if (k === "kind") f.cat = ""; draw(); return; }
      const qk = e.target.getAttribute("data-q");
      if (qk === "party") { const g = LG.guessCat(e.target.value, q.kind); if (g) el.querySelector('[data-q="cat"]').value = g; }
      if (qk === "date" || qk === "method") q[qk] = e.target.value;
    };
    el.oninput = e => { if (e.target.getAttribute("data-f") === "q") { f.q = e.target.value.trim(); const pos = e.target.selectionStart; draw(); const i = el.querySelector('[data-f="q"]'); i.focus(); i.setSelectionRange(pos, pos); } };
    el.onkeydown = e => { if (e.key === "Enter" && e.target.closest(".ledger-quick") && e.target.tagName === "INPUT") quickAdd(); };
    draw();
  }
  const RAW_HEAD = ["날짜", "구분", "항목", "금액", "거래처", "결제방법", "증빙", "부가세포함", "외상", "부서", "메모"];
  function rawRows(list) {
    return [RAW_HEAD].concat(list.map(t => [t.date, kindName(t.kind), LG.catName(t.cat), t.amount, t.party || "", t.method || "", t.proof || "", t.vat ? "예" : "", t.pending ? "외상" : "", DB.deptLabel(t.dept), t.memo || ""]));
  }

  // ───── 3. 여러 줄 적기 (전표) ─────
  function slipTab(el) {
    const S = L();
    const blank = () => ({ date: st.slip ? st.slip.date : App.today(), kind: st.slip ? st.slip.kind : "out", cat: "", amount: "", party: "", method: S.methods[0], proof: "없음", memo: "" });
    if (!st.slip) { st.slip = { date: App.today(), kind: "out", lines: [] }; for (let i = 0; i < 5; i++) st.slip.lines.push(blank()); }
    const sl = st.slip;
    function draw() {
      el.innerHTML = '<div class="card slip-head"><label>전표 날짜 <input type="date" data-h="date" value="' + sl.date + '"></label>' +
        '<label>새 줄의 구분 <select data-h="kind"><option value="out"' + (sl.kind === "out" ? " selected" : "") + '>나간 돈</option><option value="in"' + (sl.kind === "in" ? " selected" : "") + ">들어온 돈</option></select></label>" +
        '<span class="grow"></span><button class="btn" data-reset>다시 작성</button><button class="btn primary" data-save>저장 (F8)</button></div>' +
        '<div class="table-wrap"><table class="tbl form-tbl slip-tbl"><thead><tr><th>#</th><th>날짜</th><th>구분</th><th>거래처</th><th>항목</th><th class="r">금액</th><th>결제 방법</th><th>증빙</th><th>메모</th><th></th></tr></thead><tbody>' +
        sl.lines.map((l, i) => '<tr data-i="' + i + '"><td class="muted">' + (i + 1) + '</td><td><input type="date" data-k="date" value="' + l.date + '"></td>' +
          '<td><select data-k="kind"><option value="out"' + (l.kind === "out" ? " selected" : "") + '>나간 돈</option><option value="in"' + (l.kind === "in" ? " selected" : "") + ">들어온 돈</option></select></td>" +
          '<td><input data-k="party" list="ls-party" value="' + esc(l.party) + '" placeholder="거래처"></td>' +
          '<td><select data-k="cat">' + catOpts(l.kind, l.cat) + "</select></td>" +
          '<td><input class="num w100" data-k="amount" inputmode="numeric" value="' + esc(l.amount) + '"></td>' +
          '<td><select data-k="method">' + opts(S.methods, l.method) + "</select></td>" +
          '<td><select data-k="proof">' + opts(S.proofs, l.proof) + "</select></td>" +
          '<td><input data-k="memo" value="' + esc(l.memo) + '"></td><td><button class="btn icon" data-del tabindex="-1"><i data-ic=x></i></button></td></tr>').join("") +
        '</tbody><tfoot><tr><td colspan="5">합계</td><td class="r" data-sum colspan="5"></td></tr></tfoot></table></div>' + partyList("ls-party") +
        '<div class="toolbar"><button class="btn" data-add><i data-ic=plus></i> 줄 추가</button><span class="muted small">Enter: 다음 칸 · 마지막 칸에서 Enter: 새 줄 · F8: 저장. 영수증을 모아 두었다가 한꺼번에 적을 때 편해요.</span></div>';
      sum();
    }
    function sum() {
      let a = 0, b = 0; sl.lines.forEach(l => { const v = App.toNum(l.amount) || 0; if (l.kind === "in") a += v; else b += v; });
      const td = el.querySelector("[data-sum]"); if (td) td.textContent = "들어온 돈 " + App.num(a) + " · 나간 돈 " + App.num(b);
    }
    function save() {
      const lines = sl.lines.filter(l => App.toNum(l.amount) > 0);
      if (!lines.length) { App.toast("금액을 적은 줄이 없어요."); return; }
      const bad = lines.filter(l => !App.normDate(l.date))[0];
      if (bad) { App.toast((sl.lines.indexOf(bad) + 1) + "번째 줄의 날짜를 골라 주세요."); return; }
      if (lines.some(l => LG.isLocked(l.date))) { LG.lockWarn(); return; }
      const key = "L" + sl.date.replace(/-/g, "");
      const no = key + "-" + (Object.keys(DB.txns().reduce((m, t) => { if (t.slip && t.slip.indexOf(key) === 0) m[t.slip] = 1; return m; }, {})).length + 1);
      lines.forEach(l => LG.add({ date: l.date, kind: l.kind, cat: l.cat, amount: l.amount, party: l.party, method: l.method, proof: l.proof, memo: l.memo, slip: no }, true));
      DB.saveTxns(); st.ym = lines[0].date.slice(0, 7);
      App.toast("전표 " + no + " (" + lines.length + "줄)을 저장했어요."); st.slip = null; slipTab(el);
    }
    const addLine = () => { sl.lines.push(blank()); draw(); const r = el.querySelectorAll("tbody tr"); r[r.length - 1].querySelector('[data-k="party"]').focus(); };
    el.oninput = e => {
      const tr = e.target.closest("tr[data-i]"); if (!tr) return;
      const l = sl.lines[+tr.getAttribute("data-i")], k = e.target.getAttribute("data-k");
      l[k] = e.target.value; if (k === "amount") sum();
    };
    el.onchange = e => {
      const h = e.target.getAttribute("data-h");
      if (h === "date") { const nd = e.target.value || App.today(); sl.lines.forEach(l => { if (l.date === sl.date) l.date = nd; }); sl.date = nd; draw(); return; }
      if (h === "kind") { sl.kind = e.target.value; sl.lines.forEach(l => { if (!App.toNum(l.amount) && !l.party) { l.kind = sl.kind; l.cat = ""; } }); draw(); return; }
      const tr = e.target.closest("tr[data-i]"); if (!tr) return;
      const l = sl.lines[+tr.getAttribute("data-i")], k = e.target.getAttribute("data-k");
      l[k] = e.target.value;
      if (k === "kind") { l.cat = ""; tr.querySelector('[data-k="cat"]').innerHTML = catOpts(l.kind, ""); l.cat = tr.querySelector('[data-k="cat"]').value; sum(); }
      if (k === "party") { const g = LG.guessCat(l.party, l.kind); if (g) { l.cat = g; tr.querySelector('[data-k="cat"]').value = g; } }
      if (k === "method" && l.method === "카드" && l.proof === "없음") { l.proof = "카드"; tr.querySelector('[data-k="proof"]').value = "카드"; }
    };
    el.onclick = e => {
      if (e.target.closest("[data-add]")) addLine();
      else if (e.target.closest("[data-del]")) { sl.lines.splice(+e.target.closest("tr").getAttribute("data-i"), 1); if (!sl.lines.length) sl.lines.push(blank()); draw(); }
      else if (e.target.closest("[data-save]")) save();
      else if (e.target.closest("[data-reset]")) { st.slip = null; slipTab(el); }
    };
    el.onkeydown = e => {
      if (e.key === "F8") { e.preventDefault(); save(); return; }
      if (e.key !== "Enter" || !e.target.matches("tbody input, tbody select")) return;
      e.preventDefault();
      const inputs = Array.prototype.slice.call(el.querySelectorAll("tbody input:not([type=date]), tbody select"));
      const i = inputs.indexOf(e.target);
      if (i === inputs.length - 1) addLine(); else if (i >= 0) inputs[i + 1].focus();
    };
    sl.lines.forEach(l => { if (!l.cat) l.cat = (LG.cats(l.kind)[0] || {}).id || ""; });
    draw();
  }

  // ───── 4. 엑셀 올리기 (우리 양식, 통장 내역, 카드 내역 모두) ─────
  const COLS = {
    date: ["날짜", "일자", "거래일", "거래일시", "거래일자", "이용일", "이용일자", "이용일시", "승인일", "승인일자", "승인일시", "매출일", "매출일자", "결제일"],
    inAmt: ["입금", "입금액", "입금금액", "맡기신금액", "들어온돈", "수입"],
    outAmt: ["출금", "출금액", "출금금액", "찾으신금액", "나간돈", "지출"],
    amount: ["금액", "이용금액", "승인금액", "결제금액", "거래금액", "매출금액", "합계금액"],
    kind: ["구분", "입출금구분", "거래구분"],
    cat: ["항목", "분류", "계정과목"],
    party: ["거래처", "가맹점", "가맹점명", "이용하신곳", "이용가맹점", "상호", "상호명", "받는분", "보낸분", "보낸분/받는분", "의뢰인/수취인"],
    // 내용 칸: 앞에 있을수록 '누구와 거래했는지'에 가깝다. 은행 파일의 '적요'는 보통 체크카드·이체 같은 종류라서 뒤로 둔다
    desc: ["기재내용", "거래내용", "내용", "거래기록사항", "적요", "메모", "비고", "통장메모", "내통장표시"],
    method: ["결제방법", "결제수단"], proof: ["증빙"]
  };
  function parseSheet(rows, opt) {
    const norm = h => String(h === undefined || h === null ? "" : h).replace(/[\s*()（）]/g, "");
    // 제목 줄 찾기: 은행 파일은 위에 안내 글이 몇 줄 있는 경우가 많다
    let hi = -1;
    for (let i = 0; i < Math.min(rows.length, 20); i++) { const h = rows[i].map(norm); if (h.some(x => COLS.date.indexOf(x) >= 0) && h.filter(Boolean).length >= 2) { hi = i; break; } }
    if (hi < 0) return { error: '날짜가 적힌 제목 줄을 찾지 못했어요. 첫 줄에 "날짜", "금액" 같은 제목이 있는지 봐 주세요.' };
    const head = rows[hi].map(norm), col = {};
    Object.keys(COLS).forEach(k => { col[k] = -1; COLS[k].some(n => { const i = head.indexOf(n); if (i >= 0) { col[k] = i; return true; } return false; }); });
    const descCols = COLS.desc.map(n => head.indexOf(n)).filter(i => i >= 0);
    if (col.inAmt < 0 && col.outAmt < 0 && col.amount < 0) return { error: '금액이 적힌 칸을 찾지 못했어요. 제목이 "금액", "입금", "출금" 중 하나인지 봐 주세요.' };
    const S = L(), exist = {};
    DB.txns().forEach(t => exist[t.date + "|" + t.kind + "|" + t.amount + "|" + (t.party || "")] = 1);
    const items = [];
    rows.slice(hi + 1).forEach((r, ri) => {
      if (!r.some(c => c !== "")) return;
      const g = k => (col[k] >= 0 && r[col[k]] !== undefined ? r[col[k]] : "");
      const rawDate = g("date");
      const date = App.normDate(typeof rawDate === "string" ? (rawDate.match(/\d{2,4}\s*[-./년]\s*\d{1,2}\s*[-./월]\s*\d{1,2}|\d{8}/) || [rawDate])[0] : rawDate);
      let kind = "", amount = 0;
      const ia = App.toNum(g("inAmt")) || 0, oa = App.toNum(g("outAmt")) || 0;
      if (col.inAmt >= 0 || col.outAmt >= 0) { if (ia > 0) { kind = "in"; amount = ia; } else if (oa > 0) { kind = "out"; amount = oa; } }
      if (!amount && col.amount >= 0) {
        amount = App.toNum(g("amount")) || 0;
        const kv = String(g("kind"));
        kind = /입금|수입|매출|들어/.test(kv) ? "in" : /출금|지출|매입|나간|나감/.test(kv) ? "out" : opt.kind;
        if (amount < 0) { amount = -amount; if (!/입금|출금|수입|지출|들어|나간/.test(kv)) kind = "skip"; }
      }
      const descs = descCols.map(i => String(r[i] === undefined ? "" : r[i]).trim()).filter(Boolean);
      let party = String(g("party")).trim();
      if (!party && col.party < 0 && descs.length) party = descs.shift(); // 거래처 칸이 없으면 내용 칸 중 가장 그럴듯한 것을 거래처로
      const it = { line: hi + ri + 2, date, kind, amount: Math.round(amount), party, memo: descs.filter(x => x !== party).join(" · ") };
      const cn = String(g("cat")).trim(), byName = cn && LG.cats(kind, true).filter(c => c.name === cn || c.acct === cn)[0];
      it.cat = byName ? byName.id : (LG.guessCat(it.party || it.memo, kind) || LG.fallbackCat(kind));
      it.guessed = !byName;
      it.method = String(g("method")).trim() || opt.method;
      it.proof = String(g("proof")).trim() || (it.method === "카드" ? "카드" : "없음");
      if (S.methods.indexOf(it.method) < 0) it.method = opt.method;
      if (S.proofs.indexOf(it.proof) < 0) it.proof = "없음";
      if (!date) it.err = "날짜를 읽을 수 없어요 (" + rawDate + ")";
      else if (kind === "skip") it.skip = "취소·환불 줄이라 건너뛰어요";
      else if (!(it.amount > 0)) it.skip = "금액이 없어요";
      else if (LG.isLocked(date)) it.skip = "마감한 달이라 넣을 수 없어요";
      else if (exist[date + "|" + kind + "|" + it.amount + "|" + it.party]) it.skip = "이미 장부에 있어요";
      items.push(it);
    });
    return { items, needKind: col.inAmt < 0 && col.outAmt < 0 && col.kind < 0 };
  }
  function uploadTab(el) {
    const S = L();
    let rows = [], parsed = null, opt = { kind: "out", method: "계좌이체" };
    el.innerHTML = '<div class="card"><h2>엑셀로 한꺼번에 넣기</h2><ol class="steps">' +
      "<li><b>통장 거래 내역</b>이나 <b>카드 사용 내역</b>을 은행·카드사 누리집에서 엑셀로 내려받아 그대로 올릴 수 있어요. (날짜, 입금, 출금, 적요 같은 칸을 알아서 찾아요)</li>" +
      '<li>직접 적은 엑셀을 올릴 때는 <button class="btn small" data-tpl>양식 내려받기</button> 를 눌러 양식을 써 주세요.</li>' +
      "<li>파일을 고르거나, 엑셀에서 <b>제목 줄까지 복사</b>해서 아래 칸에 붙여넣어요.</li></ol>" +
      '<p><input type="file" accept=".xlsx,.csv,.txt"></p><textarea rows="4" placeholder="여기에 붙여넣기 (Ctrl+V)"></textarea>' +
      '<div class="toolbar"><label>이 파일의 결제 방법 <select data-o="method">' + opts(S.methods, opt.method) + '</select></label><label data-kindbox style="display:none">입금·출금 구분이 없는 파일이에요. 모두 <select data-o="kind"><option value="out">나간 돈 (카드 사용 내역 등)</option><option value="in">들어온 돈 (매출 내역 등)</option></select></label></div>' +
      "<div data-preview></div></div>";
    const prev = el.querySelector("[data-preview]");
    function show() {
      parsed = null;
      if (!rows.length) { prev.innerHTML = ""; return; }
      const res = parseSheet(rows, opt);
      if (res.error) { prev.innerHTML = '<p class="warn-box">' + res.error + "</p>"; return; }
      el.querySelector("[data-kindbox]").style.display = res.needKind ? "" : "none";
      parsed = res.items;
      const ok = parsed.filter(o => !o.err && !o.skip), bad = parsed.filter(o => o.err), sk = parsed.filter(o => o.skip);
      const s = { in: 0, out: 0 }; ok.forEach(o => s[o.kind] += o.amount);
      prev.innerHTML = '<p class="sum-line">넣을 수 있는 줄 <b>' + ok.length + "개</b> (들어온 돈 " + App.won(s.in) + " · 나간 돈 " + App.won(s.out) + ")" + (bad.length ? ' · <span class="bad-text">틀린 줄 ' + bad.length + "개</span>" : "") + (sk.length ? " · 건너뛰는 줄 " + sk.length + "개" : "") + "</p>" +
        '<div class="table-wrap" style="max-height:380px"><table class="tbl form-tbl"><thead><tr><th>줄</th><th>날짜</th><th>구분</th><th class="r">금액</th><th>거래처·내용</th><th>항목 (틀리면 바꿔 주세요)</th><th>확인</th></tr></thead><tbody>' +
        parsed.slice(0, 400).map((o, i) => "<tr class='" + (o.err ? "row-bad" : o.skip ? "dim" : "") + "' data-i='" + i + "'><td>" + o.line + "</td><td>" + esc(o.date || "") + "</td><td>" + (o.kind === "in" || o.kind === "out" ? kindTag(o.kind) : "") + "</td><td class='r'>" + App.num(o.amount) + "</td><td>" + esc([o.party, o.memo].filter(Boolean).join(" · ")) + "</td><td>" +
          (o.err || o.skip ? "" : '<select data-cat>' + catOpts(o.kind, o.cat) + "</select>") + "</td><td>" + esc(o.err || o.skip || (o.guessed && o.cat !== LG.fallbackCat(o.kind) ? "항목을 알아맞혔어요" : o.guessed ? "항목을 골라 주세요" : "좋아요")) + "</td></tr>").join("") +
        "</tbody></table></div>" + (parsed.length > 400 ? '<p class="muted small">처음 400줄만 보여 드려요. 넣을 때는 모두 들어가요.</p>' : "") +
        '<p class="muted small">같은 날짜·금액·거래처가 이미 장부에 있으면 두 번 들어가지 않게 건너뛰어요. 여기서 항목을 바꿔 두면 다음부터 같은 거래처는 그 항목으로 알아맞혀요.</p>' +
        '<p><button class="btn primary" data-go ' + (ok.length ? "" : "disabled") + ">" + ok.length + "줄 장부에 넣기</button></p>";
    }
    el.onclick = e => {
      if (e.target.closest("[data-tpl]")) App.Xlsx.save("장부_올리기_양식.xlsx", [{ name: "장부", rows: [["날짜", "구분", "항목", "금액", "거래처", "결제방법", "증빙", "메모"], [App.today(), "나간 돈", "재료비·물건값", 150000, "○○상회", "계좌이체", "세금계산서", ""], [App.today(), "들어온 돈", "매출", 480000, "", "카드", "카드", "오늘 카드 매출"]] }]);
      if (e.target.closest("[data-go]")) {
        const ok = (parsed || []).filter(o => !o.err && !o.skip);
        ok.forEach(o => LG.add({ date: o.date, kind: o.kind, cat: o.cat, amount: o.amount, party: o.party, memo: o.memo, method: o.method, proof: o.proof }, true));
        DB.saveTxns(); if (ok.length) st.ym = ok[0].date.slice(0, 7);
        rows = []; el.querySelector("textarea").value = ""; el.querySelector("input[type=file]").value = "";
        prev.innerHTML = '<p class="ok-box">' + ok.length + "줄을 장부에 넣었어요. '거래 목록'에서 볼 수 있어요.</p>"; App.toast(ok.length + "줄을 넣었어요.");
      }
    };
    el.onchange = e => {
      const t = e.target;
      if (t.matches("input[type=file]")) { const f = t.files[0]; if (f) App.Xlsx.read(f).then(r => { rows = r; show(); }).catch(err => { prev.innerHTML = '<p class="warn-box">' + esc(err.message) + "</p>"; }); }
      else if (t.getAttribute("data-o")) { opt[t.getAttribute("data-o")] = t.value; show(); }
      else if (t.matches("[data-cat]")) { const o = parsed[+t.closest("tr").getAttribute("data-i")]; o.cat = t.value; o.guessed = false; }
    };
    el.querySelector("textarea").addEventListener("input", e => { rows = App.Xlsx.parseText(e.target.value); show(); });
  }

  // ───── 5. 달력 ─────
  function calTab(el) {
    function dayModal(date) {
      const body = document.createElement("div");
      let m = null;
      function draw() {
        const list = LG.between(date, date), s = LG.summary(list);
        body.innerHTML = '<p class="sum-line">들어온 돈 <b>' + App.won(s.in) + "</b> · 나간 돈 <b>" + App.won(s.out) + "</b></p>" +
          (list.length ? '<div class="table-wrap"><table class="tbl hover"><tbody>' + list.map(t => '<tr data-id="' + t.id + '"><td>' + kindTag(t.kind) + "</td><td>" + esc(LG.catName(t.cat)) + "</td><td class='r'><b>" + App.num(t.amount) + "</b></td><td>" + esc(t.party || "") + "</td><td>" + esc(t.method || "") + "</td><td>" + esc(t.memo || "") + "</td></tr>").join("") + "</tbody></table></div>" : '<p class="muted">이 날은 기록이 없어요.</p>') +
          '<div class="toolbar"><button class="btn primary" data-close><i data-ic=receipt></i> 매출 마감</button><button class="btn" data-add="out"><i data-ic=plus></i> 나간 돈</button><button class="btn" data-add="in"><i data-ic=plus></i> 들어온 돈</button></div>';
      }
      body.addEventListener("click", e => {
        const a = e.target.closest("[data-add]"); if (a) { txnModal(null, draw, { kind: a.getAttribute("data-add"), date }); return; }
        if (e.target.closest("[data-close]")) { dayClose(date, draw); return; }
        const tr = e.target.closest("tr[data-id]"); if (tr) { const x = DB.txns().filter(y => y.id === tr.getAttribute("data-id"))[0]; if (x) txnModal(x, draw); }
      });
      draw();
      m = App.modal({ title: App.dateLabel(date), body, wide: true, onClose: drawCal });
    }
    function drawCal() {
      const ym = st.ym, n = App.monthDays(ym), ws = DB.settings().work.weekStart ? 1 : 0, s = LG.summary(LG.month(ym));
      const lead = (App.dow(ym + "-01") - ws + 7) % 7, today = App.today();
      let cells = ""; for (let i = 0; i < lead; i++) cells += '<div class="cal-cell off"></div>';
      for (let d = 1; d <= n; d++) {
        const date = ym + "-" + App.pad2(d), wd = App.dow(date), x = s.byDay[date];
        cells += '<div class="cal-cell' + (wd === 0 ? " sun" : wd === 6 ? " sat" : "") + (date === today ? " today" : "") + (x ? " has" : "") + '" data-date="' + date + '"><div class="cal-d"><b>' + d + "</b></div>" +
          (x ? (x.in ? '<div class="cal-money"><i class="dot s1"></i>' + App.num(x.in) + "</div>" : "") + (x.out ? '<div class="cal-money"><i class="dot s2"></i>' + App.num(x.out) + "</div>" : "") : "") + "</div>";
      }
      const order = []; for (let i = 0; i < 7; i++) order.push((ws + i) % 7);
      el.innerHTML = '<div class="toolbar">' + monthNav() + '<span class="legend"><span><i class="s1"></i>들어온 돈</span><span><i class="s2"></i>나간 돈</span></span></div>' +
        '<div class="cal"><div class="cal-head">' + order.map(i => '<div class="' + (i === 0 ? "sun" : i === 6 ? "sat" : "") + '">' + App.DOW[i] + "</div>").join("") + '</div><div class="cal-body">' + cells + "</div></div>" +
        '<p class="sum-line">' + App.monthLabel(ym) + ": 들어온 돈 <b>" + App.won(s.in) + "</b> · 나간 돈 <b>" + App.won(s.out) + "</b> · 남은 돈 <b>" + App.won(s.profit) + '</b></p><p class="muted small">날짜를 누르면 그날 기록을 보고, 바로 적을 수 있어요.</p>';
    }
    el.onclick = e => { if (navClick(e, drawCal)) return; const c = e.target.closest(".cal-cell[data-date]"); if (c) dayModal(c.getAttribute("data-date")); };
    drawCal();
  }

  // ───── 6. 받을 돈·줄 돈 (외상) ─────
  function pendTab(el) {
    function draw() {
      const all = DB.txns().filter(t => t.pending).sort((a, b) => ((a.due || a.date) < (b.due || b.date) ? -1 : 1)), today = App.today();
      const tbl = kind => {
        const list = all.filter(t => t.kind === kind), sum = list.reduce((s, t) => s + t.amount, 0);
        if (!list.length) return '<p class="empty">' + (kind === "in" ? "받을 돈이 없어요." : "줄 돈이 없어요.") + "</p>";
        return '<div class="table-wrap"><table class="tbl"><thead><tr><th>거래처</th><th class="r">금액</th><th>거래한 날</th><th>' + (kind === "in" ? "받기로 한 날" : "주기로 한 날") + "</th><th>항목</th><th>메모</th><th></th></tr></thead><tbody>" +
          list.map(t => { const late = t.due && t.due < today; return '<tr data-id="' + t.id + '"' + (late ? ' class="row-bad"' : "") + "><td><b>" + esc(t.party || "(거래처 없음)") + "</b></td><td class='r'>" + App.num(t.amount) + "</td><td>" + t.date + "</td><td>" + (t.due || "-") + (late ? ' <span class="tag warn">날짜 지남</span>' : "") + "</td><td>" + esc(LG.catName(t.cat)) + "</td><td>" + esc(t.memo || "") + '</td><td class="nowrap"><button class="btn small primary" data-done>' + (kind === "in" ? "받았어요" : "줬어요") + '</button> <button class="btn small" data-edit>고치기</button></td></tr>'; }).join("") +
          "</tbody><tfoot><tr><td>합계 " + list.length + "건</td><td class='r'>" + App.num(sum) + '</td><td colspan="5"></td></tr></tfoot></table></div>';
      };
      el.innerHTML = '<div class="toolbar"><button class="btn" data-add="in"><i data-ic=plus></i> 받을 돈 적기</button><button class="btn" data-add="out"><i data-ic=plus></i> 줄 돈 적기</button></div>' +
        "<h3>받을 돈 (외상으로 판 것)</h3>" + tbl("in") + "<h3>줄 돈 (외상으로 산 것)</h3>" + tbl("out") +
        '<p class="muted small">장부에 적을 때 "아직 못 받았어요 / 아직 안 줬어요"를 누른 기록이 여기에 모여요. 돈을 받거나 주면 버튼을 눌러 끝내 주세요. 매출·지출은 거래한 날짜로 이미 계산돼 있어요.</p>';
    }
    el.onclick = e => {
      const a = e.target.closest("[data-add]"); if (a) { txnModal(null, draw, { kind: a.getAttribute("data-add"), pending: true, date: App.today() }); return; }
      const tr = e.target.closest("tr[data-id]"); if (!tr) return;
      const t = DB.txns().filter(x => x.id === tr.getAttribute("data-id"))[0]; if (!t) return;
      if (e.target.closest("[data-done]")) { if (LG.update(t, { pending: false, paidDate: App.today() })) App.toast("끝냈어요."); draw(); }
      else if (e.target.closest("[data-edit]")) txnModal(t, draw);
    };
    draw();
  }

  // ───── 7. 매달 나가는 돈 (되풀이) ─────
  function recurTab(el) {
    const S = L();
    function edit(r) {
      const isNew = !r;
      const d = Object.assign({ name: "", kind: "out", cat: "c_rent", amount: "", day: 1, party: "", method: "계좌이체", proof: "없음", on: true }, r || {});
      const body = document.createElement("div");
      const draw = () => { body.innerHTML = '<div class="form">' +
        '<label class="row"><span>이름</span><input data-k="name" value="' + esc(d.name) + '" placeholder="예: 월세, 인터넷 요금, 정수기 렌탈"></label>' +
        '<label class="row"><span>구분</span><select data-k="kind"><option value="out"' + (d.kind === "out" ? " selected" : "") + '>나간 돈</option><option value="in"' + (d.kind === "in" ? " selected" : "") + ">들어온 돈</option></select></label>" +
        '<label class="row"><span>항목</span><select data-k="cat">' + catOpts(d.kind, d.cat) + "</select></label>" +
        '<label class="row"><span>금액</span><input class="num" data-k="amount" value="' + (d.amount ? App.num(d.amount) : "") + '"></label>' +
        '<label class="row"><span>매달 며칠</span><input class="num" data-k="day" value="' + d.day + '"><small class="muted">그 달에 없는 날짜면 마지막 날로 넣어요.</small></label>' +
        '<label class="row"><span>거래처</span><input data-k="party" value="' + esc(d.party || "") + '"></label>' +
        '<label class="row"><span>결제 방법</span><select data-k="method">' + opts(S.methods, d.method) + "</select></label>" +
        '<label class="row"><span>증빙</span><select data-k="proof">' + opts(S.proofs, d.proof) + "</select></label></div>"; };
      const read = () => body.querySelectorAll("[data-k]").forEach(i => d[i.getAttribute("data-k")] = i.value);
      body.addEventListener("change", e => { if (e.target.getAttribute("data-k") === "kind") { read(); d.cat = ""; draw(); } });
      draw();
      const btns = [{ label: "취소" }, { label: "저장", primary: true, onClick(m) {
        read(); d.amount = App.toNum(d.amount) || 0; d.day = Math.min(31, Math.max(1, App.toNum(d.day) || 1));
        if (!d.name.trim() || !(d.amount > 0)) { App.toast("이름과 금액을 적어 주세요."); return; }
        if (isNew) DB.recurring().push(Object.assign({ id: App.uid("rc") }, d)); else Object.assign(r, d);
        DB.saveRecurring(); m.close(); drawList();
      } }];
      if (!isNew) btns.unshift({ label: "지우기", danger: true, left: true, onClick(m) { const a = DB.recurring(); a.splice(a.indexOf(r), 1); DB.saveRecurring(); m.close(); drawList(); } });
      App.modal({ title: isNew ? "매달 되풀이되는 돈 만들기" : "고치기", body, buttons: btns });
    }
    function drawList() {
      const stt = LG.recurStatus(st.ym), todo = stt.filter(x => !x.done), list = DB.recurring();
      const done = {}; stt.forEach(x => done[x.r.id] = x.done);
      const sum = list.filter(r => r.on !== false && r.kind === "out").reduce((s, r) => s + r.amount, 0);
      el.innerHTML = '<div class="toolbar">' + monthNav() + '<span class="grow"></span><button class="btn" data-new><i data-ic=plus></i> 새로 만들기</button><button class="btn primary" data-apply ' + (todo.length ? "" : "disabled") + ">" + App.monthLabel(st.ym) + " 장부에 " + todo.length + "건 넣기</button></div>" +
        (list.length ? '<div class="table-wrap"><table class="tbl hover"><thead><tr><th>쓰기</th><th>이름</th><th>구분</th><th>항목</th><th class="r">금액</th><th>매달</th><th>거래처</th><th>결제 방법</th><th>' + (+st.ym.slice(5)) + "월</th></tr></thead><tbody>" +
          list.map((r, i) => '<tr data-i="' + i + '" class="' + (r.on === false ? "dim" : "") + '"><td><input type="checkbox" data-on ' + (r.on !== false ? "checked" : "") + "></td><td><b>" + esc(r.name) + "</b></td><td>" + kindTag(r.kind) + "</td><td>" + esc(LG.catName(r.cat)) + "</td><td class='r'>" + App.num(r.amount) + "</td><td>" + r.day + "일</td><td>" + esc(r.party || "") + "</td><td>" + esc(r.method || "") + "</td><td>" + (r.on === false ? "-" : done[r.id] ? '<span class="tag blue">넣었어요</span>' : '<span class="tag warn">아직</span>') + "</td></tr>").join("") +
          '</tbody></table></div><p class="sum-line">매달 꼭 나가는 돈 합계 <b>' + App.won(sum) + "</b> — 이만큼은 벌어야 본전이에요.</p>"
          : '<p class="empty">월세, 통신비, 렌탈료처럼 매달 똑같이 나가는 돈을 만들어 두면, 달마다 버튼 한 번으로 장부에 넣을 수 있어요.</p>') +
        '<p class="muted small">금액이 달마다 조금씩 다르면(전기요금 등) 넣은 뒤에 "거래 목록"에서 그 줄을 눌러 고치면 돼요.</p>';
    }
    el.onclick = e => {
      if (navClick(e, drawList)) return;
      if (e.target.closest("[data-new]")) { edit(null); return; }
      if (e.target.closest("[data-apply]")) { const n = LG.applyRecurring(st.ym); if (n) App.toast(n + "건을 장부에 넣었어요."); drawList(); return; }
      if (e.target.matches("[data-on]")) return;
      const tr = e.target.closest("tr[data-i]"); if (tr) edit(DB.recurring()[+tr.getAttribute("data-i")]);
    };
    el.onchange = e => { if (e.target.matches("[data-on]")) { DB.recurring()[+e.target.closest("tr").getAttribute("data-i")].on = e.target.checked; DB.saveRecurring(); drawList(); } };
    drawList();
  }

  // ───── 8. 보고서 ─────
  function yearData(y) {
    const list = LG.between(y + "-01-01", y + "-12-31"), months = [];
    for (let m = 1; m <= 12; m++) months.push(LG.summary(list.filter(t => +t.date.slice(5, 7) === m)));
    return { list, months, total: LG.summary(list) };
  }
  // 세무사에게 보낼 엑셀
  function taxSheets(y) {
    const D = yearData(y), S = L(), general = S.taxType === "general";
    const biz = D.list.filter(t => !(LG.cat(t.cat) || {}).personal).sort((a, b) => (a.date < b.date ? -1 : 1));
    const split = t => { if (general && t.vat) { const sup = Math.round(t.amount / 1.1); return [sup, t.amount - sup]; } return [t.amount, 0]; };
    const book = [["일자", "계정과목", "거래내용", "거래처", "수입 금액", "수입 부가세", "비용 금액", "비용 부가세", "자산 증감 금액", "자산 증감 부가세", "비고"]];
    biz.forEach(t => {
      const c = LG.cat(t.cat) || {}, v = split(t), row = [t.date, c.acct || c.name || "", t.memo || c.name || "", t.party || "", "", "", "", "", "", "", [t.method, t.proof && t.proof !== "없음" ? t.proof : "", t.pending ? "외상" : ""].filter(Boolean).join(" / ")];
      const at = t.kind === "in" ? 4 : c.asset ? 8 : 6; row[at] = v[0]; row[at + 1] = v[1] || "";
      book.push(row);
    });
    const mh = Array.from({ length: 12 }, (_, i) => (i + 1) + "월");
    const monthly = [["", "들어온 돈", "나간 돈", "남은 돈"]].concat(D.months.map((s, i) => [mh[i], s.in, s.out, s.profit]), [["합계", D.total.in, D.total.out, D.total.profit]]);
    const cat = [["구분", "항목", "세무 이름"].concat(mh, ["합계"])];
    LG.cats("", true).filter(c => !c.personal && D.total.byCat[c.id]).forEach(c => cat.push([kindName(c.kind), c.name, c.acct || ""].concat(D.months.map(s => s.byCat[c.id] || 0), [D.total.byCat[c.id]])));
    const pay = [["급여대장", "급여 준 날", "사람 수", "지급 합계", "공제 합계", "실제 준 돈"]];
    DB.payrolls().filter(p => (p.payDate || p.to).slice(0, 4) === y).forEach(p => pay.push([p.title, p.payDate, p.rows.length, p.rows.reduce((s, r) => s + r.payTotal, 0), p.rows.reduce((s, r) => s + r.dedTotal, 0), p.rows.reduce((s, r) => s + r.net, 0)]));
    return [{ name: "간편장부", rows: book }, { name: "달별 요약", rows: monthly }, { name: "항목별 요약", rows: cat }, { name: "급여 요약", rows: pay }, { name: "거래 전체", rows: rawRows(D.list.slice().sort((a, b) => (a.date < b.date ? -1 : 1))) }];
  }
  // 거래처 한 곳의 거래 내역서 (보기·인쇄·엑셀)
  function partyStatement(name, y) {
    const list = LG.between(y + "-01-01", y + "-12-31").filter(t => t.party === name).sort((a, b) => (a.date < b.date ? -1 : 1));
    const s = LG.summary(list), c = DB.settings().company, pend = list.filter(t => t.pending).reduce((a, t) => a + (t.kind === "in" ? t.amount : -t.amount), 0);
    const info = (L().parties || []).filter(p => p.name === name)[0];
    const table = '<table class="tbl"><thead><tr><th>날짜</th><th>구분</th><th>항목</th><th>내용</th><th class="r">금액</th><th>결제 방법</th><th>상태</th></tr></thead><tbody>' +
      list.map(t => "<tr><td>" + t.date + "</td><td>" + (t.kind === "in" ? "받음" : "줌") + "</td><td>" + esc(LG.catName(t.cat)) + "</td><td>" + esc(t.memo || "") + "</td><td class='r'>" + App.num(t.amount) + "</td><td>" + esc(t.method || "") + "</td><td>" + (t.pending ? "외상" : "") + "</td></tr>").join("") +
      '</tbody><tfoot><tr><td colspan="4">받은 돈 ' + App.num(s.in) + " · 준 돈 " + App.num(s.out) + "</td><td class='r'>" + App.num(s.in - s.out) + '</td><td colspan="2">' + (pend ? "남은 외상 " + App.num(Math.abs(pend)) + (pend > 0 ? " (받을 돈)" : " (줄 돈)") : "") + "</td></tr></tfoot></table>";
    const head = "<h2>거래 내역서</h2><p><b>" + esc(name) + "</b>" + (info && info.bizNo ? " (" + esc(info.bizNo) + ")" : "") + " 귀하 · " + y + "년 · " + list.length + "건" + (c.name ? " · 보내는 곳: " + esc(c.name) : "") + "</p>";
    App.modal({ title: name + " 거래 내역", wide: true, body: head + '<div class="table-wrap" style="max-height:50vh">' + table + "</div>", buttons: [
      { label: "엑셀로 내려받기", left: true, onClick() { App.Xlsx.save("거래내역_" + name + "_" + y + ".xlsx", [{ name: "거래내역", rows: [["날짜", "구분", "항목", "내용", "금액", "결제방법", "상태"]].concat(list.map(t => [t.date, t.kind === "in" ? "받음" : "줌", LG.catName(t.cat), t.memo || "", t.amount, t.method || "", t.pending ? "외상" : ""])) }]); } },
      { label: "인쇄", onClick() { App.print('<div class="print-doc">' + head + table + "</div>"); } }, { label: "닫기" }] });
  }

  // part: "table"(달별·항목별 표) / "party"(거래처별 내역서) / "vat"(부가세 어림) / "tax"(세무사 자료·증빙·월 마감)
  function reportTab(el, part) {
    function draw() {
      const y = st.year, D = yearData(y), S = L(), T = D.total;
      const years = [0, 1, 2, 3].map(i => String(+App.today().slice(0, 4) - i));
      const mh = Array.from({ length: 12 }, (_, i) => "<th>" + (i + 1) + "월</th>").join("");
      const chart = D.months.map((s, i) => ({ label: (i + 1) + "월", a: s.in, b: s.out, tip: y + "년 " + (i + 1) + "월 · 들어온 돈 " + App.won(s.in) + " · 나간 돈 " + App.won(s.out) + " · 남은 돈 " + App.won(s.profit) }));
      const cell = v => "<td class='r'>" + (v ? App.num(v) : "") + "</td>";
      const catRows = kind => LG.cats(kind, true).filter(c => !c.personal && T.byCat[c.id]).map(c => "<tr><td>" + esc(c.name) + "</td>" + D.months.map(s => cell(s.byCat[c.id])).join("") + "<td class='r'><b>" + App.num(T.byCat[c.id]) + "</b></td></tr>").join("");
      const parties = Object.keys(T.byParty).map(n => Object.assign({ name: n }, T.byParty[n])).sort((a, b) => (b.in + b.out) - (a.in + a.out));
      const issues = LG.proofIssues(D.list);
      const wk = [0, 0, 0, 0, 0, 0, 0], wkDays = [{}, {}, {}, {}, {}, {}, {}];
      D.list.forEach(t => { if (t.kind === "in" && !(LG.cat(t.cat) || {}).personal) { const w = App.dow(t.date); wk[w] += t.amount; wkDays[w][t.date] = 1; } });
      const wkRows = [1, 2, 3, 4, 5, 6, 0].map(w => ({ label: App.DOW[w] + "요일", value: Math.round(wk[w] / (Object.keys(wkDays[w]).length || 1)) }));
      const h1 = LG.vatEstimate(D.list.filter(t => +t.date.slice(5, 7) <= 6)), h2 = LG.vatEstimate(D.list.filter(t => +t.date.slice(5, 7) >= 7)), yv = LG.vatEstimate(D.list);
      const deptKeys = DB.depts().map(d => d.id).concat(["-"]).filter(k => T.byDept[k]);
      const cardsHtml =
        '<div class="cards"><div class="card stat"><div class="stat-label">' + y + "년 들어온 돈</div><div class='stat-value'>" + App.won(T.in) + '</div></div><div class="card stat"><div class="stat-label">나간 돈</div><div class="stat-value">' + App.won(T.out) + '</div></div><div class="card stat hl"><div class="stat-label">남은 돈</div><div class="stat-value">' + App.won(T.profit) + '</div><small class="muted">들어온 돈의 ' + pct(T.profit, T.in) + "%</small></div></div>";
      const chartHtml =
        '<div class="card"><h2>달마다 들어온 돈·나간 돈</h2>' + cols(chart) + "</div>";
      const tableHtml =
        '<div class="card"><h2>달별·항목별 표</h2><div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th>' + mh + "<th>합계</th></tr></thead><tbody>" +
          '<tr class="grp"><td colspan="14">들어온 돈</td></tr>' + catRows("in") + "<tr class='sub'><td>들어온 돈 합계</td>" + D.months.map(s => cell(s.in)).join("") + "<td class='r'>" + App.num(T.in) + "</td></tr>" +
          '<tr class="grp"><td colspan="14">나간 돈</td></tr>' + catRows("out") + "<tr class='sub'><td>나간 돈 합계</td>" + D.months.map(s => cell(s.out)).join("") + "<td class='r'>" + App.num(T.out) + "</td></tr>" +
          "</tbody><tfoot><tr><td>남은 돈</td>" + D.months.map(s => cell(s.profit)).join("") + "<td class='r'>" + App.num(T.profit) + "</td></tr></tfoot></table></div>" +
          (T.personal ? '<p class="muted small">개인 돈 ' + App.won(T.personal) + "은 이 표에서 뺐어요.</p>" : "") + "</div>";
      const weekHtml =
        '<div class="card"><h2>요일별 하루 평균 매출</h2>' + (T.in ? hbars(wkRows, "s1") + '<p class="muted small">그 요일에 장사한 날만으로 평균을 냈어요.</p>' : '<p class="muted">들어온 돈 기록이 없어요.</p>') + "</div>";
      const partyHtml =
        '<div class="card"><h2>거래처별 (많은 순서)</h2>' + (parties.length ? '<p class="muted small">거래처를 누르면 거래 내역서를 보고 인쇄할 수 있어요.</p><div class="table-wrap"><table class="tbl hover"><thead><tr><th>거래처</th><th>횟수</th><th>들어온 돈</th><th>나간 돈</th></tr></thead><tbody>' + parties.map(p => '<tr data-party="' + esc(p.name) + '"><td>' + esc(p.name) + "</td><td class='r'>" + p.n + "</td>" + cell(p.in) + cell(p.out) + "</tr>").join("") + "</tbody></table></div>" : '<p class="muted">거래처를 적은 기록이 없어요.</p>') + "</div>";
      const vatHtml =
        '<div class="card"><h2>부가세 어림</h2>' + (yv.type === "free" ? '<p class="muted">' + yv.note + "</p>" :
          '<table class="tbl"><thead><tr><th>기간</th><th>매출 쪽</th><th>돌려받을 것</th><th>낼 돈(어림)</th></tr></thead><tbody>' +
          (yv.type === "simple" ? "<tr><td>" + y + "년 (다음 해 1월 25일까지 신고)</td>" + cell(yv.salesVat) + cell(yv.buyVat) + "<td class='r'><b>" + App.num(yv.due) + "</b></td></tr>"
            : "<tr><td>1~6월 (7월 25일까지 신고)</td>" + cell(h1.salesVat) + cell(h1.buyVat) + "<td class='r'><b>" + App.num(h1.due) + "</b></td></tr><tr><td>7~12월 (다음 해 1월 25일까지 신고)</td>" + cell(h2.salesVat) + cell(h2.buyVat) + "<td class='r'><b>" + App.num(h2.due) + "</b></td></tr>") +
          '</tbody></table><p class="muted small">' + yv.note + " 카드 매출 공제 같은 것은 넣지 않은 어림값이에요. 실제 신고는 세무사나 홈택스에서 해 주세요.</p>") + "</div>";
      const deptHtml =
        (deptKeys.length > 1 || (deptKeys.length === 1 && deptKeys[0] !== "-") ? '<div class="card"><h2>부서별</h2><div class="table-wrap"><table class="tbl"><thead><tr><th>부서</th><th>들어온 돈</th><th>나간 돈</th><th>남은 돈</th></tr></thead><tbody>' + deptKeys.map(k => "<tr><td>" + esc(k === "-" ? "(부서 없음)" : DB.deptLabel(k)) + "</td>" + cell(T.byDept[k].in) + cell(T.byDept[k].out) + cell(T.byDept[k].in - T.byDept[k].out) + "</tr>").join("") + "</tbody></table></div></div>" : "");
      const proofHtml =
        '<div class="card"><h2>증빙을 챙겨야 하는 지출 (' + issues.length + "건)</h2>" + (issues.length ? '<p class="muted small">3만원 넘게 쓴 돈은 세금계산서·카드·현금영수증이 있어야 비용으로 인정받기 쉬워요. 줄을 누르면 증빙을 고칠 수 있어요.</p><div class="table-wrap" style="max-height:300px"><table class="tbl hover"><thead><tr><th>날짜</th><th>항목</th><th class="r">금액</th><th>거래처</th><th>증빙</th><th>메모</th></tr></thead><tbody>' + issues.map(t => '<tr data-id="' + t.id + '"><td>' + t.date + "</td><td>" + esc(LG.catName(t.cat)) + "</td><td class='r'>" + App.num(t.amount) + "</td><td>" + esc(t.party || "") + "</td><td>" + esc(t.proof || "없음") + "</td><td>" + esc(t.memo || "") + "</td></tr>").join("") + "</tbody></table></div>" : '<p class="ok-box">증빙이 빠진 큰 지출이 없어요. 잘하고 계세요!</p>') + "</div>";
      const held = LG.withheld(App.thisMonth());
      const locks = S.locked || {};
      const lockHtml = '<div class="card"><h2>월 마감 (잠그기)</h2><p class="muted small">세무사에게 넘긴 달은 마감해 두면, 실수로 고치거나 지우는 일을 막을 수 있어요. 마감한 달에는 새로 적을 수도 없어요. 언제든 다시 풀 수 있어요.</p><div class="table-wrap"><table class="tbl"><thead><tr><th>달</th><th>기록</th><th>들어온 돈</th><th>나간 돈</th><th>상태</th><th></th></tr></thead><tbody>' +
        D.months.map((m, i) => { const ym = y + "-" + App.pad2(i + 1), on = !!locks[ym]; return "<tr><td>" + (i + 1) + "월</td><td class='r'>" + (m.count || "") + "</td>" + cell(m.in) + cell(m.out) + "<td>" + (on ? '<span class="tag warn"><i data-ic=lock></i> 마감함</span>' : '<span class="muted">열려 있음</span>') + '</td><td><button class="btn small" data-lock="' + ym + '">' + (on ? "마감 풀기" : "마감하기") + "</button></td></tr>"; }).join("") + "</tbody></table></div></div>";
      const taxHtml = '<div class="card"><h2>세무사에게 보낼 엑셀</h2><p>' + y + '년 장부를 엑셀 파일 하나로 내려받아요. 그대로 세무사에게 보내면 돼요.</p><ul class="steps"><li><b>간편장부</b> — 국세청 간편장부 모양 (일자, 계정과목, 거래내용, 거래처, 수입, 비용, 자산)</li><li><b>달별 요약 · 항목별 요약</b></li><li><b>급여 요약</b> — 저장한 급여대장</li><li><b>거래 전체</b></li></ul><div class="toolbar"><button class="btn primary" data-tax><i data-ic=share></i> ' + y + "년 엑셀 받기</button></div>" +
        '<p class="muted small">' + (S.taxType === "general" ? "일반과세자는 부가세가 들어 있는 금액을 공급가액과 부가세로 나눠 적어요. " : "") + "개인 돈으로 적은 것은 간편장부 표에서 빠져요.</p></div>";
      const body = { table: () => cardsHtml + chartHtml + tableHtml + weekHtml + deptHtml, party: () => partyHtml,
        vat: () => vatHtml + '<div class="card"><h2>이번 달 내 돈이 아닌 돈</h2><p>급여에서 떼어 둔 세금·보험료: <b>' + App.won(held) + '</b></p><p class="muted small">급여를 줄 때 뗀 세금과 보험료는 다음 달에 세무서와 공단에 내야 하는 돈이에요. 부가세와 함께 따로 떼어 두세요.</p></div>',
        tax: () => taxHtml + proofHtml + lockHtml }[part];
      el.innerHTML = '<div class="toolbar"><b>' + y + "년</b><select data-year>" + years.map(yy => "<option" + (yy === y ? " selected" : "") + ">" + yy + "</option>").join("") + "</select></div>" +
        (!D.list.length && part !== "tax" ? '<p class="empty">' + y + "년에는 장부 기록이 없어요.</p>" : body());
    }
    el.onclick = e => {
      if (e.target.closest("[data-tax]")) { App.Xlsx.save("세무사용_장부_" + st.year + ".xlsx", taxSheets(st.year)); return; }
      const lk = e.target.closest("[data-lock]");
      if (lk) { const ym = lk.getAttribute("data-lock"), on = LG.isLocked(ym + "-01"); LG.setLocked(ym, !on); App.toast(App.monthLabel(ym) + (on ? " 마감을 풀었어요." : "을 마감했어요. 이제 이 달 기록은 고칠 수 없어요.")); draw(); return; }
      const pr = e.target.closest("tr[data-party]"); if (pr) { partyStatement(pr.getAttribute("data-party"), st.year); return; }
      const tr = e.target.closest("tr[data-id]"); if (tr) { const x = DB.txns().filter(y => y.id === tr.getAttribute("data-id"))[0]; if (x) txnModal(x, draw); }
    };
    el.onchange = e => { if (e.target.matches("[data-year]")) { st.year = e.target.value; draw(); } };
    draw();
  }

  App.LedgerUI = { txnModal, dayClose, taxSheets };

  App.screen("acct/overview", overviewTab);
  App.screen("acct/close", closeScreen);
  App.screen("acct/entry", el => listTab(el, "entry"));
  App.screen("acct/list", el => listTab(el, "list"));
  App.screen("acct/slip", slipTab);
  App.screen("acct/upload", uploadTab);
  App.screen("acct/cal", calTab);
  App.screen("acct/pend", pendTab);
  App.screen("acct/recur", recurTab);
  App.screen("acct/report", el => reportTab(el, "table"));
  App.screen("acct/party", el => reportTab(el, "party"));
  App.screen("acct/vat", el => reportTab(el, "vat"));
  App.screen("acct/tax", el => reportTab(el, "tax"));
})();
