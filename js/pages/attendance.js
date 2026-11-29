// 근무 기록: 출역표(엑셀 같은 월 표), 달력, 전표 입력, 엑셀 올리기, 기록 목록
(function () {
  const DB = App.DB, Calc = App.Calc, esc = App.esc;
  const st = { ym: App.thisMonth(), mode: null, quick: "", calWorker: "", onlyWorked: false, slip: null, dept: "" };

  const feat = () => DB.settings().features;
  const recsOf = (wid, date) => DB.records().filter(r => r.wid === wid && r.date === date);
  function monthIndex(ym) {
    const idx = {};
    DB.recordsBetween(ym + "-01", ym + "-31").forEach(r => { const k = r.wid + "|" + r.date; (idx[k] || (idx[k] = [])).push(r); });
    return idx;
  }
  function monthWorkers(ym, idx) {
    const has = {}; Object.keys(idx).forEach(k => has[k.split("|")[0]] = 1);
    return DB.workers().filter(w => (has[w.id] || (w.active !== false && !st.onlyWorked)) && DB.inDept(w, st.dept));
  }
  // 부서 고르기 칸 (부서가 하나도 없으면 안 보인다). 모든 탭이 같은 값을 쓴다
  function deptSelect() {
    if (!DB.depts().length) { st.dept = ""; return ""; }
    if (st.dept && st.dept !== "-" && !DB.dept(st.dept)) st.dept = "";
    return '<select data-dept title="부서로 걸러 보기">' + App.Workers.deptOptions(st.dept, false, "모든 부서") + '<option value="-"' + (st.dept === "-" ? " selected" : "") + ">부서 없는 사람</option></select>";
  }
  function deptChanged(e, redraw) {
    if (!e.target.matches("[data-dept]")) return false;
    st.dept = e.target.value; redraw(); return true;
  }
  const inDeptId = wid => { const w = DB.worker(wid); return !!w && DB.inDept(w, st.dept); };
  // 칸 하나 값 넣기. v 가 null/0 이면 지운다. 같은 날 기록이 여러 개면 false
  function setCell(wid, date, field, v) {
    const list = recsOf(wid, date);
    if (list.length > 1) return false;
    let r = list[0];
    if (!v) {
      if (!r) return true;
      delete r[field];
      if (DB.isEmptyRecord(r)) DB.removeRecords([r.id]); else DB.saveRecords();
      return true;
    }
    if (!r) r = DB.addRecord({ date, wid });
    r[field] = v; DB.saveRecords();
    return true;
  }
  function siteList(id) { return '<datalist id="' + id + '">' + DB.sites().map(s => '<option value="' + esc(s) + '">').join("") + "</datalist>"; }
  function monthNav() {
    return '<div class="month-nav"><button class="btn icon" data-m="-1">◀</button><b>' + App.monthLabel(st.ym) + '</b><button class="btn icon" data-m="1">▶</button><button class="btn small" data-m="0">이번 달</button></div>';
  }
  function navClick(e, redraw) {
    const b = e.target.closest("[data-m]"); if (!b) return false;
    const n = +b.getAttribute("data-m");
    st.ym = n === 0 ? App.thisMonth() : App.addMonths(st.ym, n);
    redraw(); return true;
  }

  // ───── 한 사람·하루 자세히 (장소, 메모, 그날 단가, 여러 건) ─────
  function dayDetail(w, date, onDone) {
    const F = feat();
    let rows = recsOf(w.id, date).map(r => Object.assign({}, r));
    if (!rows.length) rows = [{}];
    const body = document.createElement("div");
    function draw() {
      body.innerHTML = '<p class="muted">' + esc(w.name) + " · " + App.dateLabel(date) + " · " + DB.payTypeName(w.payType) + " " + App.won(w.rate) + "</p>" +
        '<div class="table-wrap"><table class="tbl form-tbl"><thead><tr><th>일수</th><th>시간</th>' + (F.rate ? "<th>그날 단가</th>" : "") + (F.site ? "<th>근무 장소</th>" : "") + (F.memo ? "<th>메모</th>" : "") + "<th></th></tr></thead><tbody>" +
        rows.map((r, i) => '<tr data-i="' + i + '">' +
          '<td><input class="num w60" data-k="days" inputmode="decimal" value="' + (r.days || "") + '"></td>' +
          '<td><input class="num w60" data-k="hours" inputmode="decimal" value="' + (r.hours || "") + '"></td>' +
          (F.rate ? '<td><input class="num w100" data-k="rate" inputmode="numeric" placeholder="' + App.num(w.rate) + '" value="' + (r.rate !== undefined ? r.rate : "") + '"></td>' : "") +
          (F.site ? '<td><input data-k="site" list="dd-sites" value="' + esc(r.site || "") + '"></td>' : "") +
          (F.memo ? '<td><input data-k="memo" value="' + esc(r.memo || "") + '"></td>' : "") +
          '<td><button class="btn icon" data-del title="이 줄 지우기">✕</button></td></tr>').join("") +
        "</tbody></table></div>" + siteList("dd-sites") +
        '<button class="btn small" data-add>+ 같은 날 한 줄 더 (다른 장소에서도 일한 경우)</button>';
    }
    function read() {
      body.querySelectorAll("tr[data-i]").forEach(tr => {
        const r = rows[+tr.getAttribute("data-i")];
        tr.querySelectorAll("[data-k]").forEach(inp => { r[inp.getAttribute("data-k")] = inp.value; });
      });
    }
    body.addEventListener("click", e => {
      if (e.target.closest("[data-add]")) { read(); rows.push({}); draw(); }
      const d = e.target.closest("[data-del]");
      if (d) { read(); rows.splice(+d.closest("tr").getAttribute("data-i"), 1); if (!rows.length) rows = [{}]; draw(); }
    });
    draw();
    const m = App.modal({
      title: "근무 자세히", body, wide: true, buttons: [{ label: "취소" }, {
        label: "저장", primary: true, onClick(mm) {
          read();
          DB.removeRecords(recsOf(w.id, date).map(r => r.id));
          rows.forEach(r => {
            const c = DB.cleanRecord({ date, wid: w.id, days: r.days, hours: r.hours, rate: r.rate, site: r.site, memo: r.memo, slip: r.slip });
            if (!c.slip) delete c.slip;
            if (!DB.isEmptyRecord(c)) DB.addRecord(c);
          });
          DB.saveRecords(); mm.close(); if (onDone) onDone();
        }
      }]
    });
    body.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT") m.el.querySelector(".btn.primary").click(); });
  }

  // ───── 하루 치를 여러 사람 한꺼번에 ─────
  function dayEntry(date, onDone, deptId) {
    const F = feat(), S = DB.settings();
    const ws = DB.workers().filter(w => (w.active !== false || recsOf(w.id, date).length) && DB.inDept(w, deptId || ""));
    if (!ws.length) { App.toast(deptId ? "이 부서에는 근로자가 없어요." : "먼저 근로자를 등록해 주세요."); return; }
    const body = document.createElement("div");
    body.innerHTML =
      '<div class="toolbar"><button class="btn small" data-all="1">모두 1일</button><button class="btn small" data-all="0">모두 비우기</button>' +
      (F.site ? '<input data-common list="de-sites" placeholder="근무 장소 (모두 같으면 여기에)" style="max-width:220px"><button class="btn small" data-apply>장소 모두 넣기</button>' : "") + "</div>" +
      '<div class="table-wrap" style="max-height:55vh"><table class="tbl form-tbl"><thead><tr><th>이름</th><th>일수</th><th>시간</th>' + (F.site ? "<th>근무 장소</th>" : "") + (F.memo ? "<th>메모</th>" : "") + "</tr></thead><tbody>" +
      ws.map(w => {
        const rs = recsOf(w.id, date), r = rs[0] || {};
        if (rs.length > 1) return '<tr><td>' + esc(w.name) + '</td><td colspan="4" class="muted">기록이 ' + rs.length + "건 있어요. 출역표에서 '선택한 칸 자세히'로 고쳐 주세요.</td></tr>";
        return '<tr data-w="' + w.id + '"><td>' + esc(w.name) + ' <small class="muted">' + DB.payTypeName(w.payType) + "</small></td>" +
          '<td><input class="num w60" data-k="days" inputmode="decimal" value="' + (r.days || "") + '"></td>' +
          '<td><input class="num w60" data-k="hours" inputmode="decimal" value="' + (r.hours || "") + '"></td>' +
          (F.site ? '<td><input data-k="site" list="de-sites" value="' + esc(r.site || "") + '"></td>' : "") +
          (F.memo ? '<td><input data-k="memo" value="' + esc(r.memo || "") + '"></td>' : "") + "</tr>";
      }).join("") + "</tbody></table></div>" + siteList("de-sites") +
      '<p class="muted small">일급인 사람은 일수만, 시급인 사람은 시간만 적어도 돼요. 하루 기본 ' + S.work.dayHours + "시간으로 계산해요.</p>";
    body.addEventListener("click", e => {
      const a = e.target.closest("[data-all]");
      if (a) body.querySelectorAll("tr[data-w]").forEach(tr => {
        const w = DB.worker(tr.getAttribute("data-w")), on = a.getAttribute("data-all") === "1";
        tr.querySelector('[data-k="days"]').value = on && w.payType !== "hourly" ? 1 : "";
        tr.querySelector('[data-k="hours"]').value = on && w.payType === "hourly" ? S.work.dayHours : "";
      });
      if (e.target.closest("[data-apply]")) {
        const v = body.querySelector("[data-common]").value;
        body.querySelectorAll('tr[data-w] [data-k="site"]').forEach(i => { const tr = i.closest("tr"); if (tr.querySelector('[data-k="days"]').value || tr.querySelector('[data-k="hours"]').value) i.value = v; });
      }
    });
    App.modal({
      title: App.dateLabel(date) + " 근무 입력" + (deptId && deptId !== "-" ? " · " + DB.deptLabel(deptId) : deptId === "-" ? " · 부서 없는 사람" : ""), body, wide: true, buttons: [{ label: "취소" }, {
        label: "저장", primary: true, onClick(m) {
          body.querySelectorAll("tr[data-w]").forEach(tr => {
            const wid = tr.getAttribute("data-w"), get = k => { const i = tr.querySelector('[data-k="' + k + '"]'); return i ? i.value : undefined; };
            const old = recsOf(wid, date)[0];
            const c = DB.cleanRecord(Object.assign({}, old || { date, wid }, { days: get("days"), hours: get("hours") }, F.site ? { site: get("site") } : {}, F.memo ? { memo: get("memo") } : {}));
            if (old) DB.removeRecords([old.id]);
            if (!DB.isEmptyRecord(c)) { delete c.id; DB.addRecord(c); }
          });
          DB.saveRecords(); m.close(); App.toast("저장했어요."); if (onDone) onDone();
        }
      }]
    });
  }

  // ───── 1. 출역표 ─────
  function gridTab(el) {
    const S = DB.settings();
    if (!st.mode) st.mode = S.work.inputMode || "days";
    let last = null; // 마지막으로 고른 칸
    function draw() {
      const ym = st.ym, n = App.monthDays(ym), idx = monthIndex(ym), ws = monthWorkers(ym, idx);
      const field = st.mode, quick = st.mode === "days" ? (S.work.quick || [1, 0.5, 1.5]) : [S.work.dayHours, S.work.dayHours / 2];
      const today = App.today();
      let head = '<tr><th class="sticky-col">이름</th>';
      for (let d = 1; d <= n; d++) {
        const date = ym + "-" + App.pad2(d), wd = App.dow(date);
        head += '<th class="day' + (wd === 0 ? " sun" : wd === 6 ? " sat" : "") + (date === today ? " today" : "") + '" data-day="' + date + '" title="이 날 한꺼번에 입력">' + d + "<small>" + App.DOW[wd] + "</small></th>";
      }
      head += "<th>일한 날</th><th>일수 합</th><th>시간 합</th><th>금액</th></tr>";
      const body = ws.map(w => {
        const dc = w.dept && DB.dept(w.dept) ? '<small class="muted" title="' + esc(DB.deptLabel(w.dept)) + '">' + esc(DB.dept(w.dept).code) + "</small> " : "";
        let tr = '<tr data-w="' + w.id + '"><td class="sticky-col name"><span>' + dc + esc(w.name) + '</span><button class="btn icon mini" data-rowmenu title="줄 메뉴">⋯</button></td>';
        for (let d = 1; d <= n; d++) {
          const date = ym + "-" + App.pad2(d), wd = App.dow(date), rs = idx[w.id + "|" + date] || [];
          const v = rs.reduce((s, r) => s + (Number(r[field]) || 0), 0);
          const note = rs.some(r => r.site || r.memo || r.rate !== undefined);
          const other = !v && rs.length; // 다른 쪽(일수/시간)에만 값이 있음
          tr += '<td class="cell' + (wd === 0 ? " sun" : wd === 6 ? " sat" : "") + (note ? " note" : "") + (rs.length > 1 ? " multi" : "") + '"><input data-d="' + date + '" inputmode="decimal" value="' + (v ? App.dec(v) : "") + '"' + (other ? ' placeholder="·"' : "") + (rs.length > 1 ? " readonly" : "") + "></td>";
        }
        return tr + '<td class="tot" data-t="wd"></td><td class="tot" data-t="days"></td><td class="tot" data-t="hours"></td><td class="tot r" data-t="amt"></td></tr>';
      }).join("");
      el.innerHTML =
        '<div class="toolbar">' + monthNav() +
          '<div class="seg"><button data-mode="days" class="' + (st.mode === "days" ? "on" : "") + '">일수로 적기</button><button data-mode="hours" class="' + (st.mode === "hours" ? "on" : "") + '">시간으로 적기</button></div>' +
          '<span class="grow"></span>' +
          '<button class="btn" data-detail>📝 선택한 칸 자세히</button>' +
          '<button class="btn" data-xlsx>엑셀로 내려받기</button>' +
        "</div>" +
        '<div class="toolbar"><span class="muted">한 번 눌러 넣기:</span><div class="seg">' +
          '<button data-quick="" class="' + (st.quick === "" ? "on" : "") + '">끄기(직접 적기)</button>' +
          quick.map(q => '<button data-quick="' + q + '" class="' + (String(st.quick) === String(q) ? "on" : "") + '">' + App.dec(q) + "</button>").join("") + "</div>" +
          '<label class="check"><input type="checkbox" data-only ' + (st.onlyWorked ? "checked" : "") + "> 이 달에 일한 사람만</label>" + deptSelect() +
        "</div>" +
        (ws.length ? '<div class="table-wrap grid-wrap"><table class="grid"><thead>' + head + "</thead><tbody>" + body + '</tbody><tfoot><tr><td class="sticky-col">합계</td>' + Array.from({ length: n }, (_, i) => '<td class="tot" data-c="' + ym + "-" + App.pad2(i + 1) + '"></td>').join("") + '<td></td><td class="tot" data-g="days"></td><td class="tot" data-g="hours"></td><td class="tot r" data-g="amt"></td></tr></tfoot></table></div>'
          : '<p class="empty">표에 보여줄 근로자가 없어요. <a href="#workers">근로자 관리</a>에서 먼저 등록해 주세요.</p>') +
        '<p class="muted small">칸에 숫자를 적으면 바로 저장돼요. 화살표 키로 옆 칸으로 움직여요. 날짜(맨 윗줄)를 누르면 그날 치를 한꺼번에 적을 수 있어요. 점(●)이 있는 칸은 장소나 메모가 있는 칸이에요.</p>';
      totals();
    }
    function totals() {
      const ym = st.ym, recs = DB.recordsBetween(ym + "-01", ym + "-31"), byW = {}, byD = {};
      recs.filter(r => inDeptId(r.wid)).forEach(r => { (byW[r.wid] || (byW[r.wid] = [])).push(r); byD[r.date] = (byD[r.date] || 0) + (Number(r[st.mode]) || 0); });
      let gd = 0, gh = 0, ga = 0;
      el.querySelectorAll("tbody tr[data-w]").forEach(tr => {
        const w = DB.worker(tr.getAttribute("data-w")), b = Calc.basic(w, byW[w.id] || [], DB.settings());
        tr.querySelector('[data-t="wd"]').textContent = b.workDays || "";
        tr.querySelector('[data-t="days"]').textContent = b.sumDays ? App.dec(b.sumDays) : "";
        tr.querySelector('[data-t="hours"]').textContent = b.sumHours ? App.dec(b.sumHours) : "";
        tr.querySelector('[data-t="amt"]').textContent = b.amount ? App.num(b.amount) : "";
        gd += b.sumDays; gh += b.sumHours; ga += b.amount;
      });
      el.querySelectorAll("tfoot [data-c]").forEach(td => { const v = byD[td.getAttribute("data-c")]; td.textContent = v ? App.dec(v) : ""; });
      const g = k => el.querySelector('tfoot [data-g="' + k + '"]');
      if (g("days")) { g("days").textContent = App.dec(gd); g("hours").textContent = App.dec(gh); g("amt").textContent = App.num(ga); }
    }
    function commit(inp) {
      const wid = inp.closest("tr").getAttribute("data-w"), date = inp.getAttribute("data-d");
      const v = App.toNum(inp.value);
      if (inp.value.trim() !== "" && (v === null || v < 0)) { App.toast("숫자만 적어 주세요. (예: 1, 0.5)"); inp.value = ""; }
      if (!setCell(wid, date, st.mode, v)) { App.toast("이 날은 기록이 여러 건이에요. '선택한 칸 자세히'로 고쳐 주세요."); draw(); return; }
      inp.value = v ? App.dec(v) : "";
      const rs = recsOf(wid, date);
      inp.parentNode.classList.toggle("note", rs.some(r => r.site || r.memo || r.rate !== undefined));
      inp.placeholder = !v && rs.length ? "·" : "";
      totals();
    }
    function openDetail(inp) {
      if (!inp) { App.toast("먼저 표에서 칸을 하나 눌러 주세요."); return; }
      dayDetail(DB.worker(inp.closest("tr").getAttribute("data-w")), inp.getAttribute("data-d"), draw);
    }
    el.onclick = e => {
      const t = e.target;
      if (navClick(e, draw)) return;
      const md = t.closest("[data-mode]"); if (md) { st.mode = md.getAttribute("data-mode"); st.quick = ""; draw(); return; }
      const qk = t.closest("[data-quick]"); if (qk) { st.quick = qk.getAttribute("data-quick"); draw(); return; }
      if (t.closest("[data-detail]")) { openDetail(last && document.body.contains(last) ? last : null); return; }
      if (t.closest("[data-xlsx]")) { exportGrid(); return; }
      const day = t.closest("th[data-day]"); if (day) { dayEntry(day.getAttribute("data-day"), draw, st.dept); return; }
      if (t.closest("[data-rowmenu]")) { rowMenu(DB.worker(t.closest("tr").getAttribute("data-w"))); return; }
      const inp = t.closest("td.cell input");
      if (inp) {
        last = inp;
        if (st.quick !== "" && !inp.readOnly) { // 한 번 눌러 넣기
          const q = Number(st.quick);
          inp.value = App.toNum(inp.value) === q ? "" : q;
          commit(inp);
        } else if (inp.readOnly) openDetail(inp);
      }
    };
    el.onchange = e => {
      if (e.target.matches("td.cell input")) commit(e.target);
      if (e.target.matches("[data-only]")) { st.onlyWorked = e.target.checked; draw(); }
      deptChanged(e, draw);
    };
    el.ondblclick = e => { const inp = e.target.closest("td.cell input"); if (inp) openDetail(inp); };
    el.addEventListener("focusin", e => { if (e.target.matches("td.cell input")) { last = e.target; if (st.quick === "") e.target.select(); } });
    el.onkeydown = e => {
      const inp = e.target; if (!inp.matches || !inp.matches("td.cell input")) return;
      const td = inp.parentNode, tr = td.parentNode, ci = Array.prototype.indexOf.call(tr.children, td);
      let to = null;
      if (e.key === "ArrowRight") to = td.nextElementSibling;
      else if (e.key === "ArrowLeft") to = td.previousElementSibling;
      else if (e.key === "ArrowDown" || e.key === "Enter") to = tr.nextElementSibling && tr.nextElementSibling.children[ci];
      else if (e.key === "ArrowUp") to = tr.previousElementSibling && tr.previousElementSibling.children[ci];
      else if (e.key === "F2") { e.preventDefault(); openDetail(inp); return; }
      else return;
      const ni = to && to.querySelector("input");
      if (ni) { e.preventDefault(); ni.focus(); }
    };
    function rowMenu(w) {
      const ym = st.ym, isH = st.mode === "hours", def = isH ? S.work.dayHours : 1;
      const body = '<p><b>' + esc(w.name) + "</b> · " + App.monthLabel(ym) + '</p><div class="form">' +
        '<label class="row"><span>빈 평일(월~금)에 넣을 ' + (isH ? "시간" : "일수") + '</span><input class="num" data-v value="' + def + '"></label></div>';
      App.modal({
        title: "한 줄 한꺼번에", body, buttons: [
          { label: "이 달 기록 모두 지우기", danger: true, left: true, onClick(m) {
            App.ask(w.name + " 님의 " + App.monthLabel(ym) + " 기록을 모두 지울까요?", "지우기", true).then(ok => {
              if (!ok) return;
              DB.removeRecords(DB.recordsBetween(ym + "-01", ym + "-31").filter(r => r.wid === w.id).map(r => r.id));
              m.close(); draw();
            });
          } },
          { label: "취소" },
          { label: "평일 채우기", primary: true, onClick(m) {
            const v = App.toNum(m.body.querySelector("[data-v]").value);
            if (!v) { App.toast("숫자를 적어 주세요."); return; }
            for (let d = 1; d <= App.monthDays(ym); d++) {
              const date = ym + "-" + App.pad2(d), wd = App.dow(date);
              if (wd === 0 || wd === 6 || recsOf(w.id, date).length) continue;
              const r = { date, wid: w.id }; r[st.mode] = v; DB.addRecord(r);
            }
            DB.saveRecords(); m.close(); draw();
          } }
        ]
      });
    }
    function exportGrid() {
      const ym = st.ym, n = App.monthDays(ym), idx = monthIndex(ym), ws = monthWorkers(ym, idx);
      const head = ["부서", "이름"]; for (let d = 1; d <= n; d++) head.push(d + "일");
      head.push("일한 날", "일수 합", "시간 합", "금액");
      const rows = [head];
      ws.forEach(w => {
        const row = [DB.deptLabel(w.dept), w.name], all = [];
        for (let d = 1; d <= n; d++) {
          const rs = idx[w.id + "|" + ym + "-" + App.pad2(d)] || []; rs.forEach(r => all.push(r));
          const v = rs.reduce((s, r) => s + (Number(r[st.mode]) || 0), 0);
          row.push(v || "");
        }
        const b = Calc.basic(w, all, DB.settings());
        row.push(b.workDays, b.sumDays, b.sumHours, b.amount); rows.push(row);
      });
      App.Xlsx.save("출역표_" + ym + "_" + (st.mode === "days" ? "일수" : "시간") + ".xlsx", [{ name: ym, rows, widths: [14, 12].concat(Array(n).fill(5)) }]);
    }
    draw();
  }

  // ───── 2. 달력 ─────
  function calTab(el) {
    const S = DB.settings();
    function draw() {
      const ym = st.ym, n = App.monthDays(ym), ws = S.work.weekStart ? 1 : 0;
      const w = st.calWorker ? DB.worker(st.calWorker) : null;
      if (st.calWorker && !w) st.calWorker = "";
      const recs = DB.recordsBetween(ym + "-01", ym + "-31");
      const byD = {}; recs.forEach(r => { if (w ? r.wid === w.id : inDeptId(r.wid)) (byD[r.date] || (byD[r.date] = [])).push(r); });
      const lead = (App.dow(ym + "-01") - ws + 7) % 7, today = App.today();
      let cells = "";
      for (let i = 0; i < lead; i++) cells += '<div class="cal-cell off"></div>';
      for (let d = 1; d <= n; d++) {
        const date = ym + "-" + App.pad2(d), wd = App.dow(date), rs = byD[date] || [];
        let inner;
        if (w) {
          const days = rs.reduce((s, r) => s + (Number(r.days) || 0), 0), hours = rs.reduce((s, r) => s + (Number(r.hours) || 0), 0);
          const site = rs.map(r => r.site).filter(Boolean).join(", "), memo = rs.map(r => r.memo).filter(Boolean).join(" / ");
          inner = '<div class="cal-in"><label>일<input data-k="days" inputmode="decimal" value="' + (days ? App.dec(days) : "") + '"' + (rs.length > 1 ? " readonly" : "") + '></label><label>시간<input data-k="hours" inputmode="decimal" value="' + (hours ? App.dec(hours) : "") + '"' + (rs.length > 1 ? " readonly" : "") + "></label></div>" +
            (site || memo ? '<div class="cal-note" title="' + esc(memo) + '">' + esc(site) + (memo ? " 📝" : "") + "</div>" : "");
        } else {
          const people = {}; rs.forEach(r => people[r.wid] = 1);
          const names = Object.keys(people).map(id => (DB.worker(id) || {}).name || "?");
          const days = rs.reduce((s, r) => s + (Number(r.days) || 0), 0), hours = rs.reduce((s, r) => s + (Number(r.hours) || 0), 0);
          inner = names.length ? '<div class="cal-sum"><b>' + names.length + "명</b>" + (days ? " · " + App.dec(days) + "일" : "") + (hours ? " · " + App.dec(hours) + "시간" : "") + '</div><div class="cal-names">' + esc(names.slice(0, 4).join(", ")) + (names.length > 4 ? " 외 " + (names.length - 4) + "명" : "") + "</div>" : "";
        }
        cells += '<div class="cal-cell' + (wd === 0 ? " sun" : wd === 6 ? " sat" : "") + (date === today ? " today" : "") + (rs.length ? " has" : "") + '" data-date="' + date + '"><div class="cal-d"><b>' + d + '</b><button class="btn icon mini" data-open title="자세히">✎</button></div>' + inner + "</div>";
      }
      const order = []; for (let i = 0; i < 7; i++) order.push((ws + i) % 7);
      let sum = "";
      if (w) {
        const b = Calc.basic(w, recs.filter(r => r.wid === w.id), S);
        sum = '<p class="sum-line">' + esc(w.name) + " · " + App.monthLabel(ym) + ": 일한 날 <b>" + b.workDays + "일</b> · 일수 합 <b>" + App.dec(b.sumDays) + "</b> · 시간 합 <b>" + App.dec(b.sumHours) + "</b> · 금액 <b>" + App.won(b.amount) + "</b></p>";
      }
      el.innerHTML = '<div class="toolbar">' + monthNav() + deptSelect() +
        '<select data-cw><option value="">모든 근로자 (날짜를 눌러 한꺼번에 입력)</option>' + DB.workers().filter(x => (x.active !== false && DB.inDept(x, st.dept)) || x.id === st.calWorker).map(x => '<option value="' + x.id + '"' + (x.id === st.calWorker ? " selected" : "") + ">" + esc(x.name) + " (달력에 바로 적기)</option>").join("") + "</select></div>" +
        '<div class="cal"><div class="cal-head">' + order.map(i => '<div class="' + (i === 0 ? "sun" : i === 6 ? "sat" : "") + '">' + App.DOW[i] + "</div>").join("") + '</div><div class="cal-body">' + cells + "</div></div>" + sum +
        '<p class="muted small">' + (w ? "칸에 일수나 시간을 적으면 바로 저장돼요. 장소·메모는 ✎ 를 눌러 적어요." : "날짜를 누르면 그날 일한 사람들을 한꺼번에 적을 수 있어요. 위에서 사람을 고르면 달력에 바로 적을 수 있어요.") + "</p>";
    }
    el.onclick = e => {
      if (navClick(e, draw)) return;
      const cell = e.target.closest(".cal-cell[data-date]"); if (!cell) return;
      const date = cell.getAttribute("data-date"), w = st.calWorker && DB.worker(st.calWorker);
      if (w) { if (e.target.closest("[data-open]") || (e.target.matches("input") && e.target.readOnly)) dayDetail(w, date, draw); }
      else dayEntry(date, draw, st.dept);
    };
    el.onchange = e => {
      if (e.target.matches("[data-cw]")) { st.calWorker = e.target.value; draw(); return; }
      if (deptChanged(e, () => { if (st.calWorker && !DB.inDept(DB.worker(st.calWorker) || {}, st.dept)) st.calWorker = ""; draw(); })) return;
      const inp = e.target.closest(".cal-in input"); if (!inp) return;
      const v = App.toNum(inp.value);
      if (inp.value.trim() !== "" && (v === null || v < 0)) App.toast("숫자만 적어 주세요.");
      setCell(st.calWorker, inp.closest(".cal-cell").getAttribute("data-date"), inp.getAttribute("data-k"), v && v > 0 ? v : null);
      draw();
    };
    draw();
  }

  // ───── 3. 전표 입력 ─────
  function slipTab(el) {
    const F = feat(), S = DB.settings();
    const blank = date => ({ date, name: "", days: "", hours: "", rate: "", site: "", memo: "" });
    if (!st.slip) st.slip = { date: App.today(), site: "", lines: [1, 2, 3, 4, 5].map(() => blank(App.today())) };
    const sl = st.slip;
    function amount(l) {
      const w = DB.workerByName(l.name); if (!w) return null;
      const r = DB.cleanRecord({ days: l.days, hours: l.hours, rate: l.rate });
      if (DB.isEmptyRecord(r)) return null;
      return w.payType === "daily" || w.payType === "hourly" ? Calc.recAmount(r, w, S) : null;
    }
    function draw() {
      el.innerHTML =
        '<div class="card slip-head"><label>전표 날짜 <input type="date" data-h="date" value="' + sl.date + '"></label>' +
        (F.site ? '<label>근무 장소(공통) <input data-h="site" list="sl-sites" value="' + esc(sl.site) + '" placeholder="줄마다 비워 두면 이 장소로"></label>' : "") +
        '<span class="grow"></span><button class="btn" data-reset>다시 작성</button><button class="btn primary" data-save>저장 (F8)</button></div>' +
        '<div class="table-wrap"><table class="tbl form-tbl slip-tbl"><thead><tr><th>#</th><th>날짜</th><th>근로자</th><th>일수</th><th>시간</th>' + (F.rate ? "<th>단가</th>" : "") + "<th>금액</th>" + (F.site ? "<th>근무 장소</th>" : "") + (F.memo ? "<th>메모</th>" : "") + "<th></th></tr></thead><tbody>" +
        sl.lines.map((l, i) => { const w = DB.workerByName(l.name), a = amount(l); return '<tr data-i="' + i + '"><td class="muted">' + (i + 1) + "</td>" +
          '<td><input type="date" data-k="date" value="' + l.date + '"></td>' +
          '<td><input data-k="name" list="sl-workers" value="' + esc(l.name) + '" placeholder="이름" class="' + (l.name && !w ? "bad" : "") + '"></td>' +
          '<td><input class="num w60" data-k="days" inputmode="decimal" value="' + esc(l.days) + '"></td>' +
          '<td><input class="num w60" data-k="hours" inputmode="decimal" value="' + esc(l.hours) + '"></td>' +
          (F.rate ? '<td><input class="num w100" data-k="rate" inputmode="numeric" value="' + esc(l.rate) + '" placeholder="' + (w ? App.num(w.rate) : "") + '"></td>' : "") +
          '<td class="r" data-amt>' + (a === null ? "" : App.num(a)) + "</td>" +
          (F.site ? '<td><input data-k="site" list="sl-sites" value="' + esc(l.site) + '" placeholder="' + esc(sl.site) + '"></td>' : "") +
          (F.memo ? '<td><input data-k="memo" value="' + esc(l.memo) + '"></td>' : "") +
          '<td><button class="btn icon" data-del tabindex="-1">✕</button></td></tr>'; }).join("") +
        '</tbody><tfoot><tr><td colspan="3">합계</td><td class="r" data-s="days"></td><td class="r" data-s="hours"></td>' + (F.rate ? "<td></td>" : "") + '<td class="r" data-s="amt"></td><td colspan="3"></td></tr></tfoot></table></div>' +
        '<datalist id="sl-workers">' + DB.workers().filter(w => w.active !== false).map(w => '<option value="' + esc(w.name) + '">').join("") + "</datalist>" + siteList("sl-sites") +
        '<div class="toolbar"><button class="btn" data-add>+ 줄 추가</button><span class="muted small">Enter: 다음 칸 · 마지막 칸에서 Enter: 새 줄 · F8: 저장. 이름은 몇 글자만 적어도 고를 수 있어요.</span></div>';
      sums();
    }
    function sums() {
      let d = 0, h = 0, a = 0;
      sl.lines.forEach((l, i) => {
        d += App.toNum(l.days) || 0; h += App.toNum(l.hours) || 0;
        const am = amount(l); a += am || 0;
        const td = el.querySelector('tr[data-i="' + i + '"] [data-amt]'); if (td) td.textContent = am === null ? "" : App.num(am);
      });
      const s = k => el.querySelector('[data-s="' + k + '"]');
      if (s("days")) { s("days").textContent = d ? App.dec(d) : ""; s("hours").textContent = h ? App.dec(h) : ""; s("amt").textContent = a ? App.num(a) : ""; }
    }
    function save() {
      const lines = sl.lines.filter(l => l.name.trim() || App.toNum(l.days) || App.toNum(l.hours));
      if (!lines.length) { App.toast("적은 내용이 없어요."); return; }
      const bad = lines.filter(l => !l.name.trim() || !(App.toNum(l.days) || App.toNum(l.hours)) || !App.normDate(l.date));
      if (bad.length) { App.toast("이름, 날짜, 그리고 일수나 시간 중 하나는 꼭 적어 주세요. (" + (sl.lines.indexOf(bad[0]) + 1) + "번째 줄)"); return; }
      const unknown = []; lines.forEach(l => { const n = l.name.trim(); if (!DB.workerByName(n) && unknown.indexOf(n) < 0) unknown.push(n); });
      const dup = lines.filter(l => { const w = DB.workerByName(l.name.trim()); return w && recsOf(w.id, l.date).length; }).length;
      let q = Promise.resolve(true);
      if (unknown.length) q = q.then(() => App.ask("등록되지 않은 이름이 있어요: " + unknown.join(", ") + "\n새 근로자로 등록하고 저장할까요?", "등록하고 저장"));
      if (dup) q = q.then(ok => ok && App.ask("같은 날짜에 이미 기록이 있는 줄이 " + dup + "개 있어요.\n그래도 더할까요? (같은 날 두 번 일한 것으로 저장돼요)", "그래도 저장"));
      q.then(ok => {
        if (!ok) return;
        const no = "S" + sl.date.replace(/-/g, "") + "-" + (Object.keys(DB.records().reduce((m, r) => { if (r.slip && r.slip.indexOf("S" + sl.date.replace(/-/g, "")) === 0) m[r.slip] = 1; return m; }, {})).length + 1);
        lines.forEach(l => {
          const name = l.name.trim();
          const w = DB.workerByName(name) || DB.addWorker({ name, rate: App.toNum(l.rate) || 0 });
          DB.addRecord(DB.cleanRecord({ date: l.date, wid: w.id, days: l.days, hours: l.hours, rate: l.rate, site: l.site || sl.site, memo: l.memo, slip: no }));
        });
        DB.saveRecords();
        App.toast("전표 " + no + " (" + lines.length + "줄)을 저장했어요.");
        st.slip = null; slipTab(el);
      });
    }
    el.oninput = e => {
      const h = e.target.getAttribute("data-h");
      if (h === "site") { sl.site = e.target.value; return; }
      const tr = e.target.closest("tr[data-i]"); if (!tr) return;
      const l = sl.lines[+tr.getAttribute("data-i")], k = e.target.getAttribute("data-k");
      l[k] = e.target.value;
      if (k === "name") { const w = DB.workerByName(l.name.trim()); e.target.classList.toggle("bad", !!l.name && !w); const rt = tr.querySelector('[data-k="rate"]'); if (rt) rt.placeholder = w ? App.num(w.rate) : ""; }
      sums();
    };
    el.onchange = e => {
      if (e.target.getAttribute("data-h") === "date") {
        const nd = e.target.value || App.today();
        sl.lines.forEach(l => { if (l.date === sl.date) l.date = nd; });
        sl.date = nd; draw();
      }
    };
    el.onclick = e => {
      if (e.target.closest("[data-add]")) { sl.lines.push(blank(sl.date)); draw(); const rows = el.querySelectorAll("tbody tr"); rows[rows.length - 1].querySelector('[data-k="name"]').focus(); }
      else if (e.target.closest("[data-del]")) { sl.lines.splice(+e.target.closest("tr").getAttribute("data-i"), 1); if (!sl.lines.length) sl.lines.push(blank(sl.date)); draw(); }
      else if (e.target.closest("[data-save]")) save();
      else if (e.target.closest("[data-reset]")) { st.slip = null; slipTab(el); }
    };
    el.onkeydown = e => {
      if (e.key === "F8") { e.preventDefault(); save(); return; }
      if (e.key !== "Enter" || !e.target.matches("tbody input")) return;
      e.preventDefault();
      const inputs = Array.prototype.slice.call(el.querySelectorAll("tbody input")).filter(i => i.type !== "date");
      const i = inputs.indexOf(e.target);
      if (i === inputs.length - 1) { sl.lines.push(blank(sl.date)); draw(); const rows = el.querySelectorAll("tbody tr"); rows[rows.length - 1].querySelector('[data-k="name"]').focus(); }
      else if (i >= 0) inputs[i + 1].focus();
      else { const n = e.target.closest("td").nextElementSibling.querySelector("input"); if (n) n.focus(); }
    };
    draw();
  }

  // ───── 4. 엑셀 올리기 ─────
  function uploadTab(el) {
    let parsed = null;
    el.innerHTML =
      '<div class="card"><h2>엑셀에 적어 둔 근무 기록을 한꺼번에 올리기</h2><ol class="steps">' +
      '<li><button class="btn small" data-tpl>양식 내려받기</button> 를 눌러 엑셀 양식을 받아요. (갖고 있던 엑셀을 써도 돼요. 첫 줄 제목만 <b>날짜, 이름, 일수, 시간, 근무장소, 메모, 단가</b> 로 맞춰 주세요.)</li>' +
      "<li>파일을 고르거나, 엑셀에서 <b>제목 줄까지 복사</b>해서 아래 칸에 붙여넣어요.</li>" +
      "<li>아래 미리보기에서 틀린 곳이 없는지 보고 <b>올리기</b>를 눌러요.</li></ol>" +
      '<p><input type="file" accept=".xlsx,.csv,.txt"></p>' +
      '<textarea rows="5" placeholder="여기에 붙여넣기 (Ctrl+V)"></textarea>' +
      '<div class="toolbar"><label>이미 같은 날·같은 사람 기록이 있으면 <select data-dup><option value="skip">건너뛰기</option><option value="replace">새 것으로 바꾸기</option><option value="add">그냥 더하기</option></select></label>' +
      '<label class="check"><input type="checkbox" data-new checked> 처음 보는 이름은 새 근로자로 등록</label></div>' +
      "<div data-preview></div></div>";
    const prev = el.querySelector("[data-preview]");
    const COLS = { date: ["날짜", "일자", "근무일", "근무일자"], name: ["이름", "성명", "근로자", "근로자명"], days: ["일수", "공수", "근무일수"], hours: ["시간", "근무시간"], site: ["근무장소", "장소", "현장", "현장명"], memo: ["메모", "비고", "적요"], rate: ["단가", "일당", "일급", "시급"] };
    function show(rows) {
      parsed = null;
      if (!rows.length) { prev.innerHTML = ""; return; }
      const head = rows[0].map(h => String(h).replace(/\s|\*/g, ""));
      const col = {}; Object.keys(COLS).forEach(k => { col[k] = -1; COLS[k].some(n => { const i = head.indexOf(n); if (i >= 0) { col[k] = i; return true; } return false; }); });
      if (col.date < 0 || col.name < 0 || (col.days < 0 && col.hours < 0)) {
        prev.innerHTML = '<p class="warn-box">첫 줄(제목 줄)에서 <b>날짜</b>, <b>이름</b>, 그리고 <b>일수</b> 또는 <b>시간</b> 을 찾지 못했어요. 제목 줄까지 넣었는지 봐 주세요.</p>'; return;
      }
      const dupMode = el.querySelector("[data-dup]").value, allowNew = el.querySelector("[data-new]").checked;
      const seen = {};
      const out = rows.slice(1).filter(r => r.some(c => c !== "")).map((r, i) => {
        const g = k => col[k] >= 0 && r[col[k]] !== undefined ? r[col[k]] : "";
        const o = { line: i + 2, date: App.normDate(g("date")), name: String(g("name")).trim(), days: App.toNum(g("days")), hours: App.toNum(g("hours")), site: String(g("site")).trim(), memo: String(g("memo")).trim(), rate: App.toNum(g("rate")) };
        const w = DB.workerByName(o.name);
        if (!o.date) o.err = "날짜를 읽을 수 없어요 (" + g("date") + ")";
        else if (!o.name) o.err = "이름이 없어요";
        else if (!(o.days > 0) && !(o.hours > 0)) o.err = "일수나 시간이 없어요";
        else if (!w && !allowNew) o.err = "등록되지 않은 이름이에요";
        else {
          if (!w) o.isNew = true;
          const key = o.name + "|" + o.date;
          const exists = (w && recsOf(w.id, o.date).length);
          if (exists && dupMode === "skip") o.skip = "이미 기록이 있어 건너뛰어요";
          else if (exists && dupMode === "replace") o.note = "있던 기록을 바꿔요";
          else if (seen[key]) o.note = "파일 안에 같은 날이 또 있어요 (둘 다 올라가요)";
          seen[key] = 1;
        }
        return o;
      });
      parsed = out;
      const ok = out.filter(o => !o.err && !o.skip), bad = out.filter(o => o.err), sk = out.filter(o => o.skip);
      const newNames = []; ok.forEach(o => { if (o.isNew && newNames.indexOf(o.name) < 0) newNames.push(o.name); });
      prev.innerHTML = '<p class="sum-line">올릴 수 있는 줄 <b>' + ok.length + "개</b>" + (bad.length ? ' · <span class="bad-text">틀린 줄 ' + bad.length + "개 (올라가지 않아요)</span>" : "") + (sk.length ? " · 건너뛰는 줄 " + sk.length + "개" : "") + (newNames.length ? " · 새로 등록할 사람 " + newNames.length + "명 (" + esc(newNames.slice(0, 5).join(", ")) + (newNames.length > 5 ? " …" : "") + ")" : "") + "</p>" +
        '<div class="table-wrap" style="max-height:320px"><table class="tbl"><thead><tr><th>줄</th><th>날짜</th><th>이름</th><th>일수</th><th>시간</th><th>근무 장소</th><th>메모</th><th>단가</th><th>확인</th></tr></thead><tbody>' +
        out.slice().sort((a, b) => (b.err ? 1 : 0) - (a.err ? 1 : 0)).slice(0, 300).map(o => "<tr class='" + (o.err ? "row-bad" : o.skip ? "dim" : "") + "'><td>" + o.line + "</td><td>" + esc(o.date || "") + "</td><td>" + esc(o.name) + (o.isNew ? ' <span class="tag">새로 등록</span>' : "") + "</td><td class='r'>" + (o.days || "") + "</td><td class='r'>" + (o.hours || "") + "</td><td>" + esc(o.site) + "</td><td>" + esc(o.memo) + "</td><td class='r'>" + (o.rate ? App.num(o.rate) : "") + "</td><td>" + esc(o.err || o.skip || o.note || "좋아요") + "</td></tr>").join("") +
        "</tbody></table></div>" + (out.length > 300 ? '<p class="muted small">처음 300줄만 보여 드려요. 올릴 때는 모두 올라가요.</p>' : "") +
        '<p><button class="btn primary" data-go ' + (ok.length ? "" : "disabled") + ">" + ok.length + "줄 올리기</button></p>";
    }
    let lastRows = [];
    const reshow = () => show(lastRows);
    el.onclick = e => {
      if (e.target.closest("[data-tpl]")) {
        App.Xlsx.save("근무기록_올리기_양식.xlsx", [{ name: "근무기록", rows: [["날짜", "이름", "일수", "시간", "근무장소", "메모", "단가"], [App.today(), "홍길동", 1, "", "1현장", "", ""], [App.today(), "김영희", "", 8, "2현장", "오후 근무", ""]] }]);
      }
      if (e.target.closest("[data-go]")) {
        const dupMode = el.querySelector("[data-dup]").value;
        const ok = (parsed || []).filter(o => !o.err && !o.skip);
        const replaced = {};
        ok.forEach(o => {
          const w = DB.workerByName(o.name) || DB.addWorker({ name: o.name, rate: o.rate || 0 });
          if (dupMode === "replace" && !replaced[w.id + o.date]) { replaced[w.id + o.date] = 1; const old = recsOf(w.id, o.date).map(r => r.id); if (old.length) DB.removeRecords(old); }
          DB.addRecord(DB.cleanRecord({ date: o.date, wid: w.id, days: o.days, hours: o.hours, site: o.site, memo: o.memo, rate: o.rate === null ? "" : o.rate }));
        });
        DB.saveRecords();
        App.toast(ok.length + "줄을 올렸어요.");
        if (ok.length) st.ym = ok[0].date.slice(0, 7);
        el.querySelector("textarea").value = ""; el.querySelector("input[type=file]").value = ""; lastRows = []; prev.innerHTML = '<p class="ok-box">' + ok.length + "줄을 올렸어요. '출역표'나 '기록 목록'에서 볼 수 있어요.</p>";
      }
    };
    el.onchange = e => {
      if (e.target.matches("input[type=file]")) {
        const f = e.target.files[0]; if (!f) return;
        App.Xlsx.read(f).then(rows => { lastRows = rows; show(rows); }).catch(err => { prev.innerHTML = '<p class="warn-box">' + esc(err.message) + "</p>"; });
      } else if (e.target.matches("[data-dup],[data-new]")) reshow();
    };
    el.querySelector("textarea").addEventListener("input", e => { lastRows = App.Xlsx.parseText(e.target.value); show(lastRows); });
  }

  // ───── 5. 기록 목록 ─────
  function listTab(el) {
    const S = DB.settings();
    const f = { wid: "", site: "", q: "" };
    function rows() {
      return DB.recordsBetween(st.ym + "-01", st.ym + "-31").filter(r => (!f.wid || r.wid === f.wid) && (!f.site || r.site === f.site) && (!st.dept || inDeptId(r.wid)) &&
        (!f.q || ((DB.worker(r.wid) || {}).name || "").indexOf(f.q) >= 0 || DB.deptLabel((DB.worker(r.wid) || {}).dept).indexOf(f.q) >= 0 || (r.memo || "").indexOf(f.q) >= 0 || (r.site || "").indexOf(f.q) >= 0 || (r.slip || "").indexOf(f.q) >= 0))
        .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    }
    function draw() {
      const list = rows();
      let d = 0, h = 0, a = 0;
      const html = list.map(r => {
        const w = DB.worker(r.wid) || { name: "(지워진 사람)", payType: "daily", rate: 0 };
        const am = Calc.recAmount(r, w, S); d += Number(r.days) || 0; h += Number(r.hours) || 0; a += am;
        return '<tr data-id="' + r.id + '"><td><input type="checkbox" data-ck></td><td>' + r.date + " (" + App.DOW[App.dow(r.date)] + ")</td><td>" + esc(DB.deptLabel(w.dept)) + "</td><td>" + esc(w.name) + "</td><td class='r'>" + (r.days ? App.dec(r.days) : "") + "</td><td class='r'>" + (r.hours ? App.dec(r.hours) : "") + "</td><td class='r'>" + (r.rate !== undefined ? App.num(r.rate) : "") + "</td><td class='r'>" + (am ? App.num(am) : "") + "</td><td>" + esc(r.site || "") + "</td><td>" + esc(r.memo || "") + "</td><td class='muted small'>" + esc(r.slip || "") + "</td></tr>";
      }).join("");
      el.innerHTML = '<div class="toolbar">' + monthNav() + deptSelect() +
        '<select data-f="wid"><option value="">모든 근로자</option>' + DB.workers().filter(w => DB.inDept(w, st.dept) || w.id === f.wid).map(w => '<option value="' + w.id + '"' + (f.wid === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>").join("") + "</select>" +
        '<select data-f="site"><option value="">모든 장소</option>' + DB.sites().map(s => "<option" + (f.site === s ? " selected" : "") + ">" + esc(s) + "</option>").join("") + "</select>" +
        '<input data-f="q" placeholder="🔍 찾기" value="' + esc(f.q) + '" style="max-width:150px"><span class="grow"></span>' +
        '<button class="btn danger" data-delsel>고른 것 지우기</button><button class="btn" data-xlsx>엑셀로 내려받기</button></div>' +
        (list.length ? '<div class="table-wrap"><table class="tbl hover"><thead><tr><th><input type="checkbox" data-ckall></th><th>날짜</th><th>부서</th><th>이름</th><th>일수</th><th>시간</th><th>그날 단가</th><th>금액</th><th>근무 장소</th><th>메모</th><th>전표</th></tr></thead><tbody>' + html +
          "</tbody><tfoot><tr><td></td><td colspan='3'>합계 " + list.length + "건</td><td class='r'>" + App.dec(d) + "</td><td class='r'>" + App.dec(h) + "</td><td></td><td class='r'>" + App.num(a) + "</td><td colspan='3'></td></tr></tfoot></table></div><p class='muted small'>줄을 누르면 고칠 수 있어요. 금액은 일급·시급인 사람만 보여요.</p>"
          : '<p class="empty">' + App.monthLabel(st.ym) + "에는 기록이 없어요.</p>");
    }
    el.onclick = e => {
      if (navClick(e, draw)) return;
      const t = e.target;
      if (t.matches("[data-ckall]")) { el.querySelectorAll("[data-ck]").forEach(c => c.checked = t.checked); return; }
      if (t.matches("[data-ck]")) return;
      if (t.closest("[data-delsel]")) {
        const ids = Array.prototype.map.call(el.querySelectorAll("[data-ck]:checked"), c => c.closest("tr").getAttribute("data-id"));
        if (!ids.length) { App.toast("지울 줄의 네모 칸을 먼저 눌러 주세요."); return; }
        App.ask(ids.length + "개 기록을 지울까요?", "지우기", true).then(ok => { if (ok) { DB.removeRecords(ids); draw(); } });
        return;
      }
      if (t.closest("[data-xlsx]")) {
        const out = [["날짜", "부서", "이름", "일수", "시간", "근무장소", "메모", "단가", "금액"]];
        rows().forEach(r => { const w = DB.worker(r.wid) || { name: "", payType: "daily", rate: 0 }; out.push([r.date, DB.deptLabel(w.dept), w.name, r.days || "", r.hours || "", r.site || "", r.memo || "", r.rate !== undefined ? r.rate : "", Calc.recAmount(r, w, S)]); });
        App.Xlsx.save("근무기록_" + st.ym + ".xlsx", [{ name: st.ym, rows: out }]); return;
      }
      const tr = t.closest("tr[data-id]");
      if (tr) { const r = DB.records().filter(x => x.id === tr.getAttribute("data-id"))[0]; const w = r && DB.worker(r.wid); if (w) dayDetail(w, r.date, draw); }
    };
    el.onchange = e => { if (deptChanged(e, draw)) return; const k = e.target.getAttribute("data-f"); if (k === "wid" || k === "site") { f[k] = e.target.value; draw(); } };
    el.oninput = e => { if (e.target.getAttribute("data-f") === "q") { f.q = e.target.value.trim(); const pos = e.target.selectionStart; draw(); const i = el.querySelector('[data-f="q"]'); i.focus(); i.setSelectionRange(pos, pos); } };
    draw();
  }

  App.Attendance = { dayEntry, dayDetail };

  App.page({
    id: "attendance", name: "근무 기록", icon: "📅",
    render(el) {
      // 탭마다 새 상자를 써서 앞 탭의 동작이 남지 않게 한다
      const wrap = f => box => { const d = document.createElement("div"); box.appendChild(d); f(d); };
      App.tabs(el, "attendance", [
        { id: "grid", name: "출역표 (월 표)", render: wrap(gridTab) },
        { id: "cal", name: "달력", render: wrap(calTab) },
        { id: "slip", name: "전표 입력", render: wrap(slipTab) },
        { id: "upload", name: "엑셀 올리기", render: wrap(uploadTab) },
        { id: "list", name: "기록 목록", render: wrap(listTab) }
      ]);
    }
  });
})();
