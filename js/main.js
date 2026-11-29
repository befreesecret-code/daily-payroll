// 화면 시작: 메뉴를 만들고, 주소 끝(#home 등)에 맞는 화면을 그린다.
(function () {
  function start() {
    const menu = document.getElementById("menu");
    const content = document.getElementById("content");
    const title = document.getElementById("page-title");
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("overlay");

    document.getElementById("app-version").textContent = "버전 " + window.APP_VERSION;

    function drawMenu() {
      const hidden = App.DB.settings().features.menu || {};
      const company = App.DB.settings().company.name;
      document.getElementById("company-name").textContent = company || "";
      menu.innerHTML = App.pages.filter(p => hidden[p.id] !== false).map(p =>
        '<a href="#' + p.id + '" data-id="' + p.id + '"><span class="mi">' + p.icon + "</span>" + App.esc(p.name) + "</a>").join("");
      mark();
    }
    function current() {
      const id = location.hash.replace("#", "") || "home";
      return App.pages.filter(x => x.id === id)[0] || App.pages[0];
    }
    function mark() {
      const p = current();
      Array.prototype.forEach.call(menu.children, a => a.classList.toggle("active", a.getAttribute("data-id") === p.id));
    }
    App.drawMenu = drawMenu;

    function closeMenu() { sidebar.classList.remove("open"); overlay.classList.remove("show"); }
    document.getElementById("menu-btn").addEventListener("click", () => { sidebar.classList.add("open"); overlay.classList.add("show"); });
    overlay.addEventListener("click", closeMenu);

    function show() {
      const p = current();
      title.textContent = p.name;
      document.title = p.name + " · 일용직 급여관리";
      mark();
      // 화면마다 새 상자를 써서, 앞 화면의 동작이 남지 않게 한다
      content.innerHTML = "";
      const box = document.createElement("div");
      content.appendChild(box);
      try { p.render(box); }
      catch (e) {
        box.innerHTML = '<div class="card"><h2>화면을 그리다 문제가 생겼어요</h2><p class="muted">' + App.esc(e.message) + "</p></div>";
        console.error(e);
      }
      closeMenu();
      window.scrollTo(0, 0);
    }

    window.addEventListener("hashchange", show);
    drawMenu();
    show();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
