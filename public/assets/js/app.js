/* Rentify — interaksi ringan tanpa framework. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function rupiah(n) { return 'Rp ' + Math.round(n).toLocaleString('id-ID'); }

  /* Toast */
  var toastTimer;
  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    $('#toast-text', t).textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 3000);
  }

  /* Menu seluler & sidebar admin */
  $$('[data-menu-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var el = document.getElementById(btn.getAttribute('aria-controls'));
      if (!el) return;
      var open;
      if (el.id === 'admin-nav') {
        open = el.classList.contains('hidden');
        el.classList.toggle('hidden', !open); el.classList.toggle('flex', open);
      } else {
        open = el.hidden; el.hidden = !open;
      }
      $$('[aria-controls="' + el.id + '"]').forEach(function (b) { b.setAttribute('aria-expanded', String(open)); });
      var ic = btn.querySelector('.material-symbols-outlined');
      if (ic && el.id !== 'admin-nav') ic.textContent = open ? 'close' : 'menu';
    });
  });

  /* Dropdown <details>: tutup saat klik di luar */
  document.addEventListener('click', function (e) {
    $$('details[data-dropdown][open]').forEach(function (d) { if (!d.contains(e.target)) d.open = false; });
  });

  /* Flash */
  $$('[data-dismiss]').forEach(function (b) { b.addEventListener('click', function () { b.closest('.flash').remove(); }); });
  $$('[data-flash-stack] .flash-success').forEach(function (f) {
    setTimeout(function () { f.style.transition = 'opacity .4s'; f.style.opacity = '0'; setTimeout(function () { f.remove(); }, 400); }, 7000);
  });

  /* Dialog konfirmasi */
  var dialog = $('#confirm-dialog'), pending = null;
  function closeDialog() { if (dialog) dialog.hidden = true; pending = null; }
  $$('form[data-confirm]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      if (e.defaultPrevented || form.dataset.confirmed === '1' || !dialog) return;
      if (!form.checkValidity()) return;
      e.preventDefault();
      pending = form;
      $('#confirm-message').textContent = form.dataset.confirm;
      dialog.hidden = false;
      setTimeout(function () { $('[data-confirm-ok]', dialog).focus(); }, 20);
    });
  });
  if (dialog) {
    $('[data-confirm-cancel]', dialog).addEventListener('click', closeDialog);
    dialog.addEventListener('click', function (e) { if (e.target === dialog) closeDialog(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !dialog.hidden) closeDialog(); });
    $('[data-confirm-ok]', dialog).addEventListener('click', function () {
      if (!pending) return;
      var f = pending; f.dataset.confirmed = '1'; dialog.hidden = true;
      var btn = f.querySelector('button:not([type=button])');
      if (btn) { btn.disabled = true; btn.classList.add('opacity-70'); }
      f.submit();
    });
  }

  /* Cegah kirim ganda */
  $$('form[method=post]:not([data-confirm])').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      var b = f.querySelector('button:not([type=button])');
      if (b) setTimeout(function () { if (!e.defaultPrevented) { b.disabled = true; b.classList.add('opacity-70'); } }, 0);
    });
  });

  /* Unggah berkas: nama, pratinjau, efek seret */
  $$('input[type=file][data-file-label]').forEach(function (input) {
    input.addEventListener('change', function () {
      var label = document.getElementById(input.dataset.fileLabel), f = input.files && input.files[0];
      if (label && f) { label.textContent = f.name + ' · ' + (f.size / 1048576).toFixed(2) + ' MB'; label.classList.add('text-primary'); }
      var pv = input.dataset.preview && document.getElementById(input.dataset.preview);
      if (pv && f && f.type.indexOf('image/') === 0) {
        pv.src = URL.createObjectURL(f); pv.classList.remove('hidden');
        var ic = input.parentNode.querySelector('[data-pv-icon]'); if (ic) ic.classList.add('hidden');
      }
    });
  });
  $$('[data-dropzone]').forEach(function (z) {
    ['dragenter', 'dragover'].forEach(function (ev) { z.addEventListener(ev, function () { z.classList.add('is-drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { z.addEventListener(ev, function () { z.classList.remove('is-drag'); }); });
  });

  /* Bukti pembayaran: wajib, format JPG/PNG/WEBP/PDF, ukuran maksimal */
  $$('[data-bukti-input]').forEach(function (input) {
    var form = input.form, btn = form && $('[data-bukti-submit]', form), err = form && $('[data-bukti-error]', form);
    var max = parseInt(input.dataset.maxBytes, 10) || 5242880, validFile = null;
    var format = 'Format berkas harus JPG, PNG, WEBP, atau PDF.';
    function tampilkan(msg) {
      if (msg) input.value = '';
      var label = document.getElementById(input.dataset.fileLabel);
      if (!input.files.length && label) { label.innerHTML = 'Tarik file ke sini atau <span class="text-primary">pilih dokumen</span>'; label.classList.remove('text-primary'); }
      if (err) { err.textContent = msg; err.classList.toggle('hidden', !msg); }
      if (btn) { btn.disabled = !validFile; btn.title = validFile ? '' : 'Unggah bukti pembayaran terlebih dahulu'; }
    }
    async function cek() {
      var f = input.files[0];
      validFile = null;
      tampilkan('');
      if (!f) return;
      if (f.size > max) return tampilkan('Ukuran berkas melebihi ' + Math.round(max / 1048576) + ' MB (berkas Anda ' + (f.size / 1048576).toFixed(2) + ' MB).');
      var ext = /\.(jpe?g|png|webp|pdf)$/i.exec(f.name);
      if (!ext || !f.size) return tampilkan(format);
      try {
        var bytes = new Uint8Array(await f.slice(0, 12).arrayBuffer());
        if (input.files[0] !== f) return;
        var header = String.fromCharCode.apply(null, bytes);
        var cocok = /^(jpe?g)$/i.test(ext[1]) ? header.startsWith('\xff\xd8\xff') :
          { png: header.startsWith('\x89PNG'), pdf: header.startsWith('%PDF'),
            webp: header.startsWith('RIFF') && header.slice(8) === 'WEBP' }[ext[1].toLowerCase()];
        if (!cocok) return tampilkan(format);
        validFile = f;
        tampilkan('');
      } catch (e) {
        if (input.files[0] === f) tampilkan('Berkas tidak dapat dibaca. Pilih berkas lain.');
      }
    }
    input.addEventListener('change', cek);
    if (form) form.addEventListener('submit', function (e) {
      if (!validFile || input.files[0] !== validFile) e.preventDefault();
    });
    cek();
  });

  /* Input angka dengan jumlah digit tetap (mis. No. SIM 14 digit) */
  $$('input[data-digits]').forEach(function (input) {
    var n = parseInt(input.dataset.digits, 10), msg = input.dataset.digitsMsg || ('Harus ' + n + ' digit');
    var box = input.closest('div'), hint = document.createElement('p');
    hint.className = 'text-label-sm text-red mt-1 hidden'; hint.setAttribute('role', 'alert');
    (box && box.parentNode ? box.parentNode : input.parentNode).appendChild(hint);
    function cek(tampil) {
      var digit = input.value.replace(/[\s-]/g, '');
      var salah = !input.disabled && (digit.length !== n || /\D/.test(digit));
      input.setCustomValidity(salah ? msg : '');
      hint.textContent = msg; hint.classList.toggle('hidden', !(salah && tampil && input.value.length));
      return !salah;
    }
    input.addEventListener('input', function () { cek(true); });
    input.addEventListener('blur', function () { cek(true); });
    if (input.form) input.form.addEventListener('submit', function (e) { if (!cek(true)) { hint.classList.remove('hidden'); e.preventDefault(); input.focus(); } }, true);
  });

  /* Tampilkan/sembunyikan sandi */
  $$('[data-toggle-password]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var input = document.getElementById(btn.dataset.togglePassword), show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.querySelector('.material-symbols-outlined').textContent = show ? 'visibility_off' : 'visibility';
    });
  });

  /* Tampilkan hanya nomor SIM untuk golongan yang dipilih. */
  $$('form[data-sim-form]').forEach(function (form) {
    var fields = $$('[data-nomor-sim]', form);
    function syncNomorSim() {
      var selected = $('input[name="jenis_sim"]:checked', form);
      var golongan = selected ? selected.value.split('_') : [];
      fields.forEach(function (field) {
        var aktif = golongan.includes(field.dataset.nomorSim);
        var input = $('input', field);
        field.hidden = !aktif;
        input.disabled = !aktif;
        input.required = aktif;
      });
    }
    $$('input[name="jenis_sim"]', form).forEach(function (radio) {
      radio.addEventListener('change', syncNomorSim);
    });
    syncNomorSim();
    window.addEventListener('pageshow', syncNomorSim);
  });

  /* Form filter yang langsung terkirim */
  $$('form[data-autosubmit]').forEach(function (form) {
    $$('select, input[type=checkbox], input[type=radio]', form).forEach(function (el) {
      if (!el.hasAttribute('data-no-autosubmit')) el.addEventListener('change', function () { form.submit(); });
    });
    $$('input[type=range]', form).forEach(function (el) { el.addEventListener('change', function () { form.submit(); }); });
  });
  $$('[data-range]').forEach(function (r) {
    var out = r.closest('div').parentNode.querySelector('[data-range-out]');
    r.addEventListener('input', function () {
      var v = +r.value; if (out) out.textContent = 'Maks ' + (v >= 1000 ? 'Rp ' + Math.round(v / 1000) + 'rb' : rupiah(v));
    });
  });
  $$('[data-range-mirror]').forEach(function (r) {
    var out = document.getElementById(r.dataset.rangeMirror);
    r.addEventListener('input', function () { if (out) out.textContent = r.value + '%'; });
  });

  /* Filter katalog di layar kecil */
  var fm = $('[data-filter-mobile]'), ff = $('#filter');
  if (fm && ff) fm.addEventListener('toggle', function () { ff.classList.toggle('hidden', !fm.open); ff.classList.toggle('flex', fm.open); });

  /* Jadwal: waktu selesai = waktu mulai + paket durasi yang dipilih */
  $$('[data-mulai]').forEach(function (m) {
    var form = m.form, s = form && $('[data-selesai]', form), d = form && $('[data-durasi]', form);
    if (!s) return;
    function toLocal(dt) { return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()) + 'T' + pad(dt.getHours()) + ':' + pad(dt.getMinutes()); }
    function sync() {
      if (!m.value) return;
      var dt = new Date(m.value); dt.setHours(dt.getHours() + (d ? parseInt(d.value, 10) : 24));
      s.value = toLocal(dt);
      s.dispatchEvent(new Event('change'));
    }
    m.addEventListener('change', sync);
    if (d) { d.addEventListener('change', sync); sync(); }
  });

  /* Hitung mundur */
  $$('[data-countdown]').forEach(function (el) {
    var target = new Date(el.dataset.countdown).getTime();
    (function tick() {
      var diff = Math.floor((target - Date.now()) / 1000);
      if (diff <= 0) { el.textContent = el.dataset.overdueText || '00:00:00'; return; }
      var d = Math.floor(diff / 86400), h = Math.floor(diff % 86400 / 3600), m = Math.floor(diff % 3600 / 60), s = diff % 60;
      el.textContent = (d ? d + 'h ' : '') + pad(h) + ':' + pad(m) + ':' + pad(s);
      setTimeout(tick, 1000);
    })();
  });

  /* Jam admin */
  var clock = $('[data-clock]');
  if (clock) setInterval(function () { var n = new Date(); clock.textContent = pad(n.getDate()) + '/' + pad(n.getMonth() + 1) + '/' + n.getFullYear() + ' ' + pad(n.getHours()) + ':' + pad(n.getMinutes()); }, 15000);

  /* Salin ke papan klip */
  $$('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var txt = b.dataset.copy, msg = b.dataset.copyMsg || 'Disalin';
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(function () { toast(msg); }, function () { toast(txt); });
      else { var ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(msg); } catch (e) { toast(txt); } ta.remove(); }
    });
  });

  /* Metode pembayaran & bank VA */
  var methods = $$('[data-method]');
  function syncMethod() {
    var v = (methods.filter(function (m) { return m.checked; })[0] || {}).value;
    $$('[data-method-info]').forEach(function (box) { box.hidden = box.dataset.methodInfo !== v; });
    var tag = $('[data-bukti-tag]');
    if (tag) tag.textContent = 'Wajib';
  }
  methods.forEach(function (m) { m.addEventListener('change', syncMethod); });
  if (methods.length) syncMethod();
  var banks = $$('[data-bank]');
  function syncBank() {
    var v = (banks.filter(function (b) { return b.checked; })[0] || {}).value;
    $$('[data-bank-info]').forEach(function (box) { box.hidden = box.dataset.bankInfo !== v; });
  }
  banks.forEach(function (b) { b.addEventListener('change', syncBank); });
  if (banks.length) syncBank();

  function setText(root, key, value) { $$('[data-q="' + key + '"], [data-c="' + key + '"]', root).forEach(function (el) { el.textContent = value == null ? '' : value; }); }

  /* Simulasi harga & ketersediaan (detail kendaraan) */
  $$('form[data-quote]').forEach(function (form) {
    var url = form.dataset.quoteUrl, submit = $('[data-quote-submit]', form), msg = $('[data-q="pesan"]', form);
    var update = debounce(function () {
      var fd = new FormData(form);
      var q = new URLSearchParams({ id: fd.get('id'), mulai: fd.get('mulai') || '', selesai: fd.get('selesai') || '' });
      fetch(url + '&' + q.toString(), { headers: { Accept: 'application/json' } }).then(function (r) { return r.json(); }).then(function (d) {
        ['durasi', 'rincian', 'subtotal', 'total', 'diskon', 'diskon_label'].forEach(function (k) { if (d[k] !== undefined) setText(form, k, d[k]); });
        var row = $('[data-q-row="diskon"]', form); if (row) row.hidden = !d.diskon;
        var text, bad = false;
        if (!d.ok) { text = d.error; bad = true; }
        else if (d.tersedia === false) { text = 'Semua unit model ini sudah dipesan pada sebagian periode ini. Pilih jadwal lain.'; bad = true; }
        else if (d.alasan) { text = d.alasan; bad = true; }
        else { text = (d.unit_tersedia != null ? d.unit_tersedia + ' dari ' + d.unit_total + ' unit' : 'Unit') + ' tersedia untuk periode ini.'; }
        if (msg) { msg.innerHTML = '<span class="material-symbols-outlined text-[16px]">' + (bad ? 'error' : 'check_circle') + '</span>'; msg.appendChild(document.createTextNode(' ' + text)); msg.className = 'text-label-sm flex items-start gap-1.5 ' + (bad ? 'text-error' : 'text-secondary'); }
        if (submit && !submit.dataset.locked) submit.disabled = bad && d.tersedia === false || !d.ok;
      }).catch(function () { if (msg) msg.textContent = 'Gagal menghitung harga. Periksa koneksi.'; });
    }, 300);
    $$('[data-quote-input]', form).forEach(function (i) { i.addEventListener('input', update); i.addEventListener('change', update); });
    if (submit && submit.disabled) submit.dataset.locked = '1';
    update();
  });

  /* Format rupiah pada input nominal */
  $$('[data-rupiah]').forEach(function (i) {
    function fmt() { var n = i.value.replace(/\D/g, ''); i.value = n ? (+n).toLocaleString('id-ID') : ''; }
    i.addEventListener('input', fmt); fmt();
  });

  /* Kalkulator denda inspeksi (admin) */
  $$('form[data-charges]').forEach(function (form) {
    var url = form.dataset.chargesUrl, rusak = $('[data-kerusakan]', form);
    function syncKondisi() {
      var k = ($$('[data-kondisi]', form).filter(function (r) { return r.checked; })[0] || {}).value;
      if (!rusak) return;
      var baik = k === 'baik'; rusak.hidden = baik;
      if (baik) { var i = $('input', rusak); i.value = '0'; }
    }
    var update = debounce(function () {
      var fd = new FormData(form), q = new URLSearchParams();
      ['tgl_pengembalian', 'odometer_akhir', 'kondisi_pengembalian', 'denda_kerusakan'].forEach(function (k) { q.set(k, (fd.get(k) || '').toString().replace(/\./g, '')); });
      fetch(url + '&' + q.toString(), { headers: { Accept: 'application/json' } }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d.ok) return;
        Object.keys(d).forEach(function (k) { if (typeof d[k] === 'string') setText(form, k, d[k]); });
        $$('[data-c-bad]', form).forEach(function (el) { var bad = !!d[el.dataset.cBad]; el.classList.toggle('badge-bad', bad); el.classList.toggle('badge-ok', !bad); });
        $$('[data-c-tone]', form).forEach(function (el) { el.classList.toggle('text-error', !!d.telat_bad); el.classList.toggle('text-secondary', !d.telat_bad); });
        $$('[data-c-show]', form).forEach(function (el) { el.hidden = !d[el.dataset.cShow]; });
      });
    }, 250);
    $$('[data-charges-input]', form).forEach(function (i) { i.addEventListener('input', update); i.addEventListener('change', function () { syncKondisi(); update(); }); });
    syncKondisi(); update();
  });

  /* Pencarian cepat daftar antrean */
  $$('[data-filter-list]').forEach(function (inp) {
    var list = $(inp.dataset.filterList);
    inp.addEventListener('input', function () {
      var q = inp.value.trim().toLowerCase();
      $$('[data-filter-item]', list).forEach(function (it) { it.hidden = q && it.dataset.filterItem.indexOf(q) < 0; });
    });
  });

  /* Stepper pendaftaran mengikuti posisi gulir */
  var steps = $$('[data-step]');
  if (steps.length && 'IntersectionObserver' in window) {
    var on = function (id) {
      steps.forEach(function (s) {
        var active = s.dataset.step === id, dot = $('.step-dot', s), lbl = s.querySelectorAll('span span');
        s.classList.toggle('bg-blue-50', active);
        dot.className = 'step-dot ' + (active ? 'bg-primary-container text-white shadow-sm' : 'bg-gray-100 text-gray-400');
        if (lbl[0]) lbl[0].className = 'block text-label-sm font-semibold uppercase tracking-wider ' + (active ? 'text-primary' : 'text-gray-400');
        if (lbl[1]) lbl[1].className = 'block text-body-sm font-semibold truncate ' + (active ? '' : 'text-gray-400');
      });
    };
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) on(e.target.id); }); }, { rootMargin: '-40% 0px -55% 0px' });
    $$('[data-section]').forEach(function (s) { io.observe(s); });
  }

  /* Animasi muncul saat digulir */
  var rev = $$('.reveal');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var ro = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-visible'); ro.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    rev.forEach(function (el) { ro.observe(el); });
  } else { rev.forEach(function (el) { el.classList.add('is-visible'); }); }
})();
