// 자료 보관함: 설정, 근로자, 근무 기록, 급여대장
// 화면 코드는 localStorage 를 직접 쓰지 않고 항상 App.DB 를 거친다. (나중에 서버 저장으로 바꾸기 쉽게)
App.DB = (function () {
  const store = App.store;

  const PAY_TYPES = [
    { id: "daily", name: "일급", unit: "일" },
    { id: "hourly", name: "시급", unit: "시간" },
    { id: "weekly", name: "주급", unit: "주" },
    { id: "monthly", name: "월급", unit: "달" }
  ];

  // 기본 급여명세서 양식 (설정에서 워드처럼 고칠 수 있다)
  const DEFAULT_TEMPLATE =
    '<h1 style="text-align:center">급 여 명 세 서</h1>' +
    '<p style="text-align:center">{{기간}}</p>' +
    "<table><tbody>" +
    "<tr><th>회사</th><td>{{회사명}}</td><th>지급일</th><td>{{지급일}}</td></tr>" +
    "<tr><th>이름</th><td>{{이름}}</td><th>생년월일</th><td>{{생년월일}}</td></tr>" +
    "<tr><th>부서</th><td>{{부서}}</td><th>구분</th><td>{{구분}}</td></tr>" +
    "<tr><th>급여 형태</th><td colspan=\"3\">{{급여형태}} {{단가}}</td></tr>" +
    "<tr><th>근무일수</th><td>{{근무일수}}</td><th>근무시간</th><td>{{근무시간}}</td></tr>" +
    "</tbody></table>" +
    "<h3>지급 내역</h3><div>{{지급내역표}}</div>" +
    "<h3>공제 내역</h3><div>{{공제내역표}}</div>" +
    "<table><tbody><tr><th>지급 합계</th><td>{{지급합계}}</td><th>공제 합계</th><td>{{공제합계}}</td><th>실제 받는 돈</th><td><b>{{실지급액}}</b></td></tr></tbody></table>" +
    "<h3>계산 방법</h3><div>{{계산방법}}</div>" +
    "<h3>근무 내역</h3><div>{{근무내역표}}</div>" +
    '<p style="text-align:center">수고하셨습니다.</p>' +
    '<p style="text-align:center"><b>{{회사명}}</b></p>';

  // 0.2.0 의 기본 양식 (부서 칸이 없던 것). 손대지 않았다면 새 기본 양식으로 바꿔 준다
  const OLD_TEMPLATE = DEFAULT_TEMPLATE.replace('<tr><th>부서</th><td>{{부서}}</td><th>구분</th><td>{{구분}}</td></tr><tr><th>급여 형태</th><td colspan="3">{{급여형태}} {{단가}}</td></tr>', "<tr><th>구분</th><td>{{구분}}</td><th>급여 형태</th><td>{{급여형태}} {{단가}}</td></tr>");

  function defaults() {
    return {
      v: 1,
      company: { name: "", bizNo: "", ceo: "", address: "", phone: "", size5: false }, // size5: 늘 일하는 사람이 5명 이상인 가게 (계약서·알림 문구가 달라진다)
      work: {
        inputMode: "days",   // 근무표에서 먼저 보여줄 것: days(일수) / hours(시간)
        dayHours: 8,         // 하루 기본 근무시간
        weekStart: 1,        // 한 주의 시작 (1=월요일, 0=일요일)
        sites: [],           // 자주 쓰는 근무 장소
        defaultType: "daily",
        defaultPayType: "daily",
        payDay: ""           // 급여 지급일 안내 (예: 매월 10일)
      },
      // 부서: { id, code(부서코드), name(부서 이름) }
      depts: [],
      // 근로자 구분
      types: [
        { id: "daily", name: "일용직" },
        { id: "free", name: "프리랜서" },
        { id: "etc", name: "기타" }
      ],
      // 근로자 등록 항목. on=화면에 보임, locked=지울 수 없음(계산에 꼭 필요)
      fields: [
        { id: "name", label: "이름", type: "text", on: true, locked: true, required: true },
        { id: "dept", label: "부서", type: "dept", on: true },
        { id: "type", label: "구분", type: "wtype", on: true, locked: true },
        { id: "payType", label: "급여 형태", type: "paytype", on: true, locked: true },
        { id: "rate", label: "단가(금액)", type: "money", on: true, locked: true },
        { id: "phone", label: "연락처", type: "text", on: true },
        { id: "birth", label: "생년월일", type: "text", on: false, hint: "예: 1980-05-17" },
        { id: "rrn", label: "주민등록번호", type: "text", on: false, hint: "신고 자료에 쓰여요" },
        { id: "bank", label: "은행", type: "text", on: false },
        { id: "account", label: "계좌번호", type: "text", on: false },
        { id: "address", label: "주소", type: "text", on: false },
        { id: "startDate", label: "처음 일한 날", type: "date", on: false, hint: "4대보험 가입 신고 날짜와 근로계약서에 쓰여요" },
        { id: "endDate", label: "그만둔 날", type: "date", on: false, hint: "그만두면 적어 주세요. 4대보험 상실 신고와 마지막 급여 기한을 할 일 달력에 알려 드려요" },
        { id: "healthDate", label: "보건증 검사일", type: "date", on: false, hint: "음식점에서 일하면 해마다 다시 받아야 해요. 1년이 되기 전에 할 일 달력에 알려 드려요" },
        { id: "ins", label: "국민연금·건강보험", type: "select", options: ["자동", "항상 떼기", "떼지 않기"], on: false, hint: "자동: 한 달에 정해진 날 수 이상 일하면 뗍니다" },
        { id: "memo", label: "메모", type: "text", on: false }
      ],
      // 세율·기준값 (계산식에서 이름으로 불러 쓴다). pct=퍼센트로 보여주기
      consts: [
        { key: "일용공제", value: 150000, memo: "일용직: 하루 일당에서 이만큼은 세금을 매기지 않아요" },
        { key: "일용세율", value: 0.06, pct: true, memo: "일용직 소득세율" },
        { key: "일용세액공제율", value: 0.55, pct: true, memo: "일용직: 계산된 세금에서 깎아 주는 비율" },
        { key: "소액부징수기준", value: 1000, memo: "소득세가 이 금액보다 적으면 떼지 않아요" },
        { key: "지방소득세율", value: 0.1, pct: true, memo: "소득세의 몇 %를 지방소득세로 떼는지" },
        { key: "프리랜서세율", value: 0.03, pct: true, memo: "프리랜서(사업소득) 소득세율. 지방소득세까지 합치면 3.3%" },
        { key: "고용보험율", value: 0.009, pct: true, memo: "근로자가 내는 고용보험료율" },
        { key: "국민연금율", value: 0.0475, pct: true, memo: "근로자가 내는 국민연금 보험료율" },
        { key: "건강보험율", value: 0.03595, pct: true, memo: "근로자가 내는 건강보험료율" },
        { key: "장기요양율", value: 0.1314, pct: true, memo: "건강보험료의 몇 %를 장기요양보험료로 떼는지" },
        { key: "연금하한", value: 410000, memo: "국민연금을 계산할 때 쓰는 가장 낮은 월 소득" },
        { key: "연금상한", value: 6590000, memo: "국민연금을 계산할 때 쓰는 가장 높은 월 소득" },
        { key: "보험기준일수", value: 8, memo: "한 달에 이 날 수 이상 일하면 국민연금·건강보험을 뗍니다(자동일 때)" },
        { key: "최저시급", value: 10320, memo: "최저임금(시급). 이보다 적으면 알려 드려요" }
      ],
      // 해가 바뀌면 달라지는 값. consts 는 기준 해(constBase)의 값이고, 여기에는 그 뒤 해에 "달라진 것만" 적는다.
      // 어떤 날짜의 값 = 기준 해 값 + 그 날짜의 해까지 차례로 덮어쓴 값 (2028년을 안 적었으면 2027년 값을 그대로 쓴다)
      constBase: 2026,
      constYears: {
        // 2027년: 최저임금 10,700원(2026.8.5 고시), 국민연금 근로자 5.0%(법으로 정해짐), 장기요양 건강보험료의 13.90%(2026.10.30 의결)
        // 건강보험 3.595% 는 그대로. 고용보험 1.0%·프리랜서 2% 는 아직 확정 전이라 넣지 않았다 (docs/조사결과.md)
        "2027": { 최저시급: 10700, 국민연금율: 0.05, 장기요양율: 0.139 }
      },
      // 계산 항목. kind: pay(지급)/ded(공제). types: 적용할 구분(비어 있으면 모두)
      items: [
        { id: "basic", name: "기본급", kind: "pay", formula: "기본급", types: [], on: true, memo: "단가 × 일한 양 (일급·시급·주급·월급에 맞게 자동 계산)" },
        { id: "tax_d", name: "소득세", kind: "ded", formula: "소액부징수(십원절사(일별합(max(0, 일급여 - 일용공제) * 일용세율 * (1 - 일용세액공제율))), 소액부징수기준)", types: ["daily"], on: true, memo: "일용직: (하루 일당 - 15만원) × 6% × 45% 를 날마다 계산해서 더해요" },
        { id: "tax_f", name: "소득세", kind: "ded", formula: "십원절사(과세급여 * 프리랜서세율)", types: ["free"], on: true, memo: "프리랜서: 지급액의 3%" },
        { id: "ltax", name: "지방소득세", kind: "ded", formula: "십원절사(소득세 * 지방소득세율)", types: ["daily", "free"], on: true, memo: "소득세의 10%" },
        { id: "emp", name: "고용보험", kind: "ded", formula: "십원절사(과세급여 * 고용보험율)", types: ["daily"], on: true, memo: "지급액의 0.9%" },
        { id: "pen", name: "국민연금", kind: "ded", formula: "if(보험적용, 십원절사(min(max(과세급여, 연금하한), 연금상한) * 국민연금율), 0)", types: ["daily"], on: true, memo: "한 달 8일 이상 일한 경우에만" },
        { id: "hea", name: "건강보험", kind: "ded", formula: "if(보험적용, 십원절사(과세급여 * 건강보험율), 0)", types: ["daily"], on: true, memo: "한 달 8일 이상 일한 경우에만" },
        { id: "ltc", name: "장기요양보험", kind: "ded", formula: "십원절사(건강보험 * 장기요양율)", types: ["daily"], on: true, memo: "건강보험료의 일정 비율" }
      ],
      // 직접 금액을 적어 넣는 항목 (급여 계산 화면에서 사람마다 입력)
      extras: [
        { id: "x_meal", name: "식대", kind: "pay", nontax: true },
        { id: "x_bonus", name: "수당", kind: "pay", nontax: false },
        { id: "x_adv", name: "가불금", kind: "ded" },
        { id: "x_etc", name: "기타공제", kind: "ded" }
      ],
      // 기능 켜고 끄기
      features: {
        site: true,        // 근무 장소 칸
        memo: true,        // 메모 칸
        rate: true,        // 전표에서 그날 단가 바꾸기
        alertMinWage: true,
        alertIns: true,
        alertLong: true,
        motion: true,      // 부드러운 움직임 (버튼·메뉴·작은 창)
        alertLabor: true,  // 인건비 비율이 목표보다 높으면 홈에서 알리기
        alertSlip: true,   // 급여 주는 날이 지났는데 명세서를 안 준 사람 알리기
        menu: {}           // 메뉴 숨기기: { reports: false } 처럼
      },
      template: DEFAULT_TEMPLATE,
      // 할 일 달력 (js/todo.js)
      todo: {
        lead: 7,             // 며칠 전부터 '다가오는 할 일'에 보여 줄까
        kinds: { tax: true, ins: true, staff: true, health: true, pay: true, money: true }, // 저절로 넣는 일정 종류 켜고 끄기
        half: false,         // 원천세 반기납부 (1월·7월 10일에 한 번에)
        food: true,          // 음식점·식품 가게 (위생교육·보건증 알림)
        eduDate: "",         // 사장님이 마지막으로 위생교육 받은 날
        ownerHealth: "",     // 사장님 보건증 검사일
        notify: false,       // 컴퓨터 알림 (하루 한 번)
        // 쉬는 날(공휴일·대체공휴일). 신고 기한이 쉬는 날이면 다음 날로 미뤄진다. 설정에서 고칠 수 있다
        holidays: ["2026-01-01", "2026-02-16", "2026-02-17", "2026-02-18", "2026-03-02", "2026-05-05", "2026-05-25", "2026-06-03", "2026-08-17", "2026-09-24", "2026-09-25", "2026-10-05", "2026-10-09", "2026-12-25",
          "2027-01-01", "2027-02-05", "2027-02-08", "2027-03-01", "2027-05-05", "2027-05-13", "2027-08-16", "2027-09-14", "2027-09-15", "2027-09-16", "2027-10-04", "2027-10-11", "2027-12-27"]
      },
      // 가게 돈 장부
      ledger: {
        // 항목. kind: in(들어온 돈)/out(나간 돈). acct: 세무사에게 보낼 때 쓰는 이름(간편장부 계정과목)
        // novat: 부가세와 상관없는 항목, personal: 사업과 상관없는 개인 돈(남은 돈 계산에서 뺀다), asset: 오래 쓰는 물건(간편장부의 자산 칸)
        cats: [
          { id: "c_sales", name: "매출", kind: "in", acct: "매출액", on: true },
          { id: "c_in_etc", name: "기타 수입", kind: "in", acct: "기타수입금액", on: true, novat: true },
          { id: "c_cogs", name: "재료비·물건값", kind: "out", acct: "상품·재료비매입", on: true },
          { id: "c_labor", name: "인건비", kind: "out", acct: "급료", on: true, novat: true },
          { id: "c_rent", name: "월세(임차료)", kind: "out", acct: "임차료", on: true },
          { id: "c_util", name: "전기·가스·수도", kind: "out", acct: "기타비용(수도광열비)", on: true },
          { id: "c_tel", name: "통신비", kind: "out", acct: "기타비용(통신비)", on: true },
          { id: "c_supply", name: "소모품", kind: "out", acct: "소모품비", on: true },
          { id: "c_fee", name: "수수료(카드·배달앱)", kind: "out", acct: "지급수수료", on: true },
          { id: "c_ad", name: "광고비", kind: "out", acct: "광고선전비", on: true },
          { id: "c_car", name: "차량·기름값", kind: "out", acct: "차량유지비", on: true },
          { id: "c_ship", name: "배달·운반비", kind: "out", acct: "운반비", on: true },
          { id: "c_trip", name: "교통·출장비", kind: "out", acct: "여비교통비", on: true },
          { id: "c_welfare", name: "식대·복리후생", kind: "out", acct: "복리후생비", on: true },
          { id: "c_ent", name: "접대비", kind: "out", acct: "기업업무추진비", on: true },
          { id: "c_repair", name: "수리비", kind: "out", acct: "기타비용(수선비)", on: true },
          { id: "c_ins", name: "보험료", kind: "out", acct: "기타비용(보험료)", on: true, novat: true },
          { id: "c_tax", name: "세금·공과금", kind: "out", acct: "제세공과금", on: true, novat: true },
          { id: "c_int", name: "이자", kind: "out", acct: "지급이자", on: true, novat: true },
          { id: "c_asset", name: "장비·비품 구입", kind: "out", acct: "사업용 유형자산", on: true, asset: true },
          { id: "c_out_etc", name: "기타 지출", kind: "out", acct: "기타비용", on: true },
          { id: "c_personal", name: "개인 돈 (사업 아님)", kind: "out", acct: "사업무관", on: true, novat: true, personal: true }
        ],
        methods: ["현금", "카드", "계좌이체", "배달앱", "기타"],
        salesMethods: ["현금", "카드", "배달앱", "계좌이체"],   // '오늘 매출 마감'에 나오는 칸
        proofs: ["세금계산서", "계산서", "카드", "현금영수증", "간이영수증", "없음"],
        taxType: "general",   // general(일반과세자) / simple(간이과세자) / free(면세사업자)
        simpleRate: 0.15,     // 간이과세자 업종별 부가가치율
        autoPayroll: true,    // 급여대장을 저장하면 장부에 인건비로 저절로 적기
        goal: 0,              // 한 달 매출 목표
        cashFloat: 0,         // 거스름돈으로 금고에 늘 두는 현금 (현금 맞추기에 쓴다)
        locked: {},           // 마감한 달: { "2026-10": true } — 그 달 기록은 고칠 수 없다
        laborGoal: 30,        // 인건비 비율 목표 (%)
        laborBasis: "work",   // 인건비 비율: work(일한 날 기준) / book(장부에 적은 날 기준)
        laborSales: ["c_sales"], // 인건비 비율에서 '매출'로 볼 항목
        laborCats: ["c_labor"],  // '인건비'로 볼 항목
        laborBoss: false,     // 사장님이 내는 4대보험 어림을 인건비에 더하기
        parties: []           // 거래처: { name, bizNo, memo }
      }
    };
  }

  // ───── 불러오기 / 저장 ─────
  const cache = {};
  function load(key, fb) { if (!(key in cache)) cache[key] = store.get(key, fb); return cache[key]; }
  function save(key, val) { cache[key] = val; return store.set(key, val); }

  function settings() {
    if (cache.settings) return cache.settings;
    const d = defaults();
    const s = store.get("settings", null) || {};
    // 저장된 값에 없는 것은 기본값으로 채운다
    Object.keys(d).forEach(k => {
      if (s[k] === undefined) s[k] = d[k];
      else if (d[k] && typeof d[k] === "object" && !Array.isArray(d[k])) {
        Object.keys(d[k]).forEach(k2 => { if (s[k][k2] === undefined) s[k][k2] = d[k][k2]; });
      }
    });
    // 예전 설정에는 '부서' 항목이 없으니 이름 바로 뒤에 넣는다
    if (!s.fields.some(f => f.id === "dept")) {
      const at = s.fields.findIndex(f => f.id === "name");
      s.fields.splice(at + 1, 0, d.fields.filter(f => f.id === "dept")[0]);
    }
    // 새로 생긴 근로자 항목(그만둔 날, 보건증 검사일)을 '처음 일한 날' 뒤에 넣는다 (사장님이 지울 수 없는 기본 항목이라 다시 생기는 일은 없다)
    ["endDate", "healthDate"].forEach(id => {
      if (s.fields.some(f => f.id === id)) return;
      const prev = s.fields.findIndex(f => f.id === (id === "endDate" ? "startDate" : "endDate"));
      s.fields.splice(prev >= 0 ? prev + 1 : s.fields.length, 0, d.fields.filter(f => f.id === id)[0]);
    });
    const sd = s.fields.filter(f => f.id === "startDate")[0]; if (sd && !sd.hint) sd.hint = d.fields.filter(f => f.id === "startDate")[0].hint;
    if (!Array.isArray(s.depts)) s.depts = [];
    if (!s.constYears || typeof s.constYears !== "object") s.constYears = d.constYears;
    Object.keys(d.todo.kinds).forEach(k => { if (s.todo.kinds[k] === undefined) s.todo.kinds[k] = d.todo.kinds[k]; });
    if (s.template === OLD_TEMPLATE) s.template = DEFAULT_TEMPLATE;
    if (!Array.isArray(s.ledger.cats)) s.ledger.cats = d.ledger.cats;
    // 새로 생긴 기준값은 뒤에 붙인다
    d.consts.forEach(c => { if (!s.consts.some(x => x.key === c.key)) s.consts.push(c); });
    cache.settings = s;
    return s;
  }
  function saveSettings(s) { return save("settings", s || cache.settings); }

  function workers() { return load("workers", []); }
  function saveWorkers() { return save("workers", cache.workers); }
  function worker(id) { return workers().filter(w => w.id === id)[0] || null; }
  function workerByName(name) {
    const n = String(name || "").trim();
    return workers().filter(w => w.name === n)[0] || null;
  }
  function addWorker(data) {
    const S = settings();
    const w = Object.assign({
      id: App.uid("w"), name: "", type: S.work.defaultType, payType: S.work.defaultPayType,
      rate: 0, active: true, created: App.today()
    }, data);
    workers().push(w); saveWorkers();
    return w;
  }

  function records() { return load("records", []); }
  function saveRecords() { return save("records", cache.records); }
  function recordsBetween(from, to) { return records().filter(r => r.date >= from && r.date <= to); }
  function addRecord(r) {
    const rec = Object.assign({ id: App.uid("r") }, r);
    records().push(rec);
    return rec;
  }
  function removeRecords(ids) {
    const set = {}; ids.forEach(i => set[i] = 1);
    cache.records = records().filter(r => !set[r.id]);
    saveRecords();
  }
  function cleanRecord(r) { // 빈 값 정리
    ["days", "hours", "rate"].forEach(k => { const v = App.toNum(r[k]); if (v === null || (k !== "rate" && v === 0)) delete r[k]; else r[k] = v; });
    ["site", "memo"].forEach(k => { if (!r[k] || !String(r[k]).trim()) delete r[k]; else r[k] = String(r[k]).trim(); });
    return r;
  }
  function isEmptyRecord(r) { return !r.days && !r.hours; }

  function payrolls() { return load("payrolls", []); }
  function savePayrolls() { return save("payrolls", cache.payrolls); }

  // ───── 장부 ─────
  function txns() { return load("txns", []); }
  function saveTxns() { return save("txns", cache.txns); }
  function setTxns(list) { cache.txns = list; return saveTxns(); }
  // 현금 맞추기: { "2026-11-30": { counted(세어 본 돈), expected(장부대로라면) } }
  function cash() { return load("cash", {}); }
  function saveCash() { return save("cash", cache.cash); }
  function recurring() { return load("recurring", []); }
  function saveRecurring() { return save("recurring", cache.recurring); }

  // 급여 계산 화면에서 사람마다 손으로 넣은 값 (기간별)
  // 근로계약서: [{ id, wid, kind, made(쓴 날), given(준 날), from, to, ... }] (js/pages/contract.js)
  function contracts() { return load("contracts", []); }
  function saveContracts() { return save("contracts", cache.contracts); }
  // 할 일 달력: 사장님이 직접 넣은 일정 [{ id, date, title, memo, repeat("", "week", "month", "year") }], 끝낸 일 { 일정 열쇠: 끝낸 날 }
  function todos() { return load("todos", []); }
  function saveTodos() { return save("todos", cache.todos); }
  function todoDone() { return load("todoDone", {}); }
  function saveTodoDone() { return save("todoDone", cache.todoDone); }

  function adjust() { return load("adjust", {}); }
  function saveAdjust() { return save("adjust", cache.adjust); }

  function typeName(id) { const t = settings().types.filter(x => x.id === id)[0]; return t ? t.name : ""; }
  function payTypeName(id) { const t = PAY_TYPES.filter(x => x.id === id)[0]; return t ? t.name : ""; }
  function field(id) { return settings().fields.filter(f => f.id === id)[0] || null; }
  function fieldsOn() { return settings().fields.filter(f => f.on); }
  // 그 날짜에 쓰는 세율·기준값 모두 { 이름: 값 }. 날짜를 안 주면 오늘.
  function constsFor(date) {
    const S = settings(), out = {}, y = +String(date || App.today()).slice(0, 4);
    S.consts.forEach(c => out[c.key] = Number(c.value) || 0);
    Object.keys(S.constYears || {}).map(Number).sort((a, b) => a - b).forEach(yy => {
      if (yy > y) return;
      const o = S.constYears[yy] || {};
      Object.keys(o).forEach(k => { if (k in out) out[k] = Number(o[k]) || 0; });
    });
    return out;
  }
  function constVal(key, date) { return constsFor(date)[key] || 0; }
  // 그 날짜에 그 사람에게 적용되는 금액(단가). 근로자의 rateHist: [{ from: "2027-01-01", rate: 10700 }] — 그 날부터 바뀌는 금액
  function rateAt(w, date) {
    let rate = Number(w.rate) || 0;
    const d = String(date || App.today());
    (w.rateHist || []).slice().sort((a, b) => (a.from < b.from ? -1 : 1)).forEach(h => { if (h.from && h.from <= d) rate = Number(h.rate) || 0; });
    return rate;
  }

  // ───── 부서 ─────
  function depts() { return settings().depts; }
  function dept(id) { return depts().filter(d => d.id === id)[0] || null; }
  // 화면에 보이는 이름: "D01 영업팀"
  function deptLabel(id) { const d = dept(id); return d ? (d.code + (d.name ? " " + d.name : "")) : ""; }
  // 엑셀 등에서 적은 글자로 부서 찾기: 코드, 이름, "코드 이름" 모두 된다
  function deptFind(text) {
    const t = String(text === null || text === undefined ? "" : text).trim();
    if (!t) return null;
    const n = t.replace(/\s+/g, " ");
    return depts().filter(d => d.code === n || d.name === n || (d.code + " " + d.name) === n)[0]
      || depts().filter(d => d.code === n.split(" ")[0])[0] || null;
  }
  function addDept(code, name) {
    const d = { id: App.uid("d"), code: String(code).trim(), name: String(name || "").trim() };
    depts().push(d); saveSettings();
    return d;
  }
  // 근로자가 이 부서에 속하는지. deptId 가 "" 이면 모두, "-" 이면 부서 없는 사람
  function inDept(w, deptId) {
    if (!deptId) return true;
    if (deptId === "-") return !w.dept || !dept(w.dept);
    return w.dept === deptId;
  }

  // 근무 장소 목록: 설정에 적은 것 + 기록에 나온 것
  function sites() {
    const seen = {}, out = [];
    settings().work.sites.concat(records().map(r => r.site)).forEach(s => {
      if (s && !seen[s]) { seen[s] = 1; out.push(s); }
    });
    return out;
  }

  // ───── 백업 / 복원 / 지우기 ─────
  const KEYS = ["settings", "workers", "records", "payrolls", "adjust", "txns", "recurring", "cash", "contracts", "todos", "todoDone"];
  function exportAll() {
    const out = { app: "daily-payroll", version: window.APP_VERSION, date: new Date().toISOString() };
    KEYS.forEach(k => out[k] = store.get(k, null));
    return out;
  }
  function importAll(obj) {
    if (!obj || obj.app !== "daily-payroll") throw new Error("이 프로그램에서 만든 백업 파일이 아니에요.");
    KEYS.forEach(k => { if (obj[k] !== null && obj[k] !== undefined) store.set(k, obj[k]); else store.remove(k); });
    Object.keys(cache).forEach(k => delete cache[k]);
  }
  function clearAll(keepSettings) {
    KEYS.forEach(k => { if (!(keepSettings && k === "settings")) store.remove(k); });
    Object.keys(cache).forEach(k => delete cache[k]);
  }

  // 연습용 자료
  function addSample() {
    const names = [["김철수", "daily", "daily", 180000], ["이영희", "daily", "daily", 150000], ["박민수", "daily", "hourly", 12000], ["최지우", "free", "daily", 200000]];
    const ym = App.thisMonth();
    if (!depts().length) { addDept("D01", "현장1팀"); addDept("D02", "현장2팀"); }
    const sampleDept = i => (depts()[i % 2] || {}).id || "";
    const last = Math.min(App.monthDays(ym), +App.today().slice(8));
    names.forEach((n, i) => {
      if (workerByName(n[0])) return;
      const w = addWorker({ name: n[0], type: n[1], payType: n[2], rate: n[3], phone: "010-0000-000" + (i + 1), dept: sampleDept(i) });
      for (let d = 1; d <= last; d++) {
        const date = ym + "-" + App.pad2(d);
        const wd = App.dow(date);
        if (wd === 0 || (wd === 6 && i % 2) || (d + i) % 5 === 0) continue;
        const r = { date: date, wid: w.id, site: i % 2 ? "2현장" : "1현장" };
        if (n[2] === "hourly") r.hours = 8; else r.days = (d + i) % 7 === 0 ? 0.5 : 1;
        addRecord(r);
      }
    });
    saveRecords();
  }

  return {
    PAY_TYPES, DEFAULT_TEMPLATE, defaults, settings, saveSettings,
    workers, saveWorkers, worker, workerByName, addWorker,
    records, saveRecords, recordsBetween, addRecord, removeRecords, cleanRecord, isEmptyRecord,
    payrolls, savePayrolls, adjust, saveAdjust,
    txns, saveTxns, setTxns, recurring, saveRecurring, cash, saveCash,
    contracts, saveContracts, todos, saveTodos, todoDone, saveTodoDone,
    typeName, payTypeName, field, fieldsOn, constVal, constsFor, rateAt, sites,
    depts, dept, deptLabel, deptFind, addDept, inDept,
    exportAll, importAll, clearAll, addSample
  };
})();
