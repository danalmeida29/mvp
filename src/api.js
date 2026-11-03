// =============================================================================
// api.js — TODAS as chamadas ao servidor ficam aqui (uma função por rota).
// Se criar uma rota nova em server/index.js, crie a chamada correspondente abaixo.
// Erros do servidor viram "throw new Error(mensagem)" e são mostrados na tela.
// =============================================================================
async function req(url, metodo = 'GET', corpo) {
  const r = await fetch(url, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const json = await r.json()
  if (!r.ok) throw new Error(json.erro || 'Erro')
  return json
}

export const api = {
  // produtos
  produtos: () => req('/api/produtos'),
  criarProduto: (d) => req('/api/produtos', 'POST', d),
  editarProduto: (id, d) => req(`/api/produtos/${id}`, 'PUT', d),
  removerProduto: (id) => req(`/api/produtos/${id}`, 'DELETE'),
  // comandas
  comandas: () => req('/api/comandas'),
  criarComanda: (d) => req('/api/comandas', 'POST', d),
  liberar: (id, tipo) => req(`/api/comandas/${id}/liberar`, 'POST', { tipo }),
  chamar: (id) => req(`/api/comandas/${id}/chamar`, 'POST'),
  entregar: (id) => req(`/api/comandas/${id}/entregar`, 'POST'),
  cancelar: (id) => req(`/api/comandas/${id}/cancelar`, 'POST'),
  pagamento: (id, forma) => req(`/api/comandas/${id}/pagamento`, 'POST', { forma }),
  // itens (cozinha/bar)
  itemPronto: (id) => req(`/api/itens/${id}/pronto`, 'POST'),
  itemDesfazer: (id) => req(`/api/itens/${id}/desfazer`, 'POST'),
  // edição de produtos em massa (Excel)
  urlProdutosXlsx: '/api/produtos.xlsx',
  async importarProdutos(arquivo, desativar) {
    const r = await fetch(`/api/produtos/importar?desativar=${desativar ? 1 : 0}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: arquivo,
    })
    const json = await r.json()
    if (!r.ok) throw new Error(json.erro || 'Erro ao importar')
    return json
  },
  // apaga todas as comandas (somente para testes)
  zerar: () => req('/api/admin/zerar', 'POST', { confirmar: 'ZERAR' }),
  // relatório
  resumo: (data) => req(`/api/resumo?data=${data}`),
  urlRelatorio: (data) => `/api/relatorio.xlsx?data=${data}`,
}
