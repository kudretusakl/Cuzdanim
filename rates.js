const Rates = (function () {
    const OUNCE = 31.1034768;
    const DEF = { TRY: 1, USD: 34, EUR: 37, GBP: 44, GOLD: 2800, SILVER: 35 };
    let rates = { ...DEF };

    async function load() {
        const s = await DB.get('rates');
        if (s) rates = { ...DEF, ...s };
    }
    async function save() { await DB.set('rates', rates); }

    async function fetchForex() {
        for (const url of ['https://open.er-api.com/v6/latest/TRY', 'https://api.exchangerate-api.com/v4/latest/TRY']) {
            try {
                const r = await fetch(url);
                const d = await r.json();
                if (d && d.rates && d.rates.USD) {
                    rates.USD = 1 / d.rates.USD; rates.EUR = 1 / d.rates.EUR; rates.GBP = 1 / d.rates.GBP;
                    return true;
                }
            } catch (e) { }
        }
        return false;
    }

    async function fetchMetals() {
        try {
            const r = await fetch('https://data-asg.goldprice.org/dbXRates/TRY');
            const d = await r.json();
            if (d && d.items && d.items[0]) {
                const it = d.items[0];
                if (it.xauPrice) rates.GOLD = it.xauPrice / OUNCE;
                if (it.xagPrice) rates.SILVER = it.xagPrice / OUNCE;
                return true;
            }
        } catch (e) { }
        return false;
    }

    async function fetchAll() {
        const [f, m] = await Promise.all([fetchForex(), fetchMetals()]);
        if (f || m) await save();
        return { forexOk: f, metalsOk: m };
    }

    function get() { return rates; }
    return { load, save, fetchAll, get };
})();