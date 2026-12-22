(function () {
    const CUR = ['TRY', 'USD', 'EUR', 'GBP', 'GOLD', 'SILVER'];
    const LBL = { TRY: 'Türk Lirası', USD: 'Amerikan Doları', EUR: 'Euro', GBP: 'İngiliz Sterlini', GOLD: 'Altın', SILVER: 'Gümüş' };
    const SYM = { TRY: '₺', USD: '$', EUR: '€', GBP: '£', GOLD: 'Au', SILVER: 'Ag' };
    const ICO = { TRY: '₺', USD: '$', EUR: '€', GBP: '£', GOLD: 'A', SILVER: 'G' };
    const COL = { TRY: '#10b981', USD: '#3b82f6', EUR: '#8b5cf6', GBP: '#ec4899', GOLD: '#f59e0b', SILVER: '#94a3b8' };
    const CATS_IN = ['Maaş', 'Ek Gelir', 'Faiz', 'Hediye', 'Diğer'];
    const CATS_OUT = ['Market', 'Kira', 'Fatura', 'Ulaşım', 'Eğlence', 'Sağlık', 'Eğitim', 'Yemek', 'Diğer'];
    const WALLET_TYPES = { cash: '💵', bank: '🏦', credit: '💳', savings: '🏆', other: '📦' };
    const TITLES = { anasayfa: 'Ana Sayfa', gecmis: 'Geçmiş', hareketler: 'Hareketlerim', hesabim: 'Hesabım' };
    const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
    const RATE_CACHE_KEY = 'cuzdanim_rates_cache';
    const RATE_CACHE_TTL = 10 * 60 * 1000;

    let user = null;
    let wallets = [];
    let paymentMethods = [];
    let txs = [];
    let settings = { theme: 'dark', budgetMonth: 0, budgetWeek: 0, budgetYear: 0, themeUserSet: false, selectedWalletId: null };
    let goals = [], alarms = [], recurring = [];
    let loginMode = 'login', txType = 'in', editingIdx = -1, pageSize = 20, uidCounter = 0;
    let resetEmailCache = '';
    let editingWalletId = null;
    let lastTotal = null;
    let searchTimer = null;

    const $ = id => document.getElementById(id);
    const fmt = n => (Number(n) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const uid = () => Date.now().toString(36) + '_' + (++uidCounter).toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const today = () => new Date().toISOString().slice(0, 10);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ============ SESSION ============
    function getSession() {
        try {
            let raw = localStorage.getItem('cuzdanim_session');
            let from = 'local';
            if (!raw) { raw = sessionStorage.getItem('cuzdanim_session'); from = 'session'; }
            if (!raw) return null;
            const s = JSON.parse(raw);
            if (from === 'local' && s.exp && s.exp < Date.now()) { localStorage.removeItem('cuzdanim_session'); return null; }
            return s;
        } catch (e) { return null; }
    }
    function setSession(u, remember) {
        try {
            localStorage.removeItem('cuzdanim_session'); sessionStorage.removeItem('cuzdanim_session');
            const s = { user: u, exp: remember ? Date.now() + SESSION_TTL : null };
            if (remember) localStorage.setItem('cuzdanim_session', JSON.stringify(s));
            else sessionStorage.setItem('cuzdanim_session', JSON.stringify(s));
        } catch (e) { }
    }
    function clearSession() {
        try { localStorage.removeItem('cuzdanim_session'); sessionStorage.removeItem('cuzdanim_session'); } catch (e) { }
    }

    // ============ NUMBER ANIMATION ============
    function animateNumber(el, from, to, suffix = ' ₺', duration = 400) {
        if (!el) return;
        const start = Date.now();
        function step() {
            const t = Math.min(1, (Date.now() - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            el.textContent = fmt(from + (to - from) * eased) + suffix;
            if (t < 1) requestAnimationFrame(step);
        }
        step();
    }

    // ============ INIT ============
    async function init() {
        await DB.open();
        await Rates.load();
        const sess = getSession();
        if (sess && sess.user) { user = sess.user; await enterApp(); }
        else { showLogin(); }

        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal.show').forEach(m => { if (m.id) m.classList.remove('show'); });
            }
        });
        document.addEventListener('click', e => {
            if (e.target.classList && e.target.classList.contains('modal') && e.target.id) {
                e.target.classList.remove('show');
            }
        });

        if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
            try { await navigator.serviceWorker.register('sw.js'); } catch (e) { }
        }
    }

    function showLogin() {
        $('loginScreen').style.display = 'flex';
        $('app').style.display = 'none';
        $('loginPassword').value = '';
        $('loginPassword2').value = '';
    }

    async function enterApp() {
        Store.setUser(user.email);
        await loadUserData();
        await migrateIfNeeded();

        $('loginScreen').style.display = 'none';
        $('app').style.display = 'block';

        if (!settings.themeUserSet) {
            settings.theme = (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
        }
        applyTheme();

        renderUser();
        $('dateIn').value = today();
        $('budgetMonth').value = settings.budgetMonth || '';
        $('budgetWeek').value = settings.budgetWeek || '';
        $('budgetYear').value = settings.budgetYear || '';
        $('notifyBtn').textContent = (typeof Notification !== 'undefined' && Notification.permission === 'granted') ? '✓ Açık' : 'İzin Ver';
        fillCats();
        setTxType('in');
        renderWalletSelectors();
        lastTotal = null;
        render();
        fetchRates();
    }

    async function loadUserData() {
        wallets = (await Store.get('wallets')) || [];
        paymentMethods = (await Store.get('paymentMethods')) || [];
        txs = (await Store.get('txs')) || [];
        settings = Object.assign({ theme: 'dark', budgetMonth: 0, budgetWeek: 0, budgetYear: 0, themeUserSet: false, selectedWalletId: null }, (await Store.get('settings')) || {});
        goals = (await Store.get('goals')) || [];
        alarms = (await Store.get('alarms')) || [];
        recurring = (await Store.get('recurring')) || [];
    }

    async function saveUserData() {
        await Promise.all([
            Store.set('wallets', wallets), Store.set('paymentMethods', paymentMethods),
            Store.set('txs', txs), Store.set('settings', settings),
            Store.set('goals', goals), Store.set('alarms', alarms), Store.set('recurring', recurring)
        ]);
    }

    // ============ MIGRATION (tek seferlik) ============
    async function migrateIfNeeded() {
        // Default wallet & pm yoksa oluştur
        if (wallets.length === 0) {
            wallets.push({
                id: uid(), name: 'Genel', type: 'cash', color: '#10b981', createdAt: new Date().toISOString()
            });
        }
        if (paymentMethods.length === 0) {
            paymentMethods.push({ id: uid(), name: 'Nakit', icon: '💵' });
            paymentMethods.push({ id: uid(), name: 'Kart', icon: '💳' });
        }

        // Eski tx'leri default wallet'a taşı
        const defaultWalletId = wallets[0].id;
        const defaultPmId = paymentMethods[0].id;
        let migrated = false;
        txs.forEach(t => {
            if (!t.walletId) { t.walletId = defaultWalletId; migrated = true; }
            if (t.paymentMethodId === undefined) { t.paymentMethodId = defaultPmId; migrated = true; }
            if (!Array.isArray(t.tags)) { t.tags = []; }
        });
        // selectedWalletId yoksa ilkini seç
        if (!settings.selectedWalletId || !wallets.find(w => w.id === settings.selectedWalletId)) {
            settings.selectedWalletId = defaultWalletId;
        }
        if (migrated) await saveUserData();
    }

    // ============ LOGIN UI ============
    window.switchTab = function (mode) {
        loginMode = mode;
        $('tabLogin').classList.toggle('active', mode === 'login');
        $('tabRegister').classList.toggle('active', mode === 'register');
        $('loginPassword2').classList.toggle('hidden', mode === 'login');
        $('registerExtra').classList.toggle('hidden', mode === 'login');
        $('rememberRow').style.display = mode === 'login' ? 'flex' : 'none';
        $('forgotLink').style.display = mode === 'login' ? 'inline-block' : 'none';
        $('loginSubmit').textContent = mode === 'login' ? 'Giriş Yap' : 'Kayıt Ol';
        $('loginSub').textContent = mode === 'login' ? 'Hesabına giriş yap' : 'Yeni hesap oluştur';
    };

    window.handleSubmit = async function () {
        const email = $('loginEmail').value.trim();
        const pw = $('loginPassword').value;
        const pw2 = $('loginPassword2').value;
        const remember = $('rememberMe').checked;
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { Notify.toast('Geçerli bir e-posta gir', 'error'); return; }
        if (!pw || pw.length < 4) { Notify.toast('Şifre en az 4 karakter', 'error'); return; }
        const submitBtn = $('loginSubmit');
        if (submitBtn.disabled) return;
        submitBtn.disabled = true;
        try {
            if (loginMode === 'register') {
                if (pw !== pw2) { Notify.toast('Şifreler eşleşmiyor', 'error'); return; }
                const secQ = $('secQInput').value, secA = $('secAInput').value;
                if (secQ && !secA.trim()) { Notify.toast('Güvenlik cevabı gir', 'error'); return; }
                $('overlayText').textContent = 'Kayıt yapılıyor...';
                $('loginOverlay').classList.add('show');
                const r = await Accounts.register(email, pw, null, secQ, secA);
                $('loginOverlay').classList.remove('show');
                if (!r.ok) { Notify.toast(r.error, 'error'); return; }
                user = r.user; setSession(user, remember); await enterApp();
            } else {
                $('overlayText').textContent = 'Giriş yapılıyor...';
                $('loginOverlay').classList.add('show');
                const r = await Accounts.login(email, pw);
                $('loginOverlay').classList.remove('show');
                if (!r.ok) { Notify.toast(r.error, 'error'); return; }
                user = r.user; setSession(user, remember); await enterApp();
            }
        } finally { submitBtn.disabled = false; }
    };

    window.openReset = function () {
        $('resetEmail').value = $('loginEmail').value || '';
        $('resetStep2').style.display = 'none';
        $('resetEmail').disabled = false;
        $('resetModal').classList.add('show');
    };
    window.closeReset = function () { $('resetModal').classList.remove('show'); };
    window.resetStep1 = async function () {
        const email = $('resetEmail').value.trim();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { Notify.toast('Geçerli bir e-posta gir', 'error'); return; }
        const r = await Accounts.getSecurityQuestion(email);
        if (!r.ok) { Notify.toast(r.error, 'error'); return; }
        resetEmailCache = email;
        $('resetQuestion').textContent = '🔒 ' + r.question;
        $('resetStep2').style.display = 'block';
        $('resetEmail').disabled = true;
    };
    window.resetStep2Submit = async function () {
        const ans = $('resetAnswer').value, pw1 = $('resetNewPw').value, pw2 = $('resetNewPw2').value;
        if (!ans.trim()) { Notify.toast('Cevap gir', 'error'); return; }
        if (pw1.length < 4) { Notify.toast('Yeni şifre en az 4 karakter', 'error'); return; }
        if (pw1 !== pw2) { Notify.toast('Şifreler eşleşmiyor', 'error'); return; }
        const r = await Accounts.resetPassword(resetEmailCache, ans, pw1);
        if (!r.ok) { Notify.toast(r.error, 'error'); return; }
        Notify.toast('Şifre sıfırlandı', 'success');
        closeReset();
        $('loginPassword').value = ''; $('loginPassword2').value = '';
        $('resetEmail').disabled = false;
        switchTab('login'); $('loginEmail').value = resetEmailCache;
    };

    window.logout = async function () {
        if (!await Notify.confirm('Çıkış yapmak istediğine emin misin?')) return;
        clearSession(); user = null; Store.setUser(null); showLogin();
    };

    // ============ USER ============
    function renderUser() {
        if (!user) return;
        $('userName').textContent = user.name || 'Kullanıcı';
        $('userEmail').textContent = user.email || '—';
        $('userAvatar').textContent = (user.name || 'K').charAt(0).toUpperCase();
        try { $('userSince').textContent = new Date(user.since).toLocaleDateString('tr-TR'); } catch (e) { }
    }
    window.editName = async function () {
        const name = await Notify.prompt('İsmin', user.name || '');
        if (name === null || !name.trim()) return;
        user.name = name.trim();
        await Accounts.updateName(user.email, user.name);
        setSession(user, !!localStorage.getItem('cuzdanim_session'));
        renderUser();
        Notify.toast('İsim güncellendi', 'success');
    };
    window.changePassword = async function () {
        const oldPw = await Notify.prompt('Mevcut şifre', '', 'password'); if (oldPw === null) return;
        const newPw = await Notify.prompt('Yeni şifre (min 4)', '', 'password'); if (newPw === null) return;
        const r = await Accounts.changePassword(user.email, oldPw, newPw);
        if (!r.ok) { Notify.toast(r.error, 'error'); return; }
        Notify.toast('Şifre değiştirildi', 'success');
    };
    window.deleteAccount = async function () {
        if (!await Notify.confirm('Hesabın ve TÜM verilerin silinecek. Emin misin?')) return;
        const pw = await Notify.prompt('Şifreni gir', '', 'password'); if (pw === null) return;
        const r = await Accounts.deleteAccount(user.email, pw);
        if (!r.ok) { Notify.toast(r.error, 'error'); return; }
        clearSession(); user = null; Store.setUser(null); showLogin();
        Notify.toast('Hesap silindi', 'success');
    };

    // ============ NAV ============
    window.nav = function (page) {
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        const el = $('page-' + page); if (el) el.classList.add('active');
        document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === page));
        $('pageTitle').textContent = TITLES[page] || '';
        window.scrollTo(0, 0);
    };

    // ============ THEME ============
    function applyTheme() {
        document.body.classList.toggle('light', settings.theme === 'light');
        $('themeBtn').textContent = settings.theme === 'light' ? '☀️ Açık' : '🌙 Koyu';
    }
    window.toggleTheme = function () {
        settings.theme = settings.theme === 'light' ? 'dark' : 'light';
        settings.themeUserSet = true;
        applyTheme(); saveUserData();
    };

    // ============ TX TYPE ============
    window.setTxType = function (t) {
        txType = t;
        document.querySelectorAll('.type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === t));
        fillCats();
    };
    function fillCats() {
        const cats = txType === 'in' ? CATS_IN : CATS_OUT;
        $('catSel').innerHTML = cats.map(c => `<option>${c}</option>`).join('');
    }

    // ============ WALLET SELECTORS ============
    function renderWalletSelectors() {
        const ws = wallets.map(w => `<option value="${w.id}">${WALLET_TYPES[w.type] || '📦'} ${esc(w.name)}</option>`).join('');
        const curSel = $('walletSel').value;
        $('walletSel').innerHTML = ws;
        $('walletSel').value = curSel && wallets.find(w => w.id === curSel) ? curSel : (settings.selectedWalletId || wallets[0]?.id);
        $('editWallet').innerHTML = ws;
        const fw = $('filterWallet').value;
        $('filterWallet').innerHTML = `<option value="">Tüm Cüzdanlar</option>` + ws;
        $('filterWallet').value = fw;

        const pmOpts = paymentMethods.map(pm => `<option value="${pm.id}">${pm.icon || '💳'} ${esc(pm.name)}</option>`).join('');
        const pmSel = $('payMethodSel').value;
        $('payMethodSel').innerHTML = pmOpts;
        $('payMethodSel').value = pmSel && paymentMethods.find(p => p.id === pmSel) ? pmSel : paymentMethods[0]?.id;
        $('editPayMethod').innerHTML = pmOpts;
    }

    function renderWalletChips() {
        const el = $('walletChips');
        const sel = settings.selectedWalletId;
        // "Tümü" chip
        let html = `<button type="button" class="wallet-chip ${!sel ? 'active' : ''}" onclick="selectWallet(null)" style="${!sel ? 'background:linear-gradient(135deg,#6366f1,#8b5cf6)' : ''}">
      <span class="wc-dot" style="background:#6366f1"></span>🌐 Tümü</button>`;
        wallets.forEach(w => {
            const active = sel === w.id;
            html += `<button type="button" class="wallet-chip ${active ? 'active' : ''}" onclick="selectWallet('${w.id}')" style="${active ? `background:${w.color}` : ''}">
        <span class="wc-dot" style="background:${w.color}"></span>${WALLET_TYPES[w.type] || '📦'} ${esc(w.name)}</button>`;
        });
        el.innerHTML = html;
    }

    window.selectWallet = function (id) {
        settings.selectedWalletId = id;
        saveUserData();
        render();
    };

    // ============ RATES ============
    function readRateCache() {
        try {
            const raw = localStorage.getItem(RATE_CACHE_KEY);
            if (!raw) return null;
            const c = JSON.parse(raw);
            if (c.ts && Date.now() - c.ts < RATE_CACHE_TTL) return c;
        } catch (e) { }
        return null;
    }
    function writeRateCache() {
        try { localStorage.setItem(RATE_CACHE_KEY, JSON.stringify({ ts: Date.now() })); } catch (e) { }
    }
    async function fetchRates(force = false) {
        if (!force) {
            const c = readRateCache();
            if (c) { renderRatesInfo(); return; }
        }
        $('rateInfo').innerHTML = '<span class="spinner-sm"></span>';
        const r = await Rates.fetchAll();
        if (r.forexOk || r.metalsOk) writeRateCache();
        checkAlarms();
        render();
        renderRatesInfo();
    }
    function renderRatesInfo() {
        const rts = Rates.get();
        $('rateInfo').innerHTML = `1$${rts.USD.toFixed(2)}₺ · 1€${rts.EUR.toFixed(2)}₺<br>Altın ${rts.GOLD.toFixed(0)}₺/gr · Gümüş ${rts.SILVER.toFixed(1)}₺/gr`;
    }
    document.addEventListener('click', e => {
        if (e.target.closest('#rateInfo')) fetchRates(true);
    });

    // ============ BALANCE CALC ============
    function calcWalletBalances(walletId) {
        const bal = { TRY: 0, USD: 0, EUR: 0, GBP: 0, GOLD: 0, SILVER: 0 };
        txs.forEach(t => {
            if (walletId && t.walletId !== walletId) return;
            bal[t.cur] = (bal[t.cur] || 0) + (t.type === 'in' ? t.amt : -t.amt);
        });
        return bal;
    }
    function totalOfBalances(bal) {
        const rts = Rates.get();
        let total = 0;
        CUR.forEach(c => { total += (bal[c] || 0) * rts[c]; });
        return total;
    }
    function txTL(t) {
        const r = t.rate || Rates.get()[t.cur] || 1;
        return t.amt * r;
    }

    // ============ RENDER ============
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
    }

    function renderMainBalances() {
        const rts = Rates.get();
        const sel = settings.selectedWalletId;
        const bal = calcWalletBalances(sel);
        const total = totalOfBalances(bal);

        const wallet = sel ? wallets.find(w => w.id === sel) : null;
        $('heroLabel').textContent = wallet ? `${WALLET_TYPES[wallet.type] || '📦'} ${wallet.name.toUpperCase()} · BAKİYE` : 'TOPLAM BAKİYE';

        if (lastTotal === null) {
            $('totalTL').textContent = fmt(total) + ' ₺';
        } else if (Math.abs(total - lastTotal) > 0.001) {
            animateNumber($('totalTL'), lastTotal, total);
        }
        lastTotal = total;

        $('balances').innerHTML = CUR.map(c => {
            const v = bal[c] || 0;
            return `<div class="balance-row">
        <div class="bal-left">
          <div class="bal-ico bal-${c.toLowerCase()}-ico">${ICO[c]}</div>
          <div>
            <div class="cur-name">${LBL[c]}</div>
            <div class="cur-sub">${SYM[c]}${fmt(v)} ≈ ${fmt(v * rts[c])} ₺</div>
          </div>
        </div>
        <div class="cur-val">${fmt(v)}</div>
      </div>`;
        }).join('');
    }

    function renderLastTx() {
        const el = $('lastTx');
        if (txs.length === 0) {
            el.innerHTML = `<div class="empty"><div class="empty-icon">📭</div><div class="empty-text">Henüz işlem yok</div><div class="empty-hint">Yukarıdan ilk işlemini ekle</div></div>`;
            return;
        }
        el.innerHTML = txs.slice(-3).reverse().map(t => txHTML(t, false)).join('');
    }

    function txHTML(t, showActions) {
        const sign = t.type === 'in' ? '+' : '−';
        const cls = t.type === 'in' ? 'tx-amt-g' : 'tx-amt-r';
        const rts = Rates.get();
        const rateVal = t.rate || rts[t.cur] || 1;
        const tlVal = t.amt * rateVal;
        const rateStr = t.cur === 'TRY' ? '' : `<div class="tx-rate">1${SYM[t.cur]} = ${rateVal.toFixed(2)}₺ → ${fmt(tlVal)}₺</div>`;
        const noteStr = t.note ? `<div class="tx-note">📝 ${esc(t.note)}</div>` : '';
        const wallet = wallets.find(w => w.id === t.walletId);
        const walletStr = wallet ? `<span class="tx-cat">${WALLET_TYPES[wallet.type] || '📦'} ${esc(wallet.name)}</span>` : '';
        const pm = paymentMethods.find(p => p.id === t.paymentMethodId);
        const pmStr = pm ? `<span class="tx-cat">${pm.icon || '💳'} ${esc(pm.name)}</span>` : '';
        const tagsStr = (t.tags && t.tags.length > 0) ? `<div class="tx-tags">${t.tags.map(tg => `<span class="tag-chip">#${esc(tg)}</span>`).join('')}</div>` : '';
        const actions = showActions ? `<div class="tx-actions">
      <button class="tx-act" data-edit="${t.id}">✏️</button>
      <button class="tx-act" data-del="${t.id}">🗑️</button>
    </div>` : '';
        return `<div class="tx">
      <div class="tx-left">
        <div class="tx-cur">${LBL[t.cur]} ${t.cat ? `<span class="tx-cat">${esc(t.cat)}</span>` : ''} ${walletStr} ${pmStr}</div>
        <div class="tx-type">${t.type === 'in' ? 'Gelir' : 'Gider'} · ${t.date || '—'}</div>
        ${noteStr}${tagsStr}${rateStr}
      </div>
      <div class="tx-right">
        <div class="${cls}">${sign}${fmt(t.amt)} ${SYM[t.cur]}</div>
        ${actions}
      </div>
    </div>`;
    }

    function renderTxList() {
        const q = ($('searchInput').value || '').toLowerCase().trim();
        const ft = $('filterType').value;
        const fw = $('filterWallet').value;
        const ftag = $('filterTag').value;
        const sortBy = $('sortBy').value;
        const from = $('dateFrom').value;
        const to = $('dateTo').value;

        let list = txs.slice();
        if (ft) list = list.filter(t => t.type === ft);
        if (fw) list = list.filter(t => t.walletId === fw);
        if (ftag) list = list.filter(t => (t.tags || []).includes(ftag));
        if (q) list = list.filter(t =>
            (t.cat || '').toLowerCase().includes(q) ||
            (t.note || '').toLowerCase().includes(q) ||
            LBL[t.cur].toLowerCase().includes(q) ||
            String(t.amt).includes(q) ||
            (t.date || '').includes(q) ||
            (t.tags || []).some(tg => tg.toLowerCase().includes(q))
        );
        if (from) list = list.filter(t => (t.date || '') >= from);
        if (to) list = list.filter(t => (t.date || '') <= to);

        if (sortBy === 'date_desc') list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        else if (sortBy === 'date_asc') list.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
        else if (sortBy === 'amt_desc') list.sort((a, b) => b.amt - a.amt);
        else if (sortBy === 'amt_asc') list.sort((a, b) => a.amt - b.amt);

        const total = list.length;
        const shown = list.slice(0, pageSize);
        const el = $('txList');
        el.innerHTML = shown.length === 0
            ? `<div class="empty"><div class="empty-icon">🔍</div><div class="empty-text">Sonuç bulunamadı</div></div>`
            : shown.map(t => txHTML(t, true)).join('');

        $('loadMoreBtn').style.display = total > pageSize ? 'block' : 'none';
        $('loadMoreBtn').textContent = `Daha fazla (${shown.length}/${total})`;
    }

    window.resetAndRender = function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => { pageSize = 20; render(); }, 300);
    };
    window.loadMore = function () { pageSize += 20; render(); };

    document.addEventListener('click', e => {
        const eb = e.target.closest('[data-edit]');
        if (eb) { const i = txs.findIndex(t => t.id === eb.dataset.edit); if (i >= 0) openEdit(i); return; }
        const db = e.target.closest('[data-del]');
        if (db) { const i = txs.findIndex(t => t.id === db.dataset.del); if (i >= 0) delTx(i); return; }
        const ge = e.target.closest('[data-goal-edit]');
        if (ge) { openGoalEdit(parseInt(ge.dataset.goalEdit, 10)); return; }
        const gd = e.target.closest('[data-goal-del]');
        if (gd) { delGoal(parseInt(gd.dataset.goalDel, 10)); return; }
        const ae = e.target.closest('[data-alarm-del]');
        if (ae) { delAlarm(parseInt(ae.dataset.alarmDel, 10)); return; }
        const rd = e.target.closest('[data-rec-del]');
        if (rd) { delRecurring(parseInt(rd.dataset.recDel, 10)); return; }
        const we = e.target.closest('[data-wallet-edit]');
        if (we) { openWalletEdit(we.dataset.walletEdit); return; }
        const wd = e.target.closest('[data-wallet-del]');
        if (wd) { delWallet(wd.dataset.walletDel); return; }
        const pde = e.target.closest('[data-pm-del]');
        if (pde) { delPaymentMethod(pde.dataset.pmDel); return; }
    });

    function renderStats() {
        let totIn = 0, totOut = 0;
        txs.forEach(t => { const tl = txTL(t); if (t.type === 'in') totIn += tl; else totOut += tl; });
        $('statIn').textContent = fmt(totIn) + ' ₺';
        $('statOut').textContent = fmt(totOut) + ' ₺';
        renderChart();
        renderBudgets();
        renderCatBreakdown();
    }

    function renderChart() {
        const el = $('chart');
        const rts = Rates.get();
        const sel = settings.selectedWalletId;
        const bal = calcWalletBalances(sel);
        const total = totalOfBalances(bal);
        if (total <= 0) { el.innerHTML = `<div class="empty"><div class="empty-icon">📊</div><div class="empty-text">Bakiye yok</div></div>`; return; }
        const r = 60, cx = 80, cy = 80, C = 2 * Math.PI * r;
        let offset = 0, paths = '';
        CUR.forEach(c => {
            const v = (bal[c] || 0) * rts[c];
            if (v <= 0) return;
            const len = C * (v / total);
            paths += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${COL[c]}" stroke-width="24" stroke-dasharray="${len} ${C}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"/>`;
            offset += len;
        });
        let legend = '<div class="chart-legend">';
        CUR.forEach(c => {
            const v = (bal[c] || 0) * rts[c];
            if (v <= 0) return;
            legend += `<div class="legend-item"><div class="legend-dot" style="background:${COL[c]}"></div>${LBL[c]} ${((v / total) * 100).toFixed(1)}%</div>`;
        });
        legend += '</div>';
        el.innerHTML = `<svg class="chart-svg" viewBox="0 0 160 160">${paths}</svg>${legend}`;
    }

    function renderBudgets() {
        const now = new Date();
        const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const yearPrefix = `${now.getFullYear()}`;
        const day = now.getDay() || 7;
        const ws = new Date(now); ws.setDate(now.getDate() - day + 1);
        const weekStartStr = ws.toISOString().slice(0, 10);
        let mUsed = 0, wUsed = 0, yUsed = 0;
        txs.forEach(t => {
            if (t.type !== 'out') return;
            const tl = txTL(t); const d = t.date || '';
            if (d.startsWith(monthPrefix)) mUsed += tl;
            if (d >= weekStartStr) wUsed += tl;
            if (d.startsWith(yearPrefix)) yUsed += tl;
        });
        const showBar = (used, limit, fillId, lblId) => {
            const fill = $(fillId), lbl = $(lblId);
            lbl.textContent = limit > 0 ? `${fmt(used)} / ${fmt(limit)} ₺` : `${fmt(used)} ₺`;
            if (limit <= 0) { fill.style.width = '0%'; fill.className = 'budget-fill'; return; }
            const pct = Math.min(100, (used / limit) * 100);
            fill.style.width = pct + '%';
            fill.className = 'budget-fill' + (pct >= 100 ? ' danger' : pct >= 75 ? ' warn' : '');
        };
        showBar(mUsed, settings.budgetMonth, 'budgetFillM', 'budgetMonthLbl');
        showBar(wUsed, settings.budgetWeek, 'budgetFillW', 'budgetWeekLbl');
        showBar(yUsed, settings.budgetYear, 'budgetFillY', 'budgetYearLbl');
    }

    function renderCatBreakdown() {
        const map = {};
        txs.forEach(t => {
            const k = (t.type === 'in' ? '+ ' : '− ') + (t.cat || 'Diğer');
            map[k] = (map[k] || 0) + txTL(t);
        });
        const arr = Object.entries(map).sort((a, b) => b[1] - a[1]);
        const el = $('catBreakdown');
        el.innerHTML = arr.length === 0
            ? `<div class="empty"><div class="empty-icon">📋</div><div class="empty-text">İşlem yok</div></div>`
            : arr.map(([k, v]) => `<div class="info-row"><span>${esc(k)}</span><span>${fmt(v)} ₺</span></div>`).join('');
    }

    // ============ ADD TX ============
    window.addTx = async function () {
        const btn = $('addBtn'); if (btn.disabled) return;
        const cur = $('curSel').value;
        const amt = parseFloat($('amtIn').value);
        const cat = $('catSel').value;
        const date = $('dateIn').value || today();
        const note = $('noteIn').value.trim();
        const walletId = $('walletSel').value;
        const paymentMethodId = $('payMethodSel').value;
        const tagsRaw = $('tagsIn').value.trim();
        const tags = tagsRaw ? tagsRaw.split(',').map(s => s.trim()).filter(Boolean).slice(0, 5) : [];

        if (!amt || amt <= 0 || isNaN(amt)) { Notify.toast('Geçerli miktar gir', 'error'); return; }
        if (!walletId) { Notify.toast('Cüzdan seç', 'error'); return; }

        btn.disabled = true;
        try {
            if (txType === 'out') {
                const wb = calcWalletBalances(walletId);
                const have = wb[cur] || 0;
                if (have < amt) {
                    const ok = await Notify.confirm(`${fmt(have)} ${SYM[cur]} bakiyen var. Yine de çıkarmak istiyor musun?`);
                    if (!ok) return;
                }
            }
            txs.push({ id: uid(), cur, amt, type: txType, cat, date, note, walletId, paymentMethodId, tags, rate: Rates.get()[cur], createdAt: new Date().toISOString() });
            $('amtIn').value = ''; $('noteIn').value = ''; $('tagsIn').value = '';
            await saveUserData();
            render();
            Notify.toast('İşlem eklendi', 'success');
        } finally { btn.disabled = false; }
    };

    // ============ DEL TX (with undo) ============
    function delTx(idx) {
        Notify.confirm('Bu işlemi silmek istediğine emin misin?').then(ok => {
            if (!ok) return;
            const removed = txs[idx];
            txs.splice(idx, 1);
            saveUserData(); render();
            Notify.toast('İşlem silindi', 'success', {
                action: {
                    label: 'Geri Al',
                    onClick: () => { txs.splice(idx, 0, removed); saveUserData(); render(); Notify.toast('Geri alındı', 'success'); }
                }
            });
        });
    }

    // ============ EDIT TX ============
    function openEdit(idx) {
        editingIdx = idx;
        const t = txs[idx];
        $('editCur').value = t.cur;
        $('editAmt').value = t.amt;
        $('editType').value = t.type;
        fillEditCats();
        $('editCat').value = t.cat || 'Diğer';
        $('editWallet').value = t.walletId || wallets[0]?.id;
        $('editPayMethod').value = t.paymentMethodId || paymentMethods[0]?.id;
        $('editDate').value = t.date || today();
        $('editNote').value = t.note || '';
        $('editTags').value = (t.tags || []).join(', ');
        $('editModal').classList.add('show');
    }
    window.fillEditCats = function () {
        const type = $('editType').value;
        const cats = type === 'in' ? CATS_IN : CATS_OUT;
        $('editCat').innerHTML = cats.map(c => `<option>${c}</option>`).join('');
    };
    window.closeEdit = function () { $('editModal').classList.remove('show'); editingIdx = -1; };
    window.saveEdit = function () {
        if (editingIdx < 0) return;
        const t = txs[editingIdx];
        const amt = parseFloat($('editAmt').value);
        if (!amt || amt <= 0 || isNaN(amt)) { Notify.toast('Geçerli miktar gir', 'error'); return; }
        t.cur = $('editCur').value; t.amt = amt; t.type = $('editType').value;
        t.cat = $('editCat').value; t.walletId = $('editWallet').value;
        t.paymentMethodId = $('editPayMethod').value;
        t.date = $('editDate').value || today();
        t.note = $('editNote').value.trim();
        t.tags = $('editTags').value.trim() ? $('editTags').value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 5) : [];
        t.rate = Rates.get()[t.cur];
        closeEdit(); saveUserData(); render();
        Notify.toast('Güncellendi', 'success');
    };

    // ============ BUDGET ============
    window.saveBudgets = function () {
        settings.budgetMonth = parseFloat($('budgetMonth').value) || 0;
        settings.budgetWeek = parseFloat($('budgetWeek').value) || 0;
        settings.budgetYear = parseFloat($('budgetYear').value) || 0;
        saveUserData(); render();
    };

    // ============ GOALS ============
    let editingGoal = -1;
    function renderGoals() {
        const el = $('goalsList');
        if (goals.length === 0) { el.innerHTML = `<div class="empty"><div class="empty-text">Hedef yok</div></div>`; return; }
        el.innerHTML = goals.map((g, i) => {
            const pct = g.target > 0 ? Math.min(100, (g.current / g.target) * 100) : 0;
            return `<div class="goal-item">
        <div class="goal-head"><span class="goal-name">${esc(g.name)}</span><span class="goal-vals">${fmt(g.current)} / ${fmt(g.target)} ₺</span></div>
        <div class="goal-progress"><div class="goal-fill" style="width:${pct}%"></div></div>
        <div class="goal-actions">
          <button class="goal-act" data-goal-edit="${i}">✏️ Düzenle</button>
          <button class="goal-act" data-goal-del="${i}">🗑️ Sil</button>
        </div>
      </div>`;
        }).join('');
    }
    window.addGoal = function () {
        editingGoal = -1;
        $('goalName').value = ''; $('goalTarget').value = ''; $('goalCurrent').value = '';
        $('goalModal').classList.add('show');
    };
    function openGoalEdit(i) {
        editingGoal = i; const g = goals[i];
        $('goalName').value = g.name; $('goalTarget').value = g.target; $('goalCurrent').value = g.current;
        $('goalModal').classList.add('show');
    }
    window.closeGoal = function () { $('goalModal').classList.remove('show'); editingGoal = -1; };
    window.saveGoal = function () {
        const name = $('goalName').value.trim();
        const target = parseFloat($('goalTarget').value);
        const current = parseFloat($('goalCurrent').value) || 0;
        if (!name || !target || target <= 0) { Notify.toast('Ad ve tutar gerekli', 'error'); return; }
        const g = { name, target, current };
        if (editingGoal >= 0) goals[editingGoal] = g; else goals.push(g);
        closeGoal(); saveUserData(); render();
        Notify.toast('Hedef kaydedildi', 'success');
    };
    function delGoal(i) { Notify.confirm('Hedefi sil?').then(ok => { if (!ok) return; goals.splice(i, 1); saveUserData(); render(); }); }

    // ============ ALARMS ============
    function renderAlarms() {
        const el = $('alarmsList');
        if (alarms.length === 0) { el.innerHTML = `<div class="empty"><div class="empty-text">Alarm yok</div></div>`; return; }
        el.innerHTML = alarms.map((a, i) => `<div class="info-row">
      <span>${LBL[a.cur]} ${a.dir === 'above' ? '≥' : '≤'} ${fmt(a.target)} ₺</span>
      <button class="mini-btn" data-alarm-del="${i}">🗑️</button>
    </div>`).join('');
    }
    window.addAlarm = function () {
        $('alarmCur').value = 'USD'; $('alarmTarget').value = ''; $('alarmDir').value = 'above';
        $('alarmModal').classList.add('show');
    };
    window.closeAlarm = function () { $('alarmModal').classList.remove('show'); };
    window.saveAlarm = function () {
        const cur = $('alarmCur').value;
        const target = parseFloat($('alarmTarget').value);
        const dir = $('alarmDir').value;
        if (!target || target <= 0) { Notify.toast('Geçerli değer gir', 'error'); return; }
        alarms.push({ cur, target, dir, fired: false });
        closeAlarm(); saveUserData(); render();
        Notify.toast('Alarm eklendi', 'success');
    };
    function delAlarm(i) { alarms.splice(i, 1); saveUserData(); render(); }
    function checkAlarms() {
        const rts = Rates.get(); let changed = false;
        alarms.forEach(a => {
            if (a.fired) return;
            const v = rts[a.cur];
            const hit = a.dir === 'above' ? v >= a.target : v <= a.target;
            if (hit) {
                a.fired = true; changed = true;
                const msg = `${LBL[a.cur]} ${fmt(v)} ₺ oldu (hedef: ${a.dir === 'above' ? '≥' : '≤'} ${fmt(a.target)})`;
                Notify.toast(msg, 'warn');
                if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                    try { new Notification('Cüzdanım - Kur Alarmı', { body: msg }); } catch (e) { }
                }
            }
        });
        if (changed) saveUserData();
    }

    // ============ RECURRING ============
    function renderRecurring() {
        const el = $('recurringList');
        if (recurring.length === 0) { el.innerHTML = `<div class="empty"><div class="empty-text">Tekrarlayan yok</div></div>`; return; }
        el.innerHTML = recurring.map((r, i) => `<div class="info-row">
      <span>${LBL[r.cur]} ${r.type === 'in' ? '+' : '−'}${fmt(r.amt)} · ayın ${r.day}'i · ${r.cat}</span>
      <button class="mini-btn" data-rec-del="${i}">🗑️</button>
    </div>`).join('');
    }
    window.addRecurring = function () {
        $('recCur').value = 'TRY'; $('recAmt').value = ''; $('recType').value = 'in';
        fillRecCats(); $('recDay').value = '';
        $('recurringModal').classList.add('show');
    };
    window.fillRecCats = function () {
        const type = $('recType').value;
        const cats = type === 'in' ? CATS_IN : CATS_OUT;
        $('recCat').innerHTML = cats.map(c => `<option>${c}</option>`).join('');
    };
    window.closeRecurring = function () { $('recurringModal').classList.remove('show'); };
    window.saveRecurring = function () {
        const cur = $('recCur').value;
        const amt = parseFloat($('recAmt').value);
        const type = $('recType').value;
        const cat = $('recCat').value;
        const day = parseInt($('recDay').value, 10);
        if (!amt || amt <= 0) { Notify.toast('Miktar gir', 'error'); return; }
        if (!day || day < 1 || day > 28) { Notify.toast('Gün 1-28 arası olmalı', 'error'); return; }
        recurring.push({ cur, amt, type, cat, day });
        closeRecurring(); saveUserData(); render();
        Notify.toast('Tekrarlayan eklendi', 'success');
    };
    function delRecurring(i) { recurring.splice(i, 1); saveUserData(); render(); }
    window.applyRecurring = async function () {
        if (recurring.length === 0) { Notify.toast('Tekrarlayan yok', 'error'); return; }
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const defaultWallet = settings.selectedWalletId || wallets[0]?.id;
        const defaultPm = paymentMethods[0]?.id;
        let added = 0;
        recurring.forEach(r => {
            const rid = r.cat + '_' + r.day + '_' + ym;
            if (txs.some(t => t.recurringId === rid)) return;
            txs.push({ id: uid(), cur: r.cur, amt: r.amt, type: r.type, cat: r.cat, date: `${ym}-${String(r.day).padStart(2, '0')}`, note: 'Tekrarlayan', walletId: defaultWallet, paymentMethodId: defaultPm, tags: ['tekrarlayan'], rate: Rates.get()[r.cur], recurringId: rid, createdAt: new Date().toISOString() });
            added++;
        });
        if (added === 0) { Notify.toast('Bu ay zaten uygulanmış', 'info'); return; }
        await saveUserData(); render();
        Notify.toast(`${added} işlem eklendi`, 'success');
    };

    // ============ WALLETS CRUD ============
    function renderWalletsList() {
        const el = $('walletsList');
        if (wallets.length === 0) { el.innerHTML = `<div class="empty"><div class="empty-text">Cüzdan yok</div></div>`; return; }
        el.innerHTML = wallets.map(w => {
            const bal = calcWalletBalances(w.id);
            const total = totalOfBalances(bal);
            return `<div class="wallet-item">
        <div class="wallet-ico" style="background:${w.color}22;color:${w.color}">${WALLET_TYPES[w.type] || '📦'}</div>
        <div class="wallet-info">
          <div class="wallet-name">${esc(w.name)}</div>
          <div class="wallet-sub">${fmt(total)} ₺ bakiye</div>
        </div>
        <div class="wallet-actions">
          <button class="mini-btn" data-wallet-edit="${w.id}">✏️</button>
          <button class="mini-btn" data-wallet-del="${w.id}">🗑️</button>
        </div>
      </div>`;
        }).join('');
    }

    window.addWallet = function () {
        editingWalletId = null;
        $('walletModalTitle').textContent = 'Cüzdan Ekle';
        $('walletName').value = '';
        $('walletType').value = 'cash';
        $('walletColor').value = '#10b981';
        $('walletModal').classList.add('show');
    };
    function openWalletEdit(id) {
        const w = wallets.find(x => x.id === id);
        if (!w) return;
        editingWalletId = id;
        $('walletModalTitle').textContent = 'Cüzdanı Düzenle';
        $('walletName').value = w.name;
        $('walletType').value = w.type;
        $('walletColor').value = w.color;
        $('walletModal').classList.add('show');
    }
    window.closeWalletModal = function () { $('walletModal').classList.remove('show'); editingWalletId = null; };
    window.saveWallet = async function () {
        const name = $('walletName').value.trim();
        if (!name) { Notify.toast('Ad gir', 'error'); return; }
        const type = $('walletType').value;
        const color = $('walletColor').value;
        if (editingWalletId) {
            const w = wallets.find(x => x.id === editingWalletId);
            if (w) { w.name = name; w.type = type; w.color = color; }
        } else {
            wallets.push({ id: uid(), name, type, color, createdAt: new Date().toISOString() });
        }
        closeWalletModal();
        await saveUserData();
        render();
        Notify.toast(editingWalletId ? 'Güncellendi' : 'Cüzdan eklendi', 'success');
    };

    async function delWallet(id) {
        if (wallets.length <= 1) { Notify.toast('En az 1 cüzdan olmalı', 'error'); return; }
        const hasTx = txs.some(t => t.walletId === id);
        const ok = await Notify.confirm(hasTx ? 'İçindeki işlemler varsayılan cüzdana taşınacak. Devam?' : 'Cüzdanı sil?');
        if (!ok) return;
        const fallback = wallets.find(w => w.id !== id);
        if (hasTx) txs.forEach(t => { if (t.walletId === id) t.walletId = fallback.id; });
        wallets = wallets.filter(w => w.id !== id);
        if (settings.selectedWalletId === id) settings.selectedWalletId = fallback.id;
        await saveUserData();
        render();
        Notify.toast('Cüzdan silindi', 'success');
    }

    // ============ PAYMENT METHODS CRUD ============
    function renderPaymentMethodsList() {
        const el = $('paymentMethodsList');
        if (paymentMethods.length === 0) { el.innerHTML = `<div class="empty"><div class="empty-text">Ödeme yöntemi yok</div></div>`; return; }
        el.innerHTML = paymentMethods.map(pm => `<div class="info-row">
      <span>${pm.icon || '💳'} ${esc(pm.name)}</span>
      <button class="mini-btn" data-pm-del="${pm.id}">🗑️</button>
    </div>`).join('');
    }
    window.addPaymentMethod = function () {
        $('pmName').value = ''; $('pmIcon').value = '💳';
        $('pmModal').classList.add('show');
    };
    window.closePmModal = function () { $('pmModal').classList.remove('show'); };
    window.savePaymentMethod = async function () {
        const name = $('pmName').value.trim();
        const icon = $('pmIcon').value.trim() || '💳';
        if (!name) { Notify.toast('Ad gir', 'error'); return; }
        paymentMethods.push({ id: uid(), name, icon });
        closePmModal();
        await saveUserData();
        render();
        Notify.toast('Ödeme yöntemi eklendi', 'success');
    };
    async function delPaymentMethod(id) {
        const hasTx = txs.some(t => t.paymentMethodId === id);
        if (hasTx) { Notify.toast('Bu yöntemi kullanan işlemler var', 'error'); return; }
        paymentMethods = paymentMethods.filter(p => p.id !== id);
        await saveUserData();
        render();
    }

    // ============ TAG FILTER ============
    function renderTagFilter() {
        const allTags = new Set();
        txs.forEach(t => (t.tags || []).forEach(tg => allTags.add(tg)));
        const sel = $('filterTag');
        const cur = sel.value;
        sel.innerHTML = `<option value="">Tüm Etiketler</option>` + Array.from(allTags).sort().map(tg => `<option value="${esc(tg)}">#${esc(tg)}</option>`).join('');
        if (cur && allTags.has(cur)) sel.value = cur;
    }

    // ============ NOTIFICATIONS ============
    window.askNotifications = async function () {
        if (typeof Notification === 'undefined') { Notify.toast('Desteklenmiyor', 'error'); return; }
        if (Notification.permission === 'granted') { Notify.toast('Zaten açık', 'info'); return; }
        const p = await Notification.requestPermission();
        $('notifyBtn').textContent = p === 'granted' ? '✓ Açık' : 'İzin Ver';
        Notify.toast(p === 'granted' ? 'Bildirimler açık' : 'İzin verilmedi', p === 'granted' ? 'success' : 'error');
    };

    // ============ EXPORT / IMPORT ============
    window.exportJSON = function () {
        const data = { wallets, paymentMethods, txs, settings, goals, alarms, recurring, exportedAt: new Date().toISOString(), user: { email: user.email, name: user.name } };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'cuzdanim-' + today() + '.json';
        a.click(); URL.revokeObjectURL(url);
        Notify.toast('Yedek indirildi', 'success');
    };
    window.exportCSV = function () {
        const header = ['id', 'cur', 'type', 'amt', 'cat', 'date', 'note', 'rate', 'wallet', 'paymentMethod', 'tags'];
        const rows = txs.map(t => {
            const w = wallets.find(x => x.id === t.walletId);
            const pm = paymentMethods.find(x => x.id === t.paymentMethodId);
            return [t.id, t.cur, t.type, t.amt, t.cat || '', t.date || '', (t.note || '').replace(/,/g, ' '), t.rate || '', (w?.name || '').replace(/,/g, ' '), (pm?.name || '').replace(/,/g, ' '), (t.tags || []).join(';')];
        });
        const csv = [header, ...rows].map(r => r.join(',')).join('\n');
        const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'cuzdanim-' + today() + '.csv';
        a.click(); URL.revokeObjectURL(url);
        Notify.toast('CSV indirildi', 'success');
    };
    window.handleImport = function (e) {
        const f = e.target.files[0]; if (!f) return;
        const reader = new FileReader();
        reader.onload = async ev => {
            try {
                const d = JSON.parse(ev.target.result);
                if (!d || !Array.isArray(d.txs)) { Notify.toast('Geçersiz dosya', 'error'); return; }
                const mode = await Notify.choose('Nasıl yüklensin?', [
                    { label: 'Birleştir', value: 'merge' },
                    { label: 'Üzerine yaz', value: 'overwrite' }
                ]);
                if (!mode) return;
                if (mode === 'overwrite') {
                    txs = d.txs; goals = d.goals || []; alarms = d.alarms || []; recurring = d.recurring || [];
                    settings = Object.assign(settings, d.settings || {});
                    if (d.wallets) wallets = d.wallets;
                    if (d.paymentMethods) paymentMethods = d.paymentMethods;
                } else {
                    const ids = new Set(txs.map(t => t.id));
                    d.txs.forEach(t => { if (!ids.has(t.id)) txs.push(t); });
                    (d.goals || []).forEach(g => goals.push(g));
                    (d.alarms || []).forEach(a => alarms.push(a));
                    (d.recurring || []).forEach(r => recurring.push(r));
                    if (d.wallets) {
                        const wids = new Set(wallets.map(w => w.id));
                        d.wallets.forEach(w => { if (!wids.has(w.id)) wallets.push(w); });
                    }
                    if (d.paymentMethods) {
                        const pids = new Set(paymentMethods.map(p => p.id));
                        d.paymentMethods.forEach(p => { if (!pids.has(p.id)) paymentMethods.push(p); });
                    }
                }
                await saveUserData();
                await migrateIfNeeded();
                render();
                Notify.toast('Yedek yüklendi', 'success');
            } catch (err) { Notify.toast('Dosya okunamadı: ' + err.message, 'error'); }
        };
        reader.readAsText(f);
        e.target.value = '';
    };

    // ============ START ============
    init();
})();