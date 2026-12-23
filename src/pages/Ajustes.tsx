import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ok, sb } from '../lib'
import { Campo, Carregar, Erro, Titulo, useAcao } from '../ui'

export function Sair() {
  const a = useAcao(() => ok(sb.auth.signOut({ scope: 'local' }).then((r) => ({ data: null, error: r.error }))))
  return <><Erro erro={a.error} /><button className="botao w-full md:w-auto" onClick={() => a.mutate()}>Sair da conta</button></>
}

export function Mais() {
  return (
    <>
      <Titulo>Mais</Titulo>
      <div className="grid gap-3">
        <Link className="cartao" to="/links">🔗 Links de recompra</Link>
        <Link className="cartao" to="/relatorios">📊 Relatórios e CSV</Link>
        <Link className="cartao" to="/ajustes">⚙️ Ajustes</Link>
        <Sair />
      </div>
    </>
  )
}

function Taxa({ bp }: { bp: number | null }) {
  const [texto, setTexto] = useState(((bp ?? 0) / 100).toFixed(2).replace('.', ','))
  const a = useAcao(async () => {
    const n = Number(texto.trim().replace(',', '.'))
    if (!texto.trim() || !Number.isFinite(n) || n < 0 || n > 100) throw new Error('Digite uma taxa entre 0 e 100. Exemplo: 3,99')
    const taxa_cartao_bp = Math.round(n * 100)
    const { data: s } = await sb.auth.getSession()
    await ok(bp === null
      ? sb.from('configuracoes').insert({ taxa_cartao_bp })
      : sb.from('configuracoes').update({ taxa_cartao_bp }).eq('user_id', s.session!.user.id))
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

export function Ajustes() {
  const q = useQuery({
    queryKey: ['config'],
    queryFn: async () => (await ok<{ taxa_cartao_bp: number } | null>(sb.from('configuracoes').select('taxa_cartao_bp').maybeSingle()))?.taxa_cartao_bp ?? null,
  })
  return <div className="space-y-4"><Titulo>Ajustes</Titulo><Carregar q={q}>{(bp) => <Taxa bp={bp} />}</Carregar><Sair /></div>
}
