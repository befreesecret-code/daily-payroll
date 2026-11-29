App.page({
  id: "home",
  name: "홈",
  icon: "🏠",
  render: function (el) {
    var workers = App.store.get("workers", []);
    el.innerHTML =
      '<div class="card" style="background:#e9f8ee;border-color:#9fd8b0;color:#17663a"><b>✅ 시험 성공!</b> 이 글이 보이면 저절로 바뀌기가 잘 되는 거예요.</div>' +
      '<div class="cards">' +
        '<div class="card stat"><div class="stat-label">등록된 근로자</div><div class="stat-value">' + workers.length + '명</div></div>' +
        '<div class="card stat"><div class="stat-label">이번 달 근무</div><div class="stat-value">0일</div></div>' +
        '<div class="card stat"><div class="stat-label">이번 달 지급 예정</div><div class="stat-value">' + App.won(0) + '</div></div>' +
      "</div>" +
      '<div class="card">' +
        "<h2>환영합니다 👋</h2>" +
        "<p>일용직 근로자의 근무 기록과 급여를 관리하는 프로그램이에요.</p>" +
        '<p class="muted">왼쪽 메뉴에서 화면을 골라 주세요. 기능은 하나씩 추가될 예정이에요.</p>' +
      "</div>";
  }
});
