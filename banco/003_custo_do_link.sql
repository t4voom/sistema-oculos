-- O valor pago passa a vir do link de compra do óculos.
begin;

create function public._aplicar_custo(p_user uuid, p_produto uuid, p_custo bigint) returns void
language plpgsql set search_path = '' as $$
declare v public.variantes; v_dif bigint;
begin
  for v in select * from public.variantes where produto_id = p_produto and user_id = p_user for update loop
    v_dif := v.quantidade * p_custo - v.valor_estoque_centavos;
    update public.variantes set valor_estoque_centavos = v.quantidade * p_custo, ultimo_custo_centavos = p_custo where id = v.id;
    if v_dif <> 0 then
      insert into public.movimentacoes (user_id, variante_id, quantidade, valor_centavos, motivo, observacao)
      values (p_user, v.id, 0, v_dif, 'correcao_custo', 'Preço do link');
    end if;
  end loop;
end $$;

-- Vendas já feitas ficam com o custo da época. Link sem óculos, sem preço ou arquivado não muda nada.
create function public.usar_preco_do_link(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._usuario(); l public.links;
begin
  select * into l from public.links where id = p_link and user_id = u;
  if not found then raise exception 'Link não encontrado.'; end if;
  if l.produto_id is not null and l.preco_centavos is not null and l.arquivado_em is null then
    perform public._aplicar_custo(u, l.produto_id, l.preco_centavos);
  end if;
end $$;

-- Links que já existiam: vale o mais recente de cada óculos.
do $$
declare l record;
begin
  for l in select distinct on (produto_id) user_id, produto_id, preco_centavos from public.links
    where produto_id is not null and preco_centavos is not null and arquivado_em is null
    order by produto_id, criado_em desc, id loop
    perform public._aplicar_custo(l.user_id, l.produto_id, l.preco_centavos);
  end loop;
end $$;

revoke all on function public._aplicar_custo(uuid, uuid, bigint), public.usar_preco_do_link(uuid) from public, anon, authenticated;
grant execute on function public.usar_preco_do_link(uuid) to authenticated;

commit;
