import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { STATUS, data, hoje, reais, rpc, type Compra } from '../lib'
import { sql } from '../banco'
import { Campo, Carregar, Confirmar, Dinheiro, Erro, Escolher, Etiqueta, Foto, Inteiro, Janela, Opcoes, Titulo, Vazio, useAcao, useEstoque, useRascunho } from '../ui'
import { OculosRapido } from './Produtos'

const tom = (s: string) => (s === 'recebida' ? 'text-bom' : s === 'a_caminho' || s === 'parcial' ? 'text-destaque' : '')

export function Compras() {
  const [filtro, setFiltro] = useState('pendentes')
  const [limite, setLimite] = useState(50)
  const q = useQuery({
    queryKey: ['compras', filtro, limite],
    queryFn: () => sql<Compra>(`select * from vw_compras ${filtro === 'pendentes' ? "where status in ('a_caminho', 'parcial')" : ''}
      order by data desc, criado_em desc limit $1`, [limite]),
  })
  return (
    <>
      <Titulo acao={<Link className="botao botao-principal" to="/compras/nova">+ Nova</Link>}>Compras</Titulo>
      <div className="mb-4"><Opcoes rotulo="Mostrar" opcoes={{ pendentes: 'A receber', todas: 'Todas' }} valor={filtro} mudar={setFiltro} /></div>
      <Carregar q={q}>{(lista) => lista.length === 0 ? <Vazio>{filtro === 'pendentes' ? 'Nada a receber no momento.' : 'Nenhuma compra registrada.'}</Vazio> : <>
        <ul className="space-y-3">{lista.map((c) => (
          <li key={c.id}><Link to={`/compras/${c.id}`} className="cartao block">
            <span className="flex justify-between gap-3"><b>{c.fornecedor ?? 'Compra'}</b><b className="tabular-nums">{reais(c.total_centavos)}</b></span>
            <span className="block text-sm text-suave">{data(c.data)} · {c.descricao}</span>
            <Etiqueta tom={tom(c.status)}>{STATUS[c.status]}{c.status === 'parcial' && ` (${c.recebidas} de ${c.pecas})`}</Etiqueta>
          </Link></li>))}</ul>
        {lista.length === limite && <button className="botao mt-4 w-full" onClick={() => setLimite(limite + 50)}>Ver mais</button>}
      </>}</Carregar>
    </>
  )
}

export function NovaCompra() {
  const ir = useNavigate()
  const estoque = useEstoque()
  const [r, mudarR, limpar] = useRascunho('rascunho-compra', () => (
    { id: crypto.randomUUID() as string, data: hoje(), fornecedor: '', frete: 0, impostos: 0, observacao: '', itens: [] as { id: string; quantidade: number; custo: number }[] }))
  const [janela, setJanela] = useState<'escolher' | 'novo'>()
  const mudar = (id: string, m: object) => mudarR({ itens: r.itens.map((x) => (x.id === id ? { ...x, ...m } : x)) })
  const produtos = r.itens.reduce((s, i) => s + i.quantidade * i.custo, 0)
  const semCusto = r.itens.some((i) => i.custo === 0)
  const a = useAcao(async () => {
    if (r.itens.length === 0) throw new Error('Adicione pelo menos um óculos.')
    await rpc('registrar_compra', {
      p_id: r.id, p_data: r.data, p_fornecedor: r.fornecedor, p_frete: r.frete, p_impostos: r.impostos, p_observacao: r.observacao,
      p_itens: r.itens.map((i) => ({ variante_id: i.id, quantidade: i.quantidade, custo_centavos: i.custo })),
    })
  }, () => { limpar(); ir(`/compras/${r.id}`, { replace: true }) })
  return (
    <>
    <form className="max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
      <Titulo voltar="/compras">Nova compra</Titulo>
      {r.itens.map((x) => {
        const v = estoque.data?.find((e) => e.id === x.id)
        return (
          <div key={x.id} className="cartao space-y-3">
            <div className="flex items-center gap-3"><Foto path={v?.foto_path ?? null} /><span className="flex-1"><b className="block">{v?.produto}</b><span className="text-suave">{v?.cor}</span></span>
              <button type="button" className="botao" onClick={() => mudarR({ itens: r.itens.filter((i) => i.id !== x.id) })}>Tirar</button></div>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Quantidade"><Inteiro min={1} valor={x.quantidade} mudar={(quantidade) => mudar(x.id, { quantidade })} /></Campo>
              <Campo rotulo="Paguei em cada"><Dinheiro valor={x.custo} mudar={(custo) => mudar(x.id, { custo })} /></Campo>
            </div>
          </div>)
      })}
      <button type="button" className={`botao w-full ${r.itens.length ? '' : 'botao-principal'}`} onClick={() => setJanela('escolher')}>{r.itens.length ? '+ Outro óculos' : 'Escolher óculos'}</button>
      <div className="cartao space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Frete"><Dinheiro valor={r.frete} mudar={(frete) => mudarR({ frete })} /></Campo>
          <Campo rotulo="Impostos"><Dinheiro valor={r.impostos} mudar={(impostos) => mudarR({ impostos })} /></Campo>
          <Campo rotulo="Data"><input className="campo" type="date" required value={r.data} onChange={(e) => mudarR({ data: e.target.value })} /></Campo>
          <Campo rotulo="Fornecedor"><input className="campo" value={r.fornecedor} onChange={(e) => mudarR({ fornecedor: e.target.value })} /></Campo>
        </div>
        <Campo rotulo="Observação"><textarea className="campo" rows={2} value={r.observacao} onChange={(e) => mudarR({ observacao: e.target.value })} /></Campo>
        <p className="flex justify-between text-lg font-bold"><span>Total</span><span className="tabular-nums">{reais(produtos + r.frete + r.impostos)}</span></p>
      </div>
      <p className="text-sm text-suave">Frete e impostos são divididos entre os óculos e entram no “Paguei”. O estoque só aumenta quando você tocar em “Receber mercadoria”.</p>
      {semCusto && <p className="rounded-xl bg-aviso p-3">Há óculos com valor pago zerado. Confira antes de salvar.</p>}
      <Erro erro={a.error} />
      <button className="botao botao-principal min-h-14 w-full text-lg" disabled={a.isPending || r.itens.length === 0}>{a.isPending ? 'Salvando…' : 'Salvar compra'}</button>
    </form>
      {janela === 'escolher' && <Escolher titulo="Escolher óculos" fechar={() => setJanela(undefined)}
        extra={<button type="button" className="botao w-full" onClick={() => setJanela('novo')}>+ Cadastrar óculos novo</button>}
        escolher={(v) => {
          if (!r.itens.some((i) => i.id === v.id)) mudarR({ itens: [...r.itens, { id: v.id, quantidade: 1, custo: v.custo_centavos ?? 0 }] })
          setJanela(undefined)
        }} />}
      {janela === 'novo' && <OculosRapido fechar={() => setJanela(undefined)} criado={(id) => { mudarR({ itens: [...r.itens, { id, quantidade: 1, custo: 0 }] }); setJanela(undefined) }} />}
    </>
  )
}

type Item = {
  id: string; quantidade: number; quantidade_recebida: number; custo_unitario_centavos: number; rateio_centavos: number
  cor: string; nome: string
}

function Receber({ compra, itens, fechar }: { compra: string; itens: Item[]; fechar: () => void }) {
  const faltam = itens.filter((i) => i.quantidade > i.quantidade_recebida)
  const [qtd, setQtd] = useState<Record<string, number>>(Object.fromEntries(faltam.map((i) => [i.id, i.quantidade - i.quantidade_recebida])))
  const a = useAcao(() => rpc('receber_compra', { p_compra: compra, p_itens: faltam.map((i) => ({ item_id: i.id, quantidade: qtd[i.id] })) }), fechar)
  return (
    <Janela titulo="Receber mercadoria" fechar={fechar}>
      <p>Confira quantas peças chegaram agora.</p>
      {faltam.map((i) => (
        <Campo key={i.id} rotulo={`${i.nome} ${i.cor}`} dica={`Faltam ${i.quantidade - i.quantidade_recebida}`}>
          <Inteiro valor={qtd[i.id]} max={i.quantidade - i.quantidade_recebida} mudar={(n) => setQtd({ ...qtd, [i.id]: n })} /></Campo>))}
      <Erro erro={a.error} />
      <button className="botao botao-principal w-full" disabled={a.isPending} onClick={() => a.mutate()}>Colocar no estoque</button>
    </Janela>
  )
}

export function CompraDetalhe() {
  const { id = '' } = useParams()
  const [janela, setJanela] = useState<'receber' | 'encerrar'>()
  const fechar = () => setJanela(undefined)
  const q = useQuery({
    queryKey: ['compra', id],
    queryFn: async () => ({
      c: (await sql<Compra>('select * from vw_compras where id = $1', [id]))[0] ?? null,
      itens: await sql<Item>(`select i.*, v.cor, p.nome from compra_itens i join variantes v on v.id = i.variante_id join produtos p on p.id = v.produto_id where i.compra_id = $1 order by i.id`, [id]),
    }),
  })
  return (
    <Carregar q={q}>{({ c, itens }) => !c ? <Vazio>Compra não encontrada.</Vazio> : (
      <div className="max-w-xl space-y-4">
        <Titulo voltar="/compras" acao={<Etiqueta tom={tom(c.status)}>{STATUS[c.status]}</Etiqueta>}>{c.fornecedor ?? 'Compra'}</Titulo>
        <p className="text-suave">{data(c.data)}{c.observacao && ` · ${c.observacao}`}</p>
        <ul className="cartao divide-y divide-linha py-1">{itens.map((i) => (
          <li key={i.id} className="flex justify-between gap-3 py-3">
            <span>{i.nome} <span className="text-suave">{i.cor}</span>
              <span className="block text-sm text-suave">{i.quantidade} × {reais(i.custo_unitario_centavos)} · recebido {i.quantidade_recebida} de {i.quantidade}</span></span>
            <span className="text-right tabular-nums">{reais(i.quantidade * i.custo_unitario_centavos)}
              {i.rateio_centavos > 0 && <span className="block text-sm text-suave">+ {reais(i.rateio_centavos)} de frete e impostos</span>}</span>
          </li>))}</ul>
        <dl className="cartao grid grid-cols-2 gap-1 tabular-nums [&>dd]:text-right">
          <dt>Frete</dt><dd>{reais(c.frete_centavos)}</dd><dt>Impostos</dt><dd>{reais(c.impostos_centavos)}</dd>
          <dt className="font-bold">Total</dt><dd className="font-bold">{reais(c.total_centavos)}</dd>
        </dl>
        {(c.status === 'a_caminho' || c.status === 'parcial') && <div className="flex flex-wrap gap-2">
          <button className="botao botao-principal flex-1" onClick={() => setJanela('receber')}>Receber mercadoria</button>
          <button className="botao botao-perigo" onClick={() => setJanela('encerrar')}>{c.status === 'parcial' ? 'Cancelar o que falta' : 'Cancelar compra'}</button>
        </div>}
        {janela === 'receber' && <Receber compra={id} itens={itens} fechar={fechar} />}
        {janela === 'encerrar' && <Confirmar titulo="Cancelar compra" botao="Cancelar o que não chegou" fechar={fechar}
          texto="As peças que ainda não chegaram deixam de ser esperadas. O que já entrou no estoque continua lá." fazer={() => rpc('encerrar_compra', { p_compra: id })} />}
      </div>)}</Carregar>
  )
}
