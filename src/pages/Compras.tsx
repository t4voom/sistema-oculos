import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { sql } from '../banco'
import { data, hoje, reais, rpc, type Compra, type Estoque } from '../lib'
import { Campo, Carregar, Confirmar, Dinheiro, Erro, Etiqueta, Foto, Icone, Inteiro, Janela, Opcoes, Titulo, Vazio, combina, useAcao, useEstoque, useRascunho } from '../ui'

const CONSULTA = `select v.*, c.etapa, c.rastreio, c.previsao,
  (select coalesce(jsonb_agg(f.foto_path), '[]') from (select distinct x.foto_path from compra_itens i join variantes x on x.id = i.variante_id
    where i.compra_id = v.id and x.foto_path is not null limit 5) f) as fotos
  from vw_compras v join compras c on c.id = v.id`
const ESPERANDO = "('a_caminho', 'parcial')"
const STATUS: Record<string, string> = { a_caminho: 'Esperando chegar', parcial: 'Chegou uma parte', recebida: 'Chegou', encerrada: 'Encerrada', cancelada: 'Cancelada' }
const ETAPAS: [string, string, string][] = [['comprado', '🛒', 'Comprado'], ['enviado', '✈️', 'Viajando'], ['no_brasil', '🛬', 'No Brasil'], ['entrega', '🚚', 'Entrega'], ['chegou', '📦', 'Chegou']]

const esperando = (c: Compra) => c.status === 'a_caminho' || c.status === 'parcial'
const codigos = (c: Compra) => (c.rastreio ?? '').split(/[\s,;]+/).filter(Boolean)
const pecas = (n: number) => `${n} ${n === 1 ? 'peça' : 'peças'}`

/** O caminho da compra. Com `mudar`, cada etapa vira um botão. */
function Caminho({ c, mudar, travado }: { c: Compra; mudar?: (etapa: string) => void; travado?: boolean }) {
  const atual = c.status === 'recebida' ? 4 : ETAPAS.findIndex(([k]) => k === c.etapa)
  return (
    <ol className="flex" aria-label={`Etapa: ${ETAPAS[atual][2]}`}>{ETAPAS.map(([k, emoji, nome], i) => {
      const bola = <><span className={`relative z-1 mx-auto grid size-11 place-items-center rounded-full text-xl ${i <= atual ? 'bg-destaque' : 'bg-campo grayscale'} ${i === atual ? 'ring-4 ring-destaque/25' : ''}`}>{emoji}</span>
        <span className={`mt-1.5 block text-xs ${i === atual ? 'font-bold' : 'text-suave'}`}>{nome}</span></>
      return (
        <li key={k} aria-current={i === atual ? 'step' : undefined} className="relative flex-1 text-center">
          {i > 0 && <span aria-hidden className={`absolute top-5 right-1/2 h-1 w-full ${i <= atual ? 'bg-destaque' : 'bg-campo'}`} />}
          {mudar ? <button type="button" className="relative w-full" disabled={travado} onClick={() => mudar(k)}>{bola}</button> : <span className="relative block">{bola}</span>}
        </li>)
    })}</ol>
  )
}

const Previsao = ({ c }: { c: Compra }) => !esperando(c) ? null
  : !c.previsao ? <span className="text-suave">Sem previsão</span>
    : c.previsao < hoje() ? <span className="font-semibold text-ruim">Era para ter chegado em {data(c.previsao)}</span>
      : <span className="text-suave">Previsto para {data(c.previsao)}</span>

export function Compras() {
  const [filtro, setFiltro] = useState('esperando')
  const q = useQuery({
    queryKey: ['compras', filtro],
    queryFn: () => sql<Compra>(`${CONSULTA} where v.status ${filtro === 'esperando' ? '' : 'not'} in ${ESPERANDO} order by v.data desc, v.criado_em desc limit 200`),
  })
  return (
    <>
      <Titulo acao={<Link className="botao botao-principal" to="/compras/nova">+ Nova compra</Link>}>Compras</Titulo>
      <div className="mb-6 rounded-full bg-cartao md:max-w-md"><Opcoes rotulo="Mostrar" opcoes={{ esperando: 'Esperando chegar', historico: 'Já chegaram' }} valor={filtro} mudar={setFiltro} /></div>
      <Carregar q={q}>{(lista) => lista.length === 0
        ? <Vazio>{filtro === 'esperando' ? <>Nada a caminho no momento.<br /><Link className="botao botao-principal mt-3" to="/compras/nova">Montar uma compra</Link></> : 'Nenhuma compra chegou ainda.'}</Vazio>
        : <ul className="grid gap-4 md:grid-cols-2">{lista.map((c) => (
          <li key={c.id}><Link to={`/compras/${c.id}`} className="cartao block h-full space-y-4">
            <span className="flex items-start justify-between gap-3"><span><b className="block text-lg">{c.fornecedor ?? 'Compra'}</b><span className="text-sm text-suave">{data(c.data)} · {pecas(c.pecas)}</span></span>
              <b className="text-lg tabular-nums">{reais(c.total_centavos)}</b></span>
            {c.fotos.length > 0 && <span className="flex gap-2">{c.fotos.map((f) => <Foto key={f} path={f} />)}</span>}
            {esperando(c) && <Caminho c={c} />}
            <span className="flex flex-wrap items-center justify-between gap-2 text-sm"><Previsao c={c} />
              {c.status !== 'a_caminho' && <Etiqueta tom={c.status === 'recebida' ? 'text-bom' : ''}>{STATUS[c.status]}{c.status === 'parcial' && ` (${c.recebidas} de ${c.pecas})`}</Etiqueta>}</span>
          </Link></li>))}</ul>}</Carregar>
    </>
  )
}

type Escolha = { qtd: number; custo?: number }

export function NovaCompra() {
  const ir = useNavigate()
  const estoque = useEstoque()
  const links = useQuery({
    queryKey: ['links', 'compra'],
    queryFn: () => sql<{ produto_id: string; url: string; preco: number | null }>(`select distinct on (produto_id) produto_id, url, preco_centavos as preco from links
      where produto_id is not null and arquivado_em is null order by produto_id, criado_em desc, id`),
  })
  const [busca, setBusca] = useState('')
  const [r, mudar, limpar] = useRascunho('nova-compra', () => ({
    id: crypto.randomUUID() as string, itens: {} as Record<string, Escolha>, frete: 0, impostos: 0, data: hoje(), loja: 'AliExpress', previsao: '',
  }))
  const linkDe = (v: Estoque) => links.data?.find((l) => l.produto_id === v.produto_id)
  const custoDe = (v: Estoque) => r.itens[v.id]?.custo ?? linkDe(v)?.preco ?? v.custo_centavos ?? 0
  const ativos = (estoque.data ?? []).filter((v) => v.ativo)
  const itens = ativos.filter((v) => (r.itens[v.id]?.qtd ?? 0) > 0).map((v) => ({ v, qtd: r.itens[v.id].qtd, custo: custoDe(v) }))
  const total = itens.reduce((s, i) => s + i.qtd, 0)
  const produtos = itens.reduce((s, i) => s + i.qtd * i.custo, 0)
  const pagar = produtos + r.frete + r.impostos
  const venda = itens.reduce((s, i) => s + i.qtd * i.v.preco_centavos, 0)
  const precoDe = (cores: Estoque[], custo: number) => mudar((r) => ({ itens: { ...r.itens, ...Object.fromEntries(cores.map((v) => [v.id, { qtd: r.itens[v.id]?.qtd ?? 0, custo }])) } }))
  const deCada = (n: number) => mudar((r) => ({ itens: Object.fromEntries(ativos.map((v) => [v.id, { ...r.itens[v.id], qtd: n }])) }))
  const igual = ativos.length > 0 && ativos.every((v) => (r.itens[v.id]?.qtd ?? 0) === (r.itens[ativos[0].id]?.qtd ?? 0)) ? r.itens[ativos[0].id]?.qtd ?? 0 : null
  const a = useAcao(async () => {
    const semValor = itens.find((i) => i.custo === 0)
    if (semValor) throw new Error(`Informe quanto custa cada ${semValor.v.produto} ${semValor.v.cor}.`)
    await rpc('registrar_compra', {
      p_id: r.id, p_data: r.data, p_fornecedor: r.loja, p_frete: r.frete, p_impostos: r.impostos,
      p_itens: itens.map((i) => ({ variante_id: i.v.id, quantidade: i.qtd, custo_centavos: i.custo })),
    })
    await sql('update compras set previsao = $2 where id = $1', [r.id, r.previsao || null])
  }, () => { limpar(); ir(`/compras/${r.id}`, { replace: true }) })
  const grupos = new Map<string, Estoque[]>()
  for (const v of ativos) if (combina(busca, v.produto, v.marca, v.cor)) grupos.set(v.produto_id, [...(grupos.get(v.produto_id) ?? []), v])
  return (
    <form onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
      <Titulo voltar="/compras" acao={total > 0 && <button type="button" className="min-h-11 text-sm underline" onClick={() => limpar()}>Começar de novo</button>}>Nova compra</Titulo>
      <Carregar q={estoque}>{() => <Carregar q={links}>{() => ativos.length === 0
        ? <Vazio>Cadastre um óculos antes de montar a compra.<br /><Link className="botao botao-principal mt-3" to="/links">Colar o link de um óculos</Link></Vazio>
        : <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-4">
            <div className="cartao space-y-3"><p className="font-semibold">Quantos de cada?</p>
              <div className="flex flex-wrap gap-2">{[1, 2, 3, 5].map((n) => (
                <button key={n} type="button" aria-pressed={igual === n} className={`botao ${igual === n ? 'botao-principal' : ''}`} onClick={() => deCada(n)}>{n} de cada</button>))}
                {total > 0 && <button type="button" className="botao" onClick={() => deCada(0)}>Zerar</button>}</div>
              <p className="text-sm text-suave">Ou escolha um por um aqui embaixo.</p></div>
            {ativos.length > 6 && <input className="campo bg-cartao!" type="search" placeholder="Buscar óculos" aria-label="Buscar óculos" value={busca} onChange={(e) => setBusca(e.target.value)} />}
            <ul className="space-y-4">{[...grupos].map(([id, cores]) => (
              <li key={id} className="cartao">
                <div className="flex items-start justify-between gap-3"><h2 className="font-bold">{cores[0].produto}</h2>
                  {linkDe(cores[0]) && <a className="shrink-0 text-sm font-medium text-destaque underline" href={linkDe(cores[0])!.url} target="_blank" rel="noopener noreferrer">Abrir na loja</a>}</div>
                <ul className="divide-y divide-linha">{cores.map((v) => {
                  const qtd = r.itens[v.id]?.qtd ?? 0
                  return (
                    <li key={v.id} className="py-3 last:pb-0">
                      <div className="flex items-center gap-3"><Foto path={v.foto_path} />
                        <div className="min-w-0 flex-1"><b className="block">{v.cor}</b><span className="text-sm text-suave">{reais(custoDe(v))} · {v.quantidade} em estoque</span></div>
                        <div role="group" aria-label={`Quantidade de ${v.produto} ${v.cor}`} className="flex items-center rounded-full bg-campo">
                          <button type="button" aria-label="Menos" className="grid size-11 place-items-center text-2xl disabled:opacity-30" disabled={qtd === 0} onClick={() => mudar((r) => ({ itens: { ...r.itens, [v.id]: { ...r.itens[v.id], qtd: Math.max(0, (r.itens[v.id]?.qtd ?? 0) - 1) } } }))}>−</button>
                          <output className="w-7 text-center font-bold tabular-nums">{qtd}</output>
                          <button type="button" aria-label="Mais" className="grid size-11 place-items-center text-2xl text-destaque" onClick={() => mudar((r) => ({ itens: { ...r.itens, [v.id]: { ...r.itens[v.id], qtd: (r.itens[v.id]?.qtd ?? 0) + 1 } } }))}>+</button>
                        </div></div>
                    </li>)
                })}</ul>
                {cores.some((v) => (r.itens[v.id]?.qtd ?? 0) > 0) && <div className="mt-4 max-w-44"><Campo rotulo="Preço de cada"><Dinheiro valor={custoDe(cores[0])} mudar={(custo) => precoDe(cores, custo)} /></Campo></div>}
              </li>))}</ul>
          </div>
          <div className="cartao space-y-4 lg:sticky lg:top-24">
            <h2 className="text-lg font-bold">Resumo</h2>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Frete"><Dinheiro valor={r.frete} mudar={(frete) => mudar({ frete })} /></Campo>
              <Campo rotulo="Impostos"><Dinheiro valor={r.impostos} mudar={(impostos) => mudar({ impostos })} /></Campo>
              <Campo rotulo="Loja"><input className="campo" value={r.loja} onChange={(e) => mudar({ loja: e.target.value })} /></Campo>
              <Campo rotulo="Comprei em"><input className="campo" type="date" required max={hoje()} value={r.data} onChange={(e) => mudar({ data: e.target.value })} /></Campo>
            </div>
            <Campo rotulo="Chega até (opcional)" dica="A loja mostra a data no pedido."><input className="campo" type="date" min={r.data} value={r.previsao} onChange={(e) => mudar({ previsao: e.target.value })} /></Campo>
            <dl className="space-y-1.5 tabular-nums [&>div]:flex [&>div]:justify-between [&>div]:gap-3">
              <div className="text-suave"><dt>{pecas(total)}</dt><dd>{reais(produtos)}</dd></div>
              {r.frete + r.impostos > 0 && <div className="text-suave"><dt>Frete e impostos</dt><dd>{reais(r.frete + r.impostos)}</dd></div>}
              <div className="border-t border-linha pt-2 text-xl font-bold"><dt>Total</dt><dd>{reais(pagar)}</dd></div>
              {total > 0 && <><div className="text-suave"><dt>Média por peça</dt><dd>{reais(Math.round(pagar / total))}</dd></div>
                <div className={venda >= pagar ? 'text-bom' : 'text-ruim'}><dt>{venda >= pagar ? 'Sobra se vender tudo' : 'Falta se vender tudo'}</dt><dd>{reais(Math.abs(venda - pagar))}</dd></div></>}
            </dl>
            {total > 0 && <p className="text-sm text-suave">A sobra ainda não desconta as taxas de venda. Frete e impostos entram no “Paguei” de cada óculos.</p>}
            <Erro erro={a.error} />
            <button className="botao botao-principal min-h-14 w-full text-lg" disabled={total === 0 || a.isPending}>{a.isPending ? 'Salvando…' : 'Já comprei, esperar chegar'}</button>
          </div>
        </div>}</Carregar>}</Carregar>
    </form>
  )
}

type Item = { id: string; quantidade: number; quantidade_recebida: number; custo_unitario_centavos: number; rateio_centavos: number; cor: string; nome: string; foto_path: string | null }

function Receber({ compra, itens, fechar }: { compra: string; itens: Item[]; fechar: () => void }) {
  const faltam = itens.filter((i) => i.quantidade > i.quantidade_recebida)
  const [qtd, setQtd] = useState<Record<string, number>>(() => Object.fromEntries(faltam.map((i) => [i.id, i.quantidade - i.quantidade_recebida])))
  const a = useAcao(() => rpc('receber_compra', { p_compra: compra, p_itens: faltam.map((i) => ({ item_id: i.id, quantidade: qtd[i.id] })) }), fechar)
  return (
    <Janela titulo="Chegou!" fechar={fechar}>
      <p>Confira quantas peças vieram. Se faltou alguma, diminua: ela continua sendo esperada.</p>
      {faltam.map((i) => (
        <Campo key={i.id} rotulo={`${i.nome} ${i.cor}`} dica={`De ${i.quantidade - i.quantidade_recebida} esperadas`}>
          <Inteiro valor={qtd[i.id]} max={i.quantidade - i.quantidade_recebida} mudar={(n) => setQtd((q) => ({ ...q, [i.id]: n }))} /></Campo>))}
      <Erro erro={a.error} />
      <button className="botao botao-principal w-full" disabled={a.isPending} onClick={() => a.mutate()}>Colocar no estoque</button>
    </Janela>
  )
}

function EditarRastreio({ c, fechar }: { c: Compra; fechar: () => void }) {
  const [rastreio, setRastreio] = useState(c.rastreio ?? '')
  const [previsao, setPrevisao] = useState(c.previsao ?? '')
  const a = useAcao(() => sql(`update compras set rastreio = $2::text, previsao = $3, etapa = case when etapa = 'comprado' and $2::text is not null then 'enviado' else etapa end where id = $1`,
    [c.id, rastreio.trim().toUpperCase() || null, previsao || null]), fechar)
  return (
    <Janela titulo="Rastreio" fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <Campo rotulo="Código de rastreio" dica="No AliExpress: Meus pedidos → Rastrear. Não é o número do pedido. Se veio mais de um, separe com espaço.">
          <input className="campo uppercase" autoCapitalize="characters" autoCorrect="off" placeholder="Ex.: LB123456789CN" value={rastreio} onChange={(e) => setRastreio(e.target.value)} /></Campo>
        <Campo rotulo="Chega até"><input className="campo" type="date" value={previsao} onChange={(e) => setPrevisao(e.target.value)} /></Campo>
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>Salvar</button>
      </form>
    </Janela>
  )
}

function Rastreio({ c, editar }: { c: Compra; editar: () => void }) {
  const [copiado, setCopiado] = useState('')
  const lista = codigos(c)
  if (lista.length === 0) return (
    <section className="cartao space-y-3"><h2 className="text-lg font-bold">Onde está?</h2>
      <p className="text-suave">Quando a loja enviar, guarde aqui o código de rastreio para ver em que lugar do mundo está o pacote.</p>
      <button className="botao botao-principal" onClick={editar}>Colocar código</button></section>)
  return (
    <section className="cartao space-y-4"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Onde está?</h2><button className="botao" onClick={editar}>Editar</button></div>
      {lista.map((n) => (
        <div key={n} className="space-y-3">
          <button className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl bg-campo px-4 text-left" onClick={() => { navigator.clipboard.writeText(n).then(() => setCopiado(n), () => {}) }}>
            <b className="min-w-0 break-all">{n}</b><span className="text-sm text-destaque" role="status">{copiado === n ? 'Copiado' : 'Copiar'}</span></button>
          <div className="flex flex-wrap gap-2">
            <a className="botao botao-principal" href={`https://t.17track.net/pt#nums=${encodeURIComponent(n)}`} target="_blank" rel="noopener noreferrer"><Icone nome="mundo" /> Ver onde está</a>
            <a className="botao" href={`https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(n)}`} target="_blank" rel="noopener noreferrer">Correios</a>
          </div></div>))}
      <p className="text-sm text-suave">Abre um site de rastreio. Depois, toque na etapa certa lá em cima para guardar onde está.</p>
    </section>)
}

export function CompraDetalhe() {
  const { id = '' } = useParams()
  const [janela, setJanela] = useState<'receber' | 'rastreio' | 'cancelar'>()
  const fechar = () => setJanela(undefined)
  const q = useQuery({
    queryKey: ['compra', id],
    queryFn: async () => ({
      c: (await sql<Compra>(`${CONSULTA} where v.id = $1`, [id]))[0] ?? null,
      itens: await sql<Item>(`select i.*, v.cor, v.foto_path, p.nome from compra_itens i join variantes v on v.id = i.variante_id join produtos p on p.id = v.produto_id
        where i.compra_id = $1 order by p.nome, v.cor, i.id`, [id]),
    }),
  })
  const etapa = useAcao((nova: string) => sql('update compras set etapa = $2 where id = $1', [id, nova]))
  return (
    <Carregar q={q}>{({ c, itens }) => !c ? <Vazio>Compra não encontrada. <Link className="underline" to="/compras">Ver compras</Link></Vazio> : (
      <div className="mx-auto max-w-2xl space-y-4">
        <Titulo voltar="/compras" acao={<Etiqueta tom={c.status === 'recebida' ? 'text-bom' : esperando(c) ? 'text-destaque' : ''}>{STATUS[c.status]}</Etiqueta>}>{c.fornecedor ?? 'Compra'}</Titulo>
        {esperando(c) && <section className="cartao space-y-5">
          <Caminho c={c} travado={etapa.isPending} mudar={(k) => (k === 'chegou' ? setJanela('receber') : etapa.mutate(k))} />
          <p className="flex flex-wrap justify-between gap-2 text-sm"><Previsao c={c} /><button className="font-medium text-destaque underline" onClick={() => setJanela('rastreio')}>{c.previsao ? 'Mudar data' : 'Colocar data'}</button></p>
          <Erro erro={etapa.error} />
          <button className="botao botao-principal min-h-14 w-full text-lg" onClick={() => setJanela('receber')}>Chegou, colocar no estoque</button>
        </section>}
        {(esperando(c) || c.rastreio) && <Rastreio c={c} editar={() => setJanela('rastreio')} />}
        <section className="cartao"><h2 className="text-lg font-bold">O que comprei</h2>
          <ul className="divide-y divide-linha">{itens.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-3"><Foto path={i.foto_path} />
              <span className="min-w-0 flex-1"><b className="block">{i.nome}</b><span className="text-sm text-suave">{i.cor} · {i.quantidade} × {reais(i.custo_unitario_centavos)}
                {i.quantidade_recebida > 0 && i.quantidade_recebida < i.quantidade && ` · ${i.quantidade_recebida} de ${i.quantidade} chegaram`}</span></span>
              <span className="tabular-nums">{reais(i.quantidade * i.custo_unitario_centavos)}</span></li>))}</ul>
          <dl className="space-y-1 border-t border-linha pt-3 tabular-nums [&>div]:flex [&>div]:justify-between">
            {c.frete_centavos > 0 && <div className="text-suave"><dt>Frete</dt><dd>{reais(c.frete_centavos)}</dd></div>}
            {c.impostos_centavos > 0 && <div className="text-suave"><dt>Impostos</dt><dd>{reais(c.impostos_centavos)}</dd></div>}
            <div className="text-lg font-bold"><dt>Total</dt><dd>{reais(c.total_centavos)}</dd></div>
            <div className="text-sm text-suave"><dt>Comprado em</dt><dd>{data(c.data)}</dd></div>
          </dl></section>
        {esperando(c) && <button className="botao botao-perigo" onClick={() => setJanela('cancelar')}>{c.status === 'parcial' ? 'Cancelar o que falta' : 'Cancelar compra'}</button>}
        {janela === 'receber' && <Receber compra={id} itens={itens} fechar={fechar} />}
        {janela === 'rastreio' && <EditarRastreio c={c} fechar={fechar} />}
        {janela === 'cancelar' && <Confirmar titulo="Cancelar compra" botao="Cancelar o que não chegou" fechar={fechar}
          texto="As peças que ainda não chegaram deixam de ser esperadas. O que já entrou no estoque continua lá." fazer={() => rpc('encerrar_compra', { p_compra: id })} />}
      </div>)}</Carregar>
  )
}
