// =============================================================================
// db.js — BANCO DE DADOS (SQLite)
// -----------------------------------------------------------------------------
// O que tem aqui:
//   1. abrirBanco(): abre o arquivo dados/almoco.db (cria se não existir).
//        - Usa o pacote "better-sqlite3" se estiver instalado;
//        - senão usa o SQLite embutido do Node (node:sqlite, Node 22.13+).
//   2. SCHEMA: as tabelas do sistema (produtos, comandas, itens).
//   3. PRODUTOS_INICIAIS: cardápio inicial (só entra se a tabela de produtos estiver vazia).
//   4. migrarComandasSemCheck(): atualiza bancos antigos para aceitar novas formas de pagamento.
//
// ONDE MEXER NO FUTURO:
//   - Nova coluna/tabela  -> altere o SCHEMA (e crie uma migração, veja abaixo).
//   - Backup              -> basta copiar a pasta "dados/" (arquivo almoco.db).
//
// MIGRAÇÕES: "CREATE TABLE IF NOT EXISTS" não altera tabelas já existentes.
// Para adicionar uma coluna em um banco que já tem dados, use no final de
// abrirBanco():  db.exec("ALTER TABLE comandas ADD COLUMN mesa TEXT")
// (dentro de um try/catch, pois dá erro se a coluna já existir).
// A forma de pagamento NÃO tem mais CHECK no banco (é validada em servicos.js),
// então novas formas de pagamento não exigem migração.
// =============================================================================
import fs from 'fs'
import path from 'path'
import { agora } from './tempo.js'

/*
 * TABELAS
 *  produtos : catálogo (nome, preço em CENTAVOS, setor cozinha|bar, ativo 1/0)
 *  comandas : um registro por pedido de cliente
 *      tipo   : reserva | viagem | local
 *      status : reserva -> preparo -> pronto -> retirado   (ou cancelada)
 *      forma_pagamento : debito | credito | pix | dinheiro | NULL (a definir)
 *      status "pronto" = todos os itens prontos e o pedido está na ÁREA DE RETIRADA;
 *      "chamadas" = 0 enquanto ninguém chamou o cliente na TV.
 *      chamadas : quantas vezes a TV chamou o cliente (a TV usa para tocar o aviso)
 *  itens    : produtos de cada comanda. Guarda uma CÓPIA (snapshot) do nome, preço e
 *             setor no momento da venda, para que mudar o preço depois não altere
 *             comandas antigas nem o relatório.
 *      status : pendente | pronto  (marcado na tela da cozinha / do bar)
 */
const COLUNAS_COMANDAS = `(
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  numero          INTEGER NOT NULL,
  data            TEXT    NOT NULL,
  cliente         TEXT    NOT NULL,
  tipo            TEXT    NOT NULL CHECK (tipo IN ('reserva','viagem','local')),
  status          TEXT    NOT NULL CHECK (status IN ('reserva','preparo','pronto','retirado','cancelada')),
  forma_pagamento TEXT,
  obs             TEXT    NOT NULL DEFAULT '',
  chamadas        INTEGER NOT NULL DEFAULT 0,
  criado_em       TEXT    NOT NULL,
  liberado_em     TEXT,
  pronto_em       TEXT,
  retirado_em     TEXT
)`

const SCHEMA = `
CREATE TABLE IF NOT EXISTS produtos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  nome           TEXT    NOT NULL,
  preco_centavos INTEGER NOT NULL DEFAULT 0,
  setor          TEXT    NOT NULL CHECK (setor IN ('cozinha','bar')),
  ativo          INTEGER NOT NULL DEFAULT 1,
  criado_em      TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS comandas ${COLUNAS_COMANDAS};

CREATE TABLE IF NOT EXISTS itens (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  comanda_id     INTEGER NOT NULL REFERENCES comandas(id) ON DELETE CASCADE,
  produto_id     INTEGER REFERENCES produtos(id),
  nome           TEXT    NOT NULL,
  detalhe        TEXT    NOT NULL DEFAULT '',
  preco_centavos INTEGER NOT NULL,
  quantidade     INTEGER NOT NULL,
  setor          TEXT    NOT NULL CHECK (setor IN ('cozinha','bar')),
  status         TEXT    NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','pronto')),
  pronto_em      TEXT
);

CREATE INDEX IF NOT EXISTS idx_comandas_data   ON comandas(data);
CREATE INDEX IF NOT EXISTS idx_comandas_status ON comandas(status);
CREATE INDEX IF NOT EXISTS idx_itens_comanda   ON itens(comanda_id);
`

// Cardápio inicial (Cidade Café). Preços em centavos. Setor: 'cozinha' ou 'bar' (= tela "Bebidas").
// Só é usado quando o banco é criado do zero. Depois, edite na aba "Produtos" do painel
// (um a um ou em massa, importando uma planilha Excel).
const PRODUTOS_INICIAIS = [
  // Especiais do dia
  ['Strogonoff de frango (almoço)', 3000, 'cozinha'],
  ['Salad burger', 3000, 'cozinha'],
  ['Cheddar burger', 3000, 'cozinha'],
  ['Combo: burger + batata + refri', 4000, 'cozinha'],
  // Cafés
  ['Café coado 60ml', 300, 'bar'],
  ['Café coado 110ml', 500, 'bar'],
  ['Cápsula Espresso', 800, 'bar'],
  ['Cápsula sabores único', 800, 'bar'],
  ['Cápsula sabores duplo', 1000, 'bar'],
  // Salgados
  ['Coxinha', 800, 'cozinha'],
  ['Demais salgados', 1000, 'cozinha'],
  ['Pão de queijo', 600, 'cozinha'],
  ['Mr. Potato Tube', 1500, 'cozinha'],
  // Chás & achocolatados
  ['Café com leite 200ml', 800, 'bar'],
  ['Chá sabores 200ml', 300, 'bar'],
  ['Achocolatado 200ml', 800, 'bar'],
  ['Nesquik 200ml', 1000, 'bar'],
  ['Achocolatado Ovomaltine 200ml', 1000, 'bar'],
  // Bebidas geladas
  ['Refrigerante lata 350ml', 800, 'bar'],
  ['Coca-Cola Café', 500, 'bar'],
  ['Sprite Lemon Fresh', 800, 'bar'],
  ['Água sem gás 500ml', 400, 'bar'],
  ['Água com gás 500ml', 400, 'bar'],
  ['Água saborizada', 600, 'bar'],
  ['Suco Del Valle lata', 800, 'bar'],
  ['Energético Monster 473ml', 1400, 'bar'],
  // Doces para levar (sem preparo: quem atende nas bebidas entrega)
  ['Bis XTRA', 600, 'bar'],
  ['Bala Fine tube', 300, 'bar'],
  ['Bala Fine big', 500, 'bar'],
  ['Stickadinho', 200, 'bar'],
  ['Bala Halls', 400, 'bar'],
  ['Chiclete Trident', 500, 'bar'],
  ['Tubies', 500, 'bar'],
]

// Bancos criados nas versões anteriores tinham CHECK (debito|credito) na forma de pagamento.
// O SQLite não permite alterar um CHECK, então a tabela é recriada (os dados são copiados).
function migrarComandasSemCheck(db) {
  const colunas =
    'id, numero, data, cliente, tipo, status, forma_pagamento, obs, chamadas, criado_em, liberado_em, pronto_em, retirado_em'
  db.exec('PRAGMA foreign_keys = OFF;')
  try {
    db.exec('BEGIN')
    db.exec(`CREATE TABLE comandas_nova ${COLUNAS_COMANDAS}`)
    db.exec(`INSERT INTO comandas_nova (${colunas}) SELECT ${colunas} FROM comandas`)
    db.exec('DROP TABLE comandas')
    db.exec('ALTER TABLE comandas_nova RENAME TO comandas')
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  } finally {
    db.exec('PRAGMA foreign_keys = ON;')
  }
}

export async function abrirBanco(caminho) {
  fs.mkdirSync(path.dirname(caminho), { recursive: true })

  let db
  let motor
  try {
    const { default: Database } = await import('better-sqlite3')
    db = new Database(caminho)
    motor = 'better-sqlite3'
  } catch {
    const { DatabaseSync } = await import('node:sqlite')
    db = new DatabaseSync(caminho)
    motor = 'node:sqlite'
  }

  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA foreign_keys = ON;')
  db.exec(SCHEMA)

  const { sql: sqlComandas } = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'comandas'").get()
  if (/forma_pagamento[^,]*CHECK/i.test(sqlComandas)) {
    migrarComandasSemCheck(db)
    db.exec(SCHEMA) // recria os índices que acompanhavam a tabela antiga
  }

  // Executa várias alterações como uma só: ou grava tudo, ou não grava nada.
  const transacao = (fn) => {
    db.exec('BEGIN')
    try {
      const resultado = fn()
      db.exec('COMMIT')
      return resultado
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }

  const { total } = db.prepare('SELECT COUNT(*) AS total FROM produtos').get()
  if (total === 0) {
    const ins = db.prepare('INSERT INTO produtos (nome, preco_centavos, setor, criado_em) VALUES (?,?,?,?)')
    transacao(() => PRODUTOS_INICIAIS.forEach(([n, p, s]) => ins.run(n, p, s, agora())))
  }

  return { db, transacao, motor }
}
