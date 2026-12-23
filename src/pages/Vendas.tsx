import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { FORMAS, data, hoje, ok, reais, rpc, sb, type Estoque, type Venda } from '../lib'
import { Campo, Carregar, Confirmar, Dinheiro, Erro, Escolher, Etiqueta, Foto, Inteiro, Janela, Marcar, Opcoes, Titulo, Vazio, useAcao } from '../ui'

const { fiado: _, ...AVISTA } = FORMAS

function Situacao({ v }: { v: Venda }) {
  if (v.cancelada_em) return <Etiqueta>Cancelada</Etiqueta>
  if (v.saldo_centavos > 0) return <Etiqueta tom={v.vencimento && v.vencimento < hoje() ? 'text-ruim' : 'text-destaque'}>
    Falta {reais(v.saldo_centavos)}{v.vencimento && (v.vencimento < hoje() ? ` · venceu ${data(v.vencimento)}` : ` · vence ${data(v.vencimento)}`)}</Etiqueta>
  return <Etiqueta tom="text-bom">{FORMAS[v.forma]}{v.forma === 'fiado' && ' quitado'}</Etiqueta>
}

export function Vendas() {
  const [params, setParams] = useSearchParams()
  const aberto = params.get('aberto') === '1'
  const [cliente, setCliente] = useState('')
  const [limite, setLimite] = useState(50)
  const q = useQuery({
    queryKey: ['vendas', aberto, cliente.trim(), limite], placeholderData: (antes) => antes,
    queryFn: () => {
      let c = sb.from('vw_vendas').select('*').limit(limite)
      if (aberto) c = c.is('cancelada_em', null).gt('saldo_centavos', 0).order('vencimento', { nullsFirst: false })
      if (cliente.trim()) c = c.ilike('cliente', `%${cliente.trim().replace(/[\\%_*]/g, '')}%`)
      return ok<Venda[]>(c.order('data', { ascending: false }).order('criado_em', { ascending: false }))
    },
  })
  return (
    <>
      <Titulo acao={<Link className="botao botao-principal" to="/vendas/nova">Nova venda</Link>}>Vendas</Titulo>
      <div className="mb-4 space-y-2">
        <Opcoes rotulo="Mostrar" opcoes={{ todas: 'Todas', aberto: 'Fiado em aberto' }} valor={aberto ? 'aberto' : 'todas'}
          mudar={(v) => setParams(v === 'aberto' ? { aberto: '1' } : {}, { replace: true })} />
        <input className="campo" type="search" placeholder="Buscar cliente" aria-label="Buscar cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} />
      </div>
      <Carregar q={q}>{(lista) => lista.length === 0 ? <Vazio>{aberto ? 'Ninguém está devendo.' : 'Nenhuma venda aqui.'}</Vazio> : <>
        <ul className="space-y-3">{lista.map((v) => (
          <li key={v.id}><Link to={`/vendas/${v.id}`} className={`cartao block ${v.cancelada_em ? 'opacity-60' : ''}`}>
            <span className="flex justify-between gap-3"><b>{v.cliente ?? 'Venda'}</b><b className="tabular-nums">{reais(v.total_centavos)}</b></span>
            <span className="block text-sm text-suave">{data(v.data)} · {v.descricao}</span><Situacao v={v} />
          </Link></li>))}</ul>
        {lista.length === limite && <button className="botao mt-4 w-full" onClick={() => setLimite(limite + 50)}>Ver mais</button>}
      </>}</Carregar>
    </>
  )
}

const AvisoUv = ({ nomes, ciente, mudar }: { nomes: string[]; ciente: boolean; mudar: (v: boolean) => void }) => nomes.length === 0 ? null : (
  <div className="rounded-xl bg-aviso p-3">
    <Marcar valor={ciente} mudar={mudar}>A proteção UV de {nomes.join(', ')} não foi confirmada. Estou ciente e avisei o cliente.</Marcar>
  </div>
)

export function NovaVenda() {
  const ir = useNavigate()
  const [id] = useState(() => crypto.randomUUID())
  const [itens, setItens] = useState<{ v: Estoque; quantidade: number; preco: number }[]>([])
  const [f, setF] = useState({ data: hoje(), cliente: '', forma: 'pix', desconto: 0, vencimento: '', entrada: 0, entradaForma: 'pix', observacao: '' })
  const [ciente, setCiente] = useState(false)
  const [escolhendo, setEscolhendo] = useState(false)
  const mudar = (i: number, m: object) => setItens(itens.map((x, j) => (j === i ? { ...x, ...m } : x)))
  const total = itens.reduce((s, i) => s + i.quantidade * i.preco, 0) - f.desconto
  const semUv = [...new Set(itens.filter((i) => !i.v.uv_confirmado).map((i) => i.v.produto))]
  const fiado = f.forma === 'fiado'
  const a = useAcao(async () => {
    if (itens.length === 0) throw new Error('Adicione pelo menos um produto.')
    await rpc('registrar_venda', {
      p_id: id, p_forma: f.forma, p_data: f.data, p_cliente: f.cliente, p_desconto: f.desconto, p_observacao: f.observacao, p_ciente_uv: ciente,
      p_vencimento: fiado && f.vencimento ? f.vencimento : null, p_entrada: fiado ? f.entrada : 0, p_entrada_forma: f.entradaForma,
      p_itens: itens.map((i) => ({ variante_id: i.v.id, quantidade: i.quantidade, preco_centavos: i.preco })),
    })
  }, () => ir(`/vendas/${id}`, { replace: true }))
  return (
    <form className="max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
      <Titulo>Nova venda</Titulo>
      {itens.map((x, i) => (
        <div key={x.v.id} className="cartao space-y-3">
          <div className="flex items-center gap-3"><Foto path={x.v.foto_path} />
            <span className="flex-1"><b>{x.v.produto}</b><span className="block text-sm text-suave">{x.v.cor} · {x.v.quantidade} em estoque</span></span>
            <button type="button" className="botao" onClick={() => setItens(itens.filter((_, j) => j !== i))}>Tirar</button></div>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Quantidade"><Inteiro min={1} max={x.v.quantidade} valor={x.quantidade} mudar={(quantidade) => mudar(i, { quantidade })} /></Campo>
            <Campo rotulo="Preço de cada"><Dinheiro valor={x.preco} mudar={(preco) => mudar(i, { preco })} /></Campo>
          </div>
        </div>))}
      <button type="button" className={`botao w-full ${itens.length ? '' : 'botao-principal'}`} onClick={() => setEscolhendo(true)}>{itens.length ? 'Adicionar outro produto' : 'Escolher produto'}</button>
      <div><p className="mb-1 text-sm font-medium">Pagamento</p><Opcoes rotulo="Forma de pagamento" opcoes={FORMAS} valor={f.forma} mudar={(forma) => setF({ ...f, forma })} /></div>
      <Campo rotulo={fiado ? 'Cliente' : 'Cliente (opcional)'}><input className="campo" required={fiado} value={f.cliente} onChange={(e) => setF({ ...f, cliente: e.target.value })} /></Campo>
      {fiado && <div className="cartao space-y-3">
        <Campo rotulo="Vencimento (opcional)"><input className="campo" type="date" value={f.vencimento} onChange={(e) => setF({ ...f, vencimento: e.target.value })} /></Campo>
        <Campo rotulo="Entrada paga agora"><Dinheiro valor={f.entrada} mudar={(entrada) => setF({ ...f, entrada })} /></Campo>
        {f.entrada > 0 && <Opcoes rotulo="Forma da entrada" opcoes={AVISTA} valor={f.entradaForma} mudar={(entradaForma) => setF({ ...f, entradaForma })} />}
      </div>}
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Desconto"><Dinheiro valor={f.desconto} mudar={(desconto) => setF({ ...f, desconto })} /></Campo>
        <Campo rotulo="Data"><input className="campo" type="date" required max={hoje()} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
      </div>
      <Campo rotulo="Observação"><textarea className="campo" rows={2} value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} /></Campo>
      <AvisoUv nomes={semUv} ciente={ciente} mudar={setCiente} />
      <p className="flex justify-between text-xl font-bold"><span>Total</span><span className="tabular-nums">{reais(total)}</span></p>
      <Erro erro={a.error} />
      <button className="botao botao-principal w-full" disabled={a.isPending || itens.length === 0 || (semUv.length > 0 && !ciente)}>{a.isPending ? 'Salvando…' : 'Concluir venda'}</button>
      {escolhendo && <Escolher titulo="Escolher produto" soComEstoque fechar={() => setEscolhendo(false)} escolher={(v) => {
        const i = itens.findIndex((x) => x.v.id === v.id)
        if (i < 0) setItens([...itens, { v, quantidade: 1, preco: v.preco_centavos }])
        else if (itens[i].quantidade < v.quantidade) mudar(i, { quantidade: itens[i].quantidade + 1 })
        setEscolhendo(false)
      }} />}
    </form>
  )
}

type Item = {
  id: string; quantidade: number; quantidade_devolvida: number; preco_unitario_centavos: number; total_centavos: number; total_devolvido_centavos: number
  variantes: { cor: string; produtos: { nome: string } }
}
type Pagamento = { id: string; data: string; forma: string; valor_centavos: number; taxa_centavos: number }
type Troca = { id: string; data: string; quantidade: number; diferenca_centavos: number; com_defeito: boolean; item_id: string; novo_item_id: string }

function ReceberFiado({ v, fechar }: { v: Venda; fechar: () => void }) {
  const [valor, setValor] = useState(v.saldo_centavos)
  const [forma, setForma] = useState('pix')
  const [dia, setDia] = useState(hoje())
  const a = useAcao(() => rpc('receber_fiado', { p_venda: v.id, p_valor: valor, p_forma: forma, p_data: dia }), fechar)
  return (
    <Janela titulo="Receber pagamento" fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <Campo rotulo="Valor recebido" dica={`Saldo em aberto: ${reais(v.saldo_centavos)}`}><Dinheiro valor={valor} mudar={setValor} /></Campo>
        <Opcoes rotulo="Forma" opcoes={AVISTA} valor={forma} mudar={setForma} />
        <Campo rotulo="Data"><input className="campo" type="date" required max={hoje()} value={dia} onChange={(e) => setDia(e.target.value)} /></Campo>
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>Registrar pagamento</button>
      </form>
    </Janela>
  )
}

function Trocar({ v, item, fechar }: { v: Venda; item: Item; fechar: () => void }) {
  const [id] = useState(() => crypto.randomUUID())
  const [novo, setNovo] = useState<Estoque>()
  const [quantidade, setQuantidade] = useState(1)
  const [preco, setPreco] = useState(0)
  const [forma, setForma] = useState(v.forma === 'fiado' ? 'fiado' : 'pix')
  const [defeito, setDefeito] = useState(false)
  const [ciente, setCiente] = useState(false)
  const max = item.quantidade - item.quantidade_devolvida
  const credito = Math.round(item.total_centavos * (item.quantidade_devolvida + quantidade) / item.quantidade) - item.total_devolvido_centavos
  const dif = preco * quantidade - credito
  // Se o cliente ainda deve, a diferença a favor dele primeiro abate a dívida.
  const devolver = Math.max(0, -(v.saldo_centavos + dif))
  const semUv = novo && !novo.uv_confirmado ? [novo.produto] : []
  const cobrar = dif > 0
  const opcoes: Record<string, string> = cobrar ? (v.cliente ? FORMAS : AVISTA) : { pix: 'Pix', dinheiro: 'Dinheiro' }
  const escolhida = forma in opcoes ? forma : 'pix'
  const a = useAcao(() => rpc('registrar_troca', {
    p_id: id, p_item: item.id, p_quantidade: quantidade, p_nova_variante: novo!.id, p_novo_preco: preco, p_forma: escolhida, p_defeito: defeito, p_ciente_uv: ciente,
  }), fechar)
  if (!novo) return <Escolher titulo="Trocar por qual?" soComEstoque fechar={fechar} escolher={(n) => { setNovo(n); setPreco(n.preco_centavos) }} />
  return (
    <Janela titulo="Registrar troca" fechar={fechar}>
      <p>Volta: <b>{item.variantes.produtos.nome} {item.variantes.cor}</b><br />Sai: <b>{novo.produto} {novo.cor}</b></p>
      {max > 1 && <Campo rotulo="Quantidade"><Inteiro min={1} max={max} valor={quantidade} mudar={setQuantidade} /></Campo>}
      <Campo rotulo="Preço do novo produto"><Dinheiro valor={preco} mudar={setPreco} /></Campo>
      <Marcar valor={defeito} mudar={setDefeito}>O produto devolvido tem defeito (não volta ao estoque)</Marcar>
      <p className="cartao font-medium">{cobrar ? `Cobrar do cliente ${reais(dif)}` : devolver > 0 ? `Devolver ao cliente ${reais(devolver)}` : dif < 0 ? `Abater ${reais(-dif)} da dívida` : 'Sem diferença de valor'}</p>
      {(cobrar || devolver > 0) && <Opcoes rotulo="Forma da diferença" opcoes={opcoes} valor={escolhida} mudar={setForma} />}
      <AvisoUv nomes={semUv} ciente={ciente} mudar={setCiente} />
      <Erro erro={a.error} />
      <button className="botao botao-principal w-full" disabled={a.isPending || (semUv.length > 0 && !ciente)} onClick={() => a.mutate()}>Confirmar troca</button>
    </Janela>
  )
}

export function VendaDetalhe() {
  const { id = '' } = useParams()
  const [janela, setJanela] = useState<{ tipo: 'receber' | 'cancelar' | 'trocar'; item?: Item }>()
  const fechar = () => setJanela(undefined)
  const q = useQuery({
    queryKey: ['venda', id],
    queryFn: async () => {
      const [v, itens, pagamentos, trocas] = await Promise.all([
        ok<Venda | null>(sb.from('vw_vendas').select('*').eq('id', id).maybeSingle()),
        ok<Item[]>(sb.from('venda_itens').select('*, variantes(cor, produtos(nome))').eq('venda_id', id).order('id') as any),
        ok<Pagamento[]>(sb.from('pagamentos').select('*').eq('venda_id', id).order('data').order('criado_em')),
        ok<Troca[]>(sb.from('trocas').select('*').eq('venda_id', id).order('criado_em')),
      ])
      return { v, itens, pagamentos, trocas }
    },
  })
  return (
    <Carregar q={q}>{({ v, itens, pagamentos, trocas }) => {
      if (!v) return <Vazio>Venda não encontrada.</Vazio>
      const nome = (itemId: string) => { const i = itens.find((x) => x.id === itemId); return i ? `${i.variantes.produtos.nome} ${i.variantes.cor}` : '' }
      return (
        <div className="max-w-xl space-y-4">
          <Titulo acao={<Situacao v={v} />}>{v.cliente ?? 'Venda'}</Titulo>
          <p className="text-suave">{data(v.data)} · {FORMAS[v.forma]}{v.observacao && ` · ${v.observacao}`}</p>
          <ul className="cartao divide-y divide-linha py-1">{itens.map((i) => {
            const restam = i.quantidade - i.quantidade_devolvida
            return (
              <li key={i.id} className="flex items-center justify-between gap-3 py-3">
                <span className={restam === 0 ? 'text-suave line-through' : ''}>{i.variantes.produtos.nome} {i.variantes.cor}
                  <span className="block text-sm text-suave">{i.quantidade} × {reais(i.preco_unitario_centavos)}{i.quantidade_devolvida > 0 && ` · ${i.quantidade_devolvida} devolvido`}</span></span>
                {restam > 0 && !v.cancelada_em && <button className="botao" onClick={() => setJanela({ tipo: 'trocar', item: i })}>Trocar</button>}
              </li>)
          })}</ul>
          <dl className="cartao grid grid-cols-2 gap-1 tabular-nums [&>dd]:text-right">
            {v.desconto_centavos > 0 && <><dt>Desconto dado</dt><dd>{reais(v.desconto_centavos)}</dd></>}
            <dt className="font-bold">Total</dt><dd className="font-bold">{reais(v.total_centavos)}</dd>
            <dt>Custo</dt><dd>{reais(v.custo_centavos)}</dd>
            {v.taxa_centavos > 0 && <><dt>Taxa do cartão</dt><dd>{reais(v.taxa_centavos)}</dd></>}
            <dt>Lucro</dt><dd>{reais(v.lucro_centavos)}</dd>
            <dt>Pago</dt><dd>{reais(v.pago_centavos)}</dd>
            {v.saldo_centavos > 0 && <><dt className="font-bold">Falta receber</dt><dd className="font-bold">{reais(v.saldo_centavos)}</dd></>}
          </dl>
          {pagamentos.length > 0 && <section><h2 className="mb-2 font-bold">Pagamentos</h2><ul className="cartao divide-y divide-linha py-1">{pagamentos.map((p) => (
            <li key={p.id} className="flex justify-between py-2"><span>{data(p.data)} · {FORMAS[p.forma]}{p.valor_centavos < 0 && ' (devolvido)'}</span><span className="tabular-nums">{reais(p.valor_centavos)}</span></li>))}</ul></section>}
          {trocas.length > 0 && <section><h2 className="mb-2 font-bold">Trocas</h2><ul className="cartao divide-y divide-linha py-1">{trocas.map((t) => (
            <li key={t.id} className="py-2">{data(t.data)} · {t.quantidade}x {nome(t.item_id)} por {nome(t.novo_item_id)}{t.com_defeito && ' (defeito)'}
              <span className="block text-sm text-suave">Diferença {reais(t.diferenca_centavos)}</span></li>))}</ul></section>}
          {!v.cancelada_em && <div className="flex flex-wrap gap-2">
            {v.saldo_centavos > 0 && <button className="botao botao-principal flex-1" onClick={() => setJanela({ tipo: 'receber' })}>Receber pagamento</button>}
            <button className="botao botao-perigo" onClick={() => setJanela({ tipo: 'cancelar' })}>Cancelar venda</button>
          </div>}
          {janela?.tipo === 'receber' && <ReceberFiado v={v} fechar={fechar} />}
          {janela?.tipo === 'trocar' && <Trocar v={v} item={janela.item!} fechar={fechar} />}
          {janela?.tipo === 'cancelar' && <Confirmar titulo="Cancelar venda" botao="Cancelar venda" fechar={fechar} fazer={() => rpc('cancelar_venda', { p_venda: id })}
            texto={`As peças voltam ao estoque e a venda sai dos relatórios.${v.pago_centavos > 0 ? ` Lembre de devolver ${reais(v.pago_centavos)} ao cliente.` : ''} Não dá para desfazer.`} />}
        </div>)
    }}</Carregar>
  )
}
