App.page({
  id: "settings",
  name: "설정",
  icon: "⚙️",
  render: function (el) {
    el.innerHTML =
      '<div class="card">' +
        "<h2>프로그램 정보</h2>" +
        '<p>버전: <b>' + App.esc(window.APP_VERSION) + "</b></p>" +
        '<p class="muted">입력한 내용은 지금 이 컴퓨터의 인터넷 창(브라우저) 안에만 저장돼요.</p>' +
      "</div>" +
      App.comingSoon(["회사 정보 (상호, 사업자번호)", "세율·보험료율", "자료 백업·불러오기"]);
  }
});
