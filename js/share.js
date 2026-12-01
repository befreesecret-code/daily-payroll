// 휴대폰으로 보내기 도우미: 종이 문서(급여명세서·근로계약서)를 그림(PNG)으로 만들기, 공유하기, 글자 복사, 여러 장 묶기
// 바깥 프로그램 없이 브라우저만으로 한다: 문서를 SVG 그림 속에 넣고(foreignObject) 캔버스에 그려서 PNG 로 바꾼다.
// 그림 속에서는 웹 글꼴을 불러올 수 없으니, 컴퓨터·휴대폰에 원래 있는 한글 글꼴(맑은 고딕 등)로 그린다.
App.Share = (function () {
  const FONT = '"Malgun Gothic","맑은 고딕","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Nanum Gothic","WenQuanYi Zen Hei",sans-serif';
  // 종이 모양. 문서마다 더 필요한 모양은 opt.css 로 덧붙인다
  const PAPER = ".paper{box-sizing:border-box;padding:36px 40px 40px;background:#fff;color:#111;font-family:" + FONT + ";font-size:15px;line-height:1.6;word-break:keep-all;overflow-wrap:break-word}" +
    ".paper *{box-sizing:border-box}.paper h1{font-size:26px;margin:0 0 8px;line-height:1.3}.paper h2{font-size:19px;margin:18px 0 8px}.paper h3{font-size:15.5px;margin:16px 0 6px}" +
    ".paper p{margin:5px 0}.paper ul,.paper ol{margin:4px 0;padding-left:22px}.paper table{border-collapse:collapse;width:100%;margin:6px 0}" +
    ".paper th,.paper td{border:1px solid #555;padding:5px 8px;vertical-align:top}.paper th{background:#f0f2f5;font-weight:700;text-align:center;white-space:nowrap}";

  // 문서 html → PNG 그림(Blob). width 는 종이 폭(px), 그림은 2배로 선명하게 만든다
  async function image(html, opt) {
    opt = opt || {};
    const W = opt.width || 760, scale = opt.scale || 2, css = PAPER + (opt.css || "");
    // 화면 밖에 그려서 높이를 잰다. 그림자 상자(Shadow DOM)를 써서 이 프로그램의 모양이 섞이지 않게 한다
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-20000px;top:0;width:" + W + "px;pointer-events:none;";
    document.body.appendChild(host);
    try {
      const root = host.attachShadow({ mode: "open" });
      root.innerHTML = "<style>" + css + '</style><div class="paper" style="width:' + W + 'px">' + html + "</div>";
      const paper = root.querySelector(".paper");
      const H = Math.ceil(paper.getBoundingClientRect().height) + 2;
      const ser = new XMLSerializer();
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '">' +
        '<foreignObject x="0" y="0" width="' + W + '" height="' + H + '"><div xmlns="http://www.w3.org/1999/xhtml">' +
        ser.serializeToString(root.querySelector("style")) + ser.serializeToString(paper) + "</div></foreignObject></svg>";
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await img.decode();
      const cv = document.createElement("canvas");
      cv.width = W * scale; cv.height = H * scale;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise((res, rej) => { try { cv.toBlob(b => (b ? res(b) : rej(new Error("그림을 만들지 못했어요."))), "image/png"); } catch (e) { rej(e); } });
      return { blob, width: cv.width, height: cv.height };
    } finally { host.remove(); }
  }

  // 이 기기에서 그림 파일을 바로 공유(카카오톡·문자 등)할 수 있는지
  function canShareFiles() {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.png", { type: "image/png" })] })); } catch (e) { return false; }
  }
  // 공유하기. 공유가 안 되는 기기에서는 파일로 내려받는다. 돌려주는 값: "share" / "download" / null(사장님이 취소)
  async function send(o) {
    const file = new File([o.blob], o.name, { type: o.blob.type || "image/png" });
    if (!o.downloadOnly && canShareFiles()) {
      try { await navigator.share({ files: [file], title: o.title || o.name, text: o.text || "" }); return "share"; }
      catch (e) { if (e && e.name === "AbortError") return null; }
    }
    App.download(o.name, o.blob);
    return "download";
  }
  // 글자 복사 (카카오톡 대화창에 붙여넣기용)
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* 아래 방법으로 */ }
    const ta = document.createElement("textarea");
    ta.value = t; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }
  // 여러 그림을 한 파일(zip)로 묶기. files: [{ name, blob }]
  async function zip(files) {
    const list = [];
    for (const f of files) list.push({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) });
    return new Blob([App.Xlsx.zip(list)], { type: "application/zip" });
  }
  // 파일 이름에 쓸 수 없는 글자 빼기
  const safe = s => String(s || "").replace(/[\\/:*?"<>|\s]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  // 문자 보내기 주소 (휴대폰에서 누르면 문자 앱이 열린다)
  function smsHref(phone, body) {
    const n = String(phone || "").replace(/[^\d+]/g, "");
    return n ? "sms:" + n + "?body=" + encodeURIComponent(body || "") : "";
  }

  return { image, canShareFiles, send, copyText, zip, safe, smsHref, FONT };
})();

// 휴대폰으로 보내기 작은 창 (급여명세서·근로계약서가 같이 쓴다)
// o: { title, make: async () => Blob(그림), name(파일 이름), text(글자 복사용), phone, smsBody, onSent(how) }
App.Share.modal = function (o) {
  const S = App.Share, esc = App.esc, share = S.canShareFiles();
  const sms = o.phone ? S.smsHref(o.phone, o.smsBody || o.text || "") : "";
  const body = document.createElement("div");
  body.innerHTML = '<div class="send-prev"><p class="muted">그림을 만드는 중이에요…</p></div>' +
    '<div class="send-acts">' +
      (share ? '<button class="btn primary" data-s="share"><i data-ic=share></i> 공유하기 (카카오톡·문자)</button>' : "") +
      '<button class="btn' + (share ? "" : " primary") + '" data-s="save"><i data-ic=tray></i> 그림 파일로 저장</button>' +
      (o.text ? '<button class="btn" data-s="copy"><i data-ic=doc></i> 글자로 복사</button>' : "") +
      (sms ? '<a class="btn" data-s="sms" href="' + esc(sms) + '"><i data-ic=mail></i> 문자 앱 열기</a>' : "") +
    "</div>" +
    '<p class="muted small">' + (share ? "<b>공유하기</b>를 누르면 카카오톡·문자 중에서 골라 바로 보낼 수 있어요." :
      "컴퓨터에서는 <b>그림 파일로 저장</b>을 누른 뒤, 저장된 그림을 PC 카카오톡 대화창에 끌어다 놓으면 보내져요. 휴대폰에서 이 화면을 열면 <b>공유하기</b> 단추가 나와요.") +
    (o.text ? " <b>글자로 복사</b>는 내용을 글자로 복사해요. 카카오톡 대화창에 붙여넣기만 하면 돼요." : "") +
    (sms ? " <b>문자 앱 열기</b>는 휴대폰에서만 돼요." : "") + "</p>" +
    '<p class="small send-done" hidden></p>';
  let blob = null, url = "";
  const m = App.modal({ title: o.title || "휴대폰으로 보내기", body, buttons: [{ label: "닫기" }], onClose() { if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); } });
  const done = how => {
    if (o.onSent) o.onSent(how);
    const p = body.querySelector(".send-done");
    p.hidden = false; p.innerHTML = '<span class="ok-text">' + App.icon("shield") + " 보낸 것으로 표시했어요 (" + esc(how) + ").</span>";
  };
  const ready = o.make().then(b => {
    blob = b; url = URL.createObjectURL(b);
    body.querySelector(".send-prev").innerHTML = '<img alt="보낼 그림 미리 보기" src="' + url + '">';
    return b;
  }).catch(e => {
    body.querySelector(".send-prev").innerHTML = '<div class="warn-box">이 브라우저에서는 그림을 만들 수 없어요. 인쇄 창에서 "PDF로 저장"을 골라 파일로 보내 주세요.<br><small>' + esc(e && e.message || "") + "</small></div>";
    body.querySelectorAll('[data-s="share"],[data-s="save"]').forEach(b => b.disabled = true);
    return null;
  });
  body.addEventListener("click", async e => {
    const b = e.target.closest("[data-s]"); if (!b) return;
    const s = b.getAttribute("data-s");
    if (s === "sms") { done("문자"); return; } // 주소(href)로 문자 앱이 열린다
    if (s === "copy") { const ok = await S.copyText(o.text); App.toast(ok ? "복사했어요. 카카오톡 대화창에 붙여넣기(Ctrl+V) 하세요." : "복사하지 못했어요. 그림 파일로 보내 주세요.", 3500); if (ok) done("글자 복사"); return; }
    const bl = blob || await ready; if (!bl) return;
    const how = await S.send({ blob: bl, name: o.name, title: o.title, text: o.shareText || "", downloadOnly: s === "save" });
    if (how === "share") done("공유");
    else if (how === "download") { App.toast("그림 파일을 저장했어요. 내려받은 파일을 카카오톡으로 보내 주세요.", 3500); done("그림 저장"); }
  });
  return m;
};
