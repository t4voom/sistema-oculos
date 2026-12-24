import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { CANAIS, FORMAS, MOTIVOS, STATUS, buscarEstoque, csv, data, decimal, hoje, reais, rpc, type Compra, type Estoque, type Venda } from '../lib'
import { sql } from '../banco'
import { Campo, Carregar, Erro, Opcoes, Titulo, Vazio, useAcao } from '../ui'
import { Numero } from './Inicio'

type Rel = {
  vendas: number; pecas: number; faturamento_centavos: number; custo_centavos: number; taxas_centavos: number; lucro_centavos: number
  perdas: { motivo: string; pecas: number; valor_centavos: number }[]
  recebido: { forma: string; valor_centavos: number }[]
  por_canal: { canal: string; vendas: number; faturamento_centavos: number; lucro_centavos: number }[]
  por_mes: { mes: string; faturamento_centavos: number; lucro_centavos: number }[]
  por_produto: { produto: string; cor: string; pecas: number; faturamento_centavos: number; margem_centavos: number }[]
}

function periodo(tipo: string): [string, string] {
  const [a, m] = hoje().split('-').map(Number)
  const iso = (ano: number, mes: number, dia: number) => new Date(Date.UTC(ano, mes, dia)).toISOString().slice(0, 10)
  if (tipo === 'passado') return [iso(a, m - 2, 1), iso(a, m - 1, 0)]
  if (tipo === 'ano') return [`${a}-01-01`, hoje()]
  return [iso(a, m - 1, 1), hoje()]
}

function Tabela({ titulo, colunas, linhas }: { titulo: string; colunas: string[]; linhas: (string | number)[][] }) {
  return (
    <section>
      <h2 className="mb-2 font-bold">{titulo}</h2>
      <div className="cartao overflow-x-auto p-0"><table className="w-full text-left tabular-nums">
        <thead><tr className="text-sm text-suave">{colunas.map((c, i) => <th key={c} className={`px-3 py-2 font-medium ${i ? 'text-right' : ''}`}>{c}</th>)}</tr></thead>
        <tbody>{linhas.map((l, i) => <tr key={i} className="border-t border-linha">{l.map((c, j) => <td key={j} className={`px-3 py-2 ${j ? 'text-right whitespace-nowrap' : ''}`}>{c}</td>)}</tr>)}</tbody>
      </table></div>
    </section>
  )
}

export function Relatorios() {
  const [tipo, setTipo] = useState('mes')
  const [[de, ate], setDatas] = useState(() => periodo('mes'))
  const valido = Boolean(de && ate && de <= ate)
  const q = useQuery({ queryKey: ['relatorio', de, ate], enabled: valido, queryFn: () => rpc<Rel>('relatorio', { p_inicio: de, p_fim: ate }) })
  const exportar = useAcao(async (oque: 'vendas' | 'compras' | 'estoque' | 'movimentacoes') => {
    if (oque !== 'estoque' && !valido) throw new Error('Escolha um período válido.')
    if (oque === 'vendas') csv('vendas', [
      ['Data', (v: Venda) => data(v.data)], ['Cliente', (v) => v.cliente], ['Itens', (v) => v.descricao], ['Peças', (v) => v.pecas], ['Onde vendeu', (v) => CANAIS[v.canal]], ['Pagamento', (v) => FORMAS[v.forma]],
      ['Total', (v) => decimal(v.total_centavos)], ['Custo', (v) => decimal(v.custo_centavos)], ['Taxa', (v) => decimal(v.taxa_centavos)], ['Lucro', (v) => decimal(v.lucro_centavos)],
      ['Pago', (v) => decimal(v.pago_centavos)], ['Falta receber', (v) => (v.cancelada_em ? '' : decimal(v.saldo_centavos))], ['Vencimento', (v) => data(v.vencimento)],
      ['Situação', (v) => (v.cancelada_em ? 'Cancelada' : 'Concluída')], ['Observação', (v) => v.observacao],
    ], await sql<Venda>('select * from vw_vendas where data between $1 and $2 order by data, criado_em', [de, ate]))
    if (oque === 'compras') csv('compras', [
      ['Data', (c: Compra) => data(c.data)], ['Fornecedor', (c) => c.fornecedor], ['Itens', (c) => c.descricao], ['Peças', (c) => c.pecas], ['Recebidas', (c) => c.recebidas],
      ['Frete', (c) => decimal(c.frete_centavos)], ['Impostos', (c) => decimal(c.impostos_centavos)], ['Total', (c) => decimal(c.total_centavos)], ['Situação', (c) => STATUS[c.status]],
    ], await sql<Compra>('select * from vw_compras where data between $1 and $2 order by data, criado_em', [de, ate]))
    if (oque === 'estoque') csv('estoque', [
      ['Produto', (v: Estoque) => v.produto], ['Marca', (v) => v.marca], ['Cor', (v) => v.cor], ['Quantidade', (v) => v.quantidade], ['Mínimo', (v) => v.estoque_minimo],
      ['Paguei', (v) => decimal(v.custo_centavos)], ['Valor em estoque', (v) => decimal(v.valor_estoque_centavos)], ['Preço', (v) => decimal(v.preco_centavos)], ['Ativo', (v) => (v.ativo ? 'Sim' : 'Não')],
    ], await buscarEstoque())
    if (oque === 'movimentacoes') csv('movimentacoes', [
      ['Data', (m) => data(m.data)], ['Produto', (m) => m.nome], ['Cor', (m) => m.cor], ['Motivo', (m) => MOTIVOS[m.motivo]],
      ['Quantidade', (m) => m.quantidade], ['Valor', (m) => decimal(m.valor_centavos)], ['Observação', (m) => m.observacao],
    ], await sql(`select m.*, v.cor, p.nome from movimentacoes m join variantes v on v.id = m.variante_id
      join produtos p on p.id = v.produto_id where m.data between $1 and $2 order by m.id`, [de, ate]))
  })
  return (
    <div className="space-y-6">
      <Titulo voltar="/mais">Relatórios</Titulo>
      <Opcoes rotulo="Período" opcoes={{ mes: 'Este mês', passado: 'Mês passado', ano: 'Este ano', outro: 'Outro' }} valor={tipo}
        mudar={(t) => { setTipo(t); if (t !== 'outro') setDatas(periodo(t)) }} />
      {tipo === 'outro' && <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="De"><input className="campo" type="date" value={de} onChange={(e) => setDatas([e.target.value, ate])} /></Campo>
        <Campo rotulo="Até"><input className="campo" type="date" value={ate} onChange={(e) => setDatas([de, e.target.value])} /></Campo>
      </div>}
      {!valido ? <Vazio>Escolha uma data inicial anterior à final.</Vazio> : <Carregar q={q}>{(r) => (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero nome="Vendi" valor={reais(r.faturamento_centavos)} extra={`Vendas: ${r.vendas} · Peças: ${r.pecas}`} />
            <Numero nome="Paguei nos óculos" valor={reais(r.custo_centavos)} />
            <Numero nome="Taxas" valor={reais(r.taxas_centavos)} />
            <Numero nome="Lucro" valor={reais(r.lucro_centavos)} extra="Sem descontar perdas" tom={r.lucro_centavos >= 0 ? 'bg-lucro! text-bom' : 'bg-prejuizo! text-ruim'} />
          </div>
          <p className="text-sm text-suave">O fiado conta na data da venda, mesmo antes de receber. Trocas ajustam a venda original.</p>
          {r.por_produto.length > 0 && <Tabela titulo="Por produto" colunas={['Produto', 'Peças', 'Vendido', 'Diferença']}
            linhas={r.por_produto.map((p) => [`${p.produto} ${p.cor}`, p.pecas, reais(p.faturamento_centavos), reais(p.margem_centavos)])} />}
          {r.por_canal.length > 0 && <Tabela titulo="Onde vendi" colunas={['Lugar', 'Vendas', 'Vendido', 'Lucro']}
            linhas={r.por_canal.map((c) => [CANAIS[c.canal], c.vendas, reais(c.faturamento_centavos), reais(c.lucro_centavos)])} />}
          {r.por_mes.length > 1 && <Tabela titulo="Por mês" colunas={['Mês', 'Vendido', 'Lucro']}
            linhas={r.por_mes.map((m) => [m.mes.split('-').reverse().join('/'), reais(m.faturamento_centavos), reais(m.lucro_centavos)])} />}
          {r.recebido.length > 0 && <Tabela titulo="Pagamentos dos clientes (antes das taxas)" colunas={['Forma', 'Valor']} linhas={r.recebido.map((x) => [FORMAS[x.forma], reais(x.valor_centavos)])} />}
          {r.perdas.length > 0 && <Tabela titulo="Perdas (a preço de custo)" colunas={['Motivo', 'Peças', 'Valor']} linhas={r.perdas.map((x) => [MOTIVOS[x.motivo], x.pecas, reais(x.valor_centavos)])} />}
        </>)}</Carregar>}
      <section>
        <h2 className="mb-2 font-bold">Exportar CSV</h2>
        <div className="flex flex-wrap gap-2">
          {([['vendas', 'Vendas'], ['compras', 'Compras'], ['movimentacoes', 'Movimentações'], ['estoque', 'Estoque atual']] as const).map(([k, t]) =>
            <button key={k} className="botao" disabled={exportar.isPending} onClick={() => exportar.mutate(k)}>{t}</button>)}
        </div>
        <Erro erro={exportar.error} />
      </section>
    </div>
  )
}
