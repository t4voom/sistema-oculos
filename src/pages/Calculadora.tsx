import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { sql } from '../banco'
import { comFreteRapido, comPremium, contaPeca, precoPara } from '../calculo'
import { reais, type Config, type Estoque, type Faixa } from '../lib'
import { Campo, Carregar, Dinheiro, Erro, Foto, Marcar, Titulo, useAcao, useConfig, useEstoque, useRascunho } from '../ui'

type Oculos = { id: string; nome: string; custo: number; preco: number; foto: string | null }
/** Um por produto. Se as cores custaram valores diferentes, usa o maior, para não prometer lucro demais. */
function agrupar(estoque: Estoque[]) {
  const m = new Map<string, Oculos>()
  for (const v of estoque) if (v.ativo) {
    const o = m.get(v.produto_id)
    m.set(v.produto_id, { id: v.produto_id, nome: v.produto, preco: v.preco_centavos, custo: Math.max(o?.custo ?? 0, v.custo_centavos ?? 0), foto: o?.foto ?? v.foto_path })
  }
  return [...m.values()]
}

export function Calculadora() {
  const estoque = useEstoque()
  const config = useConfig()
  return (
    <>
      <Titulo voltar="/mais">Calculadora</Titulo>
      <p className="-mt-4 mb-5 text-suave">Veja quanto sobra em cada plataforma antes de anunciar.</p>
      <Carregar q={estoque}>{(e) => <Carregar q={config}>{(c) => <Conta oculos={agrupar(e)} config={c} />}</Carregar>}</Carregar>
    </>
  )
}

function Conta({ oculos, config }: { oculos: Oculos[]; config: Config }) {
  const [params, setParams] = useSearchParams()
  const o = oculos.find((x) => x.id === params.get('oculos'))
  const [custo, setCusto] = useState(o?.custo ?? 0)
  const [preco, setPreco] = useState(o?.preco ?? 0)
  const [r, mudar] = useRascunho('calculadora', () => ({ gastos: 0, meta: 500, rapido: false }))
  const salvar = useAcao(() => sql('update produtos set preco_centavos = $2 where id = $1', [o!.id, preco]))
  const escolher = (id: string) => {
    const novo = oculos.find((x) => x.id === id)
    setParams(id ? { oculos: id } : {}, { replace: true })
    setCusto(novo?.custo ?? 0)
    setPreco(novo?.preco ?? 0)
    salvar.reset()
  }
  const ml = r.rapido ? comFreteRapido(config.taxas_canais.mercado_livre) : config.taxas_canais.mercado_livre
  const opcoes = ([
    ['Shopee', 'Com frete grátis', 'Taxa fixa', config.taxas_canais.shopee],
    ['Mercado Livre Clássico', r.rapido ? 'Com frete grátis rápido' : 'Com frete grátis', 'Envio', ml],
    ['Mercado Livre Premium', 'Cliente parcela sem juros', 'Envio', comPremium(ml)],
  ] as [string, string, string, Faixa[]][]).map(([nome, dica, fixo, faixas]) => ({ nome, dica, fixo, faixas, conta: contaPeca(faixas, preco, custo, r.gastos) }))
  const melhor = Math.max(...opcoes.map((x) => x.conta.lucro))
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[22rem_1fr]">
      <section className="cartao space-y-4">
        {oculos.length > 0 && <div className="flex items-end gap-3">{o && <Foto path={o.foto} />}
          <div className="min-w-0 flex-1"><Campo rotulo="Óculos"><select className="campo" value={o?.id ?? ''} onChange={(e) => escolher(e.target.value)}>
            <option value="">Digitar os valores</option>{oculos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></Campo></div></div>}
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Quanto paguei"><Dinheiro valor={custo} mudar={setCusto} /></Campo>
          <Campo rotulo="Por quanto vendo"><Dinheiro valor={preco} mudar={setPreco} /></Campo>
          <Campo rotulo="Outros gastos" dica="Embalagem, brinde…"><Dinheiro valor={r.gastos} mudar={(gastos) => mudar({ gastos })} /></Campo>
          <Campo rotulo="Quero ganhar" dica="No mínimo, por peça"><Dinheiro valor={r.meta} mudar={(meta) => mudar({ meta })} /></Campo>
        </div>
        <Marcar valor={r.rapido} mudar={(rapido) => mudar({ rapido })}>Oferecer frete grátis rápido no Mercado Livre</Marcar>
        <Erro erro={salvar.error} />
        {o && preco > 0 && preco !== o.preco && <button className="botao w-full" disabled={salvar.isPending} onClick={() => salvar.mutate()}>Usar {reais(preco)} neste óculos</button>}
        {salvar.isSuccess && preco === o?.preco && <p role="status" className="text-bom">Preço salvo no óculos.</p>}
      </section>
      {preco === 0 || custo === 0
        ? <p className="cartao text-center text-suave">{oculos.length ? 'Escolha um óculos ou digite' : 'Digite'} quanto pagou e por quanto quer vender.</p>
        : <div className="space-y-4">
          <ul className="grid gap-4 md:grid-cols-3">{opcoes.map(({ nome, dica, fixo, faixas, conta: c }) => {
            const [tom, texto] = c.lucro < 0 ? ['bg-prejuizo text-ruim', 'Prejuízo'] : c.lucro < r.meta ? ['bg-aviso', 'Sobra pouco'] : ['bg-lucro text-bom', 'Vale a pena']
            const ideal = c.lucro < r.meta ? precoPara(faixas, custo, r.gastos, r.meta) : null
            const minimo = precoPara(faixas, custo, r.gastos, 0)
            return (
              <li key={nome} aria-label={nome} className="cartao flex flex-col gap-4">
                <div><h2 className="font-bold">{nome}</h2><p className="text-sm text-suave">{dica}</p></div>
                <div className={`rounded-2xl p-4 ${tom}`}>
                  <p className="text-sm font-semibold">{texto}{c.lucro === melhor && c.lucro > 0 && ' · melhor'}</p>
                  <p className="text-3xl font-bold tracking-tight tabular-nums">{reais(c.lucro)}</p>
                  <p className="text-sm">por peça, {Math.round((c.lucro / preco) * 100)}% do preço</p></div>
                <dl className="space-y-1.5 text-sm tabular-nums [&>div]:flex [&>div]:justify-between [&>div]:gap-3">
                  <div><dt>Cliente paga</dt><dd>{reais(preco)}</dd></div>
                  <div className="text-suave"><dt>Comissão ({(c.bp / 100).toLocaleString('pt-BR')}%)</dt><dd>− {reais(c.comissao)}</dd></div>
                  <div className="text-suave"><dt>{fixo}</dt><dd>− {reais(c.fixo)}</dd></div>
                  <div className="border-y border-linha py-1.5 font-semibold"><dt>Você recebe</dt><dd>{reais(c.recebe)}</dd></div>
                  <div className="text-suave"><dt>Paguei</dt><dd>− {reais(custo)}</dd></div>
                  {r.gastos > 0 && <div className="text-suave"><dt>Outros gastos</dt><dd>− {reais(r.gastos)}</dd></div>}
                </dl>
                <div className="mt-auto space-y-2 border-t border-linha pt-3 text-sm">
                  <p>Para não perder dinheiro: <b className="whitespace-nowrap">{reais(minimo)}</b></p>
                  {ideal && <p>Para ganhar {reais(r.meta)}: <button className="min-h-11 font-semibold whitespace-nowrap text-destaque underline" onClick={() => setPreco(ideal)}>vender por {reais(ideal)}</button></p>}
                </div>
              </li>)
          })}</ul>
          <p className="text-sm text-suave">Conta para um pacote de até 300 g. No Mercado Livre, vale para reputação verde ou vendedor novo. Não inclui imposto nem anúncio pago. As taxas mudam: confira na plataforma e ajuste em Ajustes.</p>
        </div>}
    </div>
  )
}
