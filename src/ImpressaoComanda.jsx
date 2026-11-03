// =============================================================================
// ImpressaoComanda.jsx — COMANDA PARA IMPRIMIR (janela de pré-visualização)
// O botão "Imprimir" usa window.print(). Pelo CSS (@media print em styles.css) só a
// área ".area-impressao" sai no papel — largura de 80mm (impressora térmica) ou A4.
// ONDE MEXER: layout/dados da comanda impressa -> JSX abaixo; tamanho do papel -> styles.css.
// =============================================================================
import { PAGAMENTOS, TIPOS, brl, fmtNumero } from './util.js'

export default function ImpressaoComanda({ comanda, onFechar }) {
  const [dia, mes, ano] = [comanda.data.slice(8, 10), comanda.data.slice(5, 7), comanda.data.slice(0, 4)]
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="area-impressao">
          <div className="c-titulo">COMANDA Nº {fmtNumero(comanda.numero)}</div>
          <div className="c-centro">{dia}/{mes}/{ano} — {comanda.criado_em.slice(11, 16)}</div>
          <hr />
          <div><b>Cliente:</b> {comanda.cliente}</div>
          <div><b>Tipo:</b> {TIPOS[comanda.tipo]}</div>
          <hr />
          {comanda.itens.map((i) => (
            <div className="c-item" key={i.id}>
              <span>{i.quantidade}x {i.nome}{i.detalhe ? ` (${i.detalhe})` : ''}</span>
              <span>{brl(i.quantidade * i.preco_centavos)}</span>
            </div>
          ))}
          <hr />
          <div className="c-item c-total"><span>SUBTOTAL</span><span>{brl(comanda.subtotal_centavos)}</span></div>
          <div><b>Pagamento:</b> {PAGAMENTOS[comanda.forma_pagamento] || 'A definir'}</div>
          {comanda.obs && <div><b>Obs:</b> {comanda.obs}</div>}
          <div className="c-centro c-rodape">Obrigado pela preferência!</div>
        </div>
        <div className="modal-botoes">
          <button onClick={() => window.print()}>🖨️ Imprimir</button>
          <button className="cinza" onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </div>
  )
}
