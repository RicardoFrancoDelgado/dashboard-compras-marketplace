import { useEffect, useMemo, useState } from 'react'
import { loadMl } from './lib.js'

export function useMl() {
  const [ml, setMl] = useState(null)
  useEffect(() => { loadMl().then(setMl) }, [])
  return ml
}

// aplica os filtros globais (mês e busca) mais conta e situação; "validas" | "problemas" | "todas"
export function useMlFiltrado(filtros, { conta = '', status = 'validas' } = {}) {
  const ml = useMl()
  const base = useMemo(() => {
    if (!ml) return []
    const q = filtros.busca.trim().toLowerCase()
    return ml.filter((r) => (!filtros.meses.length || filtros.meses.includes(r.mes)) && (!q || r.titulo.toLowerCase().includes(q) || r.id.includes(q)) && (!conta || r.conta === conta))
  }, [ml, filtros.meses, filtros.busca, conta])
  const rows = useMemo(() => base.filter((r) => (status === 'validas' ? r.grupo === 'Válida' : status === 'problemas' ? r.grupo !== 'Válida' : true)), [base, status])
  return { ml, base, rows }
}

export const soma = (rs, k) => rs.reduce((s, r) => s + (r[k] || 0), 0)
export const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
