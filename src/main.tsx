import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import './estilo.css'
import { abrir } from './banco'
import { cache } from './lib'
import { Ajuda, Ajustes, Mais } from './pages/Ajustes'
import { Calculadora } from './pages/Calculadora'
import { CompraDetalhe, Compras, NovaCompra } from './pages/Compras'
import { Inicio } from './pages/Inicio'
import { Links } from './pages/Links'
import { ProdutoDetalhe, ProdutoForm, Produtos } from './pages/Produtos'
import { Relatorios } from './pages/Relatorios'
import { NovaVenda, VendaDetalhe, Vendas } from './pages/Vendas'
import { Erro, Icone, Vazio } from './ui'
import { AvisoVersao } from './versao'

const MENU: [string, string, string, string][] = [
  // rota, nome, ícone, onde aparece
  ['/', 'Início', 'inicio', ''], ['/vendas', 'Vendas', 'vendas', ''], ['/produtos', 'Produtos', 'produtos', ''], ['/links', 'Links', 'links', ''], ['/compras', 'Compras', 'compras', ''],
  ['/mais', 'Mais', 'mais', 'celular'], ['/calculadora', 'Calculadora', 'calculadora', 'computador'],
  ['/relatorios', 'Relatórios', 'relatorios', 'computador'], ['/ajustes', 'Ajustes', 'ajustes', 'computador'],
  ['/ajuda', 'Como usar', 'ajuda', 'computador'],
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
    <>
      <header className="sticky top-0 z-10 hidden p-3 md:block">
        <nav aria-label="Principal" className="vidro mx-auto flex max-w-6xl items-center gap-1 rounded-full p-1.5 pl-5">
          <Link to="/" className="mr-auto flex items-center gap-2 font-bold"><img src="./icone.svg" alt="" className="size-7 rounded-lg" /><span className="max-lg:hidden">Óculos</span></Link>
          {MENU.filter((m) => m[3] !== 'celular').map(([rota, nome]) => (
            <NavLink key={rota} to={rota} end={rota === '/'} className={({ isActive }) =>
              `flex min-h-10 items-center rounded-full px-2 text-sm whitespace-nowrap transition lg:px-3 xl:px-4 ${rota === '/ajuda' ? 'max-lg:hidden' : ''} ${isActive ? 'bg-destaque font-semibold text-sobre' : 'hover:bg-campo'}`}>{nome}</NavLink>))}
        </nav>
      </header>
      <nav aria-label="Principal" className="vidro fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-10 flex rounded-[1.75rem] p-1.5 md:hidden">
        {MENU.filter((m) => m[3] !== 'computador').map(([rota, nome, icone]) => (
          <NavLink key={rota} to={rota} end={rota === '/'} className={({ isActive }) =>
            `flex min-h-13 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.35rem] text-[0.7rem] ${isActive ? 'bg-destaque/10 font-semibold text-destaque' : 'text-suave'}`}>
            <Icone nome={icone} />{nome}
          </NavLink>))}
      </nav>
      <main className="mx-auto max-w-6xl p-4 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-32 md:px-6 md:pt-6 md:pb-16">
        <AvisoVersao />
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/produtos" element={<Produtos />} />
          <Route path="/produtos/novo" element={<ProdutoForm />} />
          <Route path="/produtos/:id" element={<ProdutoDetalhe />} />
          <Route path="/compras" element={<Compras />} />
          <Route path="/compras/nova" element={<NovaCompra />} />
          <Route path="/compras/:id" element={<CompraDetalhe />} />
          <Route path="/links" element={<Links />} />
          <Route path="/vendas" element={<Vendas />} />
          <Route path="/vendas/nova" element={<NovaVenda />} />
          <Route path="/vendas/:id" element={<VendaDetalhe />} />
          <Route path="/calculadora" element={<Calculadora />} />
          <Route path="/relatorios" element={<Relatorios />} />
          <Route path="/ajustes" element={<Ajustes />} />
          <Route path="/ajuda" element={<Ajuda />} />
          <Route path="/mais" element={<Mais />} />
          <Route path="*" element={<Vazio>Página não encontrada. <Link className="underline" to="/">Voltar ao início</Link></Vazio>} />
        </Routes>
      </main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={cache}><HashRouter><App /></HashRouter></QueryClientProvider></StrictMode>,
)
