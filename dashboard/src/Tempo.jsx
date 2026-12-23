import React, { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Kpi } from './components.jsx'
import { MESES, fmtBRL, fmtCompact, fmtInt, fmtPct, groupBy, totals } from './lib.js'
import { diaSemana, media, mediana, semanaDoMes } from './analytics.js'
import { DIAS_SEMANA } from './ml.js'

const COR = { venda: '#2f5fd0', lucro: '#13a085', proj: '#9db6ee', meta: '#e07b1f' }
const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e3e6ee', fontSize: 13 } }
const lerMeta = () => {
  try { return +localStorage.getItem('meta2026') || 0 } catch { return 0 }
}

export default function Tempo({ rows }) {
  const [meta, setMetaState] = useState(lerMeta)
  const setMeta = (v) => {
    setMetaState(v)
    try { localStorage.setItem('meta2026', String(v)) } catch { /* sem storage */ }
  }

  const dated = useMemo(() => rows.filter((r) => r.data && r.data >= '2026-01-01' && r.data <= '2026-12-31' && r.venda > 0), [rows])
  const semData = rows.length - dated.length
  const diasComVenda = useMemo(() => new Set(dated.map((r) => r.data)).size, [dated])

  const porDow = useMemo(() => {
    const g = groupBy(dated, (r) => diaSemana(r.data))
    return DIAS_SEMANA.map((nome, i) => {
      const x = g.find((y) => y.nome === i) || { venda: 0, lucro: 0, pedidos: 0, margem: 0 }
      const dias = new Set(dated.filter((r) => diaSemana(r.data) === i).map((r) => r.data)).size
      return { ...x, nome, dias, mediaDia: dias ? x.venda / dias : 0 }
    })
  }, [dated])
  const porSemana = useMemo(() => {
    const g = groupBy(dated, (r) => semanaDoMes(r.data))
    return [1, 2, 3, 4, 5].map((s) => ({ ...(g.find((y) => y.nome === s) || { venda: 0 }), nome: s === 5 ? 'Sem 5 (29+)' : `Sem ${s}` }))
  }, [dated])
  const diario = useMemo(() => {
    const g = groupBy(dated, (r) => r.data).sort((a, b) => a.nome.localeCompare(b.nome))
    return g.map((x, i) => {
      const jan = g.slice(Math.max(0, i - 6), i + 1)
      return { data: x.nome, venda: x.venda, mm7: jan.reduce((s, y) => s + y.venda, 0) / jan.length }
    })
  }, [dated])

  const melhorDow = [...porDow].sort((a, b) => b.mediaDia - a.mediaDia)[0]
  const melhorSem = [...porSemana].sort((a, b) => b.venda - a.venda)[0]
  const t = totals(dated)

  // ---- projeção do ano ----
  const proj = useMemo(() => {
    const mensal = groupBy(rows, (r) => r.mes).sort((a, b) => a.nome - b.nome)
    const ultima = dated.reduce((m, r) => (r.data > m ? r.data : m), '2026-01-01')
    const mesAtual = +ultima.slice(5, 7)
    const diaAtual = +ultima.slice(8, 10)
    const diasNoMes = new Date(2026, mesAtual, 0).getDate()
    const parcial = diaAtual < diasNoMes - 3
    const fechados = mensal.filter((m) => m.nome < mesAtual || (m.nome === mesAtual && !parcial))
    const vf = fechados.map((m) => m.venda)
    const realizadoAtual = mensal.find((m) => m.nome === mesAtual)?.venda || 0
    const projAtual = parcial ? realizadoAtual * (diasNoMes / diaAtual) : realizadoAtual
    const restantes = 12 - mesAtual
    const realizado = mensal.filter((m) => m.nome <= mesAtual).reduce((s, m) => s + m.venda, 0)
    const cenarios = [
      ['Média dos meses fechados', media(vf)],
      ['Mediana dos meses fechados', mediana(vf)],
      ['Média dos 3 últimos fechados', media(vf.slice(-3))],
    ].map(([nome, v]) => ({ nome, mensal: v, ano: realizado - realizadoAtual + projAtual + v * restantes }))
    const base = cenarios[1]
    const serie = Array.from({ length: 12 }, (_, i) => {
      const m = i + 1
      const real = mensal.find((x) => x.nome === m)?.venda || 0
      const r = { mes: MESES[i], realizado: m <= mesAtual ? real : 0 }
      if (m === mesAtual && parcial) r.projetado = Math.max(projAtual - real, 0)
      else if (m > mesAtual) r.projetado = base.mensal
      return r
    })
    return { mesAtual, parcial, ultima, realizado, cenarios, restantes, serie, fechados: fechados.length }
  }, [rows, dated])

  const falta = Math.max(meta - proj.realizado, 0)
  const nec = proj.restantes + (proj.parcial ? 1 : 0)

  return (
    <>
      <div className="kpis">
        <Kpi label="Dias com venda" value={fmtInt(diasComVenda)} sub={`${fmtBRL(diasComVenda ? t.venda / diasComVenda : 0)} por dia`} />
        <Kpi label="Melhor dia da semana" value={melhorDow?.nome || '–'} sub={`média ${fmtBRL(melhorDow?.mediaDia)} por dia`} />
        <Kpi label="Melhor semana do mês" value={melhorSem?.nome || '–'} sub={fmtBRL(melhorSem?.venda)} />
        <Kpi label="Sem data válida" value={fmtInt(semData)} sub="linhas fora de 2026 ou sem data" tone={semData > 50 ? 'bad' : ''} />
      </div>

      <div className="grid2">
        <Card title="Dia da semana" hint="Faturamento total (barras) e média por dia com venda (linha). Só o setor de vendas, linhas com data válida.">
          <div className="chart h260">
            <ResponsiveContainer>
              <ComposedChart data={porDow} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="nome" tickLine={false} axisLine={false} />
                <YAxis yAxisId="l" tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
                <YAxis yAxisId="r" orientation="right" tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={48} />
                <Tooltip {...tip} formatter={(v) => fmtBRL(v)} />
                <Legend />
                <Bar yAxisId="l" dataKey="venda" name="Faturamento" fill={COR.venda} radius={[4, 4, 0, 0]} />
                <Line yAxisId="r" dataKey="mediaDia" name="Média por dia" stroke={COR.meta} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Semana do mês" hint="Dias 1–7, 8–14, 15–21, 22–28 e 29+. Mostra se o começo ou o fim do mês vende mais.">
          <div className="chart h260">
            <ResponsiveContainer>
              <BarChart data={porSemana} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="nome" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
                <Tooltip {...tip} formatter={(v) => fmtBRL(v)} />
                <Bar dataKey="venda" name="Faturamento" radius={[4, 4, 0, 0]}>
                  {porSemana.map((s, i) => <Cell key={i} fill={s === melhorSem ? COR.lucro : COR.venda} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Faturamento diário" hint="Barras = dia; linha = média móvel de 7 dias com venda. Picos mostram fechamentos grandes.">
        <div className="chart h320">
          <ResponsiveContainer>
            <ComposedChart data={diario} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
              <XAxis dataKey="data" tickFormatter={(d) => `${d.slice(8)}/${d.slice(5, 7)}`} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
              <Tooltip {...tip} formatter={(v) => fmtBRL(v)} />
              <Legend />
              <Bar dataKey="venda" name="Dia" fill={COR.proj} />
              <Line dataKey="mm7" name="Média móvel 7 dias" stroke={COR.venda} strokeWidth={2} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <h2 className="sub">Meta × realizado e projeção do ano</h2>
      <div className="toolbar">
        <label className="field small">
          <span>Meta de faturamento do ano (R$)</span>
          <input type="number" min="0" step="10000" value={meta || ''} placeholder="ex.: 8000000" onChange={(e) => setMeta(Math.max(0, +e.target.value || 0))} />
        </label>
        <p className="hint inline">
          Dados até {proj.ultima.split('-').reverse().join('/')}.{proj.parcial ? ` ${MESES[proj.mesAtual - 1]} está parcial e foi extrapolado pelos dias corridos.` : ''} A meta fica salva só neste navegador.
        </p>
      </div>
      <div className="kpis">
        <Kpi label="Realizado no ano" value={fmtBRL(proj.realizado)} sub={`${proj.fechados} meses fechados`} />
        {proj.cenarios.map((c) => <Kpi key={c.nome} label={`Projeção: ${c.nome.toLowerCase()}`} value={fmtBRL(c.ano)} sub={`${fmtBRL(c.mensal)} por mês restante`} />)}
        {meta > 0 && <Kpi label="Meta atingida" value={fmtPct(proj.realizado / meta)} sub={`faltam ${fmtBRL(falta)}`} tone={proj.realizado >= meta ? 'good' : ''} />}
        {meta > 0 && nec > 0 && <Kpi label="Necessário por mês restante" value={fmtBRL(falta / nec)} sub={`${nec} ${nec === 1 ? 'mês' : 'meses'} para fechar a meta`} />}
      </div>
      <Card title="Realizado e projetado por mês" hint="Meses futuros usam a mediana dos meses fechados, que resiste a meses fora do padrão.">
        <div className="chart h320">
          <ResponsiveContainer>
            <ComposedChart data={proj.serie.map((s) => ({ ...s, meta: meta ? meta / 12 : undefined }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
              <XAxis dataKey="mes" tickLine={false} axisLine={false} />
              <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
              <Tooltip {...tip} formatter={(v, n) => [fmtBRL(v), n]} />
              <Legend />
              <Bar dataKey="realizado" name="Realizado" stackId="a" fill={COR.venda} />
              <Bar dataKey="projetado" name="Projetado" stackId="a" fill={COR.proj} radius={[4, 4, 0, 0]} />
              {meta > 0 && <Line dataKey="meta" name="Meta mensal (meta ÷ 12)" stroke={COR.meta} strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </>
  )
}
