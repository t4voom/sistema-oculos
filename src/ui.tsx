import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { sql } from './banco'
import { buscarEstoque, cache, reais, type Estoque } from './lib'

export function Titulo({ children, acao }: { children: ReactNode; acao?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{children}</h1>
      {acao}
    </div>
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

export function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} aria-label={titulo} onCancel={(e) => { e.preventDefault(); fechar() }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-linha bg-fundo p-4 text-texto">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{titulo}</h2>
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
  const tam = grande ? 'size-24' : 'size-14'
  return q.data
    ? <img src={q.data} alt="" loading="lazy" className={`${tam} shrink-0 rounded-lg object-cover`} />
    : <span aria-hidden className={`${tam} grid shrink-0 place-items-center rounded-lg bg-linha text-xl`}>🕶️</span>
}

export const useEstoque = () => useQuery({ queryKey: ['estoque'], queryFn: buscarEstoque })

export function Escolher({ titulo, fechar, escolher, soComEstoque }:
  { titulo: string; fechar: () => void; escolher: (v: Estoque) => void; soComEstoque?: boolean }) {
  const q = useEstoque()
  const [busca, setBusca] = useState('')
  return (
    <Janela titulo={titulo} fechar={fechar}>
      <input className="campo" type="search" placeholder="Buscar por nome, marca ou cor" aria-label="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <Carregar q={q}>{(tudo) => {
        const lista = tudo.filter((v) => v.ativo && (!soComEstoque || v.quantidade > 0) && combina(busca, v.produto, v.marca, v.cor))
        return lista.length === 0
          ? <Vazio>{soComEstoque ? 'Nenhum produto com estoque encontrado.' : 'Nenhum produto encontrado.'}</Vazio>
          : <ul className="space-y-2">{lista.map((v) => (
            <li key={v.id}><button type="button" onClick={() => escolher(v)} className="cartao flex w-full items-center gap-3 p-2 text-left">
              <Foto path={v.foto_path} />
              <span className="min-w-0 flex-1"><b className="block">{v.produto}</b><span className="text-sm text-suave">{v.cor} · {v.quantidade} em estoque</span></span>
              <span className="tabular-nums">{reais(v.preco_centavos)}</span>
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
