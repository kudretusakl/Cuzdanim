const Notify = (function () {
    let queue = [];
    let showing = false;
    let timer = null;

    function process() {
        if (showing || queue.length === 0) return;
        showing = true;
        const item = queue.shift();
        render(item);
    }

    function render(item) {
        let el = document.getElementById('toast');
        if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
        el.innerHTML = `<span class="toast-msg">${item.msg}</span>` +
            (item.action ? `<button class="toast-action">${item.action.label}</button>` : '');
        el.className = 'toast ' + item.type + ' show';
        if (item.action) {
            el.querySelector('.toast-action').onclick = () => {
                try { item.action.onClick(); } catch (e) { }
                hide();
            };
        }
        timer = setTimeout(hide, item.duration || 3000);
    }

    function hide() {
        clearTimeout(timer);
        const el = document.getElementById('toast');
        if (el) el.classList.remove('show');
        showing = false;
        setTimeout(process, 350);
    }

    function toast(msg, type = 'info', opts = {}) {
        queue.push({ msg, type, ...opts });
        process();
    }

    function confirm(msg) {
        return new Promise(resolve => {
            const bg = document.createElement('div');
            bg.className = 'modal show';
            bg.innerHTML = `<div class="modal-content" style="max-width:320px">
        <div style="font-size:15px;margin-bottom:20px;text-align:center">${msg}</div>
        <div class="btn-row">
          <button type="button" class="btn btn-out" data-r="0">İptal</button>
          <button type="button" class="btn btn-in" data-r="1">Evet</button>
        </div>
      </div>`;
            document.body.appendChild(bg);
            const close = v => { bg.remove(); document.removeEventListener('keydown', key); resolve(v); };
            const key = e => { if (e.key === 'Escape') close(false); };
            document.addEventListener('keydown', key);
            bg.querySelectorAll('button').forEach(b => b.onclick = () => close(b.dataset.r === '1'));
        });
    }

    function prompt(label, defaultValue = '', inputType = 'text') {
        return new Promise(resolve => {
            const bg = document.createElement('div');
            bg.className = 'modal show';
            bg.innerHTML = `<div class="modal-content" style="max-width:320px">
        <div class="modal-title">${label}</div>
        <input type="${inputType}" class="login-input" value="${defaultValue}" style="max-width:none;margin-bottom:14px">
        <div class="btn-row">
          <button type="button" class="btn btn-out" data-r="c">İptal</button>
          <button type="button" class="btn btn-in" data-r="o">Tamam</button>
        </div>
      </div>`;
            document.body.appendChild(bg);
            const input = bg.querySelector('input');
            input.focus();
            const close = v => { bg.remove(); document.removeEventListener('keydown', key); resolve(v); };
            const key = e => { if (e.key === 'Escape') close(null); };
            document.addEventListener('keydown', key);
            bg.querySelector('[data-r="c"]').onclick = () => close(null);
            bg.querySelector('[data-r="o"]').onclick = () => close(input.value);
            input.addEventListener('keydown', e => { if (e.key === 'Enter') close(input.value); });
        });
    }

    function choose(title, options) {
        return new Promise(resolve => {
            const bg = document.createElement('div');
            bg.className = 'modal show';
            const btns = options.map(o => `<button type="button" class="btn btn-primary" style="margin-bottom:8px" data-v="${o.value}">${o.label}</button>`).join('');
            bg.innerHTML = `<div class="modal-content" style="max-width:320px"><div class="modal-title">${title}</div>${btns}</div>`;
            document.body.appendChild(bg);
            const close = v => { bg.remove(); document.removeEventListener('keydown', key); resolve(v); };
            const key = e => { if (e.key === 'Escape') close(null); };
            document.addEventListener('keydown', key);
            bg.querySelectorAll('button').forEach(b => b.onclick = () => close(b.dataset.v));
        });
    }

    return { toast, confirm, prompt, choose };
})();