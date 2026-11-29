// 화면 시작: 메뉴를 만들고, 주소 끝(#home 등)에 맞는 화면을 그린다.
(function () {
  function start() {
    var menu = document.getElementById("menu");
    var content = document.getElementById("content");
    var title = document.getElementById("page-title");
    var sidebar = document.getElementById("sidebar");
    var overlay = document.getElementById("overlay");

    document.getElementById("app-version").textContent = "버전 " + window.APP_VERSION;

    menu.innerHTML = App.pages.map(function (p) {
      return '<a href="#' + p.id + '" data-id="' + p.id + '"><span class="mi">' + p.icon + "</span>" + App.esc(p.name) + "</a>";
    }).join("");

    function closeMenu() {
      sidebar.classList.remove("open");
      overlay.classList.remove("show");
    }
    document.getElementById("menu-btn").addEventListener("click", function () {
      sidebar.classList.add("open");
      overlay.classList.add("show");
    });
    overlay.addEventListener("click", closeMenu);

    function show() {
      var id = location.hash.replace("#", "") || "home";
      var p = App.pages.filter(function (x) { return x.id === id; })[0] || App.pages[0];
      title.textContent = p.name;
      document.title = p.name + " · 일용직 급여관리";
      Array.prototype.forEach.call(menu.children, function (a) {
        a.classList.toggle("active", a.getAttribute("data-id") === p.id);
      });
      content.innerHTML = "";
      try {
        p.render(content);
      } catch (e) {
        content.innerHTML = '<div class="card"><h2>화면을 그리다 문제가 생겼어요</h2><p class="muted">' + App.esc(e.message) + "</p></div>";
        console.error(e);
      }
      closeMenu();
      window.scrollTo(0, 0);
    }

    window.addEventListener("hashchange", show);
    show();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
