// 급여 > 기초등록 > 근로계약서 (pay/contract)
// 고용노동부 표준근로계약서 모양으로 근로자 정보를 채워 쓰고, 인쇄·PDF·그림으로 보낸다.
// 저장: DB.contracts() = [{ id, wid, kind, made(쓴 날), given(준 날), from, to, place, job, s, e, bs, be, days, hol, sched, wageType, rate, bonus, bonusAmt, extra, payDay, payHow, ins, parent, famDoc, consent, memo, snap }]
(function () {
  const DB = App.DB, esc = App.esc;
  const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
  const KINDS = [
    { id: "std", name: "기간 없음 (정규)", title: "표준근로계약서", sub: "기간의 정함이 없는 경우", memo: "끝나는 날 없이 계속 일하는 사람" },
    { id: "fixed", name: "기간 있음 (계약직)", title: "표준근로계약서", sub: "기간의 정함이 있는 경우", memo: "일하는 기간이 정해진 사람 (예: 3개월, 1년)" },
    { id: "part", name: "단시간 (아르바이트)", title: "단시간근로자 표준근로계약서", sub: "", memo: "정해진 요일·시간만 일하는 아르바이트. 요일마다 몇 시간 일하는지 꼭 적어야 해요" },
    { id: "daily", name: "일용직 (하루하루)", title: "일용근로자 표준근로계약서", sub: "", memo: "일한 날만 일당을 받는 사람" },
    { id: "minor", name: "18세 미만 (연소근로자)", title: "연소근로자(18세 미만인 자) 표준근로계약서", sub: "", memo: "18세가 안 된 사람. 가족관계증명서와 부모님(친권자) 동의서를 받아 두어야 해요" }
  ];
  const kindOf = id => KINDS.filter(k => k.id === id)[0] || KINDS[0];
  const WAGE = { daily: "일급", hourly: "시급", weekly: "주급", monthly: "월급" };

  // 문서 모양 (화면·인쇄·그림이 모두 같이 쓴다)
  const CSS = ".ct-doc{font-size:14px;line-height:1.75;color:#111}.ct-doc h1{text-align:center;font-size:22px;margin:0 0 2px;letter-spacing:.04em}" +
    ".ct-doc .sub{text-align:center;color:#444;margin:0 0 18px;font-size:13px}.ct-doc .lead{margin:0 0 14px}" +
    ".ct-doc .it{margin:7px 0;padding-left:1.4em;text-indent:-1.4em}.ct-doc .sl{margin:2px 0 2px 1.4em}" +
    ".ct-doc table.sch{border-collapse:collapse;width:100%;margin:6px 0;font-size:13px}.ct-doc table.sch th,.ct-doc table.sch td{border:1px solid #555;padding:4px 5px;text-align:center}.ct-doc table.sch th{background:#f0f2f5}" +
    ".ct-doc .date{text-align:center;margin:22px 0 12px;font-size:15px}.ct-doc table.sign{border-collapse:collapse;width:100%;font-size:13.5px;margin:0 0 8px}" +
    ".ct-doc table.sign th{width:76px;border:1px solid #555;background:#f6f6f8;padding:4px;text-align:center}.ct-doc table.sign td{border:1px solid #555;padding:5px 10px;text-align:left}" +
    ".ct-doc .copy{text-align:right;font-size:12px;color:#666;margin:0 0 6px}.ct-doc .pg{margin-top:36px;padding-top:24px;border-top:2px dashed #ccc;break-before:page;page-break-before:always}" +
    "@media print{.ct-doc .pg{border-top:0;margin-top:0;padding-top:0}.ct-doc{font-size:12.5px}}";
  (function () { const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); })();

  // ───── 시간 계산 ─────
  const tm = v => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? +m[1] * 60 + +m[2] : null; };
  const span = (s, e) => { const a = tm(s), b = tm(e); if (a === null || b === null) return 0; return b > a ? b - a : b + 1440 - a; };
  // 요일마다 [{ d, s, e, b(쉬는 분), h(일하는 시간) }] — 단시간은 요일별 표, 나머지는 같은 시간
  function dayRows(c) {
    if (c.kind === "part" && c.sched) return DAYS.filter(d => c.sched[d] && c.sched[d].on).map(d => { const x = c.sched[d]; const b = Number(x.b) || 0; return { d, s: x.s, e: x.e, b, h: Math.max(0, span(x.s, x.e) - b) / 60 }; });
    const b = c.bs && c.be ? span(c.bs, c.be) : 0, h = Math.max(0, span(c.s, c.e) - b) / 60;
    return (c.days || []).map(d => ({ d, s: c.s, e: c.e, b, h }));
  }
  const weekHours = c => dayRows(c).reduce((s, r) => s + r.h, 0);
  const hstr = h => (Math.round(h * 100) / 100) + "시간";
  // 밤 10시 ~ 아침 6시에 일하는지
  function nightWork(c) {
    return dayRows(c).some(r => { const a = tm(r.s); if (a === null) return false; const len = span(r.s, r.e); for (let t = a; t < a + len; t += 30) { const m = t % 1440; if (m >= 1320 || m < 360) return true; } return false; });
  }
  // 만 나이 (그 날짜에)
  function age(birth, at) {
    const b = App.normDate(birth); if (!b) return null;
    const d = at || App.today();
    let a = +d.slice(0, 4) - +b.slice(0, 4);
    if (d.slice(5) < b.slice(5)) a--;
    return a;
  }
  // 시급으로 바꾸면 얼마인지 (최저임금 비교용)
  function hourly(c) {
    const r = Number(c.rate) || 0, wh = weekHours(c), rows = dayRows(c);
    if (!r) return 0;
    if (c.wageType === "hourly") return r;
    if (c.wageType === "daily") { const h = rows.length ? rows[0].h : 8; return h ? r / h : 0; }
    const hol = wh >= 15 ? Math.min(8, wh / 40 * 8) : 0; // 주휴 시간
    if (c.wageType === "weekly") return (wh + hol) ? r / (wh + hol) : 0;
    if (c.wageType === "monthly") { const mh = (wh + hol) * 365 / 7 / 12; return mh ? r / mh : 0; }
    return 0;
  }

  // ───── 새 계약서 기본값 ─────
  function suggestKind(w) {
    if (!w) return "part";
    const a = age(w.birth); if (a !== null && a < 18) return "minor";
    if (w.type === "daily" && w.payType === "daily") return "daily";
    if (w.payType === "hourly") return "part";
    if (w.type === "daily") return "daily";
    return "std";
  }
  function fillFromWorker(c, w) {
    if (!w) return;
    c.wid = w.id;
    c.wageType = w.payType || "hourly";
    c.rate = DB.rateAt(w, c.from || App.today());
    const daily = c.kind === "daily";
    c.ins = { emp: true, acc: true, pen: !daily, hea: !daily };
  }
  function blank(w) {
    const S = DB.settings(), co = S.company, t = App.today();
    const c = {
      id: "", wid: "", kind: suggestKind(w), made: t, given: "", from: (w && w.startDate) || t, to: "",
      place: co.address ? co.name + " (" + co.address + ")" : (co.name || ""), job: "",
      days: ["월", "화", "수", "목", "금"], s: "09:00", e: "18:00", bs: "12:00", be: "13:00", hol: "일", sched: null,
      wageType: "hourly", rate: 0, bonus: false, bonusAmt: 0, extra: "", payDay: S.work.payDay || "매월 10일", payHow: "bank",
      ins: { emp: true, acc: true, pen: true, hea: true }, parent: { name: "", birth: "", addr: "", phone: "", rel: "부" }, famDoc: false, consent: false, memo: ""
    };
    fillFromWorker(c, w);
    if (c.kind === "part") ensureSched(c);
    return c;
  }
  function ensureSched(c) {
    if (c.sched) return;
    c.sched = {};
    DAYS.forEach(d => c.sched[d] = { on: (c.days || []).indexOf(d) >= 0, s: c.s || "09:00", e: c.e || "18:00", b: c.bs && c.be ? span(c.bs, c.be) : 60 });
  }

  // ───── 문서 만들기 ─────
  const dk = d => { const x = App.normDate(d); return x ? +x.slice(0, 4) + "년 " + (+x.slice(5, 7)) + "월 " + (+x.slice(8)) + "일" : "&nbsp;&nbsp;&nbsp;&nbsp;년&nbsp;&nbsp;&nbsp;&nbsp;월&nbsp;&nbsp;&nbsp;&nbsp;일"; };
  const box = on => (on ? "■" : "□");
  const v = (x, fb) => (x !== undefined && x !== null && String(x).trim() !== "" ? esc(x) : (fb || "&nbsp;".repeat(18)));
  function snapOf(c) { const w = DB.worker(c.wid); return w ? { name: w.name, birth: w.birth || "", address: w.address || "", phone: w.phone || "" } : (c.snap || { name: "", birth: "", address: "", phone: "" }); }

  function doc(c, copyLabel) {
    const S = DB.settings(), co = S.company, k = kindOf(c.kind), p = snapOf(c);
    const boss = co.name || "", rows = dayRows(c);
    const out = [];
    let n = 0; const it = (t, body) => out.push('<p class="it"><b>' + (++n) + ". " + t + "</b> : " + body + "</p>");
    if (copyLabel) out.push('<p class="copy">' + esc(copyLabel) + "</p>");
    out.push("<h1>" + esc(k.title) + "</h1>" + (k.sub ? '<p class="sub">(' + esc(k.sub) + ")</p>" : '<p class="sub"></p>'));
    out.push('<p class="lead"><b>' + v(boss) + '</b>(이하 "사업주"라 함)과(와) <b>' + v(p.name) + '</b>(이하 "근로자"라 함)은 다음과 같이 근로계약을 체결한다.</p>');
    if (c.kind === "std" || (c.kind !== "fixed" && !c.to)) it("근로개시일", dk(c.from) + "부터");
    else it("근로계약기간", dk(c.from) + "부터 " + dk(c.to) + "까지");
    it("근무장소", v(c.place));
    it("업무의 내용", v(c.job));
    if (c.kind === "part") {
      out.push('<p class="it"><b>' + (++n) + '. 근로일 및 근로일별 근로시간</b></p>');
      const cols = DAYS.filter(d => c.sched && c.sched[d] && c.sched[d].on);
      out.push('<table class="sch"><tr><th></th>' + cols.map(d => "<th>" + d + "요일</th>").join("") + "</tr>" +
        "<tr><th>근로시간</th>" + cols.map(d => { const r = rows.filter(x => x.d === d)[0]; return "<td>" + (r ? hstr(r.h) : "") + "</td>"; }).join("") + "</tr>" +
        "<tr><th>시업</th>" + cols.map(d => "<td>" + esc(c.sched[d].s || "") + "</td>").join("") + "</tr>" +
        "<tr><th>종업</th>" + cols.map(d => "<td>" + esc(c.sched[d].e || "") + "</td>").join("") + "</tr>" +
        "<tr><th>휴게시간</th>" + cols.map(d => "<td>" + (Number(c.sched[d].b) ? c.sched[d].b + "분" : "없음") + "</td>").join("") + "</tr></table>");
      out.push('<p class="sl">○ 주휴일 : 매주 ' + esc(c.hol) + "요일 (1주 근로시간이 15시간 이상이고 정해진 날을 모두 일한 경우 유급)</p>");
    } else {
      it("소정근로시간", esc(c.s || "  :  ") + "부터 " + esc(c.e || "  :  ") + "까지 (휴게시간 : " + (c.bs && c.be ? esc(c.bs) + " ~ " + esc(c.be) : "없음") + ")");
      if (c.kind === "daily") it("근무일/휴일", "매주 " + (c.days || []).length + "일(" + esc((c.days || []).join("·")) + ") 또는 사업주와 근로자가 정한 날 근무, 주휴일 매주 " + esc(c.hol) + "요일(해당자에 한함)<br>※ 주휴일은 1주간 소정근로일을 모두 근로한 경우에 주당 1일을 유급으로 부여");
      else it("근무일/휴일", "매주 " + (c.days || []).length + "일(" + esc((c.days || []).join("·")) + ") 근무, 주휴일 매주 " + esc(c.hol) + "요일");
    }
    out.push('<p class="it"><b>' + (++n) + ". 임 금</b></p>");
    out.push('<p class="sl">- ' + (WAGE[c.wageType] || "시급") + " : " + (Number(c.rate) ? App.num(c.rate) : "&nbsp;".repeat(10)) + "원</p>");
    out.push('<p class="sl">- 상여금 : 있음 ' + box(c.bonus) + (c.bonus && Number(c.bonusAmt) ? " (" + App.num(c.bonusAmt) + "원)" : "") + ", 없음 " + box(!c.bonus) + "</p>");
    out.push('<p class="sl">- 기타급여(제수당 등) : 있음 ' + box(!!String(c.extra || "").trim()) + (String(c.extra || "").trim() ? " (" + esc(c.extra) + ")" : "") + ", 없음 " + box(!String(c.extra || "").trim()) + "</p>");
    if (c.kind === "part" && co.size5) out.push('<p class="sl">- 초과근로에 대한 가산임금률 : 50% (근로하기로 정한 시간을 넘어 일하면, 법정 근로시간 안이라도 통상임금의 100분의 50 이상을 더 지급)</p>');
    out.push('<p class="sl">- 임금지급일 : ' + v(c.payDay) + " (휴일의 경우는 전일 지급)</p>");
    out.push('<p class="sl">- 지급방법 : 근로자에게 직접지급 ' + box(c.payHow === "direct") + ", 근로자 명의 예금통장에 입금 " + box(c.payHow !== "direct") + "</p>");
    if (c.kind === "part") it("연차유급휴가", "통상근로자의 근로시간에 비례하여 연차유급휴가 부여");
    else if (c.kind !== "daily") it("연차유급휴가", "연차유급휴가는 근로기준법에서 정하는 바에 따라 부여함");
    if (c.kind === "minor") {
      out.push('<p class="it"><b>' + (++n) + ". 가족관계증명서 및 동의서</b></p>");
      out.push('<p class="sl">- 가족관계기록사항에 관한 증명서 제출 여부 : ' + box(c.famDoc) + "</p>");
      out.push('<p class="sl">- 친권자 또는 후견인의 동의서 구비 여부 : ' + box(c.consent) + "</p>");
    }
    const ins = c.ins || {};
    it("사회보험 적용여부", box(ins.emp) + " 고용보험 &nbsp;" + box(ins.acc) + " 산재보험 &nbsp;" + box(ins.pen) + " 국민연금 &nbsp;" + box(ins.hea) + " 건강보험");
    it("근로계약서 교부", "사업주는 근로계약을 체결함과 동시에 본 계약서를 사본하여 근로자의 교부요구와 관계없이 근로자에게 교부함 (근로기준법 제17조 이행)");
    it("근로계약, 취업규칙 등의 성실한 이행의무", "사업주와 근로자는 각자가 근로계약, 취업규칙, 단체협약을 지키고 성실하게 이행하여야 함");
    const etc = [];
    if (c.kind === "minor") etc.push("13세 이상 15세 미만인 자에 대해서는 고용노동부장관으로부터 취직인허증을 교부받아야 함");
    String(c.memo || "").split(/\n+/).map(x => x.trim()).filter(Boolean).forEach(x => etc.push(esc(x)));
    etc.push("이 계약에 정함이 없는 사항은 근로기준법령에 의함");
    out.push('<p class="it"><b>' + (++n) + ". 기 타</b></p>" + etc.map(x => '<p class="sl">- ' + (x.indexOf("<") >= 0 ? x : x) + "</p>").join(""));
    out.push('<p class="date">' + dk(c.made) + "</p>");
    out.push('<table class="sign"><tr><th rowspan="3">사업주</th><td>사업체명 : ' + v(co.name) + " &nbsp;&nbsp;(전화 : " + v(co.phone, "&nbsp;".repeat(14)) + ")</td></tr><tr><td>주 소 : " + v(co.address) + "</td></tr><tr><td>대 표 자 : " + v(co.ceo) + " &nbsp;&nbsp;&nbsp;&nbsp;(서명)</td></tr></table>");
    out.push('<table class="sign"><tr><th rowspan="3">근로자</th><td>주 소 : ' + v(p.address) + "</td></tr><tr><td>연 락 처 : " + v(p.phone) + "</td></tr><tr><td>성 명 : " + v(p.name) + " &nbsp;&nbsp;&nbsp;&nbsp;(서명)</td></tr></table>");
    if (c.kind === "minor") out.push(consentPage(c, p));
    return '<div class="ct-doc">' + out.join("") + "</div>";
  }
  // 18세 미만: 친권자(후견인) 동의서
  function consentPage(c, p) {
    const co = DB.settings().company, pa = c.parent || {}, a = age(p.birth, c.from);
    return '<div class="pg"><h1>친권자(후견인) 동의서</h1><p class="sub"></p>' +
      '<p class="it"><b>○ 친권자(후견인) 인적사항</b></p><p class="sl">성 명 : ' + v(pa.name) + "</p><p class=\"sl\">생년월일 : " + v(pa.birth) + "</p><p class=\"sl\">주 소 : " + v(pa.addr) + "</p><p class=\"sl\">연 락 처 : " + v(pa.phone) + "</p><p class=\"sl\">연소근로자와의 관계 : " + v(pa.rel) + "</p>" +
      '<p class="it"><b>○ 연소근로자 인적사항</b></p><p class="sl">성 명 : ' + v(p.name) + (a !== null ? " (만 " + a + "세)" : "") + "</p><p class=\"sl\">생년월일 : " + v(p.birth) + "</p><p class=\"sl\">주 소 : " + v(p.address) + "</p><p class=\"sl\">연 락 처 : " + v(p.phone) + "</p>" +
      '<p class="it"><b>○ 사업장 개요</b></p><p class="sl">회 사 명 : ' + v(co.name) + "</p><p class=\"sl\">회사주소 : " + v(co.address) + "</p><p class=\"sl\">대 표 자 : " + v(co.ceo) + "</p><p class=\"sl\">회사전화 : " + v(co.phone) + "</p>" +
      '<p class="lead" style="margin-top:16px">본인은 위 연소근로자 <b>' + v(p.name) + "</b> 가 위 사업장에서 근로를 하는 것에 대하여 동의합니다.</p>" +
      '<p class="date">' + dk("") + "</p><p style=\"text-align:right\">친권자(후견인) &nbsp;&nbsp;" + v(pa.name) + " &nbsp;&nbsp;(인)</p>" +
      '<p class="sl" style="margin-top:18px">첨 부 : 가족관계증명서 1부</p></div>';
  }

  // ───── 법에 맞는지 살펴보기 ─────
  function checks(c) {
    const S = DB.settings(), size5 = !!S.company.size5, w = DB.worker(c.wid), out = [];
    const warn = t => out.push(["warn", t]), info = t => out.push(["info", t]);
    if (!c.wid) warn("근로자를 골라 주세요.");
    if (!App.normDate(c.from)) warn("일을 시작하는 날을 적어 주세요.");
    if (c.kind === "fixed" && !App.normDate(c.to)) warn("'기간 있음' 계약서는 끝나는 날을 꼭 적어야 해요.");
    if (!String(c.place || "").trim() || !String(c.job || "").trim()) warn("일하는 곳과 하는 일은 법으로 꼭 적어야 하는 칸이에요.");
    if (!Number(c.rate)) warn("임금(금액)을 적어 주세요.");
    if (!String(c.payDay || "").trim()) warn("임금 주는 날을 꼭 적어야 해요. (예: 매월 10일)");
    const rows = dayRows(c), wh = weekHours(c);
    if (!rows.length) warn("일하는 요일을 하나 이상 골라 주세요.");
    // 최저임금
    const hr = hourly(c), y = String(c.from || App.today()).slice(0, 4), min = DB.constVal("최저시급", y + "-06-30");
    if (hr && min && hr + 0.5 < min) warn("시급으로 바꾸면 약 " + App.num(hr) + "원이에요. " + y + "년 최저시급(" + App.num(min) + "원)보다 적어요." + (c.wageType === "monthly" ? " (주휴수당까지 넣어 계산했어요)" : ""));
    const ny = String(+y + 1), nmin = DB.constVal("최저시급", ny + "-06-30");
    if (hr && nmin > min && (!c.to || c.to >= ny + "-01-01") && hr + 0.5 < nmin) info(ny + "년 1월 1일부터 최저시급이 " + App.num(nmin) + "원이 돼요. 그때 금액을 올려야 해요. (근로자 등록에서 '금액이 바뀌는 날'을 넣어 두세요)");
    // 쉬는 시간 (근로기준법 제54조, 5명 미만 가게에도 적용)
    rows.forEach(r => { const work = r.h * 60 + r.b; if (work >= 480 + 60 && r.b < 60) warn(r.d + "요일: 8시간 넘게 일하면 쉬는 시간이 1시간 이상 있어야 해요."); else if (work >= 240 + 30 && r.b < 30) warn(r.d + "요일: 4시간 넘게 일하면 쉬는 시간이 30분 이상 있어야 해요."); });
    // 주 15시간
    if (rows.length) {
      if (wh >= 15) info("1주에 " + hstr(wh) + " 일해요. 주 15시간 이상이라 <b>주휴수당</b>을 줘야 하고, 1년 넘게 일하면 <b>퇴직금</b>도 줘야 해요.");
      else info("1주에 " + hstr(wh) + " 일해요. 주 15시간이 안 되면 주휴수당·퇴직금·연차가 없어요.");
    }
    if (rows.some(r => r.h > 8) || wh > 40) {
      if (size5) warn("하루 8시간·1주 40시간을 넘어요. 넘는 시간은 1주 12시간까지만 되고, 50%를 더 줘야 해요.");
      else info("하루 8시간·1주 40시간을 넘어요. 5명이 안 되는 가게는 더 일한 시간에 50%를 더 주는 규칙이 없지만, 일한 시간만큼은 꼭 줘야 해요.");
    }
    // 18세 미만
    const a = w ? age(w.birth, c.from) : null;
    if (w && !w.birth) info("근로자 등록에서 생년월일을 적으면 18세 미만인지 확인해 드려요.");
    if (a !== null && a < 18) {
      if (c.kind !== "minor") warn("만 " + a + "세예요. '18세 미만 (연소근로자)' 계약서를 쓰고, 가족관계증명서와 부모님 동의서를 받아 두세요.");
      if (a < 15) warn("15세 미만은 고용노동부의 취직인허증이 있어야 일할 수 있어요.");
      if (rows.some(r => r.h > 7) || wh > 35) warn("18세 미만은 하루 7시간, 1주 35시간을 넘게 일할 수 없어요. (서로 합의하면 하루 1시간, 1주 5시간까지 더 할 수 있어요)");
      if (nightWork(c)) warn("18세 미만은 밤 10시 ~ 아침 6시에 일하려면 본인 동의와 고용노동부 인가가 있어야 해요.");
    }
    if (c.kind === "minor" && (!c.famDoc || !c.consent)) info("가족관계증명서와 친권자 동의서를 받으면 체크해 두세요. 동의서는 이 계약서 뒤에 함께 인쇄돼요.");
    if (c.kind === "fixed" && size5 && c.to && c.from && App.toDate(c.to) - App.toDate(c.from) > 2 * 366 * 86400000) info("기간이 2년을 넘으면 '기간 없는 근로자'로 봐요. (기간제법)");
    if (!c.given) info("다 쓰면 한 장은 근로자에게 주고, <b>준 날</b>을 적어 두세요. 계약서를 쓰지 않거나 주지 않으면 500만 원 이하 벌금이에요. (5명 미만 가게도 똑같아요)");
    return out;
  }

  // ───── 화면 ─────
  const st = { cur: null };
  App.Contract = {
    // 다른 화면에서 "이 사람 계약서 쓰기"
    newFor(wid) { st.cur = blank(DB.worker(wid)); App.go("pay/contract"); },
    open(id) { const c = DB.contracts().filter(x => x.id === id)[0]; if (c) { st.cur = JSON.parse(JSON.stringify(c)); App.go("pay/contract"); } },
    doc, checks, KINDS, kindOf, weekHours, hourly, age, CSS,
    // 계약서가 없는 사람 (지금 일하는 사람, 프리랜서 빼고)
    missing() { const have = {}; DB.contracts().forEach(c => have[c.wid] = 1); return DB.workers().filter(w => w.active !== false && w.type !== "free" && !have[w.id]); },
    latest(wid) { return DB.contracts().filter(c => c.wid === wid).sort((a, b) => (a.from < b.from ? 1 : -1))[0] || null; }
  };

  function screen(el) {
    if (st.cur) edit(el); else list(el);
  }

  function list(el) {
    const cs = DB.contracts().slice().sort((a, b) => (a.made < b.made ? 1 : -1));
    const miss = App.Contract.missing();
    const name = c => { const w = DB.worker(c.wid); return w ? w.name : (c.snap && c.snap.name) || "(지운 사람)"; };
    el.innerHTML =
      (miss.length ? '<div class="warn-box"><b>근로계약서가 없는 사람이 ' + miss.length + "명 있어요.</b> 직원이 5명이 안 되는 가게도 근로계약서를 써서 한 장을 꼭 줘야 해요. (안 쓰거나 안 주면 500만 원 이하 벌금)" +
        '<div class="chips">' + miss.map(w => '<button class="chip" data-new="' + w.id + '">' + App.icon("plus") + " " + esc(w.name) + "</button>").join("") + "</div></div>" : "") +
      '<div class="toolbar"><button class="btn primary" data-new=""><i data-ic=plus></i> 새 계약서 쓰기</button><span class="grow"></span><span class="muted small">고용노동부 표준근로계약서 모양이에요. 근로자 정보가 저절로 채워져요.</span></div>' +
      (cs.length ? '<div class="table-wrap"><table class="tbl hover"><thead><tr><th>근로자</th><th>종류</th><th>일 시작</th><th>끝나는 날</th><th class="r">임금</th><th>쓴 날</th><th>근로자에게 준 날</th></tr></thead><tbody>' +
        cs.map(c => "<tr data-id=\"" + c.id + "\"><td><b>" + esc(name(c)) + "</b></td><td>" + esc(kindOf(c.kind).name) + "</td><td>" + esc(c.from || "") + "</td><td>" + esc(c.to || "-") +
          (c.to && c.to < App.today() ? ' <span class="tag">끝남</span>' : c.to && App.toDate(c.to) - App.toDate(App.today()) <= 30 * 86400000 ? ' <span class="tag warn">곧 끝나요</span>' : "") +
          '</td><td class="r">' + (WAGE[c.wageType] || "") + " " + App.num(c.rate) + "원</td><td>" + esc(c.made || "") + "</td><td>" + (c.given ? esc(c.given) : '<span class="tag warn">아직 안 줌</span>') + "</td></tr>").join("") +
        "</tbody></table></div>" : '<p class="empty">아직 쓴 근로계약서가 없어요. <b>새 계약서 쓰기</b>를 눌러 보세요.</p>') +
      '<div class="card" style="margin-top:16px"><h2>어떤 계약서를 쓰나요?</h2><ul class="steps">' + KINDS.map(k => "<li><b>" + esc(k.name) + "</b> — " + esc(k.memo) + "</li>").join("") +
      '</ul><p class="muted small">근로계약서에는 임금, 일하는 시간, 쉬는 날, 일하는 곳과 하는 일을 꼭 적어야 해요(근로기준법 제17조). 노동청에 일이 생기면 가장 먼저 보여 달라고 하는 서류예요.</p></div>';
    el.onclick = e => {
      const nb = e.target.closest("[data-new]");
      if (nb) { const wid = nb.getAttribute("data-new"); st.cur = blank(wid ? DB.worker(wid) : null); screen(el); return; }
      const tr = e.target.closest("tr[data-id]");
      if (tr) { const c = DB.contracts().filter(x => x.id === tr.getAttribute("data-id"))[0]; if (c) { st.cur = JSON.parse(JSON.stringify(c)); screen(el); } }
    };
    el.oninput = el.onchange = null;
  }

  function edit(el) {
    const c = st.cur, S = DB.settings();
    if (c.kind === "part") ensureSched(c);
    const ws = DB.workers().filter(w => w.active !== false || w.id === c.wid);
    const opt = (val, list) => list.map(o => '<option value="' + o[0] + '"' + (String(o[0]) === String(val) ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("");
    const row = (label, inner, small) => '<label class="row"><span>' + label + "</span>" + inner + (small ? '<small class="muted">' + small + "</small>" : "") + "</label>";
    const k = kindOf(c.kind), part = c.kind === "part";
    el.innerHTML =
      '<div class="toolbar"><button class="btn" data-back><i data-ic=left></i> 목록으로</button><span class="grow"></span>' +
      (c.id ? '<button class="btn danger" data-del>지우기</button>' : "") +
      '<label class="check small"><input type="checkbox" data-two checked> 2장 인쇄 (사장님용·근로자용)</label><button class="btn" data-print><i data-ic=printer></i> 인쇄 / PDF</button>' +
      '<button class="btn" data-send><i data-ic=share></i> 휴대폰으로 보내기</button><button class="btn primary" data-save>저장</button></div>' +
      '<div class="ct-layout"><div class="card ct-form"><h2>' + (c.id ? "근로계약서 고치기" : "근로계약서 쓰기") + '</h2><div class="form">' +
        row("근로자", '<select data-k="wid"><option value="">(고르세요)</option>' + opt(c.wid, ws.map(w => [w.id, w.name + (w.active === false ? " (그만둔 사람)" : "")])) + "</select>") +
        row("계약서 종류", '<select data-k="kind">' + opt(c.kind, KINDS.map(x => [x.id, x.name])) + "</select>", esc(k.memo)) +
        row("일 시작하는 날", '<input type="date" data-k="from" value="' + esc(c.from) + '">') +
        (c.kind !== "std" ? row("끝나는 날", '<input type="date" data-k="to" value="' + esc(c.to) + '">', c.kind === "fixed" ? "기간이 정해진 계약은 꼭 적어요" : "정해져 있지 않으면 비워 두세요") : "") +
        row("일하는 곳", '<input data-k="place" value="' + esc(c.place) + '" placeholder="예: 한빛식당 (서울 ○○구 …)">') +
        row("하는 일", '<input data-k="job" value="' + esc(c.job) + '" placeholder="예: 주방 보조, 홀 서빙">') +
        (part ?
          '<div class="ct-sched"><b>요일마다 일하는 시간</b> <span class="muted small">일하는 요일에 체크하고 시간을 적어요</span><table class="tbl form-tbl"><thead><tr><th>요일</th><th>시작</th><th>끝</th><th>쉬는 시간(분)</th><th class="r">일하는 시간</th></tr></thead><tbody>' +
            DAYS.map(d => { const x = c.sched[d]; return '<tr data-sd="' + d + '"><td><label class="check"><input type="checkbox" data-sk="on" ' + (x.on ? "checked" : "") + "> " + d + '</label></td><td><input type="time" data-sk="s" value="' + esc(x.s) + '"></td><td><input type="time" data-sk="e" value="' + esc(x.e) + '"></td><td><input class="num w60" data-sk="b" inputmode="numeric" value="' + esc(x.b) + '"></td><td class="r" data-sh></td></tr>'; }).join("") +
          "</tbody></table></div>" :
          row("일하는 시간", '<div class="ct-pair"><input type="time" data-k="s" value="' + esc(c.s) + '"><span>~</span><input type="time" data-k="e" value="' + esc(c.e) + '"></div>') +
          row("쉬는 시간", '<div class="ct-pair"><input type="time" data-k="bs" value="' + esc(c.bs) + '"><span>~</span><input type="time" data-k="be" value="' + esc(c.be) + '"></div>', "4시간 일하면 30분, 8시간 일하면 1시간 이상 쉬어야 해요") +
          row("일하는 요일", '<div class="daypick">' + DAYS.map(d => '<button type="button" data-day="' + d + '" class="' + ((c.days || []).indexOf(d) >= 0 ? "on" : "") + '">' + d + "</button>").join("") + "</div>")) +
        row("쉬는 날 (주휴일)", '<select data-k="hol">' + opt(c.hol, DAYS.map(d => [d, "매주 " + d + "요일"])) + "</select>") +
        row("임금", '<div class="ct-pair"><select data-k="wageType">' + opt(c.wageType, [["hourly", "시급"], ["daily", "일급"], ["weekly", "주급"], ["monthly", "월급"]]) + '</select><input class="num" data-k="rate" inputmode="numeric" value="' + (Number(c.rate) ? App.num(c.rate) : "") + '" placeholder="금액"><span>원</span></div>') +
        row("상여금", '<div class="ct-pair"><label class="check"><input type="checkbox" data-k="bonus" ' + (c.bonus ? "checked" : "") + '> 있음</label><input class="num" data-k="bonusAmt" inputmode="numeric" value="' + (Number(c.bonusAmt) ? App.num(c.bonusAmt) : "") + '" placeholder="금액 (없으면 비워 두기)"></div>') +
        row("그 밖의 수당", '<input data-k="extra" value="' + esc(c.extra) + '" placeholder="예: 식대 월 10만 원 (없으면 비워 두세요)">') +
        row("임금 주는 날", '<input data-k="payDay" value="' + esc(c.payDay) + '" placeholder="예: 매월 10일">') +
        row("주는 방법", '<select data-k="payHow">' + opt(c.payHow, [["bank", "근로자 이름의 통장에 넣어 주기"], ["direct", "직접 주기"]]) + "</select>") +
        row("4대보험", '<div class="ct-ins">' + [["emp", "고용보험"], ["acc", "산재보험"], ["pen", "국민연금"], ["hea", "건강보험"]].map(x => '<label class="check"><input type="checkbox" data-ins="' + x[0] + '" ' + ((c.ins || {})[x[0]] ? "checked" : "") + "> " + x[1] + "</label>").join("") + "</div>", "가입하는 보험에 체크해요. 산재보험은 한 사람만 써도 꼭 들어야 해요") +
        (c.kind === "minor" ? '<h4>부모님(친권자) 정보</h4>' +
          row("이름", '<input data-p="name" value="' + esc(c.parent.name) + '">') + row("생년월일", '<input data-p="birth" value="' + esc(c.parent.birth) + '" placeholder="예: 1978-03-02">') +
          row("주소", '<input data-p="addr" value="' + esc(c.parent.addr) + '">') + row("연락처", '<input data-p="phone" value="' + esc(c.parent.phone) + '">') + row("관계", '<input data-p="rel" value="' + esc(c.parent.rel) + '" placeholder="예: 부, 모">') +
          '<label class="row check"><input type="checkbox" data-k="famDoc" ' + (c.famDoc ? "checked" : "") + '> <span>가족관계증명서를 받았어요</span></label><label class="row check"><input type="checkbox" data-k="consent" ' + (c.consent ? "checked" : "") + "> <span>친권자 동의서를 받았어요</span></label>" : "") +
        row("그 밖의 약속", '<textarea data-k="memo" rows="2" placeholder="예: 수습 기간 3개월 (한 줄에 하나씩)">' + esc(c.memo) + "</textarea>") +
        row("계약서 쓴 날", '<input type="date" data-k="made" value="' + esc(c.made) + '">') +
        row("근로자에게 준 날", '<div class="ct-pair"><input type="date" data-k="given" value="' + esc(c.given) + '"><button type="button" class="btn small" data-today-given>오늘 줬어요</button></div>', "한 장을 근로자에게 주고 날짜를 적어 두세요") +
        '<label class="row check"><input type="checkbox" data-k="size5" ' + (S.company.size5 ? "checked" : "") + '> <span>우리 가게는 늘 5명 이상 일해요 <small class="muted">(알림 문구가 달라져요)</small></span></label>' +
      "</div></div>" +
      '<div class="ct-right"><div data-warn></div><div class="slip-paper"><div class="slip" data-paper></div></div></div></div>';
    redraw();

    function redraw() {
      el.querySelector("[data-paper]").innerHTML = doc(c);
      const ws2 = checks(c);
      el.querySelector("[data-warn]").innerHTML = ws2.length ? '<div class="card ct-check"><h2>살펴볼 것</h2><ul class="alerts">' + ws2.map(x => "<li><span class='" + (x[0] === "warn" ? "warn" : "blue") + "'>" + App.icon(x[0] === "warn" ? "alert" : "bell") + "</span><div>" + x[1] + "</div></li>").join("") + "</ul></div>" : '<div class="ok-box">빠진 칸 없이 잘 채웠어요.</div>';
      if (part) el.querySelectorAll("[data-sd]").forEach(tr => { const r = dayRows(c).filter(x => x.d === tr.getAttribute("data-sd"))[0]; tr.querySelector("[data-sh]").textContent = r ? hstr(r.h) : ""; });
    }
    function read(t) {
      const key = t.getAttribute("data-k");
      if (key) {
        if (key === "size5") { S.company.size5 = t.checked; DB.saveSettings(); return; }
        if (t.type === "checkbox") c[key] = t.checked;
        else if (key === "rate" || key === "bonusAmt") c[key] = App.toNum(t.value) || 0;
        else c[key] = t.value;
        return key;
      }
      const ins = t.getAttribute("data-ins"); if (ins) { c.ins = c.ins || {}; c.ins[ins] = t.checked; return; }
      const pk = t.getAttribute("data-p"); if (pk) { c.parent[pk] = t.value; return; }
      const sk = t.getAttribute("data-sk"); if (sk) { const d = t.closest("[data-sd]").getAttribute("data-sd"); c.sched[d][sk] = sk === "on" ? t.checked : sk === "b" ? (App.toNum(t.value) || 0) : t.value; }
    }
    el.oninput = e => { read(e.target); redraw(); };
    el.onchange = e => {
      const key = read(e.target);
      if (key === "wid") { fillFromWorker(c, DB.worker(c.wid)); const w = DB.worker(c.wid); if (w && w.startDate && !c.id) c.from = w.startDate; const sk = suggestKind(w); if (!c.id && sk !== c.kind) { c.kind = sk; if (sk === "part") ensureSched(c); } edit(el); return; }
      if (key === "kind") { if (c.kind === "part") ensureSched(c); edit(el); return; }
      redraw();
    };
    el.onclick = e => {
      const day = e.target.closest("[data-day]");
      if (day) { const d = day.getAttribute("data-day"); c.days = c.days || []; const i = c.days.indexOf(d); if (i >= 0) c.days.splice(i, 1); else c.days.push(d); c.days.sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b)); day.classList.toggle("on", i < 0); redraw(); return; }
      if (e.target.closest("[data-today-given]")) { c.given = App.today(); el.querySelector('[data-k="given"]').value = c.given; redraw(); return; }
      if (e.target.closest("[data-back]")) { st.cur = null; screen(el); return; }
      if (e.target.closest("[data-save]")) { const r = save(); if (r) App.toast(r === true ? "저장했어요." : r, 3500); return; }
      if (e.target.closest("[data-print]")) {
        const two = el.querySelector("[data-two]").checked;
        App.print(two ? '<div class="slip slip-page">' + doc(c, "사업주 보관용") + '</div><div class="slip slip-page">' + doc(c, "근로자 교부용") + "</div>" : '<div class="slip">' + doc(c) + "</div>");
        return;
      }
      if (e.target.closest("[data-send]")) {
        const w = DB.worker(c.wid), nm = w ? w.name : "근로자";
        App.Share.modal({
          title: nm + " 님 근로계약서 보내기", name: "근로계약서_" + App.Share.safe(nm) + "_" + (c.from || App.today()) + ".png",
          make: () => App.Share.image(doc(c), { css: CSS }).then(r => r.blob),
          phone: w && w.phone, smsBody: "[" + (S.company.name || "") + "] " + nm + " 님 근로계약서를 보내 드려요.",
          onSent() { if (!c.given) { c.given = App.today(); const gi = el.querySelector('[data-k="given"]'); if (gi) gi.value = c.given; } if (c.id) save(true); redraw(); }
        });
        return;
      }
      if (e.target.closest("[data-del]")) {
        App.ask("이 근로계약서를 지울까요?", "지우기", true).then(ok => { if (!ok) return; const a = DB.contracts(), i = a.findIndex(x => x.id === c.id); if (i >= 0) a.splice(i, 1); DB.saveContracts(); st.cur = null; App.toast("지웠어요."); screen(el); });
      }
    };
    function save(quiet) {
      if (!c.wid) { App.toast("근로자를 골라 주세요."); return false; }
      if (!App.normDate(c.from)) { App.toast("일을 시작하는 날을 적어 주세요."); return false; }
      c.snap = snapOf(c);
      const list = DB.contracts();
      if (!c.id) { c.id = App.uid("ct"); list.push(JSON.parse(JSON.stringify(c))); }
      else { const i = list.findIndex(x => x.id === c.id); const copy = JSON.parse(JSON.stringify(c)); if (i >= 0) list[i] = copy; else list.push(copy); }
      DB.saveContracts();
      // 처음 일한 날이 비어 있으면 채워 둔다 (4대보험 신고 날짜 알림에 쓰인다)
      const w = DB.worker(c.wid);
      let msg = true;
      if (w && !w.startDate && App.normDate(c.from)) { w.startDate = App.normDate(c.from); DB.saveWorkers(); msg = "저장했어요. 근로자의 '처음 일한 날'도 " + w.startDate + "로 적어 두었어요."; }
      if (!quiet && !el.querySelector("[data-del]")) edit(el); // 처음 저장하면 '지우기' 단추가 생기게 다시 그린다
      return msg;
    }
  }

  App.screen("pay/contract", screen);
})();
