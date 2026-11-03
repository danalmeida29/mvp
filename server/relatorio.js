// =============================================================================
// relatorio.js — RELATÓRIO DE VENDAS DO DIA EM EXCEL (.xlsx)
// -----------------------------------------------------------------------------
// Gera um arquivo com 3 abas:
//   Resumo   : total vendido, débito x crédito, ticket médio e vendas por produto
//   Comandas : uma linha por comanda entregue no dia
//   Itens    : uma linha por produto vendido (com total = qtd x preço)
// Os totais da aba Resumo são FÓRMULAS do Excel (ligadas às outras abas).
//
// ONDE MEXER NO FUTURO:
//   - Nova coluna no relatório  -> edite os arrays "cabecalho" e "addRow" da aba desejada.
//   - Outro período (semana/mês) -> troque servicos.resumoDia() por uma consulta com
//                                    intervalo de datas.
// =============================================================================
import ExcelJS from 'exceljs'

const FORMATO_REAIS = '"R$" #,##0.00'
const ROTULO_TIPO = { reserva: 'Reserva', viagem: 'Viagem', local: 'Consumo no local' }
const ROTULO_PAG = { debito: 'Débito', credito: 'Crédito', pix: 'Pix', dinheiro: 'Dinheiro' }
// Nome do setor "bar" nas planilhas (mude aqui junto com src/util.js se renomear de novo)
const ROTULO_SETOR = { cozinha: 'Cozinha', bar: 'Bebidas' }
const FORMATO_NUMERO = '000' // comanda 7 aparece como 007
const reais = (centavos) => centavos / 100

function estilizarCabecalho(linha) {
  linha.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } }
  linha.alignment = { horizontal: 'center' }
  linha.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } }
  })
}

export async function gerarRelatorioExcel(resumo) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Sistema de Almoço'
  const [ano, mes, dia] = resumo.data.split('-')
  const dataBR = `${dia}/${mes}/${ano}`

  const wsResumo = wb.addWorksheet('Resumo')
  const wsComandas = wb.addWorksheet('Comandas')
  const wsItens = wb.addWorksheet('Itens')

  // ------------------------------------------------ Aba Comandas
  wsComandas.columns = [
    { header: 'Nº', width: 6 }, { header: 'Cliente', width: 26 }, { header: 'Tipo', width: 18 },
    { header: 'Entregue às', width: 13 }, { header: 'Itens', width: 60 },
    { header: 'Subtotal', width: 14 }, { header: 'Pagamento', width: 13 },
  ]
  estilizarCabecalho(wsComandas.getRow(1))
  for (const c of resumo.comandas) {
    const descricao = c.itens
      .map((i) => `${i.quantidade}x ${i.nome}${i.detalhe ? ` (${i.detalhe})` : ''}`)
      .join(', ')
    wsComandas.addRow([
      c.numero, c.cliente, ROTULO_TIPO[c.tipo], c.retirado_em.slice(11), descricao,
      reais(c.subtotal_centavos), ROTULO_PAG[c.forma_pagamento] || 'A definir',
    ])
  }
  wsComandas.getColumn(1).numFmt = FORMATO_NUMERO
  wsComandas.getColumn(6).numFmt = FORMATO_REAIS
  wsComandas.views = [{ state: 'frozen', ySplit: 1 }]

  // ------------------------------------------------ Aba Itens
  wsItens.columns = [
    { header: 'Comanda', width: 10 }, { header: 'Produto', width: 28 }, { header: 'Detalhe', width: 26 },
    { header: 'Setor', width: 10 }, { header: 'Qtd', width: 6 },
    { header: 'Preço unit.', width: 13 }, { header: 'Total', width: 13 },
  ]
  estilizarCabecalho(wsItens.getRow(1))
  for (const c of resumo.comandas) {
    for (const i of c.itens) {
      const n = wsItens.rowCount + 1
      wsItens.addRow([
        c.numero, i.nome, i.detalhe, ROTULO_SETOR[i.setor], i.quantidade,
        reais(i.preco_centavos),
        { formula: `E${n}*F${n}`, result: reais(i.preco_centavos * i.quantidade) },
      ])
    }
  }
  wsItens.getColumn(1).numFmt = FORMATO_NUMERO
  wsItens.getColumn(6).numFmt = FORMATO_REAIS
  wsItens.getColumn(7).numFmt = FORMATO_REAIS
  wsItens.views = [{ state: 'frozen', ySplit: 1 }]

  // ------------------------------------------------ Aba Resumo
  const ultima = Math.max(resumo.comandas.length + 1, 2)
  const faixaValor = `Comandas!F2:F${ultima}`
  const faixaPag = `Comandas!G2:G${ultima}`
  wsResumo.columns = [{ width: 32 }, { width: 18 }, { width: 14 }, { width: 18 }]
  wsResumo.addRow([`Relatório de vendas — ${dataBR}`]).font = { name: 'Arial', bold: true, size: 14 }
  wsResumo.addRow([])
  const linhas = [
    ['Comandas entregues', { formula: `COUNTA(Comandas!A2:A${ultima})`, result: resumo.quantidade }, null],
    ['TOTAL VENDIDO', { formula: `SUM(${faixaValor})`, result: reais(resumo.total_centavos) }, FORMATO_REAIS],
    // uma linha por forma de pagamento (Débito, Crédito, Pix, Dinheiro)
    ...Object.entries(ROTULO_PAG).map(([chave, rotulo]) => [
      rotulo,
      { formula: `SUMIF(${faixaPag},"${rotulo}",${faixaValor})`, result: reais(resumo.por_pagamento[chave] || 0) },
      FORMATO_REAIS,
    ]),
    ['Ticket médio', { formula: 'IF(B3=0,0,B4/B3)', result: resumo.quantidade ? reais(resumo.total_centavos) / resumo.quantidade : 0 }, FORMATO_REAIS],
  ]
  linhas.forEach(([rotulo, valor, fmt]) => {
    const l = wsResumo.addRow([rotulo, valor])
    l.getCell(1).font = { name: 'Arial', bold: true }
    if (fmt) l.getCell(2).numFmt = fmt
  })
  wsResumo.addRow([])
  const cab = wsResumo.addRow(['Produto', 'Setor', 'Qtd vendida', 'Total vendido'])
  estilizarCabecalho(cab)
  for (const p of resumo.por_produto) {
    const l = wsResumo.addRow([p.produto, ROTULO_SETOR[p.setor], p.quantidade, reais(p.total_centavos)])
    l.getCell(4).numFmt = FORMATO_REAIS
  }

  return wb.xlsx.writeBuffer()
}
