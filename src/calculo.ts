import type { Faixa } from './lib'

// Shopee: tabela divulgada para outubro de 2026, com frete grátis. Mercado Livre: anúncio Clássico e o envio de até 300 g
// pago pelo vendedor com reputação verde, tabela de agosto de 2026. Editáveis em Ajustes.
export const TAXAS_PADRAO: Record<string, Faixa[]> = {
  shopee: [{ ate: 7999, bp: 2000, fixo: 450 }, { ate: 9999, bp: 1400, fixo: 1600 }, { ate: 19999, bp: 1400, fixo: 2000 }, { ate: null, bp: 1400, fixo: 2600 }],
  mercado_livre: ([[1899, 565], [4899, 685], [7899, 815], [9999, 1295], [11999, 1495], [14999, 1695], [19999, 1905], [null, 2165]] as const)
    .map(([ate, fixo]) => ({ ate, bp: 1400, fixo })),
}
/** Quem salvou as taxas antes de o envio entrar na conta tem uma faixa só, sem valor fixo: passa a usar a tabela. */
export function completarTaxas(salvas?: Record<string, Faixa[]> | null) {
  const t = { ...TAXAS_PADRAO, ...salvas }
  const [f, ...resto] = t.mercado_livre
  if (resto.length === 0 && f.fixo === 0) t.mercado_livre = TAXAS_PADRAO.mercado_livre.map((x) => ({ ...x, bp: f.bp }))
  return t
}

const faixaDe = (faixas: Faixa[], preco: number) => faixas.find((x) => x.ate === null || Math.round(preco) <= x.ate) ?? faixas[faixas.length - 1]

/** Taxa estimada: a faixa depende do preço de cada peça já com o desconto. */
export function taxaCanal(faixas: Faixa[], itens: { quantidade: number; preco: number }[], desconto: number) {
  const bruto = itens.reduce((s, i) => s + i.quantidade * i.preco, 0)
  if (bruto <= desconto) return 0
  return itens.reduce((s, i) => {
    const preco = i.preco * (1 - desconto / bruto)
    const f = faixaDe(faixas, preco)
    return s + i.quantidade * Math.min(Math.round(preco), Math.round((preco * f.bp) / 10000) + f.fixo)
  }, 0)
}

export const PREMIUM_BP = 500 // o Premium cobra 5 pontos a mais que o Clássico
export const comPremium = (faixas: Faixa[]) => faixas.map((f) => ({ ...f, bp: f.bp + PREMIUM_BP }))
/** Frete grátis rápido: de R$ 19 a R$ 78,99, o envio passa a custar o mesmo da faixa que começa em R$ 79. */
export function comFreteRapido(faixas: Faixa[]) {
  const cheio = faixaDe(faixas, 7900).fixo
  return faixas.map((f) => (f.ate !== null && f.ate > 1899 && f.ate < 7900 ? { ...f, fixo: Math.max(f.fixo, cheio) } : f))
}

/** Conta de uma peça vendida por `preco`. */
export function contaPeca(faixas: Faixa[], preco: number, custo: number, gastos: number) {
  const f = faixaDe(faixas, preco)
  const taxa = taxaCanal(faixas, [{ quantidade: 1, preco }], 0)
  const comissao = Math.min(taxa, Math.round((preco * f.bp) / 10000))
  return { bp: f.bp, comissao, fixo: taxa - comissao, recebe: preco - taxa, lucro: preco - taxa - custo - gastos }
}
/** Menor preço que deixa pelo menos `meta` de lucro. As faixas dão saltos, então testa centavo a centavo. */
export function precoPara(faixas: Faixa[], custo: number, gastos: number, meta: number) {
  const inicio = custo + gastos + meta
  for (let p = Math.max(1, inicio); p <= inicio * 3 + 20000; p++) if (contaPeca(faixas, p, custo, gastos).lucro >= meta) return p
  return null
}
