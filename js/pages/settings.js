// 기초등록·설정 화면들: 회사 정보, 장부 설정·항목·거래처, 근로자 항목, 부서, 근무 설정, 세율·기준값, 계산 방법(식), 메뉴·기능 켜고 끄기, 자료 관리
// 어떤 화면이 어느 메뉴에 들어가는지는 js/menu.js, 등록은 이 파일 맨 아래 App.screen(...)
(function () {
  const DB = App.DB, Calc = App.Calc, esc = App.esc;
  const saved = () => { DB.saveSettings(); App.toast("저장했어요.", 1200); };
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; const t = arr[i]; arr[i] = arr[j]; arr[j] = t; };
  const TYPES = { text: "글자", number: "숫자", money: "금액", date: "날짜", select: "고르기" };
  const FIXED = { dept: "부서 고르기 (급여 → 부서 등록)" };

  // ───── 회사 정보 ─────
  function companyTab(el) {
    const S = DB.settings(), c = S.company;
    const row = (k, label, ph) => '<label class="row"><span>' + label + '</span><input data-k="' + k + '" value="' + esc(c[k] || "") + '" placeholder="' + (ph || "") + '"></label>';
    el.innerHTML = '<div class="card"><h2>회사 정보</h2><p class="muted small">급여명세서와 급여대장에 들어가요.</p><div class="form">' +
      row("name", "회사 이름", "예: ○○건설") + row("bizNo", "사업자등록번호", "000-00-00000") + row("ceo", "대표자") + row("address", "주소") + row("phone", "전화번호") +
      '<label class="row"><span>급여 주는 날</span><input data-w="payDay" value="' + esc(S.work.payDay || "") + '" placeholder="예: 매월 10일 (할 일 달력에 나와요)"></label></div></div>';
    el.onchange = e => {
      const k = e.target.getAttribute("data-k"), w = e.target.getAttribute("data-w");
      if (k) c[k] = e.target.value.trim(); else if (w) S.work[w] = e.target.value.trim(); else return;
      saved();
    };
  }

  // ───── 근로자 항목 ─────
  function fieldsTab(el) {
    const S = DB.settings();
    function editField(f) {
      const isNew = !f;
      f = f || { id: App.uid("c_"), label: "", type: "text", on: true, custom: true };
      const body = '<div class="form"><label class="row"><span>항목 이름</span><input data-l value="' + esc(f.label) + '" placeholder="예: 소속 팀"></label>' +
        (f.custom ? '<label class="row"><span>종류</span><select data-t>' + Object.keys(TYPES).map(t => '<option value="' + t + '"' + (f.type === t ? " selected" : "") + ">" + TYPES[t] + "</option>").join("") + "</select></label>" +
          '<label class="row"><span>고를 수 있는 것</span><input data-o value="' + esc((f.options || []).join(", ")) + '" placeholder="종류가 \'고르기\'일 때만. 쉼표로 나눠 적기 (예: A팀, B팀)"></label>' : "") +
        '<label class="row"><span>도움말</span><input data-h value="' + esc(f.hint || "") + '" placeholder="입력 칸 아래에 작게 보여요 (없어도 돼요)"></label></div>';
      App.modal({ title: isNew ? "항목 새로 만들기" : "항목 고치기", body, buttons: [{ label: "취소" }, { label: "저장", primary: true, onClick(m) {
        const label = m.body.querySelector("[data-l]").value.trim();
        if (!label) { App.toast("항목 이름을 적어 주세요."); return; }
        if (S.fields.some(x => x !== f && x.label.replace(/\s/g, "") === label.replace(/\s/g, ""))) { App.toast("같은 이름의 항목이 이미 있어요."); return; }
        f.label = label; f.hint = m.body.querySelector("[data-h]").value.trim();
        if (f.custom) { f.type = m.body.querySelector("[data-t]").value; f.options = m.body.querySelector("[data-o]").value.split(",").map(s => s.trim()).filter(Boolean); if (f.type === "select" && !f.options.length) { App.toast("고를 수 있는 것을 적어 주세요."); return; } }
        if (isNew) S.fields.push(f);
        m.close(); saved(); draw();
      } }] });
    }
    function draw() {
      el.innerHTML = '<div class="card"><h2>근로자 항목</h2><p class="muted small">근로자를 등록할 때 적는 칸을 정해요. 필요한 것만 켜 두면 등록이 간단해져요. 회사에 맞게 새 항목을 만들 수도 있어요.</p>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>보이기</th><th>항목 이름</th><th>종류</th><th>순서</th><th></th></tr></thead><tbody>' +
        S.fields.map((f, i) => '<tr data-i="' + i + '"><td><input type="checkbox" data-on ' + (f.on ? "checked" : "") + (f.locked ? " disabled" : "") + "></td><td>" + esc(f.label) + (f.locked ? ' <span class="tag">꼭 필요</span>' : f.custom ? ' <span class="tag blue">내가 만든 항목</span>' : "") + (f.hint ? '<br><small class="muted">' + esc(f.hint) + "</small>" : "") + "</td><td>" + (TYPES[f.type] || FIXED[f.type] || "정해진 값") + '</td><td><button class="btn icon mini" data-up><i data-ic=up></i></button><button class="btn icon mini" data-down><i data-ic=down></i></button></td><td><button class="btn small" data-edit>고치기</button>' + (f.custom ? ' <button class="btn small danger" data-del>지우기</button>' : "") + "</td></tr>").join("") +
        '</tbody></table></div><div class="toolbar"><button class="btn primary" data-add><i data-ic=plus></i> 항목 새로 만들기</button></div></div>';
    }
    el.onclick = e => {
      const tr = e.target.closest("tr[data-i]"), i = tr ? +tr.getAttribute("data-i") : -1;
      if (e.target.closest("[data-add]")) editField(null);
      else if (e.target.closest("[data-edit]")) editField(S.fields[i]);
      else if (e.target.closest("[data-up]")) { move(S.fields, i, -1); DB.saveSettings(); draw(); }
      else if (e.target.closest("[data-down]")) { move(S.fields, i, 1); DB.saveSettings(); draw(); }
      else if (e.target.closest("[data-del]")) App.ask("'" + S.fields[i].label + "' 항목을 지울까요?\n근로자에게 적어 둔 이 항목의 내용도 보이지 않게 돼요.", "지우기", true).then(ok => { if (ok) { S.fields.splice(i, 1); saved(); draw(); } });
    };
    el.onchange = e => { if (e.target.matches("[data-on]")) { S.fields[+e.target.closest("tr").getAttribute("data-i")].on = e.target.checked; saved(); } };
    draw();
  }

  // ───── 부서 ─────
  function deptsTab(el) {
    const S = DB.settings();
    function draw() {
      const cnt = {}; DB.workers().forEach(w => { if (w.dept) cnt[w.dept] = (cnt[w.dept] || 0) + 1; });
      const none = DB.workers().filter(w => !w.dept || !DB.dept(w.dept)).length;
      el.innerHTML = '<div class="card"><h2>부서</h2><p class="muted small">부서코드와 부서 이름을 등록해요. 근로자를 등록할 때 부서를 고르면, 근무 기록·급여 계산·집계에서 부서별로 찾아보고 합계를 낼 수 있어요.</p>' +
        '<div class="quick-add"><input data-c placeholder="부서코드 (예: D01)" style="max-width:180px"><input data-n placeholder="부서 이름 (예: 영업팀)"><button class="btn primary" data-add>추가</button></div>' +
        (S.depts.length ?
          '<div class="table-wrap" style="margin-top:12px"><table class="tbl form-tbl"><thead><tr><th>부서코드</th><th>부서 이름</th><th>사람 수</th><th>순서</th><th></th></tr></thead><tbody>' +
          S.depts.map((d, i) => '<tr data-i="' + i + '"><td><input data-dc value="' + esc(d.code) + '" style="max-width:140px"></td><td><input data-dn value="' + esc(d.name) + '"></td><td class="r">' + (cnt[d.id] || 0) + '명</td><td class="nowrap"><button class="btn icon mini" data-up><i data-ic=up></i></button><button class="btn icon mini" data-down><i data-ic=down></i></button></td><td><button class="btn small" data-people>사람 보기</button> <button class="btn small danger" data-del>지우기</button></td></tr>').join("") +
          '</tbody></table></div><p class="muted small">부서 없는 사람: ' + none + '명. 칸을 고치면 바로 저장돼요.</p>'
          : '<p class="empty">아직 등록된 부서가 없어요. 위에 부서코드와 이름을 적고 추가를 눌러 주세요.</p>') +
        '<div class="toolbar"><button class="btn" data-sort>부서코드 순서로 정렬</button><button class="btn" data-xlsx>엑셀로 내려받기</button><button class="btn" data-paste>엑셀로 한꺼번에 등록</button></div></div>';
    }
    function add() {
      const c = el.querySelector("[data-c]"), n = el.querySelector("[data-n]");
      const code = c.value.trim();
      if (!code) { App.toast("부서코드를 적어 주세요."); c.focus(); return; }
      if (S.depts.some(d => d.code === code)) { App.toast("같은 부서코드가 이미 있어요."); return; }
      DB.addDept(code, n.value); App.toast("부서를 추가했어요."); draw(); el.querySelector("[data-c]").focus();
    }
    el.onclick = e => {
      const tr = e.target.closest("tr[data-i]"), i = tr ? +tr.getAttribute("data-i") : -1;
      if (e.target.closest("[data-add]")) add();
      else if (e.target.closest("[data-up]")) { move(S.depts, i, -1); DB.saveSettings(); draw(); }
      else if (e.target.closest("[data-down]")) { move(S.depts, i, 1); DB.saveSettings(); draw(); }
      else if (e.target.closest("[data-sort]")) { S.depts.sort((a, b) => a.code.localeCompare(b.code, "ko", { numeric: true })); saved(); draw(); }
      else if (e.target.closest("[data-people]")) {
        const d = S.depts[i], list = DB.workers().filter(w => w.dept === d.id);
        App.modal({ title: DB.deptLabel(d.id) + " 사람들", body: list.length ? '<table class="tbl"><tbody>' + list.map(w => "<tr><td>" + esc(w.name) + "</td><td>" + esc(DB.typeName(w.type)) + "</td><td>" + DB.payTypeName(w.payType) + " " + App.won(DB.rateAt(w)) + "</td><td>" + (w.active === false ? "그만둠" : "") + "</td></tr>").join("") + "</tbody></table>" : '<p class="empty">이 부서에 속한 사람이 없어요.</p>' });
      }
      else if (e.target.closest("[data-del]")) {
        const d = S.depts[i], n = DB.workers().filter(w => w.dept === d.id).length;
        App.ask("'" + DB.deptLabel(d.id) + "' 부서를 지울까요?" + (n ? "\n이 부서의 근로자 " + n + "명은 '부서 없음'이 돼요." : ""), "지우기", true).then(ok => {
          if (!ok) return;
          DB.workers().forEach(w => { if (w.dept === d.id) w.dept = ""; }); DB.saveWorkers();
          S.depts.splice(S.depts.indexOf(d), 1); saved(); draw();
        });
      }
      else if (e.target.closest("[data-xlsx]")) {
        const cnt = {}; DB.workers().forEach(w => { if (w.dept) cnt[w.dept] = (cnt[w.dept] || 0) + 1; });
        App.Xlsx.save("부서목록.xlsx", [{ name: "부서", rows: [["부서코드", "부서 이름", "사람 수"]].concat(S.depts.map(d => [d.code, d.name, cnt[d.id] || 0])) }]);
      }
      else if (e.target.closest("[data-paste]")) {
        const body = document.createElement("div");
        body.innerHTML = '<p>엑셀에서 <b>부서코드, 부서 이름</b> 두 칸을 복사해서 붙여넣거나 파일을 골라 주세요. 첫 줄이 제목이어도 괜찮아요.</p><p><input type="file" accept=".xlsx,.csv,.txt"></p><textarea rows="6" placeholder="D01	영업팀&#10;D02	관리팀"></textarea><div data-pv></div>';
        let rows = [];
        const pv = body.querySelector("[data-pv]");
        const show = r => {
          rows = r.filter(x => String(x[0] || "").trim() && !/부서\s*코드|^코드$/.test(String(x[0])));
          const fresh = rows.filter(x => !S.depts.some(d => d.code === String(x[0]).trim()));
          pv.innerHTML = rows.length ? '<p class="sum-line">새로 등록 <b>' + fresh.length + "개</b>" + (rows.length - fresh.length ? " · 이미 있는 코드 " + (rows.length - fresh.length) + "개는 이름만 바꿔요" : "") + "</p>" : "";
        };
        body.querySelector("textarea").addEventListener("input", e => show(App.Xlsx.parseText(e.target.value)));
        body.querySelector("input[type=file]").addEventListener("change", e => { const f = e.target.files[0]; if (f) App.Xlsx.read(f).then(show).catch(err => App.toast(err.message)); });
        App.modal({ title: "부서 한꺼번에 등록", body, buttons: [{ label: "취소" }, { label: "등록하기", primary: true, onClick(m) {
          if (!rows.length) { App.toast("등록할 부서가 없어요."); return; }
          rows.forEach(x => {
            const code = String(x[0]).trim(), name = String(x[1] === undefined ? "" : x[1]).trim();
            const old = S.depts.filter(d => d.code === code)[0];
            if (old) { if (name) old.name = name; } else S.depts.push({ id: App.uid("d"), code, name });
          });
          m.close(); saved(); draw();
        } }] });
      }
    };
    el.onkeydown = e => { if (e.key === "Enter" && e.target.closest(".quick-add")) add(); };
    el.onchange = e => {
      const tr = e.target.closest("tr[data-i]"); if (!tr) return;
      const d = S.depts[+tr.getAttribute("data-i")], v = e.target.value.trim();
      if (e.target.matches("[data-dc]")) {
        if (!v) { App.toast("부서코드는 비워 둘 수 없어요."); draw(); return; }
        if (S.depts.some(x => x !== d && x.code === v)) { App.toast("같은 부서코드가 이미 있어요."); draw(); return; }
        d.code = v;
      } else if (e.target.matches("[data-dn]")) d.name = v;
      else return;
      saved();
    };
    draw();
  }

  // ───── 장부 ─────
  // part: "basic"(장부 설정) / "cats"(장부 항목) / "parties"(거래처 등록)
  function ledgerTab(el, part) {
    const S = DB.settings(), G = S.ledger;
    const RATES = [[0.15, "소매업, 음식점 (15%)"], [0.2, "제조업, 농·임·어업 (20%)"], [0.25, "숙박업 (25%)"], [0.3, "건설업, 운수업, 정보통신업, 그 밖의 서비스업 (30%)"], [0.4, "전문 서비스, 임대업, 금융 관련 (40%)"]];
    function editCat(c) {
      const isNew = !c;
      c = c || { id: App.uid("c_"), name: "", kind: "out", acct: "기타비용", on: true, custom: true };
      const body = '<div class="form"><label class="row"><span>항목 이름</span><input data-n value="' + esc(c.name) + '" placeholder="예: 포장 용기"></label>' +
        '<label class="row"><span>구분</span><select data-k' + (isNew ? "" : " disabled") + '><option value="out"' + (c.kind === "out" ? " selected" : "") + '>나간 돈</option><option value="in"' + (c.kind === "in" ? " selected" : "") + ">들어온 돈</option></select></label>" +
        '<label class="row"><span>세무사에게 보낼 때 이름</span><input data-a value="' + esc(c.acct || "") + '"><small class="muted">국세청 간편장부의 계정과목 이름이에요. 모르면 그대로 두세요.</small></label>' +
        '<label class="row check"><input type="checkbox" data-nv ' + (c.novat ? "checked" : "") + '> <span>부가세와 상관없는 항목 (인건비, 보험료, 세금, 이자 등)</span></label>' +
        '<label class="row check"><input type="checkbox" data-as ' + (c.asset ? "checked" : "") + '> <span>오래 쓰는 물건을 산 돈 (장비·비품)</span></label>' +
        '<label class="row check"><input type="checkbox" data-ps ' + (c.personal ? "checked" : "") + "> <span>사업과 상관없는 개인 돈 (남은 돈 계산에서 빼요)</span></label></div>";
      App.modal({ title: isNew ? "항목 새로 만들기" : "항목 고치기", body, buttons: [{ label: "취소" }, { label: "저장", primary: true, onClick(m) {
        const g = q => m.body.querySelector(q), name = g("[data-n]").value.trim();
        if (!name) { App.toast("항목 이름을 적어 주세요."); return; }
        const kind = isNew ? g("[data-k]").value : c.kind;
        if (G.cats.some(x => x !== c && x.kind === kind && x.name === name)) { App.toast("같은 이름의 항목이 이미 있어요."); return; }
        Object.assign(c, { name, kind, acct: g("[data-a]").value.trim(), novat: g("[data-nv]").checked, asset: g("[data-as]").checked, personal: g("[data-ps]").checked });
        if (isNew) G.cats.push(c);
        m.close(); saved(); draw();
      } }] });
    }
    function draw() {
      const used = {}; DB.txns().forEach(t => used[t.cat] = (used[t.cat] || 0) + 1);
      const catTbl = kind => '<div class="table-wrap"><table class="tbl"><thead><tr><th>쓰기</th><th>항목</th><th>세무사에게 보낼 때 이름</th><th>적은 횟수</th><th>순서</th><th></th></tr></thead><tbody>' +
        G.cats.map((c, i) => c.kind !== kind ? "" : '<tr data-i="' + i + '" class="' + (c.on === false ? "dim" : "") + '"><td><input type="checkbox" data-on ' + (c.on !== false ? "checked" : "") + "></td><td><b>" + esc(c.name) + "</b>" + (c.personal ? ' <span class="tag">개인 돈</span>' : "") + (c.asset ? ' <span class="tag">장비</span>' : "") + (c.custom ? ' <span class="tag blue">내가 만든 항목</span>' : "") + "</td><td>" + esc(c.acct || "") + "</td><td class='r'>" + (used[c.id] || 0) + '</td><td class="nowrap"><button class="btn icon mini" data-up><i data-ic=up></i></button><button class="btn icon mini" data-down><i data-ic=down></i></button></td><td><button class="btn small" data-edit>고치기</button>' + (c.custom ? ' <button class="btn small danger" data-del>지우기</button>' : "") + "</td></tr>").join("") + "</tbody></table></div>";
      if (part === "basic") el.innerHTML =
'<div class="card"><h2>장부 기본 설정</h2><div class="form">' +
        '<label class="row"><span>사업 종류 (부가세)</span><select data-k="taxType"><option value="general"' + (G.taxType === "general" ? " selected" : "") + '>일반과세자</option><option value="simple"' + (G.taxType === "simple" ? " selected" : "") + '>간이과세자</option><option value="free"' + (G.taxType === "free" ? " selected" : "") + '>면세사업자</option></select><small class="muted">사업자등록증에 적혀 있어요. 부가세 어림 계산에 써요.</small></label>' +
        (G.taxType === "simple" ? '<label class="row"><span>간이과세자 업종</span><select data-k="simpleRate">' + RATES.map(r => '<option value="' + r[0] + '"' + (Number(G.simpleRate) === r[0] ? " selected" : "") + ">" + r[1] + "</option>").join("") + "</select></label>" : "") +
        '<label class="row"><span>한 달 매출 목표</span><input class="num" data-k="goal" value="' + (G.goal ? App.num(G.goal) : "") + '" placeholder="비워 두면 안 보여요"></label>' +
        '<label class="row"><span>결제 방법</span><input data-k="methods" value="' + esc(G.methods.join(", ")) + '"><small class="muted">쉼표로 나눠 적어요.</small></label>' +
        '<label class="row"><span>매출 마감에 나오는 칸</span><input data-k="salesMethods" value="' + esc(G.salesMethods.join(", ")) + '"><small class="muted">하루 매출을 결제 방법별로 적는 칸이에요. 위 "결제 방법"에 있는 것 중에서 골라 적어요.</small></label>' +
        '<label class="row"><span>거스름돈으로 늘 두는 현금</span><input class="num" data-k="cashFloat" value="' + (G.cashFloat ? App.num(G.cashFloat) : "") + '" placeholder="0"><small class="muted">매출 마감에서 "현금 맞추기"를 할 때 써요. 금고에 늘 넣어 두는 돈이에요.</small></label>' +
        '<label class="row check"><input type="checkbox" data-k="autoPayroll" ' + (G.autoPayroll ? "checked" : "") + '> <span>급여대장을 저장하면 장부에 "인건비"로 저절로 적기</span></label></div></div>';
      else if (part === "cats") el.innerHTML =
        '<div class="card"><h2>들어온 돈 항목</h2>' + catTbl("in") + "<h2 style='margin-top:18px'>나간 돈 항목</h2>" + catTbl("out") +
        '<div class="toolbar"><button class="btn primary" data-add><i data-ic=plus></i> 항목 새로 만들기</button><span class="grow"></span><button class="btn danger" data-reset>처음 항목으로 되돌리기</button></div>' +
        '<p class="muted small">안 쓰는 항목은 "쓰기"를 꺼 두면 고르는 목록에서 사라져요. 이미 적은 기록은 그대로 남아요.</p></div>';
      else el.innerHTML =
        '<div class="card"><h2>거래처</h2><p class="muted small">자주 거래하는 곳을 적어 두면 장부를 적을 때 골라 넣을 수 있어요. 장부에 적은 거래처는 여기 없어도 저절로 목록에 나와요. 사업자등록번호는 거래 내역서에 함께 찍혀요.</p>' +
        '<table class="tbl form-tbl"><thead><tr><th>거래처 이름</th><th>사업자등록번호</th><th>메모</th><th></th></tr></thead><tbody>' +
        (G.parties || []).map((p, i) => '<tr data-p="' + i + '"><td><input data-pk="name" value="' + esc(p.name) + '"></td><td><input data-pk="bizNo" value="' + esc(p.bizNo || "") + '" placeholder="000-00-00000"></td><td><input data-pk="memo" value="' + esc(p.memo || "") + '"></td><td><button class="btn small danger" data-pdel>지우기</button></td></tr>').join("") +
        '</tbody></table><div class="toolbar"><button class="btn" data-padd><i data-ic=plus></i> 거래처 추가</button></div></div>';
    }
    el.onchange = e => {
      const t = e.target, k = t.getAttribute("data-k");
      if (k === "taxType") { G.taxType = t.value; saved(); draw(); return; }
      if (k === "simpleRate") G.simpleRate = Number(t.value);
      else if (k === "goal") G.goal = App.toNum(t.value) || 0;
      else if (k === "cashFloat") G.cashFloat = App.toNum(t.value) || 0;
      else if (k === "methods" || k === "salesMethods") { const a = t.value.split(",").map(x => x.trim()).filter(Boolean); if (!a.length) { App.toast("하나 이상 적어 주세요."); draw(); return; } G[k] = a; }
      else if (k === "autoPayroll") { G.autoPayroll = t.checked; DB.saveSettings(); App.Ledger.syncPayroll(); }
      else if (t.matches("[data-on]")) { G.cats[+t.closest("tr").getAttribute("data-i")].on = t.checked; saved(); draw(); return; }
      else if (t.getAttribute("data-pk")) { const p = G.parties[+t.closest("tr").getAttribute("data-p")]; p[t.getAttribute("data-pk")] = t.value.trim(); }
      else return;
      saved();
    };
    el.onclick = e => {
      const tr = e.target.closest("tr[data-i]"), i = tr ? +tr.getAttribute("data-i") : -1;
      if (e.target.closest("[data-add]")) editCat(null);
      else if (e.target.closest("[data-edit]")) editCat(G.cats[i]);
      else if (e.target.closest("[data-up]") || e.target.closest("[data-down]")) {
        const d = e.target.closest("[data-up]") ? -1 : 1; let j = i + d;
        while (j >= 0 && j < G.cats.length && G.cats[j].kind !== G.cats[i].kind) j += d;
        if (j >= 0 && j < G.cats.length) { const x = G.cats[i]; G.cats[i] = G.cats[j]; G.cats[j] = x; DB.saveSettings(); draw(); }
      }
      else if (e.target.closest("[data-del]")) {
        const c = G.cats[i], n = DB.txns().filter(t => t.cat === c.id).length;
        App.ask("'" + c.name + "' 항목을 지울까요?" + (n ? "\n이 항목으로 적은 기록 " + n + "건은 '기타'로 바뀌어요." : ""), "지우기", true).then(ok => {
          if (!ok) return;
          DB.txns().forEach(t => { if (t.cat === c.id) t.cat = App.Ledger.fallbackCat(t.kind); }); DB.saveTxns();
          G.cats.splice(G.cats.indexOf(c), 1); saved(); draw();
        });
      }
      else if (e.target.closest("[data-reset]")) App.ask("항목을 처음 상태로 되돌릴까요?\n내가 만든 항목은 사라지고, 그 항목으로 적은 기록은 '기타'로 보여요.", "되돌리기", true).then(ok => { if (ok) { G.cats = DB.defaults().ledger.cats; saved(); draw(); } });
      else if (e.target.closest("[data-padd]")) { (G.parties || (G.parties = [])).push({ name: "", bizNo: "", memo: "" }); DB.saveSettings(); draw(); const r = el.querySelectorAll("tr[data-p]"); r[r.length - 1].querySelector("input").focus(); }
      else if (e.target.closest("[data-pdel]")) { G.parties.splice(+e.target.closest("tr").getAttribute("data-p"), 1); saved(); draw(); }
    };
    draw();
  }

  // ───── 근무 기록 ─────
  function workTab(el) {
    const S = DB.settings(), W = S.work;
    function draw() {
      el.innerHTML = '<div class="card"><h2>근무 기록</h2><div class="form">' +
        '<label class="row"><span>근무표를 열면 먼저 보일 것</span><select data-k="inputMode"><option value="days"' + (W.inputMode === "days" ? " selected" : "") + '>일수 (1, 0.5 …)</option><option value="hours"' + (W.inputMode === "hours" ? " selected" : "") + ">시간 (8, 4 …)</option></select></label>" +
        '<label class="row"><span>하루 기본 근무시간</span><input class="num" data-k="dayHours" value="' + W.dayHours + '"><small class="muted">일급인 사람에게 시간만 적었을 때, 시급인 사람에게 일수만 적었을 때 이 값으로 바꿔 계산해요.</small></label>' +
        '<label class="row"><span>한 번 눌러 넣는 일수</span><input data-k="quick" value="' + esc((W.quick || [1, 0.5, 1.5]).join(", ")) + '"><small class="muted">근무표의 "한 번 눌러 넣기" 버튼에 나와요. 쉼표로 나눠 적어요. (예: 1, 0.5, 1.5, 2)</small></label>' +
        '<label class="row"><span>한 주의 시작</span><select data-k="weekStart"><option value="1"' + (W.weekStart ? " selected" : "") + '>월요일</option><option value="0"' + (!W.weekStart ? " selected" : "") + ">일요일</option></select></label>" +
        '<label class="row"><span>자주 가는 근무 장소</span><textarea data-k="sites" rows="4" placeholder="한 줄에 하나씩 적어요">' + esc(W.sites.join("\n")) + "</textarea><small class='muted'>장소 칸에서 골라 넣을 수 있어요.</small></label>" +
        '<label class="row"><span>새 근로자의 기본 구분</span><select data-k="defaultType">' + S.types.map(t => '<option value="' + t.id + '"' + (W.defaultType === t.id ? " selected" : "") + ">" + esc(t.name) + "</option>").join("") + "</select></label>" +
        '<label class="row"><span>새 근로자의 기본 급여 형태</span><select data-k="defaultPayType">' + DB.PAY_TYPES.map(t => '<option value="' + t.id + '"' + (W.defaultPayType === t.id ? " selected" : "") + ">" + t.name + "</option>").join("") + "</select></label></div></div>" +
        '<div class="card"><h2>근로자 구분</h2><p class="muted small">구분에 따라 떼는 세금이 달라져요. (어떤 구분에 어떤 세금을 뗄지는 기초등록 → 계산 방법에서 정해요)</p>' +
        '<table class="tbl"><tbody>' + S.types.map((t, i) => '<tr data-i="' + i + '"><td><input data-tname value="' + esc(t.name) + '"></td><td>' + (["daily", "free", "etc"].indexOf(t.id) >= 0 ? '<span class="tag">기본</span>' : '<button class="btn small danger" data-tdel>지우기</button>') + "</td></tr>").join("") + '</tbody></table><div class="toolbar"><button class="btn" data-tadd><i data-ic=plus></i> 구분 새로 만들기</button></div></div>';
    }
    el.onchange = e => {
      const k = e.target.getAttribute("data-k"), v = e.target.value;
      if (k === "dayHours") W.dayHours = App.toNum(v) || 8;
      else if (k === "quick") { W.quick = v.split(",").map(App.toNum).filter(x => x > 0); if (!W.quick.length) W.quick = [1, 0.5, 1.5]; }
      else if (k === "weekStart") W.weekStart = +v;
      else if (k === "sites") W.sites = v.split("\n").map(s => s.trim()).filter(Boolean);
      else if (k) W[k] = v;
      else if (e.target.matches("[data-tname]")) { const t = S.types[+e.target.closest("tr").getAttribute("data-i")]; if (v.trim()) t.name = v.trim(); }
      else return;
      saved();
    };
    el.onclick = e => {
      if (e.target.closest("[data-tadd]")) { S.types.push({ id: App.uid("t"), name: "새 구분" }); saved(); draw(); }
      const d = e.target.closest("[data-tdel]");
      if (d) { const i = +d.closest("tr").getAttribute("data-i"), t = S.types[i], n = DB.workers().filter(w => w.type === t.id).length;
        if (n) { App.toast("이 구분을 쓰는 근로자가 " + n + "명 있어서 지울 수 없어요."); return; }
        S.types.splice(i, 1); S.items.forEach(it => { if (it.types) it.types = it.types.filter(x => x !== t.id); }); saved(); draw(); }
    };
    draw();
  }

  // ───── 세율·기준값 (해마다 다르게) ─────
  let constYear = "";
  function constsTab(el) {
    const S = DB.settings(), base = String(S.constBase || 2026);
    const fmt = (c, v) => c.pct ? String(Math.round(v * 1e6) / 1e4) : String(v);
    const years = () => [base].concat(Object.keys(S.constYears || {}).filter(y => y !== base).sort());
    function draw() {
      const ys = years(), thisYear = App.today().slice(0, 4);
      if (!constYear || ys.indexOf(constYear) < 0) constYear = ys.indexOf(thisYear) >= 0 ? thisYear : ys.filter(y => y <= thisYear).pop() || base;
      const isBase = constYear === base, def = {}; DB.defaults().consts.forEach(c => def[c.key] = c);
      const now = DB.constsFor(constYear + "-12-31"), prev = isBase ? {} : DB.constsFor((+constYear - 1) + "-12-31"), own = isBase ? {} : (S.constYears[constYear] || {});
      const changed = S.consts.filter(c => !isBase && c.key in own).length;
      el.innerHTML = '<div class="card"><h2>세율·기준값</h2><p class="muted small">세금과 보험료를 계산할 때 쓰는 숫자예요. <b>해마다 다르게</b> 적어 둘 수 있어서, 해가 바뀌어도 지난해 급여는 지난해 숫자로, 올해 급여는 올해 숫자로 계산돼요. (일한 날짜의 해를 따라가요)</p>' +
        '<div class="toolbar"><div class="seg">' + ys.map(y => '<button data-y="' + y + '" class="' + (y === constYear ? "on" : "") + '">' + y + "년" + (y === base ? " (기준)" : "") + '</button>').join("") + '</div><button class="btn small" data-addyear><i data-ic=plus></i> 다음 해 추가</button>' + (isBase ? "" : '<span class="grow"></span><button class="btn small danger" data-delyear>' + constYear + "년 값 지우기</button>") + "</div>" +
        (constYear === "2027" ? '<div class="warn-box"><b>2027년에 더 바뀔 수 있는 것 (2026년 11월 말 기준, 아직 확정 전)</b><ul><li><b>고용보험율</b> 0.9% → 1.0% : 정부가 예고했지만 아직 공포되지 않았어요.</li><li><b>프리랜서세율</b> 3% → 2% : 국회 본회의를 통과하기 전이에요. (일부 직종은 3% 유지)</li></ul>확정되면 아래에서 그 숫자만 고치면 2027년 급여에 바로 반영돼요. 최저시급·국민연금율·장기요양율은 확정된 값으로 넣어 두었어요.</div>' : "") +
        (isBase ? "" : '<p class="info-box">' + constYear + "년에 <b>달라진 값만</b> 고치면 돼요. 고치지 않은 값은 " + (+constYear - 1) + "년 값을 그대로 써요. 지금 " + changed + "개가 달라요.</p>") +
        '<div class="table-wrap"><table class="tbl form-tbl"><thead><tr><th>이름</th><th>' + constYear + "년 값</th><th>설명</th><th></th></tr></thead><tbody>" +
        S.consts.map((c, i) => { const diff = !isBase && c.key in own;
          return '<tr data-i="' + i + '"><td><b>' + esc(c.key) + "</b>" + (diff ? ' <span class="tag blue">' + constYear + "년부터 바뀜</span>" : "") + '</td><td class="nowrap"><input class="num w100" data-v value="' + fmt(c, now[c.key]) + '"> ' + (c.pct ? "%" : "") + "</td><td>" + (def[c.key] || !isBase ? '<span class="muted small">' + esc(c.memo || "") + (diff ? " · " + (+constYear - 1) + "년에는 " + fmt(c, prev[c.key]) + (c.pct ? "%" : "") : "") + "</span>" : '<input data-memo value="' + esc(c.memo || "") + '" placeholder="설명">') + "</td><td>" +
          (isBase ? (def[c.key] ? (Number(def[c.key].value) !== Number(c.value) ? '<button class="btn small" data-back title="처음 값: ' + fmt(c, def[c.key].value) + '">처음 값으로</button>' : "") : '<button class="btn small danger" data-del>지우기</button>')
            : (diff ? '<button class="btn small" data-same>' + (+constYear - 1) + "년과 같게</button>" : "")) + "</td></tr>"; }).join("") +
        "</tbody></table></div>" + (isBase ? '<div class="toolbar"><button class="btn" data-add><i data-ic=plus></i> 기준값 새로 만들기</button></div><p class="muted small">새로 만든 기준값은 "계산 방법"의 식에서 이름으로 불러 쓸 수 있어요.</p>' : "") +
        '<p class="muted small">보험료율과 최저임금은 보통 해마다 바뀌어요. 새해 값이 정해지면 "다음 해 추가"를 눌러 미리 적어 두세요. 사람마다 시급이 바뀌는 날은 급여 → 근로자 등록에서 그 사람을 눌러 적어요.</p></div>';
    }
    el.onchange = e => {
      const tr = e.target.closest("tr[data-i]"); if (!tr) return;
      const c = S.consts[+tr.getAttribute("data-i")], isBase = constYear === base;
      if (e.target.matches("[data-v]")) {
        let v = App.toNum(String(e.target.value).replace("%", "")); if (v === null) { App.toast("숫자를 적어 주세요."); draw(); return; }
        v = c.pct ? Math.round(v * 1e4) / 1e6 : v;
        if (isBase) c.value = v;
        else {
          const o = S.constYears[constYear] || (S.constYears[constYear] = {});
          delete o[c.key];
          if (DB.constsFor(constYear + "-12-31")[c.key] !== v) o[c.key] = v; // 지난해와 다를 때만 적어 둔다
        }
      } else if (e.target.matches("[data-memo]")) c.memo = e.target.value.trim();
      saved(); draw();
    };
    el.onclick = e => {
      const tr = e.target.closest("tr[data-i]"), i = tr ? +tr.getAttribute("data-i") : -1;
      const y = e.target.closest("[data-y]");
      if (y) { constYear = y.getAttribute("data-y"); draw(); }
      else if (e.target.closest("[data-addyear]")) { const ys = years(), ny = String(+ys[ys.length - 1] + 1); S.constYears[ny] = S.constYears[ny] || {}; constYear = ny; saved(); draw(); }
      else if (e.target.closest("[data-delyear]")) App.ask(constYear + "년에 따로 적어 둔 값을 지울까요?\n" + constYear + "년 급여는 그 전 해의 숫자로 계산돼요.", "지우기", true).then(ok => { if (ok) { delete S.constYears[constYear]; constYear = ""; saved(); draw(); } });
      else if (e.target.closest("[data-same]")) { delete S.constYears[constYear][S.consts[i].key]; saved(); draw(); }
      else if (e.target.closest("[data-back]")) { S.consts[i].value = DB.defaults().consts.filter(c => c.key === S.consts[i].key)[0].value; saved(); draw(); }
      else if (e.target.closest("[data-del]")) { const k = S.consts[i].key; S.consts.splice(i, 1); Object.keys(S.constYears).forEach(yy => delete S.constYears[yy][k]); saved(); draw(); }
      else if (e.target.closest("[data-add]")) App.modal({ title: "기준값 새로 만들기", body: '<div class="form"><label class="row"><span>이름</span><input data-n placeholder="띄어쓰기 없이 (예: 식대한도)"></label><label class="row"><span>값</span><input class="num" data-v placeholder="예: 200000"></label><label class="row check"><input type="checkbox" data-p> <span>퍼센트(%)로 적기</span></label><label class="row"><span>설명</span><input data-m></label></div>', buttons: [{ label: "취소" }, { label: "만들기", primary: true, onClick(m) {
        const n = Calc.varName(m.body.querySelector("[data-n]").value), v = App.toNum(m.body.querySelector("[data-v]").value), p = m.body.querySelector("[data-p]").checked;
        if (!n || v === null) { App.toast("이름과 값을 적어 주세요."); return; }
        if (S.consts.some(c => c.key === n)) { App.toast("같은 이름이 이미 있어요."); return; }
        S.consts.push({ key: n, value: p ? v / 100 : v, pct: p, memo: m.body.querySelector("[data-m]").value.trim() }); m.close(); saved(); draw();
      } }] });
    };
    draw();
  }

  // ───── 계산 방법 ─────
  function itemsTab(el) {
    const S = DB.settings();
    const typeNames = it => !it.types || !it.types.length ? "모두" : it.types.map(DB.typeName).filter(Boolean).join(", ");
    function editItem(it) {
      const isNew = !it;
      it = it || { id: App.uid("i"), name: "", kind: "ded", formula: "", types: [], on: true, memo: "" };
      const vl = Calc.varList(S);
      const chip = (n, t) => '<button class="chip" data-ins="' + esc(n) + '" title="' + esc(t || "") + '">' + esc(n) + "</button>";
      const body = document.createElement("div");
      body.innerHTML = '<div class="form">' +
        '<label class="row"><span>이름</span><input data-n value="' + esc(it.name) + '" placeholder="예: 주휴수당"></label>' +
        '<label class="row"><span>종류</span><select data-k><option value="pay"' + (it.kind === "pay" ? " selected" : "") + '>주는 돈 (지급)</option><option value="ded"' + (it.kind === "ded" ? " selected" : "") + ">떼는 돈 (공제)</option></select></label>" +
        '<div class="row"><span>누구에게</span><div>' + S.types.map(t => '<label class="check"><input type="checkbox" data-t="' + t.id + '" ' + (it.types && it.types.indexOf(t.id) >= 0 ? "checked" : "") + "> " + esc(t.name) + "</label> ").join("") + '<small class="muted">아무것도 고르지 않으면 모두에게 적용해요.</small></div></div>' +
        '<label class="row check"><input type="checkbox" data-nt ' + (it.nontax ? "checked" : "") + '> <span>세금을 매기지 않는 돈 (주는 돈일 때만)</span></label>' +
        '<label class="row"><span>계산식</span><textarea data-f rows="3" spellcheck="false">' + esc(it.formula) + "</textarea></label>" +
        '<label class="row"><span>설명</span><input data-m value="' + esc(it.memo || "") + '" placeholder="급여 자세히 보기와 명세서에 나와요"></label></div>' +
        '<div class="help-box"><b>식에 쓸 수 있는 이름</b> <span class="muted small">(누르면 식에 들어가요. 마우스를 올리면 뜻이 보여요)</span>' +
        '<div class="chips">' + vl.base.map(v => chip(v[0], v[1])).join("") + '</div><div class="chips">' + vl.consts.map(v => chip(v[0], v[1])).join("") + '</div><div class="chips">' + vl.items.map(v => chip(v, "앞에서 계산된 항목의 금액")).join("") + '</div>' +
        '<div class="chips">' + [["일별합( )", "괄호 안의 식을 날마다 계산해서 모두 더해요"], ["if( , , )", "if(조건, 맞을 때, 아닐 때)"], ["max( , )", "둘 중 큰 값"], ["min( , )", "둘 중 작은 값"], ["십원절사( )", "10원 아래를 버려요"], ["원절사( )", "1원 아래를 버려요"], ["반올림( )", ""], ["소액부징수( , 소액부징수기준)", "기준보다 적으면 0원"]].map(v => chip(v[0], v[1])).join("") + "</div>" +
        '<p class="muted small">더하기 +, 빼기 -, 곱하기 *, 나누기 /, 괄호 ( ) 를 쓸 수 있어요. 2.7% 처럼 퍼센트로 적어도 돼요.</p></div>' +
        '<div class="test-box"><b>시험해 보기</b> 하루 <input class="num w100" data-tr value="200000">원씩 <input class="num w60" data-td value="10">일 일한 <select data-tt>' + S.types.map(t => '<option value="' + t.id + '">' + esc(t.name) + "</option>").join("") + '</select> 이라면 → <b data-out></b></div>';
      const fEl = body.querySelector("[data-f]"), out = body.querySelector("[data-out]");
      if (it.types && it.types.length) body.querySelector("[data-tt]").value = it.types[0];
      function read() {
        return { id: it.id, name: body.querySelector("[data-n]").value.trim(), kind: body.querySelector("[data-k]").value, formula: fEl.value.trim(), memo: body.querySelector("[data-m]").value.trim(),
          types: Array.prototype.filter.call(body.querySelectorAll("[data-t]"), c => c.checked).map(c => c.getAttribute("data-t")), nontax: body.querySelector("[data-nt]").checked, on: it.on !== false };
      }
      function test() {
        const cur = read(); if (!cur.name) cur.name = "시험항목";
        const S2 = Object.assign({}, S, { items: isNew ? S.items.concat([cur]) : S.items.map(x => x === it ? cur : x) });
        const w = { id: "t", name: "시험", type: body.querySelector("[data-tt]").value, payType: "daily", rate: App.toNum(body.querySelector("[data-tr]").value) || 0 };
        const n = Math.min(31, Math.max(1, App.toNum(body.querySelector("[data-td]").value) || 1)), recs = [];
        for (let d = 1; d <= n; d++) recs.push({ date: "2026-01-" + App.pad2(d), wid: "t", days: 1 });
        const r = Calc.compute(w, recs, S2, {}), l = r.lines.filter(x => x.id === cur.id)[0];
        if (!cur.formula) { out.textContent = "식을 적어 주세요"; out.className = "bad-text"; return false; }
        if (!l) { out.textContent = "이 구분에는 적용되지 않아요"; out.className = "muted"; return true; }
        if (l.error) { out.textContent = "틀린 식이에요: " + l.error; out.className = "bad-text"; return false; }
        out.textContent = App.won(l.amount); out.className = "ok-text"; return true;
      }
      body.addEventListener("input", test); body.addEventListener("change", test);
      body.addEventListener("click", e => {
        const c = e.target.closest("[data-ins]"); if (!c) return;
        e.preventDefault();
        const t = c.getAttribute("data-ins"), s = fEl.selectionStart, en = fEl.selectionEnd;
        fEl.value = fEl.value.slice(0, s) + t + fEl.value.slice(en); fEl.focus();
        const p = t.indexOf("( ") >= 0 ? s + t.indexOf("( ") + 1 : s + t.length; fEl.setSelectionRange(p, p); test();
      });
      test();
      const btns = [{ label: "취소" }, { label: "저장", primary: true, onClick(m) {
        const cur = read();
        if (!cur.name) { App.toast("이름을 적어 주세요."); return; }
        if (!test()) { App.toast("계산식을 고쳐 주세요."); return; }
        if (isNew) S.items.push(cur); else Object.assign(it, cur);
        m.close(); saved(); draw();
      } }];
      if (!isNew && it.id !== "basic") btns.unshift({ label: "지우기", danger: true, left: true, onClick(m) { App.ask("'" + it.name + "' 항목을 지울까요?", "지우기", true).then(ok => { if (ok) { S.items.splice(S.items.indexOf(it), 1); m.close(); saved(); draw(); } }); } });
      App.modal({ title: isNew ? "계산 항목 새로 만들기" : "계산 항목 고치기", body, wide: true, buttons: btns });
    }
    function draw() {
      const list = kind => S.items.map((it, i) => it.kind !== kind ? "" : '<tr data-i="' + i + '" class="' + (it.on === false ? "dim" : "") + '"><td><input type="checkbox" data-on ' + (it.on !== false ? "checked" : "") + (it.id === "basic" ? " disabled" : "") + "></td><td><b>" + esc(it.name) + '</b><br><small class="muted">' + esc(it.memo || "") + "</small></td><td>" + esc(typeNames(it)) + '</td><td><code class="formula">' + esc(it.formula) + '</code></td><td class="nowrap"><button class="btn icon mini" data-up><i data-ic=up></i></button><button class="btn icon mini" data-down><i data-ic=down></i></button> <button class="btn small" data-edit>고치기</button></td></tr>').join("");
      const head = "<thead><tr><th>쓰기</th><th>이름</th><th>누구에게</th><th>계산식</th><th></th></tr></thead>";
      el.innerHTML = '<div class="card"><h2>계산 방법</h2><p class="muted small">급여를 계산하는 식이에요. 처음에는 지금 세법에 맞춰져 있어요. 위에서부터 차례로 계산하고, 앞에서 계산한 항목을 뒤의 식에서 이름으로 쓸 수 있어요. 필요 없는 항목은 "쓰기"를 꺼 두세요.</p>' +
        "<h3>주는 돈 (지급)</h3><div class='table-wrap'><table class='tbl'>" + head + "<tbody>" + list("pay") + "</tbody></table></div>" +
        "<h3>떼는 돈 (공제)</h3><div class='table-wrap'><table class='tbl'>" + head + "<tbody>" + list("ded") + "</tbody></table></div>" +
        '<div class="toolbar"><button class="btn primary" data-add><i data-ic=plus></i> 계산 항목 새로 만들기</button><span class="grow"></span><button class="btn danger" data-reset>처음 계산 방법으로 되돌리기</button></div></div>' +
        '<div class="card"><h2>직접 금액을 적는 항목</h2><p class="muted small">식대, 가불금처럼 그때그때 금액이 다른 것들이에요. 급여 계산에서 사람을 누르면 금액을 적을 수 있어요.</p>' +
        '<table class="tbl form-tbl"><thead><tr><th>이름</th><th>종류</th><th>세금</th><th></th></tr></thead><tbody>' +
        S.extras.map((x, i) => '<tr data-x="' + i + '"><td><input data-xn value="' + esc(x.name) + '"></td><td><select data-xk><option value="pay"' + (x.kind === "pay" ? " selected" : "") + '>주는 돈</option><option value="ded"' + (x.kind === "ded" ? " selected" : "") + ">떼는 돈</option></select></td><td>" + (x.kind === "pay" ? '<label class="check"><input type="checkbox" data-xt ' + (x.nontax ? "checked" : "") + "> 세금 안 매김</label>" : "") + '</td><td><button class="btn small danger" data-xdel>지우기</button></td></tr>').join("") +
        '</tbody></table><div class="toolbar"><button class="btn" data-xadd><i data-ic=plus></i> 항목 새로 만들기</button></div></div>';
    }
    el.onclick = e => {
      const tr = e.target.closest("tr[data-i]"), i = tr ? +tr.getAttribute("data-i") : -1;
      if (e.target.closest("[data-add]")) editItem(null);
      else if (e.target.closest("[data-edit]")) editItem(S.items[i]);
      else if (e.target.closest("[data-up]") || e.target.closest("[data-down]")) {
        const d = e.target.closest("[data-up]") ? -1 : 1; let j = i + d;
        while (j >= 0 && j < S.items.length && S.items[j].kind !== S.items[i].kind) j += d;
        if (j >= 0 && j < S.items.length) { const t = S.items[i]; S.items[i] = S.items[j]; S.items[j] = t; DB.saveSettings(); draw(); }
      }
      else if (e.target.closest("[data-reset]")) App.ask("계산 항목과 식을 처음 상태로 되돌릴까요?\n내가 만든 계산 항목은 사라져요. (세율·기준값은 그대로예요)", "되돌리기", true).then(ok => { if (ok) { S.items = DB.defaults().items; saved(); draw(); } });
      else if (e.target.closest("[data-xadd]")) { S.extras.push({ id: App.uid("x_"), name: "새 항목", kind: "pay", nontax: false }); saved(); draw(); }
      else if (e.target.closest("[data-xdel]")) { S.extras.splice(+e.target.closest("tr").getAttribute("data-x"), 1); saved(); draw(); }
    };
    el.onchange = e => {
      const t = e.target;
      if (t.matches("[data-on]")) { S.items[+t.closest("tr").getAttribute("data-i")].on = t.checked; saved(); draw(); return; }
      const xr = t.closest("tr[data-x]"); if (!xr) return;
      const x = S.extras[+xr.getAttribute("data-x")];
      if (t.matches("[data-xn]")) { if (t.value.trim()) x.name = t.value.trim(); }
      else if (t.matches("[data-xk]")) { x.kind = t.value; if (x.kind === "ded") x.nontax = false; }
      else if (t.matches("[data-xt]")) x.nontax = t.checked;
      saved(); draw();
    };
    draw();
  }

  // ───── 기능 켜고 끄기 ─────
  function featTab(el) {
    const S = DB.settings(), F = S.features;
    const tg = (k, label, memo) => '<label class="switch-row"><input type="checkbox" data-f="' + k + '" ' + (F[k] ? "checked" : "") + "><div><b>" + label + '</b><br><small class="muted">' + memo + "</small></div></label>";
    el.innerHTML = '<div class="card"><h2>기능 켜고 끄기</h2><p class="muted small">쓰지 않는 것은 꺼 두면 화면이 더 간단해져요. 꺼도 적어 둔 내용은 지워지지 않아요.</p>' +
      tg("site", "근무 장소 칸", "근무 기록에 장소를 적는 칸") + tg("memo", "메모 칸", "근무 기록에 메모를 적는 칸") + tg("rate", "그날 단가 칸", "평소와 다른 금액으로 일한 날, 그날만 단가를 바꾸는 칸") +
      tg("alertMinWage", "최저임금 알림", "시급으로 바꿨을 때 최저임금보다 적으면 알려 줘요") + tg("alertIns", "국민연금·건강보험 알림", "한 달에 정해진 날 수 이상 일한 사람을 알려 줘요") + tg("alertLong", "오래 일한 사람 알림", "같은 사람이 3개월 넘게 이어서 일하면 알려 줘요 (일용직 세금 방식을 쓸 수 없게 될 수 있어요)") +
      tg("alertLabor", "인건비 비율 알림", "이번 달 인건비 비율이 목표보다 높으면 홈에서 알려 줘요 (목표는 회계 → 인건비 비율에서 정해요)") +
      tg("alertSlip", "급여명세서 알림", "급여 주는 날이 지났는데 명세서를 안 준 사람이 있으면 알려 줘요") +
      tg("motion", "부드러운 움직임", "버튼, 메뉴, 작은 창, 화면이 바뀔 때 아이폰처럼 스르륵 움직여요. 컴퓨터가 느리거나 움직임이 싫으면 꺼 두세요") + "</div>" +
      '<div class="card"><h2>메뉴 보이기</h2><p class="muted small">쓰지 않는 메뉴는 꺼 두면 위쪽·왼쪽 메뉴와 메뉴 찾기에서 사라져요. 한 묶음을 모두 끄면 그 큰 메뉴도 사라져요. 꺼도 적어 둔 내용은 지워지지 않아요.</p>' +
      App.MENU.filter(m => m.id !== "home" && m.id !== "set").map(m => '<h3>' + esc(m.name) + '</h3><div class="menu-toggles">' + m.groups.map(g => '<div><div class="muted small">' + esc(g.name) + "</div>" + g.items.map(it => '<label class="check"><input type="checkbox" data-menu="' + it.id + '" ' + (F.menu[it.id] === false ? "" : "checked") + "> " + App.icon(it.icon) + " " + esc(it.name) + "</label>").join("") + "</div>").join("") + "</div>").join("") + "</div>";
    el.onchange = e => {
      const f = e.target.getAttribute("data-f"), m = e.target.getAttribute("data-menu");
      if (f) F[f] = e.target.checked; else if (m) F.menu[m] = e.target.checked; else return;
      DB.saveSettings(); App.toast("저장했어요.", 1200);
      if (f === "motion") App.applyMotion();
      if (m && App.drawMenu) App.drawMenu();
    };
  }

  // ───── 자료 관리 ─────
  function dataTab(el) {
    let size = 0; App.store.keys().forEach(k => { size += (JSON.stringify(App.store.get(k, "")) || "").length; });
    el.innerHTML = '<div class="card"><h2>프로그램 정보</h2><p>버전: <b>' + esc(window.APP_VERSION) + "</b></p>" +
      '<p class="muted small">지금은 시험 단계라서, 적은 내용이 <b>이 컴퓨터의 이 인터넷 창(브라우저) 안에만</b> 저장돼요. 다른 컴퓨터나 다른 브라우저에서는 보이지 않아요. 인터넷 사용 기록을 지우면 함께 지워질 수 있으니, 아래 "백업 파일 내려받기"를 가끔 눌러 두세요.</p>' +
      "<p class='muted small'>지금 저장된 양: 장부 " + DB.txns().length + "건 · 근로자 " + DB.workers().length + "명 · 근무 기록 " + DB.records().length + "개 · 급여대장 " + DB.payrolls().length + "개 · 약 " + App.num(size / 1024) + "KB (5,000KB까지 쓸 수 있어요)</p></div>" +
      '<div class="card"><h2>백업과 되살리기</h2><div class="toolbar"><button class="btn primary" data-backup>백업 파일 내려받기</button><label class="btn">백업 파일로 되살리기<input type="file" accept=".json" data-restore hidden></label></div>' +
      '<p class="muted small">백업 파일 하나에 설정, 장부, 근로자, 근무 기록, 급여대장이 모두 들어 있어요. 다른 컴퓨터로 옮길 때도 이 파일을 쓰면 돼요.</p></div>' +
      '<div class="card"><h2>3개월 예시 자료 (한빛식당)</h2><p>식당 사장님이 <b>2026년 11월 ~ 2027년 1월</b> 석 달 동안 쓴 것처럼 만든 자료예요. 거래처, 근로자 8명, 근무 기록, 매출 마감, 지출, 외상, 급여대장 3개가 들어 있고, 모든 메뉴에서 볼 수 있어요.</p><div class="toolbar"><button class="btn primary" data-demo>3개월 예시 자료 불러오기</button></div><p class="muted small">불러오면 <b>지금 있는 내용이 모두 예시 자료로 바뀌어요.</b> 지금 자료를 남기려면 먼저 위에서 백업 파일을 내려받아 두세요.</p></div>' +
      '<div class="card"><h2>연습용 자료</h2><div class="toolbar"><button class="btn" data-sample>연습용 자료 넣기</button></div><p class="muted small">가짜 근로자 4명, 이번 달 근무 기록, 이번 달 가게 장부를 넣어서 바로 써 볼 수 있어요.</p></div>' +
      '<div class="card"><h2>모두 지우기</h2><div class="toolbar"><button class="btn danger" data-clear="data">장부·근로자·근무 기록·급여대장 지우기</button><button class="btn danger" data-clear="all">설정까지 모두 지우고 처음으로</button></div><p class="muted small">지우면 되돌릴 수 없어요. 먼저 백업 파일을 내려받아 두세요.</p></div>';
    el.onclick = e => {
      if (e.target.closest("[data-backup]")) App.download("급여관리_백업_" + App.today() + ".json", JSON.stringify(DB.exportAll()), "application/json");
      else if (e.target.closest("[data-demo]")) App.loadDemo();
      else if (e.target.closest("[data-sample]")) { DB.addSample(); App.Ledger.addSample(); App.toast("연습용 자료를 넣었어요."); App.refresh(); }
      else { const c = e.target.closest("[data-clear]"); if (c) { const all = c.getAttribute("data-clear") === "all";
        App.ask(all ? "설정까지 모두 지우고 처음 상태로 돌아갈까요?\n되돌릴 수 없어요." : "장부, 근로자, 근무 기록, 급여대장을 모두 지울까요?\n(설정은 남아요) 되돌릴 수 없어요.", "모두 지우기", true).then(ok => { if (ok) { DB.clearAll(!all); App.toast("지웠어요."); if (App.drawMenu) App.drawMenu(); App.refresh(); } }); } }
    };
    el.onchange = e => {
      if (!e.target.matches("[data-restore]")) return;
      const f = e.target.files[0]; if (!f) return;
      f.text().then(t => {
        let obj; try { obj = JSON.parse(t); } catch (err) { throw new Error("백업 파일을 읽을 수 없어요."); }
        if (!obj || obj.app !== "daily-payroll") throw new Error("이 프로그램에서 만든 백업 파일이 아니에요.");
        return App.ask("백업 파일(" + String(obj.date || "").slice(0, 10) + ")로 되살릴까요?\n지금 있는 내용은 백업 파일의 내용으로 모두 바뀌어요.", "되살리기", true).then(ok => { if (ok) { DB.importAll(obj); App.toast("되살렸어요."); if (App.drawMenu) App.drawMenu(); App.refresh(); } });
      }).catch(err => App.toast(err.message, 4000));
    };
  }

  App.screen("base/company", companyTab);
  App.screen("base/consts", constsTab);
  App.screen("base/items", itemsTab);
  App.screen("acct/cats", el => ledgerTab(el, "cats"));
  App.screen("acct/parties", el => ledgerTab(el, "parties"));
  App.screen("pay/fields", fieldsTab);
  App.screen("pay/depts", deptsTab);
  App.screen("set/ledger", el => ledgerTab(el, "basic"));
  App.screen("set/work", workTab);
  App.screen("set/features", featTab);
  App.screen("set/data", dataTab);
})();
