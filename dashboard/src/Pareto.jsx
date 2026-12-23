import React, { useMemo, useState } from 'react'
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Kpi, RankTable, Segmented } from './components.jsx'
import { MESES, fmtBRL, fmtCompact, fmtInt, fmtPct, groupBy } from './lib.js'
import { chaveProduto, concentracao, curvaABC, nomesPorChave, riscoConc } from './analytics.js'

const COR_CLASSE = { A: '#2f5fd0', B: '#e07b1f', C: '#9aa3b5' }
const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e3e6ee', fontSize: 13 } }

const DIMS = [
  { value: 'material', label: 'Produto' },
  { value: 'comprador', label: 'Comprador' },
  { value: 'fornecedor', label: 'Fornecedor' },
  { value: 'vendedor', label: 'Vendedor' },
]

// agrupa por dimensão; produtos usam a chave tolerante a variações de nome
function agrupar(rows, dim, nomes) {
  if (dim !== 'material') return groupBy(rows, (r) => r[dim])
  return groupBy(rows, (r) => chaveProduto(r.material)).map((g) => ({ ...g, nome: nomes.get(g.nome) || g.nome }))
}

const clsBadge = (v) => <span className="badge" style={{ background: COR_CLASSE[v] }}>{v}</span>

function CicloProdutos({ rows, nomes }) {
  const [cat, setCat] = useState('Novo')
  const dados = useMemo(() => {
    const dated = rows.filter((r) => r.data && r.data.startsWith('2026'))
    const ultima = dated.reduce((m, r) => (r.data > m ? r.data : m), '2026-01-01')
    const maxMes = +ultima.slice(5, 7)
    const parcial = +ultima.slice(8, 10) < new Date(2026, maxMes, 0).getDate() - 3
    const ref = parcial ? maxMes - 1 : maxMes
    const m = new Map()
    for (const r of rows) {
      const k = chaveProduto(r.material)
      let p = m.get(k)
      if (!p) m.set(k, (p = { nome: nomes.get(k) || r.material, meses: new Map(), venda: 0, lucro: 0 }))
      p.meses.set(r.mes, (p.meses.get(r.mes) || 0) + r.venda)
      p.venda += r.venda
      p.lucro += r.lucro
    }
    const out = []
    for (const p of m.values()) {
      const ms = [...p.meses.keys()].sort((a, b) => a - b)
      const primeira = ms[0]
      const ultimaV = ms[ms.length - 1]
      const recente = ([ref - 1, ref].reduce((s, x) => s + (p.meses.get(x) || 0), 0)) / 2
      const mesesAntes = ref - 2 - primeira + 1
      const antes = mesesAntes > 0 ? [...p.meses].filter(([x]) => x <= ref - 2).reduce((s, [, v]) => s + v, 0) / mesesAntes : 0
      let status = null
      if (primeira >= maxMes - 1) status = 'Novo'
      else if (ms.length >= 2 && ultimaV <= ref - 2) status = 'Descontinuado'
      else if (ms.length >= 3 && mesesAntes >= 2 && antes > 0 && recente / antes < 0.5) status = 'Em queda'
      else if (ms.length >= 3 && mesesAntes >= 2 && antes > 0 && recente / antes > 1.5) status = 'Em alta'
      if (status) out.push({ nome: p.nome, status, primeira, ultima: ultimaV, ativos: ms.length, venda: p.venda, lucro: p.lucro, margem: p.venda ? p.lucro / p.venda : 0, antes, recente, variacao: antes ? recente / antes - 1 : 0 })
    }
    return { out, ref, parcial }
  }, [rows, nomes])

  const cats = ['Novo', 'Em alta', 'Em queda', 'Descontinuado']
  const lista = dados.out.filter((p) => p.status === cat)
  const cols = [
    { key: 'nome', label: 'Produto' },
    { key: 'primeira', label: '1ª venda', fmt: (v) => MESES[v - 1] },
    { key: 'ultima', label: 'Última venda', fmt: (v) => MESES[v - 1] },
    { key: 'ativos', label: 'Meses ativos', num: true, fmt: fmtInt },
    { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
    { key: 'margem', label: 'Margem', num: true, fmt: fmtPct },
    ...(cat === 'Em queda' || cat === 'Em alta' ? [
      { key: 'antes', label: 'Ritmo antes (R$/mês)', num: true, fmt: fmtBRL },
      { key: 'recente', label: 'Ritmo recente (R$/mês)', num: true, fmt: fmtBRL },
      { key: 'variacao', label: 'Variação', num: true, fmt: fmtPct },
    ] : []),
  ]
  return (
    <>
      <div className="kpis">
        {cats.map((c) => (
          <Kpi key={c} label={c} value={fmtInt(dados.out.filter((p) => p.status === c).length)} sub={fmtBRL(dados.out.filter((p) => p.status === c).reduce((s, p) => s + p.venda, 0)) + ' faturados'} tone={c === 'Descontinuado' || c === 'Em queda' ? 'bad' : c === 'Em alta' ? 'good' : ''} />
        ))}
      </div>
      <Card
        title="Ciclo de vida dos produtos"
        hint={`Referência: ${MESES[dados.ref - 1]}${dados.parcial ? ' (último mês fechado; o mês corrente é parcial e fica fora das comparações)' : ''}. Novo = 1ª venda nos 2 últimos meses; Descontinuado = ≥2 meses ativos e sem venda desde 2 meses antes da referência; Em queda/alta = ritmo dos 2 últimos meses vs. média anterior (mín. 3 meses ativos), abaixo de 50% ou acima de 150%.`}
        actions={<Segmented value={cat} onChange={setCat} options={cats.map((c) => ({ value: c, label: c }))} />}
      >
        <RankTable key={cat} rows={lista} columns={cols} defaultSort="venda" pageSize={12} />
      </Card>
    </>
  )
}

export default function Pareto({ rows }) {
  const [dim, setDim] = useState('material')
  const [metrica, setMetrica] = useState('lucro')
  const nomes = useMemo(() => nomesPorChave(rows, (r) => r.material), [rows])

  const grupos = useMemo(() => agrupar(rows, dim, nomes), [rows, dim, nomes])
  const abc = useMemo(() => curvaABC(grupos, metrica), [grupos, metrica])
  const totalVal = abc.reduce((s, g) => s + g[metrica], 0)
  const resumo = ['A', 'B', 'C'].map((c) => {
    const it = abc.filter((g) => g.classe === c)
    return { classe: c, n: it.length, valor: it.reduce((s, g) => s + g[metrica], 0) }
  })
  const chart = abc.slice(0, 40).map((g) => ({ ...g, curto: g.nome.length > 22 ? g.nome.slice(0, 21) + '…' : g.nome }))
  const label = DIMS.find((d) => d.value === dim).label.toLowerCase()
  const metLabel = metrica === 'lucro' ? 'lucro' : 'faturamento'

  const conc = useMemo(() => DIMS.map((d) => {
    const g = agrupar(rows, d.value, nomes)
    return { nome: d.label, ...concentracao(g, metrica) }
  }).map((c) => ({ ...c, risco: riscoConc(c) })), [rows, nomes, metrica])

  const cols = [
    { key: 'rank', label: 'Rank', num: true, fmt: fmtInt },
    { key: 'nome', label: DIMS.find((d) => d.value === dim).label },
    { key: 'classe', label: 'Classe', fmt: clsBadge },
    { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
    { key: 'lucro', label: 'Lucro', num: true, fmt: fmtBRL },
    { key: 'margem', label: 'Margem', num: true, fmt: fmtPct },
    { key: 'acum', label: '% acumulado', num: true, fmt: fmtPct },
  ]
  const concCols = [
    { key: 'nome', label: 'Dimensão' },
    { key: 'n', label: 'Itens', num: true, fmt: fmtInt },
    { key: 'top1', label: 'Maior', num: true, fmt: fmtPct },
    { key: 'top3', label: 'Top 3', num: true, fmt: fmtPct },
    { key: 'top5', label: 'Top 5', num: true, fmt: fmtPct },
    { key: 'top10', label: 'Top 10', num: true, fmt: fmtPct },
    { key: 'hhi', label: 'Índice HHI', num: true, fmt: (v) => v.toFixed(3).replace('.', ',') },
    { key: 'risco', label: 'Risco', fmt: (v) => <span className={'tag ' + (v === 'Alto' ? 'bad' : v === 'Médio' ? 'warn' : 'ok')}>{v}</span> },
  ]

  return (
    <>
      <div className="toolbar">
        <div><span className="lbl">Analisar</span><Segmented value={dim} onChange={setDim} options={DIMS} /></div>
        <div><span className="lbl">Pela métrica</span><Segmented value={metrica} onChange={setMetrica} options={[{ value: 'lucro', label: 'Lucro' }, { value: 'venda', label: 'Faturamento' }]} /></div>
        <p className="hint inline">Setor de vendas (sem marketplace). Produtos com nomes parecidos são juntados (ex.: “saco plástico” e “saco de plástico”).</p>
      </div>

      <div className="kpis">
        {resumo.map((r) => (
          <Kpi key={r.classe} label={`Classe ${r.classe}`} value={`${fmtInt(r.n)} ${label}${r.n === 1 ? '' : 's'}`}
            sub={`${fmtPct(abc.length ? r.n / abc.length : 0)} dos itens · ${fmtPct(totalVal ? r.valor / totalVal : 0)} do ${metLabel}`} />
        ))}
        <Kpi label="Itens que sustentam 80%" value={fmtInt(resumo[0].n)} sub={`de ${fmtInt(abc.length)} com ${metLabel} positivo`} />
      </div>

      <Card title={`Curva ABC de ${label}s por ${metLabel}`} hint="Barras = 40 maiores; linha = % acumulado (eixo direito). A = até 80% do total, B = até 95%, C = o resto.">
        <div className="chart h340">
          <ResponsiveContainer>
            <ComposedChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
              <XAxis dataKey="rank" tickLine={false} axisLine={false} />
              <YAxis yAxisId="l" tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
              <YAxis yAxisId="r" orientation="right" domain={[0, 1]} tickFormatter={(v) => fmtPct(v)} tickLine={false} axisLine={false} width={48} />
              <Tooltip {...tip} formatter={(v, n) => (n === '% acumulado' ? fmtPct(v) : fmtBRL(v))} labelFormatter={(_, p) => p?.[0]?.payload.nome} />
              <Legend />
              <Bar yAxisId="l" dataKey={metrica} name={metrica === 'lucro' ? 'Lucro' : 'Faturamento'} fill="#2f5fd0" radius={[3, 3, 0, 0]}>
                {chart.map((g, i) => <Cell key={i} fill={COR_CLASSE[g.classe]} />)}
              </Bar>
              <Line yAxisId="r" dataKey="acum" name="% acumulado" stroke="#d64595" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Concentração e dependência" hint="Quanto do total está nos maiores itens de cada dimensão. HHI vai de 0 (pulverizado) a 1 (um só). Risco alto = top 3 acima de 60% ou HHI acima de 0,25.">
        <RankTable rows={conc} columns={concCols} defaultSort="top3" pageSize={10} />
      </Card>

      <Card title={`Ranking ABC de ${label}s`} hint="Clique nos cabeçalhos para ordenar. Os da classe A são os que não podem faltar.">
        <RankTable key={dim + metrica} rows={abc} columns={cols} defaultSort="rank" defaultDir="asc" pageSize={15} />
      </Card>

      <h2 className="sub">Ciclo de vida dos produtos</h2>
      <CicloProdutos rows={rows} nomes={nomes} />
    </>
  )
}
