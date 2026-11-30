// 모든 화면이 같이 쓰는 도우미
window.App = (function () {
  // 화면 등록. js/pages/*.js 에서 App.screen("acct/list", 그리는함수) 로 부른다.
  // 어떤 화면이 어느 메뉴에 들어가는지는 js/menu.js 에 있다.
  const screens = {};
  function screen(id, render) { screens[id] = render; }
  // 다른 화면으로 가기. 같은 화면이면 다시 그린다.
  function go(id) { if (location.hash === "#" + id) refresh(); else location.hash = "#" + id; }

  // ───── 저장 (지금은 이 컴퓨터의 브라우저 안에만 저장된다) ─────
  const PREFIX = "daily-payroll:";
  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(PREFIX + key);
        return v === null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; }
      catch (e) { toast("저장하지 못했어요. 저장 공간이 꽉 찼을 수 있어요."); return false; }
    },
    remove(key) { try { localStorage.removeItem(PREFIX + key); } catch (e) {} },
    keys() {
      const out = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k.indexOf(PREFIX) === 0) out.push(k.slice(PREFIX.length));
        }
      } catch (e) {}
      return out;
    }
  };

  // ───── 글자·숫자 ─────
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function num(n) { return (Math.round(Number(n) || 0)).toLocaleString("ko-KR"); }
  function won(n) { return num(n) + "원"; }
  // 소수도 보이게 (공수 0.5 등). 쓸모없는 0은 뺀다.
  function dec(n) {
    const v = Number(n) || 0;
    return (Math.round(v * 100) / 100).toLocaleString("ko-KR", { maximumFractionDigits: 2 });
  }
  // "1,500원" → 1500. 빈칸이면 null
  function toNum(s) {
    if (s === null || s === undefined) return null;
    if (typeof s === "number") return isFinite(s) ? s : null;
    const t = String(s).replace(/[,\s원]/g, "");
    if (t === "") return null;
    const v = Number(t);
    return isFinite(v) ? v : null;
  }
  function uid(p) { return (p || "") + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // ───── 날짜 (모두 "2026-11-29" 같은 글자로 다룬다) ─────
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  function toDate(s) { const p = s.split("-"); return new Date(+p[0], +p[1] - 1, +(p[2] || 1)); }
  function today() { return ymd(new Date()); }
  function thisMonth() { return today().slice(0, 7); }
  function monthDays(ym) { const p = ym.split("-"); return new Date(+p[0], +p[1], 0).getDate(); }
  function addDays(s, n) { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); }
  function addMonths(ym, n) { const p = ym.split("-"); const d = new Date(+p[0], +p[1] - 1 + n, 1); return ymd(d).slice(0, 7); }
  function dow(s) { return toDate(s).getDay(); }
  function weekStartOf(s, ws) { const d = dow(s); return addDays(s, -((d - (ws || 0) + 7) % 7)); }
  function monthLabel(ym) { const p = ym.split("-"); return p[0] + "년 " + (+p[1]) + "월"; }
  function dateLabel(s) { if (!s) return ""; const p = s.split("-"); return (+p[1]) + "월 " + (+p[2]) + "일(" + DOW[dow(s)] + ")"; }
  // 여러 모양의 날짜를 "YYYY-MM-DD" 로 바꾼다. 못 바꾸면 null
  function normDate(v) {
    if (v === null || v === undefined || v === "") return null;
    if (v instanceof Date) return isNaN(v) ? null : ymd(v);
    if (typeof v === "number") {
      if (v > 20000 && v < 80000) { // 엑셀 날짜 숫자
        const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
        return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
      }
      v = String(v);
    }
    let s = String(v).trim().replace(/\(.*?\)/g, "").replace(/\s*(년|월)\s*/g, "-").replace(/일/g, "").trim();
    let m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
    if (!m) { const m8 = s.match(/^(\d{4})(\d{2})(\d{2})$/); if (m8) m = m8; }
    if (!m) {
      const m2 = s.match(/^(\d{1,2})[-./](\d{1,2})$/);
      if (m2) m = [null, String(new Date().getFullYear()), m2[1], m2[2]];
    }
    if (!m) {
      const m3 = s.match(/^(\d{2})[-./](\d{1,2})[-./](\d{1,2})$/);
      if (m3) m = [null, "20" + m3[1], m3[2], m3[3]];
    }
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > new Date(y, mo, 0).getDate()) return null;
    return y + "-" + pad2(mo) + "-" + pad2(d);
  }

  // ───── 알림 ─────
  let toastTimer;
  function toast(msg, ms) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), ms || 2500);
  }

  // ───── 부드러운 움직임 ─────
  // 설정 → 기능 켜고 끄기 → "부드러운 움직임"을 끄면 body 에 no-motion 이 붙고, css/app.css 가 모든 움직임을 멈춘다.
  function motion() { return !document.body.classList.contains("no-motion"); }
  function applyMotion() { document.body.classList.toggle("no-motion", App.DB.settings().features.motion === false); }
  // 같은 움직임을 처음부터 다시 틀기 (이름표를 뗐다가 다시 붙인다)
  function replay(el, cls) { if (!el || !motion()) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  // ───── 작은 창(팝업) ─────
  // modal({ title, body(글자 또는 요소), buttons:[{label, primary, danger, onClick(api)}], wide })
  function modal(opt) {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    wrap.innerHTML =
      '<div class="modal ' + (opt.wide ? "wide" : "") + '">' +
        '<div class="modal-head"><h3>' + esc(opt.title || "") + '</h3><button class="modal-x" aria-label="닫기"><i data-ic=x></i></button></div>' +
        '<div class="modal-body"></div><div class="modal-foot"></div>' +
      "</div>";
    const body = wrap.querySelector(".modal-body");
    const foot = wrap.querySelector(".modal-foot");
    let closed = false;
    if (typeof opt.body === "string") body.innerHTML = opt.body; else if (opt.body) body.appendChild(opt.body);
    const api = {
      el: wrap, body: body,
      close() {
        if (closed) return;
        closed = true;
        document.removeEventListener("keydown", onKey);
        if (motion()) {
          // 사라지는 동안에는 이름을 바꿔 둔다. 바로 이어서 뜨는 새 창과 헷갈리지 않게, 그리고 뒤 화면을 바로 누를 수 있게.
          const box = wrap.firstElementChild;
          wrap.className = "modal-wrap-out";
          box.className = box.className.replace("modal", "modal-out");
          if (wrap.contains(document.activeElement)) document.activeElement.blur();
          setTimeout(() => wrap.remove(), 220);
        } else wrap.remove();
        if (opt.onClose) opt.onClose();
      }
    };
    (opt.buttons || [{ label: "닫기" }]).forEach(b => {
      const btn = document.createElement("button");
      btn.className = "btn" + (b.primary ? " primary" : "") + (b.danger ? " danger" : "");
      btn.textContent = b.label;
      btn.addEventListener("click", () => { if (b.onClick) b.onClick(api); else api.close(); });
      if (b.left) btn.style.marginRight = "auto";
      foot.appendChild(btn);
    });
    function onKey(e) {
      const all = document.querySelectorAll(".modal-wrap");
      if (e.key === "Escape" && all[all.length - 1] === wrap) api.close();
    }
    document.addEventListener("keydown", onKey);
    wrap.querySelector(".modal-x").addEventListener("click", api.close);
    document.body.appendChild(wrap);
    const first = body.querySelector("input:not([type=hidden]),select,textarea");
    if (first && !opt.noFocus) setTimeout(() => first.focus(), 30);
    return api;
  }
  // "정말 지울까요?" 같은 확인 창. 약속(Promise)으로 true/false 를 돌려준다.
  function ask(msg, okLabel, danger) {
    return new Promise(resolve => {
      let done = false;
      modal({
        title: "확인",
        body: '<p style="white-space:pre-line">' + esc(msg) + "</p>",
        noFocus: true,
        onClose() { if (!done) resolve(false); },
        buttons: [
          { label: "아니요" },
          { label: okLabel || "네", primary: !danger, danger: !!danger, onClick(a) { done = true; a.close(); resolve(true); } }
        ]
      });
    });
  }

  // ───── 파일 내려받기 ─────
  function download(name, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || "application/octet-stream" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ───── 인쇄 ─────
  function print(html) {
    let area = document.getElementById("print-area");
    if (!area) { area = document.createElement("div"); area.id = "print-area"; document.body.appendChild(area); }
    area.innerHTML = html;
    setTimeout(() => window.print(), 100);
  }

  // ───── 그림표 위에 마우스를 올리면 뜨는 작은 설명 (data-tip="..." 을 가진 것) ─────
  (function () {
    let tip = null;
    function hide() { if (tip) tip.style.display = "none"; }
    document.addEventListener("mousemove", e => {
      const t = e.target.closest ? e.target.closest("[data-tip]") : null;
      if (!t) { hide(); return; }
      if (!tip) { tip = document.createElement("div"); tip.className = "tip"; document.body.appendChild(tip); }
      tip.textContent = t.getAttribute("data-tip");
      tip.style.display = "block";
      const w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.max(4, Math.min(window.innerWidth - w - 4, e.clientX + 12)) + "px";
      tip.style.top = (e.clientY + 16 + h > window.innerHeight ? e.clientY - h - 8 : e.clientY + 16) + "px";
    });
    document.addEventListener("scroll", hide, true);
  })();

  // ───── 숫자 칸에서 + 키를 누르면 000 이 한 번에 들어간다 (이카운트 방식) ─────
  document.addEventListener("keydown", e => {
    const t = e.target;
    if (e.key !== "+" || !t || t.tagName !== "INPUT" || !t.classList.contains("num") || t.readOnly) return;
    e.preventDefault();
    const a = t.selectionStart === null ? t.value.length : t.selectionStart, b = t.selectionEnd === null ? a : t.selectionEnd;
    t.value = t.value.slice(0, a) + "000" + t.value.slice(b);
    try { t.setSelectionRange(a + 3, a + 3); } catch (err) {}
    t.dispatchEvent(new Event("input", { bubbles: true }));
  });

  // ───── 3개월 예시 자료 불러오기 ─────
  // js/demo-data.js 는 크기가 커서 처음부터 읽지 않고, 버튼을 눌렀을 때만 읽는다.
  function loadDemo() {
    const has = App.DB.workers().length || App.DB.txns().length || App.DB.records().length;
    ask("3개월 예시 자료(한빛식당, 2026년 11월 ~ 2027년 1월)를 불러올까요?" + (has ? "\n\n지금 있는 내용은 모두 예시 자료로 바뀌어요. 남기려면 먼저 설정 → 자료 관리에서 백업 파일을 내려받아 주세요." : ""), "불러오기", !!has).then(ok => {
      if (!ok) return;
      const done = () => {
        try { App.DB.importAll(JSON.parse(JSON.stringify(App.DEMO))); }
        catch (e) { toast("불러오지 못했어요: " + e.message, 4000); return; }
        toast("3개월 예시 자료를 불러왔어요. 위 메뉴에서 회계·급여를 눌러 보세요.", 4000);
        if (App.drawMenu) App.drawMenu();
        if (location.hash === "#home" || !location.hash) refresh(); else location.hash = "#home";
      };
      if (App.DEMO) { done(); return; }
      const sc = document.createElement("script");
      sc.src = "js/demo-data.js?t=" + Date.now();
      sc.onload = done;
      sc.onerror = () => toast("예시 자료 파일을 읽지 못했어요. 인터넷 연결을 확인해 주세요.", 4000);
      document.head.appendChild(sc);
    });
  }

  // 지금 화면 다시 그리기
  function refresh() { window.dispatchEvent(new Event("hashchange")); }

  return {
    screens, screen, go, store, esc, num, won, dec, toNum, uid, toast, modal, ask, download, print, refresh, loadDemo, motion, applyMotion, replay,
    DOW, pad2, ymd, toDate, today, thisMonth, monthDays, addDays, addMonths, dow, weekStartOf, monthLabel, dateLabel, normDate
  };
})();
