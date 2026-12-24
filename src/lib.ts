import { QueryClient } from '@tanstack/react-query'
import { sql } from './banco'

export const cache = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: false, networkMode: 'always' }, mutations: { networkMode: 'always' } } })

// ---- dinheiro e datas
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const reais = (centavos: number | null | undefined) => (centavos == null ? '–' : brl.format(centavos / 100))
export const hoje = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
export const data = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

// ---- textos
export const FORMAS: Record<string, string> = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', fiado: 'Fiado', plataforma: 'Pela plataforma' }
export const CANAIS: Record<string, string> = { direto: 'Direto', shopee: 'Shopee', mercado_livre: 'M. Livre' }
export const MOTIVOS: Record<string, string> = {
  estoque_inicial: 'Estoque inicial', compra: 'Compra', venda: 'Venda', troca: 'Troca', cancelamento: 'Cancelamento',
  defeito: 'Defeito', brinde: 'Brinde', perda: 'Perda', ajuste: 'Ajuste de contagem', correcao_custo: 'Correção de custo',
}
export const STATUS: Record<string, string> = {
  a_caminho: 'A caminho', parcial: 'Recebida em parte', recebida: 'Recebida', encerrada: 'Encerrada', cancelada: 'Cancelada',
}

// ---- tipos
export type Estoque = {
  id: string; produto_id: string; produto: string; marca: string | null; cor: string; foto_path: string | null
  estoque_minimo: number; quantidade: number; valor_estoque_centavos: number; custo_medio_centavos: number | null
  preco_centavos: number; uv_confirmado: boolean; polarizado: boolean; estoque_baixo: boolean; ativo: boolean
  custo_centavos: number | null // quanto foi pago por peça
}
export type Venda = {
  id: string; data: string; cliente: string | null; forma: string; vencimento: string | null; desconto_centavos: number
  observacao: string | null; cancelada_em: string | null; descricao: string | null; pecas: number; total_centavos: number
  custo_centavos: number; taxa_centavos: number; pago_centavos: number; saldo_centavos: number; lucro_centavos: number; canal: string
}
export type Compra = {
  id: string; data: string; fornecedor: string | null; frete_centavos: number; impostos_centavos: number
  observacao: string | null; descricao: string; pecas: number; recebidas: number; total_centavos: number; status: string
}
export type Link = {
  id: string; produto_id: string | null; titulo: string; url: string; fornecedor: string | null
  preco_centavos: number | null; observacao: string | null; arquivado_em: string | null
}

// ---- taxas das plataformas
/** Faixa por preço da peça: vale até `ate` (nulo = sem limite). bp = centésimos de por cento. */
export type Faixa = { ate: number | null; bp: number; fixo: number }
export type Config = { taxa_cartao_bp: number; taxas_canais: Record<string, Faixa[]>; ultimo_backup_em: string | null }
// Shopee: tabela divulgada para outubro de 2026. Mercado Livre: anúncio Clássico, sem o envio. Editáveis em Ajustes.
export const TAXAS_PADRAO: Record<string, Faixa[]> = {
  shopee: [{ ate: 7999, bp: 2000, fixo: 450 }, { ate: 9999, bp: 1400, fixo: 1600 }, { ate: 19999, bp: 1400, fixo: 2000 }, { ate: null, bp: 1400, fixo: 2600 }],
  mercado_livre: [{ ate: null, bp: 1400, fixo: 0 }],
}
export const buscarConfig = async (): Promise<Config> => {
  const [c] = await sql<Config>('select taxa_cartao_bp, taxas_canais, ultimo_backup_em from configuracoes')
  return { taxa_cartao_bp: c?.taxa_cartao_bp ?? 0, taxas_canais: { ...TAXAS_PADRAO, ...c?.taxas_canais }, ultimo_backup_em: c?.ultimo_backup_em ?? null }
}
export const salvarConfig = (coluna: keyof Config, valor: unknown) =>
  sql(`insert into configuracoes (${coluna}) values ($1) on conflict (user_id) do update set ${coluna} = excluded.${coluna}`, [valor])
/** Taxa estimada: a faixa depende do preço de cada peça já com o desconto. */
export function taxaCanal(faixas: Faixa[], itens: { quantidade: number; preco: number }[], desconto: number) {
  const bruto = itens.reduce((s, i) => s + i.quantidade * i.preco, 0)
  if (bruto <= desconto) return 0
  return itens.reduce((s, i) => {
    const preco = i.preco * (1 - desconto / bruto)
    const f = faixas.find((x) => x.ate === null || Math.round(preco) <= x.ate) ?? faixas[faixas.length - 1]
    return s + i.quantidade * Math.min(Math.round(preco), Math.round((preco * f.bp) / 10000) + f.fixo)
  }, 0)
}

// ---- banco
/** Chama uma função do banco com parâmetros nomeados. */
export async function rpc<T = unknown>(nome: string, args: Record<string, unknown> = {}): Promise<T> {
  const nomes = Object.keys(args)
  const [r] = await sql<{ r: T }>(`select ${nome}(${nomes.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, nomes.map((n) => args[n]))
  return r.r
}
export const buscarEstoque = () => sql<Estoque>('select * from vw_estoque order by produto, cor, id')

// ---- fotos
/** Reduz a foto e guarda no banco do aparelho. */
export async function enviarFoto(arquivo: File): Promise<string> {
  const img = await createImageBitmap(arquivo).catch(() => { throw new Error('Não consegui abrir esta foto. Tente JPG ou PNG.') })
  const escala = Math.min(1, 800 / Math.max(img.width, img.height))
  const tela = document.createElement('canvas')
  tela.width = Math.round(img.width * escala)
  tela.height = Math.round(img.height * escala)
  const ctx = tela.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, tela.width, tela.height)
  ctx.drawImage(img, 0, 0, tela.width, tela.height)
  const caminho = crypto.randomUUID()
  await sql('insert into fotos (path, dados) values ($1, $2)', [caminho, tela.toDataURL('image/jpeg', 0.8)])
  return caminho
}

// ---- CSV (abre direto no Excel em português)
export function csv(nome: string, colunas: [string, (l: any) => string | number | null | undefined][], linhas: unknown[]) {
  const celula = (v: string | number | null | undefined) => {
    let t = v == null ? '' : String(v)
    // Texto que começa com estes sinais viraria fórmula na planilha.
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t) && !/^-?\d+(,\d+)?$/.test(t)) t = `'${t}`
    return /[;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
  }
  const texto = [colunas.map((c) => c[0]), ...linhas.map((l) => colunas.map((c) => c[1](l)))]
    .map((l) => l.map(celula).join(';')).join('\r\n')
  baixar(`${nome}-${hoje()}.csv`, '\ufeff' + texto, 'text/csv;charset=utf-8')
}
export function baixar(nome: string, conteudo: string, tipo: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
export const decimal = (centavos: number | null) => (centavos == null ? '' : (centavos / 100).toFixed(2).replace('.', ','))
