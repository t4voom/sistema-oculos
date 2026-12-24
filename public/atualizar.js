// Roda no service worker quando uma versão nova assume. Telas atuais respondem e mostram o botão
// "Atualizar"; as da versão antiga, que não sabem responder, são recarregadas.
const responderam = new Set()
self.addEventListener('message', (e) => { if (e.data === 'atual' && e.source) responderam.add(e.source.id) })
self.addEventListener('activate', () => {
  setTimeout(async () => {
    const telas = await self.clients.matchAll({ type: 'window' })
    telas.forEach((t) => t.postMessage('versao-nova'))
    setTimeout(() => telas.forEach((t) => { if (!responderam.has(t.id)) t.navigate(t.url).catch(() => {}) }), 1500)
  }, 500)
})
