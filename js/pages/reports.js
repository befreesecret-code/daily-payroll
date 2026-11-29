App.page({
  id: "reports",
  name: "명세서·출력",
  icon: "🖨️",
  render: function (el) {
    el.innerHTML = App.comingSoon(["급여명세서 인쇄", "급여대장 엑셀 저장", "신고용 자료"]);
  }
});
