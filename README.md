# Óculos: vendas e estoque

Sistema pessoal para controlar estoque, compras e vendas de óculos de sol. Funciona no celular e no computador, e pode ser instalado como aplicativo.

## Colocar no ar (uma vez só)

### 1. Banco de dados (Supabase)

1. Crie uma conta e um projeto em <https://supabase.com>. Na região, escolha São Paulo.
2. No menu **SQL Editor**, abra uma consulta nova, cole **todo** o conteúdo de [`supabase/migrations/20261223000000_inicial.sql`](supabase/migrations/20261223000000_inicial.sql) e clique em **Run**. Rode uma vez só.
3. Em **Authentication → Users → Add user**, crie o seu usuário com e-mail e senha e marque a confirmação automática do e-mail.
4. Nas configurações de **Authentication** (Sign In / Providers), **desligue** a opção que permite novos cadastros.
5. Nas configurações do projeto, copie a **URL** e a chave pública (**publishable** ou **anon**).

> Nunca use a chave `service_role` / `secret` aqui: ela ignora todas as proteções. A chave pública pode ficar no site, porque o banco só mostra os dados para quem fez login.

### 2. Site (GitHub Pages)

Neste repositório:

1. **Settings → Pages → Source**: escolha **GitHub Actions**.
2. **Settings → Secrets and variables → Actions → aba Variables → New repository variable**. Crie as duas:
   - `VITE_SUPABASE_URL`: a URL do projeto
   - `VITE_SUPABASE_ANON_KEY`: a chave pública
3. **Actions → Testar e publicar → Run workflow**.

O endereço aparece em **Settings → Pages**. No plano gratuito do GitHub, o Pages só funciona com repositório público. Seus dados ficam no Supabase, não aqui.

### 3. No celular

Abra o endereço, entre com seu e-mail e senha e use **Adicionar à tela inicial**. Em **Mais → Ajustes**, informe a taxa do cartão.

## Como as contas funcionam

- **Dinheiro** é guardado em centavos inteiros.
- **Custo médio ponderado**: cada entrada recalcula o custo, e cada venda grava o custo daquele momento.
- **Compras**: frete e impostos são divididos entre os itens pelo valor. O estoque só aumenta ao registrar o recebimento, que pode ser parcial.
- **Lucro** = vendas − custo − taxa do cartão. Defeitos, brindes e perdas aparecem separados.
- **Fiado** conta no faturamento na data da venda. A taxa do cartão entra quando o pagamento é recebido em cartão.
- **Trocas** ajustam a venda original. Peça devolvida com defeito não volta ao estoque.
- **Cancelar** devolve as peças ao estoque e tira a venda dos relatórios.
- Nada é apagado: produtos, cores e links são arquivados.
- É preciso internet para consultar e registrar.

## Rodar no computador

Precisa do Node 22 ou mais novo.

```
npm install
cp .env.example .env   # preencha com os dados do Supabase
npm run dev
npm test               # testa as regras do banco em um Postgres embutido
```

Mudanças no banco: crie um arquivo novo em `supabase/migrations`; não edite o que já foi rodado.
