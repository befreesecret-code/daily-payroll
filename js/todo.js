// 할 일 달력 계산: 세금·4대보험 신고 기한, 직원 서류, 보건증·위생교육, 급여일, 외상·매달 나가는 돈, 사장님이 넣은 일정
// 일정 하나 = { key(열쇠, 끝냄 표시에 쓴다), date(할 날), orig(원래 기한, 쉬는 날이면 date 가 다음 날로 밀린다), title, desc, kind, link, lead(며칠 전부터 보일지), act, wid, done, sure }
// kind: tax(세금) ins(4대보험) staff(직원·계약) health(보건증·위생교육) pay(급여) money(외상·매달 나가는 돈) mine(내 일정)
// 끝낸 일은 DB.todoDone() = { 열쇠: 끝낸 날 }. 사장님이 넣은 일정은 DB.todos()
App.Todo = (function () {
  const DB = App.DB;
  const KINDS = { tax: "세금 신고", ins: "4대보험", staff: "직원·계약", health: "보건증·위생교육", pay: "급여", money: "외상·매달 나가는 돈", mine: "내 일정" };
  const T = () => DB.settings().todo;

  // ───── 쉬는 날 ─────
  function holidaySet() { const o = {}; (T().holidays || []).forEach(d => o[d] = 1); return o; }
  function isOff(d, hol) { const w = App.dow(d); return w === 0 || w === 6 || !!(hol || holidaySet())[d]; }
  // 신고 기한이 토요일·일요일·공휴일이면 그다음 날로 (국세기본법·민법의 기간 계산)
  function shift(d, hol) { hol = hol || holidaySet(); let x = d, n = 0; while (isOff(x, hol) && n++ < 14) x = App.addDays(x, 1); return x; }
  const lastDay = ym => ym + "-" + App.pad2(App.monthDays(ym));
  const nextYear = d => { const y = +d.slice(0, 4) + 1, md = d.slice(5) === "02-29" ? "02-28" : d.slice(5); return y + "-" + md; };
  const mo = ym => +ym.slice(5, 7);
  const daysBetween = (a, b) => Math.round((App.toDate(b) - App.toDate(a)) / 86400000);
  function payDayNum() { const m = /(\d{1,2})\s*일/.exec(DB.settings().work.payDay || ""); const n = m ? +m[1] : 0; return n >= 1 && n <= 31 ? n : 0; }

  // ───── 일정 만들기 ─────
  function events(from, to) {
    const S = DB.settings(), Tt = S.todo, K = Tt.kinds || {}, doneMap = DB.todoDone(), today = App.today(), hol = holidaySet();
    const out = [];
    // 프로그램을 쓰기 시작한 날 (가장 먼저 적은 근무 기록·장부 날짜). 그 전의 신고 기한은 이 가게와 상관없을 수 있어 넣지 않는다
    let since = today;
    DB.records().forEach(r => { if (r.date < since) since = r.date; });
    DB.txns().forEach(t => { if (t.date < since) since = t.date; });
    const add = e => {
      if (!e.date || e.date < from || e.date > to) return;
      if (e.kind !== "mine" && K[e.kind] === false) return;
      if ((e.kind === "tax" || e.kind === "ins" || e.kind === "money" || e.key.indexOf("pay:day:") === 0) && e.date < since) return;
      e.orig = e.orig || e.date;
      e.doneAt = doneMap[e.key] || "";
      e.done = !!(e.done || e.doneAt);
      out.push(e);
    };
    const dl = (key, orig, title, o) => add(Object.assign({ key, orig, date: shift(orig, hol), title }, o)); // 법으로 정한 기한
    const ws = DB.workers(), act = ws.filter(w => w.active !== false);
    const isReg = w => w.type !== "daily" && w.type !== "free"; // 일용직·프리랜서가 아닌 직원 (상용)
    const typeOf = {}; ws.forEach(w => typeOf[w.id] = isReg(w) ? "reg" : w.type);
    // 달마다 누구에게 급여가 생겼는지 (근무 기록으로)
    const paid = { daily: {}, free: {}, reg: {} }, perW = {};
    DB.records().forEach(r => {
      const t = typeOf[r.wid]; if (!t) return;
      const ym = r.date.slice(0, 7); paid[t][ym] = 1;
      const pw = perW[r.wid] || (perW[r.wid] = {}); (pw[ym] || (pw[ym] = {}))[r.date] = 1;
    });
    const thisYm = today.slice(0, 7);
    const hasActive = t => act.some(w => typeOf[w.id] === t);
    const paidIn = (t, ym) => !!paid[t][ym] || (ym >= thisYm && hasActive(t)); // 앞으로의 달은 지금 일하는 사람이 있으면
    const months = [];
    for (let ym = App.addMonths(from.slice(0, 7), -1); ym <= App.addMonths(to.slice(0, 7), 1); ym = App.addMonths(ym, 1)) months.push(ym);
    const years = months.map(m => +m.slice(0, 4)).filter((y, i, a) => a.indexOf(y) === i);
    const name = w => w.name || "";
    const lim = DB.constVal("보험기준일수") || 8;

    months.forEach(M => {
      const P = App.addMonths(M, -1), pm = mo(P) + "월", y = +M.slice(0, 4), m = mo(M);
      // 세금
      const anyPay = paidIn("daily", P) || paidIn("free", P) || paidIn("reg", P);
      if (!Tt.half) { if (anyPay) dl("tax:wh:" + M, M + "-10", "원천세 신고·내기", { kind: "tax", link: "#pay/filing", desc: pm + " 급여에서 뗀 소득세·지방소득세를 홈택스·위택스에서 신고하고 내요. 뗀 세금이 0원이어도 급여를 줬으면 신고해요." }); }
      else if (m === 1 || m === 7) {
        const six = [1, 2, 3, 4, 5, 6].map(i => App.addMonths(M, -i));
        if (six.some(x => paidIn("daily", x) || paidIn("free", x) || paidIn("reg", x))) dl("tax:wh:" + M, M + "-10", "원천세 신고·내기 (반기)", { kind: "tax", link: "#pay/filing", desc: "지난 6달 동안 급여에서 뗀 세금을 한 번에 신고하고 내요. (반기납부를 신청한 가게)" });
      }
      if (paidIn("daily", P)) dl("tax:dpay:" + M, lastDay(M), "일용근로소득 지급명세서 내기", { kind: "tax", link: "#pay/filing", desc: pm + "에 일용직에게 준 급여를 홈택스에 내요. 세금이 0원이어도 내야 해요." });
      if (paidIn("free", P)) dl("tax:fpay:" + M, lastDay(M), "간이지급명세서 내기 (프리랜서)", { kind: "tax", link: "#pay/filing", desc: pm + "에 프리랜서(3.3%)에게 준 돈을 홈택스에 내요." });
      if (M >= "2027-02") { if (paidIn("reg", P)) dl("tax:rpay:" + M, lastDay(M), "간이지급명세서 내기 (직원 급여)", { kind: "tax", sure: false, link: "#pay/filing", desc: pm + "에 일용직·프리랜서가 아닌 직원에게 준 급여를 홈택스에 내요. 2027년부터 매달 내는 것으로 정해져 있지만, 다시 미뤄질 수 있으니 세무사에게 확인하세요." }); }
      else if (m === 1 || m === 7) { const six = [1, 2, 3, 4, 5, 6].map(i => App.addMonths(M, -i)); if (six.some(x => paidIn("reg", x))) dl("tax:rpay:" + M, lastDay(M), "간이지급명세서 내기 (직원 급여, 반기)", { kind: "tax", link: "#pay/filing", desc: "지난 6달 동안 일용직·프리랜서가 아닌 직원에게 준 급여를 홈택스에 내요." }); }
      if (m === 3 && [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].some(i => paid.reg[(y - 1) + "-" + App.pad2(i)])) dl("tax:ye:" + y, M + "-10", "근로소득 지급명세서 내기 (연말정산)", { kind: "tax", desc: "작년에 일용직·프리랜서가 아닌 직원에게 준 급여의 연말정산 결과를 홈택스에 내요." });
      const tt = S.ledger.taxType;
      if (tt === "general") {
        if (m === 1) dl("tax:vat:" + M, M + "-25", "부가세 확정 신고·내기 (작년 7~12월)", { kind: "tax", link: "#acct/vat", desc: "작년 7월부터 12월까지의 부가세를 홈택스에서 신고하고 내요." });
        if (m === 7) dl("tax:vat:" + M, M + "-25", "부가세 확정 신고·내기 (1~6월)", { kind: "tax", link: "#acct/vat", desc: "올해 1월부터 6월까지의 부가세를 홈택스에서 신고하고 내요." });
        if (m === 4 || m === 10) dl("tax:vat:" + M, M + "-25", "부가세 예정 고지 내기", { kind: "tax", link: "#acct/vat", desc: "세무서에서 고지서가 왔다면 이날까지 내요. (지난번 부가세의 절반 정도)" });
      } else if (tt === "simple") {
        if (m === 1) dl("tax:vat:" + M, M + "-25", "부가세 신고·내기 (작년 1년치)", { kind: "tax", link: "#acct/vat", desc: "간이과세자는 작년 1년치 부가세를 한 번에 신고해요." });
        if (m === 7) dl("tax:vat:" + M, M + "-25", "부가세 예정 고지 내기", { kind: "tax", link: "#acct/vat", desc: "세무서에서 고지서가 왔다면 이날까지 내요." });
      } else if (tt === "free" && m === 2) dl("tax:biz:" + y, M + "-10", "사업장현황신고 (작년 수입)", { kind: "tax", desc: "부가세가 없는 사업자(면세)는 작년 수입을 홈택스에 신고해요." });
      if (m === 5) dl("tax:income:" + y, M + "-31", "종합소득세 신고·내기 (작년 소득)", { kind: "tax", link: "#acct/tax", desc: "지방소득세도 같이 신고해요. 수입이 많아 성실신고를 해야 하는 사업자는 6월 30일까지예요. 세무사 자료 화면에서 장부를 내려받아 쓰세요." });
      if (m === 11) dl("tax:mid:" + y, M + "-30", "종합소득세 중간예납 내기", { kind: "tax", desc: "세무서에서 고지서가 왔다면 이날까지 내요. (작년 종합소득세의 절반 정도)" });
      if (m === 8) dl("tax:res:" + y, M + "-31", "주민세(사업소분) 신고·내기", { kind: "tax", desc: "사업장이 있는 사장님이 해마다 내는 주민세예요. 위택스에서 신고하고 내요." });
      if (m === 1) dl("tax:lic:" + y, M + "-31", "등록면허세 내기", { kind: "tax", desc: "영업 신고증 같은 면허에 해마다 붙는 세금이에요. 고지서가 왔다면 이날까지 내요." });
      // 4대보험: 일용직
      if (paidIn("daily", P)) dl("ins:daily:" + M, M + "-15", "일용직 근로내용확인신고", { kind: "ins", link: "#pay/filing", desc: pm + "에 일한 일용직을 근로복지공단(고용·산재보험 토탈서비스)에 신고해요. 하루만 일했어도 해요." });
      act.filter(w => w.type === "daily" && (w.ins || "자동") !== "떼지 않기").forEach(w => {
        const n = Object.keys((perW[w.id] || {})[P] || {}).length, before = Object.keys((perW[w.id] || {})[App.addMonths(P, -1)] || {}).length;
        if (n >= lim && before < lim) dl("ins:dpen:" + w.id + ":" + P, M + "-15", "국민연금·건강보험 가입 신고 (" + name(w) + ")", { kind: "ins", wid: w.id, sure: false, desc: name(w) + " 님이 " + pm + "에 " + n + "일 일했어요. 한 달 " + lim + "일 이상 일한 일용직은 국민연금·건강보험 가입 대상일 수 있어요. 세무사나 공단에 확인하고 신고하세요." });
      });
    });
    // 4대보험·마지막 급여: 직원이 들어오고 나갈 때
    act.concat(ws.filter(w => w.active === false && w.endDate)).forEach(w => {
      if (w.type === "free") return;
      const reg = isReg(w), s = App.normDate(w.startDate), e = App.normDate(w.endDate);
      if (reg && s) {
        dl("ins:in:h:" + w.id, App.addDays(s, 14), "건강보험 가입 신고 (" + name(w) + ")", { kind: "ins", wid: w.id, desc: "처음 일한 날(" + s + ")부터 14일 안에 건강보험 가입(취득) 신고를 해요. 4대 사회보험 정보연계센터에서 한 번에 할 수 있어요." });
        dl("ins:in:p:" + w.id, App.addMonths(s.slice(0, 7), 1) + "-15", "국민연금·고용·산재보험 가입 신고 (" + name(w) + ")", { kind: "ins", wid: w.id, desc: "처음 일한 달의 다음 달 15일까지 신고해요. 4대 사회보험 정보연계센터에서 한 번에 할 수 있어요." });
      }
      if (e) {
        const lost = App.addDays(e, 1);
        if (reg) {
          dl("ins:out:h:" + w.id, App.addDays(lost, 14), "건강보험 상실 신고 (" + name(w) + ")", { kind: "ins", wid: w.id, desc: "그만둔 다음 날부터 14일 안에 건강보험 상실 신고를 해요." });
          dl("ins:out:p:" + w.id, App.addMonths(lost.slice(0, 7), 1) + "-15", "국민연금·고용·산재보험 상실 신고 (" + name(w) + ")", { kind: "ins", wid: w.id, desc: "그만둔 달의 다음 달 15일까지 신고해요. 고용보험은 그만둔 이유도 적어요." });
        }
        add({ key: "staff:final:" + w.id, date: App.addDays(e, 14), title: "마지막 급여·남은 돈 주기 (" + name(w) + ")", kind: "staff", wid: w.id, link: "#pay/calc", desc: "그만둔 날부터 14일 안에 남은 임금을 모두 줘야 해요. 1년 넘게 주 15시간 이상 일했다면 퇴직금도 줘야 해요. (근로기준법 제36조)" });
      }
    });
    // 직원·계약
    if (App.Contract) {
      App.Contract.missing().forEach(w => {
        const s = App.normDate(w.startDate), d = s && s > today ? s : today;
        add({ key: "staff:ct:" + w.id, date: d, title: "근로계약서 쓰고 주기 (" + name(w) + ")", kind: "staff", wid: w.id, act: "contract", link: "#pay/contract", keep: 3650, desc: "직원이 5명이 안 되는 가게도 근로계약서를 써서 한 장을 줘야 해요. 안 쓰거나 안 주면 500만 원 이하 벌금이에요." });
      });
      DB.contracts().forEach(c => {
        const w = DB.worker(c.wid); if (!w || w.active === false) return;
        if (!c.given) add({ key: "staff:give:" + c.id, date: c.made && c.made <= today ? today : (c.made || today), title: "근로계약서 주기 (" + name(w) + ")", kind: "staff", wid: w.id, act: "give", cid: c.id, link: "#pay/contract", keep: 3650, desc: "계약서를 썼다면 한 장을 근로자에게 주고 '준 날'을 적어 두세요." });
        if (c.to && App.Contract.latest(c.wid) === c) add({ key: "staff:end:" + c.id, date: c.to, title: "계약 끝나는 날 (" + name(w) + ")", kind: "staff", wid: w.id, lead: 30, link: "#pay/contract", desc: "다시 계약하면 새 계약서를 쓰고, 그만두면 근로자 등록에서 '그만둔 날'을 적어 주세요." });
      });
    }
    // 최저시급이 오르는 날
    years.forEach(y => {
      const n = DB.constVal("최저시급", y + "-01-01"), o = DB.constVal("최저시급", (y - 1) + "-12-31");
      if (!(n > o)) return;
      const low = act.filter(w => w.payType === "hourly" && DB.rateAt(w, y + "-01-01") < n);
      add({ key: "staff:min:" + y, date: y + "-01-01", title: "최저시급이 " + App.num(n) + "원으로 올라요", kind: "staff", lead: 31, link: "#pay/workers",
        desc: low.length ? "1월 1일부터 시급을 올려야 하는 사람: " + low.map(w => name(w) + "(" + App.num(DB.rateAt(w, y + "-01-01")) + "원)").join(", ") + ". 근로자 등록에서 '금액이 바뀌는 날'을 넣어 주세요." : "지금 등록된 시급 근로자는 모두 새 최저시급 이상이에요." });
    });
    // 보건증·위생교육 (음식점·식품 가게)
    if (Tt.food) {
      const hp = (key, h, who, wid) => { const due = nextYear(h); add({ key: "health:" + key + ":" + due, date: due, title: "보건증 다시 받기 (" + who + ")", kind: "health", wid, act: "health", lead: 30, keep: 3650, desc: "보건증(건강진단결과서)은 1년마다 다시 받아야 해요. 지난 검사일은 " + h + "이에요. 기한 전후 30일 안에 보건소나 병원에서 받고, 받으면 체크해서 새 검사일을 적어 주세요." }); };
      act.forEach(w => { const h = App.normDate(w.healthDate); if (h) hp(w.id, h, name(w), w.id); });
      if (App.normDate(Tt.ownerHealth)) hp("owner", App.normDate(Tt.ownerHealth), "사장님", "owner");
      years.filter(y => y >= +today.slice(0, 4)).forEach(y => {
        if (Tt.eduDate && Tt.eduDate.slice(0, 4) === String(y)) return;
        add({ key: "health:edu:" + y, date: y + "-12-31", title: y + "년 위생교육 받기 (3시간)", kind: "health", act: "edu", lead: 60, keep: 3650, desc: "음식점 영업자는 해마다 한 번 위생교육(3시간)을 받아야 해요. 온라인으로도 받을 수 있어요. 안 받으면 과태료가 나와요. 받으면 체크해서 받은 날을 적어 주세요." });
      });
    }
    // 급여
    const pd = payDayNum();
    if (pd) months.forEach(M => add({ key: "pay:day:" + M, date: M + "-" + App.pad2(Math.min(pd, App.monthDays(M))), title: "급여 주는 날", kind: "pay", link: "#pay/calc", lead: 3, desc: "급여를 주면서 급여명세서도 같이 줘야 해요. (근로기준법 제48조)" }));
    if (S.features.alertSlip !== false) DB.payrolls().forEach(pr => {
      if (!pr.payDate) return;
      const left = pr.rows.filter(r => !r.sent).length;
      add({ key: "pay:slip:" + pr.id, date: pr.payDate, title: "급여명세서 주기 (" + pr.title + (left ? ", " + left + "명 남음" : "") + ")", kind: "pay", link: "#pay/slips", act: "slip", pid: pr.id, done: left === 0, lead: 3, keep: 120, desc: "급여를 줄 때 급여명세서를 같이 줘야 해요. 안 주면 500만 원 이하 과태료예요. 급여명세서 화면에서 휴대폰으로 보낼 수 있어요." });
    });
    // 외상·매달 나가는 돈
    const txs = DB.txns(), src = {};
    txs.forEach(t => { if (t.src) src[t.src] = 1; });
    txs.filter(t => t.pending && t.due).forEach(t => add({ key: "money:pend:" + t.id, date: t.due, title: (t.kind === "in" ? "외상 받을 날" : "외상 갚을 날") + " (" + (t.party || App.Ledger.catName(t.cat)) + " " + App.won(t.amount) + ")", kind: "money", link: "#acct/pend", lead: 3, keep: 120, desc: t.memo || "" }));
    DB.recurring().filter(r => r.on !== false).forEach(r => months.forEach(M => {
      const day = Math.min(App.monthDays(M), Math.max(1, Number(r.day) || 1));
      add({ key: "money:rec:" + r.id + ":" + M, date: M + "-" + App.pad2(day), title: (r.kind === "in" ? "매달 들어오는 돈: " : "매달 나가는 돈: ") + (r.name || App.Ledger.catName(r.cat)) + " " + App.won(r.amount), kind: "money", link: "#acct/recur", lead: 3, done: !!src["rec:" + r.id + ":" + M], desc: "장부에 넣으면 저절로 끝난 일이 돼요." });
    }));
    // 사장님이 넣은 일정
    DB.todos().forEach(t => occurrences(t, from, to).forEach(d => add({ key: "mine:" + t.id + ":" + d, date: d, title: t.title, desc: t.memo || "", kind: "mine", id: t.id, user: true, lead: t.lead !== undefined && t.lead !== "" ? Number(t.lead) : undefined, keep: 3650 })));
    return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.kind < b.kind ? -1 : 1)));
  }
  // 되풀이 일정이 생기는 날들
  function occurrences(t, from, to) {
    const out = [], d0 = App.normDate(t.date); if (!d0) return out;
    if (!t.repeat) return d0 >= from && d0 <= to ? [d0] : [];
    if (t.repeat === "week") { let d = d0; if (d < from) d = App.addDays(d, Math.ceil(daysBetween(d, from) / 7) * 7); for (; d <= to; d = App.addDays(d, 7)) out.push(d); return out; }
    if (t.repeat === "month") { for (let ym = (d0 > from ? d0 : from).slice(0, 7); ym <= to.slice(0, 7); ym = App.addMonths(ym, 1)) { const d = ym + "-" + App.pad2(Math.min(+d0.slice(8), App.monthDays(ym))); if (d >= d0 && d >= from && d <= to) out.push(d); } return out; }
    if (t.repeat === "year") { for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) { const md = d0.slice(5) === "02-29" && App.monthDays(y + "-02") < 29 ? "02-28" : d0.slice(5), d = y + "-" + md; if (d >= d0 && d >= from && d <= to) out.push(d); } return out; }
    return out;
  }

  // 다가오는 할 일: 아직 안 끝낸 것 중에서 기한이 지났거나(지난 것은 너무 오래되지 않은 것만) 곧 다가오는 것
  function upcoming(today) {
    today = today || App.today();
    const lead = Number(T().lead) || 7;
    return events(App.addDays(today, -400), App.addDays(today, 62)).filter(e => {
      if (e.done) return false;
      const left = daysBetween(today, e.date);
      if (left < 0) return -left <= (e.keep || 45);
      return left <= (e.lead !== undefined && !isNaN(e.lead) ? e.lead : lead);
    });
  }
  // 오늘까지 해야 하는 것 (지난 것 + 오늘)
  function dueNow(today) { today = today || App.today(); return upcoming(today).filter(e => e.date <= today); }
  function setDone(key, on) { const m = DB.todoDone(); if (on) m[key] = App.today(); else delete m[key]; DB.saveTodoDone(); }
  // "D-3", "오늘", "2일 지남"
  function dLabel(date, today) {
    const n = daysBetween(today || App.today(), date);
    return n === 0 ? "오늘" : n > 0 ? "D-" + n : (-n) + "일 지남";
  }

  // 하루에 한 번: 알림 (가게 화면 아래쪽 알림 + 켜 두었다면 컴퓨터 알림)
  function greet() {
    const today = App.today(), st = App.store.get("todoGreet", "");
    if (st === today) return;
    const due = dueNow(today);
    App.store.set("todoGreet", today);
    if (!due.length) return;
    const msg = "오늘까지 할 일이 " + due.length + "개 있어요: " + due.slice(0, 2).map(e => e.title).join(", ") + (due.length > 2 ? " 등" : "");
    setTimeout(() => App.toast(msg + " (홈 → 할 일 달력)", 5000), 600);
    try {
      if (T().notify && "Notification" in window && Notification.permission === "granted") new Notification("가게 장부·급여 — 할 일", { body: msg });
    } catch (e) { /* 알림을 못 보내는 브라우저 */ }
  }

  return { KINDS, events, upcoming, dueNow, setDone, dLabel, shift, isOff, occurrences, payDayNum, daysBetween, greet, holidaySet };
})();
