// GET /api/prices?s=PTT,KBANK  ->  daily bars for up to 10 SET symbols, about 3 years
const OK = /^[A-Z0-9]{1,10}$/;
const round = (x) => Math.round(x * 1e4) / 1e4;

export function parse(symbol, json) {
  const r = json?.chart?.result?.[0];
  const q = r?.indicators?.quote?.[0];
  if (!r?.timestamp || !q) throw new Error("no data");
  const out = { s: symbol, d: [], o: [], h: [], l: [], c: [], v: [] };
  r.timestamp.forEach((ts, i) => {
    const row = [q.open[i], q.high[i], q.low[i], q.close[i]];
    if (row.some((x) => x == null)) return;
    const d = new Date((ts + 7 * 3600) * 1000).toISOString().slice(0, 10);
    // Yahoo can send today's live bar twice: keep the later one
    if (out.d.at(-1) === d) for (const k of "dohlcv") out[k].pop();
    out.d.push(d);
    ["o", "h", "l", "c"].forEach((k, j) => out[k].push(round(row[j])));
    out.v.push(q.volume[i] ?? 0);
  });
  if (!out.d.length) throw new Error("no data");
  // baht per share paid out (by XD date) in the 365 days up to the last bar
  const end = r.timestamp.at(-1), from = end - 365 * 86400;
  out.div = round(Object.values(r.events?.dividends || {}).filter((x) => x.date > from && x.date <= end).reduce((a, x) => a + x.amount, 0));
  return out;
}

async function load(symbol) {
  let last;
  for (const host of ["query1", "query2"]) {
    try {
      const res = await fetch(
        `https://${host}.finance.yahoo.com/v8/finance/chart/${symbol}.BK?range=3y&interval=1d&events=div`,
        { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(9000) }
      );
      if (!res.ok) throw new Error("HTTP " + res.status);
      return parse(symbol, await res.json());
    } catch (e) {
      last = e;
    }
  }
  return { s: symbol, error: String(last?.message || last) };
}

export default async (req) => {
  const list = (new URL(req.url).searchParams.get("s") || "").split(",").filter((s) => OK.test(s)).slice(0, 10);
  if (!list.length) return Response.json({ error: "missing symbols" }, { status: 400 });
  const stocks = await Promise.all(list.map(load));
  const clean = stocks.every((x) => !x.error);
  return Response.json(
    { at: new Date().toISOString(), stocks },
    {
      headers: {
        "Cache-Control": "no-store",
        "Netlify-CDN-Cache-Control": clean ? "public, s-maxage=600" : "no-store",
        "Netlify-Vary": "query",
      },
    }
  );
};

export const config = { path: "/api/prices" };
