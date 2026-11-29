App.page({
  id: "attendance",
  name: "근무 기록",
  icon: "📅",
  render: function (el) {
    el.innerHTML = App.comingSoon(["날짜별 출근 기록", "근무 시간·현장 입력", "달력으로 보기"]);
  }
});
