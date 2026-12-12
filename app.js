const S = { cats: [], prods: [], opts: [], cat: "all", cart: [], user: null, view: "shop", cur: 0, t: null };

if (CFG.WHATSAPP) $("wa").href = "https://wa.me/" + CFG.WHATSAPP; else $("wa").onclick = e => { e.preventDefault(); alert("Numéro WhatsApp non renseigné."); };
$("n1").onclick = () => go("shop"); $("n2").onclick = () => go("orders");
function go(v) { S.view = v; $("n1").className = v === "shop" ? "on" : ""; $("n2").className = v === "orders" ? "on" : ""; render(); }

async function boot() {
  if (!CFG.KEY) { $("view").append(el("div", "empty", "Ajoutez la clé publique dans config.js (CFG.KEY).")); return; }
  const { data: { session } } = await db.auth.getSession(); S.user = session && session.user; drawAuth();
  const [c, p, o] = await Promise.all([
    db.from("categories").select("*").eq("is_active", true).order("sort_order"),
    db.from("products").select("*").eq("is_active", true).order("sort_order"),
    db.from("product_options").select("*").eq("is_active", true).order("price_fcfa")]);
  const err = c.error || p.error || o.error;
  if (err) { $("view").append(el("div", "empty", "Lecture impossible : " + err.message + "\nVérifiez les noms de colonnes.")); return; }
  S.cats = c.data; S.prods = p.data; S.opts = o.data; render();
}
function drawAuth() {
  const a = $("auth"); a.replaceChildren();
  if (!S.user) return a.append(loginBtn());
  const m = S.user.user_metadata || {}; if (imgOk(m.avatar_url)) { const i = el("img", "av"); i.src = m.avatar_url; i.alt = ""; a.append(i); }
  const b = el("button", "btn alt", "Quitter"); b.onclick = async () => { await db.auth.signOut(); S.user = null; drawAuth(); render(); }; a.append(b);
}

function render() { clearInterval(S.t); const v = $("view"); v.replaceChildren(); (S.view === "shop" ? shopView : ordersView)(v); }

function prodCard(p) {
  const opts = S.opts.filter(o => o.product_id === p.id);
  const c = el("div", "card"), im = el("div", "img", imgOk(p.image_url) ? "" : "TA");
  if (imgOk(p.image_url)) im.style.backgroundImage = 'url("' + encodeURI(p.image_url) + '")';
  const b = el("div", "bd"); b.append(el("h3", null, p.name), el("p", null, p.description || ""));
  if (opts.length) {
    const sel = el("select"); opts.forEach(o => { const x = el("option", null, o.label + " — " + fcfa(o.price_fcfa)); x.value = o.id; sel.append(x); });
    sel.onclick = e => e.stopPropagation();
    const add = el("button", "btn", "Ajouter au panier");
    add.onclick = e => { e.stopPropagation(); const o = opts.find(x => x.id === sel.value); S.cart.push({ name: p.name, label: o.label, price: o.price_fcfa, option_id: o.id }); drawCart(); };
    b.append(sel, add);
  } else b.append(el("p", "price", "Bientôt disponible"));
  c.append(im, b); return c;
}

function ring() {
  const f = S.prods.filter(p => p.is_featured).sort((a, b) => (a.featured_order || 0) - (b.featured_order || 0)), n = f.length;
  if (!n) return null;
  const w = el("div", "ring");
  const draw = () => [...w.children].forEach((c, i) => {
    let d = ((i - S.cur) % n + n) % n; if (d > n / 2) d -= n; const a = Math.abs(d);
    c.style.transform = "translateX(" + d * 58 + "%) scale(" + (1 - a * .16) + ") rotate(" + d * 5 + "deg)";
    c.style.zIndex = 10 - a; c.style.opacity = a > 2 ? 0 : 1; c.style.pointerEvents = a > 2 ? "none" : "auto";
  });
  f.forEach((p, i) => { const c = prodCard(p); c.onclick = () => { S.cur = i; draw(); }; w.append(c); });
  draw(); S.t = setInterval(() => { S.cur = (S.cur + 1) % n; draw(); }, 3500);
  let x0 = 0; w.ontouchstart = e => { x0 = e.touches[0].clientX; };
  w.ontouchend = e => { const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { S.cur = (S.cur + (dx < 0 ? 1 : n - 1)) % n; draw(); } };
  return w;
}

function shopView(v) {
  const h = el("div", "hero"); h.innerHTML = ""; const t = el("h1"); t.append("Vos abonnements et formations ", Object.assign(el("span"), { textContent: "à prix réduit" })); h.append(t, el("p", null, "Livraison après confirmation du paiement."));
  v.append(h); const r = ring(); if (r) v.append(r);
  const d = el("div", "center"), db1 = el("button", "btn alt", "Découvrir les offres"); db1.onclick = () => $("cat").scrollIntoView({ behavior: "smooth" }); d.append(db1); v.append(d);
  const s = el("div", "sec"); s.id = "cat"; s.append(el("h2", null, "Explorer par catégorie"));
  const cats = el("div", "cats");
  [{ id: "all", name: "Tous" }, ...S.cats].forEach(c => { const b = el("button", "cat" + (S.cat === c.id ? " on" : ""), c.name); b.onclick = () => { S.cat = c.id; render(); setTimeout(() => $("cat").scrollIntoView(), 0); }; cats.append(b); });
  const g = el("div", "grid"), list = S.prods.filter(p => S.cat === "all" || p.category_id === S.cat);
  list.forEach(p => g.append(prodCard(p)));
  s.append(cats, list.length ? g : el("div", "empty", "Aucun produit dans cette catégorie.")); v.append(s);
}

async function ordersView(v) {
  const s = el("div", "sec"); s.append(el("h2", null, "Mes commandes")); v.append(s);
  if (!S.user) { s.append(el("div", "empty", "Connectez-vous pour voir vos commandes."), loginBtn()); return; }
  s.append(el("div", "empty", "Chargement…"));
  const r = await db.rpc("my_deliveries"); s.lastChild.remove();
  if (r.error) return s.append(el("div", "empty", "Lecture impossible : " + r.error.message));
  if (!r.data || !r.data.length) return s.append(el("div", "empty", "Aucune livraison pour le moment.\nVotre produit apparaît ici dès que le paiement est confirmé."));
  r.data.forEach(x => {
    const b = el("div", "box"); b.append(el("strong", null, x.product_name || x.name || "Produit"), el("p", null, x.label || x.option_label || ""), el("p", "price", x.content || x.delivered_content || ""));
    if (x.delivered_at) b.append(el("small", null, new Date(x.delivered_at).toLocaleString("fr-FR"))); s.append(b);
  });
}

function drawCart() {
  $("count").textContent = S.cart.length; const p = $("panel"); p.replaceChildren();
  const top = el("div", "line"), x = el("button", null, "✕ Fermer"); x.onclick = () => $("drawer").classList.remove("open"); top.append(el("strong", null, "Mon panier"), x); p.append(top);
  if (!S.cart.length) return p.append(el("div", "empty", "Votre panier est vide."));
  S.cart.forEach((it, i) => { const l = el("div", "line"), r = el("button", null, "Retirer"); r.onclick = () => { S.cart.splice(i, 1); drawCart(); }; l.append(el("span", null, it.name + " (" + it.label + ") · " + fcfa(it.price)), r); p.append(l); });
  const t = S.cart.reduce((s, i) => s + Number(i.price), 0), msg = el("p", "empty"); p.append(el("div", "total", "Total : " + fcfa(t)));
  if (!S.user) p.append(loginBtn()); else {
    const ph = el("input"); ph.placeholder = "Numéro Mobile Money (facultatif)"; ph.inputMode = "numeric";
    const pay = el("button", "btn", "Payer " + fcfa(t) + " (Money Fusion)");
    pay.onclick = async () => {
      pay.disabled = true; msg.textContent = "Création de la commande…";
      try {
        const o = await db.rpc("create_order", { p_items: S.cart.map(i => ({ option_id: i.option_id, quantity: 1 })) });
        if (o.error) throw new Error(o.error.message);
        const id = typeof o.data === "string" ? o.data : o.data && o.data.id; if (!id) throw new Error("Commande non créée.");
        const r = await db.functions.invoke("moneyfusion-pay", { body: { order_id: id, phone: ph.value } }), d = r.data || {};
        if (r.error || !d.ok || !/^https:\/\//.test(d.url || "")) throw new Error(d.error || (r.error && r.error.message) || "Paiement refusé.");
        S.cart = []; msg.textContent = "Redirection vers la page de paiement sécurisée…"; location.href = d.url;
      } catch (e) { msg.textContent = "Échec : " + e.message; pay.disabled = false; }
    };
    p.append(ph, pay);
  }
  p.append(msg);
}
$("cartBtn").onclick = () => { drawCart(); $("drawer").classList.add("open"); };
$("drawer").onclick = e => { if (e.target.id === "drawer") $("drawer").classList.remove("open"); };
drawCart(); boot();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
let ip = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault(); ip = e;
  const b = el("div", "box"); b.style.cssText = "position:fixed;left:12px;bottom:80px;right:90px;z-index:25;background:#fff;box-shadow:0 8px 30px #0003";
  const go = el("button", "btn", "Installer"), no = el("button", "btn alt", "Plus tard");
  go.onclick = async () => { ip.prompt(); await ip.userChoice; b.remove(); }; no.onclick = () => b.remove();
  b.append(el("strong", null, "Installer TOM 074"), el("p", null, "Accédez à la boutique depuis votre écran d’accueil."), go, no); document.body.append(b);
});
if (new URLSearchParams(location.search).has("paiement")) setTimeout(() => go("orders"), 300);
