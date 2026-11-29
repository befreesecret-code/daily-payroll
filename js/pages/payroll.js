App.page({
  id: "payroll",
  name: "급여 계산",
  icon: "🧮",
  render: function (el) {
    el.innerHTML = App.comingSoon(["일당 × 근무일수", "소득세·지방소득세 공제", "4대 보험 공제", "실제 지급액"]);
  }
});
