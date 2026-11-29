// 모든 화면이 같이 쓰는 도우미
window.App = (function () {
  var pages = [];

  // 화면 등록. js/pages/*.js 에서 App.page({...}) 로 부른다.
  function page(def) {
    pages.push(def);
  }

  // 저장 (지금은 이 컴퓨터의 브라우저 안에만 저장된다)
  var PREFIX = "daily-payroll:";
  var store = {
    get: function (key, fallback) {
      try {
        var v = localStorage.getItem(PREFIX + key);
        return v === null ? fallback : JSON.parse(v);
      } catch (e) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(value));
        return true;
      } catch (e) {
        toast("저장하지 못했어요.");
        return false;
      }
    }
  };

  // 금액 표시: 123456 → "123,456원"
  function won(n) {
    return (Math.round(Number(n) || 0)).toLocaleString("ko-KR") + "원";
  }

  // HTML 안전하게 넣기
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // 아래쪽에 잠깐 뜨는 알림
  var toastTimer;
  function toast(msg, ms) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, ms || 2500);
  }

  // 아직 안 만든 화면에 보여줄 안내 상자
  function comingSoon(items) {
    var list = (items || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
    return (
      '<div class="card soon">' +
        '<div class="soon-badge">준비 중</div>' +
        "<p>이 화면은 앞으로 하나씩 만들어 갈 예정이에요.</p>" +
        (list ? '<p class="muted">들어갈 수 있는 기능 예시</p><ul>' + list + "</ul>" : "") +
      "</div>"
    );
  }

  return { pages: pages, page: page, store: store, won: won, esc: esc, toast: toast, comingSoon: comingSoon };
})();
