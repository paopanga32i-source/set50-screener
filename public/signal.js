// Same rules as the Pine script "EMA45 Buy Signal"
function ema(src, len) {
  const a = 2 / (len + 1), out = [];
  src.forEach((x, i) => out.push(i ? a * x + (1 - a) * out[i - 1] : x));
  return out;
}

// Pine ta.atr: Wilder average, seeded with a simple average of the first `len` true ranges
function atr(b, len) {
  const out = [];
  let sum = 0;
  b.c.forEach((_, i) => {
    const tr = i ? Math.max(b.h[i] - b.l[i], Math.abs(b.h[i] - b.c[i - 1]), Math.abs(b.l[i] - b.c[i - 1])) : b.h[i] - b.l[i];
    if (i < len) { sum += tr; out.push(i === len - 1 ? sum / len : NaN); }
    else out.push((out[i - 1] * (len - 1) + tr) / len);
  });
  return out;
}

// Pine ta.rsi: Wilder average of gains and losses
function rsi(src, len) {
  const out = [NaN];
  let g = 0, l = 0;
  for (let i = 1; i < src.length; i++) {
    const d = src[i] - src[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= len) { g += up / len; l += dn / len; }
    else { g = (g * (len - 1) + up) / len; l = (l * (len - 1) + dn) / len; }
    out.push(i < len ? NaN : l === 0 ? 100 : 100 - 100 / (1 + g / l));
  }
  return out;
}

const weekOf = (d) => Math.floor((Date.parse(d + "T00:00:00Z") / 864e5 + 3) / 7);

function toWeekly(b) {
  const w = { s: b.s, d: [], o: [], h: [], l: [], c: [], v: [] };
  let key = null;
  b.d.forEach((d, i) => {
    const k = weekOf(d);
    if (k !== key) {
      key = k;
      w.d.push(d); w.o.push(b.o[i]); w.h.push(b.h[i]); w.l.push(b.l[i]); w.c.push(b.c[i]); w.v.push(b.v[i]);
    } else {
      const n = w.d.length - 1;
      w.h[n] = Math.max(w.h[n], b.h[i]); w.l[n] = Math.min(w.l[n], b.l[i]); w.c[n] = b.c[i]; w.v[n] += b.v[i];
    }
  });
  return w;
}

// mode: "D" day bars, "W" week bars; EMA and ATR use the same bars
function analyse(daily, p) {
  const b = p.mode === "W" ? toWeekly(daily) : daily;
  const n = b.c.length;
  const e = ema(b.c, p.ema), a = atr(b, p.atr);

  const flat = [], green = [], buy = [], first = [];
  let since = NaN;
  for (let i = 0; i < n; i++) {
    const slope = i >= p.look ? (e[i] - e[i - p.look]) / p.look / a[i] : NaN;
    flat.push(Math.abs(slope) < p.thr);
    since = flat[i] ? 0 : since + 1;
    green.push(!flat[i] && b.c[i] > e[i]);
    buy.push(since >= 1 && since <= p.post && green[i]);
    first.push(buy[i] && !buy[i - 1]);
  }
  const L = n - 1, lastB = buy.lastIndexOf(true), startB = first.lastIndexOf(true);
  const ago = lastB < 0 ? Infinity : L - lastB;
  const state = green[L] && ago < p.within ? "buy" : flat[L] ? "flat" : green[L] ? "up" : "down";
  return {
    s: b.s, b, e, a, rsi: rsi(b.c, p.rsi), flat, green, buy, first, n, state, ago, startB,
    close: b.c[L], yld: daily.div ? daily.div / daily.c.at(-1) * 100 : 0, chg: n > 1 ? (b.c[L] / b.c[L - 1] - 1) * 100 : 0,
    sinceB: startB < 0 ? null : (b.c[L] / b.c[startB] - 1) * 100,
    dist: (b.c[L] - e[L]) / a[L],
  };
}
if (typeof module !== "undefined") module.exports = { rsi, ema, atr, toWeekly, analyse, weekOf };
