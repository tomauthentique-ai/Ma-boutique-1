(() => {
  if (!window.supabase || !window.CFG) {
    console.error("Supabase ou CFG introuvable. Vérifiez l'ordre des scripts dans index.html.");
    return;
  }
  window.db = window.supabase.createClient(window.CFG.URL, window.CFG.KEY);
  window.$ = (id) => document.getElementById(id);
  window.fcfa = (n) => Number(n || 0).toLocaleString("fr-FR") + " FCFA";
  window.slugify = (s) => String(s || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  window.showStatus = (message, isError = false) => {
    const box = $("status");
    if (!box) return;
    box.textContent = message;
    box.classList.toggle("error", !!isError);
    box.hidden = false;
  };
})();
