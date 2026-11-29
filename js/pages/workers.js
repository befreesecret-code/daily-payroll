App.page({
  id: "workers",
  name: "근로자 관리",
  icon: "👷",
  render: function (el) {
    el.innerHTML = App.comingSoon(["근로자 등록·수정·삭제", "이름, 연락처, 주민번호, 계좌", "기본 일당"]);
  }
});
