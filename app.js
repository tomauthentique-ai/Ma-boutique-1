(() => {
  const state = { user: null, isAdmin: false, products: [], categories: [] };

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    if (!window.db) {
      showStatus("La connexion Supabase n'est pas initialisée. Vérifiez config.js et les scripts.", true);
      return;
    }
    $("loginButton").addEventListener("click", login);
    $("logoutButton").addEventListener("click", logout);
    $("categoryFilter").addEventListener("change", renderProducts);
    $("productForm").addEventListener("submit", saveProduct);
    $("cancelProductEdit").addEventListener("click", resetProductForm);
    $("categoryForm").addEventListener("submit", saveCategory);
    document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));

    if (CFG.WHATSAPP) $("whatsappLink").href = "https://wa.me/" + CFG.WHATSAPP;

    db.auth.onAuthStateChange((_event, session) => {
      state.user = session?.user || null;
      refreshAccount().catch(err => showStatus(err.message, true));
    });

    const { data, error } = await db.auth.getSession();
    if (error) showStatus("Erreur de session : " + error.message, true);
    state.user = data?.session?.user || null;
    await refreshAccount();
    await loadStore();
  }

  async function login() {
    const { error } = await db.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + window.location.pathname }
    });
    if (error) showStatus("Connexion Google impossible : " + error.message, true);
  }

  async function logout() {
    const { error } = await db.auth.signOut();
    if (error) showStatus("Déconnexion impossible : " + error.message, true);
    state.user = null;
    state.isAdmin = false;
    await refreshAccount();
  }

  async function refreshAccount() {
    const user = state.user;
    $("userLabel").textContent = user?.email || "Visiteur";
    $("loginButton").hidden = !!user;
    $("logoutButton").hidden = !user;
    state.isAdmin = false;

    if (user) {
      const { data, error } = await db.from("user_roles")
        .select("role").eq("user_id", user.id).in("role", ["admin", "super_admin"]);
      if (!error) state.isAdmin = (data || []).length > 0;
    }
    $("adminNav").hidden = !state.isAdmin;
    $("admin").hidden = !state.isAdmin;
    if (state.isAdmin) await loadAdminData();
  }

  async function loadStore() {
    showStatus("Chargement des produits…");
    const [cats, prods] = await Promise.all([
      db.from("categories").select("id,nom,actif,ordre").eq("actif", true).order("ordre"),
      db.from("products").select("id,category_id,nom,description,image_url,prix_fcfa,type,actif,stock")
        .eq("actif", true).order("created_at", { ascending: false })
    ]);
    if (cats.error || prods.error) {
      showStatus("Impossible de charger la boutique : " + (cats.error?.message || prods.error?.message), true);
      return;
    }
    state.categories = cats.data || [];
    state.products = prods.data || [];
    fillCategorySelects();
    renderProducts();
    showStatus(state.products.length ? "Boutique chargée." : "La boutique est prête. Aucun produit visible pour le moment.");
  }

  function fillCategorySelects() {
    const filter = $("categoryFilter");
    const form = $("productCategory");
    filter.replaceChildren(new Option("Toutes les catégories", ""));
    form.replaceChildren(new Option("Sans catégorie", ""));
    state.categories.forEach(c => {
      filter.add(new Option(c.nom, c.id));
      form.add(new Option(c.nom, c.id));
    });
  }

  function renderProducts() {
    const grid = $("productGrid");
    grid.replaceChildren();
    const categoryId = $("categoryFilter").value;
    const list = state.products.filter(p => !categoryId || p.category_id === categoryId);
    if (!list.length) {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = "Aucun produit à afficher dans cette catégorie.";
      grid.append(p);
      return;
    }
    list.forEach(product => {
      const card = document.createElement("article");
      card.className = "product-card";
      if (product.image_url) {
        const img = document.createElement("img");
        img.src = product.image_url; img.alt = product.nom; img.loading = "lazy";
        img.onerror = () => img.remove();
        card.append(img);
      }
      const body = document.createElement("div"); body.className = "product-body";
      const title = document.createElement("h3"); title.textContent = product.nom;
      const desc = document.createElement("p"); desc.textContent = product.description || "";
      const price = document.createElement("strong"); price.textContent = fcfa(product.prix_fcfa);
      body.append(title, desc, price); card.append(body); grid.append(card);
    });
  }

  async function loadAdminData() {
    const [products, categories] = await Promise.all([
      db.from("products").select("id,nom,prix_fcfa,actif,slug").order("created_at", { ascending: false }),
      db.from("categories").select("id,nom,actif,slug").order("ordre")
    ]);
    if (products.error || categories.error) {
      showStatus("Panneau admin : " + (products.error?.message || categories.error?.message), true);
      return;
    }
    renderAdminProducts(products.data || []);
    renderAdminCategories(categories.data || []);
  }

  function renderAdminProducts(rows) {
    const root = $("adminProducts"); root.replaceChildren();
    if (!rows.length) { root.textContent = "Aucun produit enregistré."; return; }
    const table = document.createElement("table");
    table.innerHTML = "<thead><tr><th>Produit</th><th>Prix</th><th>Visibilité</th><th>Action</th></tr></thead>";
    const tbody = document.createElement("tbody");
    rows.forEach(p => {
      const tr = document.createElement("tr");
      const name = document.createElement("td"); name.textContent = p.nom;
      const price = document.createElement("td"); price.textContent = fcfa(p.prix_fcfa);
      const active = document.createElement("td"); active.textContent = p.actif ? "Visible" : "Masqué";
      const action = document.createElement("td");
      const edit = document.createElement("button"); edit.className = "small-button"; edit.textContent = "Modifier";
      edit.addEventListener("click", () => editProduct(p.id));
      const toggle = document.createElement("button"); toggle.className = "small-button secondary";
      toggle.textContent = p.actif ? "Masquer" : "Publier";
      toggle.addEventListener("click", () => toggleProduct(p.id, !p.actif));
      action.append(edit, toggle); tr.append(name, price, active, action); tbody.append(tr);
    });
    table.append(tbody); root.append(table);
  }

  function renderAdminCategories(rows) {
    const root = $("adminCategories"); root.replaceChildren();
    if (!rows.length) { root.textContent = "Aucune catégorie."; return; }
    const table = document.createElement("table");
    table.innerHTML = "<thead><tr><th>Catégorie</th><th>État</th></tr></thead>";
    const tbody = document.createElement("tbody");
    rows.forEach(c => {
      const tr = document.createElement("tr");
      const name = document.createElement("td"); name.textContent = c.nom;
      const active = document.createElement("td"); active.textContent = c.actif ? "Active" : "Masquée";
      tr.append(name, active); tbody.append(tr);
    });
    table.append(tbody); root.append(table);
  }

  async function saveProduct(event) {
    event.preventDefault();
    if (!state.isAdmin) return showStatus("Accès administrateur requis.", true);
    const id = $("productId").value;
    const nom = $("productName").value.trim();
    const payload = {
      nom, slug: slugify(nom) + (id ? "" : "-" + Math.random().toString(36).slice(2, 6)),
      prix_fcfa: Number($("productPrice").value),
      category_id: $("productCategory").value || null,
      type: $("productType").value,
      image_url: $("productImage").value.trim() || null,
      description: $("productDescription").value.trim() || null,
      stock: $("productStock").value === "" ? null : Number($("productStock").value),
      actif: $("productActive").checked
    };
    const query = id ? db.from("products").update(payload).eq("id", id) : db.from("products").insert(payload);
    const { error } = await query;
    if (error) return showStatus("Enregistrement impossible : " + error.message, true);
    resetProductForm(); await loadStore(); await loadAdminData();
    showStatus("Produit enregistré.");
  }

  async function editProduct(id) {
    const { data, error } = await db.from("products")
      .select("id,nom,prix_fcfa,category_id,type,image_url,description,stock,actif")
      .eq("id", id).single();
    if (error) return showStatus(error.message, true);
    $("productId").value = data.id; $("productName").value = data.nom || "";
    $("productPrice").value = data.prix_fcfa ?? 0; $("productCategory").value = data.category_id || "";
    $("productType").value = data.type || "digital"; $("productImage").value = data.image_url || "";
    $("productDescription").value = data.description || ""; $("productStock").value = data.stock ?? "";
    $("productActive").checked = !!data.actif;
    $("productName").focus(); window.location.hash = "admin";
  }

  async function toggleProduct(id, actif) {
    const { error } = await db.from("products").update({ actif }).eq("id", id);
    if (error) return showStatus("Modification impossible : " + error.message, true);
    await loadStore(); await loadAdminData(); showStatus("Visibilité du produit mise à jour.");
  }

  function resetProductForm() {
    $("productForm").reset(); $("productId").value = ""; $("productActive").checked = true;
  }

  async function saveCategory(event) {
    event.preventDefault();
    if (!state.isAdmin) return showStatus("Accès administrateur requis.", true);
    const nom = $("categoryName").value.trim();
    const { error } = await db.from("categories").insert({ nom, slug: slugify(nom) + "-" + Math.random().toString(36).slice(2, 6), actif: true });
    if (error) return showStatus("Ajout impossible : " + error.message, true);
    $("categoryForm").reset(); await loadStore(); await loadAdminData(); showStatus("Catégorie ajoutée.");
  }

  function switchTab(tab) {
    $("productsPanel").hidden = tab !== "products";
    $("categoriesPanel").hidden = tab !== "categories";
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  }
})();
