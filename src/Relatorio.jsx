// =============================================================================
// Relatorio.jsx — RELATÓRIO DO DIA (aba "Relatório" do painel, uso do ADM)
// Mostra o resumo (total, débito, crédito) e baixa o Excel completo do dia.
// "Vendido no dia" = comandas ENTREGUES naquele dia (não conta canceladas/reservas abertas).
// O arquivo é gerado em server/relatorio.js.
// No fim da tela há a "Área de testes": apaga TODAS as comandas e volta a numeração para 001
// (os produtos são mantidos). Não use com o sistema em operação real.
// =============================================================================
import { useEffect, useState } from 'react'
import { api } from './api.js'
import { PAGAMENTOS, brl } from './util.js'

const hojeISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function Relatorio({ onErro }) {
  async function zerar() {
    const texto = window.prompt('ATENÇÃO: isto apaga TODAS as comandas (incluindo as de relatórios).\nOs produtos são mantidos.\n\nPara confirmar, digite ZERAR:')
    if (texto !== 'ZERAR') return
    try { await api.zerar(); window.location.reload() } catch (e) { onErro(e.message) }
  }

  const [data, setData] = useState(hojeISO())
  const [resumo, setResumo] = useState(null)

  useEffect(() => {
    api.resumo(data).then(setResumo).catch((e) => onErro(e.message))
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relatorio">
      <div className="form-produto">
        <label>Dia: <input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        <a className="botao-link" href={api.urlRelatorio(data)}>📥 Baixar relatório em Excel</a>
      </div>
      {resumo && (
        <div className="resumo-caixas">
          <div><small>Comandas entregues</small><b>{resumo.quantidade}</b></div>
          <div><small>Total vendido</small><b>{brl(resumo.total_centavos)}</b></div>
          {Object.entries(PAGAMENTOS).map(([k, v]) => (
            <div key={k}><small>{v}</small><b>{brl(resumo.por_pagamento[k] || 0)}</b></div>
          ))}
        </div>
      )}
      <p className="vazio">O Excel traz 3 abas: Resumo (totais e vendas por produto), Comandas e Itens.</p>

      <div className="zona-teste">
        <b>Área de testes</b>
        <span>Apaga todas as comandas e reinicia a numeração em 001. Os produtos continuam.</span>
        <button className="vermelho" onClick={zerar}>🗑️ Apagar todas as comandas (teste)</button>
      </div>
    </div>
  )
}
