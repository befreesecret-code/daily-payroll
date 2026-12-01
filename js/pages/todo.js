// 홈 > 할 일 달력 (home/todo): 저절로 들어가는 신고 기한·직원 서류·보건증 알림 + 사장님이 넣는 일정
(function () {
  const DB = App.DB, TD = App.Todo, esc = App.esc;
  const st = { ym: App.thisMonth(), kind: "" };
  const KIND_IC = { tax: "receipt", ins: "shield", staff: "sign", health: "alert", pay: "wallet", money: "swap", mine: "pencil" };

  // 일정 한 줄 (홈과 할 일 달력이 같이 쓴다)
  function rowHtml(e, today) {
    const n = TD.daysBetween(today, e.date), cls = e.done ? "" : n < 0 ? "late" : n === 0 ? "today" : n <= 3 ? "soon" : "";
    return '<li class="ev-row' + (e.done ? " done" : "") + '" data-key="' + esc(e.key) + '"><input type="checkbox" data-done title="끝냈어요" ' + (e.done ? "checked" : "") + ">" +
      '<div class="ev-main"><button type="button" class="ev-title" data-open>' + esc(e.title) + "</button>" +
      '<div class="ev-sub"><span class="ev-k k-' + e.kind + '">' + App.icon(KIND_IC[e.kind] || "bell") + esc(TD.KINDS[e.kind] || "") + "</span> " + App.dateLabel(e.date) +
      (e.orig !== e.date ? ' <span class="muted">(원래 ' + (+e.orig.slice(5, 7)) + "/" + (+e.orig.slice(8)) + ", 쉬는 날이라 미뤄짐)</span>" : "") + (e.sure === false ? ' <span class="tag warn">확정 아님</span>' : "") + "</div></div>" +
      '<span class="ev-d ' + cls + '">' + (e.done ? "끝" : TD.dLabel(e.date, today)) + "</span></li>";
  }
  function listHtml(list, today, empty) {
    return list.length ? '<ul class="ev-list">' + list.map(e => rowHtml(e, today)).join("") + "</ul>" : '<p class="muted small">' + (empty || "다가오는 할 일이 없어요.") + "</p>";
  }
  // 날짜 고르는 작은 창 (보건증 새 검사일, 위생교육 받은 날)
  function askDate(title, msg, val) {
    return new Promise(res => {
      let ok = false;
      const m = App.modal({ title, body: '<p class="muted">' + msg + '</p><div class="form"><label class="row"><span>날짜</span><input type="date" data-d value="' + esc(val || App.today()) + '"></label></div>',
        onClose() { if (!ok) res(null); },
        buttons: [{ label: "취소" }, { label: "저장", primary: true, onClick(mm) { const d = App.normDate(mm.body.querySelector("[data-d]").value); if (!d) { App.toast("날짜를 골라 주세요."); return; } ok = true; mm.close(); res(d); } }] });
      return m;
    });
  }
  // 끝냄 표시. 보건증·위생교육·계약서 주기는 그 정보까지 같이 고친다
  async function toggle(e, on, after) {
    if (on && e.act === "health") {
      const d = await askDate("새 보건증 검사일", "새로 받은 보건증의 검사일을 적어 주세요. 1년 뒤에 다시 알려 드려요.", App.today());
      if (!d) { after(); return; }
      if (e.wid === "owner") { DB.settings().todo.ownerHealth = d; DB.saveSettings(); } else { const w = DB.worker(e.wid); if (w) { w.healthDate = d; DB.saveWorkers(); } }
    } else if (on && e.act === "edu") {
      const d = await askDate("위생교육 받은 날", "위생교육을 받은 날을 적어 주세요. 내년에 다시 알려 드려요.", App.today());
      if (!d) { after(); return; }
      DB.settings().todo.eduDate = d; DB.saveSettings();
    } else if (on && e.act === "give") {
      const c = DB.contracts().filter(x => x.id === e.cid)[0]; if (c) { c.given = App.today(); DB.saveContracts(); }
    }
    TD.setDone(e.key, on);
    App.toast(on ? "끝낸 일로 표시했어요." : "다시 할 일로 돌렸어요.", 1500);
    after();
    if (App.drawMenu) App.drawMenu(); // 빨간 숫자 고치기
  }
  // 일정 자세히 보기
  function detail(e, after) {
    const btns = [];
    if (e.user) {
      btns.push({ label: "지우기", danger: true, left: true, onClick(m) { App.ask("'" + e.title + "' 일정을 지울까요?" + ((DB.todos().filter(t => t.id === e.id)[0] || {}).repeat ? "\n되풀이되는 일정이라 앞으로의 것도 모두 지워져요." : ""), "지우기", true).then(ok => { if (!ok) return; const a = DB.todos(); a.splice(a.findIndex(t => t.id === e.id), 1); DB.saveTodos(); m.close(); after(); }); } });
      btns.push({ label: "고치기", onClick(m) { m.close(); editMine(DB.todos().filter(t => t.id === e.id)[0], null, after); } });
    }
    if (e.link) btns.push({ label: "바로 가기", onClick(m) { m.close(); location.hash = e.link; } });
    btns.push({ label: e.done ? "다시 할 일로" : "끝냈어요", primary: true, onClick(m) { m.close(); toggle(e, !e.done, after); } });
    App.modal({ title: e.title, buttons: btns, body:
      '<p><span class="ev-k k-' + e.kind + '">' + App.icon(KIND_IC[e.kind] || "bell") + esc(TD.KINDS[e.kind] || "") + "</span> <b>" + App.dateLabel(e.date) + "</b> · " + TD.dLabel(e.date) + (e.done ? ' · <span class="ok-text">끝냄' + (e.doneAt ? " (" + esc(e.doneAt) + ")" : "") + "</span>" : "") + "</p>" +
      (e.orig !== e.date ? '<p class="muted small">원래 기한은 ' + App.dateLabel(e.orig) + "인데 쉬는 날이라 다음 날로 미뤄졌어요.</p>" : "") +
      (e.desc ? '<p style="white-space:pre-line">' + esc(e.desc) + "</p>" : "") +
      (e.sure === false ? '<div class="warn-box small">아직 확정되지 않았거나 가게마다 다를 수 있어요. 세무사나 공단에 확인해 주세요.</div>' : "") +
      (!e.user ? '<p class="muted small">이 일정은 저절로 들어간 거예요. 알림 설정에서 종류별로 끌 수 있어요.</p>' : "") });
  }
  // 내 일정 넣기·고치기
  function editMine(t, date, after) {
    const isNew = !t, T = DB.settings().todo;
    t = t || { date: date || App.today(), title: "", memo: "", repeat: "", lead: "" };
    const m = App.modal({ title: isNew ? "일정 넣기" : "일정 고치기", body:
      '<div class="form"><label class="row"><span>날짜</span><input type="date" data-k="date" value="' + esc(t.date) + '"></label>' +
      '<label class="row"><span>할 일</span><input data-k="title" value="' + esc(t.title) + '" placeholder="예: 가스 점검, 재료 주문, 소방 점검"></label>' +
      '<label class="row"><span>되풀이</span><select data-k="repeat">' + [["", "한 번만"], ["week", "매주"], ["month", "매달 같은 날"], ["year", "매년 같은 날"]].map(o => '<option value="' + o[0] + '"' + (o[0] === (t.repeat || "") ? " selected" : "") + ">" + o[1] + "</option>").join("") + "</select></label>" +
      '<label class="row"><span>며칠 전부터 보일까요</span><input class="num w60" data-k="lead" inputmode="numeric" value="' + esc(t.lead === undefined || t.lead === "" ? "" : t.lead) + '" placeholder="' + (Number(T.lead) || 7) + '"><small class="muted">비워 두면 알림 설정의 날 수(' + (Number(T.lead) || 7) + "일)를 따라요</small></label>" +
      '<label class="row"><span>메모</span><textarea data-k="memo" rows="2">' + esc(t.memo || "") + "</textarea></label></div>",
      buttons: [{ label: "취소" }, { label: "저장", primary: true, onClick(mm) {
        const g = k => mm.body.querySelector('[data-k="' + k + '"]').value;
        const d = App.normDate(g("date")), title = g("title").trim();
        if (!d) { App.toast("날짜를 골라 주세요."); return; }
        if (!title) { App.toast("할 일을 적어 주세요."); return; }
        const lead = g("lead").trim() === "" ? "" : Math.max(0, App.toNum(g("lead")) || 0);
        Object.assign(t, { date: d, title, repeat: g("repeat"), memo: g("memo").trim(), lead });
        if (isNew) { t.id = App.uid("td"); DB.todos().push(t); }
        DB.saveTodos(); mm.close(); App.toast("저장했어요."); after(); if (App.drawMenu) App.drawMenu();
      } }] });
    setTimeout(() => { const i = m.body.querySelector('[data-k="title"]'); if (i) i.focus(); }, 40);
  }
  // 알림 설정
  function settings(after) {
    const S = DB.settings(), T = S.todo, F = id => DB.field(id);
    const off = ["startDate", "endDate", "healthDate"].filter(id => F(id) && !F(id).on);
    const notifyOk = "Notification" in window;
    const body = '<div class="form">' +
      '<label class="row"><span>며칠 전부터 보일까요</span><input class="num w60" data-t="lead" inputmode="numeric" value="' + (Number(T.lead) || 7) + '"><small class="muted">기한이 이만큼 남았을 때부터 "다가오는 할 일"에 나와요</small></label>' +
      '<div class="row"><span>저절로 넣을 일정</span><div class="ct-ins">' + Object.keys(TD.KINDS).filter(k => k !== "mine").map(k => '<label class="check"><input type="checkbox" data-kind="' + k + '" ' + (T.kinds[k] !== false ? "checked" : "") + "> " + TD.KINDS[k] + "</label>").join("") + "</div></div>" +
      '<label class="row"><span>급여 주는 날</span><div class="ct-pair"><span>매월</span><input class="num w60" data-t="payDay" inputmode="numeric" value="' + (TD.payDayNum() || "") + '"><span>일</span></div><small class="muted">비워 두면 급여일 알림을 넣지 않아요</small></label>' +
      '<label class="row check"><input type="checkbox" data-t="half" ' + (T.half ? "checked" : "") + '> <span>원천세를 반기(1월·7월)에 한 번에 내요 <small class="muted">(세무서에 반기납부를 신청한 가게)</small></span></label>' +
      '<label class="row check"><input type="checkbox" data-t="food" ' + (T.food ? "checked" : "") + '> <span>음식점·식품을 파는 가게예요 <small class="muted">(보건증·위생교육 알림)</small></span></label>' +
      '<label class="row"><span>위생교육 받은 날</span><input type="date" data-t="eduDate" value="' + esc(T.eduDate || "") + '"><small class="muted">사장님이 마지막으로 위생교육을 받은 날</small></label>' +
      '<label class="row"><span>사장님 보건증 검사일</span><input type="date" data-t="ownerHealth" value="' + esc(T.ownerHealth || "") + '"><small class="muted">사장님도 음식을 만들면 보건증이 있어야 해요</small></label>' +
      '<label class="row check"><input type="checkbox" data-t="notify" ' + (T.notify ? "checked" : "") + (notifyOk ? "" : " disabled") + '> <span>컴퓨터 알림도 받기 <small class="muted">' + (notifyOk ? "(이 화면을 열 때 하루 한 번, 오늘까지 할 일을 컴퓨터 알림으로 보여 줘요)" : "(이 브라우저에서는 쓸 수 없어요)") + "</small></span></label>" +
      '<label class="row"><span>쉬는 날 (공휴일)</span><textarea data-t="holidays" rows="4">' + esc((T.holidays || []).join("\n")) + '</textarea><small class="muted">한 줄에 하나씩 (예: 2027-05-05). 신고 기한이 쉬는 날이면 다음 날로 미뤄져요. 새해가 되면 그해 공휴일을 넣어 주세요.</small></label>' +
      "</div>" +
      (off.length ? '<div class="info-box small">근로자 항목에서 <b>' + off.map(id => F(id).label).join(", ") + '</b> 칸이 꺼져 있어요. 켜 두면 근로자마다 4대보험 신고·보건증 기한을 저절로 알려 드려요. <button class="btn small" data-fields-on>이 칸들 켜기</button></div>' : "");
    const m = App.modal({ title: "할 일 알림 설정", body, buttons: [{ label: "취소" }, { label: "저장", primary: true, async onClick(mm) {
      const g = k => mm.body.querySelector('[data-t="' + k + '"]');
      T.lead = Math.max(0, Math.min(60, App.toNum(g("lead").value) || 7));
      mm.body.querySelectorAll("[data-kind]").forEach(c => T.kinds[c.getAttribute("data-kind")] = c.checked);
      const pd = App.toNum(g("payDay").value); S.work.payDay = pd >= 1 && pd <= 31 ? "매월 " + pd + "일" : "";
      T.half = g("half").checked; T.food = g("food").checked;
      T.eduDate = App.normDate(g("eduDate").value) || ""; T.ownerHealth = App.normDate(g("ownerHealth").value) || "";
      T.holidays = g("holidays").value.split(/[\s,]+/).map(x => App.normDate(x)).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).sort();
      const wantNotify = g("notify").checked;
      if (wantNotify && notifyOk && Notification.permission !== "granted") {
        try { const p = await Notification.requestPermission(); if (p !== "granted") App.toast("브라우저에서 알림을 허락하지 않았어요. 주소창 왼쪽 자물쇠 모양을 눌러 '알림'을 허용해 주세요.", 5000); } catch (e) { /* 무시 */ }
      }
      T.notify = wantNotify;
      DB.saveSettings(); mm.close(); App.toast("저장했어요."); after(); if (App.drawMenu) App.drawMenu();
    } }] });
    m.body.addEventListener("click", e => {
      if (!e.target.closest("[data-fields-on]")) return;
      off.forEach(id => F(id).on = true); DB.saveSettings();
      e.target.closest(".info-box").innerHTML = "켰어요. 근로자 등록에서 근로자를 눌러 날짜를 적어 주세요.";
    });
  }

  // 일정 목록 클릭 처리 (홈과 할 일 달력이 같이 쓴다). evs: 열쇠 → 일정
  function wire(el, getEvents, after) {
    el.addEventListener("change", e => {
      const cb = e.target.closest("[data-done]"); if (!cb) return;
      const ev = getEvents()[cb.closest("[data-key]").getAttribute("data-key")];
      if (ev) toggle(ev, cb.checked, after);
    });
    el.addEventListener("click", e => {
      const o = e.target.closest("[data-open]"); if (!o) return;
      const ev = getEvents()[o.closest("[data-key]").getAttribute("data-key")];
      if (ev) detail(ev, after);
    });
  }
  App.TodoUI = { listHtml, wire, detail, toggle, editMine, settings };

  // ───── 화면 ─────
  App.screen("home/todo", function (el) {
    let map = {};
    function draw() {
      const today = App.today(), ym = st.ym, first = ym + "-01", last = ym + "-" + App.pad2(App.monthDays(ym));
      const S = DB.settings(), ws = S.work.weekStart === 0 ? 0 : 1;
      const lead0 = App.weekStartOf(first, ws), end = App.addDays(App.weekStartOf(last, ws), 6);
      const evs = TD.events(lead0, end).filter(e => !st.kind || e.kind === st.kind);
      const up = TD.upcoming(today).filter(e => !st.kind || e.kind === st.kind);
      map = {}; evs.concat(up).forEach(e => map[e.key] = e);
      const byDay = {}; evs.forEach(e => (byDay[e.date] || (byDay[e.date] = [])).push(e));
      const heads = ws === 0 ? ["일", "월", "화", "수", "목", "금", "토"] : ["월", "화", "수", "목", "금", "토", "일"];
      let cells = "";
      for (let d = lead0; d <= end; d = App.addDays(d, 1)) {
        const list = byDay[d] || [], w = App.dow(d), off = TD.isOff(d) && w !== 0 && w !== 6;
        cells += '<div class="cal-cell todo-cell' + (d.slice(0, 7) !== ym ? " off" : "") + (d === today ? " today" : "") + '" data-date="' + d + '"><div class="cal-d"><b class="' + (w === 0 || off ? "sun" : w === 6 ? "sat" : "") + '">' + (+d.slice(8)) + "</b>" + (off ? '<small class="muted">쉬는 날</small>' : "") + "</div>" +
          list.slice(0, 3).map(e => '<div class="ev-chip k-' + e.kind + (e.done ? " done" : "") + '" data-key="' + esc(e.key) + '" title="' + esc(e.title) + '">' + esc(e.title) + "</div>").join("") +
          (list.length > 3 ? '<div class="ev-more">+' + (list.length - 3) + "개 더</div>" : "") + "</div>";
      }
      const late = up.filter(e => e.date < today).length;
      el.innerHTML =
        '<div class="toolbar"><div class="month-nav"><button class="btn icon" data-m="-1" title="지난달"><i data-ic=left></i></button><b>' + App.monthLabel(ym) + '</b><button class="btn icon" data-m="1" title="다음 달"><i data-ic=right></i></button><button class="btn small" data-m="0">오늘</button></div>' +
        '<select data-kindsel title="종류로 걸러 보기"><option value="">모든 종류</option>' + Object.keys(TD.KINDS).map(k => '<option value="' + k + '"' + (st.kind === k ? " selected" : "") + ">" + TD.KINDS[k] + "</option>").join("") + "</select>" +
        '<span class="grow"></span><button class="btn" data-set><i data-ic=gear></i> 알림 설정</button><button class="btn primary" data-add><i data-ic=plus></i> 일정 넣기</button></div>' +
        '<div class="todo-layout"><div class="cal todo-cal"><div class="cal-head">' + heads.map((h, i) => '<div class="' + ((ws === 0 && i === 0) || (ws === 1 && i === 6) ? "sun" : (ws === 0 && i === 6) || (ws === 1 && i === 5) ? "sat" : "") + '">' + h + "</div>").join("") + '</div><div class="cal-body">' + cells + "</div></div>" +
        '<div class="todo-side"><div class="card"><h2>다가오는 할 일 ' + (up.length ? '<span class="tag' + (late ? " warn" : " blue") + '">' + up.length + "개" + (late ? " · 지남 " + late : "") + "</span>" : "") + "</h2>" +
          listHtml(up, today, "앞으로 " + (Number(S.todo.lead) || 7) + "일 안에 할 일이 없어요.") + "</div>" +
          '<div class="card todo-help"><h2>저절로 들어가는 일정</h2><p class="small muted">세금 신고 기한, 4대보험 신고, 근로계약서, 보건증·위생교육, 급여일, 외상·매달 나가는 돈을 가게 자료를 보고 저절로 넣어요. 기한이 토요일·일요일·공휴일이면 다음 날로 미뤄서 보여 줘요. 날짜를 눌러 사장님 일정도 넣을 수 있어요.</p>' +
          '<div class="ev-legend">' + Object.keys(TD.KINDS).map(k => '<span class="ev-k k-' + k + '">' + App.icon(KIND_IC[k]) + TD.KINDS[k] + "</span>").join("") + "</div>" +
          '<p class="small muted">세금·4대보험 기한은 알아보기 쉽게 정리한 것이에요. 가게마다 다를 수 있으니 처음에는 세무사와 함께 확인하세요.</p></div>' +
          gaps() + "</div></div>";
    }
    // 알림이 제대로 나오려면 채워야 하는 정보
    function gaps() {
      const T = DB.settings().todo, act = DB.workers().filter(w => w.active !== false), F = id => DB.field(id) || {};
      const out = [];
      if (T.food) { const no = act.filter(w => !App.normDate(w.healthDate)); if (no.length) out.push("보건증 검사일이 없는 사람: <b>" + no.map(w => esc(w.name)).join(", ") + "</b>" + (F("healthDate").on ? "" : " (근로자 항목에서 '보건증 검사일' 칸을 켜 주세요)")); }
      if (T.food && !T.eduDate) out.push("알림 설정에 사장님이 <b>위생교육 받은 날</b>을 적어 주세요.");
      const reg = act.filter(w => w.type !== "daily" && w.type !== "free" && !App.normDate(w.startDate));
      if (reg.length) out.push("처음 일한 날이 없는 직원: <b>" + reg.map(w => esc(w.name)).join(", ") + "</b> (4대보험 가입 신고 날짜를 알려면 필요해요)");
      return out.length ? '<div class="card"><h2>채우면 더 정확해져요</h2><ul class="steps small">' + out.map(x => "<li>" + x + "</li>").join("") + '</ul><div class="toolbar"><a class="btn small" href="#pay/workers">근로자 등록으로</a><button class="btn small" data-set>알림 설정</button></div></div>' : "";
    }
    el.onclick = e => {
      const m = e.target.closest("[data-m]");
      if (m) { const n = +m.getAttribute("data-m"); st.ym = n ? App.addMonths(st.ym, n) : App.thisMonth(); draw(); return; }
      if (e.target.closest("[data-add]")) { editMine(null, null, draw); return; }
      if (e.target.closest("[data-set]")) { settings(draw); return; }
      const chip = e.target.closest(".ev-chip");
      if (chip) { const ev = map[chip.getAttribute("data-key")]; if (ev) detail(ev, draw); return; }
      const cell = e.target.closest(".todo-cell");
      if (cell && !e.target.closest(".ev-list")) {
        const d = cell.getAttribute("data-date"), list = TD.events(d, d).filter(x => !st.kind || x.kind === st.kind);
        list.forEach(x => map[x.key] = x);
        const mm = App.modal({ title: App.dateLabel(d), body: listHtml(list, App.today(), "이날은 할 일이 없어요."), buttons: [{ label: "닫기" }, { label: "이날 일정 넣기", primary: true, onClick(x) { x.close(); editMine(null, d, draw); } }] });
        wire(mm.body, () => map, () => { mm.close(); draw(); });
      }
    };
    el.onchange = e => { if (e.target.matches("[data-kindsel]")) { st.kind = e.target.value; draw(); } };
    wire(el, () => map, draw);
    draw();
  });
})();
