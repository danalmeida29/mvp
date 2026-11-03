// =============================================================================
// usePolling.js — mantém uma tela atualizada sozinha (consulta o servidor a cada X ms)
//   usePolling(funcaoDeBusca, intervalo)  -> { dados, erro, recarregar }
//   useComandas(intervalo)                -> idem, já buscando as comandas
// Usado pelo Painel (4s), Cozinha/Bar (3s) e TV (2,5s).
// =============================================================================
import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'

export function usePolling(buscar, intervalo = 3000, inicial = []) {
  const [dados, setDados] = useState(inicial)
  const [erro, setErro] = useState('')

  const recarregar = useCallback(async () => {
    try {
      setDados(await buscar())
      setErro('')
    } catch (e) {
      setErro(e.message || 'Sem conexão com o servidor.')
    }
  }, [buscar])

  useEffect(() => {
    recarregar()
    const t = setInterval(recarregar, intervalo)
    return () => clearInterval(t)
  }, [recarregar, intervalo])

  return { dados, erro, recarregar }
}

export const useComandas = (intervalo) => usePolling(api.comandas, intervalo)
