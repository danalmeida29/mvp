// =============================================================================
// SetorTela.jsx — TELAS DA COZINHA (/cozinha) E DE BEBIDAS (/bebidas)
// Mostra as comandas EM PREPARO que têm itens do setor, na ordem em que foram liberadas.
// Cada item tem o botão "✔ Pronto". Quando o último item da comanda (de qualquer setor)
// é marcado, o servidor muda a comanda para "pronto" e ela aparece na tela /retirada
// (a TV só chama o cliente quando a pessoa da retirada clicar em "Chamar cliente").
// Item marcado pode ser desfeito (↩) enquanto a comanda ainda estiver em preparo.
// Também toca um bip quando chega uma comanda nova (clique em "Ativar aviso sonoro").
// O setor de cada produto é definido no cadastro de produtos (aba Produtos do painel).
// ONDE MEXER: o que aparece em cada cartão -> função Cartao(); visual -> ".setor" no styles.css.
// =============================================================================
import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { bip, criarAudio } from './audio.js'
import { SETORES, TIPOS, fmtNumero, hora } from './util.js'
import { useComandas } from './usePolling.js'

function Cartao({ comanda, setor, onAcao }) {
  const meus = comanda.itens.filter((i) => i.setor === setor)
  const outros = comanda.itens.filter((i) => i.setor !== setor)
  const outroSetor = setor === 'cozinha' ? SETORES.bar : SETORES.cozinha
  return (
    <div className={`cartao-setor tipo-${comanda.tipo}`}>
      <div className="topo">
        <span className="numero">Nº {fmtNumero(comanda.numero)}</span>
        <span className="cli">{comanda.cliente}</span>
        <span className={`selo ${comanda.tipo}`}>{TIPOS[comanda.tipo]}</span>
      </div>
      <div className="hora">liberada às {hora(comanda.liberado_em)}</div>
      {meus.map((i) => (
        <div key={i.id} className={`linha-item ${i.status}`}>
          <span className="qtd">{i.quantidade}x</span>
          <span className="desc">{i.nome}{i.detalhe && <em> — {i.detalhe}</em>}</span>
          {i.status === 'pendente'
            ? <button className="verde" onClick={() => onAcao(() => api.itemPronto(i.id))}>✔ Pronto</button>
            : <button className="cinza" title="Desfazer" onClick={() => onAcao(() => api.itemDesfazer(i.id))}>↩</button>}
        </div>
      ))}
      {comanda.obs && <div className="obs">Obs: {comanda.obs}</div>}
      {outros.length > 0 && (
        <div className="outro-setor">
          {outroSetor}: {outros.filter((i) => i.status === 'pronto').length}/{outros.length} itens prontos
        </div>
      )}
    </div>
  )
}

export default function SetorTela({ setor }) {
  const { dados: comandas, erro, recarregar } = useComandas(3000)
  const [aviso, setAviso] = useState('')
  const audio = useRef(null)
  const [somAtivo, setSomAtivo] = useState(false)
  const vistas = useRef(null)

  const fila = comandas
    .filter((c) => c.status === 'preparo' && c.itens.some((i) => i.setor === setor))
    .sort((a, b) => (a.liberado_em || '').localeCompare(b.liberado_em || '') || a.id - b.id)

  // bip quando entra uma comanda nova na fila deste setor
  useEffect(() => {
    const ids = new Set(fila.map((c) => c.id))
    if (vistas.current && [...ids].some((id) => !vistas.current.has(id))) bip(audio.current)
    vistas.current = ids
  }, [comandas]) // eslint-disable-line react-hooks/exhaustive-deps

  async function acao(fn) {
    try { await fn(); recarregar() } catch (e) { setAviso(e.message); setTimeout(() => setAviso(''), 5000) }
  }

  return (
    <div className="setor">
      <header>
        <h1>{setor === 'cozinha' ? '🍳' : '☕'} Pedidos — {SETORES[setor]}</h1>
        <span>
          {fila.length} comanda(s) na fila{' '}
          {!somAtivo && <button onClick={() => { audio.current = criarAudio(); setSomAtivo(true) }}>🔔 Ativar aviso sonoro</button>}
        </span>
      </header>
      <main>
        {fila.length === 0 && <p className="vazio">Nenhum pedido para preparar agora.</p>}
        <div className="grade-setor">
          {fila.map((c) => <Cartao key={c.id} comanda={c} setor={setor} onAcao={acao} />)}
        </div>
      </main>
      {(aviso || erro) && <div id="msg">{aviso || erro}</div>}
    </div>
  )
}
