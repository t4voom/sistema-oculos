import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import './estilo.css'
import { abrir } from './banco'
import { cache } from './lib'
import { Ajuda, Ajustes, Mais } from './pages/Ajustes'
import { CompraDetalhe, Compras, NovaCompra } from './pages/Compras'
import { Inicio } from './pages/Inicio'
import { Links } from './pages/Links'
import { ProdutoDetalhe, ProdutoForm, Produtos } from './pages/Produtos'
import { Relatorios } from './pages/Relatorios'
import { NovaVenda, VendaDetalhe, Vendas } from './pages/Vendas'
import { Erro, Icone, Vazio } from './ui'

const MENU: [string, string, string, string][] = [
  // rota, nome, ícone, onde aparece
  ['/', 'Início', 'inicio', ''], ['/vendas', 'Vendas', 'vendas', ''], ['/produtos', 'Produtos', 'produtos', ''], ['/compras', 'Compras', 'compras', ''],
  ['/mais', 'Mais', 'mais', 'md:hidden'], ['/links', 'Links', 'links', 'max-md:hidden'],
  ['/relatorios', 'Relatórios', 'relatorios', 'max-md:hidden'], ['/ajustes', 'Ajustes', 'ajustes', 'max-md:hidden'],
  ['/ajuda', 'Como usar', 'ajuda', 'max-md:hidden'],
]

function App() {
  const [pronto, setPronto] = useState(false)
  const [erro, setErro] = useState<unknown>()
  const { pathname } = useLocation()
  useEffect(() => { abrir().then(() => setPronto(true), setErro) }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  if (erro) return <main className="mx-auto max-w-md space-y-3 p-6"><Erro erro={erro} /><button className="botao" onClick={() => location.reload()}>Tentar de novo</button></main>
  if (!pronto) return <p className="p-8 text-center text-suave" role="status">Abrindo… Na primeira vez pode demorar um pouco.</p>
  return (
    <div className="mx-auto max-w-5xl md:grid md:grid-cols-[12rem_1fr]">
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-linha bg-cartao pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:border-t-0 md:border-r md:p-3">
        <ul className="flex md:flex-col md:gap-1">{MENU.map(([rota, nome, icone, onde]) => (
          <li key={rota} className={`flex-1 md:flex-none ${onde}`}>
            <NavLink to={rota} end={rota === '/'} className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-xs md:min-h-11 md:flex-row md:justify-start md:gap-3 md:px-3 md:text-base ${isActive ? 'font-bold text-destaque' : 'text-suave'}`}>
              <Icone nome={icone} />{nome}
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
          <Route path="/ajuda" element={<Ajuda />} />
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
