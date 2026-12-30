# Passo a passo — colocar o Painel de Mangás e Mídias no ar

Siga na ordem. Tempo estimado: 30 a 45 minutos. Você não precisa me passar nenhuma senha em nenhum momento.

## Antes de começar, entenda o desenho

- **Repositório GitHub novo e separado** (`painel-midias`), só com o código do site.
- **Banco reaproveitado**: o mesmo projeto Supabase do Controle Pessoal, com uma tabela nova e isolada, `painel_midias`. Nada do finanças é alterado.
- **Login único**: um usuário criado por você no Supabase Auth. O site não tem cadastro.
- O repositório será **público** porque o GitHub Pages gratuito pede isso. Isso é seguro aqui porque: (1) no código só vai a chave *publishable*, que é pública por design; (2) a proteção real é o RLS no banco — sem login, ninguém lê nem grava; (3) sua lista de mangás **não** vai para o repositório (a pasta `dados/` está no `.gitignore`).

---

## 1. Criar o repositório no GitHub

1. Entre no GitHub e clique em **New repository**.
2. Nome: `painel-midias`. Visibilidade: **Public**. Não marque “Add a README” (já temos um).
3. Crie o repositório vazio.

## 2. Preencher a configuração do site

1. No Supabase, abra o projeto do **Controle Pessoal** → **Settings → API**.
2. Copie a **Project URL** e a chave **publishable** (ou *anon*).
3. Abra `js/config.js` desta pasta e troque os dois placeholders:
   - `https://SEU-PROJETO.supabase.co` → sua Project URL
   - `SUA_CHAVE_PUBLISHABLE_AQUI` → sua chave publishable
4. **Nunca** coloque a chave secreta (*secret/service role*) em nenhum arquivo.

## 3. Subir os arquivos para o repositório

Suba tudo desta pasta, **exceto a pasta `dados/`** (o `.gitignore` já bloqueia, mas confira).

- Pelo site do GitHub: **Add file → Upload files**, arraste os arquivos e pastas (`index.html`, `css/`, `js/`, `supabase/`, `.github/`, `tests/`, `README.md`, `PASSO-A-PASSO.md`, `PARA-O-CHAT-DEV-FINANCAS.txt`, `.gitignore`).
- Atenção: pastas que começam com ponto (`.github`) às vezes não sobem pelo arrastar. Se faltar, crie os arquivos manualmente em **Add file → Create new file** com o caminho `.github/workflows/deploy-pages.yml` e `.github/workflows/keep-alive.yml`, colando o conteúdo.
- Confira no repositório se **não** existe pasta `dados/` nem arquivo com sua lista de mangás.

## 4. Criar a tabela no Supabase (sem tocar no finanças)

1. No projeto do Controle Pessoal: **SQL Editor → New query**.
2. Cole todo o conteúdo de `supabase/01-criar-tabela-painel.sql` e clique em **Run**.
3. Ele cria só a tabela `painel_midias`, liga o RLS, tira acesso do anônimo e cria as 4 policies por `auth.uid()`.
4. Confira o resultado das consultas no fim do script:
   - `relrowsecurity` e `relforcerowsecurity` = `true`
   - 4 policies, todas com `auth.uid() = user_id`
   - nenhum grant para `anon`

## 5. Usuário de login do painel

Você tem duas opções:

- **Usuário separado só para o painel (recomendado):** em **Authentication → Users → Add user**, crie um usuário com um e-mail seu e uma senha forte, só para o painel. Vantagem: se a senha vazar num PC alheio, o finanças não é afetado, porque esse usuário não tem acesso às tabelas do finanças (elas são trancadas por `auth.uid()` do seu usuário principal). Desvantagem: mais uma senha para guardar.
- **Mesmo usuário do finanças:** funciona, mas a senha que você digitar em PC de outra pessoa é a mesma do seu controle financeiro. Não recomendo.

E o mais importante: em **Authentication → Providers → Email**, deixe **“Allow new users to sign up” desligado**, para ninguém criar conta sozinho. O site nem tem tela de cadastro, mas o banco também fica trancado.

## 6. Importar os 358 mangás

1. Abra `dados/02-importar-mangas.sql` (arquivo local, fora do GitHub).
2. Troque `SEU-EMAIL-AQUI` pelo e-mail do usuário do painel (o do passo 5).
3. Cole no **SQL Editor** e clique em **Run**.
4. A conferência no fim deve mostrar **358** títulos: 142 Lendo (`em_andamento`), 196 Ler (`quero`), 12 Finalizados (`concluido`), 8 Pausados (`pausado`).
5. Rodar de novo não duplica: mantém o maior progresso de cada título.

## 7. Ativar o GitHub Pages

1. No repositório: **Settings → Pages**.
2. Em **Build and deployment → Source**, escolha **GitHub Actions**.
3. Vá em **Actions** e confira se “Publicar no GitHub Pages” rodou verde. Se não rodou, abra o workflow e clique em **Run workflow**.
4. O site fica em `https://myttoz.github.io/painel-midias/`.

## 8. Cadastrar os secrets do keep-alive

1. No repositório: **Settings → Secrets and variables → Actions → New repository secret**.
2. Crie `SUPABASE_URL` com a Project URL e `SUPABASE_ANON_KEY` com a chave publishable.
3. Vá em **Actions → “Manter Supabase acordado (keep-alive)” → Run workflow**.
4. Abra o log e confira: `GET /auth/v1/health -> HTTP 200`. Esse 200 é a prova de que o ping acorda o projeto. A segunda linha, da tabela, pode dar 401/403 sem login — isso é o RLS funcionando, não é erro.
5. Depois disso ele roda sozinho segundas e quintas. Lembrete: o GitHub desliga workflows agendados após ~60 dias sem commits no repositório; se acontecer, rode manualmente ou faça um commit qualquer para reativar. O keep-alive do finanças continua existindo e os dois se reforçam.

## 9. Testar o site

1. Abra o link do Pages numa janela anônima.
2. Tente entrar com senha errada: a mensagem deve ser genérica, sem dizer se o e-mail existe.
3. Entre com o usuário do painel: os 358 mangás devem aparecer, e as capas começam a ser buscadas sozinhas em levas (botão “Buscar capas que faltam” acelera).
4. Clique num card, mude o capítulo, clique fora da janela: deve salvar e mostrar a confirmação.
5. Teste o **+1** no card, a busca pelo nome traduzido, as abas e **Estatísticas**.
6. Clique em **Sair** e recarregue: deve voltar para a tela de login, sem dados.
7. Sem login, tente abrir o site e clicar em cantos vazios da tela: nada deve acontecer além da tela de login. Não existe atalho escondido.

## 10. Checklist de segurança final

- [ ] Repositório sem a pasta `dados/` e sem nenhum arquivo com sua lista
- [ ] `js/config.js` só com URL e chave publishable (nenhuma chave secreta em lugar nenhum)
- [ ] Cadastro público desligado no Supabase Auth
- [ ] Usuário do painel separado do usuário do finanças
- [ ] SQL de conferência: RLS ligado, 4 policies, zero grant para `anon`
- [ ] Keep-alive rodado na mão com `HTTP 200` no log
- [ ] Login errado dá mensagem genérica; logout volta para a tela de login

---

## Se algo der errado

- **Site abre, mas login falha com erro de rede:** o projeto Supabase pode ter pausado. Entre no painel do Supabase e clique em **Restore project**, aguarde 1 minuto e teste de novo. Depois confira se o keep-alive está ativo.
- **Login diz que não foi possível entrar, com senha certa:** confira se o usuário foi criado neste projeto (Controle Pessoal), se o e-mail está confirmado no Auth e se `js/config.js` aponta para a URL certa.
- **Entrou, mas a lista está vazia:** a importação foi feita para outro e-mail, ou não rodou. Refaça o passo 6 com o e-mail exato do usuário do painel.
- **Pages deu 404:** confira se a Source está em GitHub Actions e se o workflow de publicação rodou verde.
- **Keep-alive vermelho:** abra o log. Se o health não deu 200, confira os secrets `SUPABASE_URL`/`SUPABASE_ANON_KEY`.

## Como desfazer (sem afetar o finanças)

O painel é isolado: para remover tudo, basta apagar o repositório `painel-midias` no GitHub e, no SQL Editor, rodar `drop table public.painel_midias;`. Isso não toca em nenhuma tabela, policy ou dado do Controle Pessoal. O usuário do painel pode ser apagado em **Authentication → Users**.
