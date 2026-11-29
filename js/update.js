// 새 버전 자동 감지: 웹에 올려진 상태에서만 동작한다.
// 열어 둔 화면이 js/version.js 의 숫자가 바뀐 것을 알아채면 스스로 새로고침한다.
(function () {
  if (!/^https?:$/.test(location.protocol)) return; // 내 컴퓨터 파일로 열었을 때는 F5로 새로고침

  var current = window.APP_VERSION;
  var reloading = false;

  function check() {
    if (reloading) return;
    fetch("js/version.js?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (text) {
        var m = text.match(/APP_VERSION\s*=\s*"([^"]+)"/);
        if (m && m[1] !== current) {
          reloading = true;
          App.toast("새 버전(" + m[1] + ")으로 바뀝니다…", 2000);
          setTimeout(function () { location.reload(); }, 1500);
        }
      })
      .catch(function () {});
  }

  setInterval(check, 20000);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") check();
  });
})();
