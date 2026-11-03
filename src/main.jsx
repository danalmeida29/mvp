// =============================================================================
// main.jsx — PONTO DE ENTRADA DO REACT (escolhe qual tela abrir pelo endereço)
//   /          -> Painel.jsx      (ADM: comandas, produtos, relatório)
//   /cozinha   -> SetorTela.jsx   (setor "cozinha")
//   /bebidas   -> SetorTela.jsx   (setor "bar" = bebidas; /bar também funciona)
//   /retirada  -> RetiradaTela.jsx (pedidos prontos: quem está na retirada chama o cliente)
//   /tv        -> Tv.jsx          (mostra e fala o nome dos clientes chamados)
// Para criar uma nova tela: crie o componente, adicione uma linha abaixo e
// inclua o caminho na rota app.get([...]) em server/index.js.
// =============================================================================
import React from 'react'
import { createRoot } from 'react-dom/client'
import Painel from './Painel.jsx'
import RetiradaTela from './RetiradaTela.jsx'
import SetorTela from './SetorTela.jsx'
import Tv from './Tv.jsx'
import './styles.css'

const caminho = window.location.pathname

let tela = <Painel />
if (caminho.startsWith('/tv')) tela = <Tv />
else if (caminho.startsWith('/cozinha')) tela = <SetorTela setor="cozinha" />
else if (caminho.startsWith('/bebidas') || caminho.startsWith('/bar')) tela = <SetorTela setor="bar" />
else if (caminho.startsWith('/retirada')) tela = <RetiradaTela />

createRoot(document.getElementById('root')).render(tela)
