import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { gerarBackup, restaurarBackup } from '../banco'
import { TAXAS_PADRAO } from '../calculo'
import { baixar, data, hoje, reais, salvarConfig, type Config, type Faixa } from '../lib'
import { VERSAO } from '../versao'
import { Campo, Carregar, Confirmar, Dinheiro, Erro, Icone, Opcoes, Titulo, useAcao, useConfig } from '../ui'

export function Mais() {
  const itens = [['/calculadora', 'calculadora', 'Calculadora', 'Vale a pena vender na Shopee ou no Mercado Livre?'], ['/ajuda', 'ajuda', 'Como usar', 'Aprenda em 2 minutos'], ['/relatorios', 'relatorios', 'Relatórios', 'Quanto você vendeu e lucrou'], ['/ajustes', 'ajustes', 'Ajustes e backup', 'Taxas e cópia de segurança']]
  return (
    <>
      <Titulo>Mais</Titulo>
      <div className="grid gap-3">{itens.map(([rota, icone, nome, dica]) => (
        <Link key={rota} className="cartao flex items-center gap-4" to={rota}><span className="text-destaque"><Icone nome={icone} /></span>
          <span><b className="block">{nome}</b><span className="text-sm text-suave">{dica}</span></span></Link>))}</div>
      <p className="mt-4 text-sm text-suave">Versão de {VERSAO}</p>
    </>
  )
}

export function Ajuda() {
  const passos: [string, string, string, string][] = [
    ['Guarde o link de onde você compra', 'Cole o endereço e coloque quanto pagou. Depois toque em “Virar óculos”.', '/links', 'Ir para os links'],
    ['Comprou? Registre e espere chegar', 'Escolha quantos de cada e guarde o código de rastreio. Quando chegar, toque em “Chegou” e o estoque aumenta.', '/compras/nova', 'Montar compra'],
    ['Vai anunciar? Faça a conta antes', 'A calculadora mostra quanto sobra na Shopee e no Mercado Livre.', '/calculadora', 'Abrir calculadora'],
    ['Vendeu? Registre a venda', 'Escolha o óculos, onde vendeu e confira o lucro antes de concluir. O estoque baixa sozinho.', '/vendas/nova', 'Registrar venda'],
    ['Salve um backup toda semana', 'Os dados ficam só neste aparelho. Guarde o arquivo no e-mail ou na nuvem.', '/ajustes', 'Ir para o backup'],
  ]
  const palavras = [
    ['Paguei', 'O valor que está no link de compra do óculos. Se a compra teve frete ou imposto, a parte de cada peça é somada quando ela chega. Mudou o preço no link, volta a valer o do link.'],
    ['Diferença', 'Preço de venda menos o que você pagou. Ainda não desconta as taxas.'],
    ['Lucro', 'O que sobra da venda depois do custo e das taxas do cartão ou da plataforma. Embalagem, anúncios e impostos sobre a venda não entram.'],
    ['Fiado', 'Venda que o cliente paga depois. Conta como vendida no dia da venda, e o que falta aparece em “A receber”.'],
    ['Arquivar', 'Esconde um óculos que você não vende mais, sem apagar o histórico.'],
  ]
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Titulo voltar="/mais">Como usar</Titulo>
      <ol className="space-y-3">{passos.map(([t, d, rota, botao], i) => (
        <li key={t} className="cartao flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-destaque font-bold text-sobre">{i + 1}</span>
          <div><b>{t}</b><p className="mt-1 text-suave">{d}</p><Link className="botao mt-3" to={rota}>{botao}</Link></div></li>))}</ol>
      <section><h2 className="mb-2 text-lg font-bold">O que significa</h2>
        <dl className="cartao space-y-3">{palavras.map(([p, d]) => <div key={p}><dt className="font-bold">{p}</dt><dd className="text-suave">{d}</dd></div>)}</dl></section>
    </div>
  )
}

const paraTexto = (bp: number) => (bp / 100).toFixed(2).replace('.', ',')
function paraBp(texto: string) {
  const n = Number(texto.trim().replace(',', '.'))
  if (!texto.trim() || !Number.isFinite(n) || n < 0 || n > 100) throw new Error('Digite uma porcentagem entre 0 e 100. Exemplo: 3,99')
  return Math.round(n * 100)
}

function TaxaCartao({ bp }: { bp: number }) {
  const [texto, setTexto] = useState('')
  useEffect(() => setTexto(paraTexto(bp)), [bp])
  const a = useAcao(async () => salvarConfig('taxa_cartao_bp', paraBp(texto)))
  return (
    <form className="cartao space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
      <h2 className="font-bold">Cartão (venda direta)</h2>
      <Campo rotulo="Taxa da maquininha (%)" dica="Vale para os próximos pagamentos. Vendas antigas não mudam.">
        <input className="campo" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
      <Erro erro={a.error} />
      <button className="botao botao-principal" disabled={a.isPending}>Salvar taxa</button>
      {a.isSuccess && <span role="status" className="ml-3 text-bom">Salvo.</span>}
    </form>
  )
}

function TaxasCanal({ nome, canal, config }: { nome: string; canal: string; config: Config }) {
  const linhas = (fs: Faixa[]) => fs.map((f) => ({ ate: f.ate, pct: paraTexto(f.bp), fixo: f.fixo }))
  const salvas = JSON.stringify(config.taxas_canais[canal])
  const [fs, setFs] = useState(() => linhas(config.taxas_canais[canal]))
  useEffect(() => setFs(linhas(JSON.parse(salvas))), [salvas])
  const a = useAcao(async () => {
    const novas: Faixa[] = fs.map((f) => ({ ate: f.ate, bp: paraBp(f.pct), fixo: f.fixo }))
    await salvarConfig('taxas_canais', { ...config.taxas_canais, [canal]: novas })
  })
  const mudar = (i: number, m: object) => setFs((fs) => fs.map((f, j) => (j === i ? { ...f, ...m } : f)))
  return (
    <form className="cartao space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
      <h2 className="font-bold">{nome}</h2>
      {fs.map((f, i) => (
        <fieldset key={i}>
          <legend className="mb-1 text-sm text-suave">{fs.length === 1 ? 'Todas as vendas' : f.ate === null ? `A partir de ${reais((fs[i - 1].ate ?? 0) + 1)}` : i === 0 ? `Até ${reais(f.ate)}` : `De ${reais(fs[i - 1].ate! + 1)} a ${reais(f.ate)}`}</legend>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Comissão (%)"><input className="campo" inputMode="decimal" value={f.pct} onChange={(e) => mudar(i, { pct: e.target.value })} /></Campo>
            <Campo rotulo={canal === 'mercado_livre' ? 'Envio por peça' : 'Fixo por peça'}><Dinheiro valor={f.fixo} mudar={(fixo) => mudar(i, { fixo })} /></Campo>
          </div>
        </fieldset>))}
      <Erro erro={a.error} />
      <div className="flex flex-wrap items-center gap-2">
        <button className="botao botao-principal" disabled={a.isPending}>Salvar</button>
        <button type="button" className="botao" onClick={() => setFs(linhas(TAXAS_PADRAO[canal]))}>Voltar ao padrão</button>
        {a.isSuccess && <span role="status" className="text-bom">Salvo.</span>}
      </div>
    </form>
  )
}

function Backup({ ultimo }: { ultimo: string | null }) {
  const [arquivo, setArquivo] = useState<File>()
  const salvar = useAcao(async () => {
    baixar(`oculos-backup-${hoje()}.json`, await gerarBackup(), 'application/json')
    await salvarConfig('ultimo_backup_em', new Date().toISOString())
  })
  return (
    <section className="cartao space-y-4">
      <h2 className="font-bold">Backup</h2>
      <p>Tudo fica salvo só neste aparelho. Se você limpar os dados do navegador ou trocar de celular, só o backup traz de volta. Guarde o arquivo no e-mail ou na nuvem.</p>
      <p className="text-suave">{ultimo ? `Último backup: ${data(ultimo)}` : 'Você ainda não salvou nenhum backup.'}</p>
      <Erro erro={salvar.error} />
      <button className="botao botao-principal w-full" disabled={salvar.isPending} onClick={() => salvar.mutate()}>Salvar backup</button>
      <label className="botao w-full focus-within:outline-2 focus-within:outline-destaque">Restaurar de um arquivo
        <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { setArquivo(e.target.files?.[0]); e.target.value = '' }} /></label>
      {arquivo && <Confirmar titulo="Restaurar backup" botao="Apagar e restaurar" fechar={() => setArquivo(undefined)}
        texto={`Tudo o que está neste aparelho será substituído por “${arquivo.name}”. Não dá para desfazer.`}
        fazer={async () => { await restaurarBackup(await arquivo.text()); await salvarConfig('ultimo_backup_em', new Date().toISOString()) }} />}
    </section>
  )
}

function Aparencia() {
  const [tema, setTema] = useState(() => localStorage.getItem('tema') ?? 'claro')
  return (
    <section className="cartao space-y-3"><h2 className="font-bold">Aparência</h2>
      <Opcoes rotulo="Aparência" opcoes={{ claro: 'Claro', escuro: 'Escuro' }} valor={tema} mudar={(t) => {
        setTema(t)
        localStorage.setItem('tema', t)
        document.documentElement.dataset.tema = t
        document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = t === 'escuro' ? '#12344a' : '#cdebfa'
      }} /></section>
  )
}

export function Ajustes() {
  const q = useConfig()
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Titulo voltar="/mais">Ajustes</Titulo>
      <Carregar q={q}>{(c) => <>
        <Backup ultimo={c.ultimo_backup_em} />
        <Aparencia />
        <h2 className="pt-2 text-lg font-bold">Taxas</h2>
        <p className="text-suave">Usadas para calcular o seu lucro. As plataformas mudam as taxas: confira os valores no aplicativo delas.</p>
        <TaxasCanal nome="Shopee" canal="shopee" config={c} />
        <TaxasCanal nome="Mercado Livre" canal="mercado_livre" config={c} />
        <p className="text-sm text-suave">No Mercado Livre, o envio varia por peso e preço. Ajuste a taxa em cada venda para incluí-lo.</p>
        <TaxaCartao bp={c.taxa_cartao_bp} />
      </>}</Carregar>
    </div>
  )
}
