// =============================================================================
// planilhaProdutos.js — EDIÇÃO DE PRODUTOS EM MASSA PELO EXCEL
// -----------------------------------------------------------------------------
//   gerarPlanilhaProdutos(produtos) -> .xlsx com a lista atual (botão "Baixar planilha")
//   lerPlanilhaProdutos(buffer)     -> lê o .xlsx enviado (botão "Importar planilha")
//
// Formato da planilha (1ª aba, linha 1 = títulos):
//   Coluna A: Produto | Coluna B: Preço (R$) | Coluna C: Setor (Cozinha ou Bebidas)
// A regra de "o que fazer com cada linha" (criar/atualizar/desativar) está em
// servicos.js -> importarProdutos().
// ONDE MEXER: nova coluna na planilha (ex.: "Categoria") -> aqui e em servicos.js.
// =============================================================================
import ExcelJS from 'exceljs'
import { ErroNegocio, interpretarPreco, interpretarSetor } from './servicos.js'

const ROTULO_SETOR = { cozinha: 'Cozinha', bar: 'Bebidas' }

export async function gerarPlanilhaProdutos(produtos) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Produtos')
  ws.columns = [
    { header: 'Produto', width: 40 },
    { header: 'Preço (R$)', width: 14 },
    { header: 'Setor', width: 14 },
  ]
  const cab = ws.getRow(1)
  cab.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } }
  cab.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } }
  })
  produtos.forEach((p) => ws.addRow([p.nome, p.preco_centavos / 100, ROTULO_SETOR[p.setor]]))
  ws.getColumn(2).numFmt = '#,##0.00'
  // lista suspensa "Cozinha / Bebidas" nas linhas da coluna Setor
  for (let l = 2; l <= Math.max(produtos.length + 100, 200); l++) {
    ws.getCell(`C${l}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Cozinha,Bebidas"'] }
  }
  ws.views = [{ state: 'frozen', ySplit: 1 }]
  return wb.xlsx.writeBuffer()
}

// Texto de uma célula (a célula pode ser texto, número, fórmula ou texto formatado)
function textoCelula(v) {
  if (v === null || v === undefined) return ''
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((r) => r.text).join('').trim()
    if ('result' in v) return textoCelula(v.result)
    if ('text' in v) return String(v.text).trim()
    return ''
  }
  return String(v).trim()
}

function valorCelula(v) {
  return v && typeof v === 'object' && 'result' in v ? v.result : v
}

export async function lerPlanilhaProdutos(buffer) {
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(buffer)
  } catch {
    throw new ErroNegocio('Arquivo inválido. Envie uma planilha Excel (.xlsx).')
  }
  const ws = wb.worksheets[0]
  if (!ws) throw new ErroNegocio('A planilha está vazia.')

  const lista = []
  ws.eachRow((row, n) => {
    if (n === 1) return // títulos
    const nome = textoCelula(row.getCell(1).value)
    if (!nome) return // linha em branco
    lista.push({
      linha: n,
      nome,
      preco_centavos: interpretarPreco(valorCelula(row.getCell(2).value)),
      setor: interpretarSetor(textoCelula(row.getCell(3).value)),
    })
  })
  return lista
}
