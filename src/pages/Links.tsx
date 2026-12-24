import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sql } from '../banco'
import { reais, type Link } from '../lib'
import { Campo, Carregar, Dinheiro, Erro, Janela, Titulo, Vazio, combina, useAcao, useEstoque } from '../ui'

export function LinkForm({ link, produtoId, fechar }: { link?: Link; produtoId?: string; fechar: () => void }) {
  const estoque = useEstoque()
  const [f, setF] = useState({
    titulo: link?.titulo ?? '', url: link?.url ?? '', fornecedor: link?.fornecedor ?? '',
    preco: link?.preco_centavos ?? 0, observacao: link?.observacao ?? '', produto_id: link?.produto_id ?? produtoId ?? '',
  })
  const produtos = new Map((estoque.data ?? []).filter((v) => v.ativo || v.produto_id === f.produto_id).map((v) => [v.produto_id, v.produto]))
  const a = useAcao(async () => {
    const url = /^https?:\/\//i.test(f.url.trim()) ? f.url.trim() : `https://${f.url.trim()}`
    try { new URL(url) } catch { throw new Error('Confira o endereço do link.') }
    const v = [f.titulo.trim(), url, f.fornecedor.trim() || null, f.preco || null, f.observacao.trim() || null, f.produto_id || null]
    const colunas = '(titulo, url, fornecedor, preco_centavos, observacao, produto_id)'
    if (link) await sql(`update links set ${colunas} = ($1, $2, $3, $4, $5, $6) where id = $7`, [...v, link.id])
    else await sql(`insert into links ${colunas} values ($1, $2, $3, $4, $5, $6)`, v)
  }, fechar)
  return (
    <Janela titulo={link ? 'Editar link' : 'Novo link'} fechar={fechar}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.mutate() }}>
        <Campo rotulo="Endereço (URL)"><input className="campo" required inputMode="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></Campo>
        <Campo rotulo="Título"><input className="campo" required value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></Campo>
        <Campo rotulo="Fornecedor"><input className="campo" value={f.fornecedor} onChange={(e) => setF({ ...f, fornecedor: e.target.value })} /></Campo>
        <Campo rotulo="Preço visto"><Dinheiro valor={f.preco} mudar={(preco) => setF({ ...f, preco })} /></Campo>
        <Campo rotulo="Produto ligado"><select className="campo" value={f.produto_id} onChange={(e) => setF({ ...f, produto_id: e.target.value })}>
          <option value="">Nenhum ainda</option>{[...produtos].map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></Campo>
        <Campo rotulo="Observação"><textarea className="campo" rows={2} value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} /></Campo>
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
  const [aberto, setAberto] = useState<Link | 'novo'>()
  const q = useQuery({
    queryKey: ['links'],
    queryFn: () => sql<Link & { produto: string | null }>(
      'select l.*, p.nome as produto from links l left join produtos p on p.id = l.produto_id order by l.criado_em desc, l.id'),
  })
  const arquivar = useAcao((l: Link) => sql('update links set arquivado_em = case when arquivado_em is null then now() end where id = $1', [l.id]))
  return (
    <>
      <Titulo voltar="/mais" acao={<button className="botao botao-principal" onClick={() => setAberto('novo')}>Novo link</button>}>Links de recompra</Titulo>
      <p className="-mt-2 mb-4 text-suave">Guarde onde você compra cada óculos, para achar rápido na hora de repor.</p>
      <div className="mb-4 flex gap-2">
        <input className="campo" type="search" placeholder="Buscar" aria-label="Buscar links" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <button className="botao shrink-0" aria-pressed={arquivados} onClick={() => setArquivados(!arquivados)}>{arquivados ? 'Ver ativos' : 'Arquivados'}</button>
      </div>
      <Erro erro={arquivar.error} />
      <Carregar q={q}>{(tudo) => {
        const lista = tudo.filter((l) => Boolean(l.arquivado_em) === arquivados && combina(busca, l.titulo, l.fornecedor, l.produto))
        return lista.length === 0 ? <Vazio>{busca || arquivados ? 'Nenhum link aqui.' : 'Guarde aqui os links de onde você compra ou pretende comprar.'}</Vazio>
          : <ul className="space-y-3">{lista.map((l) => (
            <li key={l.id} className="cartao">
              <div className="flex justify-between gap-3"><b className="min-w-0 break-words">{l.titulo}</b><span className="tabular-nums">{l.preco_centavos != null && reais(l.preco_centavos)}</span></div>
              <p className="text-sm text-suave">{[l.fornecedor, l.produto ? `Produto: ${l.produto}` : null].filter(Boolean).join(' · ')}</p>
              {l.observacao && <p className="mt-1 text-sm">{l.observacao}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <a className="botao" href={l.url} target="_blank" rel="noopener noreferrer">Abrir</a>
                {!l.produto_id && !l.arquivado_em && <button className="botao" onClick={() => ir(`/produtos/novo?link=${l.id}`)}>Virar produto</button>}
                <button className="botao" onClick={() => setAberto(l)}>Editar</button>
                <button className="botao" disabled={arquivar.isPending} onClick={() => arquivar.mutate(l)}>{l.arquivado_em ? 'Reativar' : 'Arquivar'}</button>
              </div>
            </li>))}</ul>
      }}</Carregar>
      {aberto && <LinkForm link={aberto === 'novo' ? undefined : aberto} fechar={() => setAberto(undefined)} />}
    </>
  )
}
