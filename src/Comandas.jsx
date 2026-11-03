// =============================================================================
// Comandas.jsx — ABA "COMANDAS" DO PAINEL
// Formulário de nova comanda + listas por situação:
//   Reservas (em espera)  ->  Em preparo  ->  Prontos (na área de retirada)  ->  Finalizadas
// "Finalizadas" = entregues e canceladas do dia (somente consulta/impressão).
// =============================================================================
import ComandaCard from './ComandaCard.jsx'
import NovaComanda from './NovaComanda.jsx'

function Secao({ titulo, itens, onAcao, onImprimir, vazio = 'nenhuma' }) {
  return (
    <>
      <h2>{titulo} ({itens.length})</h2>
      <div className="lista">
        {itens.length
          ? itens.map((c) => <ComandaCard key={c.id} c={c} onAcao={onAcao} onImprimir={onImprimir} />)
          : <span className="vazio">{vazio}</span>}
      </div>
    </>
  )
}

export default function Comandas({ comandas, produtos, onAcao, onImprimir, onCriada, onErro }) {
  const por = (...s) => comandas.filter((c) => s.includes(c.status))
  return (
    <>
      <NovaComanda produtos={produtos} onCriada={onCriada} onErro={onErro} />
      <Secao titulo="📌 Reservas (em espera)" itens={por('reserva')} onAcao={onAcao} onImprimir={onImprimir} />
      <Secao titulo="🔥 Em preparo" itens={por('preparo')} onAcao={onAcao} onImprimir={onImprimir} />
      <Secao titulo="✅ Prontos (na área de retirada)" itens={por('pronto')} onAcao={onAcao} onImprimir={onImprimir} />
      <Secao titulo="📦 Entregues / canceladas" itens={por('retirado', 'cancelada').reverse()} onAcao={onAcao} onImprimir={onImprimir} />
    </>
  )
}
