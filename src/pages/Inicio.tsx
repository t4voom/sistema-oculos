import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { sql } from '../banco'
import { data, hoje, reais, rpc, type Venda } from '../lib'
import { Carregar, Etiqueta, Titulo } from '../ui'

type Resumo = Record<'hoje_centavos' | 'hoje_vendas' | 'mes_centavos' | 'mes_vendas' | 'mes_lucro_centavos' | 'a_receber_centavos' | 'vencido_centavos'
  | 'estoque_pecas' | 'estoque_centavos' | 'compras_pendentes', number>
  & { tem_produto: boolean; tem_venda: boolean; ultimo_backup: string | null }
  & { estoque_baixo: { id: string; produto_id: string; produto: string; cor: string; quantidade: number; estoque_minimo: number }[] }

export function Numero({ nome, valor, extra, tom = '' }: { nome: string; valor: string; extra?: ReactNode; tom?: string }) {
  return (
    <div className={`cartao h-full ${tom}`}>
      <p className={`text-sm ${tom ? '' : 'text-suave'}`}>{nome}</p>
      <p className="text-2xl font-bold tracking-tight tabular-nums">{valor}</p>
      {extra && <p className={`text-sm ${tom ? '' : 'text-suave'}`}>{extra}</p>}
    </div>
  )
}

function PrimeirosPassos({ r }: { r: Resumo }) {
  const passos: [string, string, boolean][] = [
    ['Cadastrar o primeiro óculos', '/produtos/novo', r.tem_produto], ['Registrar a primeira venda', '/vendas/nova', r.tem_venda], ['Salvar o primeiro backup', '/ajustes', Boolean(r.ultimo_backup)]]
  const proximo = passos.findIndex((p) => !p[2])
  if (proximo < 0) return null
  return (
    <section className="cartao">
      <h2 className="font-bold">Primeiros passos</h2>
      <ol className="mt-1">{passos.map(([t, rota, feito], i) => (
        <li key={t}>{feito ? <span className="flex min-h-11 items-center gap-2 text-suave"><span aria-label="Feito">✓</span>{t}</span>
          : <Link to={rota} className={`flex min-h-11 items-center gap-2 ${i === proximo ? 'font-bold text-destaque' : ''}`}><span>{i + 1}.</span>{t} ›</Link>}</li>))}</ol>
      <Link to="/ajuda" className="inline-block py-2 text-sm underline">Ver como usar</Link>
    </section>
  )
}

export function Inicio() {
  const resumo = useQuery({ queryKey: ['resumo'], queryFn: () => rpc<Resumo>('resumo_inicio') })
  const fiado = useQuery({
    queryKey: ['fiado-inicio'],
    queryFn: () => sql<Venda>('select * from vw_vendas where cancelada_em is null and saldo_centavos > 0 order by vencimento nulls last, data limit 8'),
  })
  return (
    <>
      <Titulo>Início</Titulo>
      <Carregar q={resumo}>{(r) => {
        const dias = r.ultimo_backup ? Math.floor((Date.now() - Date.parse(r.ultimo_backup)) / 86_400_000) : 0
        return (
          <div className="space-y-4">
            <section className="relative overflow-hidden rounded-[2rem] bg-[image:var(--heroi)] p-6 pb-14 text-white shadow-[0_16px_40px_rgb(0_90_158/0.25)] md:p-10 md:pb-20">
              <span aria-hidden className="absolute -top-10 -right-8 size-40 rounded-full bg-[#ffd166] shadow-[0_0_80px_30px_rgb(255_209_102/0.45)] md:top-6 md:right-16 md:size-44" />
              <svg aria-hidden viewBox="0 0 1200 90" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-12 w-full md:h-16">
                <path d="M0 40c150-40 300-40 450 0s300 40 450 0 200-34 300-14v64H0z" fill="#fff" opacity=".25" /><path d="M0 62c130-30 260-30 400 0s280 26 420 0 260-30 380-6v34H0z" fill="#fdf3dc" opacity=".9" /></svg>
              <div className="relative"><p className="font-medium">Lucro do mês</p>
                <p className="text-5xl font-bold tracking-tight tabular-nums md:text-7xl">{reais(r.mes_lucro_centavos)}</p>
                <p className="mt-1">{reais(r.mes_centavos)} em {r.mes_vendas} {r.mes_vendas === 1 ? 'venda' : 'vendas'}</p>
                <Link className="botao mt-5 min-h-12 bg-white! px-7 font-semibold text-[#005a9e]" to="/vendas/nova">Registrar venda</Link></div>
            </section>
            {dias >= 7 && <Link to="/ajustes" className="block rounded-3xl bg-aviso p-5"><b>Faz {dias} dias desde o último backup</b><span className="block">Toque para salvar um novo e não correr o risco de perder tudo.</span></Link>}
            <PrimeirosPassos r={r} />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Numero nome="Vendido hoje" valor={reais(r.hoje_centavos)} extra={`${r.hoje_vendas} ${r.hoje_vendas === 1 ? 'venda' : 'vendas'}`} />
              <Link to="/produtos"><Numero nome="Em estoque" valor={`${r.estoque_pecas} ${r.estoque_pecas === 1 ? 'peça' : 'peças'}`} extra={`Paguei ${reais(r.estoque_centavos)}`} /></Link>
              <Link to="/compras"><Numero nome="Compras a caminho" valor={String(r.compras_pendentes)} /></Link>
              <Link to="/vendas?aberto=1"><Numero nome="A receber" valor={reais(r.a_receber_centavos)} extra={r.vencido_centavos > 0 && <span className="text-ruim">{reais(r.vencido_centavos)} vencido</span>} /></Link>
            </div>
            {r.estoque_baixo.length > 0 && <section className="rounded-3xl bg-aviso p-5">
              <h2 className="font-bold">Hora de recomprar</h2>
              <ul>{r.estoque_baixo.map((v) => (
                <li key={v.id}><Link to={`/produtos/${v.produto_id}`} className="flex min-h-11 items-center justify-between gap-3">
                  <span>{v.produto} {v.cor}</span><Etiqueta tom="text-ruim">{v.quantidade === 0 ? 'Acabou' : v.quantidade === 1 ? 'Resta 1' : `Restam ${v.quantidade}`}</Etiqueta>
                </Link></li>))}</ul>
            </section>}
          </div>)
      }}</Carregar>
      {(fiado.data?.length ?? 0) > 0 && <section className="mt-6">
        <h2 className="mb-2 text-lg font-bold">Fiado em aberto</h2>
        <ul className="cartao divide-y divide-linha py-1">{fiado.data!.map((v) => (
          <li key={v.id}><Link to={`/vendas/${v.id}`} className="flex min-h-14 items-center justify-between gap-3">
            <span>{v.cliente ?? 'Sem nome'}<span className={`block text-sm ${v.vencimento && v.vencimento < hoje() ? 'text-ruim' : 'text-suave'}`}>
              {v.vencimento ? `${v.vencimento < hoje() ? 'Venceu' : 'Vence'} em ${data(v.vencimento)}` : 'Sem vencimento'}</span></span>
            <b className="tabular-nums">{reais(v.saldo_centavos)}</b>
          </Link></li>))}</ul>
      </section>}
    </>
  )
}
