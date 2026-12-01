// 근로자 관리: 이름과 단가만으로 빠르게 등록. 항목은 설정에서 회사마다 바꿀 수 있다.
(function () {
  const DB = App.DB, esc = App.esc;

  // 부서 만들기 창. 다 만들면 onDone(새 부서)
  function newDept(onDone, d) {
    const isNew = !d;
    const body = '<div class="form">' +
      '<label class="row"><span>부서코드 <b class="req">*</b></span><input data-c value="' + esc(d ? d.code : "") + '" placeholder="예: D01, 100"></label>' +
      '<label class="row"><span>부서 이름</span><input data-n value="' + esc(d ? d.name : "") + '" placeholder="예: 영업팀, 1현장팀"></label></div>' +
      '<p class="muted small">부서코드는 다른 부서와 겹치면 안 돼요. 집계표는 부서코드 순서로 정리돼요.</p>';
    const m = App.modal({ title: isNew ? "부서 새로 만들기" : "부서 고치기", body, buttons: [{ label: "취소" }, { label: "저장", primary: true, onClick(mm) {
      const code = mm.body.querySelector("[data-c]").value.trim(), name = mm.body.querySelector("[data-n]").value.trim();
      if (!code) { App.toast("부서코드를 적어 주세요."); return; }
      if (DB.depts().some(x => x !== d && x.code === code)) { App.toast("같은 부서코드가 이미 있어요."); return; }
      let out = d;
      if (isNew) out = DB.addDept(code, name); else { d.code = code; d.name = name; DB.saveSettings(); }
      mm.close(); App.toast("부서를 저장했어요."); if (onDone) onDone(out);
    } }] });
    m.body.addEventListener("keydown", e => { if (e.key === "Enter") m.el.querySelector(".btn.primary").click(); });
  }
  App.newDept = newDept;

  // 부서 고르는 칸의 목록. withNew: 맨 끝에 "새 부서 만들기"
  function deptOptions(v, withNew, emptyLabel) {
    return '<option value="">' + (emptyLabel || "(부서 없음)") + "</option>" +
      DB.depts().map(d => '<option value="' + d.id + '"' + (d.id === v ? " selected" : "") + ">" + esc(DB.deptLabel(d.id)) + "</option>").join("") +
      (withNew ? '<option value="__new">＋ 새 부서 만들기…</option>' : "");
  }
  // 부서 칸에서 "새 부서 만들기"를 골랐을 때
  function watchNewDept(box) {
    box.addEventListener("change", e => {
      const sel = e.target;
      if (!sel.matches("select") || sel.value !== "__new") return;
      sel.value = "";
      newDept(d => {
        box.querySelectorAll('select[data-deptsel]').forEach(x => { const keep = x === sel ? d.id : x.value; x.innerHTML = deptOptions(keep, true); });
      });
    });
  }

  // 항목 하나의 입력 칸
  function fieldInput(f, val) {
    const S = DB.settings(), v = val === undefined || val === null ? "" : val;
    const a = ' data-f="' + f.id + '" ';
    if (f.type === "wtype") return "<select" + a + ">" + S.types.map(t => '<option value="' + t.id + '"' + (t.id === v ? " selected" : "") + ">" + esc(t.name) + "</option>").join("") + "</select>";
    if (f.type === "dept") return "<select" + a + "data-deptsel>" + deptOptions(v, true) + "</select>";
    if (f.type === "paytype") return "<select" + a + ">" + DB.PAY_TYPES.map(t => '<option value="' + t.id + '"' + (t.id === v ? " selected" : "") + ">" + t.name + "</option>").join("") + "</select>";
    if (f.type === "select") return "<select" + a + ">" + (f.options || []).map(o => "<option" + (o === v ? " selected" : "") + ">" + esc(o) + "</option>").join("") + "</select>";
    if (f.type === "money" || f.type === "number") return "<input" + a + 'inputmode="numeric" class="num" value="' + (v === "" ? "" : (f.type === "money" ? App.num(v) : esc(v))) + '">';
    if (f.type === "date") return "<input" + a + 'type="date" value="' + esc(v) + '">';
    return "<input" + a + 'value="' + esc(v) + '" placeholder="' + esc(f.hint && f.type === "text" && f.id === "birth" ? f.hint : "") + '">';
  }
  function readField(f, el) {
    const v = el.value;
    if (f.type === "money" || f.type === "number") return App.toNum(v) || 0;
    return typeof v === "string" ? v.trim() : v;
  }
  function showField(f, w) {
    const v = w[f.id];
    if (f.type === "wtype") return esc(DB.typeName(v));
    if (f.type === "paytype") return DB.payTypeName(v);
    if (f.type === "dept") return esc(DB.deptLabel(v));
    if (f.id === "rate") { // 오늘 적용되는 금액 + 앞으로 바뀔 금액
      const now = DB.rateAt(w, App.today()), next = (w.rateHist || []).filter(h => h.from > App.today()).sort((a, b) => (a.from < b.from ? -1 : 1))[0];
      return (now ? App.won(now) : "") + (next ? ' <span class="tag blue">' + (+next.from.slice(5, 7)) + "월 " + (+next.from.slice(8)) + "일부터 " + App.num(next.rate) + "</span>" : "");
    }
    if (f.type === "money") return v ? App.won(v) : "";
    if (f.id === "rrn" && v) return esc(String(v).replace(/(\d{6})-?(\d)\d{6}/, "$1-$2******"));
    return esc(v === undefined || v === null ? "" : v);
  }

  // 등록·고치기 창
  function edit(w, onDone) {
    const isNew = !w;
    const S = DB.settings();
    w = w || { type: S.work.defaultType, payType: S.work.defaultPayType, active: true };
    const fields = DB.fieldsOn();
    let hist = (w.rateHist || []).map(h => ({ from: h.from, rate: h.rate }));
    const histHtml = () => '<div class="help-box" data-hist><b>금액이 바뀌는 날</b> <span class="muted small">최저임금이 오르거나 시급을 올려 줄 때, 언제부터 얼마인지 적어요. 그 전에 일한 날은 예전 금액으로 계산돼요.</span>' +
      hist.map((h, i) => '<div class="toolbar" data-hi="' + i + '"><input type="date" data-hf value="' + esc(h.from || "") + '"><span>부터</span><input class="num w100" data-hr inputmode="numeric" value="' + (h.rate ? App.num(h.rate) : "") + '" placeholder="금액"><span>원</span><button class="btn icon small" data-hdel title="지우기"><i data-ic=x></i></button></div>').join("") +
      '<div class="toolbar"><button class="btn small" data-hadd><i data-ic=plus></i> 바뀌는 날 추가</button></div></div>';
    const readHist = () => { body.querySelectorAll("[data-hi]").forEach(r => { const h = hist[+r.getAttribute("data-hi")]; h.from = r.querySelector("[data-hf]").value; h.rate = App.toNum(r.querySelector("[data-hr]").value) || 0; }); };
    const body = document.createElement("div");
    body.innerHTML =
      '<div class="form">' + fields.map(f =>
        '<label class="row"><span>' + esc(f.label) + (f.required ? ' <b class="req">*</b>' : "") + "</span>" + fieldInput(f, w[f.id]) +
        (f.hint ? '<small class="muted">' + esc(f.hint) + "</small>" : "") + "</label>").join("") +
      (isNew ? "" : '<label class="row check"><input type="checkbox" data-active ' + (w.active !== false ? "checked" : "") + "> <span>지금 일하는 사람 (끄면 목록에서 숨겨져요)</span></label>") +
      "</div>" + histHtml() +
      (isNew || !App.Contract ? "" : '<p class="small"><a href="#pay/contract" data-ct><i data-ic=sign></i> ' + (App.Contract.latest(w.id) ? "이 사람의 근로계약서 보기" : "이 사람의 근로계약서 쓰기") + "</a></p>") +
      '<p class="muted small">다른 항목(주민번호, 계좌 등)이 필요하면 <a href="#pay/fields" data-go-fields>급여 → 기초등록 → 근로자 항목</a>에서 켜거나 새로 만들 수 있어요.</p>';
    const buttons = [];
    if (!isNew) buttons.push({
      label: "지우기", danger: true, left: true, onClick(m) {
        const n = DB.records().filter(r => r.wid === w.id).length;
        App.ask(w.name + " 님을 지울까요?" + (n ? "\n근무 기록 " + n + "개도 함께 지워져요." : ""), "지우기", true).then(ok => {
          if (!ok) return;
          DB.removeRecords(DB.records().filter(r => r.wid === w.id).map(r => r.id));
          const list = DB.workers(); list.splice(list.indexOf(w), 1); DB.saveWorkers();
          m.close(); App.toast("지웠어요."); if (onDone) onDone();
        });
      }
    });
    buttons.push({ label: "취소" });
    buttons.push({
      label: "저장", primary: true, onClick(m) {
        const data = {};
        fields.forEach(f => data[f.id] = readField(f, body.querySelector('[data-f="' + f.id + '"]')));
        if (!data.name) { App.toast("이름을 적어 주세요."); return; }
        const same = DB.workers().filter(x => x.name === data.name && x !== w)[0];
        if (same && isNew) { App.toast("같은 이름이 이미 있어요. 구분되게 적어 주세요. (예: 김철수2)"); return; }
        readHist();
        data.rateHist = hist.filter(h => App.normDate(h.from) && h.rate > 0).sort((a, b) => (a.from < b.from ? -1 : 1));
        if (isNew) DB.addWorker(data);
        else {
          Object.assign(w, data);
          const ac = body.querySelector("[data-active]"); if (ac) w.active = ac.checked;
          DB.saveWorkers();
        }
        m.close(); App.toast("저장했어요."); if (onDone) onDone();
      }
    });
    watchNewDept(body);
    const m = App.modal({ title: isNew ? "근로자 등록" : "근로자 고치기", body, buttons });
    body.addEventListener("click", e => {
      if (e.target.closest("[data-go-fields]")) m.close();
      if (e.target.closest("[data-ct]")) { e.preventDefault(); m.close(); const c = App.Contract.latest(w.id); if (c) App.Contract.open(c.id); else App.Contract.newFor(w.id); return; }
      const add = e.target.closest("[data-hadd]"), del = e.target.closest("[data-hdel]");
      if (add || del) {
        readHist();
        if (add) { const y = +App.today().slice(0, 4) + 1; hist.push({ from: y + "-01-01", rate: "" }); } else hist.splice(+del.closest("[data-hi]").getAttribute("data-hi"), 1);
        body.querySelector("[data-hist]").outerHTML = histHtml();
        if (add) { const rows = body.querySelectorAll("[data-hr]"); rows[rows.length - 1].focus(); }
      }
    });
    body.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT") m.el.querySelector(".btn.primary").click(); });
  }

  // 엑셀로 한꺼번에 등록
  function importWorkers(onDone) {
    const fields = DB.fieldsOn();
    const body = document.createElement("div");
    body.innerHTML =
      "<ol class='steps'>" +
      "<li><button class='btn small' data-tpl>양식 내려받기</button> 를 눌러 엑셀 양식을 받아요.</li>" +
      "<li>양식에 근로자를 적어요. (첫 줄의 제목은 그대로 두세요)</li>" +
      "<li>파일을 올리거나, 엑셀에서 <b>제목 줄까지 복사</b>해서 아래 칸에 붙여넣어요.</li></ol>" +
      '<p><input type="file" accept=".xlsx,.csv,.txt"></p>' +
      '<textarea rows="5" placeholder="여기에 붙여넣기 (Ctrl+V)"></textarea>' +
      '<div data-preview></div>';
    let parsed = null;
    const prev = body.querySelector("[data-preview]");
    function show(rows) {
      parsed = null;
      if (!rows.length) { prev.innerHTML = ""; return; }
      const head = rows[0].map(h => String(h).replace(/\s|\*/g, ""));
      const map = fields.map(f => head.indexOf(f.label.replace(/\s/g, "")));
      const ni = map[fields.findIndex(f => f.id === "name")];
      if (ni < 0) { prev.innerHTML = '<p class="warn-box">첫 줄에 "이름" 제목이 없어요. 제목 줄까지 넣어 주세요.</p>'; return; }
      const S = DB.settings(), out = [];
      rows.slice(1).forEach(r => {
        const d = {};
        fields.forEach((f, i) => {
          if (map[i] < 0) return;
          let v = r[map[i]]; if (v === undefined) v = "";
          if (f.type === "wtype") { const t = S.types.filter(t => t.name === String(v).trim())[0]; if (t) d.type = t.id; }
          else if (f.type === "paytype") { const t = DB.PAY_TYPES.filter(t => t.name === String(v).trim())[0]; if (t) d.payType = t.id; }
          else if (f.type === "dept") { const t = String(v).trim(); const dp = DB.deptFind(t); if (dp) d.dept = dp.id; else if (t) d._newDept = t; }
          else if (f.type === "money" || f.type === "number") d[f.id] = App.toNum(v) || 0;
          else if (f.type === "date") d[f.id] = App.normDate(v) || "";
          else d[f.id] = String(v).trim();
        });
        if (!d.name) return;
        d._dup = !!DB.workerByName(d.name) || out.some(o => o.name === d.name);
        out.push(d);
      });
      parsed = out;
      const fresh = out.filter(o => !o._dup).length;
      const nd = []; out.forEach(o => { if (!o._dup && o._newDept && nd.indexOf(o._newDept) < 0) nd.push(o._newDept); });
      prev.innerHTML = "<p><b>" + fresh + "명</b>을 새로 등록할 수 있어요." + (out.length - fresh ? " (이미 있는 이름 " + (out.length - fresh) + "명은 건너뛰어요)" : "") +
        (nd.length ? "<br>없는 부서 " + nd.length + "개는 그 글자를 부서코드로 해서 새로 만들어요: " + esc(nd.join(", ")) : "") + "</p>" +
        '<div class="table-wrap" style="max-height:200px"><table class="tbl"><thead><tr><th>이름</th><th>부서</th><th>구분</th><th>급여 형태</th><th>단가</th><th></th></tr></thead><tbody>' +
        out.slice(0, 100).map(o => "<tr" + (o._dup ? ' class="dim"' : "") + "><td>" + esc(o.name) + "</td><td>" + (o.dept ? esc(DB.deptLabel(o.dept)) : o._newDept ? esc(o._newDept) + ' <span class="tag blue">새 부서</span>' : "") + "</td><td>" + esc(DB.typeName(o.type || S.work.defaultType)) + "</td><td>" + DB.payTypeName(o.payType || S.work.defaultPayType) + "</td><td class='r'>" + App.num(o.rate) + "</td><td>" + (o._dup ? "이미 있음" : "") + "</td></tr>").join("") + "</tbody></table></div>";
    }
    body.querySelector("[data-tpl]").addEventListener("click", () => {
      App.Xlsx.save("근로자_등록_양식.xlsx", [{ name: "근로자", rows: [fields.map(f => f.label), fields.map(f => f.id === "name" ? "홍길동" : f.type === "dept" ? (DB.depts()[0] ? DB.depts()[0].code : "") : f.type === "wtype" ? "일용직" : f.type === "paytype" ? "일급" : f.type === "money" ? 150000 : f.type === "select" ? (f.options || [""])[0] : "")] }]);
    });
    body.querySelector("input[type=file]").addEventListener("change", e => {
      const file = e.target.files[0]; if (!file) return;
      App.Xlsx.read(file).then(show).catch(err => { prev.innerHTML = '<p class="warn-box">' + esc(err.message) + "</p>"; });
    });
    body.querySelector("textarea").addEventListener("input", e => show(App.Xlsx.parseText(e.target.value)));
    App.modal({
      title: "엑셀로 한꺼번에 등록", body, wide: true, buttons: [{ label: "취소" }, {
        label: "등록하기", primary: true, onClick(m) {
          const list = (parsed || []).filter(o => !o._dup);
          if (!list.length) { App.toast("등록할 사람이 없어요."); return; }
          list.forEach(o => {
            if (o._newDept) { const dp = DB.deptFind(o._newDept) || DB.addDept(o._newDept, ""); o.dept = dp.id; }
            delete o._dup; delete o._newDept; DB.addWorker(o);
          });
          m.close(); App.toast(list.length + "명을 등록했어요."); if (onDone) onDone();
        }
      }]
    });
  }

  App.Workers = { edit, fieldInput, showField, deptOptions, newDept };

  App.screen("pay/workers", function (el) {
      const S = DB.settings();
      let q = "", showAll = false, dq = "";
      el.innerHTML =
        '<div class="card">' +
          "<h2>빠른 등록</h2>" +
          '<div class="quick-add">' +
            '<input data-q-name placeholder="이름">' +
            (DB.field("dept") && DB.field("dept").on ? '<select data-q-dept data-deptsel>' + deptOptions("", true, "부서 (없음)") + "</select>" : "") +
            '<select data-q-pay>' + DB.PAY_TYPES.map(t => '<option value="' + t.id + '"' + (t.id === S.work.defaultPayType ? " selected" : "") + ">" + t.name + "</option>").join("") + "</select>" +
            '<input data-q-rate class="num" inputmode="numeric" placeholder="금액 (예: 150000)">' +
            '<button class="btn primary" data-q-add>등록</button>' +
          "</div>" +
          '<p class="muted small">이름과 금액만 적고 Enter를 누르면 바로 등록돼요. 나머지는 나중에 채워도 돼요.</p>' +
        "</div>" +
        '<div class="card">' +
          '<div class="toolbar">' +
            '<input data-search placeholder="이름·부서 찾기" style="max-width:200px">' +
            '<select data-dq>' + deptOptions(dq, false, "모든 부서") + '<option value="-">부서 없는 사람</option></select>' +
            '<label class="check"><input type="checkbox" data-all> 그만둔 사람도 보기</label>' +
            '<span class="grow"></span>' +
            '<button class="btn" data-new>자세히 등록</button>' +
            '<button class="btn" data-import>엑셀로 한꺼번에 등록</button>' +
            '<button class="btn" data-export>엑셀로 내려받기</button>' +
            '<button class="btn" data-fields>항목 바꾸기</button>' +
          "</div>" +
          "<div data-list></div>" +
        "</div>";
      const listEl = el.querySelector("[data-list]");
      function draw() {
        const fields = DB.fieldsOn();
        const ym = App.thisMonth(), cnt = {};
        DB.recordsBetween(ym + "-01", ym + "-31").forEach(r => { (cnt[r.wid] || (cnt[r.wid] = {}))[r.date] = 1; });
        const sel = el.querySelector("[data-dq]");
        if (sel) { const keep = dq; sel.innerHTML = deptOptions(keep, false, "모든 부서") + '<option value="-"' + (keep === "-" ? " selected" : "") + ">부서 없는 사람</option>"; }
        const match = w => !q || w.name.indexOf(q) >= 0 || DB.deptLabel(w.dept).indexOf(q) >= 0;
        const list = DB.workers().filter(w => (showAll || w.active !== false) && match(w) && DB.inDept(w, dq));
        if (!DB.workers().length) { listEl.innerHTML = '<p class="empty">아직 등록된 근로자가 없어요. 위에서 이름과 금액을 적어 보세요.</p>'; return; }
        listEl.innerHTML = '<div class="table-wrap"><table class="tbl hover"><thead><tr>' + fields.map(f => "<th>" + esc(f.label) + "</th>").join("") + "<th>이번 달 근무</th></tr></thead><tbody>" +
          list.map(w => '<tr data-id="' + w.id + '"' + (w.active === false ? ' class="dim"' : "") + ">" + fields.map(f => "<td" + (f.type === "money" ? ' class="r"' : "") + ">" + showField(f, w) + "</td>").join("") + "<td>" + (cnt[w.id] ? Object.keys(cnt[w.id]).length + "일" : "-") + "</td></tr>").join("") +
          "</tbody></table></div><p class='muted small'>모두 " + list.length + "명. 줄을 누르면 고칠 수 있어요." + (DB.depts().length ? " 부서별 인원과 금액은 '급여 → 부서별 집계'에서 볼 수 있어요." : "") + "</p>";
      }
      function quickAdd() {
        const n = el.querySelector("[data-q-name]"), r = el.querySelector("[data-q-rate]");
        const name = n.value.trim();
        if (!name) { App.toast("이름을 적어 주세요."); n.focus(); return; }
        if (DB.workerByName(name)) { App.toast("같은 이름이 이미 있어요. 구분되게 적어 주세요. (예: " + name + "2)"); return; }
        const qd = el.querySelector("[data-q-dept]");
        DB.addWorker({ name, payType: el.querySelector("[data-q-pay]").value, rate: App.toNum(r.value) || 0, dept: qd ? qd.value : "" });
        n.value = ""; r.value = ""; n.focus(); draw(); App.toast(name + " 님을 등록했어요.");
      }
      el.addEventListener("click", e => {
        const t = e.target;
        if (t.closest("[data-q-add]")) quickAdd();
        else if (t.closest("[data-new]")) edit(null, draw);
        else if (t.closest("[data-import]")) importWorkers(draw);
        else if (t.closest("[data-fields]")) App.go("pay/fields");
        else if (t.closest("[data-export]")) {
          const fields = DB.fieldsOn();
          App.Xlsx.save("근로자_목록.xlsx", [{ name: "근로자", rows: [fields.map(f => f.label)].concat(DB.workers().map(w => fields.map(f => f.type === "money" || f.type === "number" ? Number(w[f.id]) || 0 : f.type === "wtype" ? DB.typeName(w.type) : f.type === "paytype" ? DB.payTypeName(w.payType) : f.type === "dept" ? DB.deptLabel(w.dept) : (w[f.id] || "")))) }]);
        } else {
          const tr = t.closest("tr[data-id]");
          if (tr) edit(DB.worker(tr.getAttribute("data-id")), draw);
        }
      });
      el.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.closest(".quick-add")) quickAdd(); });
      el.querySelector("[data-search]").addEventListener("input", e => { q = e.target.value.trim(); draw(); });
      el.querySelector("[data-all]").addEventListener("change", e => { showAll = e.target.checked; draw(); });
      el.querySelector("[data-dq]").addEventListener("change", e => { dq = e.target.value; draw(); });
      watchNewDept(el.querySelector(".quick-add"));
      draw();
  });
})();
