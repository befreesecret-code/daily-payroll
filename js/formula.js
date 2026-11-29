// 계산식 풀이기. 사용자가 적은 식(예: 십원절사(과세급여 * 고용보험율))을 안전하게 계산한다.
// eval 을 쓰지 않고 직접 읽어서 계산하므로, 식에 이상한 코드를 넣어도 실행되지 않는다.
App.Formula = (function () {
  const cache = {};

  function tokenize(src) {
    const t = []; let i = 0;
    const idStart = /[A-Za-z_가-힣ㄱ-ㆎ]/, idChar = /[A-Za-z0-9_가-힣ㄱ-ㆎ·]/;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9.]/.test(c)) {
        let j = i; while (j < src.length && /[0-9.]/.test(src[j])) j++;
        let v = parseFloat(src.slice(i, j));
        if (isNaN(v)) throw new Error("숫자를 읽을 수 없어요: " + src.slice(i, j));
        i = j;
        if (src[i] === "%") { v = v / 100; i++; }
        t.push({ t: "num", v }); continue;
      }
      if (c === '"' || c === "'") {
        const j = src.indexOf(c, i + 1);
        if (j < 0) throw new Error("따옴표가 닫히지 않았어요");
        t.push({ t: "str", v: src.slice(i + 1, j) }); i = j + 1; continue;
      }
      if (idStart.test(c)) {
        let j = i; while (j < src.length && idChar.test(src[j])) j++;
        t.push({ t: "id", v: src.slice(i, j) }); i = j; continue;
      }
      const two = src.substr(i, 2);
      if (["<=", ">=", "==", "!=", "&&", "||"].indexOf(two) >= 0) { t.push({ t: "op", v: two }); i += 2; continue; }
      if ("+-*/(),<>!=".indexOf(c) >= 0) { t.push({ t: "op", v: c === "=" ? "==" : c }); i++; continue; }
      if (c === "×") { t.push({ t: "op", v: "*" }); i++; continue; }
      if (c === "÷") { t.push({ t: "op", v: "/" }); i++; continue; }
      throw new Error("알 수 없는 글자예요: " + c);
    }
    return t;
  }

  function parse(src) {
    if (cache[src]) return cache[src];
    const tk = tokenize(src); let p = 0;
    const peek = v => tk[p] && tk[p].t === "op" && tk[p].v === v;
    const eat = v => { if (peek(v)) { p++; return true; } return false; };
    function bin(next, ops) {
      return function () {
        let a = next();
        for (;;) {
          const op = tk[p] && tk[p].t === "op" && ops.indexOf(tk[p].v) >= 0 ? tk[p].v : null;
          if (!op) return a;
          p++; a = ["bin", op, a, next()];
        }
      };
    }
    function primary() {
      const k = tk[p];
      if (!k) throw new Error("식이 중간에 끝났어요");
      if (k.t === "num") { p++; return ["num", k.v]; }
      if (k.t === "str") { p++; return ["str", k.v]; }
      if (k.t === "id") {
        p++;
        if (eat("(")) {
          const args = [];
          if (!eat(")")) { do { args.push(or()); } while (eat(",")); if (!eat(")")) throw new Error("괄호 ) 가 빠졌어요"); }
          return ["call", k.v, args];
        }
        return ["var", k.v];
      }
      if (eat("(")) { const e = or(); if (!eat(")")) throw new Error("괄호 ) 가 빠졌어요"); return e; }
      throw new Error("여기를 읽을 수 없어요: " + k.v);
    }
    function unary() {
      if (eat("-")) return ["neg", unary()];
      if (eat("+")) return unary();
      if (eat("!")) return ["not", unary()];
      return primary();
    }
    const mul = bin(unary, ["*", "/"]);
    const add = bin(mul, ["+", "-"]);
    const cmp = bin(add, ["<", ">", "<=", ">=", "==", "!="]);
    const and = bin(cmp, ["&&"]);
    const or = bin(and, ["||"]);
    const ast = or();
    if (p < tk.length) throw new Error("식 뒤에 남는 글자가 있어요: " + tk[p].v);
    cache[src] = ast;
    return ast;
  }

  const cut = (x, unit) => { unit = unit || 10; return Math.floor((x + 1e-9) / unit) * unit; };
  const FUNCS = {
    min: Math.min, 최소: Math.min, max: Math.max, 최대: Math.max, abs: Math.abs,
    round: x => Math.round(x), 반올림: x => Math.round(x),
    floor: x => Math.floor(x + 1e-9), 내림: x => Math.floor(x + 1e-9),
    ceil: x => Math.ceil(x - 1e-9), 올림: x => Math.ceil(x - 1e-9),
    절사: cut, 원절사: x => Math.floor(x + 1e-9), 십원절사: x => cut(x, 10), 백원절사: x => cut(x, 100), 천원절사: x => cut(x, 1000),
    소액부징수: (x, limit) => (x < (limit === undefined ? 1000 : limit) ? 0 : x)
  };

  function ev(n, ctx) {
    switch (n[0]) {
      case "num": case "str": return n[1];
      case "var": {
        if (ctx.day && n[1] in ctx.day) return ctx.day[n[1]];
        if (n[1] in ctx.vars) return ctx.vars[n[1]];
        throw new Error("'" + n[1] + "' 라는 이름을 찾을 수 없어요");
      }
      case "neg": return -num(ev(n[1], ctx));
      case "not": return ev(n[1], ctx) ? 0 : 1;
      case "bin": {
        const op = n[1];
        if (op === "&&") return ev(n[2], ctx) && ev(n[3], ctx) ? 1 : 0;
        if (op === "||") return ev(n[2], ctx) || ev(n[3], ctx) ? 1 : 0;
        const a = ev(n[2], ctx), b = ev(n[3], ctx);
        switch (op) {
          case "+": return num(a) + num(b);
          case "-": return num(a) - num(b);
          case "*": return num(a) * num(b);
          case "/": return num(b) === 0 ? 0 : num(a) / num(b);
          case "<": return a < b ? 1 : 0;
          case ">": return a > b ? 1 : 0;
          case "<=": return a <= b ? 1 : 0;
          case ">=": return a >= b ? 1 : 0;
          case "==": return a == b ? 1 : 0; // eslint-disable-line eqeqeq
          case "!=": return a != b ? 1 : 0; // eslint-disable-line eqeqeq
        }
        break;
      }
      case "call": {
        const name = n[1], args = n[2];
        if (name === "if" || name === "만약") {
          if (args.length < 2) throw new Error("if(조건, 맞을 때, 아닐 때) 처럼 적어 주세요");
          return ev(args[0], ctx) ? ev(args[1], ctx) : (args[2] ? ev(args[2], ctx) : 0);
        }
        if (name === "일별합") {
          if (args.length !== 1) throw new Error("일별합(식) 처럼 적어 주세요");
          return (ctx.days || []).reduce((s, d) => s + num(ev(args[0], { vars: ctx.vars, days: ctx.days, day: d })), 0);
        }
        const f = FUNCS[name];
        if (!f) throw new Error("'" + name + "' 라는 계산 방법은 없어요");
        return f.apply(null, args.map(a => num(ev(a, ctx))));
      }
    }
    throw new Error("계산할 수 없는 식이에요");
  }
  function num(v) { const x = Number(v); return isFinite(x) ? x : 0; }

  // 계산. 틀린 식이면 오류를 던진다.
  function run(src, ctx) {
    const v = ev(parse(String(src || "0")), ctx);
    const x = Number(v);
    if (!isFinite(x)) throw new Error("계산 결과가 숫자가 아니에요");
    return x;
  }
  // 검사용: { ok, value, error }
  function check(src, ctx) {
    try { return { ok: true, value: run(src, ctx) }; }
    catch (e) { return { ok: false, error: e.message }; }
  }

  return { run, check, FUNC_NAMES: ["일별합", "if", "min", "max", "반올림", "올림", "내림", "원절사", "십원절사", "백원절사", "천원절사", "소액부징수"] };
})();
