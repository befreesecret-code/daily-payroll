// 예시 자료 만들기 (개발용 도구 — 프로그램이 돌아가는 데는 필요 없다)
// 가게 사장님이 3개월(2026년 11월 ~ 2027년 1월) 동안 프로그램을 쓴 것처럼 실제 화면과 기능을 거쳐 자료를 넣고,
// 그 결과를 js/demo-data.js 로 내보낸다. 설정 → 자료 관리의 "3개월 예시 자료 불러오기"가 이 파일을 읽는다.
// 돌리는 법: node tools/make-demo.js   (playwright 가 깔려 있어야 한다)
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), U = "file://" + ROOT + "/index.html";

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" });
  const errs = [];
  page.on("pageerror", e => errs.push("PAGEERR " + e.message));
  page.on("console", m => { if (m.type() === "error") errs.push("CONSOLE " + m.text()); });
  await page.clock.install({ time: new Date("2027-01-31T19:00:00+09:00") }); // 1월 말에 정리하는 것으로
  await page.goto(U); await page.waitForTimeout(300);

  // ───────── 1. 기초 등록 + 근로자 + 근무 기록 + 장부 (프로그램의 기능을 그대로 불러서 넣는다) ─────────
  const info = await page.evaluate(() => {
    const DB = App.DB, LG = App.Ledger, S = DB.settings();
    let seed = 20261101;
    const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = (a, b) => a + rnd() * (b - a), k = (n, u) => Math.round(n / (u || 1000)) * (u || 1000);
    const FROM = "2026-11-01", TO = "2027-01-31";
    const dates = []; for (let d = FROM; d <= TO; d = App.addDays(d, 1)) dates.push(d);
    const dow = App.dow, isOpen = d => dow(d) !== 0 && d !== "2027-01-01"; // 일요일, 새해 첫날은 쉰다
    const months = ["2026-11", "2026-12", "2027-01"];

    // 회사 정보
    S.company = { name: "한빛식당", bizNo: "123-45-67890", ceo: "김한빛", address: "서울시 ○○구 ○○로 12, 1층", phone: "02-123-4567" };
    // 근무 설정
    Object.assign(S.work, { payDay: "매월 말일", sites: ["홀", "주방", "배달"], defaultType: "daily", defaultPayType: "hourly", dayHours: 8, quick: [1, 0.5, 1.5] });
    // 근로자 항목: 신고와 이체에 필요한 것 켜기
    ["birth", "rrn", "bank", "account", "startDate", "memo"].forEach(id => { DB.field(id).on = true; });
    S.fields.push({ id: "c_role", label: "맡은 일", type: "select", options: ["홀 서빙", "주방 보조", "설거지", "배달"], on: true, custom: true });
    // 급여에서 직접 적는 항목 하나 더
    S.extras.splice(2, 0, { id: "x_weekly", name: "주휴수당", kind: "pay", nontax: false });
    // 장부 설정
    Object.assign(S.ledger, { taxType: "general", goal: 28000000, cashFloat: 200000 });
    S.ledger.parties = [
      { name: "한빛식자재", bizNo: "211-81-10001", memo: "채소·공산품, 화·목·토 배송" }, { name: "대성정육", bizNo: "211-81-10002", memo: "돼지·소고기" },
      { name: "청해수산", bizNo: "211-81-10003", memo: "생선·해물, 금요일" }, { name: "우리주류", bizNo: "211-81-10004", memo: "소주·맥주" },
      { name: "서울도시가스", bizNo: "", memo: "" }, { name: "한국전력", bizNo: "", memo: "" }, { name: "수도사업소", bizNo: "", memo: "두 달에 한 번" },
      { name: "건물주 박○○", bizNo: "211-12-10005", memo: "월세·관리비" }, { name: "세무법인 정담", bizNo: "211-86-10006", memo: "기장료 매달 10일" },
      { name: "배달의민족", bizNo: "", memo: "매주 월요일 정산" }, { name: "○○건설 현장사무소", bizNo: "211-81-10007", memo: "단체 도시락, 월말 결제" }, { name: "△△교회", bizNo: "", memo: "단체 식사" }
    ];
    S.favs = ["acct/close", "acct/entry", "acct/list", "pay/grid", "pay/calc"];
    S.depts = [];
    const dHall = DB.addDept("D01", "홀").id, dKit = DB.addDept("D02", "주방").id, dDel = DB.addDept("D03", "배달").id;
    DB.saveSettings();

    // ── 근로자 ──
    const W = {};
    const mk = (key, o) => { W[key] = DB.addWorker(o); };
    mk("park", { name: "박정숙", dept: dKit, type: "daily", payType: "daily", rate: 130000, rateHist: [{ from: "2027-01-01", rate: 135000 }], phone: "010-2000-1001", birth: "1968-04-12", rrn: "680412-2000001", bank: "국민", account: "111-21-000001", startDate: "2026-11-02", c_role: "주방 보조", memo: "찬모. 월~토" });
    mk("lee", { name: "이수진", dept: dHall, type: "daily", payType: "hourly", rate: 10320, rateHist: [{ from: "2027-01-01", rate: 10700 }], phone: "010-2000-1002", birth: "2003-09-21", rrn: "030921-4000002", bank: "신한", account: "110-222-000002", startDate: "2026-11-02", c_role: "홀 서빙", memo: "평일 저녁 5시간" });
    mk("kim", { name: "김도윤", dept: dHall, type: "daily", payType: "hourly", rate: 11000, rateHist: [{ from: "2027-01-01", rate: 11300 }], phone: "010-2000-1003", birth: "2001-02-08", rrn: "010208-3000003", bank: "카카오뱅크", account: "3333-01-000003", startDate: "2026-11-07", c_role: "홀 서빙", memo: "토요일 알바" });
    mk("choi", { name: "최영호", dept: dDel, type: "free", payType: "daily", rate: 90000, phone: "010-2000-1004", birth: "1985-11-30", rrn: "851130-1000004", bank: "농협", account: "302-0000-0004-11", startDate: "2026-11-03", c_role: "배달", memo: "프리랜서(3.3%). 화~토 저녁" });
    mk("jung", { name: "정미경", dept: dKit, type: "daily", payType: "hourly", rate: 10320, rateHist: [{ from: "2027-01-01", rate: 10700 }], phone: "010-2000-1005", birth: "1972-07-03", rrn: "720703-2000005", bank: "우리", account: "1002-000-000005", startDate: "2026-11-02", c_role: "설거지", memo: "월·수·금 4시간" });
    mk("yoon", { name: "윤태식", dept: dKit, type: "daily", payType: "daily", rate: 120000, phone: "010-2000-1006", birth: "1979-01-15", rrn: "790115-1000006", bank: "국민", account: "111-21-000006", startDate: "2026-11-02", c_role: "주방 보조", memo: "11월 13일까지 일하고 그만둠", active: false });
    mk("han", { name: "한지훈", dept: dHall, type: "daily", payType: "daily", rate: 120000, phone: "010-2000-1007", birth: "2002-06-19", rrn: "020619-3000007", bank: "토스뱅크", account: "1000-0000-0007", startDate: "2026-12-18", c_role: "홀 서빙", memo: "연말 단기 알바 (12월 18일~31일)", active: false });
    mk("oh", { name: "오세라", dept: dHall, type: "daily", payType: "hourly", rate: 10700, phone: "010-2000-1008", birth: "2004-12-02", rrn: "041202-4000008", bank: "하나", account: "123-000008-00107", startDate: "2027-01-05", c_role: "홀 서빙", memo: "1월부터. 평일 점심 4시간" });

    // ── 근무 기록 ──
    const rec = (w, date, o) => DB.addRecord(Object.assign({ date, wid: w.id }, o));
    const off = { park: ["2026-11-24", "2026-12-14", "2027-01-12"], lee: ["2026-12-17", "2027-01-08"], choi: ["2027-01-13", "2027-01-14"], jung: ["2026-11-18"] };
    const half = { "2026-11-13": 1, "2026-12-09": 1, "2027-01-21": 1 };
    dates.filter(isOpen).forEach(d => {
      const wd = dow(d);
      // 박정숙: 월~토
      if (off.park.indexOf(d) < 0) {
        if (d === "2026-11-21") { rec(W.park, d, { days: 0.5, site: "주방" }); rec(W.park, d, { days: 0.5, site: "홀", memo: "저녁에 홀 일손 도움" }); }
        else rec(W.park, d, half[d] ? { days: 0.5, site: "주방", memo: "오후 반차" } : { days: 1, site: "주방" });
      }
      // 이수진: 평일 저녁 5시간 (금요일은 가끔 6시간)
      if (wd >= 1 && wd <= 5 && off.lee.indexOf(d) < 0) { const long = wd === 5 && (+d.slice(8) % 2 === 0); rec(W.lee, d, long ? { hours: 6, site: "홀", memo: "마감 늦어짐" } : { hours: 5, site: "홀" }); }
      // 김도윤: 토요일 8시간 + 연말 이틀
      if (wd === 6) rec(W.kim, d, { hours: 8, site: "홀" });
      if (d === "2026-12-24" || d === "2026-12-31") rec(W.kim, d, { hours: 6, site: "홀", memo: "연말 지원" });
      // 최영호: 화~토
      if (wd >= 2 && off.choi.indexOf(d) < 0) rec(W.choi, d, Object.assign({ days: 1, site: "배달" }, (d === "2026-11-27" || d === "2027-01-22") ? { memo: "비·눈 와서 배달 많음" } : {}));
      // 정미경: 월·수·금 4시간
      if ((wd === 1 || wd === 3 || wd === 5) && off.jung.indexOf(d) < 0) rec(W.jung, d, { hours: 4, site: "주방" });
      // 윤태식: 11월 2일~13일 평일
      if (d >= "2026-11-02" && d <= "2026-11-13" && wd >= 1 && wd <= 5) rec(W.yoon, d, { days: 1, site: "주방" });
      // 한지훈: 연말 단기 (24일·31일은 특근 단가)
      if (d >= "2026-12-18" && d <= "2026-12-31" && d !== "2026-12-25") rec(W.han, d, (d === "2026-12-24" || d === "2026-12-31") ? { days: 1, rate: 150000, site: "홀", memo: "연말 특근", slip: "S20261231-1" } : { days: 1, site: "홀", slip: "S20261231-1" });
      // 오세라: 1월 5일부터 평일 점심 4시간
      if (d >= "2027-01-05" && wd >= 1 && wd <= 5) rec(W.oh, d, { hours: 4, site: "홀" });
    });
    DB.saveRecords();

    // ── 장부: 날마다 매출 마감 ──
    const sales = {}; // 날짜별 결제 방법별 매출
    dates.filter(isOpen).forEach(d => {
      const wd = dow(d), m = d.slice(0, 7);
      let base = pick(880000, 1080000) * (wd === 6 ? 1.35 : wd === 5 ? 1.12 : 1) * (m === "2026-12" ? 1.12 : m === "2027-01" ? 0.93 : 1);
      if (d === "2026-12-24" || d === "2026-12-25" || d === "2026-12-31") base *= 1.3;
      if (d === "2026-11-27" || d === "2027-01-22") base *= 0.85; // 궂은 날: 홀 손님은 줄고 배달은 늘어남
      const bad = d === "2026-11-27" || d === "2027-01-22";
      const part = { 현금: pick(0.11, 0.15), 배달앱: bad ? 0.34 : pick(0.17, 0.23), 계좌이체: pick(0.03, 0.06) };
      part.카드 = 1 - part.현금 - part.배달앱 - part.계좌이체;
      sales[d] = {};
      ["현금", "카드", "배달앱", "계좌이체"].forEach(mm => {
        const a = k(base * part[mm]); sales[d][mm] = a;
        LG.add({ date: d, kind: "in", cat: "c_sales", amount: a, method: mm, proof: mm === "현금" ? "없음" : "카드", src: "close", memo: d === "2026-12-24" ? "크리스마스 이브, 예약 손님 많음" : bad ? "비·눈 와서 홀 손님 적음" : "" }, true);
      });
    });
    const out = (date, cat, amount, party, method, proof, memo, more) => LG.add(Object.assign({ date, kind: "out", cat, amount, party, method, proof, memo: memo || "" }, more || {}), true);

    // 배달앱 수수료: 매주 월요일에 지난주 치 정산
    dates.filter(d => dow(d) === 1 && d > FROM).forEach(d => {
      let s = 0; for (let i = 1; i <= 7; i++) { const x = sales[App.addDays(d, -i)]; if (x) s += x.배달앱; }
      if (s) out(d, "c_fee", k(s * 0.098, 100), "배달의민족", "계좌이체", "세금계산서", "지난주 수수료·광고비");
    });
    // 카드 수수료: 달마다 말일
    months.forEach(m => { let s = 0; Object.keys(sales).forEach(d => { if (d.slice(0, 7) === m) s += sales[d].카드; }); out(m + "-" + App.pad2(App.monthDays(m)), "c_fee", k(s * 0.0125, 100), "카드사", "계좌이체", "계산서", "카드 수수료"); });

    // 재료비: 거래처별 배송 요일
    dates.filter(isOpen).forEach(d => {
      const wd = dow(d), dec = d.slice(0, 7) === "2026-12" ? 1.1 : 1;
      if (wd === 2 || wd === 4 || wd === 6) out(d, "c_cogs", k(pick(250000, 420000) * dec), "한빛식자재", "계좌이체", "세금계산서", "채소·공산품");
      if (wd === 1 || wd === 4) out(d, "c_cogs", k(pick(190000, 310000) * dec), "대성정육", "계좌이체", "세금계산서", "돼지고기·소고기");
      if (wd === 5) out(d, "c_cogs", k(pick(150000, 260000) * dec), "청해수산", "계좌이체", "세금계산서", "생선·해물");
      if (wd === 3) out(d, "c_cogs", k(pick(180000, 300000) * dec), "우리주류", "계좌이체", "세금계산서", "소주·맥주·음료");
      if (rnd() < 0.22) out(d, "c_cogs", k(pick(18000, 62000), 100), "동네마트", rnd() < 0.5 ? "현금" : "카드", rnd() < 0.5 ? "현금영수증" : "카드", "급하게 산 재료");
      if (wd === 2 && rnd() < 0.9) out(d, "c_car", k(pick(18000, 27000), 100), "○○주유소", "카드", "카드", "배달 오토바이 기름");
    });
    // 증빙이 모자란 지출 (실제로 흔한 실수)
    out("2026-11-11", "c_cogs", 86000, "새벽시장", "현금", "간이영수증", "채소 급하게 구입");
    out("2026-12-19", "c_cogs", 132000, "새벽시장", "현금", "없음", "연말 예약 재료, 영수증 못 받음");

    // 공과금
    out("2026-11-12", "c_util", 368000, "서울도시가스", "계좌이체", "세금계산서", "10월 사용분"); out("2026-12-11", "c_util", 412000, "서울도시가스", "계좌이체", "세금계산서", "11월 사용분"); out("2027-01-12", "c_util", 478000, "서울도시가스", "계좌이체", "세금계산서", "12월 사용분");
    out("2026-11-18", "c_util", 421000, "한국전력", "계좌이체", "세금계산서", "10월 사용분"); out("2026-12-18", "c_util", 446000, "한국전력", "계좌이체", "세금계산서", "11월 사용분"); out("2027-01-18", "c_util", 503000, "한국전력", "계좌이체", "세금계산서", "12월 사용분");
    out("2026-11-25", "c_util", 124000, "수도사업소", "계좌이체", "없음", "9~10월 수도요금", { vat: false }); out("2027-01-25", "c_util", 131000, "수도사업소", "계좌이체", "없음", "11~12월 수도요금", { vat: false });
    // 소모품
    [["2026-11-05", 87400, "포장 용기·비닐"], ["2026-11-19", 43800, "세제·수세미"], ["2026-12-03", 96500, "포장 용기·나무젓가락"], ["2026-12-21", 58200, "휴지·물티슈"], ["2027-01-06", 91300, "포장 용기"], ["2027-01-20", 39900, "주방 세제"]].forEach(x => out(x[0], "c_supply", x[1], "쿠팡", "카드", "카드", x[2]));
    // 수리
    out("2026-11-16", "c_repair", 180000, "○○주방설비", "현금", "간이영수증", "식기세척기 펌프 수리"); out("2027-01-15", "c_repair", 250000, "○○보일러", "계좌이체", "세금계산서", "보일러 순환펌프 교체");
    // 광고
    months.forEach(m => out(m + "-07", "c_ad", 110000, "네이버 플레이스 광고", "카드", "카드", "검색 광고"));
    out("2026-12-08", "c_ad", 150000, "○○인쇄", "계좌이체", "세금계산서", "송년 모임 전단지 2,000장");
    // 직원 식대·회식, 접대
    out("2026-12-30", "c_welfare", 286000, "○○고깃집", "카드", "카드", "직원 송년 회식 (7명)"); out("2026-11-28", "c_welfare", 54000, "○○제과", "카드", "카드", "직원 간식·생일 케이크"); out("2027-01-23", "c_welfare", 48000, "○○약국", "카드", "카드", "직원용 상비약·파스");
    out("2026-12-23", "c_ent", 150000, "○○과일", "카드", "카드", "거래처 연말 선물 (과일 3상자)");
    // 장비 구입, 4대보험 회사 몫, 부가세 납부
    out("2026-12-03", "c_asset", 1650000, "○○주방설비", "계좌이체", "세금계산서", "업소용 냉장고 45박스 교체");
    out("2026-12-10", "c_tax", 348000, "4대보험 공단", "계좌이체", "없음", "11월분 4대보험 (회사 부담분)"); out("2027-01-10", "c_tax", 372000, "4대보험 공단", "계좌이체", "없음", "12월분 4대보험 (회사 부담분)");
    out("2027-01-25", "c_tax", 2314000, "세무서", "계좌이체", "없음", "2026년 2기 부가세 납부");
    // 개인 돈 (가게 카드로 쓴 것)
    out("2026-11-14", "c_personal", 85000, "○○의원", "카드", "카드", "사장 개인 병원비"); out("2027-01-09", "c_personal", 124000, "○○뷔페", "카드", "카드", "가족 외식");
    // 기타 수입
    LG.add({ date: "2026-12-15", kind: "in", cat: "c_in_etc", amount: 45000, method: "현금", proof: "없음", party: "○○자원", memo: "폐식용유·빈 병 판매" }, true);
    LG.add({ date: "2027-01-11", kind: "in", cat: "c_in_etc", amount: 30000, method: "계좌이체", proof: "없음", party: "카드사", memo: "단말기 이용 캐시백" }, true);
    // 외상: 받을 돈
    LG.add({ date: "2026-11-20", kind: "in", cat: "c_sales", amount: 1320000, method: "계좌이체", proof: "세금계산서", party: "○○건설 현장사무소", memo: "11월 현장 도시락 120개 (12월 10일 입금됨)", paidDate: "2026-12-10" }, true);
    LG.add({ date: "2026-12-22", kind: "in", cat: "c_sales", amount: 880000, method: "계좌이체", proof: "계산서", party: "△△교회", memo: "송년 단체 식사 40명", pending: true, due: "2026-12-31" }, true);
    LG.add({ date: "2027-01-20", kind: "in", cat: "c_sales", amount: 990000, method: "계좌이체", proof: "세금계산서", party: "○○건설 현장사무소", memo: "1월 현장 도시락 90개", pending: true, due: "2027-02-10" }, true);
    // 외상: 줄 돈
    out("2026-12-29", "c_cogs", 365000, "청해수산", "계좌이체", "세금계산서", "연말 해물 추가 주문 (1월 5일 결제함)", { paidDate: "2027-01-05" });
    out("2027-01-28", "c_cogs", 420000, "대성정육", "계좌이체", "세금계산서", "설 준비 고기, 다음 달 5일 결제", { pending: true, due: "2027-02-05" });
    // 전표로 한꺼번에 적은 영수증 (달마다 말일에 정리)
    [["2026-11-30", "L20261130-1", [["c_supply", 12800, "다이소", "주방 집게·국자"], ["c_trip", 18400, "택시", "식자재 급하게 가지러"], ["c_supply", 23500, "○○철물", "전구·건전지"], ["c_ship", 9000, "○○퀵", "거래처 서류"]]],
     ["2026-12-31", "L20261231-1", [["c_supply", 31000, "다이소", "연말 장식·일회용 컵"], ["c_ship", 12000, "○○퀵", "단체 도시락 배달"], ["c_trip", 22300, "택시", "늦은 마감 직원 귀가"]]],
     ["2027-01-31", "L20270131-1", [["c_supply", 16500, "다이소", "수세미·고무장갑"], ["c_trip", 15800, "주차장", "식자재 시장 주차"], ["c_supply", 27000, "○○철물", "문 손잡이 교체"]]]
    ].forEach(sl => sl[2].forEach(x => out(sl[0], x[0], x[1], x[2], "현금", x[1] > 30000 ? "현금영수증" : "간이영수증", x[3], { slip: sl[1] })));
    DB.saveTxns();

    // 매달 나가는 돈
    [["월세", "c_rent", 2200000, 1, "건물주 박○○", "계좌이체", "세금계산서"], ["관리비", "c_rent", 180000, 1, "건물주 박○○", "계좌이체", "세금계산서"], ["화재보험", "c_ins", 45000, 5, "○○화재", "계좌이체", "없음"],
     ["세무사 기장료", "c_fee", 110000, 10, "세무법인 정담", "계좌이체", "세금계산서"], ["포스·카드단말기", "c_fee", 22000, 12, "○○포스", "카드", "카드"], ["정수기 렌탈", "c_supply", 33000, 15, "○○정수기", "카드", "카드"],
     ["인터넷·전화", "c_tel", 55000, 20, "KT", "카드", "카드"], ["대출 이자", "c_int", 320000, 25, "○○은행", "계좌이체", "없음"]
    ].forEach(r => DB.recurring().push({ id: App.uid("rc"), name: r[0], kind: "out", cat: r[1], amount: r[2], day: r[3], party: r[4], method: r[5], proof: r[6], on: true }));
    DB.saveRecurring();
    months.forEach(m => LG.applyRecurring(m));

    // 현금 맞추기: 거의 날마다 세어 봄. 몇 번은 안 맞음
    const diffs = { "2026-11-09": -5000, "2026-11-26": 3000, "2026-12-12": -12000, "2026-12-24": 10000, "2027-01-16": -2000 };
    Object.keys(sales).forEach(d => {
      if (rnd() < 0.12 && !(d in diffs)) return; // 바빠서 못 센 날
      const spent = LG.between(d, d).filter(t => t.kind === "out" && t.method === "현금" && t.src !== "close").reduce((a, t) => a + t.amount, 0);
      const expected = S.ledger.cashFloat + sales[d].현금 - spent;
      DB.cash()[d] = { counted: expected + (diffs[d] || 0), expected };
    });
    DB.saveCash();

    // 급여에서 사람마다 더하고 뺄 것 (식대, 주휴수당, 연말 수당, 가불금)
    const A = DB.adjust(), put = (m, w, ex) => { const key = m + "-01~" + m + "-" + App.pad2(App.monthDays(m)); (A[key] || (A[key] = {}))[w.id] = { extras: ex, over: {} }; };
    put("2026-11", W.park, { x_meal: 100000 }); put("2026-11", W.lee, { x_weekly: 206400 }); put("2026-11", W.choi, { x_adv: 200000 });
    put("2026-12", W.park, { x_meal: 100000, x_bonus: 100000 }); put("2026-12", W.lee, { x_weekly: 206400, x_bonus: 50000 }); put("2026-12", W.han, { x_bonus: 30000 });
    put("2027-01", W.park, { x_meal: 100000 }); put("2027-01", W.lee, { x_weekly: 214000 }); put("2027-01", W.oh, { x_weekly: 128400 });
    DB.saveAdjust();
    return { workers: DB.workers().length, records: DB.records().length, txns: DB.txns().length, ids: Object.keys(W).reduce((o, x) => { o[x] = W[x].id; return o; }, {}) };
  });
  console.log("기초 자료:", JSON.stringify({ workers: info.workers, records: info.records, txns: info.txns }));

  // ───────── 2. 급여 계산 → 확정 저장 → 줬어요 표시 (실제 화면을 눌러서) ─────────
  await page.goto(U + "#pay/calc"); await page.waitForTimeout(300);
  await page.click('[data-m="-1"]'); await page.click('[data-m="-1"]'); await page.waitForTimeout(200); // 11월로
  const runs = [["2026년 11월 급여", "2026-11-30", "all"], ["2026년 12월 급여", "2026-12-31", "all"], ["2027년 1월 급여", "2027-01-31", ["박정숙", "이수진", "정미경"]]];
  for (let i = 0; i < runs.length; i++) {
    const [title, payDate, paid] = runs[i];
    const month = await page.textContent(".month-nav b");
    const net = await page.evaluate(() => App.Calc.run(App.Payroll.period()).map(r => r.worker.name + " " + r.net).join(", "));
    console.log(month.trim() + " 급여:", net);
    await page.click("[data-confirm]"); await page.waitForTimeout(150);
    await page.fill(".modal [data-title]", title); await page.fill(".modal [data-pay]", payDate);
    await page.click(".modal .btn.primary"); await page.waitForTimeout(400); // 급여대장 화면으로 넘어간다
    if (paid === "all") { await page.click("[data-allpaid]"); await page.waitForTimeout(150); }
    else await page.evaluate(names => { const pr = App.DB.payrolls().slice(-1)[0]; pr.rows.forEach(r => { r.paid = names.indexOf(r.worker.name) >= 0; }); App.DB.savePayrolls(); }, paid);
    if (i < runs.length - 1) { await page.goto(U + "#pay/calc"); await page.waitForTimeout(250); await page.click('[data-m="1"]'); await page.waitForTimeout(200); }
  }

  // ───────── 3. 마무리: 11월은 세무사에게 넘기고 마감 ─────────
  await page.goto(U + "#acct/tax"); await page.waitForTimeout(250);
  await page.selectOption("[data-year]", "2026"); await page.waitForTimeout(150);
  await page.click('[data-lock="2026-11"]'); await page.waitForTimeout(150);

  // ───────── 4. 서류·일정: 근로계약서, 보건증, 위생교육, 내 일정, 급여명세서 준 기록 ─────────
  const docs = await page.evaluate(() => {
    const DB = App.DB, S = DB.settings(), by = n => DB.workerByName(n);
    ["endDate", "healthDate"].forEach(id => { DB.field(id).on = true; });
    by("윤태식").endDate = "2026-11-13"; by("한지훈").endDate = "2026-12-31";
    // 보건증 검사일 (1년마다 다시). 12월·1월에 기한이 오는 사람이 있게
    Object.assign(by("박정숙"), { healthDate: "2026-01-15" }); Object.assign(by("이수진"), { healthDate: "2026-10-30" });
    Object.assign(by("김도윤"), { healthDate: "2026-11-05" }); Object.assign(by("정미경"), { healthDate: "2025-12-20" });
    Object.assign(by("윤태식"), { healthDate: "2026-06-01" }); Object.assign(by("한지훈"), { healthDate: "2026-12-16" });
    DB.saveWorkers();
    Object.assign(S.todo, { eduDate: "2026-03-17", ownerHealth: "2026-02-05" });
    DB.saveSettings();
    // 근로계약서 (오세라는 아직 안 써서 "계약서가 없는 사람"으로 보인다)
    const sched = (days, s, e, b) => { const o = {}; ["월", "화", "수", "목", "금", "토", "일"].forEach(d => o[d] = { on: days.indexOf(d) >= 0, s, e, b }); return o; };
    const base = { place: "한빛식당 (서울시 ○○구 ○○로 12, 1층)", hol: "일", bonus: false, bonusAmt: 0, extra: "", payDay: "매월 말일", payHow: "bank", parent: { name: "", birth: "", addr: "", phone: "", rel: "" }, famDoc: false, consent: false, memo: "" };
    const mk = (n, o) => { const w = by(n); const c = Object.assign({ id: App.uid("ct"), wid: w.id, made: w.startDate, given: w.startDate, from: w.startDate, to: "", wageType: w.payType, rate: w.rate,
      days: ["월", "화", "수", "목", "금", "토"], s: "09:00", e: "18:00", bs: "14:00", be: "15:00", sched: null, ins: { emp: true, acc: true, pen: false, hea: false } }, base, o);
      c.snap = { name: w.name, birth: w.birth || "", address: w.address || "", phone: w.phone || "" }; DB.contracts().push(c); };
    mk("박정숙", { kind: "daily", job: "주방 보조 (찬모)", s: "09:00", e: "18:00" });
    mk("이수진", { kind: "part", job: "홀 서빙", sched: sched(["월", "화", "수", "목", "금"], "17:00", "22:00", 0), extra: "주휴수당" });
    mk("김도윤", { kind: "part", job: "홀 서빙 (토요일)", sched: sched(["토"], "11:00", "20:00", 60), given: "" });
    mk("정미경", { kind: "part", job: "설거지", sched: sched(["월", "수", "금"], "10:00", "14:00", 0) });
    mk("윤태식", { kind: "daily", job: "주방 보조", to: "2026-11-13" });
    mk("한지훈", { kind: "fixed", job: "홀 서빙 (연말 단기)", to: "2026-12-31", wageType: "daily" });
    DB.saveContracts();
    // 급여명세서 준 기록: 11월은 모두, 12월은 한 사람 빼고, 1월은 아직
    const prs = DB.payrolls();
    prs[0].rows.forEach(r => { r.sent = { date: "2026-11-30", how: "공유" }; });
    prs[1].rows.forEach((r, i) => { if (i > 0) r.sent = { date: "2026-12-31", how: i % 2 ? "공유" : "글자 복사" }; });
    DB.savePayrolls();
    // 내 일정
    DB.todos().push({ id: App.uid("td"), date: "2026-11-20", title: "가스 안전 점검 날", memo: "도시가스 점검원 방문 (오후)", repeat: "month", lead: 3 });
    DB.todos().push({ id: App.uid("td"), date: "2026-12-28", title: "연말 재료 넉넉히 주문", memo: "1월 1일은 쉬어요", repeat: "", lead: "" });
    DB.todos().push({ id: App.uid("td"), date: "2027-01-20", title: "세무사에게 부가세 자료 보내기", memo: "회계 → 세무사 자료에서 엑셀 내려받기", repeat: "", lead: "" });
    DB.saveTodos();
    // 1월 20일까지의 신고 기한은 끝낸 것으로 (실제로 했다고 치고)
    const done = DB.todoDone();
    App.Todo.events("2026-11-01", "2027-01-20").forEach(e => { if (e.kind === "tax" || e.kind === "ins" || e.kind === "mine") done[e.key] = e.date; });
    DB.saveTodoDone();
    return { contracts: DB.contracts().length, todos: DB.todos().length, done: Object.keys(done).length };
  });
  console.log("서류·일정:", JSON.stringify(docs));

  // 화면이 모두 문제없이 열리는지 한 바퀴
  const ids = await page.evaluate(() => App.Nav.flat.map(x => x.id));
  for (const id of ids) { await page.goto(U + "#" + id); await page.waitForTimeout(60); }

  const data = await page.evaluate(() => {
    const d = App.DB.exportAll();
    const L = App.Ledger, sum = m => { const s = L.summary(L.month(m)); return [s.in, s.out, s.profit]; };
    return { json: JSON.stringify(d), stat: { txns: d.txns.length, records: d.records.length, workers: d.workers.length, payrolls: d.payrolls.length, "11월": sum("2026-11"), "12월": sum("2026-12"), "1월": sum("2027-01") } };
  });
  const head = "// 3개월 예시 자료 (한빛식당, 2026년 11월 ~ 2027년 1월). tools/make-demo.js 가 만든 파일이라 손으로 고치지 않는다.\n// 설정 → 자료 관리 → \"3개월 예시 자료 불러오기\"를 누를 때만 불러온다.\n";
  fs.writeFileSync(path.join(ROOT, "js/demo-data.js"), head + "App.DEMO = " + data.json + ";\n");
  console.log("만든 자료:", JSON.stringify(data.stat), "· 파일 크기", Math.round(data.json.length / 1024) + "KB");
  console.log(errs.length ? errs.join("\n") : "오류 없음");
  await browser.close();
})();
