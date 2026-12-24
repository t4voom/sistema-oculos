-- Acompanhamento da compra até chegar.
begin;

alter table public.compras
  add column etapa text not null default 'comprado' check (etapa in ('comprado', 'enviado', 'no_brasil', 'entrega')),
  add column rastreio text,
  add column previsao date;
grant update (etapa, rastreio, previsao) on public.compras to authenticated;
drop policy if exists acompanhar on public.compras;
create policy acompanhar on public.compras for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

commit;
