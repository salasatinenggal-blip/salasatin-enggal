/* ==========================================================
   Depot Gito Surabaya - interaksi halaman
   Ubah harga/menu di bagian MENU, jam buka di bagian CABANG.
   ========================================================== */
(() => {
  "use strict";

  const WA_NUMBER = "6282333382720";

  /* ---------- DATA ---------- */
  const MENU_RAW = {
    makanan: [
      ["Bebek Besar", 26000], ["Bebek Biasa", 22000], ["Ayam", 22000],
      ["Lele", 12000], ["Rempelo Ati", 12000], ["Kepala Bebek", 8000],
      ["Kepala Ayam", 5000], ["Usus", 2000], ["Ceker Ayam (isi 3)", 2000],
      ["Ikan Asin", 2000], ["Tempe", 1000], ["Tahu", 1000],
      ["Terong", 1000], ["Telor", 5000], ["Pete", 6000], ["Nasi", 6000],
    ],
    minuman: [
      ["Jeruk / Es Jeruk", 8000], ["Teh / Es Teh", 5000], ["Air Mineral", 5000],
    ],
  };

  // Jam buka (WIB). Jika jam tutup lebih kecil dari jam buka, berarti lewat tengah malam.
  const CABANG = {
    Kedungdoro: { open: "18:00", close: "01:00" },
    Wonorejo: { open: "13:00", close: "21:00" },
  };

  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const MENU = {};
  const BY_ID = {};
  Object.keys(MENU_RAW).forEach((cat) => {
    MENU[cat] = MENU_RAW[cat].map(([name, price]) => {
      const item = { id: slug(name), name, price };
      BY_ID[item.id] = item;
      return item;
    });
  });

  const rupiah = (n) => "Rp " + n.toLocaleString("id-ID");
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- KERANJANG ---------- */
  const STORE_KEY = "gito-cart-v1";
  let cart = {};
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    Object.keys(saved).forEach((id) => {
      const q = parseInt(saved[id], 10);
      if (BY_ID[id] && q > 0 && q < 100) cart[id] = q;
    });
  } catch (e) { cart = {}; }

  const saveCart = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(cart)); } catch (e) { /* abaikan */ }
  };
  const cartCount = () => Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = () => Object.keys(cart).reduce((s, id) => s + BY_ID[id].price * cart[id], 0);

  /* ---------- ELEMEN ---------- */
  const listEl = $("#menuList");
  const emptyMenuEl = $("#menuEmpty");
  const searchEl = $("#menuSearch");
  const tabs = $$(".tab");
  const orderLines = $("#orderLines");
  const orderEmpty = $("#orderEmpty");
  const orderTotal = $("#orderTotal");
  const orderHint = $("#orderHint");
  const waOrder = $("#waOrder");
  const gofoodLink = $("#gofoodLink");
  const cartBadge = $("#cartCount");
  const toastEl = $("#toast");
  let currentTab = "makanan";

  /* ---------- TOAST ---------- */
  let toastTimer;
  const toast = (msg) => {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1900);
  };

  /* ---------- STATUS BUKA / TUTUP ---------- */
  const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
  const fmtJam = (hhmm) => hhmm.replace(":", ".");
  const nowJakartaMin = () => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === "hour").value);
    const m = Number(parts.find((p) => p.type === "minute").value);
    return h * 60 + m;
  };
  const statusOf = (name) => {
    const { open, close } = CABANG[name];
    const o = toMin(open), c = toMin(close), now = nowJakartaMin();
    const isOpen = c > o ? now >= o && now < c : now >= o || now < c;
    if (!isOpen) return { state: "closed", text: "Tutup · buka " + fmtJam(open) + " WIB" };
    const left = ((c - now) + 1440) % 1440;
    if (left <= 30) return { state: "soon", text: "Segera tutup · pukul " + fmtJam(close) + " WIB" };
    return { state: "open", text: "Buka sekarang · tutup " + fmtJam(close) + " WIB" };
  };
  const renderStatus = () => {
    $$(".status").forEach((el) => {
      const st = statusOf(el.dataset.branch);
      el.dataset.state = st.state;
      $(".st-text", el).textContent = st.text;
    });
    renderOrder();
  };

  /* ---------- MENU ---------- */
  const stepper = (item, qty) => {
    if (!qty) {
      return '<button type="button" class="step add" data-act="inc" data-id="' + item.id +
        '" aria-label="Tambah ' + item.name + '">+</button>';
    }
    return '<span class="qty-ctl">' +
      '<button type="button" class="step" data-act="dec" data-id="' + item.id + '" aria-label="Kurangi ' + item.name + '">−</button>' +
      '<span class="q" aria-live="polite">' + qty + '</span>' +
      '<button type="button" class="step" data-act="inc" data-id="' + item.id + '" aria-label="Tambah ' + item.name + '">+</button>' +
      '</span>';
  };

  const renderMenu = () => {
    const q = searchEl.value.trim().toLowerCase();
    const source = q
      ? MENU.makanan.concat(MENU.minuman).filter((i) => i.name.toLowerCase().includes(q))
      : MENU[currentTab];
    listEl.innerHTML = "";
    source.forEach((item) => {
      const row = document.createElement("div");
      row.className = "menu-item" + (cart[item.id] ? " in-cart" : "");
      row.innerHTML =
        '<span class="name">' + item.name + "</span>" +
        '<span class="dots"></span>' +
        '<span class="price">' + rupiah(item.price) + "</span>" +
        stepper(item, cart[item.id] || 0);
      listEl.appendChild(row);
    });
    emptyMenuEl.hidden = source.length > 0;
  };

  /* ---------- PESANAN ---------- */
  const selectedBranch = () => ($('input[name="cabang"]:checked') || {}).value || "Kedungdoro";

  const waLink = () => {
    const cabang = selectedBranch();
    const ids = Object.keys(cart);
    let text;
    if (!ids.length) {
      text = "Halo Depot Gito " + cabang + ", saya mau tanya menu.";
    } else {
      const lines = ids.map((id) => {
        const it = BY_ID[id];
        return "- " + cart[id] + "x " + it.name + " (" + rupiah(it.price * cart[id]) + ")";
      });
      text = "Halo Depot Gito " + cabang + ", saya mau pesan:\n" + lines.join("\n") +
        "\n\nTotal: " + rupiah(cartTotal()) + "\nTerima kasih.";
    }
    return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(text);
  };

  const renderOrder = () => {
    const ids = Object.keys(cart);
    orderLines.innerHTML = "";
    ids.forEach((id) => {
      const it = BY_ID[id];
      const li = document.createElement("li");
      li.className = "order-line";
      li.innerHTML =
        '<span class="ol-name">' + it.name + "</span>" +
        '<span class="qty-ctl">' +
          '<button type="button" class="step" data-act="dec" data-id="' + id + '" aria-label="Kurangi ' + it.name + '">−</button>' +
          '<span class="q">' + cart[id] + "</span>" +
          '<button type="button" class="step" data-act="inc" data-id="' + id + '" aria-label="Tambah ' + it.name + '">+</button>' +
        "</span>" +
        '<span class="ol-sum">' + rupiah(it.price * cart[id]) + "</span>";
      orderLines.appendChild(li);
    });
    orderEmpty.hidden = ids.length > 0;
    orderTotal.textContent = rupiah(cartTotal());
    cartBadge.textContent = cartCount();
    cartBadge.classList.toggle("has", cartCount() > 0);
    $("#clearCart").hidden = ids.length === 0;

    const cabang = selectedBranch();
    const st = statusOf(cabang);
    orderHint.textContent = cabang + ": " + st.text;
    orderHint.dataset.state = st.state;
    waOrder.href = waLink();
    waOrder.textContent = ids.length ? "Kirim Pesanan via WhatsApp" : "Tanya via WhatsApp";
    gofoodLink.hidden = cabang !== "Wonorejo";
  };

  const changeQty = (id, delta, silent) => {
    if (!BY_ID[id]) return;
    const next = Math.max(0, Math.min(99, (cart[id] || 0) + delta));
    if (next) cart[id] = next; else delete cart[id];
    saveCart();
    renderMenu();
    renderOrder();
    if (delta > 0 && !silent) toast("Ditambahkan: " + BY_ID[id].name);
  };

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act], [data-add]");
    if (!btn) return;
    if (btn.dataset.add) { changeQty(btn.dataset.add, 1); return; }
    changeQty(btn.dataset.id, btn.dataset.act === "inc" ? 1 : -1, btn.dataset.act === "dec");
  });

  $("#clearCart").addEventListener("click", () => {
    cart = {}; saveCart(); renderMenu(); renderOrder(); toast("Pesanan dikosongkan");
  });
  $$('input[name="cabang"]').forEach((r) => r.addEventListener("change", renderOrder));

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      currentTab = tab.dataset.tab;
      searchEl.value = "";
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle("active", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
      renderMenu();
    });
  });
  searchEl.addEventListener("input", () => {
    const searching = searchEl.value.trim() !== "";
    tabs.forEach((t) => t.classList.toggle("active", !searching && t.dataset.tab === currentTab));
    renderMenu();
  });

  /* ---------- LIGHTBOX MENU ---------- */
  const lightbox = $("#lightbox");
  const posterBtn = $("#posterBtn");
  const openLb = () => { lightbox.hidden = false; document.body.classList.add("no-scroll"); $("#lbClose").focus(); };
  const closeLb = () => { lightbox.hidden = true; document.body.classList.remove("no-scroll"); posterBtn.focus(); };
  posterBtn.addEventListener("click", openLb);
  $("#lbClose").addEventListener("click", closeLb);
  lightbox.addEventListener("click", (e) => { if (e.target === lightbox) closeLb(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !lightbox.hidden) closeLb(); });

  /* ---------- SCROLL: nav melayang, menu aktif, tombol ke atas ---------- */
  const sticky = $("#sticky");
  const toTop = $("#toTop");
  const spyLinks = $$(".sticky-links a");
  const spyTargets = spyLinks.map((a) => $(a.getAttribute("href")));
  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    sticky.classList.toggle("show", y > 480);
    toTop.classList.toggle("show", y > 900);
    let active = 0;
    spyTargets.forEach((el, i) => { if (el && el.getBoundingClientRect().top <= 140) active = i; });
    spyLinks.forEach((a, i) => a.classList.toggle("active", i === active));
    ticking = false;
  };
  window.addEventListener("scroll", () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }));

  /* ---------- EFEK MUNCUL SAAT SCROLL ---------- */
  if ("IntersectionObserver" in window && !reduceMotion) {
    const targets = $$(".section-head, .card, .menu-panel, .order, .menu-poster, .why-card, .branch, .cta");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target;
        el.classList.add("in");
        io.unobserve(el);
        setTimeout(() => { el.classList.remove("reveal", "in"); el.style.transitionDelay = ""; }, 1000);
      });
    }, { threshold: 0.12 });
    targets.forEach((el, i) => {
      el.classList.add("reveal");
      el.style.transitionDelay = ((i % 4) * 80) + "ms";
      io.observe(el);
    });
  }

  /* ---------- FOTO HERO MIRING MENGIKUTI KURSOR ---------- */
  const heroVisual = $("#heroVisual");
  const photoWrap = $(".photo-wrap", heroVisual);
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches && !reduceMotion) {
    heroVisual.addEventListener("mousemove", (e) => {
      const r = heroVisual.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      photoWrap.style.transform = "perspective(900px) rotateY(" + (x * 8) + "deg) rotateX(" + (-y * 8) + "deg)";
    });
    heroVisual.addEventListener("mouseleave", () => { photoWrap.style.transform = ""; });
  }

  /* ---------- MULAI ---------- */
  $("#year").textContent = new Date().getFullYear();
  renderMenu();
  renderStatus();
  onScroll();
  setInterval(renderStatus, 60000);
})();
