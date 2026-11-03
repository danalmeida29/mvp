// =============================================================================
// RetiradaTela.jsx — PEDIDOS PRONTOS PARA ENTREGA (/retirada)
// Tela da pessoa da ÁREA DE RETIRADA. Fluxo:
//   1. Cozinha e Bebidas marcam seus itens; quando TUDO da comanda está pronto, ela aparece aqui
//      (assim o cliente só é chamado quando o pedido completo está no balcão).
//   2. Clique em "📢 Chamar cliente": a TV toca o aviso e fala o nome ("Chamar de novo" repete).
//   3. Entregou? Clique em "✔ Entregue" (final: não tem como voltar).
// Também mostra "Ainda em preparo" com quantos itens faltam e em qual setor.
// Pagamento: a entrega exige débito/crédito/Pix/dinheiro definido (pode escolher aqui).
// Toca um bip quando um pedido novo chega na retirada (clique em "Ativar aviso sonoro").
// ONDE MEXER: o que aparece em cada cartão -> JSX abaixo; visual -> ".retirada" no styles.css.
// =============================================================================
import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { bip, criarAudio } from './audio.js'
import { PAGAMENTOS, SETORES, TIPOS, brl, fmtNumero, hora } from './util.js'
import { useComandas } from './usePolling.js'

export default function RetiradaTela() {
  const { dados: comandas, erro, recarregar } = useComandas(2500)
  const [aviso, setAviso] = useState('')
  const [somAtivo, setSomAtivo] = useState(false)
  const audio = useRef(null)
  const vistas = useRef(null)

  const prontas = comandas
    .filter((c) => c.status === 'pronto')
    .sort((a, b) => (a.pronto_em || '').localeCompare(b.pronto_em || '') || a.id - b.id)
  const emPreparo = comandas.filter((c) => c.status === 'preparo')

  // bip quando chega um pedido novo na retirada
  useEffect(() => {
    const ids = new Set(prontas.map((c) => c.id))
    if (vistas.current && [...ids].some((id) => !vistas.current.has(id))) bip(audio.current)
    vistas.current = ids
  }, [comandas]) // eslint-disable-line react-hooks/exhaustive-deps

  async function acao(fn) {
    try { await fn(); recarregar() } catch (e) { setAviso(e.message); setTimeout(() => setAviso(''), 6000) }
  }

  return (
    <div className="retirada">
      <header>
        <h1>🛎️ Pedidos prontos para entrega</h1>
        <span>
          {prontas.length} pronto(s){' '}
          {!somAtivo && <button onClick={() => { audio.current = criarAudio(); setSomAtivo(true) }}>🔔 Ativar aviso sonoro</button>}
        </span>
      </header>
      <main>
        {prontas.length === 0 && <p className="vazio">Nenhum pedido pronto na retirada agora.</p>}
        <div className="grade-setor">
          {prontas.map((c) => (
            <div key={c.id} className={`cartao-setor tipo-${c.tipo}`}>
              <div className="topo">
                <span className="numero">Nº {fmtNumero(c.numero)}</span>
                <span className="cli">{c.cliente}</span>
                <span className={`selo ${c.tipo}`}>{TIPOS[c.tipo]}</span>
              </div>
              <div className="hora">
                pronto às {hora(c.pronto_em)}
                {c.chamadas > 0 && <b> • chamado {c.chamadas}x</b>}
              </div>
              {c.itens.map((i) => (
                <div key={i.id} className="linha-item pequeno">
                  <span className="qtd">{i.quantidade}x</span>
                  <span className="desc">{i.nome}{i.detalhe && <em> — {i.detalhe}</em>}</span>
                </div>
              ))}
              {c.obs && <div className="obs">Obs: {c.obs}</div>}
              <div className="linha-total">
                <b>{brl(c.subtotal_centavos)}</b>
                <select value={c.forma_pagamento || ''} onChange={(e) => acao(() => api.pagamento(c.id, e.target.value))}>
                  <option value="">Pagamento: a definir</option>
                  {Object.entries(PAGAMENTOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="acoes">
                <button className="laranja grande" onClick={() => acao(() => api.chamar(c.id))}>
                  📢 {c.chamadas > 0 ? 'Chamar de novo' : 'Chamar cliente'}
                </button>
                <button className="verde grande" onClick={() => acao(() => api.entregar(c.id))}>✔ Entregue</button>
              </div>
            </div>
          ))}
        </div>

        {emPreparo.length > 0 && (
          <>
            <h2>⏳ Ainda em preparo ({emPreparo.length})</h2>
            <div className="espera">
              {emPreparo.map((c) => {
                const faltam = c.itens.filter((i) => i.status === 'pendente')
                const setores = [...new Set(faltam.map((i) => SETORES[i.setor]))].join(' e ')
                return (
                  <div key={c.id} className="espera-item">
                    <b>Nº {fmtNumero(c.numero)} — {c.cliente}</b>
                    <span>faltam {faltam.length} de {c.itens.length} itens ({setores})</span>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </main>
      {(aviso || erro) && <div id="msg">{aviso || erro}</div>}
    </div>
  )
}
