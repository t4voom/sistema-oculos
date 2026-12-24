import { useEffect, useState } from 'react'

declare const __VERSAO__: string
export const VERSAO = __VERSAO__

const sw = import.meta.env.PROD ? navigator.serviceWorker : undefined
const tinhaVersao = Boolean(sw?.controller)
let avisar = () => {}
let nova = false
sw?.addEventListener('message', (e) => { if (e.data === 'versao-nova') (e.source as ServiceWorker | null)?.postMessage('atual') })
sw?.addEventListener('controllerchange', () => { if (tinhaVersao) { nova = true; avisar() } })
sw?.startMessages()
void sw?.register('./sw.js', { scope: './', updateViaCache: 'none' }).then((r) => {
  // Aplicativo na tela inicial fica aberto por dias: procura versão nova sempre que volta à frente.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}) })
}).catch(() => {})

export function AvisoVersao() {
  const [tem, setTem] = useState(nova)
  useEffect(() => { avisar = () => setTem(true); if (nova) setTem(true) }, [])
  if (!tem) return null
  return (
    <div role="status" className="sticky top-2 z-20 mb-4 flex items-center justify-between gap-3 rounded-full bg-[image:var(--heroi)] p-2 pl-5 text-white shadow-lg">
      <span>Há uma versão nova.</span>
      <button className="botao bg-white! text-[#005a9e]" onClick={() => location.reload()}>Atualizar</button>
    </div>
  )
}
