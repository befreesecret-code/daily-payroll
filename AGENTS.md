# 작업 안내 (Claude, Codex 등 모든 AI 공통)

이 저장소는 **개발을 모르는 사용자**의 일용직 급여관리 웹 프로그램이다.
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

## 구조

```
index.html          화면 뼈대 + 불러올 파일 목록 (새 파일은 여기 목록에 추가)
js/version.js       ★ 버전 (고칠 때마다 올리기)
js/core.js          모든 화면이 같이 쓰는 도우미 (App.store, App.won, App.esc, App.toast)
js/pages/<id>.js    화면 하나당 파일 하나. App.page({ id, name, icon, render(el) })
js/update.js        새 버전 자동 감지
js/main.js          메뉴 만들기, 화면 전환 (#home, #workers ...)
css/app.css         모양
```

## 새 화면 추가 방법

1. `js/pages/<id>.js` 를 만들고 `App.page({ id, name, icon, render: function (el) { ... } })` 를 부른다.
2. `index.html` 의 `js` 목록에서 `js/update.js` 앞에 한 줄 추가한다. (메뉴 순서 = 목록 순서)
3. `js/version.js` 버전을 올리고 `main` 에 커밋 & push.

## 저장

지금은 `App.store`(브라우저 localStorage)에 저장한다. 판매용으로 바꿀 때 서버 저장으로 바꾼다.
그때 바꾸기 쉽도록 화면 코드에서 localStorage 를 직접 쓰지 말고 항상 `App.store` 를 거친다.

## 확인 방법

`node --check <파일>` 로 JS 문법을 확인한다.
