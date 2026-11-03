// =============================================================================
// tempo.js — funções de data/hora (sempre no horário LOCAL do notebook)
// Formatos usados no banco:  data = 'AAAA-MM-DD'   |   data/hora = 'AAAA-MM-DD HH:MM:SS'
// =============================================================================
const dois = (n) => String(n).padStart(2, '0')

export function hoje(d = new Date()) {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}

export function agora(d = new Date()) {
  return `${hoje(d)} ${dois(d.getHours())}:${dois(d.getMinutes())}:${dois(d.getSeconds())}`
}
