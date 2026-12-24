import { PGlite, types } from '@electric-sql/pglite'
import preparo from '../banco/000_local.sql?raw'
import inicial from '../banco/001_inicial.sql?raw'
import canais from '../banco/002_canais_e_custos.sql?raw'
import custoDoLink from '../banco/003_custo_do_link.sql?raw'
import rastreio from '../banco/004_rastreio.sql?raw'

// O banco é um Postgres que roda dentro do navegador e fica salvo no aparelho (IndexedDB).
const USUARIO = '00000000-0000-0000-0000-000000000001'
let db: PGlite

// Mudou o banco? Acrescente um arquivo no fim da lista; nunca edite os anteriores.
const VERSOES = [preparo, inicial, canais, custoDoLink, rastreio]

async function iniciar() {
  // Duas abas gravando ao mesmo tempo corromperiam os dados: só uma fica aberta.
  if (navigator.locks) await new Promise<void>((livre, ocupado) => {
    void navigator.locks.request('oculos', { ifAvailable: true }, (trava) => {
      if (!trava) return ocupado(new Error('O sistema já está aberto em outra aba. Feche a outra e tente de novo.'))
      livre()
      return new Promise(() => {}) // segura até a aba fechar
    })
  })
  void navigator.storage?.persist?.() // pede ao navegador para não limpar sozinho
  const texto = (v: string) => v
  db = await PGlite.create('idb://oculos', { parsers: { [types.DATE]: texto, [types.TIMESTAMPTZ]: texto } })
  await db.exec('create table if not exists public._versao (n integer primary key)')
  const feitas = (await db.query<{ n: number }>('select count(*)::int as n from _versao')).rows[0].n
  for (let n = feitas; n < VERSOES.length; n++) await db.transaction(async (tx) => {
    await tx.exec(VERSOES[n].replace(/^(begin|commit);$/gm, ''))
    await tx.query('insert into public._versao values ($1)', [n])
  })
  await db.exec(`insert into auth.users values ('${USUARIO}') on conflict do nothing; set "request.jwt.claim.sub" = '${USUARIO}'`)
}

let abertura: Promise<void> | undefined
export const abrir = () => (abertura ??= iniciar())

export async function sql<T = any>(consulta: string, parametros: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(consulta, parametros)).rows
}

// Na ordem em que podem ser gravadas de volta (quem é citado vem antes).
const TABELAS = ['configuracoes', 'fotos', 'produtos', 'variantes', 'links', 'compras', 'compra_itens',
  'vendas', 'venda_itens', 'pagamentos', 'trocas', 'movimentacoes']

export async function gerarBackup(): Promise<string> {
  return db.transaction(async (tx) => {
    const dados: Record<string, unknown> = {}
    for (const t of TABELAS) dados[t] = (await tx.query<{ d: unknown }>(`select coalesce(jsonb_agg(to_jsonb(x)), '[]') as d from ${t} x`)).rows[0].d
    return JSON.stringify({ sistema: 'oculos', versao: VERSOES.length, dados })
  })
}

/** Troca tudo o que está no aparelho pelo conteúdo do backup. Se algo falhar, nada muda. */
export async function restaurarBackup(conteudo: string) {
  let b: { sistema?: string; versao?: number; dados?: Record<string, unknown> }
  try { b = JSON.parse(conteudo) } catch { throw new Error('Este arquivo não é um backup do sistema.') }
  if (b?.sistema !== 'oculos' || !b.dados) throw new Error('Este arquivo não é um backup do sistema.')
  if ((b.versao ?? 0) > VERSOES.length) throw new Error('Este backup é de uma versão mais nova. Atualize o sistema antes.')
  await db.transaction(async (tx) => {
    await tx.exec(`truncate ${TABELAS.join(', ')}`)
    for (const t of TABELAS) {
      const linhas = (b.dados![t] ?? []) as object[]
      if (linhas.length === 0) continue
      // Backup antigo não tem as colunas novas: grava só as que existem dos dois lados e o resto usa o padrão.
      const existe = await tx.query<{ c: string }>(
        `select quote_ident(column_name) as c from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name = any($2)`, [t, Object.keys(linhas[0])])
      const colunas = existe.rows.map((r) => r.c).join(', ')
      await tx.query(`insert into ${t} (${colunas}) overriding system value select ${colunas} from jsonb_populate_recordset(null::${t}, $1::jsonb)`, [JSON.stringify(linhas)])
    }
    await tx.exec('select _preencher_custos()')
    await tx.exec(`select setval(pg_get_serial_sequence('movimentacoes', 'id'), (select coalesce(max(id), 0) + 1 from movimentacoes), false)`)
  })
}
