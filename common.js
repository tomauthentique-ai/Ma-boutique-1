const db = supabase.createClient(CFG.URL, CFG.KEY || "missing-key");
const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const fcfa = n => Number(n).toLocaleString("fr-FR").replace(/\u202f/g, " ") + " FCFA";
const imgOk = u => /^https?:\/\//i.test(u || "");
const loginBtn = () => { const b = el("button", "btn", "Connexion Google"); b.onclick = () => db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.href.split("#")[0] } }); return b; };
