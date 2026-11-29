// 홈: 이번 달 한눈에 보기, 할 일 알림, 바로 가기
App.page({
  id: "home", name: "홈", icon: "🏠",
  render(el) {
    const DB = App.DB, Calc = App.Calc, esc = App.esc, S = DB.settings(), F = S.features;
    const ym = App.thisMonth(), today = App.today();
    const workers = DB.workers(), active = workers.filter(w => w.active !== false);
    const p = { from: ym + "-01", to: ym + "-" + App.pad2(App.monthDays(ym)) };
    const res = Calc.run(p);
    const sum = k => res.reduce((s, r) => s + r[k], 0);
    const unpaid = DB.payrolls().reduce((s, pr) => s + pr.rows.filter(r => !r.paid).reduce((a, r) => a + r.net, 0), 0);
    const todayCnt = Object.keys(DB.recordsBetween(today, today).reduce((m, r) => { m[r.wid] = 1; return m; }, {})).length;

    // 알림 모으기
    const alerts = [];
    const day = +today.slice(8), mo = +today.slice(5, 7), prevM = App.addMonths(ym, -1);
    if (DB.recordsBetween(prevM + "-01", prevM + "-31").length) {
      if (day <= 10) alerts.push(["📌", "<b>" + mo + "월 10일까지</b> 지난달에 뗀 세금(원천세)을 신고하고 내야 해요."]);
      if (day <= 15) alerts.push(["📌", "<b>" + mo + "월 15일까지</b> 지난달 일용직 근로내용확인신고를 해야 해요."]);
      alerts.push(["📌", "<b>" + mo + "월 말일까지</b> 지난달 일용근로소득 지급명세서를 내야 해요. <a href='#reports' data-tab='reports:filing'>신고 자료 보기</a>"]);
    }
    res.forEach(r => r.warnings.forEach(x => { if (x.level === "warn") alerts.push(["⚠️", "<b>" + esc(r.worker.name) + "</b>: " + esc(x.text)]); }));
    if (F.alertIns) {
      const lim = DB.constVal("보험기준일수") || 8;
      res.filter(r => r.worker.type === "daily" && (r.worker.ins || "자동") === "자동").forEach(r => {
        if (r.basic.workDays >= lim) alerts.push(["🏥", "<b>" + esc(r.worker.name) + "</b> 님이 이번 달 " + r.basic.workDays + "일 일했어요. 국민연금·건강보험 가입 대상일 수 있어요."]);
        else if (r.basic.workDays === lim - 1) alerts.push(["🏥", "<b>" + esc(r.worker.name) + "</b> 님이 이번 달 " + r.basic.workDays + "일 일했어요. 하루 더 일하면 국민연금·건강보험 대상이 돼요."]);
      });
    }
    if (F.alertLong) {
      const months = {};
      DB.recordsBetween(App.addMonths(ym, -3) + "-01", p.to).forEach(r => { (months[r.wid] || (months[r.wid] = {}))[r.date.slice(0, 7)] = 1; });
      workers.filter(w => w.type === "daily" && months[w.id] && Object.keys(months[w.id]).length >= 4).forEach(w =>
        alerts.push(["📅", "<b>" + esc(w.name) + "</b> 님이 넉 달째 이어서 일하고 있어요. 3개월(건설은 1년) 넘게 계속 일하면 일용직 세금 방식을 쓸 수 없을 수 있으니 세무사에게 물어보세요."]));
    }
    const recent = DB.records().slice(-6).reverse();

    el.innerHTML =
      (!workers.length ? '<div class="card start"><h2>처음 오셨네요 👋</h2><p>세 가지만 하면 급여 계산이 끝나요.</p><ol class="steps"><li><a href="#workers"><b>근로자 등록</b></a> — 이름과 일당만 적으면 돼요.</li><li><a href="#attendance"><b>근무 기록</b></a> — 달력이나 표에 일한 날을 적어요.</li><li><a href="#payroll"><b>급여 계산</b></a> — 세금과 보험료가 자동으로 계산돼요.</li></ol><div class="toolbar"><button class="btn primary" data-sample>연습용 자료로 먼저 구경하기</button></div></div>' : "") +
      '<div class="cards">' +
        '<a class="card stat" href="#workers"><div class="stat-label">일하는 사람</div><div class="stat-value">' + active.length + "명</div></a>" +
        '<a class="card stat" href="#attendance"><div class="stat-label">' + (+ym.slice(5)) + "월 근무</div><div class='stat-value'>" + res.length + "명 · " + App.dec(res.reduce((s, r) => s + r.basic.workDays, 0)) + "일</div></a>" +
        '<a class="card stat" href="#payroll"><div class="stat-label">' + (+ym.slice(5)) + "월 줄 돈 (세금 떼기 전)</div><div class='stat-value'>" + App.won(sum("payTotal")) + "</div></a>" +
        '<a class="card stat hl" href="#payroll"><div class="stat-label">' + (+ym.slice(5)) + "월 실제 줄 돈</div><div class='stat-value'>" + App.won(sum("net")) + "</div></a>" +
        (unpaid ? '<a class="card stat" href="#reports"><div class="stat-label">아직 안 준 급여</div><div class="stat-value">' + App.won(unpaid) + "</div></a>" : "") +
      "</div>" +
      '<div class="card"><h2>바로 하기</h2><div class="toolbar"><button class="btn primary" data-today>📅 오늘 근무 적기' + (todayCnt ? " (" + todayCnt + "명 적음)" : "") + '</button><a class="btn" href="#workers">👷 근로자 등록</a><a class="btn" href="#attendance">📋 출역표 열기</a><a class="btn" href="#payroll">🧮 급여 계산</a></div></div>' +
      (alerts.length ? '<div class="card"><h2>알려 드려요</h2><ul class="alerts">' + alerts.slice(0, 12).map(a => "<li><span>" + a[0] + "</span><div>" + a[1] + "</div></li>").join("") + "</ul></div>" : "") +
      (recent.length ? '<div class="card"><h2>방금 적은 근무 기록</h2><table class="tbl"><tbody>' + recent.map(r => { const w = DB.worker(r.wid); return "<tr><td>" + App.dateLabel(r.date) + "</td><td>" + esc(w ? w.name : "?") + "</td><td>" + (r.days ? App.dec(r.days) + "일" : "") + (r.hours ? " " + App.dec(r.hours) + "시간" : "") + "</td><td>" + esc(r.site || "") + "</td><td class='muted'>" + esc(r.memo || "") + "</td></tr>"; }).join("") + "</tbody></table></div>" : "");
    el.onclick = e => {
      if (e.target.closest("[data-today]")) App.Attendance.dayEntry(today, App.refresh);
      else if (e.target.closest("[data-sample]")) { DB.addSample(); App.toast("연습용 자료를 넣었어요."); App.refresh(); }
      const a = e.target.closest("[data-tab]"); if (a) { const t = a.getAttribute("data-tab").split(":"); App.setTab(t[0], t[1]); }
    };
  }
});
