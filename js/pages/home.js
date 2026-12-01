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
    }
    // 인건비 비율이 목표보다 높을 때 (10일이 지나 매출이 어느 정도 쌓인 뒤에만)
    if (F.alertLabor !== false && App.Labor && menuOn("ledger") && !App.Nav.hidden("acct/labor") && +today.slice(8) >= 10) {
      const lab = App.Labor.month(ym);
      if (lab.goal && lab.ratio !== null && lab.ratio > lab.goal) alerts.push(["users warn", "이번 달 인건비 비율이 <b>" + App.Labor.pctText(lab.ratio) + "</b>로 목표(" + lab.goal + "%)보다 높아요. <a href='#acct/labor'>인건비 비율 보기</a>"]);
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
    // 할 일 달력에서: 세금·4대보험 신고 기한, 근로계약서, 보건증, 급여명세서 등
    const todo = App.Todo ? App.Todo.upcoming(today) : [], todoMap = {};
    todo.forEach(e => todoMap[e.key] = e);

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
      (todo.length ? '<div class="card home-todo"><h2>다가오는 할 일 <a class="btn small" href="#home/todo"><i data-ic=todo></i> 할 일 달력</a></h2>' + App.TodoUI.listHtml(todo.slice(0, 6), today) + (todo.length > 6 ? '<p class="small"><a href="#home/todo">' + (todo.length - 6) + "개 더 보기</a></p>" : "") + "</div>" : "") +
      (alerts.length ? '<div class="card"><h2>알려 드려요</h2><ul class="alerts">' + alerts.slice(0, 12).map(a => "<li><span class='" + (a[0].split(" ")[1] || "") + "'>" + App.icon(a[0].split(" ")[0]) + "</span><div>" + a[1] + "</div></li>").join("") + "</ul></div>" : "") +
      (recent.length ? '<div class="card"><h2>방금 적은 근무 기록</h2><table class="tbl"><tbody>' + recent.map(r => { const w = DB.worker(r.wid); return "<tr><td>" + App.dateLabel(r.date) + "</td><td>" + esc(w ? w.name : "?") + "</td><td>" + (r.days ? App.dec(r.days) + "일" : "") + (r.hours ? " " + App.dec(r.hours) + "시간" : "") + "</td><td>" + esc(r.site || "") + "</td><td class='muted'>" + esc(r.memo || "") + "</td></tr>"; }).join("") + "</tbody></table></div>" : "");
    if (App.TodoUI) App.TodoUI.wire(el, () => todoMap, App.refresh);
    el.onclick = e => {
      if (e.target.closest("[data-today]")) App.Attendance.dayEntry(today, App.refresh);
      else if (e.target.closest("[data-close]")) App.LedgerUI.dayClose(today, App.refresh);
      else if (e.target.closest("[data-spend]")) App.LedgerUI.txnModal(null, App.refresh, { kind: "out", date: today });
      else if (e.target.closest("[data-demo]")) App.loadDemo();
      else if (e.target.closest("[data-sample]")) { DB.addSample(); LG.addSample(); App.toast("연습용 자료를 넣었어요."); App.refresh(); }
    };
});
