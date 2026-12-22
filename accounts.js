const Accounts = (function () {
    const KEY = 'accounts';
    const LOCK_KEY = 'login_locks';
    const MAX_ATTEMPTS = 5;
    const LOCK_MS = 30 * 1000;

    async function hashPw(pw, email) {
        const salted = pw + '::' + email.toLowerCase().trim() + '::cuzdanim_v2';
        try {
            const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salted));
            return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
        } catch (e) {
            let h = 0;
            for (let i = 0; i < salted.length; i++) { h = ((h << 5) - h) + salted.charCodeAt(i); h |= 0; }
            return 'f_' + Math.abs(h).toString(16);
        }
    }

    function emailId(email) {
        let h = 0;
        for (let i = 0; i < email.length; i++) { h = ((h << 5) - h) + email.charCodeAt(i); h |= 0; }
        return 'u' + Math.abs(h).toString(36);
    }

    function getLocks() { try { return JSON.parse(localStorage.getItem(LOCK_KEY) || '{}'); } catch (e) { return {}; } }
    function setLocks(l) { try { localStorage.setItem(LOCK_KEY, JSON.stringify(l)); } catch (e) { } }
    function checkLock(email) {
        const locks = getLocks();
        const l = locks[email];
        if (!l) return { locked: false };
        if (l.until && l.until > Date.now()) return { locked: true, remaining: Math.ceil((l.until - Date.now()) / 1000) };
        if (l.until && l.until <= Date.now()) { delete locks[email]; setLocks(locks); }
        return { locked: false };
    }
    function recordFail(email) {
        const locks = getLocks();
        const l = locks[email] || { count: 0 };
        l.count++;
        if (l.count >= MAX_ATTEMPTS) { l.until = Date.now() + LOCK_MS; l.count = 0; }
        locks[email] = l;
        setLocks(locks);
        return l;
    }
    function clearFails(email) {
        const locks = getLocks(); delete locks[email]; setLocks(locks);
    }

    async function all() { return (await DB.get(KEY)) || {}; }

    async function register(email, pw, name, secQ, secA) {
        email = email.toLowerCase().trim();
        const accs = await all();
        if (accs[email]) return { ok: false, error: 'Bu e-posta zaten kayıtlı' };
        if (pw.length < 4) return { ok: false, error: 'Şifre en az 4 karakter olmalı' };
        if (secQ && (!secA || secA.trim().length < 2)) return { ok: false, error: 'Güvenlik cevabı gerekli' };
        accs[email] = {
            email, name: name || email.split('@')[0],
            hash: await hashPw(pw, email),
            secQ: secQ || null,
            secA: secA ? await hashPw(secA.trim().toLowerCase(), email) : null,
            created: new Date().toISOString()
        };
        await DB.set(KEY, accs);
        return { ok: true, user: { email, name: accs[email].name, since: accs[email].created } };
    }

    async function login(email, pw) {
        email = email.toLowerCase().trim();
        const lock = checkLock(email);
        if (lock.locked) return { ok: false, error: `Çok fazla deneme. ${lock.remaining} sn sonra tekrar dene.`, locked: true };
        const accs = await all();
        const acc = accs[email];
        if (!acc) { recordFail(email); return { ok: false, error: 'Hesap bulunamadı' }; }
        if (acc.hash !== await hashPw(pw, email)) {
            const l = recordFail(email);
            if (l.until) return { ok: false, error: `Çok fazla deneme. 30 sn kilitlendi.` };
            return { ok: false, error: `Şifre hatalı (${MAX_ATTEMPTS - l.count} deneme hakkın kaldı)` };
        }
        clearFails(email);
        return { ok: true, user: { email, name: acc.name, since: acc.created } };
    }

    async function getSecurityQuestion(email) {
        email = email.toLowerCase().trim();
        const accs = await all();
        const acc = accs[email];
        if (!acc) return { ok: false, error: 'Hesap bulunamadı' };
        if (!acc.secQ) return { ok: false, error: 'Bu hesap için güvenlik sorusu yok' };
        return { ok: true, question: acc.secQ };
    }

    async function resetPassword(email, secA, newPw) {
        email = email.toLowerCase().trim();
        const accs = await all();
        const acc = accs[email];
        if (!acc) return { ok: false, error: 'Hesap bulunamadı' };
        if (!acc.secA) return { ok: false, error: 'Kurtarma yok' };
        if (newPw.length < 4) return { ok: false, error: 'Yeni şifre en az 4 karakter' };
        const ansHash = await hashPw(secA.trim().toLowerCase(), email);
        if (ansHash !== acc.secA) { recordFail(email); return { ok: false, error: 'Cevap yanlış' }; }
        acc.hash = await hashPw(newPw, email);
        await DB.set(KEY, accs);
        clearFails(email);
        return { ok: true };
    }

    async function changePassword(email, oldPw, newPw) {
        email = email.toLowerCase().trim();
        const accs = await all();
        const acc = accs[email];
        if (!acc) return { ok: false, error: 'Hesap yok' };
        if (acc.hash !== await hashPw(oldPw, email)) return { ok: false, error: 'Mevcut şifre hatalı' };
        if (newPw.length < 4) return { ok: false, error: 'Yeni şifre en az 4 karakter' };
        acc.hash = await hashPw(newPw, email);
        await DB.set(KEY, accs);
        return { ok: true };
    }

    async function updateName(email, name) {
        email = email.toLowerCase().trim();
        const accs = await all();
        const acc = accs[email];
        if (!acc) return { ok: false };
        acc.name = name;
        await DB.set(KEY, accs);
        return { ok: true };
    }

    async function deleteAccount(email, pw) {
        email = email.toLowerCase().trim();
        const accs = await all();
        const acc = accs[email];
        if (!acc) return { ok: false, error: 'Hesap yok' };
        if (acc.hash !== await hashPw(pw, email)) return { ok: false, error: 'Şifre hatalı' };
        delete accs[email];
        await DB.set(KEY, accs);
        await Store.wipe(email);
        return { ok: true };
    }

    return {
        register, login, changePassword, updateName, deleteAccount,
        getSecurityQuestion, resetPassword, emailId
    };
})();