"use strict";
/* Painel pessoal: login único (usuário já criado no Supabase Auth).
   Sem cadastro, sem recuperação de senha, sem área administrativa.
   A segurança real está no RLS da tabela painel_midias. */
const CFG = window.PAINEL_CONFIG || {};
const BASE = String(CFG.SUPABASE_URL || "").replace(/\/$/, "");
const ANON = String(CFG.SUPABASE_ANON_KEY || "");
const $ = (id) => document.getElementById(id);
const PAGE_SIZE = 24;
const CATEGORIES = [
  ["inicio", "Início"], ["manga", "Mangás"], ["filme", "Filmes"],
  ["serie", "Séries"], ["anime", "Animes"], ["estatisticas", "Estatísticas"]
];
const STATUS = ["todos", "em_andamento", "quero", "concluido", "pausado", "abandonado"];
let session = null;
let items = [];
let tab = "inicio";
let statusFilter = "todos";
let page = 1;
let editingId = null;
let busy = false;
let coverBusy = false;

function statusLabel(cat, status) {
  const reading = cat === "manga";
  return {
    todos: "Todos",
    em_andamento: cat === "inicio" ? "Em andamento" : reading ? "Lendo" : "Assistindo",
    quero: cat === "inicio" ? "Na fila" : reading ? "Ler" : "Assistir",
    concluido: "Finalizados", pausado: "Pausados", abandonado: "Abandonados"
  }[status] || status;
}
function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  setTimeout(() => { t.hidden = true; }, 2600);
}
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function configured() {
  return BASE.startsWith("https://") && !BASE.includes("SEU-PROJETO") &&
    ANON.length > 20 && !ANON.includes("SUA_CHAVE");
}

/* ---------- sessão (somente nesta aba do navegador) ---------- */
function saveSession(s) {
  session = s;
  if (s) sessionStorage.setItem("painel_session", JSON.stringify(s));
  else sessionStorage.removeItem("painel_session");
}
function loadSession() {
  try { session = JSON.parse(sessionStorage.getItem("painel_session") || "null"); }
  catch { session = null; }
}
async function authFetch(path, options = {}) {
  const res = await fetch(BASE + path, {
    ...options,
    headers: { apikey: ANON, "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error_description || data.msg || "Falha de autenticação");
  return data;
}
async function refreshSession() {
  if (!session || !session.refresh_token) return false;
  try {
    const data = await authFetch("/auth/v1/token?grant_type=refresh_token", {
      method: "POST", body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    saveSession(data); return true;
  } catch { saveSession(null); return false; }
}

/* ---------- bloqueio temporário de login (cliente) ---------- */
function lockState() {
  try { return JSON.parse(localStorage.getItem("painel_login_lock") || "{}"); }
  catch { return {}; }
}
function registerFailure() {
  const s = lockState(); s.count = (s.count || 0) + 1;
  if (s.count >= 5) { s.until = Date.now() + 5 * 60 * 1000; s.count = 0; }
  localStorage.setItem("painel_login_lock", JSON.stringify(s));
}
function lockedFor() {
  const s = lockState();
  return s.until && s.until > Date.now() ? Math.ceil((s.until - Date.now()) / 1000) : 0;
}

async function login(ev) {
  ev.preventDefault();
  if (busy) return;
  const err = $("loginError"); err.hidden = true;
  if (!configured()) {
    err.textContent = "Configuração pendente: preencha js/config.js (veja o PASSO-A-PASSO.md).";
    err.hidden = false; return;
  }
  const wait = lockedFor();
  if (wait) {
    err.textContent = "Muitas tentativas. Aguarde " + wait + " segundos e tente de novo.";
    err.hidden = false; return;
  }
  busy = true; $("loginButton").disabled = true;
  try {
    const data = await authFetch("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: $("loginEmail").value.trim(), password: $("loginPassword").value })
    });
    localStorage.removeItem("painel_login_lock");
    saveSession(data);
    await enterApp();
  } catch {
    registerFailure();
    err.textContent = "Não foi possível entrar. Confira e-mail e senha e tente novamente.";
    err.hidden = false;
  } finally { busy = false; $("loginButton").disabled = false; }
}
async function logout() {
  try {
    if (session) await fetch(BASE + "/auth/v1/logout", {
      method: "POST",
      headers: { apikey: ANON, Authorization: "Bearer " + session.access_token }
    });
  } catch { /* sessão local é apagada de qualquer forma */ }
  saveSession(null); items = [];
  $("appView").hidden = true; $("loginView").hidden = false;
  $("loginPassword").value = "";
}

/* ---------- dados (REST + RLS) ---------- */
async function api(path, options = {}, retry = true) {
  const res = await fetch(BASE + "/rest/v1/" + path, {
    ...options,
    headers: {
      apikey: ANON,
      Authorization: "Bearer " + (session ? session.access_token : ANON),
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(options.headers || {})
    }
  });
  if (res.status === 401 && retry && await refreshSession()) return api(path, options, false);
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error((data && data.message) || "Erro ao acessar os dados");
  return data;
}
async function loadItems() {
  items = await api("painel_midias?select=*&order=title.asc&limit=2000");
}
async function enterApp() {
  const user = await authFetch("/auth/v1/user", {
    headers: { Authorization: "Bearer " + session.access_token }
  });
  $("userEmail").textContent = user.email ? "· " + user.email : "";
  await loadItems();
  $("loginView").hidden = true; $("appView").hidden = false;
  render();
  fetchMissingCovers(12, true);
}

/* ---------- renderização (somente textContent) ---------- */
function visibleItems() {
  const q = $("searchInput").value.trim().toLowerCase();
  let list = items.filter((i) => tab === "inicio" || i.category === tab);
  if (statusFilter !== "todos") list = list.filter((i) => i.status === statusFilter);
  if (q) list = list.filter((i) =>
    [i.title, i.original_title, i.translated_title].some((v) => (v || "").toLowerCase().includes(q)));
  const sort = $("sortSelect").value;
  list = [...list].sort((a, b) => {
    if (sort === "progress") return (b.progress_current || 0) - (a.progress_current || 0);
    if (sort === "rating") return (b.rating || 0) - (a.rating || 0);
    if (sort === "updated") return String(b.updated_at).localeCompare(String(a.updated_at));
    return a.title.localeCompare(b.title, "pt-BR");
  });
  return list;
}
function card(item) {
  const c = el("article", "card");
  c.tabIndex = 0; c.setAttribute("role", "button");
  c.setAttribute("aria-label", "Editar " + item.title);
  const cover = el("div", "cover");
  if (item.cover_url && /^https:\/\//.test(item.cover_url)) {
    const img = document.createElement("img");
    img.src = item.cover_url; img.alt = "Capa de " + item.title; img.loading = "lazy";
    img.addEventListener("error", () => { img.remove(); cover.textContent = item.title.slice(0, 1).toUpperCase(); });
    cover.appendChild(img);
  } else cover.textContent = item.title.slice(0, 1).toUpperCase();
  const body = el("div", "card-body");
  body.appendChild(el("h3", null, item.title));
  const names = el("div", "names");
  if (item.original_title) names.appendChild(el("div", null, "Original: " + item.original_title));
  if (item.translated_title) names.appendChild(el("div", null, "Traduzido: " + item.translated_title));
  body.appendChild(names);
  const unit = item.category === "manga" ? "Capítulo" : "Episódio";
  const prog = item.progress_current || 0;
  body.appendChild(el("div", "small muted",
    statusLabel(item.category, item.status) + " · " + unit + " " + prog +
    (item.progress_total ? " de " + item.progress_total : "") +
    (item.rating ? " · ★ " + item.rating : "")));
  if (item.progress_total) {
    const bar = el("div", "progressbar"); const fill = el("i");
    fill.style.width = Math.min(100, Math.round(100 * prog / item.progress_total)) + "%";
    bar.appendChild(fill); body.appendChild(bar);
  }
  const foot = el("div", "card-foot");
  foot.appendChild(el("span", "tiny muted", "Toque para editar"));
  const plus = el("button", "plus", "+1");
  plus.type = "button"; plus.title = "Avançar 1 " + unit.toLowerCase();
  plus.addEventListener("click", async (ev) => {
    ev.stopPropagation();
    if (busy) return; busy = true; plus.disabled = true;
    try {
      const updated = await api("painel_midias?id=eq." + item.id, {
        method: "PATCH",
        body: JSON.stringify({ progress_current: prog + 1, status: "em_andamento" })
      });
      Object.assign(item, updated[0]); render(); toast(item.title + ": " + unit.toLowerCase() + " " + (prog + 1));
    } catch (e) { toast(e.message); }
    finally { busy = false; }
  });
  foot.appendChild(plus); body.appendChild(foot);
  c.append(cover, body);
  c.addEventListener("click", () => openModal(item));
  c.addEventListener("keydown", (ev) => { if (ev.key === "Enter") openModal(item); });
  return c;
}
function renderTabs() {
  const nav = $("mainTabs"); nav.replaceChildren();
  for (const [key, label] of CATEGORIES) {
    const b = el("button", key === tab ? "active" : null, label); b.type = "button";
    b.addEventListener("click", () => { tab = key; statusFilter = "todos"; page = 1; render(); });
    nav.appendChild(b);
  }
  const st = $("statusTabs"); st.replaceChildren();
  if (tab === "estatisticas") return;
  const base = items.filter((i) => tab === "inicio" || i.category === tab);
  for (const s of STATUS) {
    const count = s === "todos" ? base.length : base.filter((i) => i.status === s).length;
    const label = statusLabel(tab === "inicio" ? "inicio" : tab === "manga" ? "manga" : "serie", s) + " (" + count + ")";
    const b = el("button", s === statusFilter ? "active" : null, label); b.type = "button";
    b.addEventListener("click", () => { statusFilter = s; page = 1; render(); });
    st.appendChild(b);
  }
}
function renderStats(content) {
  const wrap = el("div", "stats");
  const total = items.length;
  const cards = [["Total de títulos", total]];
  for (const [key, label] of CATEGORIES.slice(1, 5))
    cards.push([label, items.filter((i) => i.category === key).length]);
  for (const s of STATUS.slice(1))
    cards.push([statusLabel("manga", s), items.filter((i) => i.status === s).length]);
  cards.push(["Com capa", items.filter((i) => i.cover_url).length]);
  cards.push(["Sem capa", items.filter((i) => !i.cover_url).length]);
  cards.push(["Capítulos/episódios registrados",
    items.reduce((sum, i) => sum + (i.progress_current || 0), 0)]);
  for (const [label, value] of cards) {
    const d = el("div", "stat"); d.append(el("b", null, String(value)), el("span", "muted", label));
    wrap.appendChild(d);
  }
  content.appendChild(wrap);
}
function render() {
  renderTabs();
  const content = $("content"); content.replaceChildren();
  if (tab === "estatisticas") {
    renderStats(content);
    $("pageInfo").textContent = ""; $("prevPage").disabled = true; $("nextPage").disabled = true;
    return;
  }
  const list = visibleItems();
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  if (page > pages) page = pages;
  const slice = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  if (!slice.length) content.appendChild(el("p", "muted", "Nenhum título aqui ainda."));
  const grid = el("div", "grid");
  for (const item of slice) grid.appendChild(card(item));
  content.appendChild(grid);
  $("pageInfo").textContent = "Página " + page + " de " + pages + " · " + list.length + " títulos";
  $("prevPage").disabled = page <= 1; $("nextPage").disabled = page >= pages;
}

/* ---------- modal de edição ---------- */
function openModal(item) {
  editingId = item ? item.id : null;
  $("modalTitle").textContent = item ? "Editar título" : "Adicionar título";
  $("fTitle").value = item ? item.title : "";
  $("fOriginal").value = item ? (item.original_title || "") : "";
  $("fTranslated").value = item ? (item.translated_title || "") : "";
  $("fCategory").value = item ? item.category : (tab === "inicio" || tab === "estatisticas" ? "manga" : tab);
  $("fStatus").value = item ? item.status : "quero";
  $("fProgress").value = item ? (item.progress_current ?? 0) : 0;
  $("fTotal").value = item && item.progress_total != null ? item.progress_total : "";
  $("fSeason").value = item && item.season != null ? item.season : "";
  $("fRating").value = item && item.rating != null ? item.rating : "";
  $("fCover").value = item ? (item.cover_url || "") : "";
  $("fNote").value = item ? (item.note || "") : "";
  $("deleteButton").hidden = !item;
  $("modalOverlay").hidden = false;
  $("fTitle").focus();
}
function closeModal() { $("modalOverlay").hidden = true; editingId = null; }
function formData() {
  const num = (id) => { const v = $(id).value; return v === "" ? null : Math.max(0, parseInt(v, 10) || 0); };
  const cover = $("fCover").value.trim();
  return {
    title: $("fTitle").value.trim().slice(0, 300),
    original_title: $("fOriginal").value.trim().slice(0, 300) || null,
    translated_title: $("fTranslated").value.trim().slice(0, 300) || null,
    category: $("fCategory").value,
    status: $("fStatus").value,
    progress_current: num("fProgress") || 0,
    progress_total: num("fTotal"),
    season: num("fSeason"),
    rating: num("fRating") ? Math.min(5, Math.max(1, num("fRating"))) : null,
    cover_url: /^https:\/\//.test(cover) ? cover.slice(0, 1000) : null,
    note: $("fNote").value.trim().slice(0, 2000) || null
  };
}
async function saveModal() {
  if (busy) return false;
  const data = formData();
  if (!data.title) { toast("Informe o título."); return false; }
  busy = true; $("saveButton").disabled = true;
  try {
    if (editingId) {
      const updated = await api("painel_midias?id=eq." + editingId, {
        method: "PATCH", body: JSON.stringify(data)
      });
      const idx = items.findIndex((i) => i.id === editingId);
      if (idx >= 0) items[idx] = updated[0];
    } else {
      const created = await api("painel_midias", { method: "POST", body: JSON.stringify(data) });
      items.push(created[0]);
      if (!created[0].cover_url) fetchCoverFor(created[0]);
    }
    closeModal(); render(); toast("Alterações salvas automaticamente.");
    return true;
  } catch (e) { toast(e.message); return false; }
  finally { busy = false; $("saveButton").disabled = false; }
}

/* ---------- capas: AniList e MangaDex, com ritmo limitado ---------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function coverFromAniList(name) {
  const query = "query($s:String){Media(search:$s,type:MANGA){coverImage{extraLarge large}}}";
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { s: name } })
  });
  if (!res.ok) return null;
  const data = await res.json();
  const img = data && data.data && data.data.Media && data.data.Media.coverImage;
  return img ? (img.extraLarge || img.large) : null;
}
async function coverFromMangaDex(name) {
  const url = "https://api.mangadex.org/manga?limit=1&title=" + encodeURIComponent(name) +
    "&includes[]=cover_art";
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const manga = data && data.data && data.data[0];
  if (!manga) return null;
  const rel = (manga.relationships || []).find((r) => r.type === "cover_art");
  const file = rel && rel.attributes && rel.attributes.fileName;
  return file ? "https://uploads.mangadex.org/covers/" + manga.id + "/" + file + ".512.jpg" : null;
}
async function fetchCoverFor(item) {
  const names = [item.original_title, item.title, item.translated_title].filter(Boolean);
  for (const name of names) {
    const url = await coverFromAniList(name).catch(() => null) ||
      await coverFromMangaDex(name).catch(() => null);
    if (url && /^https:\/\//.test(url)) {
      const updated = await api("painel_midias?id=eq." + item.id, {
        method: "PATCH", body: JSON.stringify({ cover_url: url })
      });
      Object.assign(item, updated[0]);
      return true;
    }
    await sleep(700);
  }
  return false;
}
async function fetchMissingCovers(limit = 30, silent = false) {
  if (coverBusy || !session) return;
  const missing = items.filter((i) => i.category === "manga" && !i.cover_url).slice(0, limit);
  if (!missing.length) { if (!silent) toast("Todos os mangás já têm capa."); return; }
  coverBusy = true; $("coverButton").disabled = true;
  let found = 0;
  try {
    for (const item of missing) {
      if (await fetchCoverFor(item).catch(() => false)) found++;
      await sleep(800);
    }
    render();
    if (!silent || found) toast("Capas encontradas: " + found + " de " + missing.length + " nesta leva.");
  } finally { coverBusy = false; $("coverButton").disabled = false; }
}

/* ---------- eventos ---------- */
$("loginForm").addEventListener("submit", login);
$("logoutButton").addEventListener("click", logout);
$("addButton").addEventListener("click", () => openModal(null));
$("coverButton").addEventListener("click", () => fetchMissingCovers(30, false));
$("searchInput").addEventListener("input", () => { page = 1; render(); });
$("sortSelect").addEventListener("change", () => { page = 1; render(); });
$("prevPage").addEventListener("click", () => { if (page > 1) { page--; render(); } });
$("nextPage").addEventListener("click", () => { page++; render(); });
$("editForm").addEventListener("submit", (ev) => { ev.preventDefault(); saveModal(); });
$("modalClose").addEventListener("click", () => saveModal());
$("cancelButton").addEventListener("click", closeModal);
$("modalOverlay").addEventListener("click", (ev) => {
  if (ev.target === $("modalOverlay")) saveModal();
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && !$("modalOverlay").hidden) saveModal();
});
$("deleteButton").addEventListener("click", async () => {
  if (!editingId || busy) return;
  if (!confirm("Excluir este título do painel?")) return;
  busy = true;
  try {
    await api("painel_midias?id=eq." + editingId, { method: "DELETE" });
    items = items.filter((i) => i.id !== editingId);
    closeModal(); render(); toast("Título excluído.");
  } catch (e) { toast(e.message); }
  finally { busy = false; }
});

/* ---------- início ---------- */
loadSession();
if (session && configured()) {
  enterApp().catch(async () => {
    if (await refreshSession()) enterApp().catch(() => logout());
    else logout();
  });
}
