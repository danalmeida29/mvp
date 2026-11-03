// =============================================================================
// index.js — SERVIDOR WEB (Express): rotas da API + entrega das telas React
// -----------------------------------------------------------------------------
// Arquivos do back-end (pasta server/):
//   index.js      <- este arquivo: rotas HTTP. NÃO tem regra de negócio.
//   planilhaProdutos.js  Excel de produtos (baixar/importar em massa)
//   servicos.js   regras de negócio (status, validações, cálculos)
//   db.js         banco SQLite (tabelas) — arquivo dados/almoco.db
//   relatorio.js  gera o Excel do dia
//   tempo.js      datas e horas
//
// TABELA DE ROTAS (todas respondem JSON, exceto o relatório)
//   GET    /api/produtos                    lista produtos ativos
//   POST   /api/produtos                    cria     {nome, preco_centavos, setor}
//   PUT    /api/produtos/:id                edita
//   DELETE /api/produtos/:id                "exclui" (apenas desativa)
//   GET    /api/produtos.xlsx               baixa a planilha de produtos (edição em massa)
//   POST   /api/produtos/importar           envia a planilha .xlsx (?desativar=1 esconde os ausentes)
//   GET    /api/comandas                    comandas do dia + abertas
//   POST   /api/comandas                    cria     {cliente, tipo, forma_pagamento, obs, itens[]}
//   POST   /api/comandas/:id/liberar        reserva -> preparo   {tipo: viagem|local}
//   POST   /api/comandas/:id/chamar         repete o chamado na TV
//   POST   /api/comandas/:id/entregar       entrega/retirada (FINAL)
//   POST   /api/comandas/:id/cancelar       cancela (FINAL)
//   POST   /api/comandas/:id/pagamento      {forma: debito|credito|''}
//   POST   /api/itens/:id/pronto            check do item (cozinha/bebidas)
//   POST   /api/itens/:id/desfazer          tira o check do item
//   GET    /api/resumo?data=AAAA-MM-DD      totais do dia
//   GET    /api/relatorio.xlsx?data=...     baixa o Excel do dia
//   POST   /api/admin/zerar                 apaga TODAS as comandas (só p/ testes) {confirmar:'ZERAR'}
//   Páginas: /  /cozinha  /bebidas  /retirada  /tv   (todas servem o React de dist/)
//            (/bar continua funcionando como atalho para /bebidas)
//
// COMO ADICIONAR UMA NOVA AÇÃO: 1) crie a função em servicos.js
//   2) crie a rota aqui usando "rota(...)"  3) crie a chamada em src/api.js.
// =============================================================================
import express from 'express'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { abrirBanco } from './db.js'
import { gerarPlanilhaProdutos, lerPlanilhaProdutos } from './planilhaProdutos.js'
import { gerarRelatorioExcel } from './relatorio.js'
import { criarServicos, ErroNegocio } from './servicos.js'
import { hoje } from './tempo.js'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(RAIZ, 'dist')
const ARQUIVO_BANCO = path.join(RAIZ, 'dados', 'almoco.db')
const PORTA = process.env.PORT || 5000

const banco = await abrirBanco(ARQUIVO_BANCO)
const servicos = criarServicos(banco)

const app = express()
app.use(express.json())

// Executa a função de serviço e devolve JSON; erros viram mensagens amigáveis.
function rota(fn) {
  return (req, res) => {
    try {
      res.json(fn(req))
    } catch (e) {
      tratarErro(res, e)
    }
  }
}

function tratarErro(res, e) {
  if (e instanceof ErroNegocio) return res.status(e.codigo).json({ erro: e.message })
  console.error(e)
  return res.status(500).json({ erro: `Erro interno: ${e.message}` })
}

const idDa = (req) => Number(req.params.id)
const dataDa = (req) => (/^\d{4}-\d{2}-\d{2}$/.test(req.query.data || '') ? req.query.data : hoje())

// ------------------------------------------------------------ Produtos
app.get('/api/produtos', rota(() => servicos.listarProdutos()))
app.post('/api/produtos', rota((req) => servicos.criarProduto(req.body)))
app.put('/api/produtos/:id', rota((req) => servicos.editarProduto(idDa(req), req.body)))
app.delete('/api/produtos/:id', rota((req) => servicos.removerProduto(idDa(req))))

// Edição em massa: baixar a lista atual em Excel / enviar a planilha editada
app.get('/api/produtos.xlsx', async (req, res) => {
  try {
    const buffer = await gerarPlanilhaProdutos(servicos.listarProdutos())
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename="produtos.xlsx"')
    res.send(Buffer.from(buffer))
  } catch (e) { tratarErro(res, e) }
})

app.post('/api/produtos/importar', express.raw({ type: () => true, limit: '5mb' }), async (req, res) => {
  try {
    const lista = await lerPlanilhaProdutos(req.body)
    res.json(servicos.importarProdutos(lista, req.query.desativar === '1'))
  } catch (e) { tratarErro(res, e) }
})

// ------------------------------------------------------------ Comandas
app.get('/api/comandas', rota((req) => servicos.listarComandas(dataDa(req))))
app.post('/api/comandas', rota((req) => servicos.criarComanda(req.body)))
app.post('/api/comandas/:id/liberar', rota((req) => servicos.liberar(idDa(req), req.body.tipo)))
app.post('/api/comandas/:id/chamar', rota((req) => servicos.chamar(idDa(req))))
app.post('/api/comandas/:id/entregar', rota((req) => servicos.entregar(idDa(req))))
app.post('/api/comandas/:id/cancelar', rota((req) => servicos.cancelar(idDa(req))))
app.post('/api/comandas/:id/pagamento', rota((req) => servicos.definirPagamento(idDa(req), req.body.forma)))

// Limpeza de dados de TESTE (exige o texto ZERAR para evitar clique acidental)
app.post('/api/admin/zerar', rota((req) => {
  if (req.body.confirmar !== 'ZERAR') throw new ErroNegocio('Confirmação inválida.')
  return servicos.zerarComandas()
}))

// ------------------------------------------------------------ Itens (cozinha / bebidas)
app.post('/api/itens/:id/pronto', rota((req) => servicos.marcarItemPronto(idDa(req))))
app.post('/api/itens/:id/desfazer', rota((req) => servicos.desfazerItem(idDa(req))))

// ------------------------------------------------------------ Resumo e relatório
app.get('/api/resumo', rota((req) => {
  const { comandas, por_produto, ...totais } = servicos.resumoDia(dataDa(req))
  return totais
}))

app.get('/api/relatorio.xlsx', async (req, res) => {
  try {
    const data = dataDa(req)
    const buffer = await gerarRelatorioExcel(servicos.resumoDia(data))
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="vendas-${data}.xlsx"`)
    res.send(Buffer.from(buffer))
  } catch (e) {
    tratarErro(res, e)
  }
})

// ------------------------------------------------------------ Telas (React compilado em dist/)
app.use(express.static(DIST))
app.get(['/', '/tv', '/cozinha', '/bebidas', '/bar', '/retirada'], (req, res) => {
  const index = path.join(DIST, 'index.html')
  if (!fs.existsSync(index)) return res.status(503).send('O React ainda não foi compilado. Rode: npm run build')
  res.sendFile(index)
})

// ------------------------------------------------------------ Início
app.listen(PORTA, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address)
  console.log('\n' + '='.repeat(60))
  console.log(' SISTEMA DE ALMOÇO RODANDO  (banco: ' + banco.motor + ')')
  console.log('='.repeat(60))
  console.log(` Painel (ADM):  http://localhost:${PORTA}`)
  console.log(` Cozinha:       http://localhost:${PORTA}/cozinha`)
  console.log(` Bebidas:       http://localhost:${PORTA}/bebidas`)
  console.log(` Retirada:      http://localhost:${PORTA}/retirada`)
  for (const ip of ips) console.log(` >>> TV (rede): http://${ip}:${PORTA}/tv`)
  console.log(` Banco de dados: ${ARQUIVO_BANCO}`)
  console.log('='.repeat(60) + '\n')
})
