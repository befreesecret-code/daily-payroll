# 작업 안내 (Claude, Codex 등 모든 AI 공통)

이 저장소는 **개발을 모르는 사용자**의 웹 프로그램 "가게 장부·급여"다.
자영업자(가게 사장님)를 위한 **가게 돈 장부 + 급여 관리**가 기본 생각이다. (처음에는 일용직 급여관리로 시작했다)
"회계"는 작게 잡는다: 매출·지출 적기, 남은 돈 보기, 세무사에게 넘길 자료까지. 세금 신고 대행, 복식부기(차변·대변)는 하지 않는다.
지금은 테스트 → 수정을 반복하는 단계이고, 나중에 판매용 웹사이트로 바꿀 예정이다.
기능은 사용자가 하나씩 요청하면 그때 추가한다. 미리 넘겨짚어 만들지 않는다.

## 꼭 지킬 규칙

1. **고칠 때마다 `js/version.js` 의 `APP_VERSION` 을 올린다.** (예: 0.1.0 → 0.1.1)
   - 웹에 열려 있는 화면은 이 숫자가 바뀐 것을 보고 스스로 새로고침한다.
2. **작업이 끝나면 `main` 브랜치에 바로 커밋하고 push 한다.** 사용자는 Pull Request를 다룰 줄 모른다.
3. 빌드 도구(npm, 번들러 등)를 쓰지 않는다. 저장소 파일이 그대로 웹에 올라간다.
4. `<script type="module">` 은 쓰지 않는다. 사용자가 파일을 더블클릭해서 열어도 동작해야 한다.
5. 사용자에게 보이는 글은 모두 쉬운 한국어로 쓴다.
6. 끝나면 사용자에게 어떻게 확인하면 되는지 짧게 안내한다.
7. **설명은 초등학생도 알 수 있을 만큼 쉽게 한다.** 어려운 말(영어, 개발 용어)은 쓰지 않거나 바로 풀어 쓴다.
8. **사용자가 직접 해야 하는 일은 한 번에 한 단계만 알려 준다.** 사용자가 "했어"라고 답하면 다음 단계를 알려 준다.
   - 버튼을 누르면 메뉴나 목록이 나오는 경우, 거기서 무엇을 고르고 무엇을 바꿔야 하는지까지 한 번에 알려 준다. (메뉴만 열고 멈추게 하지 않는다.)

## 일하는 원칙 (사용자가 정함)

- 사용자가 말한 것을 가장 먼저 반영한다. 그 밖에 고치거나 더해야 할 방향은 AI가 직접 판단해서 기획·설계하고 반영한다.
- AI가 판단해서 넣은 기능은 사용자가 직접 고치거나 끌 수 있게 만든다. (설정 → 기능 켜고 끄기, 계산 방법, 근로자 항목 등)
- 기능을 새로 넣을 때는 시중의 ERP·일용직/프리랜서 급여 프로그램의 기능과 사용자 후기를 조사해서 좋은 점은 넣고 아쉬운 점은 피한다. 조사 내용은 `docs/조사결과.md` 에 정리한다.
- 세율·보험료율·최저임금은 해마다 바뀐다. 기본값을 고칠 때는 공식 자료를 확인하고 `js/data.js` 의 `consts` 를 고친다.

## 구조

화면 틀은 이카운트 ERP 방식이다: **맨 위 큰 메뉴(홈·회계·급여·기초등록·설정) → 왼쪽 세부 메뉴(기초등록·입력·조회·보고서 묶음) → 화면**.

```
index.html             화면 틀(위 메뉴, 왼쪽 메뉴, 제목) + 불러올 파일 목록 (새 파일은 여기 목록에 추가)
js/version.js          ★ 버전 (고칠 때마다 올리기)
js/core.js             도우미: App.store, 날짜·숫자, App.modal(작은 창), App.toast, App.print, App.screen(화면 등록), App.go(화면 이동)
js/data.js             App.DB: 설정 기본값(근로자 항목·세율·계산식·명세서 양식·장부 항목), 근로자·근무 기록·급여대장·장부 저장
js/icons.js            선 아이콘 (App.icon("이름") 또는 글자 안에 <i data-ic=이름></i>)
js/formula.js          App.Formula: 계산식 풀이기 (eval 을 쓰지 않는다)
js/calc.js             App.Calc: 급여 계산 (기본급 → 지급 항목 → 공제 항목)
js/xlsx-lite.js        App.Xlsx: 엑셀(.xlsx) 읽기·만들기, 붙여넣은 글자 읽기 (바깥 프로그램 없이 직접 만든 것)
js/ledger.js           App.Ledger: 장부 계산 (합계, 부가세 어림, 급여→인건비 연결, 항목 알아맞히기, 매달 되풀이, 월 마감 잠금)
js/share.js            App.Share: 문서(명세서·계약서)를 그림(PNG)으로 만들기, 휴대폰 공유, 글자 복사, 여러 장 zip, "휴대폰으로 보내기" 작은 창(App.Share.modal)
js/todo.js             App.Todo: 할 일 달력 계산 (세금·4대보험 신고 기한, 직원 서류, 보건증·위생교육, 급여일, 외상·매달 나가는 돈, 내 일정, 쉬는 날이면 다음 날로)
js/menu.js             ★ App.MENU: 메뉴 지도 (큰 메뉴 → 묶음 → 화면 id·이름·찾기 낱말), App.Nav: 즐겨찾기·메뉴 찾기·최근 메뉴
js/pages/home.js       홈 (다가오는 할 일 카드 포함)
js/pages/todo.js       홈 > 할 일 달력 (home/todo), App.TodoUI: 할 일 목록·끝냄 표시를 홈과 같이 쓴다
js/pages/contract.js   급여 > 근로계약서 (pay/contract): 고용노동부 표준 양식 5가지, 법 점검, 인쇄·그림 보내기. App.Contract
js/pages/labor.js      회계 > 인건비 비율 (acct/labor), App.Labor: 매출 대비 인건비 계산
js/pages/ledger.js     회계 화면들 (acct/...)
js/pages/workers.js    급여 > 근로자 등록 (pay/workers)
js/pages/attendance.js 급여 > 근무 입력 화면들 (pay/grid, pay/cal, pay/slip, pay/upload, pay/records)
js/pages/payroll.js    급여 > 급여 계산 (pay/calc)
js/pages/reports.js    급여대장·급여명세서(휴대폰으로 보내기·준 날 기록)·신고 자료·부서별 집계 (pay/...), 명세서 양식 (base/template)
js/pages/settings.js   기초등록·설정 화면들 (base/..., set/...), 장부 항목·거래처 (acct/cats, acct/parties), 근로자 항목·부서 (pay/fields, pay/depts)
js/demo-data.js        3개월 예시 자료 (한빛식당). 버튼을 누를 때만 읽는다. tools/make-demo.js 가 만든 파일이라 손으로 고치지 않는다
tools/make-demo.js     예시 자료를 다시 만드는 개발용 도구 (프로그램 실행에는 필요 없다. `node tools/make-demo.js`)
js/update.js           새 버전 자동 감지
js/main.js             화면 틀 그리기: 위 메뉴, 왼쪽 메뉴, 즐겨찾기, 메뉴 찾기, 화면 전환
css/app.css            모양 (애플 느낌 "그래파이트": 위·왼쪽 메뉴는 어둡게, 본문은 어두운 틀 안에 놓인 모서리 둥근 밝은 회색 판 + 흰 상자. 스크롤은 그 판(.main) 안에서 한다). 색·크기·둥글기(--panel-r)·틈(--gap)은 맨 위 :root 값으로 바꾼다
assets/fonts/          글꼴 프리텐다드 (OFL 라이선스, 저장소에 함께 둔다. 바깥 서버에서 불러오지 않는다)
docs/조사결과.md        급여: 다른 프로그램 기능·후기·세법 조사 정리
docs/조사결과-장부.md   장부: 다른 프로그램 기능·후기·장부 규칙 조사, 수익 모델 생각
docs/조사결과-추가기능.md 장부·급여 밖에 더하면 좋은 기능 조사 (근로계약서, 할 일 달력, 인건비 비율, 원가표 등 우선순위. 0.9.0 에서 4가지를 만듦)
```

## 자료 모양

- 근로자: `{ id, name, dept(부서 id), type(구분 id), payType(daily/hourly/weekly/monthly), rate, rateHist, active, ...항목 id별 값 }`
  - `rate` 는 처음 금액, `rateHist: [{ from: "2027-01-01", rate: 10700 }]` 는 그 날부터 바뀌는 금액. 어떤 날짜의 금액은 꼭 `DB.rateAt(근로자, 날짜)` 로 구한다. (`w.rate` 를 바로 쓰지 않는다)
- 세율·기준값은 해마다 다르다: 설정의 `consts` 는 기준 해(`constBase`, 2026) 값, `constYears: { "2027": { 최저시급: 10700, ... } }` 는 그 뒤 해에 달라진 것만. 어떤 날짜의 값은 `DB.constsFor(날짜)` / `DB.constVal(이름, 날짜)`. 급여는 마지막으로 일한 날의 해를 따른다.
  - 새해 값은 **확정(고시·공포)된 것만** 기본값에 넣는다. 예고·국회 심의 중인 것은 넣지 않고 화면에 알림만 단다.
- 부서: 설정의 `depts: [{ id, code(부서코드), name }]`. 화면에는 `DB.deptLabel(id)` = "코드 이름". 부서로 거를 때는 `DB.inDept(근로자, 부서id)` (""=모두, "-"=부서 없음)
- 근무 기록: `{ id, date("YYYY-MM-DD"), wid, days?, hours?, rate?(그날 단가), site?, memo?, slip?(전표 번호) }`
- 급여대장: `{ id, title, from, to, payDate, rows:[{ worker(복사본), basic, lines, payTotal, dedTotal, net, paid, sent? }] }` — 저장할 때의 금액을 그대로 보관한다.
  - `sent: { date, how }` 는 급여명세서를 근로자에게 준 날과 방법(공유·그림 저장·글자 복사·문자·직접 줌). 명세서는 급여를 줄 때 같이 줘야 한다(근로기준법 제48조).
  - 명세서에 쓰는 근로자 정보는 `App.Slip.who(줄)`: 저장할 때의 정보에, 비어 있던 칸은 지금 근로자 정보로 채운다.
- 근로계약서: 저장 키 `contracts` = `[{ id, wid, kind(std/fixed/part/daily/minor), made(쓴 날), given(준 날), from, to, place, job, s, e, bs, be, days, hol, sched(단시간: 요일별 {on,s,e,b}), wageType, rate, bonus, bonusAmt, extra, payDay, payHow, ins{emp,acc,pen,hea}, parent, famDoc, consent, memo, snap(근로자 정보 복사본) }]`
  - 문서 모양(CSS)은 `js/pages/contract.js` 의 `CSS` 한 곳에서 화면·인쇄·그림이 같이 쓴다. 법 점검은 `App.Contract.checks`.
  - 설정의 `company.size5`: 늘 5명 이상 일하는 가게인지 (가산수당·기간제 문구가 달라진다).
- 할 일 달력: 사장님 일정은 저장 키 `todos` = `[{ id, date, title, memo, repeat(""/week/month/year), lead }]`, 끝낸 일은 `todoDone` = `{ 일정 열쇠: 끝낸 날 }`.
  - 저절로 들어가는 일정은 저장하지 않고 `App.Todo.events(from, to)` 가 그때그때 만든다. 열쇠(key)가 같으면 같은 일정이다 (예: `tax:wh:2027-01`, `health:<근로자id>:<기한>`).
  - 설정 `todo`: lead(며칠 전부터), kinds(종류 켜고 끄기), half(원천세 반기납부), food(음식점), eduDate(위생교육 받은 날), ownerHealth, notify, holidays(쉬는 날 목록 — 해마다 새해 공휴일을 넣어야 한다).
  - 프로그램을 쓰기 시작한 날(가장 이른 근무 기록·장부 날짜) 전의 세금·4대보험 기한은 넣지 않는다.
  - 근로자 항목 `startDate`(처음 일한 날)·`endDate`(그만둔 날)·`healthDate`(보건증 검사일)로 4대보험 신고·마지막 급여·보건증 기한을 만든다.
- 인건비 비율: 설정 `ledger.laborGoal`(목표 %), `laborBasis`(work: 일한 날 기준 / book: 장부 기준), `laborSales`·`laborCats`(매출·인건비로 볼 항목 id), `laborBoss`(사장님 4대보험 어림 더하기). 계산은 `App.Labor.month(달, { basis, dept })`.
- 장부 거래: `{ id, date, kind(in/out), cat(항목 id), amount, method, party, proof, vat, pending, due, dept, memo, src, slip }`
  - `src`: 저절로 만든 기록의 출처. `payroll:<급여대장id>:<부서id>`(급여→인건비, 읽기 전용), `rec:<id>:<달>`(매달 나가는 돈), `close`(매출 마감)
  - 항목은 설정의 `ledger.cats: [{ id, name, kind, acct(간편장부 계정과목), novat, asset, personal, on }]`. `personal` 은 남은 돈 계산에서 뺀다.
  - 화면에는 회계 용어 대신 "들어온 돈 / 나간 돈 / 남은 돈"을 쓴다.
  - 월 마감: 설정의 `ledger.locked["2026-10"]` 이 켜진 달은 `App.Ledger.add/update/remove` 가 막는다. 새로 넣는 길을 만들 때는 꼭 이 함수들을 거친다.
  - 현금 맞추기: 저장 키 `cash` = `{ 날짜: { counted, expected } }`, 거스름돈은 설정의 `ledger.cashFloat`.
- 즐겨찾기는 설정의 `favs`(화면 id 목록, 백업에 들어감). 최근 메뉴·왼쪽 메뉴 접기·큰 메뉴별 마지막 화면은 저장 키 `nav`(그 컴퓨터에만).
- 메뉴 숨기기는 설정의 `features.menu[화면 id] === false`.
- 모양 규칙: 그림 문자(이모지)를 쓰지 않고 `js/icons.js` 의 선 아이콘을 쓴다. 메뉴의 `icon` 도 아이콘 이름이다. 새 아이콘이 필요하면 icons.js 에 길(path)을 더한다.
  - 금액처럼 큰 숫자는 `.stat-value` 에 넣으면 단위(원·명·일)가 저절로 작게 붙는다. 숫자 칸은 오른쪽 맞춤(`class="r"`).
  - 버튼은 `.btn`(기본) `.btn.primary`(가장 중요한 하나) `.btn.danger`(지우기). 고르는 단추 묶음은 `.seg`.
- 움직임 규칙 (아이폰처럼 부드럽게): `css/app.css` 의 "움직임" 묶음에 모여 있다. 빠르기·느낌은 `:root` 의 `--ease`(스르륵) `--spring`(살짝 튕김) `--t1`~`--t3` 만 쓴다.
  - 누를 수 있는 것을 새로 만들면 "움직임" 묶음 맨 위 목록에 넣어 눌리는 느낌을 준다. 보였다 사라지는 것은 `display: none` 대신 `opacity` + `visibility` 로 만든다.
  - 작은 창은 닫히는 0.2초 동안 이름이 `.modal-wrap-out` / `.modal-out` 으로 바뀐다. 열려 있는 창을 찾을 때는 `.modal-wrap` / `.modal` 만 찾으면 된다.
  - 화면이 **바뀔 때만** 움직인다 (`js/main.js` 의 `show()`: `screen-in`, 고른 메뉴 바탕이 미끄러지는 `glide`). 같은 화면을 다시 그릴 때는 움직이지 않게 한다.
  - 사용자는 설정 → 기능 켜고 끄기 → "부드러운 움직임"(`features.motion`)으로 끌 수 있다. 꺼지면 `body.no-motion`. 코드에서는 `App.motion()` 으로 확인한다.
- 그림표는 `css/app.css` 의 `--s1`(들어온 돈, 파랑) `--s2`(나간 돈, 주황)만 쓴다. 숫자 표가 항상 같이 있어야 한다.
- 계산식에서 쓰는 이름은 설정의 세율·기준값(`consts`) 이름, 계산 항목 이름, 그리고 `App.Calc.varList()` 에 있는 것들이다.

## 새 화면 추가 방법

1. 화면을 그리는 함수를 만들고 `App.screen("<큰메뉴>/<이름>", function (el) { ... })` 로 등록한다. (`el` 은 그 화면만의 빈 상자)
2. `js/menu.js` 의 `App.MENU` 에서 알맞은 큰 메뉴·묶음에 `{ id, name, icon, desc, keys }` 한 줄을 넣는다. (`keys` 는 메뉴 찾기에서 같이 찾을 낱말)
   - 메뉴에 없는 화면, 화면이 없는 메뉴가 생기지 않게 한다. 묶음 순서는 이카운트처럼 기초등록 → 입력 → 조회 → 보고서.
3. 새 파일을 만들었다면 `index.html` 의 `js` 목록에서 `js/update.js` 앞에 넣는다.
4. 다른 화면으로 보낼 때는 `App.go("pay/ledger")` 또는 `<a href="#pay/ledger">` 를 쓴다.
5. `js/version.js` 버전을 올리고 `main` 에 커밋 & push.

## 저장

지금은 `App.store`(브라우저 localStorage)에 저장한다. 판매용으로 바꿀 때 서버 저장으로 바꾼다.
그때 바꾸기 쉽도록 화면 코드에서 localStorage 를 직접 쓰지 말고 항상 `App.store` 를 거친다.

## 확인 방법

`node --check <파일>` 로 JS 문법을 확인한다.
화면 시험(Playwright)을 리눅스에서 돌릴 때는 `LANG=C.UTF-8` 을 붙인다. 안 그러면 한글 이름의 내려받기 파일이 "download" 로 바뀐다 (프로그램 문제 아님).
