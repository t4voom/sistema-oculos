import { useQuery } from '@tanstack/react-query'
import { useRef, useState, type ReactNode, type Dispatch, type SetStateAction } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MOTIVOS, data, enviarFoto, reais, rpc, type Estoque, type Link as LinkCompra } from '../lib'
import { sql } from '../banco'
import { Campo, Carregar, Confirmar, Dinheiro, Erro, EscolherFoto, Etiqueta, Foto, Inteiro, Janela, Marcar, Opcoes, Precos, Titulo, Vazio, combina, useAcao, useEstoque } from '../ui'
import { LinkForm } from './Links'

type Produto = {
  id: string; nome: string; marca: string | null; formato: string | null; descricao: string | null
  polarizado: boolean; uv_confirmado: boolean; preco_centavos: number; arquivado_em: string | null
}
type Dados = { nome: string; marca: string; formato: string; descricao: string; polarizado: boolean; uv_confirmado: boolean; preco_centavos: number }

function CartaoOculos({ cores }: { cores: Estoque[] }) {
  const [id, setId] = useState(() => (cores.find((c) => c.quantidade > 0) ?? cores[0]).id)
  const v = cores.find((c) => c.id === id) ?? cores[0]
  return (
    <li className="cartao flex flex-col overflow-hidden p-0">
      <Link to={`/produtos/${v.produto_id}`} className="relative block" aria-label={`Abrir ${v.produto}`}>
        <Foto path={v.foto_path} capa />
        <span className={`absolute top-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold ${v.quantidade > 0 && v.estoque_baixo ? 'text-[#b4232a]' : 'text-[#14202b]'}`}>
          {v.quantidade === 0 ? 'Sem estoque' : v.quantidade === 1 ? 'Resta 1' : `${v.quantidade} em estoque`}</span>
      </Link>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <Link to={`/produtos/${v.produto_id}`} className="block"><h2 className="text-lg leading-snug font-semibold">{v.produto}</h2><p className="text-suave">{v.cor}</p></Link>
        {cores.length > 1 && <div role="group" aria-label={`Cores de ${v.produto}`} className="flex flex-wrap gap-2">{cores.map((c) => (
          <button key={c.id} type="button" aria-label={c.cor} title={c.cor} aria-pressed={c.id === v.id} onClick={() => setId(c.id)}
            className={`overflow-hidden rounded-2xl ring-offset-2 ring-offset-cartao transition ${c.id === v.id ? 'ring-2 ring-destaque' : 'opacity-60 hover:opacity-100'}`}><Foto path={c.foto_path} /></button>))}</div>}
        <div className="mt-auto border-t border-linha pt-4"><Precos custo={v.custo_centavos} preco={v.preco_centavos} /></div>
      </div>
    </li>
  )
}

export function Produtos() {
  const [busca, setBusca] = useState('')
  const [arquivados, setArquivados] = useState(false)
  const estoque = useEstoque()
  const semCor = useQuery({
    queryKey: ['sem-cor'],
    queryFn: () => sql<Produto>('select * from produtos p where not exists (select 1 from variantes v where v.produto_id = p.id) order by nome'),
  })
  return (
    <>
      <Titulo acao={<Link className="botao botao-principal" to="/produtos/novo">+ Novo óculos</Link>}>{arquivados ? 'Arquivados' : 'Produtos'}</Titulo>
      <input className="campo mb-6 bg-cartao! md:max-w-md" type="search" placeholder="Buscar óculos" aria-label="Buscar produtos" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <Carregar q={estoque}>{(est) => {
        const grupos = new Map<string, Estoque[]>()
        for (const v of est) if (v.ativo !== arquivados && combina(busca, v.produto, v.marca, v.cor)) grupos.set(v.produto_id, [...(grupos.get(v.produto_id) ?? []), v])
        const soltos = arquivados ? [] : (semCor.data ?? []).filter((p) => combina(busca, p.nome, p.marca))
        return grupos.size + soltos.length === 0
          ? <Vazio>{busca || arquivados ? 'Nenhum óculos aqui.' : <>Você ainda não cadastrou nenhum óculos.<br /><Link className="botao botao-principal mt-3" to="/produtos/novo">Cadastrar o primeiro</Link></>}</Vazio>
          : <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[...grupos].map(([id, cores]) => <CartaoOculos key={id} cores={cores} />)}
            {soltos.map((p) => <li key={p.id}><Link to={`/produtos/${p.id}`} className="cartao block"><b>{p.nome}</b><span className="block text-suave">Falta cadastrar uma cor</span></Link></li>)}
          </ul>
      }}</Carregar>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm text-suave">
        <p>A diferença ainda não desconta as taxas de venda. <Link className="font-medium text-destaque underline" to="/calculadora">Calcular com as taxas</Link></p>
        <button className="min-h-11 font-medium text-destaque" onClick={() => setArquivados(!arquivados)}>{arquivados ? 'Voltar aos ativos' : 'Ver arquivados'}</button>
      </div>
    </>
  )
}

const Detalhes = ({ children }: { children: ReactNode }) => (
  <details className="cartao group"><summary className="min-h-6 font-medium">Mais detalhes (opcional)</summary><div className="mt-4 space-y-4">{children}</div></details>
)
const Uv = ({ f, setF }: { f: Dados; setF: Dispatch<SetStateAction<Dados>> }) => (
  <Marcar valor={f.uv_confirmado} mudar={(uv_confirmado) => setF((f) => ({ ...f, uv_confirmado }))}>Tenho certeza de que a lente tem proteção UV</Marcar>
)
function CamposExtras({ f, setF }: { f: Dados; setF: Dispatch<SetStateAction<Dados>> }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Marca"><input className="campo" value={f.marca} onChange={(e) => setF((f) => ({ ...f, marca: e.target.value }))} /></Campo>
        <Campo rotulo="Formato"><input className="campo" placeholder="Redondo, aviador…" value={f.formato} onChange={(e) => setF((f) => ({ ...f, formato: e.target.value }))} /></Campo>
      </div>
      <Marcar valor={f.polarizado} mudar={(polarizado) => setF((f) => ({ ...f, polarizado }))}>Lente polarizada</Marcar>
      <Campo rotulo="Descrição"><textarea className="campo" rows={2} value={f.descricao} onChange={(e) => setF((f) => ({ ...f, descricao: e.target.value }))} /></Campo>
    </>
  )
}
const COLUNAS = 'nome, marca, formato, descricao, polarizado, uv_confirmado, preco_centavos'
const paraBanco = (f: Dados) => [
  f.nome.trim(), f.marca.trim() || null, f.formato.trim() || null, f.descricao.trim() || null, f.polarizado, f.uv_confirmado, f.preco_centavos,
]
const vazio: Dados = { nome: '', marca: '', formato: '', descricao: '', polarizado: false, uv_confirmado: false, preco_centavos: 0 }

type Cor = { id: string; cor: string; minimo: number; foto: File | null; quantidade: number }
const corNova = (): Cor => ({ id: crypto.randomUUID(), cor: '', minimo: 0, foto: null, quantidade: 0 })

export function ProdutoForm() {
  const [params] = useSearchParams()
  const linkId = params.get('link')
  const q = useQuery({
    queryKey: ['link', linkId], enabled: Boolean(linkId), staleTime: Infinity,
    queryFn: async () => (await sql<LinkCompra>('select * from links where id = $1', [linkId]))[0],
  })
  if (linkId) return <Carregar q={q}>{(l) => <NovoProduto link={l} />}</Carregar>
  return <NovoProduto />
}

function NovoProduto({ link }: { link?: LinkCompra }) {
  const ir = useNavigate()
  const [id] = useState(() => crypto.randomUUID())
  const [f, setF] = useState<Dados>({ ...vazio, nome: link?.titulo ?? '' })
  const [custo, setCusto] = useState(link?.preco_centavos ?? 0)
  const [cores, setCores] = useState<Cor[]>([corNova()])
  // Se algo falhar no meio, tentar de novo continua de onde parou.
  const feito = useRef(new Set<string>())
  const fotos = useRef(new Map<File, string>())
  const passo = async (nome: string, f: () => Promise<unknown>) => {
    if (feito.current.has(nome)) return
    await f()
    feito.current.add(nome)
  }
  const mudar = (i: number, m: Partial<Cor>) => setCores((cores) => cores.map((c, j) => (j === i ? { ...c, ...m } : c)))
  const a = useAcao(async () => {
    if (custo === 0 && cores.some((c) => c.quantidade > 0)) throw new Error('Informe quanto você pagou em cada peça.')
    for (const { foto } of cores) if (foto && !fotos.current.has(foto)) fotos.current.set(foto, await enviarFoto(foto))
    await passo('produto', () => sql(`insert into produtos (id, ${COLUNAS}) values ($1, $2, $3, $4, $5, $6, $7, $8)`, [id, ...paraBanco(f)]))
    for (const c of cores) {
      await passo(`cor ${c.id}`, () => sql(
        'insert into variantes (id, produto_id, cor, estoque_minimo, foto_path, ultimo_custo_centavos) values ($1, $2, $3, $4, $5, $6)',
        [c.id, id, c.cor.trim(), c.minimo, c.foto ? fotos.current.get(c.foto) : null, custo || null]))
      if (c.quantidade > 0) await passo(`estoque ${c.id}`, () => rpc('movimentar_estoque', {
        p_variante: c.id, p_quantidade: c.quantidade, p_motivo: 'estoque_inicial', p_custo_unitario: custo,
      }))
    }
    if (link) await passo('link', () => sql('update links set produto_id = $1, preco_centavos = $3 where id = $2', [id, link.id, custo || null]))
  }, () => ir(`/produtos/${id}`, { replace: true }))
  return (
    <form className="mx-auto max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
      <Titulo voltar="/produtos">Novo óculos</Titulo>
      {link && <p className="text-suave">A partir do link “{link.titulo}”. O valor pago veio de lá.</p>}
      <div className="cartao space-y-4">
        <Campo rotulo="Nome"><input className="campo" required placeholder="Ex.: Aviador polarizado" value={f.nome} onChange={(e) => setF((f) => ({ ...f, nome: e.target.value }))} /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Quanto paguei"><Dinheiro valor={custo} mudar={setCusto} /></Campo>
          <Campo rotulo="Por quanto vendo"><Dinheiro valor={f.preco_centavos} mudar={(preco_centavos) => setF((f) => ({ ...f, preco_centavos }))} /></Campo>
        </div>
        {custo > 0 && f.preco_centavos > 0 && <Precos custo={custo} preco={f.preco_centavos} />}
        <Uv f={f} setF={setF} />
      </div>
      {cores.map((c, i) => (
        <fieldset key={c.id} className="cartao space-y-4">
          <legend className="sr-only">Cor {i + 1}</legend>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Cor"><input className="campo" required placeholder="Ex.: Preto" value={c.cor} onChange={(e) => mudar(i, { cor: e.target.value })} /></Campo>
            <Campo rotulo="Quantos já tenho"><Inteiro valor={c.quantidade} mudar={(quantidade) => mudar(i, { quantidade })} /></Campo>
          </div>
          <EscolherFoto arquivo={c.foto} mudar={(foto) => mudar(i, { foto })} />
          <Campo rotulo="Avisar quando restarem" dica="0 = não avisar"><Inteiro valor={c.minimo} mudar={(minimo) => mudar(i, { minimo })} /></Campo>
          {cores.length > 1 && <button type="button" className="botao" onClick={() => setCores((cores) => cores.filter((_, j) => j !== i))}>Remover cor</button>}
        </fieldset>))}
      <button type="button" className="botao w-full" onClick={() => setCores((cores) => [...cores, corNova()])}>+ Outra cor</button>
      <Detalhes><CamposExtras f={f} setF={setF} /></Detalhes>
      <Erro erro={a.error} />
      <button className="botao botao-principal min-h-14 w-full text-lg" disabled={a.isPending}>{a.isPending ? 'Salvando…' : 'Salvar óculos'}</button>
    </form>
  )
}

function EditarProduto({ p, fechar }: { p: Produto; fechar: () => void }) {
  const [f, setF] = useState<Dados>({ ...p, marca: p.marca ?? '', formato: p.formato ?? '', descricao: p.descricao ?? '' })
  const a = useAcao(() => sql(`update produtos set (${COLUNAS}) = ($2, $3, $4, $5, $6, $7, $8) where id = $1`, [p.id, ...paraBanco(f)]), fechar)
  return (
    <Janela titulo="Editar óculos" fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <Campo rotulo="Nome"><input className="campo" required value={f.nome} onChange={(e) => setF((f) => ({ ...f, nome: e.target.value }))} /></Campo>
        <Campo rotulo="Por quanto vendo"><Dinheiro valor={f.preco_centavos} mudar={(preco_centavos) => setF((f) => ({ ...f, preco_centavos }))} /></Campo>
        <Uv f={f} setF={setF} />
        <CamposExtras f={f} setF={setF} />
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>Salvar</button>
      </form>
    </Janela>
  )
}

function EditarCor({ produtoId, custo, v, fechar }: { produtoId: string; custo: number | null; v?: Estoque; fechar: () => void }) {
  const [cor, setCor] = useState(v?.cor ?? '')
  const [estoque_minimo, setMinimo] = useState(v?.estoque_minimo ?? 0)
  const [foto, setFoto] = useState<File | null>(null)
  const a = useAcao(async () => {
    const linha = [cor.trim(), estoque_minimo, foto ? await enviarFoto(foto) : v?.foto_path ?? null]
    if (v) await sql('update variantes set cor = $1, estoque_minimo = $2, foto_path = $3 where id = $4', [...linha, v.id])
    else await sql('insert into variantes (cor, estoque_minimo, foto_path, produto_id, ultimo_custo_centavos) values ($1, $2, $3, $4, $5)', [...linha, produtoId, custo])
  }, fechar)
  return (
    <Janela titulo={v ? 'Editar cor' : 'Nova cor'} fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <Campo rotulo="Cor"><input className="campo" required value={cor} onChange={(e) => setCor(e.target.value)} /></Campo>
        <EscolherFoto arquivo={foto} atual={v?.foto_path} mudar={setFoto} />
        <Campo rotulo="Avisar quando restarem" dica="0 = não avisar"><Inteiro valor={estoque_minimo} mudar={setMinimo} /></Campo>
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>{a.isPending ? 'Salvando…' : 'Salvar'}</button>
      </form>
    </Janela>
  )
}

function Movimentar({ v, doLink, entrada, fechar }: { v: Estoque; doLink: boolean; entrada: boolean; fechar: () => void }) {
  const [sentido, setSentido] = useState(entrada ? 'entrada' : 'saida')
  const [motivo, setMotivo] = useState(entrada ? 'ajuste' : 'defeito')
  const [quantidade, setQuantidade] = useState(1)
  const [custo, setCusto] = useState(v.custo_centavos ?? 0)
  const [obs, setObs] = useState('')
  const a = useAcao(() => rpc('movimentar_estoque', {
    p_variante: v.id, p_quantidade: sentido === 'saida' ? -quantidade : quantidade, p_motivo: motivo,
    p_custo_unitario: sentido === 'saida' ? null : custo, p_observacao: obs,
  }), fechar)
  return (
    <Janela titulo={entrada ? `Chegou mais: ${v.cor}` : `Ajustar estoque: ${v.cor}`} fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <p>Hoje há <b>{v.quantidade}</b> em estoque.</p>
        {!entrada && <Opcoes rotulo="Tipo" opcoes={{ saida: 'Tirar', entrada: 'Colocar' }} valor={sentido} mudar={(s) => { setSentido(s); setMotivo(s === 'saida' ? 'defeito' : 'ajuste') }} />}
        {sentido === 'saida' && <Campo rotulo="Motivo"><select className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)}>{['defeito', 'brinde', 'perda', 'ajuste'].map((m) => <option key={m} value={m}>{MOTIVOS[m]}</option>)}</select></Campo>}
        <Campo rotulo={sentido === 'entrada' ? 'Quantos chegaram' : 'Quantidade'}><Inteiro min={1} valor={quantidade} mudar={setQuantidade} /></Campo>
        {sentido === 'entrada' && <p className="rounded-2xl bg-aviso p-3 text-sm">Registrou em Compras? Dê entrada por lá, para não contar duas vezes.</p>}
        {sentido === 'entrada' && doLink && <p className="text-suave">Paguei {reais(v.custo_centavos)} em cada, pelo preço do link. Se mudou, edite o link.</p>}
        {sentido === 'entrada' && !doLink && <Campo rotulo="Quanto paguei em cada"><Dinheiro valor={custo} mudar={setCusto} /></Campo>}
        <Campo rotulo="Observação"><input className="campo" value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>{sentido === 'entrada' ? 'Colocar no estoque' : 'Registrar'}</button>
      </form>
    </Janela>
  )
}

function CorrigirCusto({ v, fechar }: { v: Estoque; fechar: () => void }) {
  const [custo, setCusto] = useState(v.custo_centavos ?? 0)
  const a = useAcao(() => rpc('corrigir_custo', { p_variante: v.id, p_custo: custo }), fechar)
  return (
    <Janela titulo={`Corrigir quanto paguei: ${v.cor}`} fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <Campo rotulo="Quanto paguei em cada peça" dica="Vale para o estoque atual. O lucro das vendas já feitas não muda."><Dinheiro valor={custo} mudar={setCusto} /></Campo>
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>Salvar</button>
      </form>
    </Janela>
  )
}

function Historico({ v, fechar }: { v: Estoque; fechar: () => void }) {
  const [limite, setLimite] = useState(50)
  const q = useQuery({
    queryKey: ['historico', v.id, limite],
    queryFn: () => sql<{ id: number; data: string; quantidade: number; valor_centavos: number; motivo: string; observacao: string | null; venda_id: string | null  }>(
      'select * from movimentacoes where variante_id = $1 order by id desc limit $2', [v.id, limite]),
  })
  return (
    <Janela titulo={`Histórico: ${v.cor}`} fechar={fechar}>
      <Carregar q={q}>{(ms) => ms.length === 0 ? <Vazio>Nenhuma movimentação ainda.</Vazio> : <>
        <ul className="divide-y divide-linha">{ms.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2">
            <span>{m.venda_id ? <Link className="underline" to={`/vendas/${m.venda_id}`}>{MOTIVOS[m.motivo]}</Link> : m.motivo === 'ajuste' && m.quantidade > 0 ? 'Entrada' : MOTIVOS[m.motivo]}
              <span className="block text-sm text-suave">{[data(m.data), m.observacao].filter(Boolean).join(' · ')}</span></span>
            <span className="text-right tabular-nums">{m.quantidade !== 0 && <b className={m.quantidade > 0 ? 'text-bom' : ''}>{m.quantidade > 0 ? '+' : ''}{m.quantidade}</b>}
              <span className="block text-sm text-suave">{reais(m.quantidade === 0 ? m.valor_centavos : Math.abs(m.valor_centavos))}</span></span>
          </li>))}</ul>
        {ms.length === limite && <button className="botao w-full" onClick={() => setLimite(limite + 50)}>Ver mais</button>}
      </>}</Carregar>
    </Janela>
  )
}

export function ProdutoDetalhe() {
  const { id = '' } = useParams()
  const estoque = useEstoque()
  const produto = useQuery({ queryKey: ['produto', id], queryFn: async () => (await sql<Produto>('select * from produtos where id = $1', [id]))[0] ?? null })
  const variantes = useQuery({
    queryKey: ['arquivadas', id],
    queryFn: async () => new Set((await sql<{ id: string }>('select id from variantes where produto_id = $1 and arquivada_em is not null', [id])).map((v) => v.id)),
  })
  const links = useQuery({
    queryKey: ['links-produto', id],
    queryFn: () => sql<LinkCompra>('select * from links where produto_id = $1 and arquivado_em is null order by criado_em desc, id', [id]),
  })
  const [janela, setJanela] = useState<{ tipo: 'editar' | 'arquivar' | 'cor' | 'mover' | 'historico' | 'link' | 'arquivar-cor' | 'custo' | 'chegou' | 'menu' | 'menu-cor'; v?: Estoque }>()
  const fechar = () => setJanela(undefined)
  return (
    <Carregar q={produto}>{(p) => !p ? <Vazio>Produto não encontrado.</Vazio> : <Carregar q={estoque}>{(est) => <Carregar q={variantes}>{(arquivadas) => {
      const cores = est.filter((v) => v.produto_id === id)
      const { tipo, v } = janela ?? {}
      const comPreco = (links.data ?? []).filter((l) => l.preco_centavos != null)
      const link = comPreco.find((l) => cores.some((c) => c.custo_centavos === l.preco_centavos)) ?? comPreco[0]
      return (
        <div className="space-y-4">
          <Titulo voltar="/produtos" acao={<div className="flex gap-2">
            {!p.arquivado_em && cores.length > 0 && <Link className="botao" to={`/calculadora?oculos=${id}`}>Calcular venda</Link>}
            <button className="botao" onClick={() => setJanela({ tipo: 'editar' })}>Editar</button>
            <button className="botao" aria-label="Mais opções do óculos" onClick={() => setJanela({ tipo: 'menu' })}>⋯</button>
          </div>}>{p.nome}</Titulo>
          <div className="flex flex-wrap gap-2">
            {p.arquivado_em && <Etiqueta>Arquivado</Etiqueta>}
            <Etiqueta tom={p.uv_confirmado ? 'text-bom' : 'text-ruim'}>{p.uv_confirmado ? 'UV confirmado' : 'UV não confirmado'}</Etiqueta>
            {p.polarizado && <Etiqueta>Polarizado</Etiqueta>}{p.marca && <Etiqueta>{p.marca}</Etiqueta>}{p.formato && <Etiqueta>{p.formato}</Etiqueta>}
          </div>
          {p.descricao && <p className="whitespace-pre-line">{p.descricao}</p>}
          <div className="flex items-center justify-between pt-2"><h2 className="text-lg font-bold">Cores e preços</h2>
            <button className="botao" onClick={() => setJanela({ tipo: 'cor' })}>+ Cor</button></div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{cores.map((v) => (
            <li key={v.id} className="cartao overflow-hidden p-0">
              <Foto path={v.foto_path} capa />
              <div className="p-5">
              <div className="mb-4">
                <div><b className="text-lg">{v.cor}</b> {arquivadas.has(v.id) && <Etiqueta>Arquivada</Etiqueta>}
                  <p>{v.quantidade === 0 ? 'Sem estoque' : `${v.quantidade} em estoque`} {v.estoque_baixo && v.ativo && <Etiqueta tom="text-ruim">Hora de recomprar</Etiqueta>}</p></div></div>
              <Precos custo={v.custo_centavos} preco={p.preco_centavos} />
              <div className="mt-5 flex gap-2">
                <button className="botao botao-principal flex-1" onClick={() => setJanela({ tipo: 'chegou', v })}>Chegou mais</button>
                <button className="botao" aria-label={`Mais opções de ${v.cor}`} onClick={() => setJanela({ tipo: 'menu-cor', v })}>⋯</button>
              </div>
              </div>
            </li>))}</ul>
          <div className="flex items-center justify-between pt-2"><h2 className="text-lg font-bold">Link de compra</h2>
            <button className="botao" onClick={() => setJanela({ tipo: 'link' })}>Novo link</button></div>
          <Erro erro={links.error} />
          {links.data?.length === 0 && <Vazio>Sem link ainda. Adicione um para o “Paguei” vir dele.</Vazio>}
          <ul className="grid gap-3 md:grid-cols-2">{links.data?.map((l) => (
            <li key={l.id}><a className="cartao flex justify-between gap-3" href={l.url} target="_blank" rel="noopener noreferrer">
              <span className="min-w-0 break-words underline">{l.titulo}</span><span>{l.preco_centavos != null && reais(l.preco_centavos)}</span></a></li>))}</ul>

          {tipo === 'menu' && <Janela titulo={p.nome} fechar={fechar}>
            <button className="botao w-full" onClick={() => setJanela({ tipo: 'arquivar' })}>{p.arquivado_em ? 'Reativar óculos' : 'Arquivar óculos'}</button></Janela>}
          {tipo === 'menu-cor' && <Janela titulo={v!.cor} fechar={fechar}><div className="grid gap-2">
            <button className="botao" onClick={() => setJanela({ tipo: 'mover', v })}>Ajustar estoque (defeito, brinde, perda)</button>
            <button className="botao" onClick={() => setJanela({ tipo: 'custo', v })}>{link ? 'Mudar quanto paguei (no link)' : 'Corrigir quanto paguei'}</button>
            <button className="botao" onClick={() => setJanela({ tipo: 'cor', v })}>Editar cor, foto e aviso</button>
            <button className="botao" onClick={() => setJanela({ tipo: 'historico', v })}>Ver histórico</button>
            <button className="botao" onClick={() => setJanela({ tipo: 'arquivar-cor', v })}>{arquivadas.has(v!.id) ? 'Reativar cor' : 'Arquivar cor'}</button></div></Janela>}
          {tipo === 'custo' && (link ? <LinkForm link={link} fechar={fechar} /> : <CorrigirCusto v={v!} fechar={fechar} />)}
          {tipo === 'editar' && <EditarProduto p={p} fechar={fechar} />}
          {tipo === 'cor' && <EditarCor produtoId={id} custo={link?.preco_centavos ?? null} v={v} fechar={fechar} />}
          {(tipo === 'mover' || tipo === 'chegou') && <Movimentar v={v!} doLink={Boolean(link)} entrada={tipo === 'chegou'} fechar={fechar} />}
          {tipo === 'historico' && <Historico v={v!} fechar={fechar} />}
          {tipo === 'link' && <LinkForm produtoId={id} titulo={p.nome} preco={cores[0]?.custo_centavos} fechar={fechar} />}
          {tipo === 'arquivar' && <Confirmar fechar={fechar} titulo={p.arquivado_em ? 'Reativar produto' : 'Arquivar produto'} botao={p.arquivado_em ? 'Reativar' : 'Arquivar'}
            texto={p.arquivado_em ? 'O produto volta a aparecer nas vendas.' : 'O óculos some das vendas novas. O histórico e o estoque continuam guardados.'}
            fazer={() => sql('update produtos set arquivado_em = case when arquivado_em is null then now() end where id = $1', [id])} />}
          {tipo === 'arquivar-cor' && <Confirmar fechar={fechar} titulo={arquivadas.has(v!.id) ? 'Reativar cor' : 'Arquivar cor'} botao={arquivadas.has(v!.id) ? 'Reativar' : 'Arquivar'}
            texto={arquivadas.has(v!.id) ? `${v!.cor} volta a aparecer nas vendas.` : `${v!.cor} some das vendas novas. O histórico continua guardado.`}
            fazer={() => sql('update variantes set arquivada_em = case when arquivada_em is null then now() end where id = $1', [v!.id])} />}
        </div>)
    }}</Carregar>}</Carregar>}</Carregar>
  )
}
