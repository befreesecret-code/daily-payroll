// 메뉴 지도: 위쪽 큰 메뉴(모듈) → 묶음 → 세부 메뉴(화면)
// 세부 메뉴의 id 가 주소(#acct/list)이고, js/pages/*.js 에서 App.screen(id, ...) 로 그 화면을 등록한다.
// keys 는 '메뉴 찾기'에서 같이 찾을 낱말이다. icon 은 js/icons.js 에 있는 선 아이콘 이름이다.
App.MENU = [
  { id: "home", name: "홈", icon: "home", home: "home", groups: [
    { name: "", items: [
      { id: "home", name: "홈", icon: "home", desc: "오늘 할 일과 이번 달 요약", keys: "처음 요약 대시보드" },
      { id: "home/todo", name: "할 일 달력", icon: "todo", desc: "신고 기한·보건증·내 일정", keys: "할일 일정 캘린더 스케줄 세금 신고 기한 마감일 알림 4대보험 보건증 위생교육 급여일" }
    ] }
  ] },
  { id: "acct", name: "회계", icon: "wallet", home: "acct/overview", groups: [
    { name: "기초등록", items: [
      { id: "acct/parties", name: "거래처 등록", icon: "building", desc: "자주 거래하는 곳", keys: "업체 상호 사업자번호" },
      { id: "acct/cats", name: "장부 항목", icon: "folder", desc: "매출·지출 종류", keys: "계정과목 분류 카테고리" },
      { id: "acct/recur", name: "매달 나가는 돈", icon: "repeat", desc: "월세·통신비 등", keys: "고정비 반복 정기 월세" }
    ] },
    { name: "입력", items: [
      { id: "acct/close", name: "매출 마감", icon: "receipt", desc: "하루 매출 한 번에", keys: "일일 마감 일매출 현금 시재 정산" },
      { id: "acct/entry", name: "들어온 돈·나간 돈 적기", icon: "pencil", desc: "한 건씩 빠르게", keys: "수입 지출 입력 매입 경비" },
      { id: "acct/slip", name: "전표 입력", icon: "doc", desc: "여러 줄 한꺼번에", keys: "전표 영수증 여러 줄" },
      { id: "acct/upload", name: "엑셀 올리기", icon: "tray", desc: "통장·카드 내역", keys: "업로드 은행 카드 통장 엑셀 붙여넣기" }
    ] },
    { name: "조회", items: [
      { id: "acct/overview", name: "한눈에 보기", icon: "bars", desc: "이번 달 요약", keys: "요약 그래프 그림표 현황" },
      { id: "acct/list", name: "거래 목록", icon: "list", desc: "찾기·고치기", keys: "장부 내역 조회 검색 수정 삭제" },
      { id: "acct/cal", name: "달력", icon: "calendar", desc: "날마다 보기", keys: "캘린더 일별" },
      { id: "acct/pend", name: "받을 돈·줄 돈", icon: "swap", desc: "외상 관리", keys: "외상 미수금 미지급 채권 채무" }
    ] },
    { name: "보고서", items: [
      { id: "acct/report", name: "달별·항목별 표", icon: "line", desc: "얼마 벌고 썼나", keys: "손익 월별 보고서 요일별 부서별" },
      { id: "acct/labor", name: "인건비 비율", icon: "pie", desc: "매출에서 인건비가 차지하는 몫", keys: "인건비 비율 인건비율 매출 대비 인건비 노무비 요일별 직원 몇 명" },
      { id: "acct/party", name: "거래처별 내역서", icon: "person", desc: "인쇄·엑셀", keys: "거래처 원장 내역서 명세" },
      { id: "acct/vat", name: "부가세 어림", icon: "percent", desc: "떼어 둘 돈", keys: "부가가치세 세금 예상" },
      { id: "acct/tax", name: "세무사 자료", icon: "share", desc: "간편장부 엑셀·증빙·월 마감", keys: "세무사 간편장부 증빙 마감 잠금 신고" }
    ] }
  ] },
  { id: "pay", name: "급여", icon: "users", home: "pay/grid", groups: [
    { name: "기초등록", items: [
      { id: "pay/workers", name: "근로자 등록", icon: "users", desc: "이름과 금액만으로", keys: "직원 알바 사원 일용직 등록" },
      { id: "pay/contract", name: "근로계약서", icon: "sign", desc: "표준 양식으로 쓰고 인쇄·보내기", keys: "근로계약서 계약서 표준근로계약서 알바 아르바이트 단시간 연소자 친권자 동의서 교부" },
      { id: "pay/depts", name: "부서 등록", icon: "tag", desc: "부서코드·이름", keys: "부서 코드 팀 매장 현장" },
      { id: "pay/fields", name: "근로자 항목", icon: "sliders", desc: "등록할 때 적는 칸", keys: "항목 필드 주민번호 계좌 칸" }
    ] },
    { name: "근무 입력", items: [
      { id: "pay/grid", name: "근무표", icon: "table", desc: "엑셀 같은 한 달 표", keys: "출역표 출근부 공수 근태 월 표" },
      { id: "pay/cal", name: "달력", icon: "calendar", desc: "달력에 바로 적기", keys: "캘린더 근무 달력" },
      { id: "pay/slip", name: "전표 입력", icon: "doc", desc: "여러 줄 한꺼번에", keys: "근무 전표" },
      { id: "pay/upload", name: "엑셀 올리기", icon: "tray", desc: "근무 기록 엑셀", keys: "업로드 근무 엑셀 붙여넣기" }
    ] },
    { name: "급여", items: [
      { id: "pay/calc", name: "급여 계산", icon: "calc", desc: "세금·보험 자동 계산", keys: "급여 계산 세금 4대보험 3.3 일당" },
      { id: "pay/ledger", name: "급여대장", icon: "book", desc: "저장한 급여, 줬는지 표시", keys: "급여대장 지급 이체" },
      { id: "pay/slips", name: "급여명세서", icon: "printer", desc: "인쇄·PDF", keys: "명세서 임금명세서 인쇄 pdf" }
    ] },
    { name: "조회·보고서", items: [
      { id: "pay/records", name: "근무 기록 목록", icon: "list", desc: "찾기·고치기", keys: "근무 내역 조회 검색" },
      { id: "pay/summary", name: "부서별 집계", icon: "bars", desc: "부서·장소·사람별", keys: "집계 부서별 현장별 연간" },
      { id: "pay/filing", name: "신고 자료", icon: "mail", desc: "지급명세서·근로내용확인", keys: "신고 홈택스 일용근로 지급명세서 근로내용확인" }
    ] }
  ] },
  { id: "base", name: "기초등록", icon: "store", home: "base/company", groups: [
    { name: "기초등록", items: [
      { id: "base/company", name: "회사 정보", icon: "store", desc: "상호·사업자번호", keys: "회사 상호 대표 사업자등록번호" },
      { id: "base/consts", name: "세율·기준값", icon: "hash", desc: "세금·보험료율", keys: "세율 보험료율 최저임금 기준" },
      { id: "base/items", name: "계산 방법", icon: "sigma", desc: "급여 계산식", keys: "계산식 수당 공제 항목 식" },
      { id: "base/template", name: "명세서 양식", icon: "pagedit", desc: "워드처럼 고치기", keys: "명세서 양식 서식 편집" }
    ] }
  ] },
  { id: "set", name: "설정", icon: "gear", home: "set/ledger", groups: [
    { name: "설정", items: [
      { id: "set/ledger", name: "장부 설정", icon: "book", desc: "사업 종류·결제 방법", keys: "과세유형 간이 일반 면세 결제 목표 현금" },
      { id: "set/work", name: "근무 설정", icon: "clock", desc: "근무 기록 기본값", keys: "근무 기본시간 장소 구분" },
      { id: "set/features", name: "메뉴·기능 켜고 끄기", icon: "toggle", desc: "안 쓰는 것 숨기기", keys: "메뉴 숨기기 기능 알림" },
      { id: "set/data", name: "자료 관리", icon: "drive", desc: "백업·되살리기", keys: "백업 복원 지우기 초기화 연습용 버전" }
    ] }
  ] }
];

// 메뉴에서 쓰는 도우미
App.Nav = (function () {
  const flat = [];
  App.MENU.forEach(m => m.groups.forEach(g => g.items.forEach(it => flat.push({ id: it.id, name: it.name, icon: it.icon, desc: it.desc || "", keys: it.keys || "", mod: m, group: g.name }))));
  // 예전 주소로 들어와도 길을 잃지 않게
  const ALIAS = { ledger: "acct/overview", workers: "pay/workers", attendance: "pay/grid", payroll: "pay/calc", reports: "pay/ledger", settings: "base/company" };
  function find(id) { return flat.filter(x => x.id === id)[0] || null; }
  function resolve(hash) {
    let id = String(hash || "").replace(/^#/, "");
    if (ALIAS[id]) id = ALIAS[id];
    return find(id) || find("home");
  }
  function hidden(id) { return (App.DB.settings().features.menu || {})[id] === false; }
  function visible(mod) { const out = []; mod.groups.forEach(g => g.items.forEach(it => { if (!hidden(it.id)) out.push(it); })); return out; }
  // 그 큰 메뉴에 보이는 화면이 하나라도 있는지
  function modOn(modId) { const m = App.MENU.filter(x => x.id === modId)[0]; return !!m && visible(m).length > 0; }
  // 메뉴 찾기
  function search(q) {
    q = String(q || "").trim().toLowerCase().replace(/\s+/g, "");
    const list = flat.filter(x => !hidden(x.id) && x.id !== "home");
    if (!q) return [];
    const score = x => {
      const n = x.name.toLowerCase().replace(/\s+/g, "");
      if (n.indexOf(q) === 0) return 0;
      if (n.indexOf(q) > 0) return 1;
      if ((x.mod.name + x.group).replace(/\s+/g, "").indexOf(q) >= 0) return 2;
      if ((x.keys + x.desc).toLowerCase().replace(/\s+/g, "").indexOf(q) >= 0) return 3;
      return 9;
    };
    return list.map(x => ({ x, s: score(x) })).filter(o => o.s < 9).sort((a, b) => a.s - b.s).map(o => o.x).slice(0, 10);
  }
  // 즐겨찾기 (설정에 저장해서 백업에도 들어간다)
  function favs() { const S = App.DB.settings(); if (!Array.isArray(S.favs)) S.favs = ["acct/close", "acct/list", "pay/calc"]; return S.favs.filter(id => find(id)); }
  function toggleFav(id) {
    const S = App.DB.settings(); favs();
    const i = S.favs.indexOf(id);
    if (i >= 0) S.favs.splice(i, 1); else S.favs.push(id);
    App.DB.saveSettings();
    return i < 0;
  }
  // 최근에 쓴 메뉴, 큰 메뉴마다 마지막으로 본 화면, 왼쪽 메뉴 접기 (이 컴퓨터에만 기억)
  function state() { return App.store.get("nav", { recent: [], last: {}, collapsed: false, closed: {} }); }
  function save(st) { App.store.set("nav", st); }
  function visit(item) {
    const st = state();
    st.last = st.last || {}; st.last[item.mod.id] = item.id;
    if (item.id !== "home") { st.recent = [item.id].concat((st.recent || []).filter(x => x !== item.id)).slice(0, 6); }
    save(st);
  }
  function lastOf(mod) { if (mod.id === "home") return "home"; const st = state(), id = (st.last || {})[mod.id]; return id && find(id) && !hidden(id) ? id : (visible(mod)[0] && !hidden(mod.home) ? mod.home : (visible(mod)[0] || {}).id) || "home"; }
  return { flat, find, resolve, hidden, visible, modOn, search, favs, toggleFav, state, save, visit, lastOf };
})();
