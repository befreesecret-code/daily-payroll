// 화면 틀: 맨 위 큰 메뉴, 왼쪽 세부 메뉴, 즐겨찾기, 메뉴 찾기, 화면 전환
(function () {
  function start() {
    const Nav = App.Nav, esc = App.esc, $ = id => document.getElementById(id);
    const mods = $("mods"), side = $("sidebar"), content = $("content"), overlay = $("overlay");
    const sInput = $("menu-search"), sList = $("menu-search-list"), favList = $("fav-list");
    let cur = null, badgeN = 0; // badgeN: 오늘까지 해야 하는 일 수 (홈·할 일 달력 옆 빨간 숫자)
    const badge = () => (badgeN ? '<span class="badge" title="오늘까지 할 일">' + badgeN + "</span>" : "");
    function countDue() { try { badgeN = App.Todo ? App.Todo.dueNow().length : 0; } catch (e) { badgeN = 0; console.error(e); } }

    const link = (it, cls) => '<a href="#' + it.id + '" class="' + (cls || "") + (cur && cur.id === it.id ? " on" : "") + '" data-id="' + it.id + '">' + App.icon(it.icon) + "" + esc(it.name) + (it.id === "home/todo" ? badge() : "") + "</a>";

    // ───── 맨 위 큰 메뉴 ─────
    function drawTop() {
      mods.innerHTML = App.MENU.filter(m => Nav.visible(m).length).map(m =>
        '<a href="#' + Nav.lastOf(m) + '" class="mod' + (cur && cur.mod.id === m.id ? " on" : "") + '" data-mod="' + m.id + '">' + esc(m.name) + (m.id === "home" ? badge() : "") + "</a>").join("");
      $("company-name").textContent = App.DB.settings().company.name || "";
    }

    // ───── 왼쪽 세부 메뉴 ─────
    function drawSide() {
      if (!cur) return;
      const st = Nav.state(), closed = st.closed || {}, favs = Nav.favs().map(Nav.find).filter(x => x && !Nav.hidden(x.id));
      const recent = (st.recent || []).map(Nav.find).filter(x => x && !Nav.hidden(x.id) && x.id !== cur.id).slice(0, 5);
      const m = cur.mod;
      let h = '<div class="side-fav"><div class="side-h">자주 쓰는 메뉴</div>' + (favs.length ? favs.map(f => link(f)).join("") : '<p class="side-hint">화면 제목 옆의 별을 누르면 여기에 모여요.</p>') + "</div>";
      if (m.id !== "home") {
        h += m.groups.map(g => {
          const items = g.items.filter(it => !Nav.hidden(it.id));
          if (!items.length) return "";
          const key = m.id + ":" + g.name, shut = closed[key];
          return '<div class="side-grp' + (shut ? " shut" : "") + '"><button class="side-h" data-grp="' + esc(key) + '"><span>' + esc(g.name) + "</span>" + App.icon("down") + '</button><div class="side-items"><div>' + items.map(it => link(it)).join("") + "</div></div></div>";
        }).join("");
      } else {
        h += '<div class="side-grp"><div class="side-items"><div>' + Nav.visible(m).map(it => link(it)).join("") + "</div></div></div>";
        h += '<div class="side-grp"><div class="side-h"><span>모든 메뉴</span></div><div class="side-items"><div>' + App.MENU.filter(x => x.id !== "home" && Nav.visible(x).length).map(x => '<a href="#' + Nav.lastOf(x) + '">' + App.icon(x.icon) + "" + esc(x.name) + "</a>").join("") + "</div></div></div>";
      }
      if (recent.length) h += '<div class="side-grp recent"><div class="side-h"><span>최근에 쓴 메뉴</span></div><div class="side-items">' + recent.map(r => link(r)).join("") + "</div></div>";
      h += '<div class="side-foot"><button class="side-fold" id="side-fold"><i data-ic=sidebar></i> 메뉴 접기</button><span>버전 ' + esc(window.APP_VERSION) + "</span></div>";
      side.innerHTML = h;
    }
    function setCollapsed(v) {
      const st = Nav.state(); st.collapsed = v; Nav.save(st);
      document.body.classList.toggle("side-collapsed", v);
    }
    side.addEventListener("click", e => {
      const g = e.target.closest("[data-grp]");
      if (g) {
        // 다시 그리지 않고 이름표만 바꿔서, 높이가 스르륵 줄어들고 늘어나게 한다
        const st = Nav.state(); st.closed = st.closed || {}; const k = g.getAttribute("data-grp"); st.closed[k] = !st.closed[k]; Nav.save(st);
        const grp = g.parentNode; grp.classList.add("folding"); grp.classList.toggle("shut", !!st.closed[k]);
        clearTimeout(grp._fold); grp._fold = setTimeout(() => grp.classList.remove("folding"), 480);
        return;
      }
      if (e.target.closest("#side-fold")) { setCollapsed(true); return; }
      if (e.target.closest("a")) closeDrawer();
    });
    $("side-open").addEventListener("click", () => setCollapsed(false));
    function closeDrawer() { side.classList.remove("open"); overlay.classList.remove("show"); }
    $("menu-btn").addEventListener("click", () => { side.classList.add("open"); overlay.classList.add("show"); });
    overlay.addEventListener("click", closeDrawer);

    // ───── 즐겨찾기 ─────
    function drawStar() {
      const on = cur && Nav.favs().indexOf(cur.id) >= 0, b = $("fav-btn");
      b.innerHTML = App.icon(on ? "starfill" : "star"); b.classList.toggle("on", !!on);
      b.style.display = cur && cur.id === "home" ? "none" : "";
    }
    $("fav-btn").addEventListener("click", () => {
      if (!cur) return;
      const on = Nav.toggleFav(cur.id);
      App.toast(on ? "즐겨찾기에 넣었어요. 왼쪽 맨 위에서 바로 열 수 있어요." : "즐겨찾기에서 뺐어요.");
      drawStar(); drawSide();
      if (on) App.replay($("fav-btn"), "pop");
    });
    $("fav-menu-btn").addEventListener("click", e => {
      e.stopPropagation();
      const favs = Nav.favs().map(Nav.find).filter(Boolean);
      favList.innerHTML = favs.length ? favs.map(f => '<a href="#' + f.id + '">' + App.icon(f.icon) + "" + esc(f.name) + "<small>" + esc(f.mod.name) + "</small></a>").join("") : '<p class="side-hint">아직 없어요. 화면 제목 옆의 별을 눌러 넣어 주세요.</p>';
      favList.classList.toggle("show");
    });
    document.addEventListener("click", e => { if (!e.target.closest(".favbox")) favList.classList.remove("show"); if (!e.target.closest(".msearch")) sList.classList.remove("show"); });

    // ───── 메뉴 찾기 ─────
    let sel = 0, found = [];
    function drawSearch() {
      const q = sInput.value;
      if (!q.trim()) {
        const st = Nav.state();
        found = Nav.favs().concat(st.recent || []).filter((v, i, a) => a.indexOf(v) === i).map(Nav.find).filter(x => x && !Nav.hidden(x.id)).slice(0, 8);
        sList.innerHTML = (found.length ? '<div class="ms-h">자주 쓰는 메뉴 · 최근에 쓴 메뉴</div>' : '<div class="ms-h">메뉴 이름을 적어 보세요. 예: 매출, 급여, 백업</div>') + rows();
      } else {
        found = Nav.search(q);
        sList.innerHTML = found.length ? rows() : '<div class="ms-h">"' + esc(q) + '" 에 맞는 메뉴가 없어요.</div>';
      }
      sList.classList.add("show");
    }
    function rows() { return found.map((x, i) => '<a href="#' + x.id + '" class="' + (i === sel ? "sel" : "") + '">' + App.icon(x.icon) + "<b>" + esc(x.name) + "</b><small>" + esc(x.mod.name + (x.group && x.group !== x.mod.name ? " › " + x.group : "")) + " · " + esc(x.desc) + "</small></a>").join(""); }
    sInput.addEventListener("input", () => { sel = 0; drawSearch(); });
    sInput.addEventListener("focus", () => { sel = 0; drawSearch(); });
    sInput.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { sel = Math.min(found.length - 1, sel + 1); drawSearch(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { sel = Math.max(0, sel - 1); drawSearch(); e.preventDefault(); }
      else if (e.key === "Enter") { if (found[sel]) { App.go(found[sel].id); endSearch(); } }
      else if (e.key === "Escape") endSearch();
    });
    sList.addEventListener("click", e => { if (e.target.closest("a")) endSearch(); });
    function endSearch() { sInput.value = ""; sList.classList.remove("show"); sInput.blur(); }
    document.addEventListener("keydown", e => {
      const t = e.target, typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K"))) { e.preventDefault(); sInput.focus(); sInput.select(); }
    });

    // ───── 화면 전환 ─────
    // 고른 것의 바탕(알약)이 앞 자리(r0)에서 지금 자리로 미끄러져 오게 한다
    function glide(el, r0) {
      if (!el || !r0 || !App.motion()) return;
      const r1 = el.getBoundingClientRect();
      if (!r1.width || Math.abs(r0.top - r1.top) > 600) return;
      el.style.setProperty("--dx", (r0.left + r0.width / 2 - r1.left - r1.width / 2) + "px");
      el.style.setProperty("--dy", (r0.top - r1.top) + "px");
      el.style.setProperty("--sx", r0.width / r1.width);
      el.classList.add("glide");
    }
    const rectOf = (root, q) => { const e = root.querySelector(q); return e ? e.getBoundingClientRect() : null; };
    const SIDE_ON = ".side-grp:not(.recent) a.on";
    // 고르는 단추 묶음(.seg): 누른 뒤 화면이 다시 그려져도, 흰 바탕이 앞 단추에서 새 단추로 미끄러진다
    document.addEventListener("click", e => {
      const b = e.target.closest ? e.target.closest(".seg button") : null;
      if (!b || !App.motion()) return;
      const seg = b.parentNode, old = seg.querySelector("button.on");
      if (!old || old === b) return;
      const idx = Array.prototype.indexOf.call(document.querySelectorAll(".seg"), seg), r0 = old.getBoundingClientRect();
      requestAnimationFrame(() => {
        const s = seg.isConnected ? seg : document.querySelectorAll(".seg")[idx];
        const n = s && s.querySelector("button.on");
        if (n && Math.abs(n.getBoundingClientRect().top - r0.top) < 6) glide(n, r0);
      });
    }, true);

    function show() {
      const prev = cur, top0 = rectOf(mods, ".mod.on"), side0 = rectOf(side, SIDE_ON);
      cur = Nav.resolve(location.hash);
      const moved = !prev || prev.id !== cur.id; // 같은 화면을 다시 그릴 때는 움직이지 않는다
      Nav.visit(cur);
      App.Ledger.syncPayroll(); // 급여대장이 바뀌었으면 장부의 인건비를 맞춘다
      $("page-title").textContent = cur.name;
      $("crumb").innerHTML = cur.id === "home" ? "" : esc(cur.mod.name) + (cur.group && cur.group !== cur.mod.name ? " › " + esc(cur.group) : "") + " › <b>" + esc(cur.name) + "</b>";
      document.title = cur.name + " · 가게 장부·급여";
      countDue();
      drawTop(); drawSide(); drawStar();
      if (moved && prev) {
        glide(mods.querySelector(".mod.on"), top0);
        if (prev.mod.id === cur.mod.id) glide(side.querySelector(SIDE_ON), side0);
        else { App.replay(side, "side-in"); clearTimeout(side._in); side._in = setTimeout(() => side.classList.remove("side-in"), 700); }
      }
      // 화면마다 새 상자를 써서, 앞 화면의 동작이 남지 않게 한다
      content.innerHTML = "";
      const box = document.createElement("div");
      content.appendChild(box);
      if (moved && App.motion()) {
        // 새 화면이 아래에서 살짝 떠오른다. 끝나면 이름표를 떼서, 그 뒤에 다시 그릴 때는 움직이지 않게 한다
        box.className = "screen-in"; setTimeout(() => box.classList.remove("screen-in"), 800);
        App.replay($("crumb").parentNode, "head-in");
      }
      const render = App.screens[cur.id];
      try {
        if (render) render(box); else box.innerHTML = '<p class="empty">이 화면은 아직 준비 중이에요.</p>';
      } catch (e) {
        box.innerHTML = '<div class="card"><h2>화면을 그리다 문제가 생겼어요</h2><p class="muted">' + esc(e.message) + "</p></div>";
        console.error(e);
      }
      closeDrawer(); favList.classList.remove("show");
      window.scrollTo(0, 0);
      content.parentNode.scrollTop = 0; // 본문 판 안에서 스크롤하므로 그것도 맨 위로
    }
    // 메뉴를 숨기거나 회사 이름이 바뀌었을 때 틀만 다시 그리기
    App.drawMenu = function () { countDue(); drawTop(); drawSide(); };

    // 큰 숫자 뒤의 "원"·"명" 같은 단위를 작게 보여 준다. 화면이 다시 그려질 때마다 알아서 다시 입힌다.
    function smallUnit() {
      content.querySelectorAll(".stat-value:not([data-u])").forEach(el => {
        el.setAttribute("data-u", "1");
        if (el.childNodes.length !== 1 || el.firstChild.nodeType !== 3) return;
        const m = el.textContent.match(/^(-?[\d,]+)(원|명|일|건)$/);
        if (m) el.innerHTML = m[1] + '<span class="unit">' + m[2] + "</span>";
      });
    }
    new MutationObserver(smallUnit).observe(content, { childList: true, subtree: true });

    // 처음 열 때는 움직임 없이 자리를 잡고, 그다음부터 움직인다
    document.documentElement.classList.add("boot");
    App.applyMotion();
    document.body.classList.toggle("side-collapsed", !!Nav.state().collapsed);
    requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove("boot")));
    window.addEventListener("hashchange", show);
    show();
    if (App.Todo) App.Todo.greet(); // 하루에 한 번: 오늘까지 할 일 알림
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
