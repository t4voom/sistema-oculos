-- Onde vendeu (com a taxa da plataforma), último custo conhecido, correção de custo e lembrete de backup.
begin;

alter table public.vendas
  add column canal text not null default 'direto' check (canal in ('direto', 'shopee', 'mercado_livre')),
  add column taxa_canal_centavos bigint not null default 0 check (taxa_canal_centavos >= 0),
  drop constraint vendas_forma_check,
  add constraint vendas_forma_check check (forma in ('pix', 'dinheiro', 'cartao', 'fiado', 'plataforma'));
alter table public.pagamentos
  drop constraint pagamentos_forma_check,
  add constraint pagamentos_forma_check check (forma in ('pix', 'dinheiro', 'cartao', 'plataforma'));
alter table public.configuracoes
  add column taxas_canais jsonb, -- nulo = tabela padrão do sistema
  add column ultimo_backup_em timestamptz;
grant insert (taxas_canais, ultimo_backup_em), update (taxas_canais, ultimo_backup_em) on public.configuracoes to authenticated;

-- Correção de custo muda só o valor do estoque, sem mexer na quantidade.
alter table public.movimentacoes
  drop constraint movimentacoes_quantidade_check,
  drop constraint movimentacoes_motivo_check,
  add constraint movimentacoes_motivo_check check (motivo in ('estoque_inicial', 'compra', 'venda', 'troca', 'cancelamento',
    'defeito', 'brinde', 'perda', 'ajuste', 'correcao_custo')),
  add constraint movimentacoes_quantidade_check check ((quantidade = 0) = (motivo = 'correcao_custo'));

alter table public.variantes add column ultimo_custo_centavos bigint check (ultimo_custo_centavos >= 0);
grant insert (ultimo_custo_centavos) on public.variantes to authenticated;

-- Guarda o custo quando a última peça sai, para a próxima compra não começar do zero.
create function public._guardar_custo() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.quantidade = 0 and old.quantidade > 0 then
    new.ultimo_custo_centavos := round(old.valor_estoque_centavos::numeric / old.quantidade);
  end if;
  return new;
end $$;
create trigger guardar_custo before update on public.variantes for each row execute function public._guardar_custo();

-- Recupera o último custo pelo histórico (dados ou backups anteriores a esta versão).
create function public._preencher_custos() returns void
language sql set search_path = '' as $$
  update public.variantes v set ultimo_custo_centavos = (
    select round(m.valor_centavos::numeric / m.quantidade) from public.movimentacoes m
    where m.variante_id = v.id and m.quantidade <> 0 order by m.id desc limit 1)
  where v.ultimo_custo_centavos is null and v.quantidade = 0
$$;
select public._preencher_custos();

create or replace view public.vw_estoque with (security_invoker = true) as
select v.id, v.produto_id, p.nome as produto, p.marca, v.cor, v.foto_path, v.estoque_minimo,
       v.quantidade, v.valor_estoque_centavos,
       case when v.quantidade > 0 then round(v.valor_estoque_centavos::numeric / v.quantidade)::bigint end as custo_medio_centavos,
       p.preco_centavos, p.uv_confirmado, p.polarizado,
       (v.estoque_minimo > 0 and v.quantidade <= v.estoque_minimo) as estoque_baixo,
       (v.arquivada_em is null and p.arquivado_em is null) as ativo,
       -- o que foi pago por peça: custo médio atual ou, sem estoque, o último conhecido
       coalesce(case when v.quantidade > 0 then round(v.valor_estoque_centavos::numeric / v.quantidade)::bigint end,
                v.ultimo_custo_centavos) as custo_centavos
from public.variantes v join public.produtos p on p.id = v.produto_id;

create or replace view public.vw_vendas with (security_invoker = true) as
select v.id, v.data, v.cliente, v.forma, v.vencimento, v.desconto_centavos, v.observacao, v.cancelada_em, v.criado_em,
       i.descricao, i.pecas, i.total as total_centavos, i.custo as custo_centavos,
       (coalesce(g.taxa, 0) + v.taxa_canal_centavos)::bigint as taxa_centavos,
       coalesce(g.pago, 0)::bigint as pago_centavos,
       (i.total - coalesce(g.pago, 0))::bigint as saldo_centavos,
       (i.total - i.custo - coalesce(g.taxa, 0) - v.taxa_canal_centavos)::bigint as lucro_centavos,
       v.canal
from public.vendas v
cross join lateral (
  select sum(x.quantidade - x.quantidade_devolvida)::integer as pecas,
         sum(x.total_centavos - x.total_devolvido_centavos)::bigint as total,
         sum(x.custo_centavos - x.custo_devolvido_centavos)::bigint as custo,
         string_agg((x.quantidade - x.quantidade_devolvida) || 'x ' || p.nome || ' ' || c.cor, ', ' order by p.nome, c.cor)
           filter (where x.quantidade > x.quantidade_devolvida) as descricao
  from public.venda_itens x
  join public.variantes c on c.id = x.variante_id
  join public.produtos p on p.id = c.produto_id
  where x.venda_id = v.id
) i
left join lateral (
  select sum(valor_centavos) as pago, sum(taxa_centavos) as taxa from public.pagamentos where venda_id = v.id
) g on true;

create or replace function public._pagar(p_user uuid, p_venda uuid, p_valor bigint, p_forma text, p_data date) returns void
language plpgsql set search_path = '' as $$
declare v_bp integer := 0;
begin
  if p_forma is null or p_forma not in ('pix', 'dinheiro', 'cartao', 'plataforma') then
    raise exception 'Escolha a forma de pagamento.';
  end if;
  if p_forma = 'cartao' and p_valor > 0 then
    select taxa_cartao_bp into v_bp from public.configuracoes where user_id = p_user;
  end if;
  insert into public.pagamentos (user_id, venda_id, data, forma, valor_centavos, taxa_centavos)
  values (p_user, p_venda, p_data, p_forma, p_valor, round(p_valor::numeric * coalesce(v_bp, 0) / 10000));
end $$;

drop function public.registrar_venda(uuid, jsonb, text, date, text, bigint, date, bigint, text, text, boolean);
create function public.registrar_venda(p_id uuid, p_itens jsonb, p_forma text, p_data date default null,
  p_cliente text default null, p_desconto bigint default 0, p_vencimento date default null,
  p_entrada bigint default 0, p_entrada_forma text default null, p_observacao text default null,
  p_ciente_uv boolean default false, p_canal text default 'direto', p_taxa_canal bigint default 0) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public._usuario();
  v_data date := coalesce(p_data, public.hoje_sp());
  v_desc bigint := coalesce(p_desconto, 0);
  v_ent bigint := coalesce(p_entrada, 0);
  v_taxa bigint := case when p_canal = 'direto' then 0 else coalesce(p_taxa_canal, 0) end;
  bruto numeric; total bigint; acumulado numeric := 0; distribuido bigint := 0; parte bigint; custo bigint;
  r record;
begin
  if exists (select 1 from public.vendas where id = p_id and user_id = u) then return p_id; end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Adicione pelo menos um item à venda.';
  end if;
  if v_data > public.hoje_sp() then raise exception 'A data da venda não pode ser no futuro.'; end if;
  if p_forma = 'fiado' and coalesce(btrim(p_cliente), '') = '' then
    raise exception 'Informe o nome do cliente para vender fiado.';
  end if;

  select sum(i.quantidade::numeric * i.preco_centavos) into bruto
    from jsonb_to_recordset(p_itens) as i(quantidade integer, preco_centavos bigint);
  if v_desc < 0 or v_desc > coalesce(bruto, 0) then raise exception 'O desconto não pode ser maior que a venda.'; end if;
  total := bruto - v_desc;
  if v_ent < 0 or v_ent > total then raise exception 'A entrada não pode ser maior que a venda.'; end if;

  if (p_canal = 'direto') = (p_forma = 'plataforma') then
    raise exception 'Escolha uma forma de pagamento que combine com o lugar da venda.';
  end if;
  if v_taxa < 0 or v_taxa > total then raise exception 'A taxa da plataforma não pode ser maior que a venda.'; end if;

  insert into public.vendas (id, user_id, data, cliente, forma, vencimento, desconto_centavos, observacao, canal, taxa_canal_centavos)
  values (p_id, u, v_data, nullif(btrim(p_cliente), ''), p_forma,
          case when p_forma = 'fiado' then p_vencimento end, v_desc, nullif(btrim(p_observacao), ''),
          p_canal, v_taxa);

  for r in select * from jsonb_to_recordset(p_itens) as i(variante_id uuid, quantidade integer, preco_centavos bigint) loop
    if r.quantidade is null or r.quantidade <= 0 then raise exception 'A quantidade precisa ser maior que zero.'; end if;
    if r.preco_centavos is null or r.preco_centavos < 0 then raise exception 'Informe o preço de cada item.'; end if;
    perform public._conferir_uv(u, r.variante_id, p_ciente_uv);
    custo := public._mover(u, r.variante_id, -r.quantidade, null, 'venda', p_id);
    acumulado := acumulado + r.quantidade::numeric * r.preco_centavos;
    parte := case when bruto > 0 then round(total * acumulado / bruto)::bigint - distribuido else 0 end;
    distribuido := distribuido + parte;
    insert into public.venda_itens (user_id, venda_id, variante_id, quantidade, preco_unitario_centavos, total_centavos, custo_centavos)
    values (u, p_id, r.variante_id, r.quantidade, r.preco_centavos, parte, custo);
  end loop;

  if p_forma <> 'fiado' and total > 0 then
    perform public._pagar(u, p_id, total, p_forma, v_data);
  elsif p_forma = 'fiado' and v_ent > 0 then
    perform public._pagar(u, p_id, v_ent, p_entrada_forma, v_data);
  end if;
  return p_id;
end $$;

-- Vendas já feitas ficam com o custo gravado na época.
create function public.corrigir_custo(p_variante uuid, p_custo bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._usuario(); v public.variantes; v_dif bigint;
begin
  if p_custo is null or p_custo < 0 then raise exception 'Informe quanto você pagou.'; end if;
  select * into v from public.variantes where id = p_variante and user_id = u for update;
  if not found then raise exception 'Produto não encontrado.'; end if;
  v_dif := v.quantidade * p_custo - v.valor_estoque_centavos;
  update public.variantes set valor_estoque_centavos = v.quantidade * p_custo, ultimo_custo_centavos = p_custo where id = v.id;
  if v_dif <> 0 then
    insert into public.movimentacoes (user_id, variante_id, quantidade, valor_centavos, motivo)
    values (u, v.id, 0, v_dif, 'correcao_custo');
  end if;
end $$;

create or replace function public.resumo_inicio() returns jsonb
language sql stable set search_path = '' as $$
  with v as (select * from public.vw_vendas where cancelada_em is null), h as (select public.hoje_sp() as d)
  select jsonb_build_object(
    'hoje_centavos', (select coalesce(sum(total_centavos), 0) from v, h where v.data = h.d),
    'hoje_vendas', (select count(*) from v, h where v.data = h.d),
    'mes_centavos', (select coalesce(sum(total_centavos), 0) from v, h where v.data >= date_trunc('month', h.d) and v.data <= h.d),
    'mes_vendas', (select count(*) from v, h where v.data >= date_trunc('month', h.d) and v.data <= h.d),
    'tem_produto', exists (select 1 from public.produtos),
    'tem_venda', exists (select 1 from public.vendas),
    'ultimo_backup', (select ultimo_backup_em from public.configuracoes limit 1),
    'mes_lucro_centavos', (select coalesce(sum(lucro_centavos), 0) from v, h where v.data >= date_trunc('month', h.d) and v.data <= h.d),
    'a_receber_centavos', (select coalesce(sum(saldo_centavos), 0) from v where saldo_centavos > 0),
    'vencido_centavos', (select coalesce(sum(saldo_centavos), 0) from v, h where saldo_centavos > 0 and vencimento < h.d),
    'estoque_pecas', (select coalesce(sum(quantidade), 0) from public.vw_estoque),
    'estoque_centavos', (select coalesce(sum(valor_estoque_centavos), 0) from public.vw_estoque),
    'compras_pendentes', (select count(*) from public.vw_compras where status in ('a_caminho', 'parcial')),
    'estoque_baixo', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'produto_id', produto_id, 'produto', produto,
        'cor', cor, 'quantidade', quantidade, 'estoque_minimo', estoque_minimo) order by quantidade, produto, cor), '[]')
      from public.vw_estoque where ativo and estoque_baixo))
$$;

create or replace function public.relatorio(p_inicio date, p_fim date) returns jsonb
language sql stable set search_path = '' as $$
  with v as (select * from public.vw_vendas where cancelada_em is null and data between p_inicio and p_fim)
  select jsonb_build_object(
    'vendas', (select count(*) from v),
    'pecas', (select coalesce(sum(pecas), 0) from v),
    'faturamento_centavos', (select coalesce(sum(total_centavos), 0) from v),
    'custo_centavos', (select coalesce(sum(custo_centavos), 0) from v),
    'taxas_centavos', (select coalesce(sum(taxa_centavos), 0) from v),
    'lucro_centavos', (select coalesce(sum(lucro_centavos), 0) from v),
    'perdas', (select coalesce(jsonb_agg(to_jsonb(x) order by x.valor_centavos desc), '[]') from (
        select motivo, -sum(quantidade) as pecas, -sum(valor_centavos) as valor_centavos
        from public.movimentacoes where motivo in ('defeito', 'brinde', 'perda') and data between p_inicio and p_fim
        group by motivo) x),
    'recebido', (select coalesce(jsonb_agg(to_jsonb(x) order by x.valor_centavos desc), '[]') from (
        select g.forma, sum(g.valor_centavos) as valor_centavos
        from public.pagamentos g join public.vendas s on s.id = g.venda_id
        where s.cancelada_em is null and g.data between p_inicio and p_fim group by g.forma) x),
    'por_canal', (select coalesce(jsonb_agg(to_jsonb(x) order by x.faturamento_centavos desc), '[]') from (
        select canal, count(*) as vendas, sum(total_centavos) as faturamento_centavos, sum(lucro_centavos) as lucro_centavos
        from v group by canal) x),
    'por_mes', (select coalesce(jsonb_agg(to_jsonb(x) order by x.mes), '[]') from (
        select to_char(data, 'YYYY-MM') as mes, sum(total_centavos) as faturamento_centavos, sum(lucro_centavos) as lucro_centavos
        from v group by 1) x),
    'por_produto', (select coalesce(jsonb_agg(to_jsonb(x) order by x.faturamento_centavos desc, x.produto), '[]') from (
        select p.nome as produto, c.cor, sum(i.quantidade - i.quantidade_devolvida) as pecas,
               sum(i.total_centavos - i.total_devolvido_centavos) as faturamento_centavos,
               sum(i.total_centavos - i.total_devolvido_centavos - i.custo_centavos + i.custo_devolvido_centavos) as margem_centavos
        from public.venda_itens i join v on v.id = i.venda_id
        join public.variantes c on c.id = i.variante_id join public.produtos p on p.id = c.produto_id
        group by c.id, p.nome, c.cor having sum(i.quantidade - i.quantidade_devolvida) > 0) x))
$$;

do $$
declare f regprocedure; nome text;
begin
  for f, nome in select p.oid::regprocedure, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('_guardar_custo', '_preencher_custos', 'registrar_venda', 'corrigir_custo') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if left(nome, 1) <> '_' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;

commit;
