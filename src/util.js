// =============================================================================
// util.js — funções e textos compartilhados por várias telas
//   brl()          formata centavos como R$ 12,50
//   paraCentavos() converte o que o usuário digitou ("12,5" / "12.50") em centavos
//   fmtNumero()    número da comanda com 3 dígitos (7 -> 007)
//   TIPOS / PAGAMENTOS / SETORES : rótulos exibidos na tela (mude os textos aqui)
//   OBS: o setor de bebidas se chama "bar" no banco/servidor, mas aparece como "Bebidas".
//        Para renomear na tela basta mudar SETORES.bar aqui (e ROTULO_SETOR em server/relatorio.js
//        e server/planilhaProdutos.js para os arquivos Excel).
// OBS: todos os valores em dinheiro trafegam em CENTAVOS (número inteiro) para
//      evitar erros de arredondamento.
// =============================================================================
export const brl = (centavos) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function paraCentavos(texto) {
  let s = String(texto).trim()
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.') // 1.234,50
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN
}

export const TIPOS = { reserva: 'Reserva', viagem: 'Viagem', local: 'Consumir no local' }
export const PAGAMENTOS = { debito: 'Débito', credito: 'Crédito', pix: 'Pix', dinheiro: 'Dinheiro' }
export const SETORES = { cozinha: 'Cozinha', bar: 'Bebidas' }

export const fmtNumero = (n) => String(n).padStart(3, '0')

// Hora (HH:MM) a partir de 'AAAA-MM-DD HH:MM:SS'
export const hora = (dataHora) => (dataHora ? dataHora.slice(11, 16) : '')
