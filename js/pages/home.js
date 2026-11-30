// 홈: 이번 달 한눈에 보기, 할 일 알림, 바로 가기
App.screen("home", function (el) {
    const DB = App.DB, Calc = App.Calc, LG = App.Ledger, esc = App.esc, S = DB.settings(), F = S.features;
    const menuOn = id => App.Nav.modOn(id === "ledger" ? "acct" : id);
    LG.syncPayroll();
    const ym = App.thisMonth(), today = App.today();
    const workers = DB.workers(), active = workers.filter(w => w.active !== false);
    const p = { from: ym + "-01", to: ym + "-" + App.pad2(App.monthDays(ym)) };
    const res = Calc.run(p);
    const sum = k => res.reduce((s, r) => s + r[k], 0);
    const unpaid = DB.payrolls().reduce((s, pr) => s + pr.rows.filter(r => !r.paid).reduce((a, r) => a + r.net, 0), 0);
    const todayCnt = Object.keys(DB.recordsBetween(today, today).reduce((m, r) => { m[r.wid] = 1; return m; }, {})).length;

    // 장부
    const led = LG.summary(LG.month(ym)), todaySales = LG.summary(LG.between(today, today)).in;
    const vat = LG.vatEstimate(LG.month(ym)), notMine = Math.max(0, vat.due || 0) + LG.withheld(ym);
    const pendAll = LG.summary(DB.txns().filter(t => t.pending));
    const late = DB.txns().filter(t => t.pending && t.kind === "in" && t.due && t.due < today);

    // 알림 모으기
    const alerts = [];
    if (menuOn("ledger") && DB.txns().length) {
      const rec = LG.recurStatus(ym).filter(x => !x.done);
      if (rec.length) alerts.push(["repeat", "매달 나가는 돈 <b>" + rec.length + "건</b>을 아직 이번 달 장부에 넣지 않았어요. <a href='#acct/recur'>넣으러 가기</a>"]);
      if (late.length) alerts.push(["swap warn", "받기로 한 날이 지난 외상이 <b>" + late.length + "건</b> (" + App.won(late.reduce((s, t) => s + t.amount, 0)) + ") 있어요. <a href='#acct/pend'>보러 가기</a>"]);
      // 세금 신고 기한 (한 달 안에 다가오는 것만)
      const y = +today.slice(0, 4), tt = S.ledger.taxType;
      const due = [];
      if (tt === "general") due.push([y + "-01-25", "작년 7~12월 부가세 신고"], [y + "-07-25", "1~6월 부가세 신고"], [(y + 1) + "-01-25", "7~12월 부가세 신고"]);
      if (tt === "simple") due.push([y + "-01-25", "작년 부가세 신고"], [(y + 1) + "-01-25", "올해 부가세 신고"]);
      if (tt === "free") due.push([y + "-02-10", "사업장현황신고"], [(y + 1) + "-02-10", "사업장현황신고"]);
      due.push([y + "-05-31", "종합소득세 신고"], [y + "-11-30", "종합소득세 중간예납 (고지서가 온 경우)"]);
      due.forEach(d => { const left = Math.round((App.toDate(d[0]) - App.toDate(today)) / 86400000); if (left >= 0 && left <= 30) alerts.push(["calendar blue", "<b>" + (+d[0].slice(5, 7)) + "월 " + (+d[0].slice(8)) + "일까지</b> " + d[1] + (left === 0 ? " — 오늘이에요!" : " — " + left + "일 남았어요.")]); });
    }
    const day = +today.slice(8), mo = +today.slice(5, 7), prevM = App.addMonths(ym, -1);
    if (DB.recordsBetween(prevM + "-01", prevM + "-31").length) {
      if (day <= 10) alerts.push(["bell blue", "<b>" + mo + "월 10일까지</b> 지난달에 뗀 세금(원천세)을 신고하고 내야 해요."]);
      if (day <= 15) alerts.push(["bell blue", "<b>" + mo + "월 15일까지</b> 지난달 일용직 근로내용확인신고를 해야 해요."]);
      alerts.push(["bell blue", "<b>" + mo + "월 말일까지</b> 지난달 일용근로소득 지급명세서를 내야 해요. <a href='#pay/filing'>신고 자료 보기</a>"]);
    }
    res.forEach(r => r.warnings.forEach(x => { if (x.level === "warn") alerts.push(["alert warn", "<b>" + esc(r.worker.name) + "</b>: " + esc(x.text)]); }));
    if (F.alertIns) {
      const lim = DB.constVal("보험기준일수") || 8;
      res.filter(r => r.worker.type === "daily" && (r.worker.ins || "자동") === "자동").forEach(r => {
        if (r.basic.workDays >= lim) alerts.push(["shield", "<b>" + esc(r.worker.name) + "</b> 님이 이번 달 " + r.basic.workDays + "일 일했어요. 국민연금·건강보험 가입 대상일 수 있어요."]);
        else if (r.basic.workDays === lim - 1) alerts.push(["shield", "<b>" + esc(r.worker.name) + "</b> 님이 이번 달 " + r.basic.workDays + "일 일했어요. 하루 더 일하면 국민연금·건강보험 대상이 돼요."]);
      });
    }
    if (F.alertLong) {
      const months = {};
      DB.recordsBetween(App.addMonths(ym, -3) + "-01", p.to).forEach(r => { (months[r.wid] || (months[r.wid] = {}))[r.date.slice(0, 7)] = 1; });
      workers.filter(w => w.type === "daily" && months[w.id] && Object.keys(months[w.id]).length >= 4).forEach(w =>
        alerts.push(["clock", "<b>" + esc(w.name) + "</b> 님이 넉 달째 이어서 일하고 있어요. 3개월(건설은 1년) 넘게 계속 일하면 일용직 세금 방식을 쓸 수 없을 수 있으니 세무사에게 물어보세요."]));
    }
    const recent = DB.records().slice(-6).reverse();

    el.innerHTML =
      (!workers.length && !DB.txns().length ? '<div class="card start"><h2>처음 오셨네요</h2><p>가게의 <b>돈 장부</b>와 <b>급여</b>를 한곳에서 관리해요.</p><ol class="steps"><li><a href="#acct/overview"><b>가게 돈 장부</b></a> — 날마다 번 돈과 쓴 돈을 적으면, 얼마 남았는지 바로 보여요.</li><li><a href="#pay/workers"><b>근로자 등록</b></a> → <a href="#pay/grid"><b>근무 기록</b></a> → <a href="#pay/calc"><b>급여 계산</b></a> — 세금과 보험료가 자동으로 계산돼요.</li><li>급여를 저장하면 장부에 <b>인건비</b>로 저절로 들어가요.</li></ol><div class="toolbar"><button class="btn primary" data-demo>3개월 예시 자료로 구경하기</button><button class="btn" data-sample>작은 연습용 자료 넣기</button></div><p class="muted small">예시 자료는 식당 사장님이 석 달(2026년 11월 ~ 2027년 1월) 동안 쓴 것처럼 만든 거예요.</p></div>' : "") +
      (menuOn("ledger") ? '<h3 class="sec">' + (+ym.slice(5)) + '월 가게 돈</h3><div class="cards">' +
        '<a class="card stat" href="#acct/overview"><div class="stat-label">들어온 돈</div><div class="stat-value">' + App.won(led.in) + '</div><small class="muted">오늘 ' + App.won(todaySales) + "</small></a>" +
        '<a class="card stat" href="#acct/overview"><div class="stat-label">나간 돈</div><div class="stat-value">' + App.won(led.out) + "</div></a>" +
        '<a class="card stat hl" href="#acct/overview"><div class="stat-label">남은 돈</div><div class="stat-value">' + App.won(led.profit) + "</div></a>" +
        '<a class="card stat" href="#acct/overview"><div class="stat-label">내 돈이 아닌 돈 (떼어 두기)</div><div class="stat-value">' + App.won(notMine) + '</div><small class="muted">부가세 어림 + 급여에서 뗀 세금</small></a>' +
        (pendAll.recv || pendAll.pay ? '<a class="card stat" href="#acct/pend"><div class="stat-label">받을 돈 · 줄 돈</div><div class="stat-value small">' + App.won(pendAll.recv) + " · " + App.won(pendAll.pay) + "</div></a>" : "") +
        "</div>" : "") +
      '<h3 class="sec">' + (+ym.slice(5)) + '월 급여</h3><div class="cards">' +
        '<a class="card stat" href="#pay/workers"><div class="stat-label">일하는 사람</div><div class="stat-value">' + active.length + "명</div></a>" +
        '<a class="card stat" href="#pay/grid"><div class="stat-label">' + (+ym.slice(5)) + "월 근무</div><div class='stat-value'>" + res.length + "명 · " + App.dec(res.reduce((s, r) => s + r.basic.workDays, 0)) + "일</div></a>" +
        '<a class="card stat" href="#pay/calc"><div class="stat-label">' + (+ym.slice(5)) + "월 줄 돈 (세금 떼기 전)</div><div class='stat-value'>" + App.won(sum("payTotal")) + "</div></a>" +
        '<a class="card stat hl" href="#pay/calc"><div class="stat-label">' + (+ym.slice(5)) + "월 실제 줄 돈</div><div class='stat-value'>" + App.won(sum("net")) + "</div></a>" +
        (unpaid ? '<a class="card stat" href="#pay/ledger"><div class="stat-label">아직 안 준 급여</div><div class="stat-value">' + App.won(unpaid) + "</div></a>" : "") +
      "</div>" +
      '<div class="card"><h2>바로 하기</h2><div class="toolbar">' + (menuOn("ledger") ? '<button class="btn primary" data-close><i data-ic=receipt></i> 오늘 매출 마감</button><button class="btn" data-spend><i data-ic=plus></i> 나간 돈 적기</button>' : "") + '<button class="btn primary" data-today><i data-ic=calendar></i> 오늘 근무 적기' + (todayCnt ? " (" + todayCnt + "명 적음)" : "") + '</button><a class="btn" href="#pay/workers"><i data-ic=users></i> 근로자 등록</a><a class="btn" href="#pay/grid"><i data-ic=table></i> 근무표 열기</a><a class="btn" href="#pay/calc"><i data-ic=calc></i> 급여 계산</a></div></div>' +
      (alerts.length ? '<div class="card"><h2>알려 드려요</h2><ul class="alerts">' + alerts.slice(0, 12).map(a => "<li><span class='" + (a[0].split(" ")[1] || "") + "'>" + App.icon(a[0].split(" ")[0]) + "</span><div>" + a[1] + "</div></li>").join("") + "</ul></div>" : "") +
      (recent.length ? '<div class="card"><h2>방금 적은 근무 기록</h2><table class="tbl"><tbody>' + recent.map(r => { const w = DB.worker(r.wid); return "<tr><td>" + App.dateLabel(r.date) + "</td><td>" + esc(w ? w.name : "?") + "</td><td>" + (r.days ? App.dec(r.days) + "일" : "") + (r.hours ? " " + App.dec(r.hours) + "시간" : "") + "</td><td>" + esc(r.site || "") + "</td><td class='muted'>" + esc(r.memo || "") + "</td></tr>"; }).join("") + "</tbody></table></div>" : "");
    el.onclick = e => {
      if (e.target.closest("[data-today]")) App.Attendance.dayEntry(today, App.refresh);
      else if (e.target.closest("[data-close]")) App.LedgerUI.dayClose(today, App.refresh);
      else if (e.target.closest("[data-spend]")) App.LedgerUI.txnModal(null, App.refresh, { kind: "out", date: today });
      else if (e.target.closest("[data-demo]")) App.loadDemo();
      else if (e.target.closest("[data-sample]")) { DB.addSample(); LG.addSample(); App.toast("연습용 자료를 넣었어요."); App.refresh(); }
    };
});
