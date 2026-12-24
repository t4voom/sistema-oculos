import { expect, test } from 'vitest'
import { TAXAS_PADRAO, comFreteRapido, comPremium, completarTaxas, contaPeca, precoPara } from '../src/calculo'

const { shopee, mercado_livre: ml } = TAXAS_PADRAO
test('lucro por peça em cada plataforma', () => {
  const lucros = (preco: number, custo: number) => [shopee, ml, comPremium(ml), comFreteRapido(ml)].map((f) => contaPeca(f, preco, custo, 0).lucro)
  expect(lucros(2790, 1300)).toEqual([482, 414, 275, -196])
  expect(lucros(3290, 1500)).toEqual([682, 644, 480, 34])
  expect(lucros(4490, 2100)).toEqual([1042, 1076, 852, 466])
  expect(contaPeca(shopee, 2790, 1300, 100)).toEqual({ bp: 2000, comissao: 558, fixo: 450, recebe: 1782, lucro: 382 })
})
test('frete rápido não muda abaixo de R$ 19 nem a partir de R$ 79', () => {
  for (const p of [1899, 7900, 25000]) expect(contaPeca(comFreteRapido(ml), p, 500, 0)).toEqual(contaPeca(ml, p, 500, 0))
})
test('preço sugerido é o menor que atinge o lucro', () => {
  for (const f of [shopee, ml, comPremium(ml)]) for (const [custo, meta] of [[1300, 500], [1300, 0], [5000, 2000], [100, 0]]) {
    const p = precoPara(f, custo, 0, meta)!
    expect(contaPeca(f, p, custo, 0).lucro).toBeGreaterThanOrEqual(meta)
    expect(contaPeca(f, p - 1, custo, 0).lucro).toBeLessThan(meta)
  }
})
test('taxa antiga do Mercado Livre, sem envio, é completada; a editada é respeitada', () => {
  expect(completarTaxas(null)).toEqual(TAXAS_PADRAO)
  expect(completarTaxas({ mercado_livre: [{ ate: null, bp: 1200, fixo: 0 }] }).mercado_livre[1]).toEqual({ ate: 4899, bp: 1200, fixo: 685 })
  const minha = [{ ate: null, bp: 1400, fixo: 700 }]
  expect(completarTaxas({ mercado_livre: minha }).mercado_livre).toEqual(minha)
})
