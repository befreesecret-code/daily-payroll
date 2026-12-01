// 엑셀(.xlsx) 파일을 읽고 만드는 작은 도구. 바깥 프로그램 없이 직접 만든 것이다.
// - App.Xlsx.read(file)  → 첫 시트의 내용을 [[칸, 칸...], ...] 로 돌려준다 (csv, txt 도 읽는다)
// - App.Xlsx.save(이름, [{ name, rows, widths }])  → 엑셀 파일로 내려받는다
// - App.Xlsx.parseText(글자)  → 엑셀에서 복사해 붙여넣은 글자를 표로 바꾼다
App.Xlsx = (function () {
  // ───── 읽기 ─────
  async function inflate(bytes) {
    const ds = new DecompressionStream("deflate-raw");
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("엑셀(.xlsx) 파일이 아닌 것 같아요.");
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = {}, td = new TextDecoder("utf-8");
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const lho = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nlen));
      const ds = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
      files[name] = { method, data: u8.subarray(ds, ds + csize) };
      p += 46 + nlen + elen + clen;
    }
    return {
      names: Object.keys(files),
      async text(name) {
        const f = files[name]; if (!f) return null;
        const raw = f.method === 0 ? f.data : await inflate(f.data);
        return td.decode(raw);
      }
    };
  }
  function colIndex(ref) {
    let n = 0;
    for (let i = 0; i < ref.length; i++) {
      const c = ref.charCodeAt(i);
      if (c < 65 || c > 90) break;
      n = n * 26 + (c - 64);
    }
    return n - 1;
  }
  const xml = s => new DOMParser().parseFromString(s, "application/xml");
  const kids = (el, tag) => Array.prototype.filter.call(el.children || [], c => c.localName === tag);
  function siText(si) { // 글자 조각을 모은다 (발음 표시 rPh 는 뺀다)
    let out = "";
    (function walk(n) {
      Array.prototype.forEach.call(n.children || [], c => {
        if (c.localName === "rPh") return;
        if (c.localName === "t") out += c.textContent; else walk(c);
      });
    })(si);
    return out;
  }
  async function readXlsx(buf) {
    const zip = await unzip(buf);
    const shared = [];
    const ss = await zip.text("xl/sharedStrings.xml");
    if (ss) Array.prototype.forEach.call(xml(ss).getElementsByTagName("si"), si => shared.push(siText(si)));
    // 날짜 모양인 칸 찾기
    const dateStyle = [];
    const st = await zip.text("xl/styles.xml");
    if (st) {
      const doc = xml(st), custom = {};
      Array.prototype.forEach.call(doc.getElementsByTagName("numFmt"), f => custom[f.getAttribute("numFmtId")] = f.getAttribute("formatCode") || "");
      const xfs = doc.getElementsByTagName("cellXfs")[0];
      if (xfs) kids(xfs, "xf").forEach(xf => {
        const id = +xf.getAttribute("numFmtId");
        let isDate = (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58);
        if (custom[id] !== undefined) {
          const code = custom[id].replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "");
          isDate = /[ymd]/i.test(code) && !/#|0\.0/.test(code);
        }
        dateStyle.push(isDate);
      });
    }
    const sheetName = zip.names.filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => {
      const na = +(a.match(/(\d+)\.xml$/) || [0, 0])[1], nb = +(b.match(/(\d+)\.xml$/) || [0, 0])[1];
      return na - nb;
    })[0];
    if (!sheetName) throw new Error("엑셀 파일 안에서 표를 찾지 못했어요.");
    const doc = xml(await zip.text(sheetName));
    const rows = [];
    Array.prototype.forEach.call(doc.getElementsByTagName("row"), (row, ri) => {
      const r = (+row.getAttribute("r") || ri + 1) - 1;
      const arr = rows[r] || (rows[r] = []);
      let ci = 0;
      kids(row, "c").forEach(c => {
        const ref = c.getAttribute("r");
        if (ref) ci = colIndex(ref);
        const t = c.getAttribute("t"), vEl = kids(c, "v")[0];
        let v = "";
        if (t === "inlineStr") { const is = kids(c, "is")[0]; v = is ? siText(is) : ""; }
        else if (vEl) {
          const raw = vEl.textContent;
          if (t === "s") v = shared[+raw] || "";
          else if (t === "str" || t === "e") v = raw;
          else if (t === "b") v = raw === "1";
          else {
            v = Number(raw);
            if (dateStyle[+c.getAttribute("s")] && v > 1) v = App.normDate(v) || v;
          }
        }
        arr[ci] = v; ci++;
      });
    });
    return tidy(rows);
  }
  function tidy(rows) {
    const out = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || [];
      const a = []; for (let j = 0; j < r.length; j++) a.push(r[j] === undefined || r[j] === null ? "" : (typeof r[j] === "string" ? r[j].trim() : r[j]));
      out.push(a);
    }
    while (out.length && out[out.length - 1].every(c => c === "")) out.pop();
    return out;
  }
  // 쉼표(csv)·탭으로 나뉜 글자를 표로
  function parseText(text) {
    text = String(text || "").replace(/^﻿/, "");
    const firstLine = text.split(/\r?\n/)[0] || "";
    const sep = firstLine.indexOf("\t") >= 0 ? "\t" : ",";
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"' && cur === "") q = true;
      else if (c === sep) { row.push(cur); cur = ""; }
      else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
      else if (c !== "\r") cur += c;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    return tidy(rows).filter(r => r.some(c => c !== ""));
  }
  async function read(file) {
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);
    if (u8[0] === 0x50 && u8[1] === 0x4b) return readXlsx(buf);
    if (u8[0] === 0xD0 && u8[1] === 0xCF) throw new Error("옛날 엑셀(.xls) 파일은 읽을 수 없어요. 엑셀에서 '다른 이름으로 저장' → 'Excel 통합 문서(.xlsx)'로 바꿔서 올려 주세요.");
    let text;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(u8); }
    catch (e) { text = new TextDecoder("euc-kr").decode(u8); }
    return parseText(text);
  }

  // ───── 만들기 ─────
  const CRC = (function () {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) { // 압축 없이 묶기
    const te = new TextEncoder(), parts = [], central = []; let offset = 0;
    files.forEach(f => {
      const name = te.encode(f.name), data = f.data || te.encode(f.text), crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const csize = central.reduce((s, a) => s + a.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const x = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  function colName(i) { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function sheetXml(sh) {
    const rows = sh.rows || [];
    let cols = "";
    const widths = sh.widths || [];
    const ncol = rows.reduce((m, r) => Math.max(m, r.length), 0);
    if (ncol) {
      cols = "<cols>";
      for (let i = 0; i < ncol; i++) {
        let w = widths[i];
        if (!w) { // 글자 수로 너비 어림
          w = 8;
          rows.forEach(r => { const v = r[i]; if (v !== undefined && v !== null) { const s = String(typeof v === "object" ? v.v : v); let len = 0; for (const ch of s) len += ch.charCodeAt(0) > 255 ? 2 : 1; w = Math.max(w, Math.min(40, len + 2)); } });
        }
        cols += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
      }
      cols += "</cols>";
    }
    let data = "";
    rows.forEach((r, ri) => {
      data += '<row r="' + (ri + 1) + '">';
      r.forEach((cell, ci) => {
        if (cell === "" || cell === null || cell === undefined) return;
        let v = cell, bold = ri < (sh.headRows === undefined ? 1 : sh.headRows);
        if (typeof cell === "object") { v = cell.v; if (cell.bold) bold = true; }
        const ref = colName(ci) + (ri + 1);
        if (typeof v === "number" && isFinite(v)) {
          const s = bold ? 1 : (Number.isInteger(v) ? 2 : 0);
          data += '<c r="' + ref + '"' + (s ? ' s="' + s + '"' : "") + "><v>" + v + "</v></c>";
        } else {
          data += '<c r="' + ref + '" t="inlineStr"' + (bold ? ' s="1"' : "") + '><is><t xml:space="preserve">' + x(v) + "</t></is></c>";
        }
      });
      data += "</row>";
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + cols + "<sheetData>" + data + "</sheetData></worksheet>";
  }
  function build(sheets) {
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const files = [
      { name: "[Content_Types].xml", text: H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("") + "</Types>" },
      { name: "_rels/.rels", text: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: "xl/workbook.xml", text: H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => '<sheet name="' + x(String(s.name || "Sheet" + (i + 1)).replace(/[\\/?*[\]:]/g, " ").slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") + "</sheets></workbook>" },
      { name: "xl/_rels/workbook.xml.rels", text: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join("") + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: "xl/styles.xml", text: H + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8F0FF"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="3" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>' }
    ];
    sheets.forEach((s, i) => files.push({ name: "xl/worksheets/sheet" + (i + 1) + ".xml", text: sheetXml(s) }));
    return zip(files);
  }
  function save(filename, sheets) {
    App.download(/\.xlsx$/.test(filename) ? filename : filename + ".xlsx", build(sheets));
  }

  // zip: 여러 파일을 한 파일로 묶기 [{ name, text 또는 data(Uint8Array) }] (급여명세서 그림 한꺼번에 저장에도 쓴다)
  return { read, readXlsx, parseText, build, save, zip };
})();
