import type { Session } from '@supabase/supabase-js'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import './estilo.css'
import { cache, configurado, ok, sb } from './lib'
import { Ajustes, Mais } from './pages/Ajustes'
import { CompraDetalhe, Compras, NovaCompra } from './pages/Compras'
import { Inicio } from './pages/Inicio'
import { Links } from './pages/Links'
import { ProdutoDetalhe, ProdutoForm, Produtos } from './pages/Produtos'
import { Relatorios } from './pages/Relatorios'
import { NovaVenda, VendaDetalhe, Vendas } from './pages/Vendas'
import { Campo, Erro, Vazio } from './ui'

const MENU: [string, string, string, string][] = [
  // rota, nome, ícone, onde aparece
  ['/', 'Início', '🏠', ''], ['/vendas', 'Vendas', '💰', ''], ['/produtos', 'Produtos', '🕶️', ''], ['/compras', 'Compras', '📦', ''],
  ['/mais', 'Mais', '☰', 'md:hidden'], ['/links', 'Links', '🔗', 'max-md:hidden'],
  ['/relatorios', 'Relatórios', '📊', 'max-md:hidden'], ['/ajustes', 'Ajustes', '⚙️', 'max-md:hidden'],
]

function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<unknown>()
  const [indo, setIndo] = useState(false)
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 p-6">
      <h1 className="text-3xl font-bold">🕶️ Óculos</h1>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault()
        setIndo(true); setErro(undefined)
        try { await ok<unknown>(sb.auth.signInWithPassword({ email: email.trim(), password: senha })) } catch (x) { setErro(x) }
        setIndo(false)
      }}>
        <Campo rotulo="E-mail"><input className="campo" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
        <Campo rotulo="Senha"><input className="campo" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        <Erro erro={erro} />
        <button className="botao botao-principal w-full" disabled={indo}>{indo ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  )
}

function App() {
  const [sessao, setSessao] = useState<Session | null>()
  const { pathname } = useLocation()
  useEffect(() => {
    const { data } = sb.auth.onAuthStateChange((evento, s) => { if (evento === 'SIGNED_OUT') cache.clear(); setSessao(s) })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  if (!configurado) return (
    <main className="mx-auto max-w-md space-y-3 p-6">
      <h1 className="text-2xl font-bold">Falta conectar o Supabase</h1>
      <p>Preencha <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> seguindo o passo a passo do README.</p>
    </main>
  )
  if (sessao === undefined) return <p className="p-8 text-center text-suave" role="status">Carregando…</p>
  if (!sessao) return <Login />
  return (
    <div className="mx-auto max-w-5xl md:grid md:grid-cols-[12rem_1fr]">
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-linha bg-cartao pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:border-t-0 md:border-r md:p-3">
        <ul className="flex md:flex-col md:gap-1">{MENU.map(([rota, nome, icone, onde]) => (
          <li key={rota} className={`flex-1 md:flex-none ${onde}`}>
            <NavLink to={rota} end={rota === '/'} className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-xs md:min-h-11 md:flex-row md:justify-start md:gap-3 md:px-3 md:text-base ${isActive ? 'font-bold text-destaque' : 'text-suave'}`}>
              <span aria-hidden className="text-lg">{icone}</span>{nome}
            </NavLink>
          </li>))}</ul>
      </nav>
      <main className="min-w-0 p-4 pb-28 md:p-6">
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/produtos" element={<Produtos />} />
          <Route path="/produtos/novo" element={<ProdutoForm />} />
          <Route path="/produtos/:id" element={<ProdutoDetalhe />} />
          <Route path="/links" element={<Links />} />
          <Route path="/compras" element={<Compras />} />
          <Route path="/compras/nova" element={<NovaCompra />} />
          <Route path="/compras/:id" element={<CompraDetalhe />} />
          <Route path="/vendas" element={<Vendas />} />
          <Route path="/vendas/nova" element={<NovaVenda />} />
          <Route path="/vendas/:id" element={<VendaDetalhe />} />
          <Route path="/relatorios" element={<Relatorios />} />
          <Route path="/ajustes" element={<Ajustes />} />
          <Route path="/mais" element={<Mais />} />
          <Route path="*" element={<Vazio>Página não encontrada. <Link className="underline" to="/">Voltar ao início</Link></Vazio>} />
        </Routes>
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={cache}><HashRouter><App /></HashRouter></QueryClientProvider></StrictMode>,
)
