import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { gerarBackup, restaurarBackup, sql } from '../banco'
import { baixar, hoje } from '../lib'
import { Campo, Carregar, Confirmar, Erro, Titulo, useAcao } from '../ui'

export function Mais() {
  return (
    <>
      <Titulo>Mais</Titulo>
      <div className="grid gap-3">
        <Link className="cartao" to="/links">🔗 Links de recompra</Link>
        <Link className="cartao" to="/relatorios">📊 Relatórios e CSV</Link>
        <Link className="cartao" to="/ajustes">⚙️ Ajustes e backup</Link>
      </div>
    </>
  )
}

function Taxa({ bp }: { bp: number }) {
  const [texto, setTexto] = useState('')
  useEffect(() => setTexto((bp / 100).toFixed(2).replace('.', ',')), [bp])
  const a = useAcao(async () => {
    const n = Number(texto.trim().replace(',', '.'))
    if (!texto.trim() || !Number.isFinite(n) || n < 0 || n > 100) throw new Error('Digite uma taxa entre 0 e 100. Exemplo: 3,99')
    await sql('insert into configuracoes (taxa_cartao_bp) values ($1) on conflict (user_id) do update set taxa_cartao_bp = excluded.taxa_cartao_bp', [Math.round(n * 100)])
  })
  return (
    <form className="cartao space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
      <Campo rotulo="Taxa do cartão (%)" dica="Descontada do lucro nos próximos recebimentos em cartão. Vendas antigas não mudam.">
        <input className="campo" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </Campo>
      <Erro erro={a.error} />
      <button className="botao botao-principal" disabled={a.isPending}>Salvar taxa</button>
      {a.isSuccess && <span role="status" className="ml-3 text-bom">Salvo.</span>}
    </form>
  )
}

function Backup() {
  const [arquivo, setArquivo] = useState<File>()
  const salvar = useAcao(async () => baixar(`oculos-backup-${hoje()}.json`, await gerarBackup(), 'application/json'))
  return (
    <section className="cartao space-y-4">
      <h2 className="font-bold">Backup</h2>
      <p>Tudo fica salvo só neste aparelho. Se você limpar os dados do navegador ou trocar de celular, só o backup traz de volta. Salve um toda semana e guarde fora do aparelho.</p>
      <Erro erro={salvar.error} />
      <button className="botao botao-principal w-full" disabled={salvar.isPending} onClick={() => salvar.mutate()}>Salvar backup</button>
      <Campo rotulo="Restaurar de um arquivo">
        <input type="file" accept=".json,application/json" className="campo text-sm" onChange={(e) => { setArquivo(e.target.files?.[0]); e.target.value = '' }} />
      </Campo>
      {arquivo && <Confirmar titulo="Restaurar backup" botao="Apagar e restaurar" fechar={() => setArquivo(undefined)}
        texto={`Tudo o que está neste aparelho será substituído por “${arquivo.name}”. Não dá para desfazer.`}
        fazer={async () => restaurarBackup(await arquivo.text())} />}
    </section>
  )
}

export function Ajustes() {
  const q = useQuery({
    queryKey: ['config'],
    queryFn: async () => (await sql<{ taxa_cartao_bp: number }>('select taxa_cartao_bp from configuracoes'))[0]?.taxa_cartao_bp ?? 0,
  })
  return <div className="space-y-4"><Titulo>Ajustes</Titulo><Backup /><Carregar q={q}>{(bp) => <Taxa bp={bp} />}</Carregar></div>
}
