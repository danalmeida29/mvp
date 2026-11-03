// =============================================================================
// servicos.js — REGRAS DE NEGÓCIO (tudo que o sistema "decide" fica aqui)
// -----------------------------------------------------------------------------
// Sumário:
//   1. ErroNegocio ........ erro com código HTTP (400/404/409) mostrado ao usuário
//   2. PRODUTOS ........... listar, criar, editar, desativar, importar em massa (planilha)
//   3. COMANDAS ........... listar, criar, liberar reserva, chamar, entregar, cancelar, pagamento, zerar (teste)
//   4. ITENS .............. marcar pronto / desfazer (telas Cozinha e Bar)
//   5. RESUMO DO DIA ...... totais usados na tela e no relatório Excel
//
// FLUXO DE STATUS DA COMANDA
//
//   (tipo "reserva") -> [reserva] --liberar--> [preparo] --todos itens prontos--> [pronto] --entregar--> [retirado]
//   (tipo viagem/local) ----------------------> [preparo]
//
//   [pronto] = pedido completo NA ÁREA DE RETIRADA (tela /retirada). A TV NÃO chama sozinha:
//   quem está na retirada clica em "Chamar cliente" (função chamar()), que aumenta "chamadas".
//   Qualquer status NÃO final pode ir para [cancelada].
//   "retirado" e "cancelada" são FINAIS: nenhuma alteração é aceita depois (regra do ponto 5).
//
// REGRAS QUE VOCÊ PODE QUERER MUDAR NO FUTURO (procure pelo nome da função):
//   - Exigir forma de pagamento para entregar ........ entregar()
//   - Quando a comanda vira "pronto" ................... marcarItemPronto()
//   - Formas de pagamento aceitas ...................... constante PAGAMENTOS (abaixo)
//   - Limites de quantidade (1 a 99) ................... criarComanda()
// =============================================================================
import { agora, hoje } from './tempo.js'

const STATUS_FINAIS = ['retirado', 'cancelada']
const TIPOS = ['reserva', 'viagem', 'local']
const SETORES = ['cozinha', 'bar']
const PAGAMENTOS = ['debito', 'credito', 'pix', 'dinheiro']

// ---------------------------------------------------------------- 1. Erros
export class ErroNegocio extends Error {
  constructor(mensagem, codigo = 400) {
    super(mensagem)
    this.codigo = codigo
  }
}

const texto = (v) => (v === null || v === undefined ? '' : String(v).trim())

// Converte o preço digitado/da planilha em centavos. Aceita 8, 8.5, "8,50", "R$ 1.234,50".
// Retorna NaN se não for um valor válido.
export function interpretarPreco(valor) {
  if (typeof valor === 'number') return valor >= 0 ? Math.round(valor * 100) : NaN
  let s = texto(valor).replace(/R\$/gi, '').replace(/\s/g, '')
  if (!s) return NaN
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN
}

// Converte o texto do setor da planilha. "Cozinha" -> cozinha; "Bebidas"/"Bar"/"Copa" -> bar.
// (O nome interno do setor de bebidas continua sendo "bar".)
export function interpretarSetor(valor) {
  const t = texto(valor).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (t.startsWith('coz')) return 'cozinha'
  if (['bar', 'bebida', 'bebidas', 'copa'].includes(t)) return 'bar'
  return null
}

export function criarServicos({ db, transacao }) {
  // ------------------------------------------------------------ 2. PRODUTOS
  function validarProduto(d) {
    const nome = texto(d.nome)
    const preco = Number(d.preco_centavos)
    const setor = texto(d.setor)
    if (!nome) throw new ErroNegocio('Informe o nome do produto.')
    if (!Number.isInteger(preco) || preco < 0) throw new ErroNegocio('Preço inválido.')
    if (!SETORES.includes(setor)) throw new ErroNegocio('Escolha o setor: cozinha ou bar.')
    return { nome, preco, setor }
  }

  const listarProdutos = () =>
    db.prepare('SELECT id, nome, preco_centavos, setor FROM produtos WHERE ativo = 1 ORDER BY setor, nome').all()

  function criarProduto(dados) {
    const p = validarProduto(dados)
    const r = db
      .prepare('INSERT INTO produtos (nome, preco_centavos, setor, criado_em) VALUES (?,?,?,?)')
      .run(p.nome, p.preco, p.setor, agora())
    return { id: Number(r.lastInsertRowid), nome: p.nome, preco_centavos: p.preco, setor: p.setor }
  }

  function editarProduto(id, dados) {
    const p = validarProduto(dados)
    const r = db
      .prepare('UPDATE produtos SET nome = ?, preco_centavos = ?, setor = ? WHERE id = ? AND ativo = 1')
      .run(p.nome, p.preco, p.setor, id)
    if (!r.changes) throw new ErroNegocio('Produto não encontrado.', 404)
    return { id, nome: p.nome, preco_centavos: p.preco, setor: p.setor }
  }

  // "Excluir" apenas esconde o produto (ativo = 0) para não quebrar comandas antigas.
  function removerProduto(id) {
    const r = db.prepare('UPDATE produtos SET ativo = 0 WHERE id = ?').run(id)
    if (!r.changes) throw new ErroNegocio('Produto não encontrado.', 404)
    return { ok: true }
  }

  // Edição em massa: cada linha {nome, preco_centavos, setor, linha?}.
  //  - nome já existente (ignora maiúsculas/minúsculas) -> atualiza preço e setor
  //  - nome novo                                        -> cria
  //  - desativarAusentes = true                         -> esconde os produtos que NÃO estão na lista
  // Tudo ou nada: se qualquer linha for inválida, nada é alterado.
  function importarProdutos(lista, desativarAusentes = false) {
    if (!Array.isArray(lista) || !lista.length) throw new ErroNegocio('A planilha não tem nenhum produto.')
    const chave = (n) => texto(n).toLowerCase()
    const validos = lista.map((l, idx) => {
      const rotulo = l.linha ? `Linha ${l.linha}` : `Item ${idx + 1}`
      const nome = texto(l.nome)
      if (!nome) throw new ErroNegocio(`${rotulo}: nome vazio.`)
      if (!Number.isInteger(l.preco_centavos) || l.preco_centavos < 0) throw new ErroNegocio(`${rotulo} (${nome}): preço inválido.`)
      if (!SETORES.includes(l.setor)) throw new ErroNegocio(`${rotulo} (${nome}): setor inválido. Use Cozinha ou Bebidas.`)
      return { nome, preco: l.preco_centavos, setor: l.setor }
    })

    return transacao(() => {
      const existentes = new Map(db.prepare('SELECT id, nome FROM produtos').all().map((p) => [chave(p.nome), p.id]))
      const vistos = new Set() // ids de produtos presentes na lista
      let criados = 0
      let atualizados = 0
      for (const p of validos) {
        const id = existentes.get(chave(p.nome))
        if (id) {
          db.prepare('UPDATE produtos SET nome = ?, preco_centavos = ?, setor = ?, ativo = 1 WHERE id = ?').run(p.nome, p.preco, p.setor, id)
          if (!vistos.has(id)) { vistos.add(id); atualizados++ }
        } else {
          const r = db.prepare('INSERT INTO produtos (nome, preco_centavos, setor, criado_em) VALUES (?,?,?,?)').run(p.nome, p.preco, p.setor, agora())
          const novoId = Number(r.lastInsertRowid)
          existentes.set(chave(p.nome), novoId)
          vistos.add(novoId)
          criados++
        }
      }
      let desativados = 0
      if (desativarAusentes) {
        for (const { id } of db.prepare('SELECT id FROM produtos WHERE ativo = 1').all()) {
          if (!vistos.has(id)) { db.prepare('UPDATE produtos SET ativo = 0 WHERE id = ?').run(id); desativados++ }
        }
      }
      return { criados, atualizados, desativados }
    })
  }

  // ------------------------------------------------------------ 3. COMANDAS
  // Monta as comandas com seus itens e o subtotal (em centavos).
  function montar(linhas) {
    if (!linhas.length) return []
    const ids = linhas.map((c) => c.id)
    const itens = db
      .prepare(`SELECT * FROM itens WHERE comanda_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`)
      .all(...ids)
    const porComanda = new Map(ids.map((id) => [id, []]))
    itens.forEach((i) => porComanda.get(i.comanda_id).push(i))
    return linhas.map((c) => {
      const lista = porComanda.get(c.id)
      return { ...c, itens: lista, subtotal_centavos: lista.reduce((s, i) => s + i.preco_centavos * i.quantidade, 0) }
    })
  }

  // Lista as comandas do dia + todas as que ainda estão abertas (mesmo de dias anteriores,
  // por exemplo uma reserva feita ontem).
  function listarComandas(data = hoje()) {
    const linhas = db
      .prepare(
        `SELECT * FROM comandas
          WHERE data = ? OR status IN ('reserva','preparo','pronto')
          ORDER BY criado_em, id`
      )
      .all(data)
    return montar(linhas)
  }

  function obterComanda(id) {
    const c = db.prepare('SELECT * FROM comandas WHERE id = ?').get(id)
    if (!c) throw new ErroNegocio('Comanda não encontrada.', 404)
    return montar([c])[0]
  }

  // Garante que a comanda existe, não é final e (opcionalmente) está em um dos status esperados.
  function exigir(id, statusPermitidos) {
    const c = db.prepare('SELECT * FROM comandas WHERE id = ?').get(id)
    if (!c) throw new ErroNegocio('Comanda não encontrada.', 404)
    if (STATUS_FINAIS.includes(c.status)) {
      throw new ErroNegocio(`Esta comanda já está ${c.status === 'retirado' ? 'entregue' : 'cancelada'} e não pode mais ser alterada.`, 409)
    }
    if (statusPermitidos && !statusPermitidos.includes(c.status)) {
      throw new ErroNegocio(`Ação não permitida para comanda em "${c.status}".`, 409)
    }
    return c
  }

  function criarComanda(dados) {
    const cliente = texto(dados.cliente)
    const tipo = texto(dados.tipo)
    const forma = texto(dados.forma_pagamento) || null
    const obs = texto(dados.obs)
    const linhas = Array.isArray(dados.itens) ? dados.itens : []

    if (!cliente) throw new ErroNegocio('Informe o nome do cliente.')
    if (!TIPOS.includes(tipo)) throw new ErroNegocio('Escolha: reserva, viagem ou consumir no local.')
    if (forma && !PAGAMENTOS.includes(forma)) throw new ErroNegocio('Forma de pagamento inválida.')
    if (!linhas.length) throw new ErroNegocio('Adicione ao menos um produto na comanda.')

    const idNovo = transacao(() => {
      const dia = hoje()
      const { prox } = db.prepare('SELECT COALESCE(MAX(numero), 0) + 1 AS prox FROM comandas WHERE data = ?').get(dia)
      // Reserva fica esperando; viagem/local já entra na fila de preparo.
      const status = tipo === 'reserva' ? 'reserva' : 'preparo'
      const liberado = status === 'preparo' ? agora() : null
      const r = db
        .prepare(
          `INSERT INTO comandas (numero, data, cliente, tipo, status, forma_pagamento, obs, criado_em, liberado_em)
           VALUES (?,?,?,?,?,?,?,?,?)`
        )
        .run(prox, dia, cliente, tipo, status, forma, obs, agora(), liberado)
      const id = Number(r.lastInsertRowid)

      const insItem = db.prepare(
        `INSERT INTO itens (comanda_id, produto_id, nome, detalhe, preco_centavos, quantidade, setor)
         VALUES (?,?,?,?,?,?,?)`
      )
      for (const l of linhas) {
        const prod = db.prepare('SELECT * FROM produtos WHERE id = ? AND ativo = 1').get(Number(l.produto_id))
        if (!prod) throw new ErroNegocio('Um dos produtos não existe mais. Atualize a página.')
        const qtd = Number(l.quantidade)
        if (!Number.isInteger(qtd) || qtd < 1 || qtd > 99) throw new ErroNegocio('Quantidade deve ser de 1 a 99.')
        insItem.run(id, prod.id, prod.nome, texto(l.detalhe).slice(0, 80), prod.preco_centavos, qtd, prod.setor)
      }
      return id
    })
    return obterComanda(idNovo)
  }

  // Reserva -> Em preparo. "tipo" define se será viagem ou consumo no local.
  function liberar(id, tipo) {
    exigir(id, ['reserva'])
    if (!['viagem', 'local'].includes(tipo)) throw new ErroNegocio('Escolha: viagem ou consumir no local.')
    db.prepare("UPDATE comandas SET status = 'preparo', tipo = ?, liberado_em = ? WHERE id = ?").run(tipo, agora(), id)
    return obterComanda(id)
  }

  // Chama o cliente na TV (1º chamado) ou repete o aviso. Só para comanda pronta.
  function chamar(id) {
    exigir(id, ['pronto'])
    db.prepare('UPDATE comandas SET chamadas = chamadas + 1 WHERE id = ?').run(id)
    return obterComanda(id)
  }

  // Pronto -> Entregue/Retirado (FINAL: não há como voltar).
  function entregar(id) {
    const c = exigir(id, ['pronto'])
    if (!c.forma_pagamento) throw new ErroNegocio('Defina a forma de pagamento (débito ou crédito) antes de entregar.')
    db.prepare("UPDATE comandas SET status = 'retirado', retirado_em = ? WHERE id = ?").run(agora(), id)
    return obterComanda(id)
  }

  function cancelar(id) {
    exigir(id)
    db.prepare("UPDATE comandas SET status = 'cancelada' WHERE id = ?").run(id)
    return obterComanda(id)
  }

  // forma = 'debito' | 'credito' | '' (limpa)
  function definirPagamento(id, forma) {
    exigir(id)
    const f = texto(forma) || null
    if (f && !PAGAMENTOS.includes(f)) throw new ErroNegocio('Forma de pagamento inválida.')
    db.prepare('UPDATE comandas SET forma_pagamento = ? WHERE id = ?').run(f, id)
    return obterComanda(id)
  }

  // APAGA TODAS as comandas e itens (os produtos ficam). Serve para limpar dados de TESTE e
  // voltar a numeração para 001. Não use depois que o sistema estiver em uso real.
  function zerarComandas() {
    transacao(() => {
      db.exec('DELETE FROM itens')
      db.exec('DELETE FROM comandas')
      db.exec("DELETE FROM sqlite_sequence WHERE name IN ('itens', 'comandas')")
    })
    return { ok: true }
  }

  // ------------------------------------------------------------ 4. ITENS
  // Check de um item na cozinha/bebidas. Quando o ÚLTIMO item pendente é marcado, a comanda
  // vira "pronto" e aparece na tela de RETIRADA. A TV só chama o cliente quando a pessoa da
  // retirada clicar em "Chamar cliente" (função chamar()).
  function marcarItemPronto(itemId) {
    const item = db.prepare('SELECT * FROM itens WHERE id = ?').get(itemId)
    if (!item) throw new ErroNegocio('Item não encontrado.', 404)
    transacao(() => {
      exigir(item.comanda_id, ['preparo'])
      db.prepare("UPDATE itens SET status = 'pronto', pronto_em = ? WHERE id = ?").run(agora(), itemId)
      const { pendentes } = db
        .prepare("SELECT COUNT(*) AS pendentes FROM itens WHERE comanda_id = ? AND status = 'pendente'")
        .get(item.comanda_id)
      if (pendentes === 0) {
        db.prepare("UPDATE comandas SET status = 'pronto', pronto_em = ? WHERE id = ?").run(agora(), item.comanda_id)
      }
    })
    return obterComanda(item.comanda_id)
  }

  // Desfaz o check de um item (só enquanto a comanda ainda está em preparo).
  function desfazerItem(itemId) {
    const item = db.prepare('SELECT * FROM itens WHERE id = ?').get(itemId)
    if (!item) throw new ErroNegocio('Item não encontrado.', 404)
    exigir(item.comanda_id, ['preparo'])
    db.prepare("UPDATE itens SET status = 'pendente', pronto_em = NULL WHERE id = ?").run(itemId)
    return obterComanda(item.comanda_id)
  }

  // ------------------------------------------------------------ 5. RESUMO / RELATÓRIO
  // "Vendido no dia" = comandas ENTREGUES (retirado) naquele dia.
  function comandasEntreguesNoDia(data) {
    const linhas = db
      .prepare("SELECT * FROM comandas WHERE status = 'retirado' AND substr(retirado_em, 1, 10) = ? ORDER BY retirado_em, id")
      .all(data)
    return montar(linhas)
  }

  function resumoDia(data = hoje()) {
    const comandas = comandasEntreguesNoDia(data)
    const soma = (lista) => lista.reduce((s, c) => s + c.subtotal_centavos, 0)
    const porProduto = new Map()
    for (const c of comandas) {
      for (const i of c.itens) {
        const x = porProduto.get(i.nome) || { produto: i.nome, setor: i.setor, quantidade: 0, total_centavos: 0 }
        x.quantidade += i.quantidade
        x.total_centavos += i.quantidade * i.preco_centavos
        porProduto.set(i.nome, x)
      }
    }
    return {
      data,
      comandas,
      quantidade: comandas.length,
      total_centavos: soma(comandas),
      // total por forma de pagamento, ex.: { debito: 1900, credito: 0, pix: 500, dinheiro: 0 }
      por_pagamento: Object.fromEntries(
        PAGAMENTOS.map((f) => [f, soma(comandas.filter((c) => c.forma_pagamento === f))])
      ),
      por_produto: [...porProduto.values()].sort((a, b) => b.total_centavos - a.total_centavos),
    }
  }

  return {
    listarProdutos, criarProduto, editarProduto, removerProduto, importarProdutos,
    listarComandas, obterComanda, criarComanda, liberar, chamar, entregar, cancelar, definirPagamento,
    marcarItemPronto, desfazerItem, resumoDia, zerarComandas,
  }
}
