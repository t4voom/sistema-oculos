import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, beforeAll, beforeEach, expect, test } from 'vitest'

const EU = '00000000-0000-0000-0000-000000000001'
const OUTRO = '00000000-0000-0000-0000-000000000002'
let db: PGlite

beforeAll(async () => {
  db = new PGlite()
  for (const f of readdirSync('banco').sort()) await db.exec(readFileSync(`banco/${f}`, 'utf8'))
  await db.exec(`insert into auth.users values ('${EU}'), ('${OUTRO}')`)
}, 60_000)
beforeEach(async () => { await db.exec('begin'); await entrar(EU) })
afterEach(async () => { await db.exec('rollback') })

const entrar = async (id: string | null) => {
  await db.exec(`set local role ${id ? 'authenticated' : 'anon'}; set local "request.jwt.claim.sub" = '${id ?? ''}'`)
}
const um = async <T = any>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0]
/** Roda esperando erro, sem perder a transação do teste. */
const falha = async (f: () => Promise<unknown>, msg: RegExp) => {
  await db.exec('savepoint s')
  await expect(f()).rejects.toThrow(msg)
  await db.exec('rollback to s')
}
const uuid = () => crypto.randomUUID()

async function variante({ uv = true, cor = 'Preto' } = {}) {
  const p = uuid(), v = uuid()
  await db.query('insert into produtos (id, nome, preco_centavos, uv_confirmado) values ($1, $2, 10000, $3)', [p, 'Aviador', uv])
  await db.query('insert into variantes (id, produto_id, cor) values ($1, $2, $3)', [v, p, cor])
  return v
}
const entrada = (v: string, q: number, custo: number) =>
  db.query(`select movimentar_estoque($1, $2, 'estoque_inicial', $3)`, [v, q, custo])
const estoque = async (v: string) => {
  const r = await um('select quantidade q, valor_estoque_centavos::int valor from variantes where id = $1', [v])
  return [r.q, r.valor]
}
const vender = async (itens: [string, number, number][], o: Record<string, unknown> = {}) => {
  const id = (o.id as string) ?? uuid()
  await db.query(`select registrar_venda(p_id => $1, p_itens => $2, p_forma => $3, p_cliente => $4, p_desconto => $5,
     p_entrada => $6, p_entrada_forma => $7, p_ciente_uv => $8, p_data => $9)`,
    [id, JSON.stringify(itens.map(([variante_id, quantidade, preco_centavos]) => ({ variante_id, quantidade, preco_centavos }))),
     o.forma ?? 'pix', o.cliente ?? null, o.desconto ?? 0, o.entrada ?? 0, o.entrada_forma ?? null, o.ciente ?? false, o.data ?? null])
  return id
}
const venda = (id: string) => um(`select total_centavos::int total, custo_centavos::int custo, taxa_centavos::int taxa,
   pago_centavos::int pago, saldo_centavos::int saldo, lucro_centavos::int lucro, cancelada_em from vw_vendas where id = $1`, [id])
const itens = async (id: string) =>
  (await db.query<any>('select * from venda_itens where venda_id = $1 order by total_centavos desc', [id])).rows
const trocar = (item: string, q: number, nova: string, preco: number, forma: string, defeito = false, id = uuid()) =>
  db.query('select registrar_troca($1, $2, $3, $4, $5, $6, $7)', [id, item, q, nova, preco, forma, defeito])
const comprar = async (lista: [string, number, number][], frete = 0, impostos = 0) => {
  const id = uuid()
  await db.query('select registrar_compra(p_id => $1, p_itens => $2, p_frete => $3, p_impostos => $4)', [id,
    JSON.stringify(lista.map(([variante_id, quantidade, custo_centavos]) => ({ variante_id, quantidade, custo_centavos }))), frete, impostos])
  return id
}

test('custo médio ponderado e custo gravado na venda', async () => {
  const v = await variante()
  await entrada(v, 10, 1000); await entrada(v, 10, 2000)
  const id = await vender([[v, 2, 10000]])
  expect(await venda(id)).toMatchObject({ total: 20000, custo: 3000, lucro: 17000, pago: 20000, saldo: 0 })
  await entrada(v, 100, 9000)
  expect((await venda(id)).custo).toBe(3000)
})

test('arredondamento não perde centavos: vender tudo zera o valor', async () => {
  const v = await variante()
  await entrada(v, 1, 1000); await entrada(v, 2, 500 - 1)
  let custo = 0
  for (let i = 0; i < 3; i++) custo += (await venda(await vender([[v, 1, 100]]))).custo
  expect(custo).toBe(1998)
  expect(await estoque(v)).toEqual([0, 0])
})

test('compra: rateio soma exatamente frete + impostos e só entra ao receber', async () => {
  const [a, b, c] = [await variante(), await variante(), await variante()]
  const id = await comprar([[a, 3, 1000], [b, 3, 1000], [c, 3, 1000]], 700, 301)
  const linhas = (await db.query<any>('select id, variante_id, rateio_centavos::int r from compra_itens where compra_id = $1', [id])).rows
  expect(linhas.reduce((s, l) => s + l.r, 0)).toBe(1001)
  expect(await estoque(a)).toEqual([0, 0])
  const la = linhas.find((l) => l.variante_id === a)
  const receber = (q: number) => db.query('select receber_compra($1, $2)', [id, JSON.stringify([{ item_id: la.id, quantidade: q }])])
  await receber(1)
  expect((await um('select status from vw_compras where id = $1', [id])).status).toBe('parcial')
  await falha(() => receber(3), /Faltam receber 2/)
  await receber(2)
  expect(await estoque(a)).toEqual([3, 3000 + la.r])
  await db.query('select encerrar_compra($1)', [id])
  expect((await um('select status from vw_compras where id = $1', [id])).status).toBe('encerrada')
  await falha(() => receber(1), /encerrada/)
})

test('rateio por quantidade quando os itens custaram zero', async () => {
  const [a, b] = [await variante(), await variante()]
  const id = await comprar([[a, 1, 0], [b, 3, 0]], 400)
  const r = (await db.query<any>('select rateio_centavos::int r from compra_itens where compra_id = $1 order by 1', [id])).rows
  expect(r.map((x) => x.r)).toEqual([100, 300])
})

test('não vende sem estoque e nada fica gravado pela metade', async () => {
  const [a, b] = [await variante(), await variante()]
  await entrada(a, 5, 1000); await entrada(b, 1, 1000)
  await falha(() => vender([[a, 2, 100], [b, 2, 100]]), /Estoque insuficiente/)
  expect(await estoque(a)).toEqual([5, 5000])
  await falha(() => db.query(`select movimentar_estoque($1, -6, 'perda')`, [a]), /Estoque insuficiente/)
})

test('desconto dividido entre os itens e taxa do cartão', async () => {
  const [a, b] = [await variante(), await variante()]
  await entrada(a, 1, 1000); await entrada(b, 1, 1000)
  await db.exec('insert into configuracoes (taxa_cartao_bp) values (399)')
  const id = await vender([[a, 1, 10000], [b, 1, 5000]], { desconto: 1000, forma: 'cartao' })
  expect((await itens(id)).map((i) => Number(i.total_centavos))).toEqual([9333, 4667])
  expect(await venda(id)).toMatchObject({ total: 14000, taxa: 559, lucro: 14000 - 2000 - 559 })
  await falha(() => vender([[a, 1, 100]], { desconto: 101 }), /desconto/)
})

test('toque duplo não duplica a venda', async () => {
  const v = await variante(); await entrada(v, 5, 1000)
  const id = uuid()
  await vender([[v, 1, 100]], { id }); await vender([[v, 1, 100]], { id })
  expect(await estoque(v)).toEqual([4, 4000])
})

test('cancelar devolve ao estoque pelo custo original', async () => {
  const v = await variante(); await entrada(v, 2, 1000)
  const id = await vender([[v, 1, 9000]])
  await entrada(v, 1, 5000)
  await db.query('select cancelar_venda($1)', [id])
  expect(await estoque(v)).toEqual([3, 7000])
  await falha(() => db.query('select cancelar_venda($1)', [id]), /já foi cancelada/)
  expect((await um(`select relatorio(hoje_sp(), hoje_sp()) r`)).r).toMatchObject({ vendas: 0, faturamento_centavos: 0 })
})

test('fiado: exige cliente, aceita entrada e pagamentos até o saldo', async () => {
  const v = await variante(); await entrada(v, 5, 1000)
  await falha(() => vender([[v, 1, 10000]], { forma: 'fiado' }), /nome do cliente/)
  const id = await vender([[v, 1, 10000]], { forma: 'fiado', cliente: 'Ana', entrada: 3000, entrada_forma: 'pix' })
  expect((await venda(id)).saldo).toBe(7000)
  expect((await um('select resumo_inicio() r')).r.a_receber_centavos).toBe(7000)
  await falha(() => db.query(`select receber_fiado($1, 7001, 'pix')`, [id]), /maior que o saldo/)
  await db.query(`select receber_fiado($1, 7000, 'dinheiro')`, [id])
  expect((await venda(id)).saldo).toBe(0)
})

test('troca por produto mais caro cobra a diferença', async () => {
  const [a, b] = [await variante(), await variante()]
  await entrada(a, 2, 1000); await entrada(b, 1, 3000)
  const id = await vender([[a, 2, 10000]])
  const troca = uuid()
  const [item] = await itens(id)
  await trocar(item.id, 1, b, 15000, 'pix', false, troca)
  await trocar(item.id, 1, b, 15000, 'pix', false, troca) // toque duplo
  expect(await venda(id)).toMatchObject({ total: 25000, custo: 4000, pago: 25000, saldo: 0 })
  expect(await estoque(a)).toEqual([1, 1000])
  expect(await estoque(b)).toEqual([0, 0])
})

test('troca por produto mais barato devolve dinheiro; no fiado abate o saldo', async () => {
  const [a, b] = [await variante(), await variante()]
  await entrada(a, 2, 1000); await entrada(b, 2, 500)
  const pix = await vender([[a, 1, 10000]])
  await trocar((await itens(pix))[0].id, 1, b, 6000, 'dinheiro')
  expect(await venda(pix)).toMatchObject({ total: 6000, pago: 6000, saldo: 0 })
  const fiado = await vender([[a, 1, 10000]], { forma: 'fiado', cliente: 'Ana', entrada: 2000, entrada_forma: 'pix' })
  await trocar((await itens(fiado))[0].id, 1, b, 6000, 'fiado')
  expect(await venda(fiado)).toMatchObject({ total: 6000, pago: 2000, saldo: 4000 })
})

test('troca com defeito vira perda e não volta ao estoque', async () => {
  const v = await variante(); await entrada(v, 3, 1000)
  const id = await vender([[v, 1, 10000]])
  await trocar((await itens(id))[0].id, 1, v, 10000, 'pix', true)
  expect(await estoque(v)).toEqual([1, 1000])
  const r = (await um('select relatorio(hoje_sp(), hoje_sp()) r')).r
  expect(r.lucro_centavos).toBe(9000)
  expect(r.perdas).toEqual([{ motivo: 'defeito', pecas: 1, valor_centavos: 1000 }])
  await db.query('select cancelar_venda($1)', [id])
  expect(await estoque(v)).toEqual([2, 2000])
})

test('UV não confirmado exige ciência na venda e na troca', async () => {
  const [sem, com] = [await variante({ uv: false }), await variante()]
  await entrada(sem, 2, 1000); await entrada(com, 1, 1000)
  await falha(() => vender([[sem, 1, 100]]), /proteção UV/)
  await vender([[sem, 1, 100]], { ciente: true })
  const [item] = await itens(await vender([[com, 1, 100]]))
  await falha(() => trocar(item.id, 1, sem, 100, 'pix'), /proteção UV/)
})

test('soma das movimentações sempre bate com o estoque', async () => {
  const [a, b] = [await variante(), await variante()]
  await entrada(a, 7, 1333); await entrada(b, 3, 777)
  const id = await vender([[a, 2, 9000], [b, 1, 8000]], { desconto: 333 })
  await trocar((await itens(id))[0].id, 1, b, 9000, 'pix', true)
  await db.query(`select movimentar_estoque($1, -1, 'brinde')`, [a])
  await db.query('select cancelar_venda($1)', [id])
  const r = (await db.query<any>(`select v.quantidade = sum(m.quantidade) and v.valor_estoque_centavos = sum(m.valor_centavos) ok
    from variantes v join movimentacoes m on m.variante_id = v.id group by v.id`)).rows
  expect(r).toEqual([{ ok: true }, { ok: true }])
})

test('venda na Shopee desconta a taxa da plataforma e não a do cartão', async () => {
  const v = await variante(); await entrada(v, 3, 1500)
  await db.exec('insert into configuracoes (taxa_cartao_bp) values (399)')
  const canal = (forma: string, c: string, taxa: number) => um(`select registrar_venda(p_id => gen_random_uuid(), p_itens => $1, p_forma => $2,
    p_canal => $3, p_taxa_canal => $4) id`, [JSON.stringify([{ variante_id: v, quantidade: 1, preco_centavos: 7990 }]), forma, c, taxa])
  expect(await venda((await canal('plataforma', 'shopee', 2048)).id)).toMatchObject({ taxa: 2048, lucro: 4442, saldo: 0 })
  await falha(() => canal('pix', 'shopee', 0), /combine/)
  await falha(() => canal('plataforma', 'direto', 0), /combine/)
  await falha(() => canal('plataforma', 'shopee', 7991), /maior que a venda/)
  expect((await um('select relatorio(hoje_sp(), hoje_sp()) r')).r.por_canal)
    .toEqual([{ canal: 'shopee', vendas: 1, faturamento_centavos: 7990, lucro_centavos: 4442 }])
})

test('custo continua conhecido quando o estoque zera', async () => {
  const v = await variante(); await entrada(v, 1, 1500)
  await vender([[v, 1, 9000]])
  expect((await um('select custo_centavos::int c, custo_medio_centavos m from vw_estoque where id = $1', [v]))).toEqual({ c: 1500, m: null })
})

test('corrigir custo muda o estoque, não as vendas feitas', async () => {
  const v = await variante(); await entrada(v, 4, 1500)
  const id = await vender([[v, 1, 9000]])
  await db.query('select corrigir_custo($1, 1000)', [v])
  expect(await estoque(v)).toEqual([3, 3000])
  expect((await venda(id)).custo).toBe(1500)
  const m = await um('select sum(quantidade)::int q, sum(valor_centavos)::int v from movimentacoes where variante_id = $1', [v])
  expect(m).toEqual({ q: 3, v: 3000 })
  await falha(() => db.query('select corrigir_custo($1, -1)', [v]), /quanto você pagou/)
  await entrar(OUTRO)
  await falha(() => db.query('select corrigir_custo($1, 1)', [v]), /não encontrado/)
})

test('preço do link vira o custo de todas as cores, sem mudar vendas feitas', async () => {
  const v = await variante(); await entrada(v, 3, 2000)
  const produto = (await um('select produto_id p from variantes where id = $1', [v])).p
  const outra = (await um(`insert into variantes (produto_id, cor) values ($1, 'Azul') returning id`, [produto])).id
  const id = await vender([[v, 1, 9000]])
  const link = (await um(`insert into links (titulo, url, preco_centavos, produto_id) values ('x', 'https://x.co', 1300, $1) returning id`, [produto])).id
  const aplicar = () => db.query('select usar_preco_do_link($1)', [link])
  await aplicar(); await aplicar()
  expect(await estoque(v)).toEqual([2, 2600])
  expect((await um('select custo_centavos::int c from vw_estoque where id = $1', [outra])).c).toBe(1300)
  expect((await venda(id)).custo).toBe(2000)
  expect((await um('select sum(valor_centavos)::int s from movimentacoes where variante_id = $1', [v])).s).toBe(2600)
  await db.query('update links set preco_centavos = 9999, arquivado_em = now() where id = $1', [link]); await aplicar()
  expect(await estoque(v)).toEqual([2, 2600])
  await entrar(OUTRO)
  await falha(aplicar, /não encontrado/)
})

test('rastreio da compra: só o dono muda, e só etapas válidas', async () => {
  const v = await variante(); const id = await comprar([[v, 2, 1300]], 200)
  expect((await um('select etapa from compras where id = $1', [id])).etapa).toBe('comprado')
  await db.query(`update compras set etapa = 'enviado', rastreio = 'LB1CN' where id = $1`, [id])
  await falha(() => db.query(`update compras set etapa = 'lua' where id = $1`, [id]), /etapa/)
  await entrar(OUTRO)
  expect((await db.query(`update compras set etapa = 'entrega' where id = $1`, [id])).affectedRows).toBe(0)
})

test('data no futuro é recusada', async () => {
  const v = await variante(); await entrada(v, 1, 1)
  await falha(() => vender([[v, 1, 100]], { data: '2999-01-01' }), /futuro/)
})

test('segurança: estoque e vendas não mudam por fora das funções', async () => {
  const v = await variante(); await entrada(v, 1, 1000)
  const id = await vender([[v, 1, 100]])
  for (const sql of [
    `update variantes set quantidade = 99`, `insert into movimentacoes (user_id) values ('${EU}')`,
    `update vendas set cliente = 'x'`, `delete from vendas where id = '${id}'`, `delete from produtos`,
    `select _mover('${EU}', '${v}', 5, 5, 'ajuste')`, `select _pagar('${EU}', '${id}', 5, 'pix', hoje_sp())`,
  ]) await falha(() => db.query(sql), /permission denied/)
})

test('segurança: outra conta não vê nem mexe nos meus dados', async () => {
  const v = await variante(); await entrada(v, 2, 1000)
  const id = await vender([[v, 1, 100]], { forma: 'fiado', cliente: 'Ana' })
  const [item] = await itens(id)
  const produto = (await um('select produto_id from variantes where id = $1', [v])).produto_id
  await db.query(`insert into storage.objects (bucket_id, name) values ('fotos', '${EU}/a.jpg')`)
  await entrar(OUTRO)
  for (const t of ['produtos', 'variantes', 'vendas', 'venda_itens', 'movimentacoes', 'vw_estoque', 'vw_vendas', 'storage.objects'])
    expect((await um(`select count(*)::int n from ${t}`)).n, t).toBe(0)
  await falha(() => vender([[v, 1, 100]]), /não encontrado/)
  await falha(() => db.query('select cancelar_venda($1)', [id]), /não encontrada/)
  await falha(() => db.query(`select receber_fiado($1, 1, 'pix')`, [id]), /não encontrada/)
  await falha(() => trocar(item.id, 1, v, 1, 'pix'), /não encontrada/)
  await falha(() => db.query('insert into variantes (produto_id, cor) values ($1, $2)', [produto, 'x']), /row-level security/)
  await falha(() => db.query(`insert into storage.objects (bucket_id, name) values ('fotos', '${EU}/b.jpg')`), /row-level security/)
  await entrar(null)
  await falha(() => db.query('select * from produtos'), /permission denied/)
  await falha(() => db.query('select resumo_inicio()'), /permission denied/)
})

test('atualizar da versão anterior preserva os dados', async () => {
  const d = new PGlite()
  for (const f of ['000_local', '001_inicial']) await d.exec(readFileSync(`banco/${f}.sql`, 'utf8'))
  const p = uuid(), v = uuid(), id = uuid()
  await d.exec(`insert into auth.users values ('${EU}'); set "request.jwt.claim.sub" = '${EU}';
    insert into produtos (id, nome) values ('${p}', 'Antigo'); insert into variantes (id, produto_id, cor) values ('${v}', '${p}', 'Preto');
    select movimentar_estoque('${v}', 1, 'estoque_inicial', 1234);
    select registrar_venda('${id}', '[{"variante_id":"${v}","quantidade":1,"preco_centavos":5000}]', 'pix', p_ciente_uv => true)`)
  const q = uuid(), w = uuid()
  await d.exec(`insert into produtos (id, nome) values ('${q}', 'Com link'); insert into variantes (id, produto_id, cor) values ('${w}', '${q}', 'Azul');
    select movimentar_estoque('${w}', 2, 'estoque_inicial', 5000);
    insert into links (titulo, url, preco_centavos, produto_id) values ('l', 'https://x.co', 1300, '${q}')`)
  for (const f of ['002_canais_e_custos', '003_custo_do_link', '004_rastreio']) await d.exec(readFileSync(`banco/${f}.sql`, 'utf8'))
  expect((await d.query('select valor_estoque_centavos::int v from variantes where id = $1', [w])).rows).toEqual([{ v: 2600 }])
  expect((await d.query('select canal, lucro_centavos::int l from vw_vendas')).rows).toEqual([{ canal: 'direto', l: 3766 }])
  expect((await d.query('select custo_centavos::int c from vw_estoque where id = $1', [v])).rows).toEqual([{ c: 1234 }])
  await d.query('select cancelar_venda($1)', [id])
  expect((await d.query('select quantidade q from variantes where id = $1', [v])).rows).toEqual([{ q: 1 }])
})
