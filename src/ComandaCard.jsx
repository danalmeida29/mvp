// =============================================================================
// ComandaCard.jsx — CARTÃO DE UMA COMANDA NO PAINEL ADM
// Botões por status (regra de cada status está em server/servicos.js):
//   reserva  : Preparar (Local) | Preparar (Viagem) | Cancelar | Imprimir
//   preparo  : (aguardando cozinha/bar) Cancelar | Imprimir
//   pronto   : Chamar cliente (TV) | Entregue/Retirado | Cancelar | Imprimir
//              (a pessoa da área de retirada faz o mesmo na tela /retirada)
//   retirado / cancelada : SOMENTE Imprimir (final — não existe botão de voltar)
// A forma de pagamento pode ser trocada até a entrega.
// =============================================================================
import { api } from './api.js'
import { PAGAMENTOS, SETORES, TIPOS, brl, fmtNumero, hora } from './util.js'

const ROTULO_STATUS = {
  reserva: 'Reserva', preparo: 'Em preparo', pronto: 'Pronto', retirado: 'Entregue', cancelada: 'Cancelada',
}

export default function ComandaCard({ c, onAcao, onImprimir }) {
  const final = c.status === 'retirado' || c.status === 'cancelada'
  const prontos = c.itens.filter((i) => i.status === 'pronto').length

  return (
    <div className={`card ${c.status}`}>
      <div className="num">
        Nº {fmtNumero(c.numero)} • {hora(c.criado_em)} • <b>{ROTULO_STATUS[c.status]}</b>
        <span className={`selo ${c.tipo}`}>{TIPOS[c.tipo]}</span>
      </div>
      <div className="nome">{c.cliente}</div>

      <ul className="itens-card">
        {c.itens.map((i) => (
          <li key={i.id} className={i.status === 'pronto' && c.status === 'preparo' ? 'ok' : ''}>
            {c.status === 'preparo' && (i.status === 'pronto' ? '✅ ' : '⏳ ')}
            {i.quantidade}x {i.nome}{i.detalhe && <em> ({i.detalhe})</em>}
            <span className="setor-tag">{SETORES[i.setor]}</span>
            <span className="preco">{brl(i.quantidade * i.preco_centavos)}</span>
          </li>
        ))}
      </ul>
      {c.obs && <div className="obs">Obs: {c.obs}</div>}
      {c.status === 'preparo' && <div className="progresso">{prontos}/{c.itens.length} itens prontos</div>}

      <div className="linha-total">
        <b>Subtotal: {brl(c.subtotal_centavos)}</b>
        <select
          value={c.forma_pagamento || ''}
          disabled={final}
          onChange={(e) => onAcao(() => api.pagamento(c.id, e.target.value))}
        >
          <option value="">Pagamento: a definir</option>
          {Object.entries(PAGAMENTOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="acoes">
        {c.status === 'reserva' && (
          <>
            <button className="verde" onClick={() => onAcao(() => api.liberar(c.id, 'local'))}>▶ Preparar (no local)</button>
            <button className="laranja" onClick={() => onAcao(() => api.liberar(c.id, 'viagem'))}>▶ Preparar (viagem)</button>
          </>
        )}
        {c.status === 'pronto' && (
          <>
            <button className="laranja" onClick={() => onAcao(() => api.chamar(c.id))}>📢 {c.chamadas > 0 ? 'Chamar de novo' : 'Chamar cliente'}</button>
            <button className="verde" onClick={() => onAcao(() => api.entregar(c.id))}>✔ Entregue / Retirado</button>
          </>
        )}
        {!final && (
          <button className="vermelho" onClick={() => window.confirm('Cancelar esta comanda?') && onAcao(() => api.cancelar(c.id))}>
            Cancelar
          </button>
        )}
        <button className="cinza" onClick={() => onImprimir(c)}>🖨️ Imprimir</button>
      </div>
    </div>
  )
}
