import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { sql } from '../banco'
import { reais, rpc, type Link as LinkCompra } from '../lib'
import { Campo, Carregar, Dinheiro, Erro, Foto, Janela, Precos, Titulo, Vazio, combina, useAcao, useEstoque } from '../ui'

export function LinkForm({ link, produtoId, titulo, preco, fechar }:
  { link?: LinkCompra; produtoId?: string; titulo?: string; preco?: number | null; fechar: () => void }) {
  const estoque = useEstoque()
  const [novoId] = useState(() => crypto.randomUUID())
  const [f, setF] = useState({
    titulo: link?.titulo ?? titulo ?? '', url: link?.url ?? '', fornecedor: link?.fornecedor ?? '',
    preco: link?.preco_centavos ?? preco ?? 0, observacao: link?.observacao ?? '', produto_id: link?.produto_id ?? produtoId ?? '',
  })
  const produtos = new Map((estoque.data ?? []).filter((v) => v.ativo || v.produto_id === f.produto_id).map((v) => [v.produto_id, v.produto]))
  const a = useAcao(async () => {
    const url = /^https?:\/\//i.test(f.url.trim()) ? f.url.trim() : `https://${f.url.trim()}`
    try { new URL(url) } catch { throw new Error('Confira o endereço do link.') }
    const v = [f.titulo.trim(), url, f.fornecedor.trim() || null, f.preco || null, f.observacao.trim() || null, f.produto_id || null]
    const colunas = '(titulo, url, fornecedor, preco_centavos, observacao, produto_id)'
    const id = link?.id ?? novoId
    if (link) await sql(`update links set ${colunas} = ($1, $2, $3, $4, $5, $6) where id = $7`, [...v, link.id])
    else await sql('insert into links (id, titulo, url, fornecedor, preco_centavos, observacao, produto_id) values ($7, $1, $2, $3, $4, $5, $6)', [...v, id])
    // Só quando muda: senão apagaria o frete que uma compra somou ao “Paguei”.
    if (!link || link.preco_centavos !== (f.preco || null) || (link.produto_id ?? '') !== f.produto_id) await rpc('usar_preco_do_link', { p_link: id })
  }, fechar)
  return (
    <Janela titulo={link ? 'Editar link' : 'Novo link'} fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <Campo rotulo="Endereço (URL)"><input className="campo" required inputMode="url" value={f.url} onChange={(e) => setF((f) => ({ ...f, url: e.target.value }))} /></Campo>
        <Campo rotulo="Título"><input className="campo" required value={f.titulo} onChange={(e) => setF((f) => ({ ...f, titulo: e.target.value }))} /></Campo>
        <Campo rotulo="Fornecedor"><input className="campo" value={f.fornecedor} onChange={(e) => setF((f) => ({ ...f, fornecedor: e.target.value }))} /></Campo>
        <Campo rotulo="Quanto paguei em cada" dica="Vira o “Paguei” do óculos ligado. Coloque só o preço da peça: frete e imposto entram na tela Compras."><Dinheiro valor={f.preco} mudar={(preco) => setF((f) => ({ ...f, preco }))} /></Campo>
        <Campo rotulo="Óculos ligado"><select className="campo" value={f.produto_id} onChange={(e) => setF((f) => ({ ...f, produto_id: e.target.value }))}>
          <option value="">Nenhum ainda</option>{[...produtos].map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></Campo>
        <Campo rotulo="Observação"><textarea className="campo" rows={2} value={f.observacao} onChange={(e) => setF((f) => ({ ...f, observacao: e.target.value }))} /></Campo>
        <Erro erro={a.error} />
        <button className="botao botao-principal w-full" disabled={a.isPending}>Salvar link</button>
      </form>
    </Janela>
  )
}

export function Links() {
  const ir = useNavigate()
  const [busca, setBusca] = useState('')
  const [arquivados, setArquivados] = useState(false)
  const [aberto, setAberto] = useState<LinkCompra | 'novo'>()
  const q = useQuery({
    queryKey: ['links'],
    queryFn: () => sql<LinkCompra & { produto: string | null; venda: number | null; foto: string | null }>(
      `select l.*, p.nome as produto, p.preco_centavos as venda,
         (select v.foto_path from variantes v where v.produto_id = l.produto_id and v.foto_path is not null
          order by v.arquivada_em is not null, v.cor limit 1) as foto
       from links l left join produtos p on p.id = l.produto_id order by l.criado_em desc, l.id`),
  })
  const arquivar = useAcao(async (l: LinkCompra) => {
    await sql('update links set arquivado_em = case when arquivado_em is null then now() end where id = $1', [l.id])
    await rpc('usar_preco_do_link', { p_link: l.id }) // reativado: o preço volta a valer
  })
  return (
    <>
      <Titulo acao={<button className="botao botao-principal" onClick={() => setAberto('novo')}>+ Novo</button>}>Links de compra</Titulo>
      <p className="-mt-4 mb-5 text-suave">Guarde onde você compra cada óculos, e quanto pagou. É daqui que sai o “Paguei”.</p>
      <div className="mb-6 flex gap-2 md:max-w-xl">
        <input className="campo bg-cartao!" type="search" placeholder="Buscar" aria-label="Buscar links" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <button className="botao shrink-0" aria-pressed={arquivados} onClick={() => setArquivados(!arquivados)}>{arquivados ? 'Ver ativos' : 'Arquivados'}</button>
      </div>
      <Erro erro={arquivar.error} />
      <Carregar q={q}>{(tudo) => {
        const lista = tudo.filter((l) => Boolean(l.arquivado_em) === arquivados && combina(busca, l.titulo, l.fornecedor, l.produto))
        return lista.length === 0 ? <Vazio>{busca || arquivados ? 'Nenhum link aqui.' : 'Cole aqui o link do primeiro óculos que você comprou.'}</Vazio>
          : <ul className="grid items-start gap-4 md:grid-cols-2">{lista.map((l) => (
            <li key={l.id} className="cartao">
              <div className="flex items-center gap-4">
                {l.produto_id ? <Link to={`/produtos/${l.produto_id}`} aria-label={`Ver ${l.produto}`} className="shrink-0"><Foto path={l.foto} grande /></Link> : <Foto path={null} grande />}
                <div className="min-w-0 flex-1"><b className="line-clamp-3 break-words" title={l.titulo}>{l.titulo}</b>
                  <p className="text-sm text-suave">{[l.fornecedor, l.produto ? `Óculos: ${l.produto}` : null].filter(Boolean).join(' · ')}</p></div>
                {!l.produto_id && <span className="tabular-nums">{reais(l.preco_centavos)}</span>}</div>
              {l.produto_id && <div className="mt-4 border-t border-linha pt-4"><Precos custo={l.preco_centavos} preco={l.venda ?? 0} /></div>}
              {l.observacao && <p className="mt-1 text-sm">{l.observacao}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <a className="botao" href={l.url} target="_blank" rel="noopener noreferrer">Abrir</a>
                {!l.produto_id && !l.arquivado_em && <button className="botao" onClick={() => ir(`/produtos/novo?link=${l.id}`)}>Virar óculos</button>}
                {l.produto_id && <button className="botao" onClick={() => ir(`/produtos/${l.produto_id}`)}>Ver óculos</button>}
                <button className="botao" onClick={() => setAberto(l)}>Editar</button>
                <button className="botao" disabled={arquivar.isPending} onClick={() => arquivar.mutate(l)}>{l.arquivado_em ? 'Reativar' : 'Arquivar'}</button>
              </div>
            </li>))}</ul>
      }}</Carregar>
      {aberto && <LinkForm link={aberto === 'novo' ? undefined : aberto} fechar={() => setAberto(undefined)} />}
    </>
  )
}
