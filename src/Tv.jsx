// =============================================================================
// Tv.jsx — TELA DA TV (/tv)
// Coluna "PRONTO PARA RETIRAR": comandas prontas que JÁ FORAM CHAMADAS (chamadas > 0).
// Coluna "Em preparo": comandas em preparo + prontas que ainda não foram chamadas.
// Quando o campo "chamadas" de uma comanda aumenta (botão "Chamar cliente" da tela
// /retirada ou do painel), toca o bip, mostra o nome em tela cheia e fala o nome.
// Reservas NÃO aparecem na TV.
// ONDE MEXER: texto falado -> função processarFila(); visual -> styles.css (".tv").
// =============================================================================
import { useEffect, useRef, useState } from 'react'
import { bip, criarAudio, falar } from './audio.js'
import { fmtNumero } from './util.js'
import { useComandas } from './usePolling.js'

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

export default function Tv() {
  const { dados: comandas } = useComandas(2500)
  const [somAtivo, setSomAtivo] = useState(false)
  const [chamando, setChamando] = useState(null)
  const [hora, setHora] = useState('')

  const audio = useRef(null)
  const anterior = useRef(null) // chamadas já vistas por comanda
  const fila = useRef([])
  const falando = useRef(false)

  useEffect(() => {
    const atualizar = () => setHora(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))
    atualizar()
    const t = setInterval(atualizar, 10000)
    return () => clearInterval(t)
  }, [])

  async function processarFila() {
    if (falando.current) return
    falando.current = true
    while (fila.current.length) {
      const c = fila.current.shift()
      setChamando(c)
      await bip(audio.current)
      await falar(`${c.cliente}, seu pedido está pronto. Retire no balcão.`)
      await esperar(2500)
      setChamando(null)
      await esperar(500)
    }
    falando.current = false
  }

  // Detecta novas chamadas sempre que a lista muda
  useEffect(() => {
    const prontos = comandas.filter((c) => c.status === 'pronto')
    const atual = {}
    prontos.forEach((c) => { atual[c.id] = c.chamadas })
    if (anterior.current !== null) {
      prontos.forEach((c) => {
        if ((c.chamadas || 0) > (anterior.current[c.id] || 0)) fila.current.push(c)
      })
      processarFila()
    }
    anterior.current = atual
  }, [comandas]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if ('speechSynthesis' in window) window.speechSynthesis.getVoices() }, [])

  const prontos = comandas.filter((c) => c.status === 'pronto' && c.chamadas > 0)
  const preparo = comandas.filter((c) => c.status === 'preparo' || (c.status === 'pronto' && c.chamadas === 0))

  return (
    <div className="tv">
      {!somAtivo && (
        <div className="ativar" onClick={() => { audio.current = criarAudio(); setSomAtivo(true) }}>
          🔊 Clique aqui (OK no controle) para ativar o som da TV
        </div>
      )}
      {chamando && (
        <div className="chamada">
          <div className="t1">🍽️ PEDIDO PRONTO!</div>
          <div className="nome">{chamando.cliente}</div>
          <div className="t2">Retire no balcão</div>
        </div>
      )}
      <header><span>🍽️ Retirada de Pedidos</span><span>{hora}</span></header>
      <div className="colunas">
        <div className="col prontos">
          <h2>✅ PRONTO PARA RETIRAR</h2>
          {prontos.length
            ? prontos.map((c) => <div className="item" key={c.id}><small>Nº {fmtNumero(c.numero)}</small>{c.cliente}</div>)
            : <div className="vazio">Nenhum pedido pronto no momento</div>}
        </div>
        <div className="col preparo">
          <h2>⏳ Em preparo</h2>
          {preparo.length
            ? preparo.map((c) => <div className="item" key={c.id}>Nº {fmtNumero(c.numero)} – {c.cliente}</div>)
            : <div className="vazio">—</div>}
        </div>
      </div>
    </div>
  )
}
