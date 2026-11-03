# Sistema de Almoço / Comandas — Documentação técnica

Guia para **manutenção e evolução** do sistema. Todos os arquivos de código também têm um
comentário no topo explicando o que existe neles.

## 1. Visão geral

Node.js (Express) + SQLite no servidor, React (Vite) nas telas. O notebook roda o servidor;
as outras telas (TV, cozinha, bar) abrem no navegador pela rede local.

| Tela | Endereço | Para quem |
|------|----------|-----------|
| Painel ADM | `/` | caixa/administração: anotar comandas, produtos, relatório |
| Cozinha | `/cozinha` | itens do setor cozinha (almoço, lanches, salgados...) |
| Bebidas | `/bebidas` (ou `/bar`) | itens do setor bebidas (cafés, chás, refrigerantes...) |
| Retirada | `/retirada` | **pedidos prontos para entrega**: quem está na retirada chama o cliente e entrega |
| TV | `/tv` | mostra e fala o nome de quem foi chamado |

> O setor de bebidas se chama `bar` no banco e no código (evita migração), mas aparece como
> **"Bebidas"** nas telas e planilhas. Para renomear (ex.: "Copa"): `src/util.js` (`SETORES.bar`),
> `server/relatorio.js` e `server/planilhaProdutos.js` (`ROTULO_SETOR`).

## 2. Estrutura de pastas

```
almoco-node/
├── package.json          dependências e comandos (npm start, npm run build, npm run dev)
├── vite.config.js        configuração do React (Vite)
├── index.html            página base do React
├── iniciar.bat           atalho Windows: instala, compila e inicia
├── produtos-cidade-cafe.xlsx  planilha do cardápio, pronta para "Importar planilha"
├── dados/almoco.db       BANCO DE DADOS (criado automaticamente). Fazer backup = copiar este arquivo
├── server/               BACK-END
│   ├── index.js          rotas HTTP (sem regra de negócio)
│   ├── servicos.js       REGRAS DE NEGÓCIO (status, validações, totais)
│   ├── db.js             tabelas SQLite + produtos de exemplo
│   ├── relatorio.js      gera o Excel do dia
│   ├── planilhaProdutos.js  Excel de produtos (baixar / importar em massa)
│   └── tempo.js          datas/horas
├── src/                  FRONT-END (React)
│   ├── main.jsx          escolhe a tela pelo endereço
│   ├── Painel.jsx        tela ADM (abas)  → Comandas.jsx / Produtos.jsx / Relatorio.jsx
│   ├── Comandas.jsx      formulário + listas de comandas
│   ├── NovaComanda.jsx   anotar pedido (produtos, quantidade, detalhe, tipo, pagamento)
│   ├── ComandaCard.jsx   cartão da comanda e botões por status
│   ├── ImpressaoComanda.jsx  comanda para imprimir
│   ├── Produtos.jsx      cadastro de produtos/preços/setor + edição em massa (Excel)
│   ├── Relatorio.jsx     resumo do dia + download do Excel
│   ├── SetorTela.jsx     telas Cozinha e Bebidas
│   ├── RetiradaTela.jsx  tela de pedidos prontos para entrega (chama o cliente)
│   ├── Tv.jsx            tela da TV
│   ├── api.js            todas as chamadas ao servidor
│   ├── usePolling.js     atualização automática das telas
│   ├── audio.js          bip e voz
│   ├── util.js           formatação de dinheiro e rótulos
│   └── styles.css        todo o visual
└── dist/                 React compilado (gerado por `npm run build`; não editar)
```

## 3. Fluxo de uma comanda

```
 Tipo RESERVA ──► [reserva] ──(botão "Preparar no local/viagem")──┐
 Tipo VIAGEM / LOCAL ─────────────────────────────────────────────┴─► [preparo]
 [preparo] ──(cozinha e bar marcam TODOS os itens como prontos)──► [pronto]  (TV chama o cliente)
 [pronto]  ──(botão "Entregue / Retirado")──► [retirado]   FINAL
 qualquer status não final ──(Cancelar)──► [cancelada]     FINAL
```

* **Reserva**: fica "em espera" e não aparece na cozinha/bebidas/TV até ser liberada.
* **Em preparo**: aparece nas telas de cozinha/bebidas conforme o **setor de cada item**.
* **Pronto**: automático quando o último item (de qualquer setor) é marcado. A comanda passa a
  aparecer na tela **/retirada**. **A TV não chama sozinha.**
* **Chamar cliente**: a pessoa da retirada clica em "📢 Chamar cliente" (`chamadas` passa de 0 para 1)
  e a TV toca o aviso e fala o nome. "Chamar de novo" repete. Na TV, o nome só vai para a coluna
  "Pronto para retirar" depois de chamado; antes disso fica em "Em preparo".
* **Entregue / Cancelada** são **finais**: o servidor recusa qualquer alteração (erro 409).
* Para entregar é obrigatório ter a forma de pagamento definida (débito, crédito, Pix ou dinheiro).
* Número da comanda: reinicia em **001** a cada dia (mostrado com 3 dígitos).

## 4. Banco de dados (SQLite — `dados/almoco.db`)

* `produtos` — `nome`, `preco_centavos`, `setor` (cozinha|bar), `ativo`.
* `comandas` — `numero` (reinicia a cada dia; exibido como 001, 002...), `cliente`, `tipo`, `status`, `forma_pagamento`,
  `obs`, `chamadas` (a TV toca o aviso quando aumenta), horários (`criado_em`, `liberado_em`,
  `pronto_em`, `retirado_em`).
* `itens` — itens da comanda com **cópia** de nome/preço/setor da época da venda,
  `quantidade`, `detalhe` (ex.: "salgado de frango") e `status` (pendente|pronto).

**Os dados NÃO são apagados no dia seguinte.** Comandas entregues ficam guardadas para sempre
(histórico e relatório de qualquer dia). Comandas ainda abertas (reserva, preparo, pronto) de
dias anteriores continuam aparecendo no painel. Para limpar dados de **teste**, use
Relatório → "Área de testes" (apaga todas as comandas e volta a numeração para 001; produtos ficam).

Valores em dinheiro são guardados em **centavos** (inteiros). Para consultar o banco manualmente
use o programa gratuito *DB Browser for SQLite* abrindo `dados/almoco.db`.

## 5. API (resumo — lista completa no topo de `server/index.js`)

`GET/POST /api/produtos`, `PUT/DELETE /api/produtos/:id` · `GET/POST /api/comandas` ·
`POST /api/comandas/:id/{liberar|chamar|entregar|cancelar|pagamento}` ·
`POST /api/itens/:id/{pronto|desfazer}` · `GET /api/resumo?data=` · `GET /api/relatorio.xlsx?data=` ·
`GET /api/produtos.xlsx` · `POST /api/produtos/importar` · `POST /api/admin/zerar`

## 5.1 Edição de produtos em massa (sem mexer no banco)

Aba **Produtos → Edição em massa pelo Excel**:
1. **Baixar planilha de produtos** (colunas: Produto, Preço (R$), Setor = Cozinha ou Bebidas).
2. Edite no Excel: mude preços, nomes, acrescente linhas novas.
3. **Importar planilha**. Regras: mesmo nome (sem diferenciar maiúsculas) = atualiza preço/setor;
   nome novo = cria; se marcar "Esconder os produtos que não estão na planilha", os ausentes são
   desativados. Se houver erro em alguma linha, **nada** é alterado e a mensagem diz a linha.
Comandas antigas não mudam (guardam nome e preço da época).
O arquivo `produtos-cidade-cafe.xlsx` já traz o cardápio atual para importar.
(Acesso direto ao banco é opcional: programa *DB Browser for SQLite* abrindo `dados/almoco.db`.)

## 6. Relatório em Excel

Gerado em `server/relatorio.js`, 3 abas: **Resumo** (total, débito, crédito, Pix, dinheiro, ticket médio, vendas por
produto), **Comandas**, **Itens**. "Vendido no dia" = comandas **entregues** naquele dia.

## 7. "Quero mudar X — onde mexo?"

| Quero... | Onde |
|----------|------|
| Mudar uma regra (ex.: não exigir pagamento para entregar) | `server/servicos.js` → `entregar()` |
| Mudar quando a comanda fica "pronta" | `server/servicos.js` → `marcarItemPronto()` |
| Adicionar campo na comanda (ex.: número da mesa) | `db.js` (coluna + migração), `servicos.js` → `criarComanda()`, `NovaComanda.jsx`, `ComandaCard.jsx` |
| Nova forma de pagamento | `servicos.js` (`PAGAMENTOS`), `util.js` (`PAGAMENTOS`), `relatorio.js` (`ROTULO_PAG`) — sem migração de banco |
| Fazer a TV chamar sozinha de novo (sem a tela de retirada) | `servicos.js` → `marcarItemPronto()` (somar `chamadas`) |
| Mudar o formato do número da comanda | `src/util.js` → `fmtNumero()` e `relatorio.js` (`FORMATO_NUMERO`) |
| Entrega na mesa em vez de chamar | `Tv.jsx` (texto falado) e `servicos.js` (novo status, ex.: "entregando") |
| Mudar frase falada / visual da TV | `Tv.jsx` / `styles.css` (seção 6) |
| Mudar layout da comanda impressa | `ImpressaoComanda.jsx` e `styles.css` (seção 7) |
| Novo setor (ex.: "sobremesas") | `db.js` (CHECK de setor — exige recriar as tabelas `produtos` e `itens`), `servicos.js` (`SETORES`), `util.js`, nova linha em `main.jsx` e em `server/index.js` |
| Novo relatório (semana/mês) | `servicos.js` → nova função como `resumoDia()` + `relatorio.js` + rota |
| Trocar porta | variável `PORT` (ex.: `set PORT=8080 && npm start`) |

## 8. Pontos de atenção / evolução futura

* **Sem login**: qualquer aparelho na rede acessa o painel ADM. Se precisar, adicionar senha
  nas rotas de produtos/relatório (`server/index.js`).
* **Adicionar itens a uma comanda já criada** ainda não existe (hoje cria-se outra comanda).
* **Entrega na mesa** está pendente de definição (hoje a TV só chama o cliente).
* **Backup**: copie `dados/almoco.db` periodicamente.
* **Bancos antigos** são atualizados sozinhos na abertura (`db.js` → `migrarComandasSemCheck`).
* **Doces e itens sem preparo** (balas, chocolates) estão no setor Bebidas: quem atende lá marca
  "Pronto". Se atrapalhar, crie um setor "balcão" cujos itens já nascem prontos.
* **Banco**: usa `better-sqlite3` quando instalado; senão o SQLite embutido do Node (22.13+).
