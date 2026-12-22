const Rates = (function () {
  const OUNCE = 31.1034768,
    DEF = {
      TRY: 1,
      USD: 34,
      EUR: 37,
      GBP: 44,
      GOLD: 2800,
      SILVER: 35,
      GOLD_Q: 4900,
      GOLD_H: 9800,
      GOLD_T: 19600,
      GOLD_O: 87000,
      BTC: 3200000,
      ETH: 120000,
    };
  const HIST_KEY = "rateHistory";
  const HIST_DAYS = 30;
  let r = { ...DEF };
  async function load() {
    const s = await DB.get("rates");
    if (s) r = { ...DEF, ...s };
  }
  async function save() {
    await DB.set("rates", r);
  }
  async function fetchForex() {
    for (const u of [
      "https://open.er-api.com/v6/latest/TRY",
      "https://api.exchangerate-api.com/v4/latest/TRY",
    ]) {
      try {
        const x = await fetch(u),
          d = await x.json();
        if (d && d.rates && d.rates.USD) {
          r.USD = 1 / d.rates.USD;
          r.EUR = 1 / d.rates.EUR;
          r.GBP = 1 / d.rates.GBP;
          return true;
        }
      } catch (e) {}
    }
    return false;
  }
  async function fetchMetals() {
    try {
      const x = await fetch("https://data-asg.goldprice.org/dbXRates/TRY"),
        d = await x.json();
      if (d && d.items && d.items[0]) {
        const i = d.items[0];
        if (i.xauPrice) {
          const g = i.xauPrice / OUNCE;
          r.GOLD = g;
          r.GOLD_Q = g * 1.75;
          r.GOLD_H = g * 3.5;
          r.GOLD_T = g * 7;
          r.GOLD_O = i.xauPrice;
        }
        if (i.xagPrice) r.SILVER = i.xagPrice / OUNCE;
        return true;
      }
    } catch (e) {}
    return false;
  }
  async function fetchCrypto() {
    try {
      const x = await fetch(
          "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=try",
        ),
        d = await x.json();
      if (d) {
        if (d.bitcoin && d.bitcoin.try) r.BTC = d.bitcoin.try;
        if (d.ethereum && d.ethereum.try) r.ETH = d.ethereum.try;
        return true;
      }
    } catch (e) {}
    return false;
  }
  async function fetchAll() {
    const [f, m, c] = await Promise.all([
      fetchForex(),
      fetchMetals(),
      fetchCrypto(),
    ]);
    if (f || m || c) {
      await save();
      await recordHistory();
    }
    return { forexOk: f, metalsOk: m, cryptoOk: c };
  }
  async function recordHistory() {
    try {
      let h = (await DB.get(HIST_KEY)) || [];
      const today = new Date().toISOString().slice(0, 10);
      const entry = {
        date: today,
        USD: r.USD,
        EUR: r.EUR,
        GBP: r.GBP,
        GOLD: r.GOLD,
        SILVER: r.SILVER,
        BTC: r.BTC,
        ETH: r.ETH,
      };
      const idx = h.findIndex((x) => x.date === today);
      if (idx >= 0) h[idx] = entry;
      else h.push(entry);
      h.sort((a, b) => a.date.localeCompare(b.date));
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - HIST_DAYS);
      const cs = cutoff.toISOString().slice(0, 10);
      h = h.filter((x) => x.date >= cs);
      await DB.set(HIST_KEY, h);
    } catch (e) {}
  }
  async function getHistory(cur) {
    try {
      const h = (await DB.get(HIST_KEY)) || [];
      return h.map((x) => ({ date: x.date, val: x[cur] })).filter((x) => x.val);
    } catch (e) {
      return [];
    }
  }
  function get() {
    return r;
  }
  return { load, save, fetchAll, get, getHistory };
})();
