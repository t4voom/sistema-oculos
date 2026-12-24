import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { TAXAS_PADRAO, taxaCanal } from '../calculo'
import { CANAIS, FORMAS, data, hoje, reais, rpc, type Estoque, type Venda } from '../lib'
import { sql } from '../banco'
import { Campo, Carregar, Confirmar, Dinheiro, Erro, Escolher, Etiqueta, Foto, Inteiro, Janela, Marcar, Opcoes, Titulo, Vazio, useAcao, useConfig, useEstoque, useRascunho } from '../ui'

const AVISTA = { pix: FORMAS.pix, dinheiro: FORMAS.dinheiro, cartao: FORMAS.cartao }

function Situacao({ v }: { v: Venda }) {
  if (v.cancelada_em) return <Etiqueta>Cancelada</Etiqueta>
  if (v.saldo_centavos > 0) return <Etiqueta tom={v.vencimento && v.vencimento < hoje() ? 'text-ruim' : 'text-destaque'}>
    Falta {reais(v.saldo_centavos)}{v.vencimento && (v.vencimento < hoje() ? ` · venceu ${data(v.vencimento)}` : ` · vence ${data(v.vencimento)}`)}</Etiqueta>
  return <Etiqueta tom="text-bom">{v.canal !== 'direto' ? CANAIS[v.canal] : FORMAS[v.forma]}{v.forma === 'fiado' && ' quitado'}</Etiqueta>
}

export function Vendas() {
  const [params, setParams] = useSearchParams()
  const aberto = params.get('aberto') === '1'
  const [cliente, setCliente] = useState('')
  const [limite, setLimite] = useState(50)
  const q = useQuery({
    queryKey: ['vendas', aberto, cliente.trim(), limite], placeholderData: (antes) => antes,
    queryFn: () => sql<Venda>(`select * from vw_vendas where position(lower($1) in lower(coalesce(cliente, ''))) > 0
      ${aberto ? 'and cancelada_em is null and saldo_centavos > 0' : ''}
      order by ${aberto ? 'vencimento nulls last,' : ''} data desc, criado_em desc limit $2`, [cliente.trim(), limite]),
  })
  return (
    <>
      <Titulo acao={<Link className="botao botao-principal" to="/vendas/nova">+ Nova</Link>}>Vendas</Titulo>
      <div className="mb-6 grid gap-3 md:grid-cols-2">
        <Opcoes rotulo="Mostrar" opcoes={{ todas: 'Todas', aberto: 'Fiado em aberto' }} valor={aberto ? 'aberto' : 'todas'}
          mudar={(v) => setParams(v === 'aberto' ? { aberto: '1' } : {}, { replace: true })} />
        <input className="campo bg-cartao!" type="search" placeholder="Buscar cliente" aria-label="Buscar cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} />
      </div>
      <Carregar q={q}>{(lista) => lista.length === 0 ? <Vazio>{aberto ? 'Ninguém está devendo.' : 'Nenhuma venda aqui.'}</Vazio> : <>
        <ul className="grid gap-4 md:grid-cols-2">{lista.map((v) => (
          <li key={v.id}><Link to={`/vendas/${v.id}`} className={`cartao block h-full ${v.cancelada_em ? 'opacity-60' : ''}`}>
            <span className="flex justify-between gap-3"><b>{v.cliente ?? 'Venda'}</b><b className="tabular-nums">{reais(v.total_centavos)}</b></span>
            <span className="block text-sm text-suave">{data(v.data)} · {v.descricao}</span>
            <span className="mt-1 flex items-center justify-between gap-3"><Situacao v={v} />{!v.cancelada_em && <span className={`text-sm font-medium tabular-nums ${v.lucro_centavos >= 0 ? 'text-bom' : 'text-ruim'}`}>{v.lucro_centavos >= 0 ? 'Lucro' : 'Prejuízo'} {reais(Math.abs(v.lucro_centavos))}</span>}</span>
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

type Rascunho = {
  id: string; passo: number; itens: { id: string; quantidade: number; preco: number }[]; canal: string; forma: string; cliente: string
  desconto: number; vencimento: string; entrada: number; entradaForma: string; observacao: string; data: string; ciente: boolean
  taxa: number | null // nulo = calculada pela tabela
}
const PASSOS = ['o que vendeu', 'onde e como pagou', 'conferir']

export function NovaVenda() {
  const ir = useNavigate()
  const estoque = useEstoque()
  const config = useConfig()
  const [r, mudar, limpar] = useRascunho<Rascunho>('rascunho-venda', () => ({
    id: crypto.randomUUID(), passo: 1, itens: [], canal: 'direto', forma: 'pix', cliente: '', desconto: 0, vencimento: '', entrada: 0, entradaForma: 'pix',
    observacao: '', data: hoje(), ciente: false, taxa: null,
  }))
  const [escolhendo, setEscolhendo] = useState(false)
  // Se o aplicativo fechou logo depois de gravar, o rascunho já virou venda: começa outro.
  useEffect(() => { void sql('select 1 from vendas where id = $1', [r.id]).then((x) => { if (x.length) limpar() }) }, [])
  const passo = r.itens.length === 0 ? 1 : r.passo
  const irPara = (n: number) => { mudar({ passo: n }); window.scrollTo(0, 0) }
  const itens = r.itens.map((i) => ({ ...i, v: estoque.data?.find((v) => v.id === i.id) }))
  const mudarItem = (id: string, m: object) => mudar((r) => ({ itens: r.itens.map((x) => (x.id === id ? { ...x, ...m } : x)), taxa: null }))
  const fiado = r.canal === 'direto' && r.forma === 'fiado'
  const bruto = r.itens.reduce((s, i) => s + i.quantidade * i.preco, 0)
  const total = bruto - r.desconto
  const custo = itens.reduce((s, i) => s + (i.v?.quantidade ? Math.round((i.v.valor_estoque_centavos * i.quantidade) / i.v.quantidade) : 0), 0)
  const calculada = r.canal === 'direto' ? 0 : taxaCanal(config.data?.taxas_canais[r.canal] ?? TAXAS_PADRAO[r.canal], r.itens, r.desconto)
  const noCartao = r.canal !== 'direto' ? 0 : r.forma === 'cartao' ? total : fiado && r.entradaForma === 'cartao' ? r.entrada : 0
  const taxa = r.canal === 'direto' ? Math.round((noCartao * (config.data?.taxa_cartao_bp ?? 0)) / 10000) : r.taxa ?? calculada
  const lucro = total - custo - taxa
  const semUv = [...new Set(itens.filter((i) => i.v && !i.v.uv_confirmado).map((i) => i.v!.produto))]
  const semPeca = itens.find((i) => i.v && i.quantidade > i.v.quantidade)
  const problema = r.desconto > bruto ? 'O desconto não pode ser maior que a venda.'
    : semPeca ? `Só há ${semPeca.v!.quantidade} de ${semPeca.v!.produto} ${semPeca.v!.cor} em estoque.`
    : passo > 1 && taxa > total ? 'A taxa não pode ser maior que a venda.'
    : passo > 1 && fiado && r.entrada > total ? 'A entrada não pode ser maior que a venda.' : null
  const a = useAcao(() => rpc('registrar_venda', {
    p_id: r.id, p_forma: r.canal === 'direto' ? r.forma : 'plataforma', p_data: r.data, p_cliente: r.cliente, p_desconto: r.desconto, p_observacao: r.observacao,
    p_ciente_uv: r.ciente, p_vencimento: fiado && r.vencimento ? r.vencimento : null, p_entrada: fiado ? r.entrada : 0, p_entrada_forma: r.entradaForma,
    p_canal: r.canal, p_taxa_canal: taxa,
    p_itens: r.itens.map((i) => ({ variante_id: i.id, quantidade: i.quantidade, preco_centavos: i.preco })),
  }), () => { limpar(); ir(`/vendas/${r.id}`, { replace: true }) })
  const linha = 'flex justify-between gap-3'
  return (
    <form className="mx-auto max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); if (passo < 3) irPara(passo + 1); else a.mutate() }}>
      <Titulo voltar={passo > 1 ? () => irPara(passo - 1) : '/vendas'}
        acao={r.itens.length > 0 && <button type="button" className="min-h-11 text-sm underline" onClick={() => limpar()}>Começar de novo</button>}>Nova venda</Titulo>
      <div><div aria-hidden className="flex gap-1.5">{PASSOS.map((p, i) => <span key={p} className={`h-1.5 flex-1 rounded-full ${i < passo ? 'bg-destaque' : 'bg-linha'}`} />)}</div>
        <p className="mt-2 text-sm text-suave">Passo {passo} de 3: {PASSOS[passo - 1]}</p></div>

      {passo === 1 && <>
        {itens.map((x) => (
          <div key={x.id} className="cartao space-y-3">
            <div className="flex items-center gap-3"><Foto path={x.v?.foto_path ?? null} />
              <span className="min-w-0 flex-1"><b className="block">{x.v?.produto}</b><span className="text-sm text-suave">{x.v?.cor} · {x.v?.quantidade} em estoque</span></span>
              <button type="button" className="botao" onClick={() => mudar((r) => ({ itens: r.itens.filter((i) => i.id !== x.id), taxa: null }))}>Tirar</button></div>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Quantidade"><Inteiro min={1} max={Math.max(1, x.v?.quantidade ?? 99999)} valor={x.quantidade} mudar={(quantidade) => mudarItem(x.id, { quantidade })} /></Campo>
              <Campo rotulo="Vendi cada por"><Dinheiro valor={x.preco} mudar={(preco) => mudarItem(x.id, { preco })} /></Campo>
            </div>
            <p className="text-sm text-suave">Paguei {reais(x.v?.custo_centavos)} em cada</p>
          </div>))}
        <button type="button" className={`botao w-full ${itens.length ? '' : 'botao-principal min-h-14 text-lg'}`} onClick={() => setEscolhendo(true)}>{itens.length ? '+ Outro óculos' : 'Escolher óculos'}</button>
      </>}

      {passo === 2 && <>
        <div className="cartao space-y-4">
          <div><p className="mb-1 text-sm font-medium">Onde vendeu?</p><Opcoes rotulo="Onde vendeu" opcoes={CANAIS} valor={r.canal} mudar={(canal) => mudar({ canal, taxa: null })} /></div>
          {r.canal === 'direto'
            ? <div><p className="mb-1 text-sm font-medium">Como pagou?</p><Opcoes rotulo="Forma de pagamento" opcoes={{ ...AVISTA, fiado: 'Fiado' }} valor={r.forma} mudar={(forma) => mudar({ forma })} /></div>
            : <Campo rotulo={`Taxa cobrada (${CANAIS[r.canal]})`} dica={r.canal === 'shopee' ? 'Calculada pela tabela em Ajustes. Se o aplicativo mostrar outro valor, corrija aqui.' : 'Só a comissão. Some aqui o envio que o Mercado Livre descontou.'}>
              <Dinheiro valor={taxa} mudar={(t) => mudar({ taxa: t })} /></Campo>}
          {fiado && <>
            <Campo rotulo="Vence em (opcional)"><input className="campo" type="date" value={r.vencimento} onChange={(e) => mudar({ vencimento: e.target.value })} /></Campo>
            <Campo rotulo="Entrada paga agora"><Dinheiro valor={r.entrada} mudar={(entrada) => mudar({ entrada })} /></Campo>
            {r.entrada > 0 && <Opcoes rotulo="Forma da entrada" opcoes={AVISTA} valor={r.entradaForma} mudar={(entradaForma) => mudar({ entradaForma })} />}</>}
        </div>
        <div className="cartao space-y-4">
          <Campo rotulo={fiado ? 'Cliente' : 'Cliente (opcional)'}><input className="campo" required={fiado} value={r.cliente} onChange={(e) => mudar({ cliente: e.target.value })} /></Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Desconto"><Dinheiro valor={r.desconto} mudar={(desconto) => mudar({ desconto, taxa: null })} /></Campo>
            <Campo rotulo="Data"><input className="campo" type="date" required max={hoje()} value={r.data} onChange={(e) => mudar({ data: e.target.value })} /></Campo>
          </div>
        </div>
      </>}

      {passo === 3 && <>
        <div className="cartao space-y-1">
          {itens.map((x) => <p key={x.id} className={linha}><span>{x.quantidade}x {x.v?.produto} {x.v?.cor}</span><span className="tabular-nums">{reais(x.quantidade * x.preco)}</span></p>)}
          <p className="pt-2 text-suave">{CANAIS[r.canal]}{r.canal === 'direto' && ` · ${FORMAS[r.forma]}`} · {data(r.data)}{r.cliente && ` · ${r.cliente}`}</p>
          {fiado && <p>Fica devendo <b>{reais(total - r.entrada)}</b></p>}
        </div>
        <Campo rotulo="Observação (opcional)"><textarea className="campo" rows={2} value={r.observacao} onChange={(e) => mudar({ observacao: e.target.value })} /></Campo>
        <AvisoUv nomes={semUv} ciente={r.ciente} mudar={(ciente) => mudar({ ciente })} />
      </>}

      {itens.length > 0 && !problema && <div className="cartao space-y-1.5 tabular-nums">
        <p className={linha}><span>Cliente paga</span><b>{reais(total)}</b></p>
        <p className={linha}><span>Paguei nos óculos</span><span>− {reais(custo)}</span></p>
        {passo > 1 && taxa > 0 && <p className={linha}><span>Taxa {r.canal === 'direto' ? 'do cartão' : CANAIS[r.canal]}</span><span>− {reais(taxa)}</span></p>}
        <p className={`mt-2! rounded-xl p-3 ${linha} items-center ${lucro >= 0 ? 'bg-lucro text-bom' : 'bg-prejuizo text-ruim'}`}>
          <b>{passo === 1 ? (lucro >= 0 ? 'Lucro antes das taxas' : 'Prejuízo') : lucro >= 0 ? 'Seu lucro' : 'Prejuízo'}</b><b className="text-2xl">{reais(Math.abs(lucro))}</b></p>
      </div>}
      <Erro erro={problema ?? a.error} />
      {itens.length > 0 && <button className="botao botao-principal min-h-14 w-full text-lg" disabled={Boolean(problema) || !estoque.data || a.isPending || (passo === 3 && semUv.length > 0 && !r.ciente)}>
        {passo < 3 ? 'Continuar' : a.isPending ? 'Salvando…' : lucro < 0 ? 'Concluir com prejuízo' : 'Concluir venda'}</button>}
      {escolhendo && <Escolher titulo="Escolher óculos" soComEstoque fechar={() => setEscolhendo(false)} escolher={(v) => {
        const x = r.itens.find((i) => i.id === v.id)
        if (!x) mudar({ itens: [...r.itens, { id: v.id, quantidade: 1, preco: v.preco_centavos }], taxa: null, passo: 1 })
        else if (x.quantidade < v.quantidade) mudarItem(v.id, { quantidade: x.quantidade + 1 })
        setEscolhendo(false)
      }} />}
    </form>
  )
}

type Item = {
  id: string; quantidade: number; quantidade_devolvida: number; preco_unitario_centavos: number; total_centavos: number; total_devolvido_centavos: number
  cor: string; nome: string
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
  const opcoes: Record<string, string> = cobrar ? (v.cliente ? { ...AVISTA, fiado: FORMAS.fiado } : AVISTA) : { pix: 'Pix', dinheiro: 'Dinheiro' }
  const escolhida = forma in opcoes ? forma : 'pix'
  const a = useAcao(() => rpc('registrar_troca', {
    p_id: id, p_item: item.id, p_quantidade: quantidade, p_nova_variante: novo!.id, p_novo_preco: preco, p_forma: escolhida, p_defeito: defeito, p_ciente_uv: ciente,
  }), fechar)
  if (!novo) return <Escolher titulo="Trocar por qual?" soComEstoque fechar={fechar} escolher={(n) => { setNovo(n); setPreco(n.preco_centavos) }} />
  return (
    <Janela titulo="Registrar troca" fechar={fechar}>
      <p>Volta: <b>{item.nome} {item.cor}</b><br />Sai: <b>{novo.produto} {novo.cor}</b></p>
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
      const [[v], itens, pagamentos, trocas] = await Promise.all([
        sql<Venda>('select * from vw_vendas where id = $1', [id]),
        sql<Item>(`select i.*, v.cor, p.nome from venda_itens i join variantes v on v.id = i.variante_id join produtos p on p.id = v.produto_id where i.venda_id = $1 order by i.id`, [id]),
        sql<Pagamento>('select * from pagamentos where venda_id = $1 order by data, criado_em', [id]),
        sql<Troca>('select * from trocas where venda_id = $1 order by criado_em', [id]),
      ])
      return { v, itens, pagamentos, trocas }
    },
  })
  return (
    <Carregar q={q}>{({ v, itens, pagamentos, trocas }) => {
      if (!v) return <Vazio>Venda não encontrada.</Vazio>
      const nome = (itemId: string) => { const i = itens.find((x) => x.id === itemId); return i ? `${i.nome} ${i.cor}` : '' }
      return (
        <div className="mx-auto max-w-xl space-y-4">
          <Titulo voltar="/vendas" acao={<Situacao v={v} />}>{v.cliente ?? 'Venda'}</Titulo>
          <p className="text-suave">{data(v.data)} · {CANAIS[v.canal]}{v.canal === 'direto' && ` · ${FORMAS[v.forma]}`}{v.observacao && ` · ${v.observacao}`}</p>
          <ul className="cartao divide-y divide-linha py-1">{itens.map((i) => {
            const restam = i.quantidade - i.quantidade_devolvida
            return (
              <li key={i.id} className="flex items-center justify-between gap-3 py-3">
                <span className={restam === 0 ? 'text-suave line-through' : ''}>{i.nome} {i.cor}
                  <span className="block text-sm text-suave">{i.quantidade} × {reais(i.preco_unitario_centavos)}{i.quantidade_devolvida > 0 && ` · ${i.quantidade_devolvida} devolvido`}</span></span>
                {restam > 0 && !v.cancelada_em && <button className="botao" onClick={() => setJanela({ tipo: 'trocar', item: i })}>Trocar</button>}
              </li>)
          })}</ul>
          <dl className="cartao grid grid-cols-2 gap-1 tabular-nums [&>dd]:text-right">
            {v.desconto_centavos > 0 && <><dt>Desconto dado</dt><dd>{reais(v.desconto_centavos)}</dd></>}
            <dt className="font-bold">Total</dt><dd className="font-bold">{reais(v.total_centavos)}</dd>
            <dt>Paguei nos óculos</dt><dd>{reais(v.custo_centavos)}</dd>
            {v.taxa_centavos > 0 && <><dt>{v.canal === 'direto' ? 'Taxa do cartão' : 'Taxas'}</dt><dd>{reais(v.taxa_centavos)}</dd></>}
            <dt>Já pago</dt><dd>{reais(v.pago_centavos)}</dd>
            {v.saldo_centavos > 0 && <><dt className="font-bold">Falta receber</dt><dd className="font-bold">{reais(v.saldo_centavos)}</dd></>}
            <div className={`col-span-2 mt-2 flex items-center justify-between rounded-xl p-3 font-bold ${v.lucro_centavos >= 0 ? 'bg-lucro text-bom' : 'bg-prejuizo text-ruim'}`}><dt>{v.lucro_centavos >= 0 ? 'Seu lucro' : 'Prejuízo'}</dt><dd className="text-2xl">{reais(Math.abs(v.lucro_centavos))}</dd></div>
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
