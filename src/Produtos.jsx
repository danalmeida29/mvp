// =============================================================================
// Produtos.jsx — CADASTRO DE PRODUTOS (aba "Produtos" do painel)
// Aqui você cadastra tudo que é vendido: nome, preço e SETOR.
//   Setor "Cozinha" -> o item aparece na tela /cozinha
//   Setor "Bar"     -> o item aparece na tela /bar
// EDIÇÃO EM MASSA (Excel): "Baixar planilha" traz a lista atual; edite no Excel (preços,
// nomes, novas linhas) e use "Importar planilha" para aplicar. Regras de importação em
// server/servicos.js -> importarProdutos(). Produto com o mesmo nome é atualizado.
// "Excluir" só esconde o produto (comandas antigas continuam com o nome e preço da época).
// Mudar o preço de um produto NÃO altera comandas já criadas.
// =============================================================================
import { useState } from 'react'
import { api } from './api.js'
import { SETORES, brl, paraCentavos } from './util.js'

const VAZIO = { nome: '', preco: '', setor: 'cozinha' }

// Bloco "Edição em massa": baixar a planilha e importar a planilha editada
function EdicaoEmMassa({ onMudou, onErro }) {
  const [desativar, setDesativar] = useState(false)
  const [resultado, setResultado] = useState('')

  async function importar(e) {
    const arquivo = e.target.files[0]
    e.target.value = '' // permite escolher o mesmo arquivo de novo
    if (!arquivo) return
    const aviso = desativar
      ? 'Importar a planilha e ESCONDER os produtos que não estão nela?'
      : 'Importar a planilha? (produtos que não estão nela serão mantidos)'
    if (!window.confirm(aviso)) return
    try {
      const r = await api.importarProdutos(arquivo, desativar)
      setResultado(`✅ Importado: ${r.criados} novo(s), ${r.atualizados} atualizado(s), ${r.desativados} removido(s).`)
      onMudou()
    } catch (err) { setResultado(''); onErro(err.message) }
  }

  return (
    <div className="em-massa">
      <b>Edição em massa pelo Excel</b>
      <div className="em-massa-botoes">
        <a className="botao-link" href={api.urlProdutosXlsx}>📥 Baixar planilha de produtos</a>
        <label className="botao-link azul">
          📤 Importar planilha
          <input type="file" accept=".xlsx" onChange={importar} hidden />
        </label>
        <label className="check">
          <input type="checkbox" checked={desativar} onChange={(e) => setDesativar(e.target.checked)} />
          Esconder os produtos que não estão na planilha
        </label>
      </div>
      {resultado && <div className="sucesso">{resultado}</div>}
    </div>
  )
}

export default function Produtos({ produtos, onMudou, onErro }) {
  const [form, setForm] = useState(VAZIO)
  const [editando, setEditando] = useState(null) // id do produto em edição

  const mudar = (campo) => (e) => setForm({ ...form, [campo]: e.target.value })

  async function salvar() {
    const preco = paraCentavos(form.preco)
    if (Number.isNaN(preco)) return onErro('Preço inválido. Exemplo: 12,50')
    try {
      const corpo = { nome: form.nome, preco_centavos: preco, setor: form.setor }
      if (editando) await api.editarProduto(editando, corpo)
      else await api.criarProduto(corpo)
      setForm({ ...VAZIO, setor: form.setor })
      setEditando(null)
      onMudou()
    } catch (e) { onErro(e.message) }
  }

  function editar(p) {
    setEditando(p.id)
    setForm({ nome: p.nome, preco: (p.preco_centavos / 100).toFixed(2).replace('.', ','), setor: p.setor })
  }

  async function excluir(p) {
    if (!window.confirm(`Excluir "${p.nome}"?`)) return
    try { await api.removerProduto(p.id); onMudou() } catch (e) { onErro(e.message) }
  }

  return (
    <div>
      <EdicaoEmMassa onMudou={onMudou} onErro={onErro} />
      <div className="form-produto" onKeyDown={(e) => e.key === 'Enter' && salvar()}>
        <input placeholder="Nome (ex.: Tapioca de nutella)" value={form.nome} onChange={mudar('nome')} />
        <input placeholder="Preço (ex.: 12,50)" inputMode="decimal" value={form.preco} onChange={mudar('preco')} />
        <select value={form.setor} onChange={mudar('setor')}>
          {Object.entries(SETORES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="verde" onClick={salvar}>{editando ? 'Salvar alteração' : 'Adicionar produto'}</button>
        {editando && <button className="cinza" onClick={() => { setEditando(null); setForm(VAZIO) }}>Cancelar edição</button>}
      </div>

      {['cozinha', 'bar'].map((setor) => (
        <div key={setor}>
          <h2>{setor === 'cozinha' ? '🍳' : '☕'} {SETORES[setor]}</h2>
          <table className="tabela">
            <tbody>
              {produtos.filter((p) => p.setor === setor).map((p) => (
                <tr key={p.id}>
                  <td>{p.nome}</td>
                  <td className="dir">{brl(p.preco_centavos)}</td>
                  <td className="dir">
                    <button className="mini" onClick={() => editar(p)}>Editar</button>{' '}
                    <button className="mini vermelho" onClick={() => excluir(p)}>Excluir</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}
