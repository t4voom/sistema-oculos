import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { data, hoje, ok, reais, rpc, sb, type Venda } from '../lib'
import { Carregar, Etiqueta, Titulo } from '../ui'

type Resumo = Record<'hoje_centavos' | 'hoje_vendas' | 'mes_centavos' | 'mes_lucro_centavos' | 'a_receber_centavos' | 'vencido_centavos'
  | 'estoque_pecas' | 'estoque_centavos' | 'compras_pendentes', number>
  & { estoque_baixo: { id: string; produto_id: string; produto: string; cor: string; quantidade: number; estoque_minimo: number }[] }

export function Numero({ nome, valor, extra }: { nome: string; valor: string; extra?: ReactNode }) {
  return (
    <div className="cartao">
      <p className="text-sm text-suave">{nome}</p>
      <p className="text-xl font-bold tabular-nums">{valor}</p>
      {extra && <p className="text-sm text-suave">{extra}</p>}
    </div>
  )
}

export function Inicio() {
  const resumo = useQuery({ queryKey: ['resumo'], queryFn: () => rpc<Resumo>('resumo_inicio') })
  const fiado = useQuery({
    queryKey: ['fiado-inicio'],
    queryFn: () => ok<Venda[]>(sb.from('vw_vendas').select('*').is('cancelada_em', null).gt('saldo_centavos', 0)
      .order('vencimento', { nullsFirst: false }).order('data').limit(8)),
  })
  return (
    <>
      <Titulo acao={<Link className="botao botao-principal" to="/vendas/nova">Nova venda</Link>}>Início</Titulo>
      <Carregar q={resumo}>{(r) => (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero nome="Vendido hoje" valor={reais(r.hoje_centavos)} extra={`${r.hoje_vendas} ${r.hoje_vendas === 1 ? 'venda' : 'vendas'}`} />
            <Numero nome="Vendido no mês" valor={reais(r.mes_centavos)} extra={`Lucro ${reais(r.mes_lucro_centavos)}`} />
            <Numero nome="A receber" valor={reais(r.a_receber_centavos)} extra={r.vencido_centavos > 0 && <span className="text-ruim">{reais(r.vencido_centavos)} vencido</span>} />
            <Numero nome="Em estoque" valor={`${r.estoque_pecas} ${r.estoque_pecas === 1 ? 'peça' : 'peças'}`} extra={`Custo ${reais(r.estoque_centavos)}`} />
            {r.compras_pendentes > 0 && <Link to="/compras"><Numero nome="Compras a receber" valor={String(r.compras_pendentes)} extra="Ver compras" /></Link>}
          </div>
          {r.estoque_baixo.length > 0 && <section>
            <h2 className="mb-2 font-bold">Estoque baixo</h2>
            <ul className="cartao divide-y divide-linha py-1">{r.estoque_baixo.map((v) => (
              <li key={v.id}><Link to={`/produtos/${v.produto_id}`} className="flex min-h-12 items-center justify-between gap-3">
                <span>{v.produto} <span className="text-suave">{v.cor}</span></span>
                <Etiqueta tom="text-ruim">{v.quantidade} de {v.estoque_minimo}</Etiqueta>
              </Link></li>))}</ul>
          </section>}
        </div>)}</Carregar>
      {(fiado.data?.length ?? 0) > 0 && <section className="mt-6">
        <h2 className="mb-2 font-bold">Fiado em aberto</h2>
        <ul className="cartao divide-y divide-linha py-1">{fiado.data!.map((v) => (
          <li key={v.id}><Link to={`/vendas/${v.id}`} className="flex min-h-14 items-center justify-between gap-3">
            <span>{v.cliente ?? 'Sem nome'}<span className={`block text-sm ${v.vencimento && v.vencimento < hoje() ? 'text-ruim' : 'text-suave'}`}>
              {v.vencimento ? `${v.vencimento < hoje() ? 'Venceu' : 'Vence'} em ${data(v.vencimento)}` : 'Sem vencimento'}</span></span>
            <b className="tabular-nums">{reais(v.saldo_centavos)}</b>
          </Link></li>))}</ul>
        <Link className="mt-2 inline-block py-2 underline" to="/vendas?aberto=1">Ver todos</Link>
      </section>}
    </>
  )
}
