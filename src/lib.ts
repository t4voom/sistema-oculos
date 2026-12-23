import { createClient } from '@supabase/supabase-js'
import { QueryClient } from '@tanstack/react-query'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const configurado = Boolean(url && chave)
export const sb = createClient(url || 'http://localhost', chave || 'sem-chave', { auth: { detectSessionInUrl: false } })
export const cache = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } })

// ---- dinheiro e datas
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const reais = (centavos: number | null | undefined) => (centavos == null ? '–' : brl.format(centavos / 100))
export const hoje = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
export const data = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

// ---- textos
export const FORMAS: Record<string, string> = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', fiado: 'Fiado' }
export const MOTIVOS: Record<string, string> = {
  estoque_inicial: 'Estoque inicial', compra: 'Compra', venda: 'Venda', troca: 'Troca', cancelamento: 'Cancelamento',
  defeito: 'Defeito', brinde: 'Brinde', perda: 'Perda', ajuste: 'Ajuste de contagem',
}
export const STATUS: Record<string, string> = {
  a_caminho: 'A caminho', parcial: 'Recebida em parte', recebida: 'Recebida', encerrada: 'Encerrada', cancelada: 'Cancelada',
}

// ---- tipos
export type Estoque = {
  id: string; produto_id: string; produto: string; marca: string | null; cor: string; foto_path: string | null
  estoque_minimo: number; quantidade: number; valor_estoque_centavos: number; custo_medio_centavos: number | null
  preco_centavos: number; uv_confirmado: boolean; polarizado: boolean; estoque_baixo: boolean; ativo: boolean
}
export type Venda = {
  id: string; data: string; cliente: string | null; forma: string; vencimento: string | null; desconto_centavos: number
  observacao: string | null; cancelada_em: string | null; descricao: string | null; pecas: number; total_centavos: number
  custo_centavos: number; taxa_centavos: number; pago_centavos: number; saldo_centavos: number; lucro_centavos: number
}
export type Compra = {
  id: string; data: string; fornecedor: string | null; frete_centavos: number; impostos_centavos: number
  observacao: string | null; descricao: string; pecas: number; recebidas: number; total_centavos: number; status: string
}
export type Link = {
  id: string; produto_id: string | null; titulo: string; url: string; fornecedor: string | null
  preco_centavos: number | null; observacao: string | null; arquivado_em: string | null
}

// ---- banco
type Resposta<T> = PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>
export async function ok<T>(r: Resposta<T>): Promise<T> {
  const { data, error } = await r
  if (error) throw new Error(mensagem(error.message))
  return data as T
}
function mensagem(m: string) {
  if (/failed to fetch|networkerror|load failed/i.test(m)) return 'Sem conexão. Confira a internet e tente de novo.'
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.'
  if (/jwt/i.test(m)) return 'Sua sessão expirou. Saia e entre de novo.'
  return m
}
/** O Supabase devolve no máximo 1000 linhas por vez: busca até acabar. */
export async function todas<T>(pagina: (de: number, ate: number) => Resposta<T[]>): Promise<T[]> {
  const tudo: T[] = []
  for (;;) {
    const parte = await ok(pagina(tudo.length, tudo.length + 999))
    tudo.push(...parte)
    if (parte.length < 1000) return tudo
  }
}
export const rpc = <T = unknown>(nome: string, args?: object) => ok<T>(sb.rpc(nome, args) as Resposta<T>)
export const buscarEstoque = () =>
  todas<Estoque>((a, b) => sb.from('vw_estoque').select('*').order('produto').order('cor').order('id').range(a, b))

// ---- fotos
/** Reduz a foto no próprio celular antes de enviar. */
export async function enviarFoto(arquivo: File): Promise<string> {
  const img = await createImageBitmap(arquivo).catch(() => { throw new Error('Não consegui abrir esta foto. Tente JPG ou PNG.') })
  const escala = Math.min(1, 1200 / Math.max(img.width, img.height))
  const tela = document.createElement('canvas')
  tela.width = Math.round(img.width * escala)
  tela.height = Math.round(img.height * escala)
  const ctx = tela.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, tela.width, tela.height)
  ctx.drawImage(img, 0, 0, tela.width, tela.height)
  const blob = await new Promise<Blob | null>((r) => tela.toBlob(r, 'image/jpeg', 0.82))
  if (!blob) throw new Error('Não consegui preparar esta foto.')
  const { data: s } = await sb.auth.getSession()
  const caminho = `${s.session?.user.id}/${crypto.randomUUID()}.jpg`
  await ok(sb.storage.from('fotos').upload(caminho, blob, { contentType: 'image/jpeg' }))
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
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + texto], { type: 'text/csv;charset=utf-8' }))
  a.download = `${nome}-${hoje()}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
export const decimal = (centavos: number | null) => (centavos == null ? '' : (centavos / 100).toFixed(2).replace('.', ','))
