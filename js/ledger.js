// 가게 돈 장부의 계산 부분: 거래 넣고 빼기, 합계, 부가세 어림, 급여 연결, 항목 알아맞히기
// 거래 한 줄: { id, date, kind(in/out), cat(항목 id), amount, method(결제수단), party(거래처), proof(증빙),
//              vat(부가세가 들어 있는 금액인지), pending(외상: 아직 안 받음/안 줌), due(받을·줄 날), dept(부서 id), memo, src(저절로 만든 기록의 출처), slip }
App.Ledger = (function () {
  const DB = App.DB;
  const L = () => DB.settings().ledger;
  const GOOD_PROOF = ["세금계산서", "카드", "현금영수증"]; // 부가세를 돌려받을 수 있는 증빙

  function cats(kind, all) { return L().cats.filter(c => (!kind || c.kind === kind) && (all || c.on !== false)); }
  function cat(id) { return L().cats.filter(c => c.id === id)[0] || null; }
  function catName(id) { const c = cat(id); return c ? c.name : "(지워진 항목)"; }
  function fallbackCat(kind) { return kind === "in" ? "c_in_etc" : "c_out_etc"; }

  function between(from, to) { return DB.txns().filter(t => t.date >= from && t.date <= to); }
  function month(ym) { return between(ym + "-01", ym + "-31"); }

  // 부가세가 들어 있는 금액인지 기본값 정하기
  function defaultVat(t) {
    const c = cat(t.cat);
    if (L().taxType === "free" || !c || c.novat) return false;
    if (t.kind === "in") return true;
    return GOOD_PROOF.indexOf(t.proof) >= 0;
  }
  function clean(t) {
    t.amount = Math.round(Math.abs(App.toNum(t.amount) || 0));
    ["party", "memo", "method", "proof", "due", "dept", "slip"].forEach(k => { if (!t[k] || !String(t[k]).trim()) delete t[k]; else t[k] = String(t[k]).trim(); });
    if (!t.pending) { delete t.pending; delete t.due; }
    if (!cat(t.cat) || cat(t.cat).kind !== t.kind) t.cat = fallbackCat(t.kind);
    if (t.vat === undefined) t.vat = defaultVat(t);
    return t;
  }
  // ───── 월 마감: 마감한 달의 기록은 넣거나 고치거나 지울 수 없다 ─────
  function isLocked(date) { return !!(date && (L().locked || {})[String(date).slice(0, 7)]); }
  function setLocked(ym, on) { const S = L(); S.locked = S.locked || {}; if (on) S.locked[ym] = true; else delete S.locked[ym]; DB.saveSettings(); }
  function lockWarn() { App.toast("마감한 달이에요. 고치려면 회계 → 세무사 자료에서 마감을 풀어 주세요.", 4000); }

  function add(t, noSave) {
    if (isLocked(t.date)) { lockWarn(); return null; }
    const x = clean(Object.assign({ id: App.uid("t") }, t));
    DB.txns().push(x);
    if (!noSave) DB.saveTxns();
    return x;
  }
  function update(t, data) {
    if (isLocked(t.date) || (data && data.date && isLocked(data.date))) { lockWarn(); return null; }
    Object.assign(t, data); clean(t); DB.saveTxns(); return t;
  }
  function remove(ids) {
    const set = {}; ids.forEach(i => set[i] = 1);
    const blocked = DB.txns().filter(t => set[t.id] && isLocked(t.date));
    if (blocked.length) { blocked.forEach(t => delete set[t.id]); lockWarn(); }
    // 급여에서 온 기록을 손으로 지우면, 다시 생기지 않게 급여대장에 표시해 둔다
    DB.txns().forEach(t => {
      if (set[t.id] && t.src && t.src.indexOf("payroll:") === 0) {
        const pr = DB.payrolls().filter(p => p.id === t.src.split(":")[1])[0];
        if (pr) { pr.noLedger = true; DB.savePayrolls(); }
      }
    });
    DB.setTxns(DB.txns().filter(t => !set[t.id]));
  }

  // ───── 합계 ─────
  function summary(list) {
    const s = { in: 0, out: 0, personal: 0, asset: 0, byCat: {}, byMethodIn: {}, byMethodOut: {}, byParty: {}, byDay: {}, byDept: {}, count: list.length, recv: 0, pay: 0 };
    list.forEach(t => {
      const c = cat(t.cat) || {}, a = t.amount || 0;
      if (t.pending) { if (t.kind === "in") s.recv += a; else s.pay += a; }
      if (c.personal) { s.personal += a; return; }
      if (t.kind === "in") s.in += a; else { s.out += a; if (c.asset) s.asset += a; }
      s.byCat[t.cat] = (s.byCat[t.cat] || 0) + a;
      const m = t.method || "(없음)", bm = t.kind === "in" ? s.byMethodIn : s.byMethodOut;
      bm[m] = (bm[m] || 0) + a;
      if (t.party) { const p = s.byParty[t.party] || (s.byParty[t.party] = { in: 0, out: 0, n: 0 }); p[t.kind] += a; p.n++; }
      const d = s.byDay[t.date] || (s.byDay[t.date] = { in: 0, out: 0 }); d[t.kind] += a;
      const dk = t.dept && DB.dept(t.dept) ? t.dept : "-";
      const dd = s.byDept[dk] || (s.byDept[dk] = { in: 0, out: 0 }); dd[t.kind] += a;
    });
    s.profit = s.in - s.out;
    return s;
  }

  // ───── 부가세 어림 계산 (참고용) ─────
  function vatEstimate(list) {
    const type = L().taxType;
    if (type === "free") return { type, due: 0, salesVat: 0, buyVat: 0, note: "면세사업자는 부가세를 내지 않아요. 대신 다음 해 2월 10일까지 사업장현황신고를 해요." };
    let sales = 0, buy = 0;
    list.forEach(t => {
      const c = cat(t.cat) || {};
      if (c.personal || !t.vat) return;
      if (t.kind === "in") sales += t.amount; else if (GOOD_PROOF.indexOf(t.proof) >= 0) buy += t.amount;
    });
    if (type === "simple") {
      const rate = Number(L().simpleRate) || 0.15;
      const salesVat = Math.floor(sales * rate * 0.1), buyVat = Math.floor(buy * 0.005);
      return { type, sales, buy, salesVat, buyVat, due: Math.max(0, salesVat - buyVat), note: "간이과세자: 매출 × 업종 비율(" + Math.round(rate * 100) + "%) × 10% − 증빙 있는 지출 × 0.5%. 한 해 매출이 4,800만원보다 적으면 내지 않아요." };
    }
    const salesVat = Math.floor(sales / 11), buyVat = Math.floor(buy / 11);
    return { type, sales, buy, salesVat, buyVat, due: salesVat - buyVat, note: "일반과세자: 매출에 들어 있는 부가세(매출 ÷ 11) − 세금계산서·카드·현금영수증으로 쓴 돈에 들어 있는 부가세(지출 ÷ 11)." };
  }

  // ───── 급여대장 → 장부 (인건비) ─────
  // 급여대장마다, 부서마다 한 줄씩 '인건비' 지출을 만든다. 급여대장이 지워지면 함께 지운다.
  function syncPayroll() {
    const list = DB.txns(), want = {};
    let changed = false;
    if (L().autoPayroll) {
      DB.payrolls().forEach(pr => {
        if (pr.noLedger) return;
        const g = {};
        pr.rows.forEach(r => {
          const k = r.worker.dept && DB.dept(r.worker.dept) ? r.worker.dept : "-";
          const x = g[k] || (g[k] = { pay: 0, net: 0, n: 0 });
          x.pay += r.payTotal; x.net += r.net; x.n++;
        });
        Object.keys(g).forEach(k => {
          if (!g[k].pay) return;
          want["payroll:" + pr.id + ":" + k] = {
            date: pr.payDate || pr.to, kind: "out", cat: "c_labor", amount: g[k].pay, method: "계좌이체", proof: "없음", vat: false,
            dept: k === "-" ? "" : k,
            memo: pr.title + " · " + g[k].n + "명 (실제 준 돈 " + App.num(g[k].net) + "원 + 떼어 둔 세금·보험료 " + App.num(g[k].pay - g[k].net) + "원)"
          };
        });
      });
    }
    // 없어진 것 지우기, 달라진 것 고치기
    const keep = [];
    list.forEach(t => {
      if (!t.src || t.src.indexOf("payroll:") !== 0) { keep.push(t); return; }
      if (isLocked(t.date)) { delete want[t.src]; keep.push(t); return; } // 마감한 달은 건드리지 않는다
      const w = want[t.src];
      if (!w) { changed = true; return; }
      if (t.amount !== w.amount || t.date !== w.date || t.memo !== w.memo) { Object.assign(t, w); clean(t); changed = true; }
      delete want[t.src]; keep.push(t);
    });
    Object.keys(want).forEach(src => { if (isLocked(want[src].date)) return; keep.push(clean(Object.assign({ id: App.uid("t"), src }, want[src]))); changed = true; });
    if (changed) DB.setTxns(keep);
    return changed;
  }

  // ───── 항목 알아맞히기: 거래처나 내용을 보고 항목을 고른다 ─────
  const WORDS = [
    ["c_util", ["한국전력", "한전", "전기", "가스", "수도", "상수도", "도시가스", "난방"]],
    ["c_tel", ["KT", "SKT", "LG유플", "LGU", "통신", "인터넷", "SK브로드", "알뜰폰"]],
    ["c_rent", ["월세", "임대료", "임차료", "관리비"]],
    ["c_fee", ["수수료", "배달의민족", "배민", "요기요", "쿠팡이츠", "PG", "카드사", "밴", "VAN"]],
    ["c_ad", ["광고", "네이버플레이스", "인스타", "전단", "현수막", "당근"]],
    ["c_car", ["주유", "주유소", "칼텍스", "오일뱅크", "S-OIL", "에쓰오일", "하이패스", "주차", "세차", "정비"]],
    ["c_ins", ["보험", "화재", "생명", "손해"]],
    ["c_tax", ["세무서", "국세", "지방세", "부가세", "면허세", "구청", "시청", "건강보험공단", "국민연금", "근로복지"]],
    ["c_int", ["이자", "대출"]],
    ["c_supply", ["다이소", "문구", "포장", "소모품", "오피스"]],
    ["c_welfare", ["식대", "회식", "간식", "커피"]],
    ["c_labor", ["급여", "월급", "알바", "인건비", "일당"]],
    ["c_cogs", ["식자재", "마트", "도매", "농수산", "축산", "유통", "상회", "청과", "정육", "수산"]],
    ["c_repair", ["수리", "수선", "보수", "A/S", "AS센터"]]
  ];
  let memo = null, memoLen = -1;
  function guessCat(text, kind) {
    const t = String(text || "").trim();
    if (!t) return "";
    // 1) 예전에 같은 거래처를 어떤 항목으로 적었는지
    const list = DB.txns();
    if (!memo || memoLen !== list.length) {
      memo = {}; memoLen = list.length;
      list.forEach(x => { if (x.party) memo[x.kind + "|" + x.party] = x.cat; });
    }
    const hit = memo[kind + "|" + t];
    if (hit && cat(hit)) return hit;
    if (kind === "in") return "c_sales";
    // 2) 낱말로 알아맞히기
    const up = t.toUpperCase();
    for (let i = 0; i < WORDS.length; i++) {
      if (cat(WORDS[i][0]) && WORDS[i][1].some(w => up.indexOf(w.toUpperCase()) >= 0)) return WORDS[i][0];
    }
    return "";
  }

  // ───── 매달 되풀이되는 거래 ─────
  // { id, name, kind, cat, amount, day, party, method, proof, memo, on }
  function recurSrc(r, ym) { return "rec:" + r.id + ":" + ym; }
  function recurStatus(ym) {
    const have = {}; month(ym).forEach(t => { if (t.src) have[t.src] = t; });
    return DB.recurring().filter(r => r.on !== false).map(r => ({ r, done: !!have[recurSrc(r, ym)] }));
  }
  function applyRecurring(ym) {
    if (isLocked(ym + "-01")) { lockWarn(); return 0; }
    let n = 0;
    recurStatus(ym).forEach(x => {
      if (x.done) return;
      const r = x.r, day = Math.min(App.monthDays(ym), Math.max(1, Number(r.day) || 1));
      add({ date: ym + "-" + App.pad2(day), kind: r.kind, cat: r.cat, amount: r.amount, party: r.party, method: r.method, proof: r.proof, memo: r.memo || r.name, src: recurSrc(r, ym) }, true);
      n++;
    });
    if (n) DB.saveTxns();
    return n;
  }

  // 그 달에 준 급여에서 떼어 둔 세금·보험료 (나중에 세무서·공단에 내야 하는 돈)
  function withheld(ym) {
    return DB.payrolls().filter(p => (p.payDate || p.to).slice(0, 7) === ym).reduce((s, p) => s + p.rows.reduce((a, r) => a + (r.payTotal - r.net), 0), 0);
  }

  // 거래처 이름 목록 (설정에 적은 것 + 장부에 나온 것)
  function partyNames() {
    const seen = {}, out = [];
    (L().parties || []).map(p => p.name).concat(DB.txns().map(t => t.party)).forEach(n => { if (n && !seen[n]) { seen[n] = 1; out.push(n); } });
    return out;
  }

  // 증빙을 챙겨야 하는 지출: 3만원 넘게 썼는데 증빙이 없거나 간이영수증인 것
  function proofIssues(list) {
    return list.filter(t => {
      const c = cat(t.cat) || {};
      return t.kind === "out" && !c.personal && !c.novat && t.amount > 30000 && (!t.proof || t.proof === "없음" || t.proof === "간이영수증") && !t.src;
    });
  }

  // 연습용 장부
  function addSample() {
    const ym = App.thisMonth(), last = Math.min(App.monthDays(ym), +App.today().slice(8));
    if (month(ym).some(t => t.src === "sample")) return 0;
    const sale = (date, amount, method, proof) => { if (!between(date, date).some(t => t.src === "close" && t.method === method)) { add({ date, kind: "in", cat: "c_sales", amount, method, proof, src: "close" }, true); n++; } };
    let n = 0;
    const put = t => { add(Object.assign({ src: "sample" }, t), true); n++; };
    for (let d = 1; d <= last; d++) {
      const date = ym + "-" + App.pad2(d), wd = App.dow(date);
      if (wd === 0) continue;
      const base = 380000 + ((d * 37) % 9) * 45000 + (wd === 6 ? 250000 : 0);
      sale(date, Math.round(base * 0.25 / 1000) * 1000, "현금", "현금영수증");
      sale(date, Math.round(base * 0.55 / 1000) * 1000, "카드", "카드");
      sale(date, Math.round(base * 0.2 / 1000) * 1000, "배달앱", "카드");
      if (d % 3 === 1) put({ date, kind: "out", cat: "c_cogs", amount: 310000 + (d % 5) * 40000, method: "계좌이체", party: "한빛식자재", proof: "세금계산서" });
      if (d % 7 === 2) put({ date, kind: "out", cat: "c_supply", amount: 28000 + d * 1000, method: "카드", party: "다이소", proof: "카드" });
    }
    if (last >= 10) put({ date: ym + "-10", kind: "out", cat: "c_util", amount: 284000, method: "계좌이체", party: "한국전력", proof: "세금계산서" });
    if (last >= 12) put({ date: ym + "-12", kind: "out", cat: "c_fee", amount: 196000, method: "계좌이체", party: "배달의민족", proof: "세금계산서", memo: "배달앱 수수료" });
    if (last >= 15) put({ date: ym + "-15", kind: "out", cat: "c_repair", amount: 120000, method: "현금", party: "동네 설비", proof: "간이영수증", memo: "싱크대 수리" });
    if (last >= 18) put({ date: ym + "-18", kind: "in", cat: "c_sales", amount: 880000, method: "계좌이체", party: "○○회사 (단체 주문)", proof: "세금계산서", pending: true, due: ym + "-" + App.pad2(Math.min(App.monthDays(ym), 28)), memo: "단체 도시락, 월말에 받기로 함" });
    DB.saveTxns();
    if (!DB.recurring().length) {
      DB.recurring().push({ id: App.uid("rc"), name: "월세", kind: "out", cat: "c_rent", amount: 1650000, day: 1, party: "건물주 김사장", method: "계좌이체", proof: "세금계산서", on: true });
      DB.recurring().push({ id: App.uid("rc"), name: "인터넷·전화", kind: "out", cat: "c_tel", amount: 55000, day: 20, party: "KT", method: "카드", proof: "카드", on: true });
      DB.saveRecurring();
      const first = DB.recurring()[0];
      add({ date: ym + "-01", kind: "out", cat: "c_rent", amount: 1650000, method: "계좌이체", party: "건물주 김사장", proof: "세금계산서", memo: "월세", src: recurSrc(first, ym) });
    }
    return n;
  }

  return {
    GOOD_PROOF, cats, cat, catName, fallbackCat, between, month, defaultVat, add, update, remove, summary, vatEstimate,
    isLocked, setLocked, lockWarn,
    syncPayroll, guessCat, withheld, recurStatus, applyRecurring, partyNames, proofIssues, addSample
  };
})();
