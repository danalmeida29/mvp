// =============================================================================
// Painel.jsx — TELA DO ADM (/)  — "casca" com 3 abas
//   Comandas  -> Comandas.jsx   (anotar pedidos e acompanhar as comandas)
//   Produtos  -> Produtos.jsx   (cadastro de produtos e preços)
//   Relatório -> Relatorio.jsx  (resumo e Excel do dia)
// Este arquivo guarda o que é compartilhado entre as abas: lista de produtos, comandas
// (atualizadas sozinhas a cada 4s), mensagens de erro e a janela de impressão.
// "executar(fn)" roda uma ação na API, mostra o erro (se houver) e recarrega a lista.
// =============================================================================
import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import Comandas from './Comandas.jsx'
import ImpressaoComanda from './ImpressaoComanda.jsx'
import Produtos from './Produtos.jsx'
import Relatorio from './Relatorio.jsx'
import { useComandas } from './usePolling.js'

export default function Painel() {
  const { dados: comandas, erro, recarregar } = useComandas(4000)
  const [produtos, setProdutos] = useState([])
  const [aba, setAba] = useState('comandas')
  const [aviso, setAviso] = useState('')
  const [imprimindo, setImprimindo] = useState(null)

  const carregarProdutos = useCallback(() => api.produtos().then(setProdutos).catch((e) => mostrar(e.message)), [])
  useEffect(() => { carregarProdutos() }, [carregarProdutos])

  function mostrar(msg) {
    setAviso(msg)
    setTimeout(() => setAviso(''), 6000)
  }

  async function executar(fn) {
    try { await fn(); recarregar() } catch (e) { mostrar(e.message) }
  }

  function aoCriar(comanda, abrirImpressao) {
    recarregar()
    if (abrirImpressao) setImprimindo(comanda)
  }

  return (
    <div className="painel">
      <header>
        <h1>🍽️ Painel do Estabelecimento</h1>
        <span className="links">
          <a href="/cozinha" target="_blank" rel="noreferrer">🍳 Cozinha</a>
          <a href="/bebidas" target="_blank" rel="noreferrer">☕ Bebidas</a>
          <a href="/retirada" target="_blank" rel="noreferrer">🛎️ Retirada</a>
          <a href="/tv" target="_blank" rel="noreferrer">📺 TV</a>
        </span>
      </header>
      <nav className="abas">
        {[['comandas', '🧾 Comandas'], ['produtos', '📋 Produtos'], ['relatorio', '📊 Relatório']].map(([k, v]) => (
          <button key={k} className={aba === k ? 'ativa' : ''} onClick={() => setAba(k)}>{v}</button>
        ))}
      </nav>
      <main>
        {aba === 'comandas' && (
          <Comandas comandas={comandas} produtos={produtos} onAcao={executar} onImprimir={setImprimindo}
            onCriada={aoCriar} onErro={mostrar} />
        )}
        {aba === 'produtos' && <Produtos produtos={produtos} onMudou={carregarProdutos} onErro={mostrar} />}
        {aba === 'relatorio' && <Relatorio onErro={mostrar} />}
      </main>
      {imprimindo && <ImpressaoComanda comanda={imprimindo} onFechar={() => setImprimindo(null)} />}
      {(aviso || erro) && <div id="msg">{aviso || erro}</div>}
    </div>
  )
}
