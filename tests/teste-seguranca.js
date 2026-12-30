"use strict";
/* Testes estáticos de segurança/qualidade. Rode: node tests/teste-seguranca.js
   Não acessa rede nem o Supabase real. */
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
let failures = 0;
function check(name, ok) {
  console.log((ok ? "OK    " : "FALHOU") + " " + name);
  if (!ok) failures++;
}
function read(rel) { return fs.readFileSync(path.join(root, rel), "utf8"); }
function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "dados" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}
const files = walk(root).filter((f) =>
  !f.endsWith("teste-seguranca.js") && /\.(html|css|js|yml|sql)$/.test(f));
const allText = files.map((f) => fs.readFileSync(f, "utf8")).join("\n");
const html = read("index.html");
const css = read("css/style.css");
const app = read("js/app.js");
const config = read("js/config.js");
const sql = read("supabase/01-criar-tabela-painel.sql");
const keepAlive = read(".github/workflows/keep-alive.yml");
const deploy = read(".github/workflows/deploy-pages.yml");
const gitignore = read(".gitignore");

// Segredos nunca no código público
check("sem chave secreta no projeto", !/sb_secret_|service_role|BEGIN PRIVATE KEY|postgres:\/\//.test(allText));
check("config com placeholders marcados", config.includes("SEU-PROJETO") && config.includes("SUA_CHAVE_PUBLISHABLE_AQUI"));
check("config avisa para nunca usar chave secreta", /NUNCA/.test(config));

// Login único, sem cadastro/admin/bypass
check("sem tela de cadastro", !/criar conta|cadastre-se|sign ?up/i.test(html));
check("sem esqueci minha senha", !/esqueci/i.test(html));
check("sem rota ou papel admin", !/\/admin|is_admin|role\s*[:=]\s*["']admin/i.test(app));
check("sem bypass por clique em canto vazio", !/clickCount|secretClick|easter/i.test(app));
check("erro de login genérico", app.includes("Confira e-mail e senha"));
check("bloqueio temporário após tentativas", app.includes("painel_login_lock"));
check("logout visível", html.includes("logoutButton"));
check("sessão só na aba (sessionStorage)", app.includes("sessionStorage"));

// XSS e qualidade de modal (lições dos projetos anteriores)
check("sem innerHTML", !app.includes("innerHTML"));
check("sem eval/new Function", !/\beval\s*\(|new Function/.test(app));
check("sem backdrop-filter blur", !/backdrop-filter\s*:\s*blur/.test(css));
check("sem transition: all", !css.includes("transition: all"));
check("sem mix-blend-mode", !css.includes("mix-blend-mode"));
check("modal sem animação de abertura", !/\.modal\s*\{[^}]*animation/.test(css));
check("CSP em meta", html.includes("Content-Security-Policy"));
check("duplo clique protegido (busy)", app.includes("if (busy) return"));

// SQL: RLS real, anon sem acesso, só a tabela nova
check("SQL cria só painel_midias", /create table if not exists public\.painel_midias/.test(sql) &&
  !/create table(?! if not exists public\.painel_midias)/.test(sql));
check("SQL habilita e força RLS", sql.includes("enable row level security") && sql.includes("force row level security"));
check("SQL revoga anon", sql.includes("revoke all on public.painel_midias from anon"));
check("SQL sem grant para anon", !/grant[^;]*to anon/i.test(sql));
check("SQL policies por auth.uid()", (sql.match(/auth\.uid\(\) = user_id/g) || []).length >= 5);
check("SQL não toca tabelas do finanças", !/lancamentos/i.test(sql));

// Workflows
check("keep-alive usa /auth/v1/health exigindo 200",
  keepAlive.includes("/auth/v1/health") && keepAlive.includes('!= "200"'));
check("keep-alive não usa raiz /rest/v1/ como ping", !/\/rest\/v1\/"/.test(keepAlive));
check("keep-alive cron seg/qui", keepAlive.includes("0 6 * * 1,4"));
check("deploy com nome de artefato único", deploy.includes("github.run_id") && deploy.includes("github.run_attempt"));
check("workflows com permissions mínimos", keepAlive.includes("contents: read") && deploy.includes("contents: read"));

// Dados pessoais fora do GitHub
check(".gitignore cobre dados/", gitignore.includes("dados/"));
check(".gitignore cobre .env e dumps", gitignore.includes(".env") && gitignore.includes("*.dump"));

console.log(failures ? "\n" + failures + " teste(s) falharam." : "\nTodos os testes passaram.");
process.exit(failures ? 1 : 0);
