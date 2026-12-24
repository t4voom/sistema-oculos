# Óculos: vendas e estoque

Sistema pessoal para controlar estoque, compras e vendas de óculos de sol. Funciona no celular e no computador, e pode ser instalado como aplicativo.

## Usar

Abra <https://t4voom.github.io/sistema-oculos/> no celular e escolha **Adicionar à tela inicial**. Sem conta e sem senha.

- **Os dados ficam só no aparelho**, dentro do navegador. Cada aparelho tem os seus; não há sincronização.
- **Faça backup** em **Mais → Ajustes e backup**, de preferência toda semana, e guarde o arquivo fora do celular. Limpar os dados do navegador apaga tudo, e só o backup traz de volta.
- Quem usar o seu aparelho desbloqueado consegue ver as vendas.
- Depois da primeira abertura, funciona sem internet.
- Use uma aba por vez.

A publicação é automática a cada envio para a `main` (em **Settings → Pages**, a origem precisa ser **GitHub Actions**).

## Como as contas funcionam

- **Dinheiro** é guardado em centavos inteiros.
- **Custo médio ponderado**: cada entrada recalcula o custo, e cada venda grava o custo daquele momento.
- **Compras**: escolha as quantidades, acompanhe as etapas e, ao chegar, o estoque aumenta. Frete e impostos são divididos entre as peças.
- **Paguei** vem do preço do link de compra. Mudar o preço no link atualiza o estoque atual, não o lucro das vendas já feitas.
- **Lucro** = vendas − custo − taxas (cartão ou plataforma). Embalagem, anúncios e impostos sobre a venda não entram. Defeitos, brindes e perdas aparecem separados.
- **Fiado** conta no faturamento na data da venda. A taxa do cartão entra quando o pagamento é recebido em cartão.
- **Shopee e Mercado Livre**: a taxa é estimada pela tabela de **Ajustes** e pode ser corrigida em cada venda.
- **Corrigir quanto paguei** muda o estoque atual, não o lucro das vendas já feitas.
- **Trocas** ajustam a venda original. Peça devolvida com defeito não volta ao estoque.
- **Cancelar** devolve as peças ao estoque e tira a venda dos relatórios.
- Nada é apagado: produtos, cores e links são arquivados.

## Rodar no computador

Precisa do Node 22 ou mais novo.

```
npm install
npm run dev
npm test               # testa as regras do banco 
```

O banco é um Postgres embutido no navegador ([PGlite](https://pglite.dev)). Para mudá-lo, crie um arquivo novo em `banco/` e acrescente-o à lista de `src/banco.ts`; não edite os que já existem.
