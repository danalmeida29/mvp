// =============================================================================
// NovaComanda.jsx — FORMULÁRIO PARA ANOTAR UM PEDIDO (aba "Comandas" do painel)
// Passo a passo da tela:
//   1. Nome do cliente
//   2. Tipo: Reserva (fica em espera) | Viagem | Consumir no local (já vai para o preparo)
//   3. Toque nos produtos (lado esquerdo) para adicioná-los à comanda
//   4. Na comanda: ajuste a quantidade (+ / −), escreva o detalhe (ex.: "salgado de frango")
//      ou remova o item (✕). O subtotal é calculado na hora.
//   5. Escolha a forma de pagamento (pode deixar "a definir") e salve.
// Estado "linhas" = itens da comanda: {produto_id, nome, preco_centavos, setor, quantidade, detalhe}
// ONDE MEXER: ao tocar no MESMO produto, aumenta a quantidade se a linha não tiver detalhe
//             (função adicionar()).
// =============================================================================
import { useState } from 'react'
import { api } from './api.js'
import { PAGAMENTOS, SETORES, TIPOS, brl } from './util.js'

export default function NovaComanda({ produtos, onCriada, onErro }) {
  const [cliente, setCliente] = useState('')
  const [tipo, setTipo] = useState('local')
  const [linhas, setLinhas] = useState([])
  const [busca, setBusca] = useState('')
  const [pagamento, setPagamento] = useState('')
  const [obs, setObs] = useState('')
  const [abrirImpressao, setAbrirImpressao] = useState(true)
  const [salvando, setSalvando] = useState(false)

  const subtotal = linhas.reduce((s, l) => s + l.quantidade * l.preco_centavos, 0)

  function adicionar(p) {
    setLinhas((atual) => {
      const i = atual.findIndex((l) => l.produto_id === p.id && !l.detalhe)
      if (i >= 0) return atual.map((l, k) => (k === i ? { ...l, quantidade: Math.min(99, l.quantidade + 1) } : l))
      return [...atual, { produto_id: p.id, nome: p.nome, preco_centavos: p.preco_centavos, setor: p.setor, quantidade: 1, detalhe: '' }]
    })
  }
  const alterar = (idx, campos) => setLinhas((a) => a.map((l, k) => (k === idx ? { ...l, ...campos } : l)))
  const mudarQtd = (idx, delta) =>
    setLinhas((a) => a.map((l, k) => (k === idx ? { ...l, quantidade: Math.max(1, Math.min(99, l.quantidade + delta)) } : l)))
  const remover = (idx) => setLinhas((a) => a.filter((_, k) => k !== idx))

  async function salvar() {
    setSalvando(true)
    try {
      const nova = await api.criarComanda({
        cliente, tipo, forma_pagamento: pagamento, obs,
        itens: linhas.map((l) => ({ produto_id: l.produto_id, quantidade: l.quantidade, detalhe: l.detalhe })),
      })
      setCliente(''); setLinhas([]); setObs(''); setPagamento(''); setBusca('')
      onCriada(nova, abrirImpressao)
    } catch (e) {
      onErro(e.message)
    } finally {
      setSalvando(false)
    }
  }

  const filtrados = produtos.filter((p) => p.nome.toLowerCase().includes(busca.toLowerCase()))

  return (
    <div className="nova">
      <div className="nova-produtos">
        <input className="busca" placeholder="🔎 Buscar produto..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        {['cozinha', 'bar'].map((setor) => {
          const lista = filtrados.filter((p) => p.setor === setor)
          if (!lista.length) return null
          return (
            <div key={setor}>
              <h3>{setor === 'cozinha' ? '🍳' : '☕'} {SETORES[setor]}</h3>
              <div className="grade-produtos">
                {lista.map((p) => (
                  <button key={p.id} className={`produto ${setor}`} onClick={() => adicionar(p)}>
                    <span>{p.nome}</span><small>{brl(p.preco_centavos)}</small>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
        {produtos.length === 0 && <p className="vazio">Cadastre produtos na aba "Produtos".</p>}
      </div>

      <div className="nova-comanda">
        <h3>Nova comanda</h3>
        <input placeholder="Nome do cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} autoComplete="off" />
        <div className="tipos">
          {Object.entries(TIPOS).map(([k, v]) => (
            <button key={k} className={`tipo ${k} ${tipo === k ? 'ativo' : ''}`} onClick={() => setTipo(k)}>{v}</button>
          ))}
        </div>

        <div className="linhas">
          {linhas.length === 0 && <p className="vazio">Toque nos produtos para adicionar.</p>}
          {linhas.map((l, idx) => (
            <div className="linha-comanda" key={idx}>
              <div className="l1">
                <b>{l.nome}</b>
                <span>{brl(l.quantidade * l.preco_centavos)}</span>
                <button className="vermelho mini" title="Remover" onClick={() => remover(idx)}>✕</button>
              </div>
              <div className="l2">
                <div className="qtd-ctrl">
                  <button className="mini" onClick={() => mudarQtd(idx, -1)}>−</button>
                  <b>{l.quantidade}</b>
                  <button className="mini" onClick={() => mudarQtd(idx, +1)}>+</button>
                </div>
                <input
                  placeholder="Detalhe (ex.: salgado de frango)"
                  value={l.detalhe}
                  maxLength={80}
                  onChange={(e) => alterar(idx, { detalhe: e.target.value })}
                />
              </div>
            </div>
          ))}
        </div>

        <input placeholder="Observação (opcional)" value={obs} onChange={(e) => setObs(e.target.value)} />
        <select value={pagamento} onChange={(e) => setPagamento(e.target.value)}>
          <option value="">Pagamento: a definir</option>
          {Object.entries(PAGAMENTOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label className="check">
          <input type="checkbox" checked={abrirImpressao} onChange={(e) => setAbrirImpressao(e.target.checked)} />
          Abrir a comanda para imprimir ao salvar
        </label>
        <div className="total-grande">Subtotal: {brl(subtotal)}</div>
        <button className="verde grande" disabled={salvando} onClick={salvar}>Salvar comanda</button>
      </div>
    </div>
  )
}
