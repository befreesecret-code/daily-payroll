// 선 아이콘. 그림 문자(이모지) 대신 쓴다. 쓰는 법: App.icon("receipt") 또는 글자 안에 <i data-ic=receipt></i>
// 아이콘은 글자색을 따라가고(currentColor), 크기는 글자 크기에 맞춰진다.
(function () {
  const P = {
    home: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z",
    building: "M5 20V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15M15 9h3a1 1 0 0 1 1 1v10M3 20h18M8.5 8h3M8.5 12h3M8.5 16h3",
    folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
    repeat: "M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4",
    receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
    pencil: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
    doc: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
    tray: "M12 3v10M8 9l4 4 4-4M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
    bars: "M5 20V11M12 20V4M19 20v-6",
    list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
    calendar: "M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 10h16M8 3v4M16 3v4",
    swap: "M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3",
    line: "M4 18l5-6 4 3 7-9",
    person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
    users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5",
    percent: "M19 5L5 19M7.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16.5 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
    share: "M12 15V3M8 7l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7",
    calc: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01",
    tag: "M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9zM7.5 7.5h.01",
    sliders: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4",
    table: "M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 10h16M4 15h16M10 4v16M15 4v16",
    book: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6",
    printer: "M7 8V3h10v5M7 17H5a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M7 14h10v7H7z",
    mail: "M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 7l8 6 8-6",
    store: "M4 9l1.5-5h13L20 9M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M10 20v-5h4v5",
    hash: "M5 9h14M5 15h14M10 4L8 20M16 4l-2 16",
    sigma: "M18 6V4H6l6 8-6 8h12v-2",
    pagedit: "M7 3h7l4 4v5M14 3v4h4M7 3v18h5M19.5 14.5l-5 5-2.5.5.5-2.5 5-5a1.4 1.4 0 0 1 2 2z",
    clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
    toggle: "M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zM16 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
    drive: "M5 5h14l2 9v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4zM3 14h18M17 17h.01",
    gear: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3H9.8l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4.4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z",
    wallet: "M4 7a2 2 0 0 1 2-2h11v4M4 7v10a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2zM16 14h.01",
    search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
    star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
    plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6L6 18", check: "M5 12.5l4.5 4.5L19 7.5",
    left: "M14 6l-6 6 6 6", right: "M10 6l6 6-6 6", up: "M6 14l6-6 6 6", down: "M6 10l6 6 6-6",
    menu: "M4 7h16M4 12h16M4 17h16", sidebar: "M4 5h16v14H4zM9 5v14",
    lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z",
    sign: "M4 20h16M6 16l9.5-9.5 2.5 2.5L8.5 18.5H6zM13.5 8.5l2.5 2.5",
    todo: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 2v4M16 2v4M4 9h16M8.5 14l2 2 4-4",
    pie: "M12 3v9h9M20.5 15A9 9 0 1 1 9 3.5",
    phone: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2",
    check: "M5 12.5l4.5 4.5L19 7.5",
    bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
    alert: "M12 4l9 16H3zM12 10v4M12 17h.01",
    shield: "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2 2 4-4",
    alignl: "M4 6h16M4 10h10M4 14h16M4 18h10", alignc: "M4 6h16M7 10h10M4 14h16M7 18h10", alignr: "M4 6h16M10 10h10M4 14h16M10 18h10",
    undo: "M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2", redo: "M15 7l5 5-5 5M20 12H10a5 5 0 0 0 0 10h2"
  };
  const FILL = { starfill: P.star }; // 색을 채운 아이콘
  const uri = (d, fill) => 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="' + (fill ? "black" : "none") + '" stroke="black" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>') + '")';
  let css = "i[data-ic]{display:inline-block;width:1.2em;height:1.2em;vertical-align:-0.22em;background:currentColor;flex-shrink:0;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}";
  Object.keys(P).forEach(k => { css += "i[data-ic=" + k + "]{--m:" + uri(P[k]) + "}"; });
  Object.keys(FILL).forEach(k => { css += "i[data-ic=" + k + "]{--m:" + uri(FILL[k], true) + "}"; });
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  App.ICONS = Object.keys(P).concat(Object.keys(FILL));
  App.icon = name => "<i data-ic=" + (P[name] || FILL[name] ? name : "doc") + "></i>";
})();
