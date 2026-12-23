(function () {
  const CUR = [
    "TRY",
    "USD",
    "EUR",
    "GBP",
    "GOLD",
    "SILVER",
    "GOLD_Q",
    "GOLD_H",
    "GOLD_T",
    "GOLD_O",
    "BTC",
    "ETH",
  ];
  const LBL = {
    TRY: "Türk Lirası",
    USD: "Amerikan Doları",
    EUR: "Euro",
    GBP: "İngiliz Sterlini",
    GOLD: "Altın (gram)",
    SILVER: "Gümüş (gram)",
    GOLD_Q: "Çeyrek Altın",
    GOLD_H: "Yarım Altın",
    GOLD_T: "Tam Altın",
    GOLD_O: "Ons Altın",
    BTC: "Bitcoin",
    ETH: "Ethereum",
  };
  const SYM = {
    TRY: "₺",
    USD: "$",
    EUR: "€",
    GBP: "£",
    GOLD: "gr",
    SILVER: "gr",
    GOLD_Q: "çeyrek",
    GOLD_H: "yarım",
    GOLD_T: "tam",
    GOLD_O: "ons",
    BTC: "₿",
    ETH: "Ξ",
  };
  const ICO = {
    TRY: "₺",
    USD: "$",
    EUR: "€",
    GBP: "£",
    GOLD: "A",
    SILVER: "G",
    GOLD_Q: "Ç",
    GOLD_H: "Y",
    GOLD_T: "T",
    GOLD_O: "O",
    BTC: "₿",
    ETH: "Ξ",
  };
  const COL = {
    TRY: "#10b981",
    USD: "#3b82f6",
    EUR: "#8b5cf6",
    GBP: "#ec4899",
    GOLD: "#f59e0b",
    SILVER: "#94a3b8",
    GOLD_Q: "#fbbf24",
    GOLD_H: "#f59e0b",
    GOLD_T: "#d97706",
    GOLD_O: "#b45309",
    BTC: "#f7931a",
    ETH: "#627eea",
  };
  const CATS_IN = ["Maaş", "Ek Gelir", "Faiz", "Hediye", "Diğer"];
  const CATS_OUT = [
    "Market",
    "Kira",
    "Fatura",
    "Ulaşım",
    "Eğlence",
    "Sağlık",
    "Eğitim",
    "Yemek",
    "Diğer",
  ];
  const CAT_ICONS = {
    Maaş: "💼",
    "Ek Gelir": "💰",
    Faiz: "📈",
    Hediye: "🎁",
    Market: "🛒",
    Kira: "🏠",
    Fatura: "📄",
    Ulaşım: "🚗",
    Eğlence: "🎬",
    Sağlık: "💊",
    Eğitim: "📚",
    Yemek: "🍽️",
    Diğer: "📌",
  };
  const WALLET_TYPES = {
    cash: "💵",
    bank: "🏦",
    credit: "💳",
    savings: "🏆",
    other: "📦",
  };
  const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
  const RATE_CACHE_KEY = "cuzdanim_rates_cache";
  const RATE_CACHE_TTL = 10 * 60 * 1000;

  let user = null,
    wallets = [],
    paymentMethods = [],
    txs = [];
  let settings = {
    theme: "dark",
    budgetMonth: 0,
    budgetWeek: 0,
    budgetYear: 0,
    themeUserSet: false,
    selectedWalletId: null,
  };
  let goals = [],
    alarms = [],
    recurring = [],
    debts = [],
    subs = [],
    bills = [];
  let loginMode = "login",
    txType = "in",
    editingIdx = -1;
  let editingWalletId = null,
    editingDebtId = null,
    editingSubId = null,
    editingBillId = null;
  let pageSize = 20,
    uidCounter = 0,
    resetEmailCache = "",
    lastTotal = null,
    searchTimer = null;
  let pendingTransfer = null;

  const $ = (id) => document.getElementById(id);
  const fmt = (n) =>
    (Number(n) || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const uid = () =>
    Date.now().toString(36) +
    "_" +
    (++uidCounter).toString(36) +
    "_" +
    Math.random().toString(36).slice(2, 6);
  const today = () => new Date().toISOString().slice(0, 10);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  function applyI18n() {
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.dataset.i18n,
        v = t(k);
      if (v && v !== k) {
        if (el.tagName === "INPUT" || el.tagName === "TEXTAREA")
          el.placeholder = v;
        else el.textContent = v;
      }
    });
    const ph = {
      amtIn: "amount",
      noteIn: "note",
      tagsIn: "tags",
      searchInput: "search",
    };
    Object.entries(ph).forEach(([id, k]) => {
      const el = $(id);
      if (el) {
        const v = t(k);
        if (v && v !== k) el.placeholder = v;
      }
    });
    const lang = localStorage.getItem("cuzdanim_lang") || "tr";
    const tr = $("langTRBtn"),
      en = $("langENBtn");
    if (tr && en) {
      tr.classList.toggle("lang-active", lang === "tr");
      en.classList.toggle("lang-active", lang === "en");
    }
  }

  function getSession() {
    try {
      let r = localStorage.getItem("cuzdanim_session"),
        f = "l";
      if (!r) {
        r = sessionStorage.getItem("cuzdanim_session");
        f = "s";
      }
      if (!r) return null;
      const s = JSON.parse(r);
      if (f === "l" && s.exp && s.exp < Date.now()) {
        localStorage.removeItem("cuzdanim_session");
        return null;
      }
      return s;
    } catch (e) {
      return null;
    }
  }
  function setSession(u, rem) {
    try {
      localStorage.removeItem("cuzdanim_session");
      sessionStorage.removeItem("cuzdanim_session");
      const s = { user: u, exp: rem ? Date.now() + SESSION_TTL : null };
      if (rem) localStorage.setItem("cuzdanim_session", JSON.stringify(s));
      else sessionStorage.setItem("cuzdanim_session", JSON.stringify(s));
    } catch (e) {}
  }
  function clearSession() {
    try {
      localStorage.removeItem("cuzdanim_session");
      sessionStorage.removeItem("cuzdanim_session");
    } catch (e) {}
  }

  function animateNumber(el, from, to, suffix = " ₺", dur = 400) {
    if (!el) return;
    const st = Date.now();
    function step() {
      const t2 = Math.min(1, (Date.now() - st) / dur),
        e = 1 - Math.pow(1 - t2, 3);
      el.textContent = fmt(from + (to - from) * e) + suffix;
      if (t2 < 1) requestAnimationFrame(step);
    }
    step();
  }

  async function init() {
    await DB.open();
    await Rates.load();
    applyI18n();
    setupGestures();
    setupKeyboard();
    if (window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      const handler = (e) => {
        if (!settings.themeUserSet && user) {
          settings.theme = e.matches ? "light" : "dark";
          applyTheme();
          saveUserData();
        }
      };
      if (mq.addEventListener) mq.addEventListener("change", handler);
      else if (mq.addListener) mq.addListener(handler);
    }
    const sess = getSession();
    if (sess && sess.user) {
      user = sess.user;
      await enterApp(false);
    } else {
      showLogin();
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal.show").forEach((m) => {
          if (m.id) m.classList.remove("show");
        });
      }
    });
    document.addEventListener("click", (e) => {
      if (
        e.target.classList &&
        e.target.classList.contains("modal") &&
        e.target.id
      ) {
        e.target.classList.remove("show");
      }
    });
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      try {
        await navigator.serviceWorker.register("sw.js");
      } catch (e) {}
    }
  }

  function showLogin() {
    $("loginScreen").style.display = "flex";
    $("app").style.display = "none";
    $("loginPassword").value = "";
    $("loginPassword2").value = "";
    applyI18n();
  }

  async function enterApp(isNewUser = false) {
    Store.setUser(user.email);
    await loadUserData();
    await migrateIfNeeded();

    if (isNewUser) {
      settings.onboardingDone = false;
    } else if (settings.onboardingDone === undefined) {
      settings.onboardingDone = true;
    }

    $("loginScreen").style.display = "none";
    $("app").style.display = "block";
    showSkeleton();
    if (!settings.themeUserSet) {
      settings.theme =
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark";
    }
    applyTheme();
    applyI18n();
    renderUser();
    $("dateIn").value = today();
    $("debtDate").value = today();
    $("budgetMonth").value = settings.budgetMonth || "";
    $("budgetWeek").value = settings.budgetWeek || "";
    $("budgetYear").value = settings.budgetYear || "";
    $("notifyBtn").textContent =
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
        ? "✓"
        : "İzin Ver";
    fillCurSelects();
    fillCats();
    setTxType("in");
    renderWalletSelectors();
    lastTotal = null;
    render();
    fetchRates();
    checkBillsDue();

    if (!settings.onboardingDone) {
      setTimeout(() => {
        if (typeof Onboarding !== "undefined") {
          Onboarding.start(async (completed) => {
            settings.onboardingDone = true;
            await saveUserData();
          });
        }
      }, 600);
    }
  }

  function fillCurSelects() {
    const opts = CUR.map(
      (c) => `<option value="${c}">${ICO[c]} ${LBL[c]}</option>`,
    ).join("");
    [
      "curSel",
      "trFromCur",
      "trToCur",
      "editCur",
      "alarmCur",
      "recCur",
      "debtCur",
      "subCur",
      "billCur",
    ].forEach((id) => {
      const el = $(id);
      if (!el) return;
      const v = el.value;
      el.innerHTML = opts;
      if (v && CUR.includes(v)) el.value = v;
    });
    $("alarmCur").value = "USD";
    $("debtCur").value = "TRY";
    $("subCur").value = "TRY";
    $("billCur").value = "TRY";
  }

  async function loadUserData() {
    wallets = (await Store.get("wallets")) || [];
    paymentMethods = (await Store.get("paymentMethods")) || [];
    txs = (await Store.get("txs")) || [];
    settings = Object.assign(
      {
        theme: "dark",
        budgetMonth: 0,
        budgetWeek: 0,
        budgetYear: 0,
        themeUserSet: false,
        selectedWalletId: null,
      },
      (await Store.get("settings")) || {},
    );
    goals = (await Store.get("goals")) || [];
    alarms = (await Store.get("alarms")) || [];
    recurring = (await Store.get("recurring")) || [];
    debts = (await Store.get("debts")) || [];
    subs = (await Store.get("subscriptions")) || [];
    bills = (await Store.get("bills")) || [];
  }

  async function saveUserData() {
    await Promise.all([
      Store.set("wallets", wallets),
      Store.set("paymentMethods", paymentMethods),
      Store.set("txs", txs),
      Store.set("settings", settings),
      Store.set("goals", goals),
      Store.set("alarms", alarms),
      Store.set("recurring", recurring),
      Store.set("debts", debts),
      Store.set("subscriptions", subs),
      Store.set("bills", bills),
    ]);
  }

  async function migrateIfNeeded() {
    if (wallets.length === 0) {
      wallets.push({
        id: uid(),
        name: "Nakit",
        type: "cash",
        color: "#10b981",
        createdAt: new Date().toISOString(),
      });
      wallets.push({
        id: uid(),
        name: "Banka",
        type: "bank",
        color: "#3b82f6",
        createdAt: new Date().toISOString(),
      });
    }
    if (paymentMethods.length === 0) {
      paymentMethods.push({ id: uid(), name: "Nakit", icon: "💵" });
      paymentMethods.push({ id: uid(), name: "Kart", icon: "💳" });
      paymentMethods.push({ id: uid(), name: "Hesaba Gelen", icon: "🏦" });
    } else if (!paymentMethods.find((p) => p.name === "Hesaba Gelen")) {
      paymentMethods.push({ id: uid(), name: "Hesaba Gelen", icon: "🏦" });
    }
    const dw = wallets[0].id,
      dpm = paymentMethods[0].id;
    let m = false;
    txs.forEach((tx) => {
      if (!tx.walletId) {
        tx.walletId = dw;
        m = true;
      }
      if (tx.paymentMethodId === undefined) {
        tx.paymentMethodId = dpm;
        m = true;
      }
      if (!Array.isArray(tx.tags)) tx.tags = [];
    });
    if (
      !settings.selectedWalletId ||
      !wallets.find((w) => w.id === settings.selectedWalletId)
    ) {
      settings.selectedWalletId = dw;
    }
    if (m) await saveUserData();
  }

  window.switchTab = function (mode) {
    loginMode = mode;
    $("tabLogin").classList.toggle("active", mode === "login");
    $("tabRegister").classList.toggle("active", mode === "register");
    $("loginPassword2").classList.toggle("hidden", mode === "login");
    $("registerExtra").classList.toggle("hidden", mode === "login");
    $("rememberRow").style.display = mode === "login" ? "flex" : "none";
    $("forgotLink").style.display = mode === "login" ? "inline-block" : "none";
    $("loginSubmit").textContent =
      mode === "login" ? t("loginBtn") : t("registerBtn");
    $("loginSub").textContent =
      mode === "login" ? t("loginTitle") : t("registerTitle");
  };

  window.handleSubmit = async function () {
    const email = $("loginEmail").value.trim();
    const pw = $("loginPassword").value;
    const pw2 = $("loginPassword2").value;
    const rem = $("rememberMe").checked;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Notify.toast(t("invalidEmail"), "error");
      return;
    }
    if (!pw || pw.length < 4) {
      Notify.toast(t("pwShort"), "error");
      return;
    }
    const btn = $("loginSubmit");
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      if (loginMode === "register") {
        if (pw !== pw2) {
          Notify.toast(t("pwMismatch"), "error");
          return;
        }
        const sq = $("secQInput").value,
          sa = $("secAInput").value;
        if (sq && !sa.trim()) {
          Notify.toast("Güvenlik cevabı gir", "error");
          return;
        }
        $("overlayText").textContent = "Kayıt yapılıyor...";
        $("loginOverlay").classList.add("show");
        const r = await Accounts.register(email, pw, null, sq, sa);
        $("loginOverlay").classList.remove("show");
        if (!r.ok) {
          Notify.toast(r.error, "error");
          return;
        }
        user = r.user;
        setSession(user, rem);
        await enterApp(true);
      } else {
        $("overlayText").textContent = "Giriş yapılıyor...";
        $("loginOverlay").classList.add("show");
        const r = await Accounts.login(email, pw);
        $("loginOverlay").classList.remove("show");
        if (!r.ok) {
          Notify.toast(r.error, "error");
          return;
        }
        user = r.user;
        setSession(user, rem);
        await enterApp(false);
      }
    } finally {
      btn.disabled = false;
    }
  };

  window.openReset = function () {
    $("resetEmail").value = $("loginEmail").value || "";
    $("resetStep2").style.display = "none";
    $("resetEmail").disabled = false;
    $("resetModal").classList.add("show");
  };
  window.closeReset = function () {
    $("resetModal").classList.remove("show");
  };
  window.resetStep1 = async function () {
    const email = $("resetEmail").value.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Notify.toast(t("invalidEmail"), "error");
      return;
    }
    const r = await Accounts.getSecurityQuestion(email);
    if (!r.ok) {
      Notify.toast(r.error, "error");
      return;
    }
    resetEmailCache = email;
    $("resetQuestion").textContent = "🔒 " + r.question;
    $("resetStep2").style.display = "block";
    $("resetEmail").disabled = true;
  };
  window.resetStep2Submit = async function () {
    const ans = $("resetAnswer").value,
      pw1 = $("resetNewPw").value,
      pw2 = $("resetNewPw2").value;
    if (!ans.trim()) {
      Notify.toast("Cevap gir", "error");
      return;
    }
    if (pw1.length < 4) {
      Notify.toast(t("pwShort"), "error");
      return;
    }
    if (pw1 !== pw2) {
      Notify.toast(t("pwMismatch"), "error");
      return;
    }
    const r = await Accounts.resetPassword(resetEmailCache, ans, pw1);
    if (!r.ok) {
      Notify.toast(r.error, "error");
      return;
    }
    Notify.toast("Şifre sıfırlandı", "success");
    closeReset();
    $("loginPassword").value = "";
    $("loginPassword2").value = "";
    $("resetEmail").disabled = false;
    switchTab("login");
    $("loginEmail").value = resetEmailCache;
  };

  window.logout = async function () {
    if (!(await Notify.confirm("Çıkış yapmak istediğine emin misin?"))) return;
    clearSession();
    user = null;
    Store.setUser(null);
    showLogin();
  };

  function renderUser() {
    if (!user) return;
    $("userName").textContent = user.name || "Kullanıcı";
    $("userEmail").textContent = user.email || "—";
    $("userAvatar").textContent = (user.name || "K").charAt(0).toUpperCase();
    try {
      $("userSince").textContent = new Date(user.since).toLocaleDateString(
        "tr-TR",
      );
    } catch (e) {}
  }
  window.editName = async function () {
    const n = await Notify.prompt("İsmin", user.name || "");
    if (n === null || !n.trim()) return;
    user.name = n.trim();
    await Accounts.updateName(user.email, user.name);
    setSession(user, !!localStorage.getItem("cuzdanim_session"));
    renderUser();
    Notify.toast("İsim güncellendi", "success");
  };
  window.changePassword = async function () {
    const op = await Notify.prompt("Mevcut şifre", "", "password");
    if (op === null) return;
    const np = await Notify.prompt("Yeni şifre (min 4)", "", "password");
    if (np === null) return;
    const r = await Accounts.changePassword(user.email, op, np);
    if (!r.ok) {
      Notify.toast(r.error, "error");
      return;
    }
    Notify.toast("Şifre değiştirildi", "success");
  };
  window.deleteAccount = async function () {
    if (
      !(await Notify.confirm("Hesabın ve TÜM verilerin silinecek. Emin misin?"))
    )
      return;
    const pw = await Notify.prompt("Şifreni gir", "", "password");
    if (pw === null) return;
    const r = await Accounts.deleteAccount(user.email, pw);
    if (!r.ok) {
      Notify.toast(r.error, "error");
      return;
    }
    clearSession();
    user = null;
    Store.setUser(null);
    showLogin();
    Notify.toast("Hesap silindi", "success");
  };

  window.nav = function (p) {
    document
      .querySelectorAll(".page")
      .forEach((x) => x.classList.remove("active"));
    const el = $("page-" + p);
    if (el) el.classList.add("active");
    document
      .querySelectorAll(".nav-item")
      .forEach((n) => n.classList.toggle("active", n.dataset.page === p));
    const titles = {
      anasayfa: t("navHome"),
      gecmis: t("navHistory"),
      hareketler: t("navStats"),
      hesabim: t("navProfile"),
    };
    $("pageTitle").textContent = titles[p] || "";
    window.scrollTo(0, 0);
  };

  function applyTheme() {
    document.body.classList.toggle("light", settings.theme === "light");
    $("themeBtn").textContent =
      settings.theme === "light" ? t("light") : t("dark");
  }
  window.toggleTheme = function () {
    settings.theme = settings.theme === "light" ? "dark" : "light";
    settings.themeUserSet = true;
    applyTheme();
    saveUserData();
  };

  window.setTxType = function (tx) {
    txType = tx;
    document
      .querySelectorAll(".type-btn")
      .forEach((b) => b.classList.toggle("active", b.dataset.type === tx));
    if (tx === "transfer") {
      $("txFormNormal").style.display = "none";
      $("txFormTransfer").style.display = "block";
      renderWalletSelectors();
    } else {
      $("txFormNormal").style.display = "block";
      $("txFormTransfer").style.display = "none";
      fillCats();
    }
    const isIn = tx === "in";
    const pm = $("payMethodSel"),
      nr = $("noteRow"),
      tr = $("tagsRow");
    if (pm) pm.style.display = isIn ? "none" : "";
    if (nr) nr.style.display = isIn ? "none" : "";
    if (tr) tr.style.display = isIn ? "none" : "";
  };

  function fillCats() {
    const cats = txType === "in" ? CATS_IN : CATS_OUT;
    $("catSel").innerHTML = cats
      .map((c) => `<option value="${c}">${CAT_ICONS[c] || ""} ${c}</option>`)
      .join("");
  }

  function renderWalletSelectors() {
    const ws = wallets
      .map(
        (w) =>
          `<option value="${w.id}">${WALLET_TYPES[w.type] || "📦"} ${esc(w.name)}</option>`,
      )
      .join("");
    const curSel = $("walletSel").value;
    $("walletSel").innerHTML = ws;
    $("walletSel").value =
      curSel && wallets.find((w) => w.id === curSel)
        ? curSel
        : settings.selectedWalletId || wallets[0]?.id;
    $("editWallet").innerHTML = ws;
    $("trFromWallet").innerHTML = ws;
    $("trToWallet").innerHTML = ws;
    $("trFromWallet").value = settings.selectedWalletId || wallets[0]?.id;
    if (wallets.length > 1) {
      $("trToWallet").value =
        wallets.find((w) => w.id !== $("trFromWallet").value)?.id ||
        wallets[1].id;
    }
    const fw = $("filterWallet").value;
    $("filterWallet").innerHTML =
      '<option value="">' + t("allWallets") + "</option>" + ws;
    if (fw) $("filterWallet").value = fw;
    const pmOpts = paymentMethods
      .map(
        (pm) =>
          `<option value="${pm.id}">${pm.icon || "💳"} ${esc(pm.name)}</option>`,
      )
      .join("");
    const pmSel = $("payMethodSel").value;
    $("payMethodSel").innerHTML = pmOpts;
    $("payMethodSel").value =
      pmSel && paymentMethods.find((p) => p.id === pmSel)
        ? pmSel
        : paymentMethods[0]?.id;
    $("editPayMethod").innerHTML = pmOpts;
  }

  function renderWalletChips() {
    const el = $("walletChips"),
      sel = settings.selectedWalletId;
    let html = `<button type="button" class="wallet-chip ${!sel ? "active" : ""}" onclick="selectWallet(null)" style="${!sel ? "background:linear-gradient(135deg,#6366f1,#8b5cf6)" : ""}"><span class="wc-dot" style="background:#6366f1"></span>🌐 ${t("all")}</button>`;
    wallets.forEach((w) => {
      const a = sel === w.id;
      html += `<button type="button" class="wallet-chip ${a ? "active" : ""}" onclick="selectWallet('${w.id}')" style="${a ? `background:${w.color}` : ""}"><span class="wc-dot" style="background:${w.color}"></span>${WALLET_TYPES[w.type] || "📦"} ${esc(w.name)}</button>`;
    });
    el.innerHTML = html;
  }
  window.selectWallet = function (id) {
    settings.selectedWalletId = id;
    saveUserData();
    render();
  };

  function readRateCache() {
    try {
      const r = localStorage.getItem(RATE_CACHE_KEY);
      if (!r) return null;
      const c = JSON.parse(r);
      if (c.ts && Date.now() - c.ts < RATE_CACHE_TTL) return c;
    } catch (e) {}
    return null;
  }
  function writeRateCache() {
    try {
      localStorage.setItem(RATE_CACHE_KEY, JSON.stringify({ ts: Date.now() }));
    } catch (e) {}
  }
  async function fetchRates(force = false) {
    if (!force) {
      const c = readRateCache();
      if (c) {
        renderRatesInfo();
        return;
      }
    }
    $("rateInfo").innerHTML = '<span class="spinner-sm"></span>';
    const r = await Rates.fetchAll();
    if (r.forexOk || r.metalsOk || r.cryptoOk) writeRateCache();
    checkAlarms();
    render();
    renderRatesInfo();
  }
  function renderRatesInfo() {
    const r = Rates.get();
    $("rateInfo").innerHTML =
      `1$${r.USD.toFixed(2)}₺ · 1€${r.EUR.toFixed(2)}₺<br>Altın ${r.GOLD.toFixed(0)}₺/gr · ₿${r.BTC.toFixed(0)}₺`;
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("#rateInfo")) openRateHistory();
  });

  window.openRateHistory = async function () {
    $("rateHistoryModal").classList.add("show");
    $("rateHistoryChart").innerHTML =
      '<div class="empty"><div class="spinner-sm" style="width:20px;height:20px"></div></div>';
    const [hUSD, hEUR] = await Promise.all([
      Rates.getHistory("USD"),
      Rates.getHistory("EUR"),
    ]);
    if (hUSD.length < 2) {
      $("rateHistoryChart").innerHTML =
        '<div class="empty"><div class="empty-text">Henüz geçmiş yok</div><div class="empty-hint">Birkaç gün sonra tekrar bak</div></div>';
      $("rateHistoryLegend").textContent = "";
      return;
    }
    drawLineChart($("rateHistoryChart"), [
      { label: "USD", color: "#3b82f6", data: hUSD },
      { label: "EUR", color: "#8b5cf6", data: hEUR },
    ]);
    $("rateHistoryLegend").innerHTML =
      `<span style="color:#3b82f6">● USD</span> <span style="color:#8b5cf6">● EUR</span> · ${hUSD.length} günlük veri`;
  };

  function drawLineChart(container, series) {
    const W = 340,
      H = 180,
      pad = 28;
    const allVals = series.flatMap((s) => s.data.map((d) => d.val));
    const min = Math.min(...allVals),
      max = Math.max(...allVals),
      rng = max - min || 1;
    const allDates = [
      ...new Set(series.flatMap((s) => s.data.map((d) => d.date))),
    ].sort();
    const n = allDates.length;
    let paths = "";
    series.forEach((s) => {
      const pts = s.data
        .map((d) => {
          const x =
            pad + (allDates.indexOf(d.date) / (n - 1 || 1)) * (W - pad * 2);
          const y = H - pad - ((d.val - min) / rng) * (H - pad * 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");
      paths += `<polyline fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/>`;
      s.data.forEach((d) => {
        const x =
          pad + (allDates.indexOf(d.date) / (n - 1 || 1)) * (W - pad * 2);
        const y = H - pad - ((d.val - min) / rng) * (H - pad * 2);
        paths += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${s.color}"/>`;
      });
    });
    const yLabels = `<text x="4" y="${pad}" font-size="9" fill="var(--muted)">${max.toFixed(0)}</text><text x="4" y="${H - pad}" font-size="9" fill="var(--muted)">${min.toFixed(0)}</text>`;
    const xLabels = `<text x="${pad}" y="${H - 6}" font-size="9" fill="var(--muted)">${allDates[0].slice(5)}</text><text x="${W - pad}" y="${H - 6}" font-size="9" fill="var(--muted)" text-anchor="end">${allDates[n - 1].slice(5)}</text>`;
    container.innerHTML = `<svg class="timeline-svg" viewBox="0 0 ${W} ${H}">${yLabels}${paths}${xLabels}</svg>`;
  }

  function calcWalletBalances(wid) {
    const b = {};
    CUR.forEach((c) => (b[c] = 0));
    txs.forEach((tx) => {
      if (wid && tx.walletId !== wid) return;
      b[tx.cur] = (b[tx.cur] || 0) + (tx.type === "in" ? tx.amt : -tx.amt);
    });
    return b;
  }
  function totalOfBalances(b) {
    const r = Rates.get();
    let tt = 0;
    CUR.forEach((c) => {
      tt += (b[c] || 0) * r[c];
    });
    return tt;
  }
  function txTL(tx) {
    const r = tx.rate || Rates.get()[tx.cur] || 1;
    return tx.amt * r;
  }

  function render() {
    renderWalletChips();
    renderWalletSelectors();
    renderMainBalances();
    renderLastTx();
    renderTxList();
    renderStats();
    renderGoals();
    renderAlarms();
    renderRecurring();
    renderWalletsList();
    renderPaymentMethodsList();
    renderTagFilter();
    renderDebtsList();
    renderSubsList();
    renderBillsList();
  }

  function renderMainBalances() {
    const r = Rates.get(),
      sel = settings.selectedWalletId,
      b = calcWalletBalances(sel),
      tot = totalOfBalances(b);
    const w = sel ? wallets.find((x) => x.id === sel) : null;
    $("heroLabel").textContent = w
      ? `${WALLET_TYPES[w.type] || "📦"} ${w.name.toUpperCase()} · BAKİYE`
      : t("totalBalance");
    if (lastTotal === null) $("totalTL").textContent = fmt(tot) + " ₺";
    else if (Math.abs(tot - lastTotal) > 0.001)
      animateNumber($("totalTL"), lastTotal, tot);
    lastTotal = tot;
    const visibleCur = CUR.filter((c) => (b[c] || 0) !== 0);
    if (visibleCur.length === 0) {
      $("balances").innerHTML =
        `<div class="empty"><div class="empty-icon">💰</div><div class="empty-text">Henüz bakiye yok</div><div class="empty-hint">İşlem ekleyerek başla</div></div>`;
    } else {
      $("balances").innerHTML = visibleCur
        .map((c) => {
          const v = b[c] || 0;
          return `<div class="balance-row"><div class="bal-left"><div class="bal-ico bal-${c.toLowerCase()}-ico">${ICO[c]}</div><div><div class="cur-name">${LBL[c]}</div><div class="cur-sub">${SYM[c]}${fmt(v)} ≈ ${fmt(v * r[c])} ₺</div></div></div><div class="cur-val">${fmt(v)}</div></div>`;
        })
        .join("");
    }
  }

  function renderLastTx() {
    const el = $("lastTx");
    if (txs.length === 0) {
      el.innerHTML = `<div class="empty"><div class="empty-icon">📭</div><div class="empty-text">Henüz işlem yok</div><div class="empty-hint">Yukarıdan ilk işlemini ekle</div></div>`;
      return;
    }
    el.innerHTML = txs
      .slice(-3)
      .reverse()
      .map((tx) => txHTML(tx, true))
      .join("");
  }

  function txHTML(tx, act) {
    let inner;
    if (tx.type === "transfer") {
      const fromW = wallets.find((w) => w.id === tx.fromWalletId),
        toW = wallets.find((w) => w.id === tx.toWalletId);
      inner = `<div class="tx-left"><div class="tx-cur">↔ Transfer</div><div class="tx-type">${fromW ? WALLET_TYPES[fromW.type] + " " + esc(fromW.name) : "?"} → ${toW ? WALLET_TYPES[toW.type] + " " + esc(toW.name) : "?"}</div>${tx.note ? `<div class="tx-note">📝 ${esc(tx.note)}</div>` : ""}<div class="tx-type">${tx.date || "—"}</div></div><div class="tx-right"><div class="tx-amt-g">${fmt(tx.fromAmt)} ${SYM[tx.fromCur]}</div><div class="tx-transfer-arrow">→ ${fmt(tx.toAmt)} ${SYM[tx.toCur]}</div>${act ? `<div class="tx-actions"><button class="tx-act" data-del="${tx.id}">🗑️</button></div>` : ""}</div>`;
    } else {
      const sign = tx.type === "in" ? "+" : "−";
      const cls = tx.type === "in" ? "tx-amt-g" : "tx-amt-r";
      const r = Rates.get(),
        rv = tx.rate || r[tx.cur] || 1,
        tl = tx.amt * rv;
      const rs =
        tx.cur === "TRY"
          ? ""
          : `<div class="tx-rate">1${SYM[tx.cur]}=${rv.toFixed(2)}₺ → ${fmt(tl)}₺</div>`;
      const ns = tx.note ? `<div class="tx-note">📝 ${esc(tx.note)}</div>` : "";
      const w = wallets.find((x) => x.id === tx.walletId);
      const wstr = w
        ? `<span class="tx-cat">${WALLET_TYPES[w.type] || "📦"} ${esc(w.name)}</span>`
        : "";
      const pm = paymentMethods.find((x) => x.id === tx.paymentMethodId);
      const pms = pm
        ? `<span class="tx-cat">${pm.icon || "💳"} ${esc(pm.name)}</span>`
        : "";
      const tgs =
        tx.tags && tx.tags.length
          ? `<div class="tx-tags">${tx.tags.map((g) => `<span class="tag-chip">#${esc(g)}</span>`).join("")}</div>`
          : "";
      const acts = act
        ? `<div class="tx-actions"><button class="tx-act" data-edit="${tx.id}">✏️</button><button class="tx-act" data-del="${tx.id}">🗑️</button></div>`
        : "";
      inner = `<div class="tx-left"><div class="tx-cur">${LBL[tx.cur]} ${tx.cat ? `<span class="tx-cat">${CAT_ICONS[tx.cat] || ""} ${esc(tx.cat)}</span>` : ""} ${wstr} ${pms}</div><div class="tx-type">${tx.type === "in" ? "Gelir" : "Gider"} · ${tx.date || "—"}</div>${ns}${tgs}${rs}</div><div class="tx-right"><div class="${cls}">${sign}${fmt(tx.amt)} ${SYM[tx.cur]}</div>${acts}</div>`;
    }
    const swipeBg = act
      ? `<div class="tx-swipe-bg" data-swipe-del="${tx.id}" onclick="hapticDel('${tx.id}')">🗑️</div>`
      : "";
    return `<div class="tx-wrap">${swipeBg}<div class="tx" data-tx-id="${tx.id}">${inner}</div></div>`;
  }

  window.hapticDel = function (id) {
    const i = txs.findIndex((tx) => tx.id === id);
    if (i >= 0) {
      haptic(15);
      delTx(i);
    }
  };

  function renderTxList() {
    const q = ($("searchInput").value || "").toLowerCase().trim();
    const ft = $("filterType").value;
    const fw = $("filterWallet").value;
    const ftag = $("filterTag").value;
    const sb = $("sortBy").value;
    const fr = $("dateFrom").value;
    const to = $("dateTo").value;
    let l = txs.slice();
    if (ft) l = l.filter((tx) => tx.type === ft);
    if (fw)
      l = l.filter(
        (tx) =>
          tx.walletId === fw || tx.fromWalletId === fw || tx.toWalletId === fw,
      );
    if (ftag) l = l.filter((tx) => (tx.tags || []).includes(ftag));
    if (q)
      l = l.filter(
        (tx) =>
          (tx.cat || "").toLowerCase().includes(q) ||
          (tx.note || "").toLowerCase().includes(q) ||
          LBL[tx.cur].toLowerCase().includes(q) ||
          String(tx.amt).includes(q) ||
          (tx.date || "").includes(q) ||
          (tx.tags || []).some((g) => g.toLowerCase().includes(q)),
      );
    if (fr) l = l.filter((tx) => (tx.date || "") >= fr);
    if (to) l = l.filter((tx) => (tx.date || "") <= to);
    if (sb === "date_desc")
      l.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    else if (sb === "date_asc")
      l.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    else if (sb === "amt_desc") l.sort((a, b) => (b.amt || 0) - (a.amt || 0));
    else if (sb === "amt_asc") l.sort((a, b) => (a.amt || 0) - (b.amt || 0));
    const tot = l.length,
      sh = l.slice(0, pageSize),
      el = $("txList");
    el.innerHTML =
      sh.length === 0
        ? `<div class="empty"><div class="empty-icon">🔍</div><div class="empty-text">Sonuç bulunamadı</div></div>`
        : sh.map((tx) => txHTML(tx, true)).join("");
    $("loadMoreBtn").style.display = tot > pageSize ? "block" : "none";
    $("loadMoreBtn").textContent = `${t("loadMore")} (${sh.length}/${tot})`;
  }

  window.resetAndRender = function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      pageSize = 20;
      render();
    }, 300);
  };
  window.loadMore = function () {
    pageSize += 20;
    render();
  };

  document.addEventListener("click", (e) => {
    const eb = e.target.closest("[data-edit]");
    if (eb) {
      const i = txs.findIndex((tx) => tx.id === eb.dataset.edit);
      if (i >= 0) openEdit(i);
      return;
    }
    const db = e.target.closest("[data-del]");
    if (db) {
      const i = txs.findIndex((tx) => tx.id === db.dataset.del);
      if (i >= 0) delTx(i);
      return;
    }
    const ge = e.target.closest("[data-goal-edit]");
    if (ge) {
      openGoalEdit(parseInt(ge.dataset.goalEdit, 10));
      return;
    }
    const gd = e.target.closest("[data-goal-del]");
    if (gd) {
      delGoal(parseInt(gd.dataset.goalDel, 10));
      return;
    }
    const ae = e.target.closest("[data-alarm-del]");
    if (ae) {
      delAlarm(parseInt(ae.dataset.alarmDel, 10));
      return;
    }
    const rd = e.target.closest("[data-rec-del]");
    if (rd) {
      delRecurring(parseInt(rd.dataset.recDel, 10));
      return;
    }
    const we = e.target.closest("[data-wallet-edit]");
    if (we) {
      openWalletEdit(we.dataset.walletEdit);
      return;
    }
    const wd = e.target.closest("[data-wallet-del]");
    if (wd) {
      delWallet(wd.dataset.walletDel);
      return;
    }
    const pe = e.target.closest("[data-pm-del]");
    if (pe) {
      delPaymentMethod(pe.dataset.pmDel);
      return;
    }
    const de = e.target.closest("[data-debt-edit]");
    if (de) {
      openDebtEdit(de.dataset.debtEdit);
      return;
    }
    const dd = e.target.closest("[data-debt-del]");
    if (dd) {
      delDebt(dd.dataset.debtDel);
      return;
    }
    const dp = e.target.closest("[data-debt-paid]");
    if (dp) {
      toggleDebtPaid(dp.dataset.debtPaid);
      return;
    }
    const se = e.target.closest("[data-sub-edit]");
    if (se) {
      openSubEdit(se.dataset.subEdit);
      return;
    }
    const sd = e.target.closest("[data-sub-del]");
    if (sd) {
      delSub(sd.dataset.subDel);
      return;
    }
    const be = e.target.closest("[data-bill-edit]");
    if (be) {
      openBillEdit(be.dataset.billEdit);
      return;
    }
    const bd = e.target.closest("[data-bill-del]");
    if (bd) {
      delBill(bd.dataset.billDel);
      return;
    }
    const bp = e.target.closest("[data-bill-paid]");
    if (bp) {
      toggleBillPaid(bp.dataset.billPaid);
      return;
    }
  });

  function renderStats() {
    let ti = 0,
      to = 0;
    txs.forEach((tx) => {
      if (tx.type === "transfer") return;
      const tl = txTL(tx);
      if (tx.type === "in") ti += tl;
      else to += tl;
    });
    $("statIn").textContent = fmt(ti) + " ₺";
    $("statOut").textContent = fmt(to) + " ₺";
    renderChart();
    renderTimeline();
    renderBudgets();
    renderCatBreakdown();
  }

  function renderChart() {
    const el = $("chart"),
      r = Rates.get(),
      sel = settings.selectedWalletId;
    const b = calcWalletBalances(sel),
      tot = totalOfBalances(b);
    if (tot <= 0) {
      el.innerHTML = `<div class="empty"><div class="empty-icon">📊</div><div class="empty-text">Bakiye yok</div></div>`;
      return;
    }
    const rr = 60,
      cx = 80,
      cy = 80,
      C = 2 * Math.PI * rr;
    let off = 0,
      paths = "";
    CUR.forEach((c) => {
      const v = (b[c] || 0) * r[c];
      if (v <= 0) return;
      const len = C * (v / tot);
      paths += `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="none" stroke="${COL[c]}" stroke-width="24" stroke-dasharray="${len} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 ${cx} ${cy})"/>`;
      off += len;
    });
    let leg = '<div class="chart-legend">';
    CUR.forEach((c) => {
      const v = (b[c] || 0) * r[c];
      if (v <= 0) return;
      leg += `<div class="legend-item"><div class="legend-dot" style="background:${COL[c]}"></div>${LBL[c]} ${((v / tot) * 100).toFixed(1)}%</div>`;
    });
    leg += "</div>";
    el.innerHTML = `<svg class="chart-svg" viewBox="0 0 160 160">${paths}</svg>${leg}`;
  }

  function renderTimeline() {
    const el = $("timelineChart");
    const now = new Date();
    const days = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      days.push(d.toISOString().slice(0, 10));
    }
    const inMap = {},
      outMap = {};
    days.forEach((d) => {
      inMap[d] = 0;
      outMap[d] = 0;
    });
    txs.forEach((tx) => {
      if (tx.type === "transfer") return;
      const d = tx.date;
      if (!days.includes(d)) return;
      const tl = txTL(tx);
      if (tx.type === "in") inMap[d] += tl;
      else outMap[d] += tl;
    });
    if (
      Object.values(inMap).every((v) => v === 0) &&
      Object.values(outMap).every((v) => v === 0)
    ) {
      el.innerHTML = `<div class="empty"><div class="empty-icon">📈</div><div class="empty-text">Son 30 günde işlem yok</div></div>`;
      return;
    }
    const W = 340,
      H = 140,
      pad = 20;
    const allVals = [...Object.values(inMap), ...Object.values(outMap)];
    const max = Math.max(...allVals) || 1;
    const n = days.length;
    let paths = "";
    [
      ["in", inMap, "#10b981"],
      ["out", outMap, "#ef4444"],
    ].forEach(([k, m, c]) => {
      const pts = days
        .map((d, i) => {
          const x = pad + (i / (n - 1)) * (W - pad * 2);
          const y = H - pad - (m[d] / max) * (H - pad * 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");
      paths += `<polyline fill="none" stroke="${c}" stroke-width="2" points="${pts}"/>`;
    });
    el.innerHTML = `<svg class="timeline-svg" viewBox="0 0 ${W} ${H}">${paths}<text x="${pad}" y="${H - 4}" font-size="9" fill="var(--muted)">${days[0].slice(5)}</text><text x="${W - pad}" y="${H - 4}" font-size="9" fill="var(--muted)" text-anchor="end">${days[n - 1].slice(5)}</text><text x="4" y="${pad + 4}" font-size="9" fill="var(--muted)">${max.toFixed(0)}</text></svg><div class="timeline-legend"><span><span class="dot" style="background:#10b981"></span>Gelir</span><span><span class="dot" style="background:#ef4444"></span>Gider</span></div>`;
  }

  function renderBudgets() {
    const now = new Date();
    const mp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const yp = `${now.getFullYear()}`;
    const d = now.getDay() || 7;
    const ws = new Date(now);
    ws.setDate(now.getDate() - d + 1);
    const wss = ws.toISOString().slice(0, 10);
    let mu = 0,
      wu = 0,
      yu = 0;
    txs.forEach((tx) => {
      if (tx.type !== "out") return;
      const tl = txTL(tx),
        dt = tx.date || "";
      if (dt.startsWith(mp)) mu += tl;
      if (dt >= wss) wu += tl;
      if (dt.startsWith(yp)) yu += tl;
    });
    const sb = (u, l, fi, li) => {
      const f = $(fi),
        lb = $(li);
      lb.textContent = l > 0 ? `${fmt(u)} / ${fmt(l)} ₺` : `${fmt(u)} ₺`;
      if (l <= 0) {
        f.style.width = "0%";
        f.className = "budget-fill";
        return;
      }
      const p = Math.min(100, (u / l) * 100);
      f.style.width = p + "%";
      f.className =
        "budget-fill" + (p >= 100 ? " danger" : p >= 75 ? " warn" : "");
    };
    sb(mu, settings.budgetMonth, "budgetFillM", "budgetMonthLbl");
    sb(wu, settings.budgetWeek, "budgetFillW", "budgetWeekLbl");
    sb(yu, settings.budgetYear, "budgetFillY", "budgetYearLbl");
  }

  function renderCatBreakdown() {
    const m = {};
    txs.forEach((tx) => {
      if (tx.type === "transfer") return;
      const k = (tx.type === "in" ? "+ " : "− ") + (tx.cat || "Diğer");
      m[k] = (m[k] || 0) + txTL(tx);
    });
    const arr = Object.entries(m).sort((a, b) => b[1] - a[1]);
    const el = $("catBreakdown");
    el.innerHTML =
      arr.length === 0
        ? `<div class="empty"><div class="empty-icon">📋</div><div class="empty-text">İşlem yok</div></div>`
        : arr
            .map(
              ([k, v]) =>
                `<div class="info-row"><span>${esc(k)}</span><span>${fmt(v)} ₺</span></div>`,
            )
            .join("");
  }

  window.addTx = async function () {
    const btn = $("addBtn");
    if (btn.disabled) return;
    const cur = $("curSel").value;
    const amt = parseFloat($("amtIn").value);
    const cat = $("catSel").value;
    const date = $("dateIn").value || today();
    const note = $("noteIn").value.trim();
    const wid = $("walletSel").value;
    const pmid = $("payMethodSel").value;
    const tagsRaw = $("tagsIn").value.trim();
    const tags = tagsRaw
      ? tagsRaw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 5)
      : [];
    if (!amt || amt <= 0 || isNaN(amt)) {
      Notify.toast("Geçerli miktar gir", "error");
      return;
    }
    if (!wid) {
      Notify.toast("Cüzdan seç", "error");
      return;
    }
    btn.disabled = true;
    try {
      if (txType === "out") {
        const wb = calcWalletBalances(wid);
        const have = wb[cur] || 0;
        if (have < amt) {
          const rate = Rates.get()[cur] || 1;
          const diff = amt - have;
          const diffTL = diff * rate;
          const totalBalTL = totalOfBalances(wb);
          if (totalBalTL < diffTL) {
            Notify.toast(
              `Yetersiz bakiye! Toplam bakiyen ${fmt(totalBalTL)} ₺, ${fmt(amt * rate)} ₺ çıkarmak istiyorsun`,
              "error",
            );
            return;
          }
          const ok = await Notify.confirm(
            `${fmt(have)} ${SYM[cur]} bakiyen var. Fark ${fmt(diff)} ${SYM[cur]} eksiye düşecek. Toplam bakiye (diğer birimler dahil): ${fmt(totalBalTL)} ₺. Devam?`,
          );
          if (!ok) return;
        }
      }
      txs.push({
        id: uid(),
        cur,
        amt,
        type: txType,
        cat,
        date,
        note,
        walletId: wid,
        paymentMethodId: pmid,
        tags,
        rate: Rates.get()[cur],
        createdAt: new Date().toISOString(),
      });
      $("amtIn").value = "";
      $("noteIn").value = "";
      $("tagsIn").value = "";
      await saveUserData();
      render();
      Notify.toast("İşlem eklendi", "success");
    } finally {
      btn.disabled = false;
    }
  };

  window.doTransfer = function () {
    if (wallets.length < 2) {
      Notify.toast(
        "Transfer için en az 2 cüzdan gerekli. Hesabım → Cüzdanlar'dan ekle",
        "error",
      );
      return;
    }
    const fromW = $("trFromWallet").value;
    const toW = $("trToWallet").value;
    const fromC = $("trFromCur").value;
    const toC = $("trToCur").value;
    const fromA = parseFloat($("trFromAmt").value);
    const toA = parseFloat($("trToAmt").value);
    const note = $("trNote").value.trim();
    if (!fromW || !toW) {
      Notify.toast("Cüzdan seç", "error");
      return;
    }
    if (fromW === toW && fromC === toC) {
      Notify.toast("Aynı cüzdan ve birim", "error");
      return;
    }
    if (!fromA || fromA <= 0 || isNaN(fromA)) {
      Notify.toast("Geçerli miktar gir", "error");
      return;
    }
    const r = Rates.get();
    const finalToAmt = toA && toA > 0 ? toA : fromA * (r[fromC] / r[toC]);
    if (fromC === toC && (!toA || Math.abs(fromA - toA) > 0.01)) {
      Notify.toast("Aynı birimde miktarlar eşit olmalı", "error");
      return;
    }
    pendingTransfer = {
      fromWalletId: fromW,
      toWalletId: toW,
      fromCur: fromC,
      toCur: toC,
      fromAmt: fromA,
      toAmt: finalToAmt,
      note,
      date: today(),
    };
    const fw = wallets.find((w) => w.id === fromW),
      tw = wallets.find((w) => w.id === toW);
    const rateInfo =
      fromC !== toC
        ? `<div style="font-size:12px;color:var(--muted);margin-top:8px">Kur: 1 ${SYM[fromC]} = ${(r[fromC] / r[toC]).toFixed(4)} ${SYM[toC]}</div>`
        : "";
    $("transferSummary").innerHTML =
      `<b>${fmt(fromA)} ${SYM[fromC]}</b> → <b>${fmt(finalToAmt)} ${SYM[toC]}</b><br><span style="font-size:12px;color:var(--muted)">${WALLET_TYPES[fw.type]} ${esc(fw.name)} → ${WALLET_TYPES[tw.type]} ${esc(tw.name)}</span>${rateInfo}`;
    $("transferModal").classList.add("show");
  };
  window.closeTransferModal = function () {
    $("transferModal").classList.remove("show");
    pendingTransfer = null;
  };
  window.confirmTransfer = async function () {
    if (!pendingTransfer) return;
    const tr = pendingTransfer;
    tr.id = uid();
    tr.type = "transfer";
    tr.createdAt = new Date().toISOString();
    txs.push(tr);
    closeTransferModal();
    $("trFromAmt").value = "";
    $("trToAmt").value = "";
    $("trNote").value = "";
    await saveUserData();
    render();
    Notify.toast("Transfer tamamlandı", "success");
  };

  function delTx(idx) {
    Notify.confirm("Bu işlemi silmek istediğine emin misin?").then((ok) => {
      if (!ok) return;
      const rem = txs[idx];
      txs.splice(idx, 1);
      saveUserData();
      render();
      Notify.toast("İşlem silindi", "success", {
        action: {
          label: "Geri Al",
          onClick: () => {
            txs.splice(idx, 0, rem);
            saveUserData();
            render();
            Notify.toast("Geri alındı", "success");
          },
        },
      });
    });
  }

  function openEdit(idx) {
    editingIdx = idx;
    const tx = txs[idx];
    $("editCur").value = tx.cur;
    $("editAmt").value = tx.amt;
    $("editType").value = tx.type;
    fillEditCats();
    $("editCat").value = tx.cat || "Diğer";
    $("editWallet").value = tx.walletId || wallets[0]?.id;
    $("editPayMethod").value = tx.paymentMethodId || paymentMethods[0]?.id;
    $("editDate").value = tx.date || today();
    $("editNote").value = tx.note || "";
    $("editTags").value = (tx.tags || []).join(", ");
    $("editModal").classList.add("show");
  }
  window.fillEditCats = function () {
    const tx = $("editType").value;
    const c = tx === "in" ? CATS_IN : CATS_OUT;
    $("editCat").innerHTML = c.map((x) => `<option>${x}</option>`).join("");
  };
  window.closeEdit = function () {
    $("editModal").classList.remove("show");
    editingIdx = -1;
  };
  window.saveEdit = function () {
    if (editingIdx < 0) return;
    const tx = txs[editingIdx];
    const amt = parseFloat($("editAmt").value);
    if (!amt || amt <= 0 || isNaN(amt)) {
      Notify.toast("Geçerli miktar gir", "error");
      return;
    }
    tx.cur = $("editCur").value;
    tx.amt = amt;
    tx.type = $("editType").value;
    tx.cat = $("editCat").value;
    tx.walletId = $("editWallet").value;
    tx.paymentMethodId = $("editPayMethod").value;
    tx.date = $("editDate").value || today();
    tx.note = $("editNote").value.trim();
    tx.tags = $("editTags").value.trim()
      ? $("editTags")
          .value.split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 5)
      : [];
    tx.rate = Rates.get()[tx.cur];
    closeEdit();
    saveUserData();
    render();
    Notify.toast("Güncellendi", "success");
  };

  window.saveBudgets = function () {
    settings.budgetMonth = parseFloat($("budgetMonth").value) || 0;
    settings.budgetWeek = parseFloat($("budgetWeek").value) || 0;
    settings.budgetYear = parseFloat($("budgetYear").value) || 0;
    saveUserData();
    render();
  };

  let editingGoal = -1;
  function renderGoals() {
    const el = $("goalsList");
    if (goals.length === 0) {
      el.innerHTML = `<div class="empty"><div class="empty-text">Hedef yok</div></div>`;
      return;
    }
    const totalBal = totalOfBalances(calcWalletBalances(null));
    el.innerHTML = goals
      .map((g, i) => {
        const p = g.target > 0 ? Math.min(100, (totalBal / g.target) * 100) : 0;
        return `<div class="goal-item"><div class="goal-head"><span class="goal-name">${esc(g.name)}</span><span class="goal-vals">${fmt(totalBal)} / ${fmt(g.target)} ₺</span></div><div class="goal-progress"><div class="goal-fill" style="width:${p}%"></div></div><div class="goal-actions"><button class="goal-act" data-goal-edit="${i}">✏️ Düzenle</button><button class="goal-act" data-goal-del="${i}">🗑️ Sil</button></div></div>`;
      })
      .join("");
  }
  window.addGoal = function () {
    editingGoal = -1;
    $("goalName").value = "";
    $("goalTarget").value = "";
    $("goalModal").classList.add("show");
  };
  function openGoalEdit(i) {
    editingGoal = i;
    const g = goals[i];
    $("goalName").value = g.name;
    $("goalTarget").value = g.target;
    $("goalModal").classList.add("show");
  }
  window.closeGoal = function () {
    $("goalModal").classList.remove("show");
    editingGoal = -1;
  };
  window.saveGoal = function () {
    const n = $("goalName").value.trim();
    const tgt = parseFloat($("goalTarget").value);
    if (!n || !tgt || tgt <= 0) {
      Notify.toast("Ad ve tutar gerekli", "error");
      return;
    }
    const g = { name: n, target: tgt };
    if (editingGoal >= 0) goals[editingGoal] = g;
    else goals.push(g);
    closeGoal();
    saveUserData();
    render();
    Notify.toast("Hedef kaydedildi", "success");
  };
  function delGoal(i) {
    Notify.confirm("Hedefi sil?").then((ok) => {
      if (!ok) return;
      goals.splice(i, 1);
      saveUserData();
      render();
    });
  }

  function renderAlarms() {
    const el = $("alarmsList");
    if (alarms.length === 0) {
      el.innerHTML = `<div class="empty"><div class="empty-text">Alarm yok</div></div>`;
      return;
    }
    el.innerHTML = alarms
      .map(
        (a, i) =>
          `<div class="info-row"><span>${LBL[a.cur]} ${a.dir === "above" ? "≥" : "≤"} ${fmt(a.target)} ₺</span><button class="mini-btn" data-alarm-del="${i}">🗑️</button></div>`,
      )
      .join("");
  }
  window.addAlarm = function () {
    $("alarmCur").value = "USD";
    $("alarmTarget").value = "";
    $("alarmDir").value = "above";
    $("alarmModal").classList.add("show");
  };
  window.closeAlarm = function () {
    $("alarmModal").classList.remove("show");
  };
  window.saveAlarm = function () {
    const c = $("alarmCur").value;
    const tgt = parseFloat($("alarmTarget").value);
    const d = $("alarmDir").value;
    if (!tgt || tgt <= 0) {
      Notify.toast("Geçerli değer gir", "error");
      return;
    }
    alarms.push({ cur: c, target: tgt, dir: d, fired: false });
    closeAlarm();
    saveUserData();
    render();
    Notify.toast("Alarm eklendi", "success");
  };
  function delAlarm(i) {
    alarms.splice(i, 1);
    saveUserData();
    render();
  }
  function checkAlarms() {
    const r = Rates.get();
    let c = false;
    alarms.forEach((a) => {
      if (a.fired) return;
      const v = r[a.cur];
      const hit = a.dir === "above" ? v >= a.target : v <= a.target;
      if (hit) {
        a.fired = true;
        c = true;
        const msg = `${LBL[a.cur]} ${fmt(v)} ₺ oldu`;
        Notify.toast(msg, "warn");
        if (
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          try {
            new Notification("Cüzdanım - Kur Alarmı", { body: msg });
          } catch (e) {}
        }
      }
    });
    if (c) saveUserData();
  }

  function renderRecurring() {
    const el = $("recurringList");
    if (recurring.length === 0) {
      el.innerHTML = `<div class="empty"><div class="empty-text">Tekrarlayan yok</div></div>`;
      return;
    }
    el.innerHTML = recurring
      .map(
        (r, i) =>
          `<div class="info-row"><span>${LBL[r.cur]} ${r.type === "in" ? "+" : "−"}${fmt(r.amt)} · ayın ${r.day}'i · ${r.cat}</span><button class="mini-btn" data-rec-del="${i}">🗑️</button></div>`,
      )
      .join("");
  }
  window.addRecurring = function () {
    $("recCur").value = "TRY";
    $("recAmt").value = "";
    $("recType").value = "in";
    fillRecCats();
    $("recDay").value = "";
    $("recurringModal").classList.add("show");
  };
  window.fillRecCats = function () {
    const tx = $("recType").value;
    const c = tx === "in" ? CATS_IN : CATS_OUT;
    $("recCat").innerHTML = c.map((x) => `<option>${x}</option>`).join("");
  };
  window.closeRecurring = function () {
    $("recurringModal").classList.remove("show");
  };
  window.saveRecurring = function () {
    const c = $("recCur").value;
    const a = parseFloat($("recAmt").value);
    const tx = $("recType").value;
    const cat = $("recCat").value;
    const d = parseInt($("recDay").value, 10);
    if (!a || a <= 0) {
      Notify.toast("Miktar gir", "error");
      return;
    }
    if (!d || d < 1 || d > 28) {
      Notify.toast("Gün 1-28 arası olmalı", "error");
      return;
    }
    recurring.push({ cur: c, amt: a, type: tx, cat, day: d });
    closeRecurring();
    saveUserData();
    render();
    Notify.toast("Tekrarlayan eklendi", "success");
  };
  function delRecurring(i) {
    recurring.splice(i, 1);
    saveUserData();
    render();
  }
  window.applyRecurring = async function () {
    if (recurring.length === 0) {
      Notify.toast("Tekrarlayan yok", "error");
      return;
    }
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const dw = settings.selectedWalletId || wallets[0]?.id;
    const dpm = paymentMethods[0]?.id;
    let added = 0;
    recurring.forEach((r) => {
      const rid = r.cat + "_" + r.day + "_" + ym;
      if (txs.some((tx) => tx.recurringId === rid)) return;
      txs.push({
        id: uid(),
        cur: r.cur,
        amt: r.amt,
        type: r.type,
        cat: r.cat,
        date: `${ym}-${String(r.day).padStart(2, "0")}`,
        note: "Tekrarlayan",
        walletId: dw,
        paymentMethodId: dpm,
        tags: ["tekrarlayan"],
        rate: Rates.get()[r.cur],
        recurringId: rid,
        createdAt: new Date().toISOString(),
      });
      added++;
    });
    if (added === 0) {
      Notify.toast("Bu ay zaten uygulanmış", "info");
      return;
    }
    await saveUserData();
    render();
    haptic(10);
    Notify.toast(`${added} işlem eklendi`, "success");
  };

  function renderSubsList() {
    const el = $("subsList");
    if (subs.length === 0) {
      el.innerHTML = `<div class="empty"><div class="empty-text">Abonelik yok</div><div class="empty-hint">Netflix, Spotify gibi düzenli ödemeler</div></div>`;
      return;
    }
    const r = Rates.get();
    el.innerHTML = subs
      .map((s) => {
        const tl = s.amt * (r[s.cur] || 1);
        return `<div class="sub-item"><div class="sub-ico">${s.icon || "📺"}</div><div class="sub-info"><div class="sub-name">${esc(s.name)}</div><div class="sub-sub">Her ayın ${s.day}'i · ${fmt(tl)} ₺</div></div><div class="sub-amt">-${fmt(s.amt)} ${SYM[s.cur]}</div><div class="sub-actions"><button class="mini-btn" data-sub-edit="${s.id}">✏️</button><button class="mini-btn" data-sub-del="${s.id}">🗑️</button></div></div>`;
      })
      .join("");
  }
  window.addSub = function () {
    editingSubId = null;
    $("subModalTitle").textContent = "Abonelik Ekle";
    $("subName").value = "";
    $("subIcon").value = "📺";
    $("subAmt").value = "";
    $("subCur").value = "TRY";
    $("subDay").value = "";
    $("subModal").classList.add("show");
  };
  function openSubEdit(id) {
    const s = subs.find((x) => x.id === id);
    if (!s) return;
    editingSubId = id;
    $("subModalTitle").textContent = "Aboneliği Düzenle";
    $("subName").value = s.name;
    $("subIcon").value = s.icon || "📺";
    $("subAmt").value = s.amt;
    $("subCur").value = s.cur;
    $("subDay").value = s.day;
    $("subModal").classList.add("show");
  }
  window.closeSub = function () {
    $("subModal").classList.remove("show");
    editingSubId = null;
  };
  window.saveSub = async function () {
    const n = $("subName").value.trim();
    const i = $("subIcon").value.trim() || "📺";
    const a = parseFloat($("subAmt").value);
    const c = $("subCur").value;
    const d = parseInt($("subDay").value, 10);
    if (!n) {
      Notify.toast("Ad gir", "error");
      return;
    }
    if (!a || a <= 0) {
      Notify.toast("Tutar gir", "error");
      return;
    }
    if (!d || d < 1 || d > 28) {
      Notify.toast("Gün 1-28 arası olmalı", "error");
      return;
    }
    if (editingSubId) {
      const s = subs.find((x) => x.id === editingSubId);
      if (s) {
        s.name = n;
        s.icon = i;
        s.amt = a;
        s.cur = c;
        s.day = d;
      }
    } else {
      subs.push({
        id: uid(),
        name: n,
        icon: i,
        amt: a,
        cur: c,
        day: d,
        createdAt: new Date().toISOString(),
      });
    }
    closeSub();
    await saveUserData();
    render();
    Notify.toast(editingSubId ? "Güncellendi" : "Abonelik eklendi", "success");
  };
  async function delSub(id) {
    const ok = await Notify.confirm("Abonelik silinsin mi?");
    if (!ok) return;
    subs = subs.filter((s) => s.id !== id);
    await saveUserData();
    render();
  }

  function renderBillsList() {
    const el = $("billsList");
    if (bills.length === 0) {
      el.innerHTML = `<div class="empty"><div class="empty-text">Fatura yok</div><div class="empty-hint">Elektrik, su, internet gibi düzenli ödemeler</div></div>`;
      return;
    }
    const now = new Date();
    const todayDay = now.getDate();
    const r = Rates.get();
    el.innerHTML = bills
      .map((b) => {
        const tl = b.amt * (r[b.cur] || 1);
        const paidThisMonth =
          b.lastPaidMonth ===
          `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        let status = "upcoming",
          statusTxt = `Son gün: ${b.day}`;
        if (paidThisMonth) {
          status = "paid";
          statusTxt = "Bu ay ödendi ✓";
        } else if (b.day < todayDay) {
          status = "overdue";
          statusTxt = "Gecikmiş!";
        } else if (b.day === todayDay) {
          status = "due";
          statusTxt = "Bugün son gün!";
        } else if (b.day <= todayDay + 3) {
          status = "due";
          statusTxt = `${b.day - todayDay} gün kaldı`;
        }
        return `<div class="bill-item"><div class="bill-ico ${status}">${status === "paid" ? "✓" : status === "overdue" ? "⚠️" : status === "due" ? "⏰" : "🧾"}</div><div class="bill-info"><div class="bill-name">${esc(b.name)}</div><div class="bill-sub">${statusTxt} · ${fmt(tl)} ₺</div></div><div class="bill-amt">${fmt(b.amt)} ${SYM[b.cur]}</div><div class="bill-actions"><button class="mini-btn" data-bill-paid="${b.id}">${paidThisMonth ? "↺" : "✓"}</button><button class="mini-btn" data-bill-edit="${b.id}">✏️</button><button class="mini-btn" data-bill-del="${b.id}">🗑️</button></div></div>`;
      })
      .join("");
  }
  window.addBill = function () {
    editingBillId = null;
    $("billModalTitle").textContent = "Fatura Ekle";
    $("billName").value = "";
    $("billAmt").value = "";
    $("billCur").value = "TRY";
    $("billDay").value = "";
    $("billModal").classList.add("show");
  };
  function openBillEdit(id) {
    const b = bills.find((x) => x.id === id);
    if (!b) return;
    editingBillId = id;
    $("billModalTitle").textContent = "Faturayı Düzenle";
    $("billName").value = b.name;
    $("billAmt").value = b.amt;
    $("billCur").value = b.cur;
    $("billDay").value = b.day;
    $("billModal").classList.add("show");
  }
  window.closeBill = function () {
    $("billModal").classList.remove("show");
    editingBillId = null;
  };
  window.saveBill = async function () {
    const n = $("billName").value.trim();
    const a = parseFloat($("billAmt").value);
    const c = $("billCur").value;
    const d = parseInt($("billDay").value, 10);
    if (!n) {
      Notify.toast("Ad gir", "error");
      return;
    }
    if (!a || a <= 0) {
      Notify.toast("Tutar gir", "error");
      return;
    }
    if (!d || d < 1 || d > 28) {
      Notify.toast("Gün 1-28 arası olmalı", "error");
      return;
    }
    if (editingBillId) {
      const b = bills.find((x) => x.id === editingBillId);
      if (b) {
        b.name = n;
        b.amt = a;
        b.cur = c;
        b.day = d;
      }
    } else {
      bills.push({
        id: uid(),
        name: n,
        amt: a,
        cur: c,
        day: d,
        lastPaidMonth: null,
        createdAt: new Date().toISOString(),
      });
    }
    closeBill();
    await saveUserData();
    render();
    Notify.toast(editingBillId ? "Güncellendi" : "Fatura eklendi", "success");
  };
  async function delBill(id) {
    const ok = await Notify.confirm("Fatura silinsin mi?");
    if (!ok) return;
    bills = bills.filter((b) => b.id !== id);
    await saveUserData();
    render();
  }
  window.toggleBillPaid = async function (id) {
    const b = bills.find((x) => x.id === id);
    if (!b) return;
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    b.lastPaidMonth = b.lastPaidMonth === ym ? null : ym;
    await saveUserData();
    render();
    Notify.toast(
      b.lastPaidMonth ? "Ödendi işaretlendi" : "Geri alındı",
      "success",
    );
  };

  function checkBillsDue() {
    const now = new Date();
    const t2 = now.getDate();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const dueToday = bills.filter(
      (b) => b.day === t2 && b.lastPaidMonth !== ym,
    );
    if (dueToday.length > 0)
      Notify.toast(`⏰ Bugün ${dueToday.length} fatura son günü!`, "warn");
  }

  function renderWalletsList() {
    const el = $("walletsList");
    if (wallets.length === 0) {
      el.innerHTML = `<div class="empty"><div class="empty-text">Cüzdan yok</div></div>`;
      return;
    }
    el.innerHTML = wallets
      .map((w) => {
        const b = calcWalletBalances(w.id),
          tot = totalOfBalances(b);
        return `<div class="wallet-item"><div class="wallet-ico" style="background:${w.color}22;color:${w.color}">${WALLET_TYPES[w.type] || "📦"}</div><div class="wallet-info"><div class="wallet-name">${esc(w.name)}</div><div class="wallet-sub">${fmt(tot)} ₺ bakiye</div></div><div class="wallet-actions"><button class="mini-btn" data-wallet-edit="${w.id}">✏️</button><button class="mini-btn" data-wallet-del="${w.id}">🗑️</button></div></div>`;
      })
      .join("");
  }
  window.addWallet = function () {
    editingWalletId = null;
    $("walletModalTitle").textContent = "Cüzdan Ekle";
    $("walletName").value = "";
    $("walletType").value = "cash";
    $("walletColor").value = "#10b981";
    $("walletModal").classList.add("show");
  };
  function openWalletEdit(id) {
    const w = wallets.find((x) => x.id === id);
    if (!w) return;
    editingWalletId = id;
    $("walletModalTitle").textContent = "Cüzdanı Düzenle";
    $("walletName").value = w.name;
    $("walletType").value = w.type;
    $("walletColor").value = w.color;
    $("walletModal").classList.add("show");
  }
  window.closeWalletModal = function () {
    $("walletModal").classList.remove("show");
    editingWalletId = null;
  };
  window.saveWallet = async function () {
    const n = $("walletName").value.trim();
    if (!n) {
      Notify.toast("Ad gir", "error");
      return;
    }
    const t2 = $("walletType").value;
    const c = $("walletColor").value;
    if (editingWalletId) {
      const w = wallets.find((x) => x.id === editingWalletId);
      if (w) {
        w.name = n;
        w.type = t2;
        w.color = c;
      }
    } else {
      wallets.push({
        id: uid(),
        name: n,
        type: t2,
        color: c,
        createdAt: new Date().toISOString(),
      });
    }
    closeWalletModal();
    await saveUserData();
    render();
    Notify.toast(editingWalletId ? "Güncellendi" : "Cüzdan eklendi", "success");
  };
  async function delWallet(id) {
    if (wallets.length <= 1) {
      Notify.toast("En az 1 cüzdan olmalı", "error");
      return;
    }
    const hasTx = txs.some(
      (tx) =>
        tx.walletId === id || tx.fromWalletId === id || tx.toWalletId === id,
    );
    const ok = await Notify.confirm(
      hasTx
        ? "İçindeki işlemler varsayılan cüzdana taşınacak. Devam?"
        : "Cüzdanı sil?",
    );
    if (!ok) return;
    const fb = wallets.find((w) => w.id !== id);
    if (hasTx)
      txs.forEach((tx) => {
        if (tx.walletId === id) tx.walletId = fb.id;
        if (tx.fromWalletId === id) tx.fromWalletId = fb.id;
        if (tx.toWalletId === id) tx.toWalletId = fb.id;
      });
    wallets = wallets.filter((w) => w.id !== id);
    if (settings.selectedWalletId === id) settings.selectedWalletId = fb.id;
    await saveUserData();
    render();
    Notify.toast("Cüzdan silindi", "success");
  }

  function renderPaymentMethodsList() {
    const el = $("paymentMethodsList");
    if (paymentMethods.length === 0) {
      el.innerHTML = `<div class="empty"><div class="empty-text">Ödeme yöntemi yok</div></div>`;
      return;
    }
    el.innerHTML = paymentMethods
      .map(
        (pm) =>
          `<div class="info-row"><span>${pm.icon || "💳"} ${esc(pm.name)}</span><button class="mini-btn" data-pm-del="${pm.id}">🗑️</button></div>`,
      )
      .join("");
  }
  window.addPaymentMethod = function () {
    $("pmName").value = "";
    $("pmIcon").value = "💳";
    $("pmModal").classList.add("show");
  };
  window.closePmModal = function () {
    $("pmModal").classList.remove("show");
  };
  window.savePaymentMethod = async function () {
    const n = $("pmName").value.trim();
    const i = $("pmIcon").value.trim() || "💳";
    if (!n) {
      Notify.toast("Ad gir", "error");
      return;
    }
    paymentMethods.push({ id: uid(), name: n, icon: i });
    closePmModal();
    await saveUserData();
    render();
    Notify.toast("Ödeme yöntemi eklendi", "success");
  };
  async function delPaymentMethod(id) {
    const h = txs.some((tx) => tx.paymentMethodId === id);
    if (h) {
      Notify.toast("Bu yöntemi kullanan işlemler var", "error");
      return;
    }
    paymentMethods = paymentMethods.filter((p) => p.id !== id);
    await saveUserData();
    render();
  }

  function renderDebtsList() {
    const el = $("debtsList");
    if (debts.length === 0) {
      el.innerHTML = `<div class="empty"><div class="empty-text">Borç/alacak yok</div></div>`;
      return;
    }
    const r = Rates.get();
    el.innerHTML = debts
      .map((d) => {
        const unpaid = d.dir === "lend" && !d.paid ? "Alacak" : "Borç";
        const cls = d.dir === "lend" ? "debt-lend" : "debt-borrow";
        const amtCls = d.dir === "lend" ? "pos" : "neg";
        const sign = d.dir === "lend" ? "+" : "−";
        const tl = d.amt * (r[d.cur] || 1);
        const paidStr = d.paid ? " ✅ Ödendi" : "";
        return `<div class="debt-item"><div class="debt-ico ${cls}">${d.dir === "lend" ? "💰" : "💸"}</div><div class="debt-info"><div class="debt-who">${esc(d.who)}${paidStr}</div><div class="debt-sub">${unpaid} · ${d.date || "—"}${d.note ? " · " + esc(d.note) : ""}</div></div><div class="debt-amt ${amtCls}">${sign}${fmt(d.amt)} ${SYM[d.cur]}<br><span style="font-size:10px;color:var(--muted);font-weight:400">${fmt(tl)} ₺</span></div><div class="debt-actions"><button class="mini-btn" data-debt-paid="${d.id}">${d.paid ? "↺" : "✓"}</button><button class="mini-btn" data-debt-edit="${d.id}">✏️</button><button class="mini-btn" data-debt-del="${d.id}">🗑️</button></div></div>`;
      })
      .join("");
  }
  window.addDebt = function () {
    editingDebtId = null;
    $("debtModalTitle").textContent = "Borç/Alacak Ekle";
    $("debtWho").value = "";
    $("debtDir").value = "lend";
    $("debtAmt").value = "";
    $("debtCur").value = "TRY";
    $("debtDate").value = today();
    $("debtNote").value = "";
    $("debtModal").classList.add("show");
  };
  function openDebtEdit(id) {
    const d = debts.find((x) => x.id === id);
    if (!d) return;
    editingDebtId = id;
    $("debtModalTitle").textContent = "Borç/Alacak Düzenle";
    $("debtWho").value = d.who;
    $("debtDir").value = d.dir;
    $("debtAmt").value = d.amt;
    $("debtCur").value = d.cur;
    $("debtDate").value = d.date || today();
    $("debtNote").value = d.note || "";
    $("debtModal").classList.add("show");
  }
  window.closeDebt = function () {
    $("debtModal").classList.remove("show");
    editingDebtId = null;
  };
  window.saveDebt = async function () {
    const who = $("debtWho").value.trim();
    const dir = $("debtDir").value;
    const amt = parseFloat($("debtAmt").value);
    const cur = $("debtCur").value;
    const date = $("debtDate").value || today();
    const note = $("debtNote").value.trim();
    if (!who) {
      Notify.toast("Kim bilgisi gir", "error");
      return;
    }
    if (!amt || amt <= 0) {
      Notify.toast("Geçerli tutar gir", "error");
      return;
    }
    if (editingDebtId) {
      const d = debts.find((x) => x.id === editingDebtId);
      if (d) {
        d.who = who;
        d.dir = dir;
        d.amt = amt;
        d.cur = cur;
        d.date = date;
        d.note = note;
      }
    } else {
      debts.push({
        id: uid(),
        who,
        dir,
        amt,
        cur,
        date,
        note,
        paid: false,
        createdAt: new Date().toISOString(),
      });
    }
    closeDebt();
    await saveUserData();
    render();
    Notify.toast(editingDebtId ? "Güncellendi" : "Eklendi", "success");
  };
  async function delDebt(id) {
    const ok = await Notify.confirm("Silinsin mi?");
    if (!ok) return;
    debts = debts.filter((d) => d.id !== id);
    await saveUserData();
    render();
  }
  window.toggleDebtPaid = async function (id) {
    const d = debts.find((x) => x.id === id);
    if (!d) return;
    d.paid = !d.paid;
    await saveUserData();
    render();
    Notify.toast(
      d.paid ? "Ödendi olarak işaretlendi" : "Geri alındı",
      "success",
    );
  };

  function renderTagFilter() {
    const all = new Set();
    txs.forEach((tx) => (tx.tags || []).forEach((g) => all.add(g)));
    const sel = $("filterTag"),
      cur = sel.value;
    sel.innerHTML =
      '<option value="">' +
      t("allTags") +
      "</option>" +
      Array.from(all)
        .sort()
        .map((g) => `<option value="${esc(g)}">#${esc(g)}</option>`)
        .join("");
    if (cur && all.has(cur)) sel.value = cur;
  }

  window.askNotifications = async function () {
    if (typeof Notification === "undefined") {
      Notify.toast("Desteklenmiyor", "error");
      return;
    }
    if (Notification.permission === "granted") {
      Notify.toast("Zaten açık", "info");
      return;
    }
    const p = await Notification.requestPermission();
    $("notifyBtn").textContent = p === "granted" ? "✓ Açık" : "İzin Ver";
    Notify.toast(
      p === "granted" ? "Bildirimler açık" : "İzin verilmedi",
      p === "granted" ? "success" : "error",
    );
  };

  window.exportJSON = function () {
    const d = {
      wallets,
      paymentMethods,
      txs,
      settings,
      goals,
      alarms,
      recurring,
      debts,
      subs,
      bills,
      exportedAt: new Date().toISOString(),
      user: { email: user.email, name: user.name },
    };
    const b = new Blob([JSON.stringify(d, null, 2)], {
      type: "application/json",
    });
    const u = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = u;
    a.download = "cuzdanim-" + today() + ".json";
    a.click();
    URL.revokeObjectURL(u);
    Notify.toast("Yedek indirildi", "success");
  };
  window.exportCSV = function () {
    const h = [
      "id",
      "cur",
      "type",
      "amt",
      "cat",
      "date",
      "note",
      "rate",
      "wallet",
      "paymentMethod",
      "tags",
    ];
    const rows = txs.map((tx) => {
      const w = wallets.find((x) => x.id === tx.walletId);
      const pm = paymentMethods.find((x) => x.id === tx.paymentMethodId);
      return [
        tx.id,
        tx.cur,
        tx.type,
        tx.amt || 0,
        tx.cat || "",
        tx.date || "",
        (tx.note || "").replace(/,/g, " "),
        tx.rate || "",
        (w?.name || "").replace(/,/g, " "),
        (pm?.name || "").replace(/,/g, " "),
        (tx.tags || []).join(";"),
      ];
    });
    const csv = [h, ...rows].map((r) => r.join(",")).join("\n");
    const b = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const u = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = u;
    a.download = "cuzdanim-" + today() + ".csv";
    a.click();
    URL.revokeObjectURL(u);
    Notify.toast("CSV indirildi", "success");
  };
  window.handleImport = function (e) {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = async (ev) => {
      try {
        const d = JSON.parse(ev.target.result);
        if (!d || !Array.isArray(d.txs)) {
          Notify.toast("Geçersiz dosya", "error");
          return;
        }
        const mode = await Notify.choose("Nasıl yüklensin?", [
          { label: "Birleştir", value: "merge" },
          { label: "Üzerine yaz", value: "overwrite" },
        ]);
        if (!mode) return;
        if (mode === "overwrite") {
          txs = d.txs;
          goals = d.goals || [];
          alarms = d.alarms || [];
          recurring = d.recurring || [];
          debts = d.debts || [];
          subs = d.subs || [];
          bills = d.bills || [];
          settings = Object.assign(settings, d.settings || {});
          if (d.wallets) wallets = d.wallets;
          if (d.paymentMethods) paymentMethods = d.paymentMethods;
        } else {
          const ids = new Set(txs.map((tx) => tx.id));
          d.txs.forEach((tx) => {
            if (!ids.has(tx.id)) txs.push(tx);
          });
          (d.goals || []).forEach((g) => goals.push(g));
          (d.alarms || []).forEach((a) => alarms.push(a));
          (d.recurring || []).forEach((rr) => recurring.push(rr));
          (d.debts || []).forEach((dd) => debts.push(dd));
          (d.subs || []).forEach((ss) => subs.push(ss));
          (d.bills || []).forEach((bb) => bills.push(bb));
          if (d.wallets) {
            const wids = new Set(wallets.map((w) => w.id));
            d.wallets.forEach((w) => {
              if (!wids.has(w.id)) wallets.push(w);
            });
          }
          if (d.paymentMethods) {
            const pids = new Set(paymentMethods.map((p) => p.id));
            d.paymentMethods.forEach((p) => {
              if (!pids.has(p.id)) paymentMethods.push(p);
            });
          }
        }
        await saveUserData();
        await migrateIfNeeded();
        render();
        Notify.toast("Yedek yüklendi", "success");
      } catch (err) {
        Notify.toast("Dosya okunamadı: " + err.message, "error");
      }
    };
    r.readAsText(f);
    e.target.value = "";
  };

  window.printReport = function () {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const monthTxs = txs.filter((tx) => (tx.date || "").startsWith(ym));
    let totalIn = 0,
      totalOut = 0;
    const catMap = {};
    monthTxs.forEach((tx) => {
      if (tx.type === "transfer") return;
      const tl = txTL(tx);
      if (tx.type === "in") totalIn += tl;
      else {
        totalOut += tl;
        const k = tx.cat || "Diğer";
        catMap[k] = (catMap[k] || 0) + tl;
      }
    });
    const bal = calcWalletBalances(null);
    const totalBal = totalOfBalances(bal);
    const monthNames = [
      "Ocak",
      "Şubat",
      "Mart",
      "Nisan",
      "Mayıs",
      "Haziran",
      "Temmuz",
      "Ağustos",
      "Eylül",
      "Ekim",
      "Kasım",
      "Aralık",
    ];
    const monthName = monthNames[now.getMonth()];
    const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="UTF-8"><title>Cüzdanım Raporu - ${monthName} ${now.getFullYear()}</title><style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1a1a2e;background:#fff;padding:32px;max-width:800px;margin:0 auto}
h1{font-size:24px;margin-bottom:8px;color:#6366f1}
h2{font-size:16px;margin:24px 0 12px;color:#4a4a5e;border-bottom:2px solid #e0e0ea;padding-bottom:4px}
.sub{color:#6a6a80;font-size:13px;margin-bottom:24px}
.summary{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:24px}
.box{background:#f4f4f8;border-radius:12px;padding:16px;text-align:center}
.box-label{font-size:11px;color:#6a6a80;text-transform:uppercase;margin-bottom:6px}
.box-val{font-size:20px;font-weight:700}
.green{color:#10b981}.red{color:#ef4444}.blue{color:#6366f1}
table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px}
th{background:#f4f4f8;padding:10px;text-align:left;font-weight:600;color:#4a4a5e}
td{padding:10px;border-bottom:1px solid #e0e0ea}
.amt-in{color:#10b981;font-weight:600;text-align:right}
.amt-out{color:#ef4444;font-weight:600;text-align:right}
.bar-row{display:flex;align-items:center;margin-bottom:8px;font-size:13px}
.bar-lbl{width:130px;flex-shrink:0}
.bar-track{flex:1;height:16px;background:#f4f4f8;border-radius:8px;overflow:hidden;margin:0 8px}
.bar-fill{height:100%;background:linear-gradient(90deg,#6366f1,#8b5cf6);border-radius:8px}
.bar-val{width:90px;text-align:right;color:#6a6a80}
.footer{margin-top:32px;text-align:center;font-size:11px;color:#9a9ab0}
@media print{body{padding:16px}.no-print{display:none}}
.print-btn{position:fixed;top:20px;right:20px;background:#6366f1;color:#fff;border:none;padding:12px 20px;border-radius:10px;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 4px 12px rgba(99,102,241,.4)}
</style></head><body>
<button class="print-btn no-print" onclick="window.print()">🖨️ Yazdır / PDF Kaydet</button>
<h1>💰 Cüzdanım — Aylık Rapor</h1>
<div class="sub">${monthName} ${now.getFullYear()} · ${user.name || "Kullanıcı"} (${user.email})</div>
<div class="summary">
<div class="box"><div class="box-label">Toplam Bakiye</div><div class="box-val blue">${fmt(totalBal)} ₺</div></div>
<div class="box"><div class="box-label">Bu Ay Gelir</div><div class="box-val green">+${fmt(totalIn)} ₺</div></div>
<div class="box"><div class="box-label">Bu Ay Gider</div><div class="box-val red">−${fmt(totalOut)} ₺</div></div>
</div>
<h2>Kategori Dağılımı (Gider)</h2>
${
  Object.entries(catMap)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => {
      const pct = totalOut > 0 ? (v / totalOut) * 100 : 0;
      return `<div class="bar-row"><div class="bar-lbl">${esc(k)}</div><div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div><div class="bar-val">${fmt(v)} ₺ (${pct.toFixed(0)}%)</div></div>`;
    })
    .join("") || '<div class="sub">Gider yok</div>'
}
<h2>Bu Ayın İşlemleri (${monthTxs.length})</h2>
${
  monthTxs.length === 0
    ? '<div class="sub">İşlem yok</div>'
    : `<table><thead><tr><th>Tarih</th><th>Kategori</th><th>Açıklama</th><th style="text-align:right">Tutar</th></tr></thead><tbody>${monthTxs
        .slice()
        .reverse()
        .map((tx) => {
          const sign = tx.type === "in" ? "+" : "−";
          const cls = tx.type === "in" ? "amt-in" : "amt-out";
          const note = tx.note
            ? esc(tx.note)
            : tx.type === "transfer"
              ? "Transfer"
              : "—";
          return `<tr><td>${tx.date || "—"}</td><td>${esc(tx.cat || "Diğer")}</td><td>${note}</td><td class="${cls}">${sign}${fmt(tx.amt || tx.fromAmt || 0)} ${SYM[tx.cur]}</td></tr>`;
        })
        .join("")}</tbody></table>`
}
<h2>Cüzdan Bakiyeleri</h2>
<table><thead><tr><th>Cüzdan</th><th>Tür</th><th style="text-align:right">Bakiye (₺)</th></tr></thead><tbody>${wallets
      .map((w) => {
        const b = calcWalletBalances(w.id);
        const tot = totalOfBalances(b);
        return `<tr><td>${esc(w.name)}</td><td>${WALLET_TYPES[w.type] || "📦"}</td><td style="text-align:right">${fmt(tot)} ₺</td></tr>`;
      })
      .join("")}</tbody></table>
<div class="footer">Bu rapor ${new Date().toLocaleString("tr-TR")} tarihinde Cüzdanım uygulamasından oluşturuldu.</div>
</body></html>`;
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(html);
      w.document.close();
    } else Notify.toast("Popup engellendi, izin ver", "error");
  };

  function haptic(ms = 10) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch (e) {}
  }

  function setupSwipeToDelete() {
    let activeWrap = null,
      startX = 0,
      startY = 0,
      currentX = 0,
      isDragging = false;
    const SWIPE_THRESHOLD = 80;
    document.addEventListener(
      "touchstart",
      (e) => {
        const wrap = e.target.closest(".tx-wrap");
        if (!wrap) {
          if (activeWrap) {
            closeSwipe(activeWrap);
            activeWrap = null;
          }
          return;
        }
        if (activeWrap && activeWrap !== wrap) {
          closeSwipe(activeWrap);
          activeWrap = null;
        }
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        currentX = 0;
        isDragging = false;
        wrap._txEl = wrap.querySelector(".tx");
      },
      { passive: true },
    );
    document.addEventListener(
      "touchmove",
      (e) => {
        const wrap = e.target.closest(".tx-wrap");
        if (!wrap || !wrap._txEl) return;
        const touch = e.touches[0];
        const dx = touch.clientX - startX,
          dy = touch.clientY - startY;
        if (!isDragging && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10)
          isDragging = true;
        if (isDragging) {
          e.preventDefault();
          const offset = Math.max(-SWIPE_THRESHOLD, Math.min(0, dx));
          wrap._txEl.style.transition = "none";
          wrap._txEl.style.transform = `translateX(${offset}px)`;
          currentX = offset;
        }
      },
      { passive: false },
    );
    document.addEventListener(
      "touchend",
      (e) => {
        const wrap = e.target.closest(".tx-wrap");
        if (!wrap || !wrap._txEl || !isDragging) return;
        if (currentX < -SWIPE_THRESHOLD / 2) {
          wrap._txEl.style.transition = "transform .2s";
          wrap._txEl.style.transform = `translateX(-${SWIPE_THRESHOLD}px)`;
          activeWrap = wrap;
        } else {
          closeSwipe(wrap);
        }
        isDragging = false;
        currentX = 0;
      },
      { passive: true },
    );
    function closeSwipe(wrap) {
      if (!wrap || !wrap._txEl) return;
      wrap._txEl.style.transition = "transform .2s";
      wrap._txEl.style.transform = "translateX(0)";
    }
    document.addEventListener(
      "touchstart",
      (e) => {
        if (activeWrap && !e.target.closest(".tx-wrap")) {
          closeSwipe(activeWrap);
          activeWrap = null;
        }
      },
      { passive: true },
    );
  }

  function setupPullToRefresh() {
    let startY = 0,
      pulling = false,
      distance = 0;
    const MAX_PULL = 120,
      THRESHOLD = 80;
    const ptr = $("ptr"),
      ptrText = $("ptrText");
    document.addEventListener(
      "touchstart",
      (e) => {
        if (window.scrollY > 0) return;
        const page = document.querySelector(".page.active");
        if (!page) return;
        startY = e.touches[0].clientY;
        pulling = true;
        distance = 0;
      },
      { passive: true },
    );
    document.addEventListener(
      "touchmove",
      (e) => {
        if (!pulling) return;
        const dy = e.touches[0].clientY - startY;
        if (dy <= 0) {
          if (ptr.classList.contains("show"))
            ptr.classList.remove("show", "spin");
          return;
        }
        distance = Math.min(MAX_PULL, dy);
        const h = Math.min(MAX_PULL * 0.4, distance * 0.4);
        if (ptr) {
          ptr.style.height = h + "px";
          ptr.classList.add("show");
          if (distance >= THRESHOLD) {
            ptr.classList.add("spin");
            if (ptrText)
              ptrText.textContent = t("refreshing") || "Bırak ve yenile";
          } else {
            ptr.classList.remove("spin");
            if (ptrText) ptrText.textContent = t("pullDown") || "Aşağı çek";
          }
        }
      },
      { passive: true },
    );
    document.addEventListener(
      "touchend",
      (e) => {
        if (!pulling) return;
        const shouldRefresh = distance >= THRESHOLD;
        if (ptr) {
          ptr.classList.remove("spin");
          if (ptrText)
            ptrText.textContent = t("refreshing") || "Yenileniyor...";
          if (shouldRefresh) {
            ptr.classList.add("spin");
            ptr.style.height = "48px";
            setTimeout(async () => {
              try {
                await fetchRates(true);
              } catch (e) {}
              setTimeout(() => {
                if (ptr) {
                  ptr.style.height = "";
                  ptr.classList.remove("show", "spin");
                }
              }, 300);
            }, 600);
          } else {
            ptr.style.height = "";
            ptr.classList.remove("show");
          }
        }
        pulling = false;
        distance = 0;
      },
      { passive: true },
    );
  }

  function showSkeleton() {
    const el = $("page-anasayfa");
    if (!el) return;
    el.style.opacity = "0.3";
    el.style.transition = "opacity 0.2s";
    setTimeout(() => {
      el.style.opacity = "1";
    }, 350);
  }

  function setupKeyboard() {
    document.addEventListener("keydown", (e) => {
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.tagName === "SELECT"
      )
        return;
      if (e.key === "1" && user) nav("anasayfa");
      else if (e.key === "2" && user) nav("gecmis");
      else if (e.key === "3" && user) nav("hareketler");
      else if (e.key === "4" && user) nav("hesabim");
    });
  }

  function setupGestures() {
    setupSwipeToDelete();
    setupPullToRefresh();
  }

  window.replayOnboarding = function () {
    if (typeof Onboarding === "undefined") return;
    Onboarding.start(async (completed) => {
      settings.onboardingDone = true;
      await saveUserData();
    });
  };

  init();
})();
