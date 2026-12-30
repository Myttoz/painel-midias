# 🌙 Painel de Mangás e Mídias

![Status](https://img.shields.io/badge/status-uso%20pessoal-purple)
![Acesso](https://img.shields.io/badge/acesso-restrito%20ao%20dono-pink)
![Hospedagem](https://img.shields.io/badge/GitHub%20Pages-gratuito-blue)
![Banco](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-green)

Painel pessoal para acompanhar mangás, filmes, séries e animes: o que estou lendo/assistindo, o que quero ver, o que já finalizei e o que está pausado — com capítulo atual, nome original, nome traduzido e capa.

## 🔗 Acesse o site

👉 **https://myttoz.github.io/painel-midias/**

> O acesso é restrito ao dono. Não existe cadastro público: só entra quem já tem usuário criado no Supabase Auth.

## ✨ Conteúdo

- 📚 **Mangás** com status Lendo, Ler, Finalizados, Pausados e Abandonados
- 🎬 **Filmes, séries e animes** com Assistindo, Assistir e Finalizados
- 🏷️ **Nome Original e Nome Traduzido** em cada título, com busca pelos dois
- 🖼️ **Capas** buscadas automaticamente (AniList e MangaDex)
- 👆 Card clicável abre a edição; clicar fora salva automaticamente
- ➕ Botão **+1 capítulo** direto no card
- 📊 Aba **Estatísticas** com totais por categoria e status
- 🔎 Busca, ordenação e paginação

## 🔒 Privacidade e segurança

- Login único, sem tela de criar conta e sem área administrativa.
- Os dados ficam no Supabase, protegidos por **Row Level Security (RLS)**: cada usuário só acessa as próprias linhas, e quem não está logado não lê nem grava nada.
- No código só vai a chave pública (*publishable*), que é pública por design. Nenhuma chave secreta é usada no site.
- Este repositório contém apenas o código do painel. A lista pessoal de títulos não fica aqui.

## 🛠️ Como funciona

Site estático (HTML, CSS e JavaScript puro) publicado no GitHub Pages, conversando direto com a API do Supabase. Um workflow do GitHub Actions mantém o projeto gratuito acordado, batendo no endpoint de saúde da API duas vezes por semana.

## 🙏 Créditos

- Capas e metadados: [AniList](https://anilist.co) e [MangaDex](https://mangadex.org)
- Banco e autenticação: [Supabase](https://supabase.com)
- Hospedagem: [GitHub Pages](https://pages.github.com)

Feito por [@Myttoz](https://github.com/Myttoz) para uso pessoal. 🌙
