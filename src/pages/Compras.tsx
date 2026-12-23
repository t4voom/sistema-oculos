import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { STATUS, data, hoje, ok, reais, rpc, sb, type Compra, type Estoque } from '../lib'
import { Campo, Carregar, Confirmar, Dinheiro, Erro, Escolher, Etiqueta, Inteiro, Janela, Opcoes, Titulo, Vazio, useAcao } from '../ui'

const tom = (s: string) => (s === 'recebida' ? 'text-bom' : s === 'a_caminho' || s === 'parcial' ? 'text-destaque' : '')

export function Compras() {
  const [filtro, setFiltro] = useState('pendentes')
  const [limite, setLimite] = useState(50)
  const q = useQuery({
    queryKey: ['compras', filtro, limite],
    queryFn: () => {
      let c = sb.from('vw_compras').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false }).limit(limite)
      if (filtro === 'pendentes') c = c.in('status', ['a_caminho', 'parcial'])
      return ok<Compra[]>(c)
    },
  })
  return (
    <>
      <Titulo acao={<Link className="botao botao-principal" to="/compras/nova">Nova compra</Link>}>Compras</Titulo>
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
  const [id] = useState(() => crypto.randomUUID())
  const [itens, setItens] = useState<{ v: Estoque; quantidade: number; custo: number }[]>([])
  const [f, setF] = useState({ data: hoje(), fornecedor: '', frete: 0, impostos: 0, observacao: '' })
  const [escolhendo, setEscolhendo] = useState(false)
  const mudar = (i: number, m: object) => setItens(itens.map((x, j) => (j === i ? { ...x, ...m } : x)))
  const produtos = itens.reduce((s, i) => s + i.quantidade * i.custo, 0)
  const a = useAcao(async () => {
    if (itens.length === 0) throw new Error('Adicione pelo menos um item.')
    await rpc('registrar_compra', {
      p_id: id, p_data: f.data, p_fornecedor: f.fornecedor, p_frete: f.frete, p_impostos: f.impostos, p_observacao: f.observacao,
      p_itens: itens.map((i) => ({ variante_id: i.v.id, quantidade: i.quantidade, custo_centavos: i.custo })),
    })
  }, () => ir(`/compras/${id}`, { replace: true }))
  return (
    <form className="max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
      <Titulo>Nova compra</Titulo>
      {itens.map((x, i) => (
        <div key={x.v.id} className="cartao space-y-3">
          <div className="flex items-center justify-between gap-3"><b>{x.v.produto} <span className="font-normal text-suave">{x.v.cor}</span></b>
            <button type="button" className="botao" onClick={() => setItens(itens.filter((_, j) => j !== i))}>Tirar</button></div>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Quantidade"><Inteiro min={1} valor={x.quantidade} mudar={(quantidade) => mudar(i, { quantidade })} /></Campo>
            <Campo rotulo="Custo de cada"><Dinheiro valor={x.custo} mudar={(custo) => mudar(i, { custo })} /></Campo>
          </div>
        </div>))}
      <button type="button" className="botao w-full" onClick={() => setEscolhendo(true)}>Adicionar produto</button>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Frete"><Dinheiro valor={f.frete} mudar={(frete) => setF({ ...f, frete })} /></Campo>
        <Campo rotulo="Impostos"><Dinheiro valor={f.impostos} mudar={(impostos) => setF({ ...f, impostos })} /></Campo>
        <Campo rotulo="Data"><input className="campo" type="date" required value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
        <Campo rotulo="Fornecedor"><input className="campo" value={f.fornecedor} onChange={(e) => setF({ ...f, fornecedor: e.target.value })} /></Campo>
      </div>
      <Campo rotulo="Observação"><textarea className="campo" rows={2} value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} /></Campo>
      <p className="flex justify-between text-lg font-bold"><span>Total</span><span className="tabular-nums">{reais(produtos + f.frete + f.impostos)}</span></p>
      <p className="text-sm text-suave">Frete e impostos são divididos entre os itens pelo valor. O estoque só aumenta quando você registrar o recebimento.</p>
      <Erro erro={a.error} />
      <button className="botao botao-principal w-full" disabled={a.isPending}>{a.isPending ? 'Salvando…' : 'Salvar compra'}</button>
      {escolhendo && <Escolher titulo="Adicionar produto" fechar={() => setEscolhendo(false)} escolher={(v) => {
        if (!itens.some((i) => i.v.id === v.id)) setItens([...itens, { v, quantidade: 1, custo: v.custo_medio_centavos ?? 0 }])
        setEscolhendo(false)
      }} />}
    </form>
  )
}

type Item = {
  id: string; quantidade: number; quantidade_recebida: number; custo_unitario_centavos: number; rateio_centavos: number
  variantes: { cor: string; produtos: { nome: string } }
}

function Receber({ compra, itens, fechar }: { compra: string; itens: Item[]; fechar: () => void }) {
  const faltam = itens.filter((i) => i.quantidade > i.quantidade_recebida)
  const [qtd, setQtd] = useState<Record<string, number>>(Object.fromEntries(faltam.map((i) => [i.id, i.quantidade - i.quantidade_recebida])))
  const a = useAcao(() => rpc('receber_compra', { p_compra: compra, p_itens: faltam.map((i) => ({ item_id: i.id, quantidade: qtd[i.id] })) }), fechar)
  return (
    <Janela titulo="Receber mercadoria" fechar={fechar}>
      <p>Confira quantas peças chegaram agora.</p>
      {faltam.map((i) => (
        <Campo key={i.id} rotulo={`${i.variantes.produtos.nome} ${i.variantes.cor}`} dica={`Faltam ${i.quantidade - i.quantidade_recebida}`}>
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
      c: await ok<Compra | null>(sb.from('vw_compras').select('*').eq('id', id).maybeSingle()),
      itens: await ok<Item[]>(sb.from('compra_itens').select('*, variantes(cor, produtos(nome))').eq('compra_id', id).order('id') as any),
    }),
  })
  return (
    <Carregar q={q}>{({ c, itens }) => !c ? <Vazio>Compra não encontrada.</Vazio> : (
      <div className="max-w-xl space-y-4">
        <Titulo acao={<Etiqueta tom={tom(c.status)}>{STATUS[c.status]}</Etiqueta>}>{c.fornecedor ?? 'Compra'}</Titulo>
        <p className="text-suave">{data(c.data)}{c.observacao && ` · ${c.observacao}`}</p>
        <ul className="cartao divide-y divide-linha py-1">{itens.map((i) => (
          <li key={i.id} className="flex justify-between gap-3 py-3">
            <span>{i.variantes.produtos.nome} <span className="text-suave">{i.variantes.cor}</span>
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
