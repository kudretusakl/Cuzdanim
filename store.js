const Store = (function () {
  let e = null;
  function setUser(x) {
    e = x ? x.toLowerCase().trim() : null;
  }
  function key(k) {
    if (!e) throw new Error("No user");
    return "data_" + Accounts.emailId(e) + "_" + k;
  }
  async function get(k) {
    return DB.get(key(k));
  }
  async function set(k, v) {
    return DB.set(key(k), v);
  }
  async function wipe(email) {
    const id = Accounts.emailId(email.toLowerCase().trim());
    const ks = [
      "balances",
      "txs",
      "settings",
      "goals",
      "alarms",
      "recurring",
      "wallets",
      "paymentMethods",
      "debts",
      "subscriptions",
      "bills",
    ];
    await Promise.all(ks.map((k) => DB.del("data_" + id + "_" + k)));
  }
  return { setUser, get, set, wipe };
})();
