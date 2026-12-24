import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { sql } from './banco'
import { buscarConfig, buscarEstoque, cache, reais, type Estoque } from './lib'

const TRACOS: Record<string, string> = {
  inicio: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', vendas: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  produtos: 'M3 9h7v2a3.5 3.5 0 0 1-7 0zM14 9h7v2a3.5 3.5 0 0 1-7 0zM10 10q2-1.500 4 0',
  compras: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', mais: 'M4 7h16M4 12h16M4 17h16',
  links: 'M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 6 6l1-1',
  relatorios: 'M5 20v-8M12 20V5M19 20v-11M3 20h18', ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  ajuda: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 16.800v.1', voltar: 'M15 5l-7 7 7 7',
}
export const Icone = ({ nome, tam = 'size-6' }: { nome: string; tam?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`${tam} shrink-0 fill-none stroke-current`} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={TRACOS[nome]} /></svg>
)

export function Titulo({ children, acao, voltar }: { children: ReactNode; acao?: ReactNode; voltar?: string | (() => void) }) {
  const ir = useNavigate()
  const volta = () => {
    if (typeof voltar === 'function') voltar()
    else if (window.history.state?.idx > 0) ir(-1)
    else ir(voltar!)
  }
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-1">
        {voltar && <button type="button" aria-label="Voltar" className="-ml-3 grid size-11 shrink-0 place-items-center rounded-full" onClick={volta}><Icone nome="voltar" /></button>}
        <h1 className="min-w-0 text-2xl font-bold break-words">{children}</h1>
      </div>
      {acao}
    </div>
  )
}

/** Os três números que importam em cada óculos. */
export function Precos({ custo, preco }: { custo: number | null; preco: number }) {
  const dif = custo == null ? null : preco - custo
  return (
    <dl className="grid grid-cols-3 gap-2 text-sm tabular-nums [&>div]:rounded-xl [&>div]:bg-fundo [&>div]:px-2.5 [&>div]:py-2 [&_dd]:text-base [&_dd]:font-bold [&_dd]:whitespace-nowrap">
      <div><dt className="text-suave">Paguei</dt><dd>{reais(custo)}</dd></div>
      <div><dt className="text-suave">Vendo por</dt><dd>{reais(preco)}</dd></div>
      <div className={dif == null ? '' : dif >= 0 ? 'bg-lucro! text-bom' : 'bg-prejuizo! text-ruim'}><dt>Diferença</dt><dd>{reais(dif)}</dd></div>
    </dl>
  )
}

/** Guarda o que está sendo preenchido, para não perder ao trocar de tela ou fechar o aplicativo. */
export function useRascunho<T extends object>(chave: string, vazio: () => T) {
  const [v, setV] = useState<T>(() => {
    try { return { ...vazio(), ...JSON.parse(localStorage.getItem(chave) ?? '{}') } } catch { return vazio() }
  })
  const mudar = (m: Partial<T>) => setV((antes) => {
    const novo = { ...antes, ...m }
    try { localStorage.setItem(chave, JSON.stringify(novo)) } catch { /* sem espaço: segue sem rascunho */ }
    return novo
  })
  const limpar = () => { localStorage.removeItem(chave); setV(vazio()) }
  return [v, mudar, limpar] as const
}

export function EscolherFoto({ arquivo, atual, mudar }: { arquivo: File | null; atual?: string | null; mudar: (f: File) => void }) {
  const [previa, setPrevia] = useState<string>()
  useEffect(() => {
    if (!arquivo) return setPrevia(undefined)
    const u = URL.createObjectURL(arquivo)
    setPrevia(u)
    return () => URL.revokeObjectURL(u)
  }, [arquivo])
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl focus-within:outline-2 focus-within:outline-destaque">
      {previa ? <img src={previa} alt="" className="size-20 rounded-xl object-cover" /> : <Foto path={atual ?? null} grande />}
      <span className="botao">{previa || atual ? 'Trocar foto' : 'Adicionar foto'}</span>
      <input type="file" accept="image/*" aria-label="Foto" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) mudar(f) }} />
    </label>
  )
}

export function Campo({ rotulo, dica, children }: { rotulo: string; dica?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{rotulo}</span>
      {children}
      {dica && <span className="mt-1 block text-sm text-suave">{dica}</span>}
    </label>
  )
}

/** Digita só números: 1990 vira 19,90. */
export function Dinheiro({ valor, mudar, ...resto }: { valor: number; mudar: (centavos: number) => void; 'aria-label'?: string }) {
  return (
    <input {...resto} className="campo" inputMode="numeric" value={reais(valor)}
      onFocus={(e) => { const c = e.currentTarget; requestAnimationFrame(() => c.select()) }} // digitar substitui o valor
      onChange={(e) => mudar(Number(e.target.value.replace(/\D/g, '').slice(0, 11)))} />
  )
}

export function Inteiro({ valor, mudar, min = 0, max, ...resto }:
  { valor: number; mudar: (n: number) => void; min?: number; max?: number; 'aria-label'?: string }) {
  const [texto, setTexto] = useState(String(valor))
  useEffect(() => { setTexto((t) => (Number(t || 0) === valor ? t : String(valor))) }, [valor])
  const limitar = (n: number) => Math.min(max ?? 99999, Math.max(min, n))
  return (
    <input {...resto} className="campo" inputMode="numeric" value={texto} onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 5); setTexto(t); mudar(t ? limitar(Number(t)) : min) }}
      onBlur={() => setTexto(String(valor))} />
  )
}

export function Marcar({ valor, mudar, children }: { valor: boolean; mudar: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5 shrink-0 accent-(--destaque)" checked={valor} onChange={(e) => mudar(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

export function Opcoes({ opcoes, valor, mudar, rotulo }:
  { opcoes: Record<string, string>; valor: string; mudar: (v: string) => void; rotulo: string }) {
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap gap-2">
      {Object.entries(opcoes).map(([k, t]) => (
        <button key={k} type="button" aria-pressed={valor === k} onClick={() => mudar(k)}
          className={`botao flex-1 ${valor === k ? 'botao-principal' : ''}`}>{t}</button>
      ))}
    </div>
  )
}

export function Erro({ erro }: { erro: unknown }) {
  if (!erro) return null
  return <p role="alert" className="rounded-lg border border-ruim p-3 text-ruim">{erro instanceof Error ? erro.message : String(erro)}</p>
}
export const Vazio = ({ children }: { children: ReactNode }) => <p className="cartao text-center text-suave">{children}</p>
export const Etiqueta = ({ children, tom = '' }: { children: ReactNode; tom?: string }) => (
  <span className={`inline-block rounded-full border border-current px-2 py-0.5 text-xs font-medium ${tom || 'text-suave'}`}>{children}</span>
)

/** Mostra carregando/erro e só então o conteúdo. */
export function Carregar<T>({ q, children }: {
  q: { data: T | undefined; error: unknown; refetch: () => unknown }; children: (d: T) => ReactNode
}) {
  if (q.data !== undefined) return <>{children(q.data)}</>
  if (q.error) return <div className="space-y-3"><Erro erro={q.error} /><button className="botao" onClick={() => q.refetch()}>Tentar de novo</button></div>
  return <p className="py-8 text-center text-suave" role="status">Carregando…</p>
}

/** Ação que grava: atualiza todas as telas ao terminar. */
export function useAcao<A = void>(f: (a: A) => Promise<unknown>, depois?: () => void) {
  return useMutation({ mutationFn: f, onSuccess: () => { depois?.(); return void cache.invalidateQueries() } })
}

// O botão voltar do celular fecha a janela aberta em vez de sair da tela. Para isso,
// enquanto houver janela aberta existe um registro extra no histórico do navegador.
const abertas: (() => void)[] = []
function acertarHistorico() {
  setTimeout(() => {
    const extra = Boolean(window.history.state?.janela)
    if (abertas.length > 0 && !extra) window.history.pushState({ ...window.history.state, janela: true }, '')
    else if (abertas.length === 0 && extra) window.history.back()
  })
}
window.addEventListener('popstate', () => {
  if (abertas.length > 0 && !window.history.state?.janela) { abertas[abertas.length - 1](); acertarHistorico() }
})

export function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const atual = useRef(fechar)
  atual.current = fechar
  useEffect(() => {
    const d = ref.current!
    const f = () => atual.current()
    d.showModal()
    abertas.push(f)
    acertarHistorico()
    return () => { d.close(); abertas.splice(abertas.indexOf(f), 1); acertarHistorico() }
  }, [])
  return (
    <dialog ref={ref} aria-label={titulo} onCancel={(e) => { e.preventDefault(); fechar() }}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-fundo p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-texto md:my-auto md:rounded-3xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{titulo}</h2>
        <button type="button" className="botao" onClick={fechar}>Fechar</button>
      </div>
      <div className="space-y-4">{children}</div>
    </dialog>
  )
}

export function Confirmar({ titulo, texto, botao, fazer, fechar }:
  { titulo: string; texto: string; botao: string; fazer: () => Promise<unknown>; fechar: () => void }) {
  const a = useAcao(fazer, fechar)
  return (
    <Janela titulo={titulo} fechar={fechar}>
      <p>{texto}</p>
      <Erro erro={a.error} />
      <button className="botao botao-perigo w-full" disabled={a.isPending} onClick={() => a.mutate()}>{a.isPending ? 'Aguarde…' : botao}</button>
    </Janela>
  )
}

export function Foto({ path, grande }: { path: string | null; grande?: boolean }) {
  const q = useQuery({
    queryKey: ['foto', path], enabled: Boolean(path), staleTime: Infinity,
    queryFn: async () => (await sql<{ dados: string }>('select dados from fotos where path = $1', [path]))[0]?.dados ?? null,
  })
  const tam = grande ? 'size-20' : 'size-14'
  return q.data
    ? <img src={q.data} alt="" loading="lazy" className={`${tam} shrink-0 rounded-xl object-cover`} />
    : <span className={`${tam} grid shrink-0 place-items-center rounded-xl bg-aviso text-destaque`}><Icone nome="produtos" tam="size-9" /></span>
}

export const useEstoque = () => useQuery({ queryKey: ['estoque'], queryFn: buscarEstoque })
export const useConfig = () => useQuery({ queryKey: ['config'], queryFn: buscarConfig })

export function Escolher({ titulo, fechar, escolher, soComEstoque, extra }:
  { titulo: string; fechar: () => void; escolher: (v: Estoque) => void; soComEstoque?: boolean; extra?: ReactNode }) {
  const q = useEstoque()
  const [busca, setBusca] = useState('')
  return (
    <Janela titulo={titulo} fechar={fechar}>
      {extra}
      <input className="campo" type="search" placeholder="Buscar por nome, marca ou cor" aria-label="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <Carregar q={q}>{(tudo) => {
        const lista = tudo.filter((v) => v.ativo && (!soComEstoque || v.quantidade > 0) && combina(busca, v.produto, v.marca, v.cor))
        return lista.length === 0
          ? <Vazio>{soComEstoque ? 'Nenhum produto com estoque encontrado.' : 'Nenhum produto encontrado.'}</Vazio>
          : <ul className="space-y-2">{lista.map((v) => (
            <li key={v.id}><button type="button" onClick={() => escolher(v)} className="cartao flex w-full items-center gap-3 p-2 text-left">
              <Foto path={v.foto_path} />
              <span className="min-w-0 flex-1"><b className="block">{v.produto}</b><span className="text-sm text-suave">{v.cor} · {v.quantidade} em estoque</span></span>
              <span className="text-right tabular-nums"><b>{reais(v.preco_centavos)}</b><span className="block text-sm text-suave">paguei {reais(v.custo_centavos)}</span></span>
            </button></li>))}</ul>
      }}</Carregar>
    </Janela>
  )
}

const simples = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const combina = (busca: string, ...campos: (string | null | undefined)[]) => {
  const alvo = simples(campos.filter(Boolean).join(' '))
  return simples(busca).split(/\s+/).every((p) => alvo.includes(p))
}
