// =============================================================================
// audio.js — sons e voz (TV e telas de Cozinha/Bar)
// Os navegadores só liberam áudio depois de um clique do usuário; por isso as
// telas mostram um botão/aviso "ativar som" que chama criarAudio().
//   criarAudio()     -> cria o contexto de áudio (chamar dentro de um clique)
//   bip(ctx)         -> toca 3 notas (aviso)
//   falar(texto)     -> fala o texto em português (voz do navegador/TV)
// =============================================================================
export function criarAudio() {
  let ctx = null
  try { ctx = new (window.AudioContext || window.webkitAudioContext)() } catch { /* sem áudio */ }
  if ('speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.speak(u)
  }
  return ctx
}

export function bip(ctx) {
  if (!ctx) return Promise.resolve()
  const t = ctx.currentTime
  ;[880, 1175, 1568].forEach((f, i) => {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'sine'
    o.frequency.value = f
    o.connect(g)
    g.connect(ctx.destination)
    g.gain.setValueAtTime(0.0001, t + i * 0.25)
    g.gain.exponentialRampToValueAtTime(0.5, t + i * 0.25 + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.25 + 0.24)
    o.start(t + i * 0.25)
    o.stop(t + i * 0.25 + 0.25)
  })
  return new Promise((r) => setTimeout(r, 800))
}

export function falar(texto) {
  return new Promise((res) => {
    if (!('speechSynthesis' in window)) return res()
    const u = new SpeechSynthesisUtterance(texto)
    u.lang = 'pt-BR'
    u.rate = 0.9
    const v = window.speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith('pt'))
    if (v) u.voice = v
    u.onend = res
    u.onerror = res
    window.speechSynthesis.speak(u)
    setTimeout(res, 8000)
  })
}
