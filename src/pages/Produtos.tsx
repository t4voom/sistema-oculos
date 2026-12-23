import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MOTIVOS, data, enviarFoto, ok, reais, rpc, sb, todas, type Estoque, type Link as LinkCompra } from '../lib'
import { Campo, Carregar, Confirmar, Dinheiro, Erro, Etiqueta, Foto, Inteiro, Janela, Marcar, Opcoes, Titulo, Vazio, combina, useAcao, useEstoque } from '../ui'
import { LinkForm } from './Links'

type Produto = {
  id: string; nome: string; marca: string | null; formato: string | null; descricao: string | null
  polarizado: boolean; uv_confirmado: boolean; preco_centavos: number; arquivado_em: string | null
}
type Dados = { nome: string; marca: string; formato: string; descricao: string; polarizado: boolean; uv_confirmado: boolean; preco_centavos: number }

export function Produtos() {
  const [busca, setBusca] = useState('')
  const [arquivados, setArquivados] = useState(false)
  const produtos = useQuery({
    queryKey: ['produtos'],
    queryFn: () => todas<Produto>((a, b) => sb.from('produtos').select('*').order('nome').order('id').range(a, b)),
  })
  const estoque = useEstoque()
  return (
    <>
      <Titulo acao={<Link className="botao botao-principal" to="/produtos/novo">Novo produto</Link>}>Produtos</Titulo>
      <div className="mb-4 flex gap-2">
        <input className="campo" type="search" placeholder="Buscar por nome, marca ou cor" aria-label="Buscar produtos" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <button className="botao shrink-0" aria-pressed={arquivados} onClick={() => setArquivados(!arquivados)}>{arquivados ? 'Ver ativos' : 'Arquivados'}</button>
      </div>
      <Carregar q={produtos}>{(tudo) => <Carregar q={estoque}>{(est) => {
        const cores = new Map<string, Estoque[]>()
        for (const v of est) cores.set(v.produto_id, [...(cores.get(v.produto_id) ?? []), v])
        const lista = tudo.filter((p) => Boolean(p.arquivado_em) === arquivados
          && combina(busca, p.nome, p.marca, p.formato, ...(cores.get(p.id) ?? []).map((v) => v.cor)))
        return lista.length === 0 ? <Vazio>{busca || arquivados ? 'Nenhum produto aqui.' : 'Cadastre seu primeiro produto para começar.'}</Vazio>
          : <ul className="grid gap-3 lg:grid-cols-2">{lista.map((p) => {
            const vs = cores.get(p.id) ?? []
            return (
              <li key={p.id}><Link to={`/produtos/${p.id}`} className="cartao flex h-full items-center gap-3 p-3">
                <Foto path={vs.find((v) => v.foto_path)?.foto_path ?? null} />
                <span className="min-w-0 flex-1"><b className="block">{p.nome}</b>
                  <span className="block text-sm text-suave">{vs.map((v) => `${v.cor}: ${v.quantidade}`).join(' · ') || 'Sem cores'}</span>
                  {vs.some((v) => v.ativo && v.estoque_baixo) && <Etiqueta tom="text-ruim">Estoque baixo</Etiqueta>}</span>
                <span className="font-medium tabular-nums">{reais(p.preco_centavos)}</span>
              </Link></li>)
          })}</ul>
      }}</Carregar>}</Carregar>
    </>
  )
}

function CamposProduto({ f, setF }: { f: Dados; setF: (d: Dados) => void }) {
  return (
    <>
      <Campo rotulo="Nome"><input className="campo" required value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Marca"><input className="campo" value={f.marca} onChange={(e) => setF({ ...f, marca: e.target.value })} /></Campo>
        <Campo rotulo="Formato"><input className="campo" placeholder="Redondo, aviador…" value={f.formato} onChange={(e) => setF({ ...f, formato: e.target.value })} /></Campo>
      </div>
      <Campo rotulo="Preço de venda"><Dinheiro valor={f.preco_centavos} mudar={(preco_centavos) => setF({ ...f, preco_centavos })} /></Campo>
      <div>
        <Marcar valor={f.uv_confirmado} mudar={(uv_confirmado) => setF({ ...f, uv_confirmado })}>Proteção UV confirmada</Marcar>
        <Marcar valor={f.polarizado} mudar={(polarizado) => setF({ ...f, polarizado })}>Lente polarizada</Marcar>
      </div>
      <Campo rotulo="Descrição"><textarea className="campo" rows={2} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></Campo>
    </>
  )
}
const paraBanco = (f: Dados) => ({
  nome: f.nome.trim(), marca: f.marca.trim() || null, formato: f.formato.trim() || null, descricao: f.descricao.trim() || null,
  polarizado: f.polarizado, uv_confirmado: f.uv_confirmado, preco_centavos: f.preco_centavos,
})
const Arquivo = ({ mudar }: { mudar: (f: File | null) => void }) => (
  <input type="file" accept="image/*" className="campo text-sm" onChange={(e) => mudar(e.target.files?.[0] ?? null)} />
)

type Cor = { id: string; cor: string; minimo: number; foto: File | null; quantidade: number; custo: number }
const corNova = (): Cor => ({ id: crypto.randomUUID(), cor: '', minimo: 0, foto: null, quantidade: 0, custo: 0 })

export function ProdutoForm() {
  const [params] = useSearchParams()
  const linkId = params.get('link')
  const q = useQuery({
    queryKey: ['link', linkId], enabled: Boolean(linkId), staleTime: Infinity,
    queryFn: () => ok<LinkCompra>(sb.from('links').select('*').eq('id', linkId!).single()),
  })
  if (linkId) return <Carregar q={q}>{(l) => <NovoProduto link={l} />}</Carregar>
  return <NovoProduto />
}

function NovoProduto({ link }: { link?: LinkCompra }) {
  const ir = useNavigate()
  const [id] = useState(() => crypto.randomUUID())
  const [f, setF] = useState<Dados>({ nome: link?.titulo ?? '', marca: '', formato: '', descricao: '', polarizado: false, uv_confirmado: false, preco_centavos: 0 })
  const [cores, setCores] = useState<Cor[]>([corNova()])
  // Se a internet cair no meio, tentar de novo continua de onde parou.
  const feito = useRef(new Set<string>())
  const fotos = useRef(new Map<File, string>())
  const passo = async (nome: string, f: () => Promise<unknown>) => {
    if (feito.current.has(nome)) return
    await f()
    feito.current.add(nome)
  }
  const mudar = (i: number, m: Partial<Cor>) => setCores(cores.map((c, j) => (j === i ? { ...c, ...m } : c)))
  const a = useAcao(async () => {
    if (cores.some((c) => c.quantidade > 0 && c.custo === 0)) throw new Error('Informe quanto custou cada peça que já está em estoque.')
    for (const { foto } of cores) if (foto && !fotos.current.has(foto)) fotos.current.set(foto, await enviarFoto(foto))
    await passo('produto', () => ok(sb.from('produtos').insert({ id, ...paraBanco(f) })))
    for (const c of cores) {
      await passo(`cor ${c.id}`, () => ok(sb.from('variantes').insert({
        id: c.id, produto_id: id, cor: c.cor.trim(), estoque_minimo: c.minimo, foto_path: c.foto ? fotos.current.get(c.foto) : null,
      })))
      if (c.quantidade > 0) await passo(`estoque ${c.id}`, () => rpc('movimentar_estoque', {
        p_variante: c.id, p_quantidade: c.quantidade, p_motivo: 'estoque_inicial', p_custo_unitario: c.custo,
      }))
    }
    if (link) await passo('link', () => ok(sb.from('links').update({ produto_id: id }).eq('id', link.id)))
  }, () => ir(`/produtos/${id}`, { replace: true }))
  return (
    <form className="max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
      <Titulo>Novo produto</Titulo>
      {link && <p className="text-suave">A partir do link “{link.titulo}”{link.preco_centavos != null && `, visto por ${reais(link.preco_centavos)}`}.</p>}
      <CamposProduto f={f} setF={setF} />
      <h2 className="pt-2 text-lg font-bold">Cores</h2>
      {cores.map((c, i) => (
        <fieldset key={c.id} className="cartao space-y-3">
          <legend className="sr-only">Cor {i + 1}</legend>
          <Campo rotulo="Cor"><input className="campo" required value={c.cor} onChange={(e) => mudar(i, { cor: e.target.value })} /></Campo>
          <Campo rotulo="Foto"><Arquivo mudar={(foto) => mudar(i, { foto })} /></Campo>
          <Campo rotulo="Avisar quando chegar em" dica="0 = sem aviso de estoque baixo"><Inteiro valor={c.minimo} mudar={(minimo) => mudar(i, { minimo })} /></Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Já tenho em estoque"><Inteiro valor={c.quantidade} mudar={(quantidade) => mudar(i, { quantidade })} /></Campo>
            {c.quantidade > 0 && <Campo rotulo="Custo de cada"><Dinheiro valor={c.custo} mudar={(custo) => mudar(i, { custo })} /></Campo>}
          </div>
          {cores.length > 1 && <button type="button" className="botao" onClick={() => setCores(cores.filter((_, j) => j !== i))}>Remover cor</button>}
        </fieldset>))}
      <button type="button" className="botao w-full" onClick={() => setCores([...cores, corNova()])}>Adicionar outra cor</button>
      <Erro erro={a.error} />
      <button className="botao botao-principal w-full" disabled={a.isPending}>{a.isPending ? 'Salvando…' : 'Salvar produto'}</button>
    </form>
  )
}

function EditarProduto({ p, fechar }: { p: Produto; fechar: () => void }) {
  const [f, setF] = useState<Dados>({ ...p, marca: p.marca ?? '', formato: p.formato ?? '', descricao: p.descricao ?? '' })
  const a = useAcao(() => ok(sb.from('produtos').update(paraBanco(f)).eq('id', p.id)), fechar)
  return (
    <Janela titulo="Editar produto" fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <CamposProduto f={f} setF={setF} />
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>Salvar</button>
      </form>
    </Janela>
  )
}

function EditarCor({ produtoId, v, fechar }: { produtoId: string; v?: Estoque; fechar: () => void }) {
  const [cor, setCor] = useState(v?.cor ?? '')
  const [estoque_minimo, setMinimo] = useState(v?.estoque_minimo ?? 0)
  const [foto, setFoto] = useState<File | null>(null)
  const a = useAcao(async () => {
    const linha = { cor: cor.trim(), estoque_minimo, foto_path: foto ? await enviarFoto(foto) : v?.foto_path ?? null }
    await ok(v ? sb.from('variantes').update(linha).eq('id', v.id) : sb.from('variantes').insert({ ...linha, produto_id: produtoId }))
  }, fechar)
  return (
    <Janela titulo={v ? 'Editar cor' : 'Nova cor'} fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <Campo rotulo="Cor"><input className="campo" required value={cor} onChange={(e) => setCor(e.target.value)} /></Campo>
        <Campo rotulo={v?.foto_path ? 'Trocar foto' : 'Foto'}><Arquivo mudar={setFoto} /></Campo>
        <Campo rotulo="Avisar quando chegar em" dica="0 = sem aviso de estoque baixo"><Inteiro valor={estoque_minimo} mudar={setMinimo} /></Campo>
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>{a.isPending ? 'Salvando…' : 'Salvar'}</button>
      </form>
    </Janela>
  )
}

function Movimentar({ v, fechar }: { v: Estoque; fechar: () => void }) {
  const [sentido, setSentido] = useState('saida')
  const [motivo, setMotivo] = useState('defeito')
  const [quantidade, setQuantidade] = useState(1)
  const [custo, setCusto] = useState(v.custo_medio_centavos ?? 0)
  const [obs, setObs] = useState('')
  const motivos = sentido === 'saida' ? ['defeito', 'brinde', 'perda', 'ajuste'] : ['ajuste', 'estoque_inicial']
  const a = useAcao(() => rpc('movimentar_estoque', {
    p_variante: v.id, p_quantidade: sentido === 'saida' ? -quantidade : quantidade, p_motivo: motivo,
    p_custo_unitario: sentido === 'saida' ? null : custo, p_observacao: obs,
  }), fechar)
  return (
    <Janela titulo={`Ajustar estoque: ${v.cor}`} fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <p>Hoje há <b>{v.quantidade}</b> em estoque.</p>
        <Opcoes rotulo="Tipo" opcoes={{ saida: 'Saída', entrada: 'Entrada' }} valor={sentido} mudar={(s) => { setSentido(s); setMotivo(s === 'saida' ? 'defeito' : 'ajuste') }} />
        <Campo rotulo="Motivo"><select className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)}>{motivos.map((m) => <option key={m} value={m}>{MOTIVOS[m]}</option>)}</select></Campo>
        <Campo rotulo="Quantidade"><Inteiro min={1} valor={quantidade} mudar={setQuantidade} /></Campo>
        {sentido === 'entrada' && <Campo rotulo="Custo de cada peça"><Dinheiro valor={custo} mudar={setCusto} /></Campo>}
        <Campo rotulo="Observação"><input className="campo" value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>Registrar</button>
      </form>
    </Janela>
  )
}

function Historico({ v, fechar }: { v: Estoque; fechar: () => void }) {
  const [limite, setLimite] = useState(50)
  const q = useQuery({
    queryKey: ['historico', v.id, limite],
    queryFn: () => ok(sb.from('movimentacoes').select('id, data, quantidade, valor_centavos, motivo, observacao, venda_id, compra_id')
      .eq('variante_id', v.id).order('id', { ascending: false }).limit(limite)),
  })
  return (
    <Janela titulo={`Histórico: ${v.cor}`} fechar={fechar}>
      <Carregar q={q}>{(ms) => ms.length === 0 ? <Vazio>Nenhuma movimentação ainda.</Vazio> : <>
        <ul className="divide-y divide-linha">{ms.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2">
            <span>{m.venda_id ? <Link className="underline" to={`/vendas/${m.venda_id}`}>{MOTIVOS[m.motivo]}</Link>
              : m.compra_id ? <Link className="underline" to={`/compras/${m.compra_id}`}>{MOTIVOS[m.motivo]}</Link> : MOTIVOS[m.motivo]}
              <span className="block text-sm text-suave">{[data(m.data), m.observacao].filter(Boolean).join(' · ')}</span></span>
            <span className="text-right tabular-nums"><b className={m.quantidade > 0 ? 'text-bom' : ''}>{m.quantidade > 0 ? '+' : ''}{m.quantidade}</b>
              <span className="block text-sm text-suave">{reais(Math.abs(m.valor_centavos))}</span></span>
          </li>))}</ul>
        {ms.length === limite && <button className="botao w-full" onClick={() => setLimite(limite + 50)}>Ver mais</button>}
      </>}</Carregar>
    </Janela>
  )
}

export function ProdutoDetalhe() {
  const { id = '' } = useParams()
  const estoque = useEstoque()
  const produto = useQuery({ queryKey: ['produto', id], queryFn: () => ok<Produto | null>(sb.from('produtos').select('*').eq('id', id).maybeSingle()) })
  const variantes = useQuery({
    queryKey: ['arquivadas', id],
    queryFn: async () => new Set((await ok(sb.from('variantes').select('id').eq('produto_id', id).not('arquivada_em', 'is', null))).map((v) => v.id as string)),
  })
  const links = useQuery({
    queryKey: ['links-produto', id],
    queryFn: () => ok<LinkCompra[]>(sb.from('links').select('*').eq('produto_id', id).is('arquivado_em', null).order('criado_em')),
  })
  const [janela, setJanela] = useState<{ tipo: 'editar' | 'arquivar' | 'cor' | 'mover' | 'historico' | 'link' | 'arquivar-cor'; v?: Estoque }>()
  const fechar = () => setJanela(undefined)
  const agora = () => new Date().toISOString()
  return (
    <Carregar q={produto}>{(p) => !p ? <Vazio>Produto não encontrado.</Vazio> : <Carregar q={estoque}>{(est) => <Carregar q={variantes}>{(arquivadas) => {
      const cores = est.filter((v) => v.produto_id === id)
      const { tipo, v } = janela ?? {}
      return (
        <div className="space-y-4">
          <Titulo acao={<div className="flex gap-2">
            <button className="botao" onClick={() => setJanela({ tipo: 'editar' })}>Editar</button>
            <button className="botao" onClick={() => setJanela({ tipo: 'arquivar' })}>{p.arquivado_em ? 'Reativar' : 'Arquivar'}</button>
          </div>}>{p.nome}</Titulo>
          <div className="flex flex-wrap gap-2">
            {p.arquivado_em && <Etiqueta>Arquivado</Etiqueta>}
            <Etiqueta tom={p.uv_confirmado ? 'text-bom' : 'text-ruim'}>{p.uv_confirmado ? 'UV confirmado' : 'UV não confirmado'}</Etiqueta>
            {p.polarizado && <Etiqueta>Polarizado</Etiqueta>}{p.marca && <Etiqueta>{p.marca}</Etiqueta>}{p.formato && <Etiqueta>{p.formato}</Etiqueta>}
          </div>
          <p className="text-2xl font-bold tabular-nums">{reais(p.preco_centavos)}</p>
          {p.descricao && <p className="whitespace-pre-line">{p.descricao}</p>}
          <div className="flex items-center justify-between pt-2"><h2 className="text-lg font-bold">Cores e estoque</h2>
            <button className="botao" onClick={() => setJanela({ tipo: 'cor' })}>Nova cor</button></div>
          <ul className="space-y-3">{cores.map((v) => (
            <li key={v.id} className="cartao">
              <div className="flex gap-3"><Foto path={v.foto_path} grande />
                <div><b>{v.cor}</b> {arquivadas.has(v.id) && <Etiqueta>Arquivada</Etiqueta>} {v.estoque_baixo && v.ativo && <Etiqueta tom="text-ruim">Baixo</Etiqueta>}
                  <p>{v.quantidade} em estoque</p>
                  <p className="text-sm text-suave">Custo médio {reais(v.custo_medio_centavos)}</p>
                  {v.estoque_minimo > 0 && <p className="text-sm text-suave">Avisar em {v.estoque_minimo}</p>}</div></div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="botao" onClick={() => setJanela({ tipo: 'mover', v })}>Ajustar</button>
                <button className="botao" onClick={() => setJanela({ tipo: 'historico', v })}>Histórico</button>
                <button className="botao" onClick={() => setJanela({ tipo: 'cor', v })}>Editar</button>
                <button className="botao" onClick={() => setJanela({ tipo: 'arquivar-cor', v })}>{arquivadas.has(v.id) ? 'Reativar' : 'Arquivar'}</button>
              </div>
            </li>))}</ul>
          <div className="flex items-center justify-between pt-2"><h2 className="text-lg font-bold">Onde recomprar</h2>
            <button className="botao" onClick={() => setJanela({ tipo: 'link' })}>Novo link</button></div>
          <Erro erro={links.error} />
          {links.data?.length === 0 && <Vazio>Nenhum link guardado para este produto.</Vazio>}
          <ul className="space-y-2">{links.data?.map((l) => (
            <li key={l.id}><a className="cartao flex justify-between gap-3" href={l.url} target="_blank" rel="noopener noreferrer">
              <span className="min-w-0 break-words underline">{l.titulo}</span><span>{l.preco_centavos != null && reais(l.preco_centavos)}</span></a></li>))}</ul>

          {tipo === 'editar' && <EditarProduto p={p} fechar={fechar} />}
          {tipo === 'cor' && <EditarCor produtoId={id} v={v} fechar={fechar} />}
          {tipo === 'mover' && <Movimentar v={v!} fechar={fechar} />}
          {tipo === 'historico' && <Historico v={v!} fechar={fechar} />}
          {tipo === 'link' && <LinkForm produtoId={id} fechar={fechar} />}
          {tipo === 'arquivar' && <Confirmar fechar={fechar} titulo={p.arquivado_em ? 'Reativar produto' : 'Arquivar produto'} botao={p.arquivado_em ? 'Reativar' : 'Arquivar'}
            texto={p.arquivado_em ? 'O produto volta a aparecer nas vendas.' : 'O produto some das vendas e compras novas. O histórico e o estoque continuam guardados.'}
            fazer={() => ok(sb.from('produtos').update({ arquivado_em: p.arquivado_em ? null : agora() }).eq('id', id))} />}
          {tipo === 'arquivar-cor' && <Confirmar fechar={fechar} titulo={arquivadas.has(v!.id) ? 'Reativar cor' : 'Arquivar cor'} botao={arquivadas.has(v!.id) ? 'Reativar' : 'Arquivar'}
            texto={arquivadas.has(v!.id) ? `${v!.cor} volta a aparecer nas vendas.` : `${v!.cor} some das vendas e compras novas. O histórico continua guardado.`}
            fazer={() => ok(sb.from('variantes').update({ arquivada_em: arquivadas.has(v!.id) ? null : agora() }).eq('id', v!.id))} />}
        </div>)
    }}</Carregar>}</Carregar>}</Carregar>
  )
}
