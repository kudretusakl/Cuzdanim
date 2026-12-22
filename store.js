const Store = (function () {
    let currentEmail = null;
    function setUser(email) { currentEmail = email ? email.toLowerCase().trim() : null; }
    function key(k) { if (!currentEmail) throw new Error('No user'); return 'data_' + Accounts.emailId(currentEmail) + '_' + k; }
    async function get(k) { return DB.get(key(k)); }
    async function set(k, v) { return DB.set(key(k), v); }
    async function wipe(email) {
        const id = Accounts.emailId(email.toLowerCase().trim());
        await Promise.all([
            DB.del('data_' + id + '_balances'), DB.del('data_' + id + '_txs'),
            DB.del('data_' + id + '_settings'), DB.del('data_' + id + '_goals'),
            DB.del('data_' + id + '_alarms'), DB.del('data_' + id + '_recurring')
        ]);
    }

    const Store = (function () {
        let currentEmail = null;
        function setUser(email) { currentEmail = email ? email.toLowerCase().trim() : null; }
        function key(k) { if (!currentEmail) throw new Error('No user'); return 'data_' + Accounts.emailId(currentEmail) + '_' + k; }
        async function get(k) { return DB.get(key(k)); }
        async function set(k, v) { return DB.set(key(k), v); }
        async function wipe(email) {
            const id = Accounts.emailId(email.toLowerCase().trim());
            const keys = ['balances', 'txs', 'settings', 'goals', 'alarms', 'recurring', 'wallets', 'paymentMethods'];
            await Promise.all(keys.map(k => DB.del('data_' + id + '_' + k)));
        }
        return { setUser, get, set, wipe };
    })();
    return { setUser, get, set, wipe };
})();