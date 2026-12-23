import React, { useEffect, useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { Card, Kpi, RankTable, Segmented } from './components.jsx'
import Marketplace from './Marketplace.jsx'
import Tempo from './Tempo.jsx'
import Pareto from './Pareto.jsx'
import Compras from './Compras.jsx'
import Alertas from './Alertas.jsx'
import MlPlus from './MlPlus.jsx'
import Cruzar from './Cruzar.jsx'
import {
  EMPTY_FILTERS, MESES, applyFilters, download, loadMl, mlToRows, fmtBRL, fmtBRL2, fmtCompact, fmtInt, fmtPct, groupBy, toCSV, totals,
} from './lib.js'

const C = { venda: '#2f5fd0', lucro: '#13a085', custo: '#9aa3b5', margem: '#e07b1f', neg: '#d64545' }
const PALETTE = ['#2f5fd0', '#13a085', '#e07b1f', '#8a5cd6', '#d64595', '#4aa3d8', '#b8a21a', '#7a8294']
const TABS = [
  ['geral', 'Visão geral'], ['vendedores', 'Vendedores'], ['compradores', 'Compradores'],
  ['produtos', 'Produtos'], ['marketplace', 'Marketplace × Vendedores'], ['fornecedores', 'Fornecedores'],
  ['tempo', 'Calendário e projeção'], ['pareto', 'Curva ABC e risco'], ['compras', 'Compras e preços'], ['alertas', 'Devoluções e alertas'],
  ['mlplus', 'Mercado Livre em detalhe'], ['cruzar', 'Cruzamentos'], ['detalhe', 'Detalhe'],
]

const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e3e6ee', fontSize: 13 } }

function useData() {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    Promise.all([fetch('./data.json').then((r) => r.json()), loadMl()]).then(([d, ml]) =>
      setRows([...d.map((r) => ({ ...r, canal: 'Vendedores' })), ...mlToRows(ml)]))
  }, [])
  return rows
}

const entityCols = (label) => [
  { key: 'nome', label },
  { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
  { key: 'lucro', label: 'Lucro', num: true, fmt: fmtBRL },
  { key: 'margem', label: 'Margem', num: true, fmt: fmtPct },
  { key: 'part', label: '% fat.', num: true, fmt: fmtPct },
  { key: 'qtd', label: 'Qtd', num: true, fmt: fmtInt },
  { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
  { key: 'ticket', label: 'Ticket médio', num: true, fmt: fmtBRL },
]

function Select({ label, value, onChange, options }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Todos</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  )
}

function Filters({ all, f, setF }) {
  const opt = (k) => [...new Set(all.map((r) => r[k]))].sort()
  const meses = [...new Set(all.map((r) => r.mes))].sort((a, b) => a - b)
  const set = (k) => (v) => setF({ ...f, [k]: v })
  const active = f.meses.length || f.vendedor || f.comprador || f.fornecedor || f.pagamento || f.busca
  return (
    <div className="filters">
      <div className="months" aria-label="Meses">
        <span className="lbl">Mês</span>
        {meses.map((m) => (
          <button key={m} className={f.meses.includes(m) ? 'chip on' : 'chip'} onClick={() => setF({ ...f, meses: f.meses.includes(m) ? f.meses.filter((x) => x !== m) : [...f.meses, m] })}>
            {MESES[m - 1]}
          </button>
        ))}
      </div>
      <div className="selects">
        <Select label="Vendedor" value={f.vendedor} onChange={set('vendedor')} options={opt('vendedor')} />
        <Select label="Comprador" value={f.comprador} onChange={set('comprador')} options={opt('comprador')} />
        <Select label="Fornecedor" value={f.fornecedor} onChange={set('fornecedor')} options={opt('fornecedor')} />
        <Select label="Pagamento" value={f.pagamento} onChange={set('pagamento')} options={opt('pagamento')} />
        <label className="field grow">
          <span>Buscar produto, pedido ou cliente</span>
          <input type="search" value={f.busca} placeholder="ex.: headset, 1042…" onChange={(e) => set('busca')(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={f.semCancelados} onChange={(e) => set('semCancelados')(e.target.checked)} /> Ignorar cancelados
        </label>
        {active ? <button className="ghost" onClick={() => setF({ ...EMPTY_FILTERS, semCancelados: f.semCancelados })}>Limpar filtros</button> : null}
      </div>
    </div>
  )
}

function Evolucao({ rows, titulo, hint, lucro, margem, corLucro }) {
  const mensal = useMemo(
    () => groupBy(rows, (r) => r.mes).sort((a, b) => a.nome - b.nome).map((x) => ({ ...x, mes: MESES[x.nome - 1] })),
    [rows],
  )
  return (
    <Card title={titulo} hint={hint}>
      <div className="chart h320">
        <ResponsiveContainer>
          <ComposedChart data={mensal} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
            <XAxis dataKey="mes" tickLine={false} axisLine={false} />
            <YAxis yAxisId="l" tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
            <YAxis yAxisId="r" orientation="right" tickFormatter={(v) => fmtPct(v)} tickLine={false} axisLine={false} width={48} domain={[0, 'auto']} />
            <Tooltip {...tip} formatter={(v, n) => (n === margem ? fmtPct(v) : fmtBRL(v))} />
            <Legend />
            <Bar yAxisId="l" dataKey="venda" name="Faturamento" fill={C.venda} radius={[4, 4, 0, 0]} />
            <Bar yAxisId="l" dataKey="lucro" name={lucro} fill={corLucro} radius={[4, 4, 0, 0]} />
            <Line yAxisId="r" dataKey="margem" name={margem} stroke={C.margem} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

function Secao({ titulo, cor, children }) {
  return (
    <section className="secao" style={{ '--cor': cor }}>
      <h2>{titulo}</h2>
      {children}
    </section>
  )
}

function Geral({ rows }) {
  const rowsV = useMemo(() => rows.filter((r) => r.canal !== 'Marketplace'), [rows])
  const rowsM = useMemo(() => rows.filter((r) => r.canal === 'Marketplace'), [rows])
  const tv = totals(rowsV)
  const tm = totals(rowsM)
  const soma = tv.venda + tm.venda
  const pag = useMemo(() => groupBy(rows, (r) => r.pagamento), [rows])
  const faixas = useMemo(() => {
    const b = [['Prejuízo', -Infinity, 0], ['0–10%', 0, 0.1], ['10–20%', 0.1, 0.2], ['20–30%', 0.2, 0.3], ['30–40%', 0.3, 0.4], ['40–50%', 0.4, 0.5], ['50%+', 0.5, Infinity]]
    return b.map(([nome, lo, hi]) => {
      const rs = rowsV.filter((r) => r.venda > 0 && (nome === 'Prejuízo' ? r.lucro < 0 : r.lucro >= 0 && r.lucro / r.venda >= lo && r.lucro / r.venda < hi))
      return { nome, itens: rs.length, venda: rs.reduce((s, r) => s + r.venda, 0) }
    })
  }, [rowsV])
  const top = (rs, key) => groupBy(rs, (r) => r[key]).sort((a, b) => b.venda - a.venda).slice(0, 5)
  const pior = rowsV.filter((r) => r.lucro < 0)

  return (
    <>
      <div className="kpis">
        <Kpi label="Faturamento total" value={fmtBRL(soma)} sub="vendedores + marketplace" />
        <Kpi label="Setor de vendas" value={fmtBRL(tv.venda)} sub={fmtPct(soma ? tv.venda / soma : 0) + ' do total'} />
        <Kpi label="Marketplace" value={fmtBRL(tm.venda)} sub={fmtPct(soma ? tm.venda / soma : 0) + ' do total'} />
      </div>

      <Secao titulo="Setor de vendas (vendedores)" cor={C.venda}>
        <div className="kpis">
          <Kpi label="Faturamento" value={fmtBRL(tv.venda)} sub={`${fmtInt(tv.pedidos)} pedidos`} />
          <Kpi label="Custo total" value={fmtBRL(tv.custo)} />
          <Kpi label="Lucro" value={fmtBRL(tv.lucro)} tone="good" />
          <Kpi label="Margem média" value={fmtPct(tv.margem)} sub="lucro ÷ faturamento" />
          <Kpi label="Itens vendidos" value={fmtInt(tv.qtd)} sub={`${fmtInt(tv.linhas)} linhas`} />
          <Kpi label="Ticket médio" value={fmtBRL(tv.ticket)} sub="por pedido" />
          <Kpi label="Linhas com prejuízo" value={fmtInt(pior.length)} sub={fmtBRL(pior.reduce((s, r) => s + r.lucro, 0))} tone={pior.length ? 'bad' : ''} />
        </div>
        <Evolucao rows={rowsV} titulo="Evolução mensal: setor de vendas" hint="Faturamento e lucro (barras) e margem (linha, eixo direito)." lucro="Lucro" margem="Margem" corLucro={C.lucro} />
        <div className="grid2">
          <Card title="Distribuição por margem" hint="Quantas linhas de venda caem em cada faixa de margem.">
            <div className="chart h260">
              <ResponsiveContainer>
                <BarChart data={faixas} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                  <XAxis dataKey="nome" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} width={40} />
                  <Tooltip {...tip} formatter={(v) => fmtInt(v)} />
                  <Bar dataKey="itens" name="Linhas" radius={[4, 4, 0, 0]}>
                    {faixas.map((f, i) => <Cell key={i} fill={i === 0 ? C.neg : C.venda} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Forma de pagamento" hint="Participação no faturamento (todos os canais).">
            <div className="chart h260">
              <ResponsiveContainer>
                <BarChart data={[...pag].sort((a, b) => b.venda - a.venda)} margin={{ top: 20, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                  <XAxis dataKey="nome" tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
                  <Tooltip {...tip} formatter={(v) => `${fmtBRL(v)} (${fmtPct(v / soma)})`} />
                  <Bar dataKey="venda" name="Faturamento" radius={[4, 4, 0, 0]} label={{ position: 'top', fontSize: 12, formatter: (v) => fmtPct(v / soma) }}>
                    {pag.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
        <div className="grid3">
          {[['vendedor', 'Top vendedores'], ['comprador', 'Top compradores'], ['fornecedor', 'Top fornecedores']].map(([k, title]) => (
            <Card key={k} title={title} hint="Por faturamento">
              <ol className="toplist">
                {top(rowsV, k).map((x) => (
                  <li key={x.nome}><span>{x.nome}</span><b>{fmtBRL(x.venda)}</b><em>{fmtPct(x.margem)}</em></li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
      </Secao>

      <Secao titulo="Marketplace (Mercado Livre)" cor={C.margem}>
        <div className="kpis">
          <Kpi label="Faturamento" value={fmtBRL(tm.venda)} sub={`${fmtInt(tm.pedidos)} pedidos`} />
          <Kpi label="Tarifas + frete" value={fmtBRL(tm.custo)} />
          <Kpi label="Líquido" value={fmtBRL(tm.lucro)} tone="good" sub="após tarifas e frete" />
          <Kpi label="Líquido ÷ faturamento" value={fmtPct(tm.margem)} sub="sem custo do produto" />
          <Kpi label="Itens vendidos" value={fmtInt(tm.qtd)} sub={`${fmtInt(tm.linhas)} linhas`} />
          <Kpi label="Ticket médio" value={fmtBRL(tm.ticket)} sub="por pedido" />
        </div>
        <Evolucao rows={rowsM} titulo="Evolução mensal: marketplace" hint="Faturamento e líquido (barras) e líquido ÷ faturamento (linha, eixo direito)." lucro="Líquido" margem="Líquido ÷ faturamento" corLucro={C.margem} />
        <div className="grid2">
          <Card title="Contas do marketplace" hint="Por faturamento.">
            <ol className="toplist">
              {top(rowsM, 'vendedor').map((x) => (
                <li key={x.nome}><span>{x.nome}</span><b>{fmtBRL(x.venda)}</b><em>{fmtPct(x.margem)}</em></li>
              ))}
            </ol>
          </Card>
          <Card title="Produtos que mais saem no marketplace" hint="Por unidades.">
            <ol className="toplist">
              {groupBy(rowsM, (r) => r.material).sort((a, b) => b.qtd - a.qtd).slice(0, 5).map((x) => (
                <li key={x.nome}><span title={x.nome}>{x.nome.length > 40 ? x.nome.slice(0, 39) + '…' : x.nome}</span><b>{fmtInt(x.qtd)} un.</b><em>{fmtBRL(x.venda)}</em></li>
              ))}
            </ol>
          </Card>
        </div>
      </Secao>
    </>
  )
}

function Entidade({ rows, dim, label, plural, setFilter }) {
  const t = totals(rows)
  const data = useMemo(() => groupBy(rows, (r) => r[dim]).map((g) => ({ ...g, part: t.venda ? g.venda / t.venda : 0 })), [rows, dim, t.venda])
  const topN = useMemo(() => [...data].sort((a, b) => b.venda - a.venda).slice(0, 10), [data])
  const margemRank = useMemo(() => data.filter((d) => d.venda >= 2000).sort((a, b) => b.margem - a.margem).slice(0, 10), [data])
  const { series, nomes } = useMemo(() => {
    const nomes = [...data].sort((a, b) => b.venda - a.venda).slice(0, 6).map((d) => d.nome)
    const byMes = new Map()
    for (const r of rows) {
      const k = nomes.includes(r[dim]) ? r[dim] : 'Outros'
      const m = byMes.get(r.mes) || { mes: MESES[r.mes - 1], ord: r.mes }
      m[k] = (m[k] || 0) + r.venda
      byMes.set(r.mes, m)
    }
    return { series: [...byMes.values()].sort((a, b) => a.ord - b.ord), nomes: [...nomes, 'Outros'] }
  }, [rows, dim, data])

  return (
    <>
      <div className="grid2">
        <Card title={`Faturamento e lucro por ${label}`} hint="Top 10 por faturamento.">
          <div className="chart h340">
            <ResponsiveContainer>
              <BarChart data={topN} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e8ebf2" />
                <XAxis type="number" tickFormatter={fmtCompact} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="nome" width={110} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
                <Tooltip {...tip} formatter={(v) => fmtBRL(v)} />
                <Legend />
                <Bar dataKey="venda" name="Faturamento" fill={C.venda} radius={[0, 4, 4, 0]} />
                <Bar dataKey="lucro" name="Lucro" fill={C.lucro} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Evolução mensal" hint={`Faturamento dos 6 maiores ${plural}; o resto em “Outros”.`}>
          <div className="chart h340">
            <ResponsiveContainer>
              <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="mes" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
                <Tooltip {...tip} formatter={(v) => fmtBRL(v)} />
                <Legend />
                {nomes.map((n, i) => <Bar key={n} dataKey={n} stackId="a" fill={n === 'Outros' ? '#c9cfdb' : PALETTE[i % PALETTE.length]} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title={`Maiores margens por ${label}`} hint="Considera só quem faturou ao menos R$ 2.000 no filtro.">
        <div className="chart h260">
          <ResponsiveContainer>
            <BarChart data={margemRank} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
              <XAxis dataKey="nome" tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(v) => fmtPct(v)} tickLine={false} axisLine={false} width={48} />
              <Tooltip {...tip} formatter={(v) => fmtPct(v)} />
              <Bar dataKey="margem" name="Margem" fill={C.margem} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title={`Ranking de ${plural}`} hint={setFilter ? 'Clique numa linha para filtrar todo o painel por ela. Clique nos cabeçalhos para ordenar.' : 'Clique nos cabeçalhos para ordenar.'}>
        <RankTable rows={data} columns={entityCols(label[0].toUpperCase() + label.slice(1))} defaultSort="venda" shareKey="venda" pageSize={20} onRowClick={setFilter && ((r) => setFilter(r.nome))} />
      </Card>
    </>
  )
}

const METRICAS = [
  { value: 'qtd', label: 'Quantidade' }, { value: 'venda', label: 'Faturamento' },
  { value: 'lucro', label: 'Lucro' }, { value: 'margem', label: 'Margem' },
]

function Produtos({ rows }) {
  const [metrica, setMetrica] = useState('qtd')
  const [minVenda, setMinVenda] = useState(0)
  const all = useMemo(() => groupBy(rows, (r) => r.material), [rows])
  const elegiveis = useMemo(() => all.filter((p) => p.venda >= minVenda), [all, minVenda])
  const maiores = useMemo(() => [...elegiveis].sort((a, b) => b[metrica] - a[metrica] || b.venda - a.venda).slice(0, 100), [elegiveis, metrica])
  const menores = useMemo(() => [...elegiveis].sort((a, b) => a[metrica] - b[metrica] || a.venda - b.venda).slice(0, 100), [elegiveis, metrica])
  const prejuizo = useMemo(() => all.filter((p) => p.lucro < 0), [all])
  const unitarios = all.filter((p) => p.qtd <= 1).length
  const chartData = maiores.slice(0, 10).map((p) => ({ ...p, curto: p.nome.length > 34 ? p.nome.slice(0, 33) + '…' : p.nome }))
  const fmt = metrica === 'margem' ? fmtPct : metrica === 'qtd' ? fmtInt : fmtBRL
  const cols = [
    { key: 'nome', label: 'Produto' },
    { key: 'qtd', label: 'Qtd', num: true, fmt: fmtInt },
    { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
    { key: 'lucro', label: 'Lucro', num: true, fmt: fmtBRL },
    { key: 'margem', label: 'Margem', num: true, fmt: fmtPct },
    { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
  ]

  return (
    <>
      <div className="kpis">
        <Kpi label="Produtos distintos" value={fmtInt(all.length)} />
        <Kpi label="Vendidos 1 única vez" value={fmtInt(unitarios)} sub={fmtPct(all.length ? unitarios / all.length : 0) + ' do catálogo'} />
        <Kpi label="Produtos com prejuízo" value={fmtInt(prejuizo.length)} sub={fmtBRL(prejuizo.reduce((s, p) => s + p.lucro, 0))} tone={prejuizo.length ? 'bad' : ''} />
      </div>
      <div className="toolbar">
        <div><span className="lbl">Ranquear por</span><Segmented value={metrica} onChange={setMetrica} options={METRICAS} /></div>
        <label className="field small">
          <span>Faturamento mínimo do produto (R$)</span>
          <input type="number" min="0" step="100" value={minVenda} onChange={(e) => setMinVenda(Math.max(0, +e.target.value || 0))} />
        </label>
      </div>

      <Card title={`Top 10 produtos por ${METRICAS.find((m) => m.value === metrica).label.toLowerCase()}`}>
        <div className="chart h340">
          <ResponsiveContainer>
            <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e8ebf2" />
              <XAxis type="number" tickFormatter={metrica === 'margem' ? fmtPct : fmtCompact} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="curto" width={230} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
              <Tooltip {...tip} formatter={(v) => fmt(v)} labelFormatter={(_, p) => p?.[0]?.payload.nome} />
              <Bar dataKey={metrica} fill={C.venda} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid2 tables">
        <Card title="Os que mais saem" hint="Top 100 pela métrica escolhida.">
          <RankTable rows={maiores} columns={cols} defaultSort={metrica} pageSize={12} />
        </Card>
        <Card title="Os que menos saem" hint="100 piores pela métrica escolhida (empate desempata pelo menor faturamento).">
          <RankTable rows={menores} columns={cols} defaultSort={metrica} defaultDir="asc" pageSize={12} />
        </Card>
      </div>

      <Card title="Produtos com prejuízo" hint="Produtos cujo lucro somado no filtro é negativo.">
        <RankTable rows={prejuizo} columns={cols} defaultSort="lucro" defaultDir="asc" pageSize={10} />
      </Card>
    </>
  )
}

function Detalhe({ rows }) {
  const data = useMemo(() => rows.map((r) => ({ ...r, nome: r.material, margemL: r.venda ? r.lucro / r.venda : 0, mesNome: MESES[r.mes - 1] })), [rows])
  const cols = [
    { key: 'mes', label: 'Mês', fmt: (v) => MESES[v - 1] },
    { key: 'pedido', label: 'Pedido' },
    { key: 'vendedor', label: 'Vendedor' },
    { key: 'comprador', label: 'Comprador' },
    { key: 'fornecedor', label: 'Fornecedor' },
    { key: 'nome', label: 'Produto' },
    { key: 'qtd', label: 'Qtd', num: true, fmt: fmtInt },
    { key: 'custo', label: 'Custo', num: true, fmt: fmtBRL2 },
    { key: 'venda', label: 'Venda', num: true, fmt: fmtBRL2 },
    { key: 'lucro', label: 'Lucro', num: true, fmt: fmtBRL2 },
    { key: 'margemL', label: 'Margem', num: true, fmt: fmtPct },
  ]
  const exportar = () => download('vendas-filtradas.csv', toCSV(data, [
    { label: 'Mês', key: 'mesNome' }, { label: 'Pedido', key: 'pedido' }, { label: 'Vendedor', key: 'vendedor' }, { label: 'Comprador', key: 'comprador' },
    { label: 'Fornecedor', key: 'fornecedor' }, { label: 'Produto', key: 'material' }, { label: 'Qtd', key: 'qtd' },
    { label: 'Custo', key: 'custo', csv: (r) => String(r.custo).replace('.', ',') }, { label: 'Venda', key: 'venda', csv: (r) => String(r.venda).replace('.', ',') },
    { label: 'Lucro', key: 'lucro', csv: (r) => String(r.lucro).replace('.', ',') },
  ]))
  return (
    <Card title="Linhas de venda" hint={`${fmtInt(rows.length)} linhas no filtro atual.`} actions={<button className="ghost" onClick={exportar}>Exportar CSV</button>}>
      <RankTable rows={data} columns={cols.map((c) => (c.key === 'margemL' ? { ...c, key: 'margemL' } : c))} defaultSort="venda" pageSize={25} />
    </Card>
  )
}

export default function App() {
  const all = useData()
  const [tab, setTab] = useState('geral')
  const [f, setF] = useState(EMPTY_FILTERS)
  const rows = useMemo(() => (all ? applyFilters(all, f) : []), [all, f])
  const planilhaTodas = useMemo(() => (all ? all.filter((r) => r.canal !== 'Marketplace') : []), [all])
  if (!all) return <div className="loading">Carregando dados…</div>
  const semMkt = rows.filter((r) => r.canal !== 'Marketplace')
  const setDim = (k) => (v) => setF({ ...f, [k]: v })

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Compras e marketplace 2026</h1>
          <p>{fmtInt(all.length)} linhas de dados fictícios (jan–out) · {fmtInt(rows.length)} no filtro</p>
        </div>
        <nav aria-label="Seções">
          {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </nav>
      </header>
      <Filters all={all} f={f} setF={setF} />
      <main>
        {tab === 'geral' && <Geral rows={rows} />}
        {tab === 'vendedores' && <Entidade rows={rows} dim="vendedor" label="vendedor" plural="vendedores" setFilter={setDim('vendedor')} />}
        {tab === 'compradores' && <Entidade rows={semMkt} dim="comprador" label="comprador" plural="compradores" setFilter={setDim('comprador')} />}
        {tab === 'produtos' && <Produtos rows={rows} />}
        {tab === 'marketplace' && <Marketplace rows={rows.filter((r) => r.canal !== 'Marketplace')} filtros={f} />}
        {tab === 'fornecedores' && <Entidade rows={semMkt} dim="fornecedor" label="fornecedor" plural="fornecedores" setFilter={setDim('fornecedor')} />}
        {tab === 'tempo' && <Tempo rows={semMkt} />}
        {tab === 'pareto' && <Pareto rows={semMkt} />}
        {tab === 'compras' && <Compras rows={semMkt} />}
        {tab === 'alertas' && <Alertas rows={semMkt} filtros={f} />}
        {tab === 'mlplus' && <MlPlus filtros={f} />}
        {tab === 'cruzar' && <Cruzar filtros={f} planilha={planilhaTodas} planilhaFiltrada={semMkt} />}
        {tab === 'detalhe' && <Detalhe rows={rows} />}
        <footer className="notes">
          <b>Dados fictícios.</b> Pessoas, empresas, pedidos e valores foram gerados por script e não representam nenhum negócio real. Os nomes são padronizados
          no tratamento, quantidades vazias são calculadas por custo total ÷ custo unitário, e o mês é o da aba da planilha.
        </footer>
      </main>
    </div>
  )
}
