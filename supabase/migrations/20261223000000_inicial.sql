-- Sistema de óculos: banco completo.
-- Regras: dinheiro sempre em centavos inteiros; estoque só muda pelas funções
-- deste arquivo; cada linha pertence a um usuário e o RLS isola tudo.
begin;

-- ---------------------------------------------------------------- tabelas

create function public.hoje_sp() returns date
language sql stable set search_path = '' as
$$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create table public.configuracoes (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- taxa do cartão em centésimos de por cento: 399 = 3,99%
  taxa_cartao_bp integer not null default 0 check (taxa_cartao_bp between 0 and 10000)
);

create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (btrim(nome) <> ''),
  marca text,
  formato text,
  descricao text,
  polarizado boolean not null default false,
  uv_confirmado boolean not null default false,
  preco_centavos bigint not null default 0 check (preco_centavos >= 0),
  arquivado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on public.produtos (user_id);

create table public.variantes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  produto_id uuid not null references public.produtos (id),
  cor text not null check (btrim(cor) <> ''),
  foto_path text,
  estoque_minimo integer not null default 0 check (estoque_minimo >= 0),
  -- Quantidade e valor total em estoque. Custo médio = valor / quantidade;
  -- guardar o total evita perder centavos com arredondamento.
  quantidade integer not null default 0 check (quantidade >= 0),
  valor_estoque_centavos bigint not null default 0 check (valor_estoque_centavos >= 0),
  arquivada_em timestamptz,
  criado_em timestamptz not null default now(),
  check (quantidade > 0 or valor_estoque_centavos = 0)
);
create index on public.variantes (user_id);
create index on public.variantes (produto_id);

create table public.links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  produto_id uuid references public.produtos (id),
  titulo text not null check (btrim(titulo) <> ''),
  url text not null check (url ~* '^https?://'),
  fornecedor text,
  preco_centavos bigint check (preco_centavos >= 0),
  observacao text,
  arquivado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on public.links (user_id);
create index on public.links (produto_id);

create table public.compras (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  data date not null,
  fornecedor text,
  frete_centavos bigint not null default 0 check (frete_centavos >= 0),
  impostos_centavos bigint not null default 0 check (impostos_centavos >= 0),
  observacao text,
  encerrada_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on public.compras (user_id, data);

create table public.compra_itens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  compra_id uuid not null references public.compras (id),
  variante_id uuid not null references public.variantes (id),
  quantidade integer not null check (quantidade > 0),
  custo_unitario_centavos bigint not null check (custo_unitario_centavos >= 0),
  rateio_centavos bigint not null default 0 check (rateio_centavos >= 0),
  quantidade_recebida integer not null default 0,
  valor_recebido_centavos bigint not null default 0,
  check (quantidade_recebida between 0 and quantidade)
);
create index on public.compra_itens (compra_id);
create index on public.compra_itens (variante_id);

create table public.vendas (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  data date not null,
  cliente text,
  forma text not null check (forma in ('pix', 'dinheiro', 'cartao', 'fiado')),
  vencimento date,
  desconto_centavos bigint not null default 0 check (desconto_centavos >= 0),
  observacao text,
  cancelada_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on public.vendas (user_id, data);

create table public.venda_itens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  venda_id uuid not null references public.vendas (id),
  variante_id uuid not null references public.variantes (id),
  quantidade integer not null check (quantidade > 0),
  preco_unitario_centavos bigint not null check (preco_unitario_centavos >= 0),
  -- total já com a parte do desconto; custo gravado no momento da venda
  total_centavos bigint not null check (total_centavos >= 0),
  custo_centavos bigint not null check (custo_centavos >= 0),
  -- parte devolvida em trocas
  quantidade_devolvida integer not null default 0,
  total_devolvido_centavos bigint not null default 0,
  custo_devolvido_centavos bigint not null default 0,
  check (quantidade_devolvida between 0 and quantidade)
);
create index on public.venda_itens (venda_id);
create index on public.venda_itens (variante_id);

create table public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  venda_id uuid not null references public.vendas (id),
  data date not null,
  forma text not null check (forma in ('pix', 'dinheiro', 'cartao')),
  -- negativo = dinheiro devolvido ao cliente em uma troca
  valor_centavos bigint not null check (valor_centavos <> 0),
  taxa_centavos bigint not null default 0,
  criado_em timestamptz not null default now()
);
create index on public.pagamentos (venda_id);
create index on public.pagamentos (user_id, data);

create table public.trocas (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  venda_id uuid not null references public.vendas (id),
  item_id uuid not null references public.venda_itens (id),
  novo_item_id uuid not null references public.venda_itens (id),
  data date not null,
  quantidade integer not null,
  credito_centavos bigint not null,
  diferenca_centavos bigint not null,
  com_defeito boolean not null default false,
  criado_em timestamptz not null default now()
);
create index on public.trocas (venda_id);

create table public.movimentacoes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  variante_id uuid not null references public.variantes (id),
  data date not null default public.hoje_sp(),
  quantidade integer not null check (quantidade <> 0),
  valor_centavos bigint not null,
  motivo text not null check (motivo in
    ('estoque_inicial', 'compra', 'venda', 'troca', 'cancelamento', 'defeito', 'brinde', 'perda', 'ajuste')),
  venda_id uuid references public.vendas (id),
  compra_id uuid references public.compras (id),
  observacao text,
  criado_em timestamptz not null default now()
);
create index on public.movimentacoes (variante_id, id);
create index on public.movimentacoes (user_id, data);

-- ------------------------------------------------------- RLS e permissões

do $$
declare t text;
begin
  foreach t in array array['configuracoes','produtos','variantes','links','compras','compra_itens',
                           'vendas','venda_itens','pagamentos','trocas','movimentacoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy ler on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Escrita direta só no que não mexe em estoque nem em dinheiro.
grant insert (taxa_cartao_bp), update (taxa_cartao_bp) on public.configuracoes to authenticated;
grant insert (id, nome, marca, formato, descricao, polarizado, uv_confirmado, preco_centavos),
      update (nome, marca, formato, descricao, polarizado, uv_confirmado, preco_centavos, arquivado_em)
  on public.produtos to authenticated;
grant insert (id, produto_id, cor, foto_path, estoque_minimo),
      update (cor, foto_path, estoque_minimo, arquivada_em)
  on public.variantes to authenticated;
grant insert (id, produto_id, titulo, url, fornecedor, preco_centavos, observacao),
      update (produto_id, titulo, url, fornecedor, preco_centavos, observacao, arquivado_em)
  on public.links to authenticated;

create policy criar on public.configuracoes for insert to authenticated with check (user_id = (select auth.uid()));
create policy editar on public.configuracoes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy criar on public.produtos for insert to authenticated with check (user_id = (select auth.uid()));
create policy editar on public.produtos for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy criar on public.variantes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.produtos p where p.id = produto_id));
create policy editar on public.variantes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy criar on public.links for insert to authenticated
  with check (user_id = (select auth.uid())
    and (produto_id is null or exists (select 1 from public.produtos p where p.id = produto_id)));
create policy editar on public.links for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and (produto_id is null or exists (select 1 from public.produtos p where p.id = produto_id)));

-- ----------------------------------------------------------------- visões

create view public.vw_estoque with (security_invoker = true) as
select v.id, v.produto_id, p.nome as produto, p.marca, v.cor, v.foto_path, v.estoque_minimo,
       v.quantidade, v.valor_estoque_centavos,
       case when v.quantidade > 0 then round(v.valor_estoque_centavos::numeric / v.quantidade)::bigint end as custo_medio_centavos,
       p.preco_centavos, p.uv_confirmado, p.polarizado,
       (v.estoque_minimo > 0 and v.quantidade <= v.estoque_minimo) as estoque_baixo,
       (v.arquivada_em is null and p.arquivado_em is null) as ativo
from public.variantes v join public.produtos p on p.id = v.produto_id;

create view public.vw_vendas with (security_invoker = true) as
select v.id, v.data, v.cliente, v.forma, v.vencimento, v.desconto_centavos, v.observacao, v.cancelada_em, v.criado_em,
       i.descricao, i.pecas, i.total as total_centavos, i.custo as custo_centavos,
       coalesce(g.taxa, 0)::bigint as taxa_centavos,
       coalesce(g.pago, 0)::bigint as pago_centavos,
       (i.total - coalesce(g.pago, 0))::bigint as saldo_centavos,
       (i.total - i.custo - coalesce(g.taxa, 0))::bigint as lucro_centavos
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

create view public.vw_compras with (security_invoker = true) as
select c.id, c.data, c.fornecedor, c.frete_centavos, c.impostos_centavos, c.observacao, c.encerrada_em, c.criado_em,
       i.descricao, i.pecas, i.recebidas,
       (i.produtos + c.frete_centavos + c.impostos_centavos)::bigint as total_centavos,
       case when c.encerrada_em is not null and i.recebidas = 0 then 'cancelada'
            when c.encerrada_em is not null then 'encerrada'
            when i.recebidas = 0 then 'a_caminho'
            when i.recebidas < i.pecas then 'parcial'
            else 'recebida' end as status
from public.compras c
cross join lateral (
  select sum(x.quantidade)::integer as pecas, sum(x.quantidade_recebida)::integer as recebidas,
         sum(x.quantidade * x.custo_unitario_centavos) as produtos,
         string_agg(x.quantidade || 'x ' || p.nome || ' ' || v.cor, ', ' order by p.nome, v.cor) as descricao
  from public.compra_itens x
  join public.variantes v on v.id = x.variante_id
  join public.produtos p on p.id = v.produto_id
  where x.compra_id = c.id
) i;

revoke all on public.vw_estoque, public.vw_vendas, public.vw_compras from public, anon, authenticated;
grant select on public.vw_estoque, public.vw_vendas, public.vw_compras to authenticated;

-- ------------------------------------------------------- funções internas

create function public._usuario() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para continuar.'; end if;
  return auth.uid();
end $$;

-- Único lugar que altera estoque. Quantidade positiva = entrada (exige valor);
-- negativa = saída pelo custo médio (ou pelo valor informado). Devolve o valor movido.
create function public._mover(p_user uuid, p_variante uuid, p_qtd integer, p_valor bigint, p_motivo text,
  p_venda uuid default null, p_compra uuid default null, p_obs text default null) returns bigint
language plpgsql set search_path = '' as $$
declare
  v public.variantes;
  v_nome text;
  v_valor bigint;
begin
  select * into v from public.variantes where id = p_variante and user_id = p_user for update;
  if not found then raise exception 'Produto não encontrado.'; end if;

  if p_qtd > 0 then
    v_valor := p_valor;
  else
    if v.quantidade < -p_qtd then
      select nome into v_nome from public.produtos where id = v.produto_id;
      raise exception 'Estoque insuficiente de % (%): há % e você precisa de %.', v_nome, v.cor, v.quantidade, -p_qtd;
    end if;
    v_valor := case when v.quantidade = -p_qtd then v.valor_estoque_centavos
                    else coalesce(p_valor, round(v.valor_estoque_centavos::numeric * -p_qtd / v.quantidade)) end;
  end if;

  update public.variantes
     set quantidade = quantidade + p_qtd,
         valor_estoque_centavos = valor_estoque_centavos + case when p_qtd > 0 then v_valor else -v_valor end
   where id = v.id;
  insert into public.movimentacoes (user_id, variante_id, quantidade, valor_centavos, motivo, venda_id, compra_id, observacao)
  values (p_user, v.id, p_qtd, case when p_qtd > 0 then v_valor else -v_valor end, p_motivo, p_venda, p_compra, nullif(btrim(p_obs), ''));
  return v_valor;
end $$;

create function public._pagar(p_user uuid, p_venda uuid, p_valor bigint, p_forma text, p_data date) returns void
language plpgsql set search_path = '' as $$
declare v_bp integer := 0;
begin
  if p_forma is null or p_forma not in ('pix', 'dinheiro', 'cartao') then
    raise exception 'Escolha a forma de pagamento.';
  end if;
  if p_forma = 'cartao' and p_valor > 0 then
    select taxa_cartao_bp into v_bp from public.configuracoes where user_id = p_user;
  end if;
  insert into public.pagamentos (user_id, venda_id, data, forma, valor_centavos, taxa_centavos)
  values (p_user, p_venda, p_data, p_forma, p_valor, round(p_valor::numeric * coalesce(v_bp, 0) / 10000));
end $$;

create function public._conferir_uv(p_user uuid, p_variante uuid, p_ciente boolean) returns void
language plpgsql set search_path = '' as $$
declare v_nome text;
begin
  select p.nome into v_nome from public.variantes v join public.produtos p on p.id = v.produto_id
   where v.id = p_variante and v.user_id = p_user and not p.uv_confirmado;
  if found and not coalesce(p_ciente, false) then
    raise exception 'A proteção UV de % não foi confirmada. Marque que está ciente para continuar.', v_nome;
  end if;
end $$;

-- ------------------------------------------------------- funções do sistema

create function public.registrar_compra(p_id uuid, p_itens jsonb, p_data date default null, p_fornecedor text default null,
  p_frete bigint default 0, p_impostos bigint default 0, p_observacao text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public._usuario();
  extra bigint := coalesce(p_frete, 0) + coalesce(p_impostos, 0);
  base numeric; peso numeric; acumulado numeric := 0; distribuido bigint := 0; parte bigint;
  usa_valor boolean;
  r record;
begin
  -- Mesmo id = toque repetido no botão: não duplica.
  if exists (select 1 from public.compras where id = p_id and user_id = u) then return p_id; end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Adicione pelo menos um item à compra.';
  end if;
  insert into public.compras (id, user_id, data, fornecedor, frete_centavos, impostos_centavos, observacao)
  values (p_id, u, coalesce(p_data, public.hoje_sp()), nullif(btrim(p_fornecedor), ''),
          coalesce(p_frete, 0), coalesce(p_impostos, 0), nullif(btrim(p_observacao), ''));

  -- Rateio proporcional ao valor; se tudo custou zero, proporcional à quantidade.
  select sum(i.quantidade::numeric * i.custo_centavos) > 0,
         case when sum(i.quantidade::numeric * i.custo_centavos) > 0
              then sum(i.quantidade::numeric * i.custo_centavos) else sum(i.quantidade) end
    into usa_valor, base
    from jsonb_to_recordset(p_itens) as i(quantidade integer, custo_centavos bigint);

  for r in select * from jsonb_to_recordset(p_itens) as i(variante_id uuid, quantidade integer, custo_centavos bigint) loop
    if r.quantidade is null or r.quantidade <= 0 then raise exception 'A quantidade precisa ser maior que zero.'; end if;
    if r.custo_centavos is null or r.custo_centavos < 0 then raise exception 'Informe o custo de cada item.'; end if;
    if not exists (select 1 from public.variantes where id = r.variante_id and user_id = u) then
      raise exception 'Produto não encontrado.';
    end if;
    peso := case when usa_valor then r.quantidade::numeric * r.custo_centavos else r.quantidade end;
    acumulado := acumulado + peso;
    parte := round(extra * acumulado / base)::bigint - distribuido;
    distribuido := distribuido + parte;
    insert into public.compra_itens (user_id, compra_id, variante_id, quantidade, custo_unitario_centavos, rateio_centavos)
    values (u, p_id, r.variante_id, r.quantidade, r.custo_centavos, parte);
  end loop;
  return p_id;
end $$;

-- p_itens: [{item_id, quantidade}] com o que chegou agora.
create function public.receber_compra(p_compra uuid, p_itens jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public._usuario();
  c public.compras; i public.compra_itens; r record; v_valor bigint; n integer := 0;
begin
  select * into c from public.compras where id = p_compra and user_id = u for update;
  if not found then raise exception 'Compra não encontrada.'; end if;
  if c.encerrada_em is not null then raise exception 'Esta compra já foi encerrada.'; end if;
  for r in select * from jsonb_to_recordset(p_itens) as x(item_id uuid, quantidade integer) loop
    continue when coalesce(r.quantidade, 0) = 0;
    select * into i from public.compra_itens where id = r.item_id and compra_id = c.id for update;
    if not found then raise exception 'Item não encontrado na compra.'; end if;
    if r.quantidade < 0 or i.quantidade_recebida + r.quantidade > i.quantidade then
      raise exception 'Faltam receber % peças deste item.', i.quantidade - i.quantidade_recebida;
    end if;
    v_valor := round((i.quantidade * i.custo_unitario_centavos + i.rateio_centavos)::numeric
                     * (i.quantidade_recebida + r.quantidade) / i.quantidade)::bigint - i.valor_recebido_centavos;
    update public.compra_itens
       set quantidade_recebida = quantidade_recebida + r.quantidade,
           valor_recebido_centavos = valor_recebido_centavos + v_valor
     where id = i.id;
    perform public._mover(u, i.variante_id, r.quantidade, v_valor, 'compra', null, c.id);
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Informe quantas peças chegaram.'; end if;
end $$;

-- Desiste do que ainda não chegou. O que já entrou no estoque permanece.
create function public.encerrar_compra(p_compra uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._usuario();
begin
  update public.compras c set encerrada_em = now()
   where c.id = p_compra and c.user_id = u and c.encerrada_em is null
     and exists (select 1 from public.compra_itens i where i.compra_id = c.id and i.quantidade_recebida < i.quantidade);
  if not found then raise exception 'Esta compra não tem nada pendente para cancelar.'; end if;
end $$;

create function public.registrar_venda(p_id uuid, p_itens jsonb, p_forma text, p_data date default null,
  p_cliente text default null, p_desconto bigint default 0, p_vencimento date default null,
  p_entrada bigint default 0, p_entrada_forma text default null, p_observacao text default null,
  p_ciente_uv boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public._usuario();
  v_data date := coalesce(p_data, public.hoje_sp());
  v_desc bigint := coalesce(p_desconto, 0);
  v_ent bigint := coalesce(p_entrada, 0);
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

  insert into public.vendas (id, user_id, data, cliente, forma, vencimento, desconto_centavos, observacao)
  values (p_id, u, v_data, nullif(btrim(p_cliente), ''), p_forma,
          case when p_forma = 'fiado' then p_vencimento end, v_desc, nullif(btrim(p_observacao), ''));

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

create function public._saldo(p_venda uuid) returns bigint
language sql stable set search_path = '' as $$
  select (coalesce((select sum(total_centavos - total_devolvido_centavos) from public.venda_itens where venda_id = p_venda), 0)
        - coalesce((select sum(valor_centavos) from public.pagamentos where venda_id = p_venda), 0))::bigint
$$;

create function public.receber_fiado(p_venda uuid, p_valor bigint, p_forma text, p_data date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._usuario(); v public.vendas; v_saldo bigint;
begin
  select * into v from public.vendas where id = p_venda and user_id = u for update;
  if not found then raise exception 'Venda não encontrada.'; end if;
  if v.cancelada_em is not null then raise exception 'Esta venda foi cancelada.'; end if;
  if coalesce(p_data, public.hoje_sp()) > public.hoje_sp() then raise exception 'A data do pagamento não pode ser no futuro.'; end if;
  v_saldo := public._saldo(v.id);
  if coalesce(p_valor, 0) <= 0 then raise exception 'Informe o valor recebido.'; end if;
  if p_valor > v_saldo then raise exception 'O valor é maior que o saldo em aberto.'; end if;
  perform public._pagar(u, v.id, p_valor, p_forma, coalesce(p_data, public.hoje_sp()));
end $$;

create function public.cancelar_venda(p_venda uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._usuario(); v public.vendas; i public.venda_itens;
begin
  select * into v from public.vendas where id = p_venda and user_id = u for update;
  if not found then raise exception 'Venda não encontrada.'; end if;
  if v.cancelada_em is not null then raise exception 'Esta venda já foi cancelada.'; end if;
  for i in select * from public.venda_itens where venda_id = v.id and quantidade > quantidade_devolvida loop
    perform public._mover(u, i.variante_id, i.quantidade - i.quantidade_devolvida,
                          i.custo_centavos - i.custo_devolvido_centavos, 'cancelamento', v.id);
  end loop;
  update public.vendas set cancelada_em = now() where id = v.id;
end $$;

-- Cliente devolve p_quantidade do item e leva a mesma quantidade de outra cor/produto.
-- Forma 'fiado' deixa a diferença em aberto; devolução de dinheiro exige pix ou dinheiro.
create function public.registrar_troca(p_id uuid, p_item uuid, p_quantidade integer, p_nova_variante uuid,
  p_novo_preco bigint, p_forma text, p_defeito boolean default false, p_ciente_uv boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public._usuario();
  v public.vendas; i public.venda_itens;
  v_credito bigint; v_custo bigint; v_custo_novo bigint; v_dif bigint; v_saldo bigint; v_novo uuid;
begin
  if exists (select 1 from public.trocas where id = p_id and user_id = u) then return p_id; end if;
  select s.* into v from public.vendas s join public.venda_itens x on x.venda_id = s.id
   where x.id = p_item and s.user_id = u for update of s;
  if not found then raise exception 'Venda não encontrada.'; end if;
  if v.cancelada_em is not null then raise exception 'Esta venda foi cancelada.'; end if;
  select * into i from public.venda_itens where id = p_item for update;
  if p_quantidade is null or p_quantidade <= 0 or p_quantidade > i.quantidade - i.quantidade_devolvida then
    raise exception 'Quantidade inválida para a troca.';
  end if;
  if p_novo_preco is null or p_novo_preco < 0 then raise exception 'Informe o preço do novo produto.'; end if;
  if p_forma = 'fiado' and coalesce(v.cliente, '') = '' then
    raise exception 'Esta venda não tem cliente. Escolha outra forma para a diferença.';
  end if;
  perform public._conferir_uv(u, p_nova_variante, p_ciente_uv);

  v_credito := round(i.total_centavos::numeric * (i.quantidade_devolvida + p_quantidade) / i.quantidade)::bigint - i.total_devolvido_centavos;
  v_custo := round(i.custo_centavos::numeric * (i.quantidade_devolvida + p_quantidade) / i.quantidade)::bigint - i.custo_devolvido_centavos;
  update public.venda_itens
     set quantidade_devolvida = quantidade_devolvida + p_quantidade,
         total_devolvido_centavos = total_devolvido_centavos + v_credito,
         custo_devolvido_centavos = custo_devolvido_centavos + v_custo
   where id = i.id;

  perform public._mover(u, i.variante_id, p_quantidade, v_custo, 'troca', v.id, null, 'Devolvido pelo cliente');
  if p_defeito then
    -- Volta com defeito: sai na hora como perda, pelo mesmo custo.
    perform public._mover(u, i.variante_id, -p_quantidade, v_custo, 'defeito', v.id, null, 'Devolvido com defeito');
  end if;
  v_custo_novo := public._mover(u, p_nova_variante, -p_quantidade, null, 'troca', v.id, null, 'Entregue na troca');
  insert into public.venda_itens (user_id, venda_id, variante_id, quantidade, preco_unitario_centavos, total_centavos, custo_centavos)
  values (u, v.id, p_nova_variante, p_quantidade, p_novo_preco, p_novo_preco * p_quantidade, v_custo_novo)
  returning id into v_novo;

  v_dif := p_novo_preco * p_quantidade - v_credito;
  v_saldo := public._saldo(v.id);
  if v_saldo < 0 then
    perform public._pagar(u, v.id, v_saldo, p_forma, public.hoje_sp());
  elsif v_dif > 0 and p_forma is distinct from 'fiado' then
    perform public._pagar(u, v.id, least(v_dif, v_saldo), p_forma, public.hoje_sp());
  end if;
  insert into public.trocas (id, user_id, venda_id, item_id, novo_item_id, data, quantidade, credito_centavos, diferenca_centavos, com_defeito)
  values (p_id, u, v.id, i.id, v_novo, public.hoje_sp(), p_quantidade, v_credito, v_dif, coalesce(p_defeito, false));
  return p_id;
end $$;

-- Entradas e saídas manuais. Entrada exige custo unitário.
create function public.movimentar_estoque(p_variante uuid, p_quantidade integer, p_motivo text,
  p_custo_unitario bigint default null, p_observacao text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._usuario();
begin
  if coalesce(p_quantidade, 0) = 0 then raise exception 'Informe a quantidade.'; end if;
  if p_quantidade > 0 and (p_motivo is null or p_motivo not in ('estoque_inicial', 'ajuste'))
     or p_quantidade < 0 and (p_motivo is null or p_motivo not in ('defeito', 'brinde', 'perda', 'ajuste')) then
    raise exception 'Motivo inválido para esta movimentação.';
  end if;
  if p_quantidade > 0 and coalesce(p_custo_unitario, -1) < 0 then
    raise exception 'Informe o custo de cada peça.';
  end if;
  perform public._mover(u, p_variante, p_quantidade,
    case when p_quantidade > 0 then p_quantidade * p_custo_unitario end, p_motivo, null, null, p_observacao);
end $$;

create function public.resumo_inicio() returns jsonb
language sql stable set search_path = '' as $$
  with v as (select * from public.vw_vendas where cancelada_em is null), h as (select public.hoje_sp() as d)
  select jsonb_build_object(
    'hoje_centavos', (select coalesce(sum(total_centavos), 0) from v, h where v.data = h.d),
    'hoje_vendas', (select count(*) from v, h where v.data = h.d),
    'mes_centavos', (select coalesce(sum(total_centavos), 0) from v, h where v.data >= date_trunc('month', h.d) and v.data <= h.d),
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

create function public.relatorio(p_inicio date, p_fim date) returns jsonb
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

-- Por padrão o Postgres deixa qualquer um executar funções: fecha tudo e abre só o necessário.
do $$
declare f regprocedure; nome text;
begin
  for f, nome in
    select p.oid::regprocedure, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in
      ('hoje_sp', '_usuario', '_mover', '_pagar', '_conferir_uv', '_saldo', 'registrar_compra', 'receber_compra',
       'encerrar_compra', 'registrar_venda', 'receber_fiado', 'cancelar_venda', 'registrar_troca',
       'movimentar_estoque', 'resumo_inicio', 'relatorio')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if left(nome, 1) <> '_' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;

-- ------------------------------------------------- fotos (bucket privado)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false;

-- Cada usuário só acessa a pasta com o próprio id.
create policy "fotos: ler" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
