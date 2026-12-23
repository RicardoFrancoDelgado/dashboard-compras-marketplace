import React, { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Kpi, RankTable, Segmented } from './components.jsx'
import { MESES, loadMl, fmtBRL, fmtCompact, fmtInt, fmtPct, groupBy, totals } from './lib.js'

const COR_VEND = '#2f5fd0'
const COR_ML = ['#e07b1f', '#c24d86', '#8a5cd6']
const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e3e6ee', fontSize: 13 } }

function useMl() {
  const [ml, setMl] = useState(null)
  useEffect(() => { loadMl().then(setMl) }, [])
  return ml
}

// o marketplace não informa custo do produto: "custo" = tarifas + frete, "lucro" = líquido recebido
const mlRow = (r) => ({
  mes: r.mes, venda: r.venda, custo: Math.round((r.venda - r.total) * 100) / 100, lucro: r.total, qtd: r.unid, pedido: r.id,
  canal: `ML · conta ${r.conta}`, material: r.titulo, uf: r.uf, tipo: r.tipo, grupo: r.grupo, conta: r.conta,
})

function Sel({ label, value, onChange, options }) {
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

const canalCols = [
  { key: 'nome', label: 'Canal' },
  { key: 'tipo', label: 'Tipo' },
  { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
  { key: 'part', label: '% do total', num: true, fmt: fmtPct },
  { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
  { key: 'ticket', label: 'Ticket médio', num: true, fmt: fmtBRL },
  { key: 'qtd', label: 'Unidades', num: true, fmt: fmtInt },
  { key: 'lucro', label: 'Lucro / líquido', num: true, fmt: fmtBRL },
  { key: 'margem', label: 'Margem / líquido %', num: true, fmt: fmtPct },
]

function Lado({ titulo, cor, t, part, rotuloResultado, rotuloPct }) {
  return (
    <Card title={titulo} className="lado" style={{ '--cor': cor }} hint={`${fmtPct(part)} do faturamento somado`}>
      <div className="lado-grid" style={{ '--cor': cor }}>
        <Kpi label="Faturamento" value={fmtBRL(t.venda)} />
        <Kpi label="Pedidos" value={fmtInt(t.pedidos)} />
        <Kpi label="Ticket médio" value={fmtBRL(t.ticket)} />
        <Kpi label="Unidades" value={fmtInt(t.qtd)} />
        <Kpi label={rotuloResultado} value={fmtBRL(t.lucro)} tone="good" />
        <Kpi label={rotuloPct} value={fmtPct(t.margem)} />
      </div>
    </Card>
  )
}

export default function Marketplace({ rows, filtros }) {
  const ml = useMl()
  const [canal, setCanal] = useState('todos')
  const [conta, setConta] = useState('')
  const [status, setStatus] = useState('validas')
  const [uf, setUf] = useState('')
  const [tipo, setTipo] = useState('')

  const base = useMemo(() => {
    if (!ml) return []
    const q = filtros.busca.trim().toLowerCase()
    return ml.filter((r) => (!filtros.meses.length || filtros.meses.includes(r.mes)) && (!q || r.titulo.toLowerCase().includes(q) || r.id.includes(q)) && (!conta || r.conta === conta) && (!uf || r.uf === uf) && (!tipo || r.tipo === tipo)).map(mlRow)
  }, [ml, filtros.meses, filtros.busca, conta, uf, tipo])
  const mlRows = useMemo(() => base.filter((r) => (status === 'validas' ? r.grupo === 'Válida' : status === 'problemas' ? r.grupo !== 'Válida' : true)), [base, status])
  const vendRows = useMemo(() => rows.map((r) => ({ ...r, canal: r.vendedor })), [rows])

  const mostraV = canal !== 'marketplace'
  const mostraM = canal !== 'vendedores'
  const tv = totals(mostraV ? vendRows : [])
  const tm = totals(mostraM ? mlRows : [])
  const soma = tv.venda + tm.venda
  const canais = useMemo(() => {
    const v = mostraV ? groupBy(vendRows, (r) => r.vendedor).map((g) => ({ ...g, tipo: 'Vendedor' })) : []
    const m = mostraM ? groupBy(mlRows, (r) => r.canal).map((g) => ({ ...g, tipo: 'Marketplace' })) : []
    const s = [...v, ...m].reduce((a, g) => a + g.venda, 0)
    return [...v, ...m].map((g) => ({ ...g, part: s ? g.venda / s : 0 }))
  }, [vendRows, mlRows, mostraV, mostraM])

  const mensal = useMemo(() => {
    const out = new Map()
    const put = (mes, k, v) => {
      const m = out.get(mes) || { mes: MESES[mes - 1], ord: mes }
      m[k] = (m[k] || 0) + v
      out.set(mes, m)
    }
    if (mostraV) vendRows.forEach((r) => put(r.mes, 'Vendedores', r.venda))
    if (mostraM) mlRows.forEach((r) => put(r.mes, `ML · conta ${r.conta}`, r.venda))
    return [...out.values()].sort((a, b) => a.ord - b.ord).map((m) => {
      const mlv = Object.entries(m).filter(([k]) => k.startsWith('ML')).reduce((s, [, v]) => s + v, 0)
      return { ...m, share: m.Vendedores || mlv ? mlv / ((m.Vendedores || 0) + mlv) : 0 }
    })
  }, [vendRows, mlRows, mostraV, mostraM])
  const series = [...new Set(mensal.flatMap((m) => Object.keys(m).filter((k) => k === 'Vendedores' || k.startsWith('ML'))))]

  const produtos = useMemo(() => groupBy(mlRows, (r) => r.material).map((p) => ({ ...p, take: p.venda ? 1 - p.lucro / p.venda : 0 })), [mlRows])
  const ufs = useMemo(() => groupBy(mlRows, (r) => r.uf).sort((a, b) => b.venda - a.venda).slice(0, 10), [mlRows])
  const porStatus = useMemo(() => groupBy(base, (r) => r.grupo).sort((a, b) => b.venda - a.venda), [base])
  const totalBase = base.reduce((s, r) => s + r.venda, 0)
  const topCanais = [...canais].sort((a, b) => b.venda - a.venda).slice(0, 12)

  if (!ml) return <div className="loading">Carregando vendas do marketplace…</div>
  const opt = (k) => [...new Set(ml.map((r) => r[k]))].sort()
  const contas = opt('conta')

  return (
    <>
      <div className="toolbar">
        <div><span className="lbl">Canal</span>
          <Segmented value={canal} onChange={setCanal} options={[{ value: 'todos', label: 'Vendedores + Marketplace' }, { value: 'vendedores', label: 'Só vendedores' }, { value: 'marketplace', label: 'Só marketplace' }]} />
        </div>
        <div><span className="lbl">Status (marketplace)</span>
          <Segmented value={status} onChange={setStatus} options={[{ value: 'validas', label: 'Válidas' }, { value: 'problemas', label: 'Canceladas/devolvidas' }, { value: 'todas', label: 'Todas' }]} />
        </div>
        <Sel label="Conta ML" value={conta} onChange={setConta} options={contas} />
        <Sel label="UF do comprador" value={uf} onChange={setUf} options={opt('uf')} />
        <Sel label="Tipo de anúncio" value={tipo} onChange={setTipo} options={opt('tipo').filter((t) => t !== 'N/I')} />
      </div>
      <p className="hint inline">Mês, busca e os filtros de vendedor/comprador/fornecedor/pagamento do topo também valem aqui. O marketplace não tem vendedor nem custo do produto; o “líquido” dele é o valor após tarifas e frete, não lucro.</p>

      <div className="grid2">
        {mostraV && <Lado titulo="Vendedores (planilha)" cor={COR_VEND} t={tv} part={soma ? tv.venda / soma : 0} rotuloResultado="Lucro" rotuloPct="Margem" />}
        {mostraM && <Lado titulo="Marketplace (Mercado Livre)" cor={COR_ML[0]} t={tm} part={soma ? tm.venda / soma : 0} rotuloResultado="Líquido (após tarifas e frete)" rotuloPct="Líquido ÷ faturamento" />}
      </div>

      <Card title="Faturamento por mês" hint="Barras empilhadas por canal; linha = participação do marketplace no total.">
        <div className="chart h340">
          <ResponsiveContainer>
            <ComposedChart data={mensal} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
              <XAxis dataKey="mes" tickLine={false} axisLine={false} />
              <YAxis yAxisId="l" tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
              {canal === 'todos' && <YAxis yAxisId="r" orientation="right" tickFormatter={(v) => fmtPct(v)} tickLine={false} axisLine={false} width={48} domain={[0, 1]} />}
              <Tooltip {...tip} formatter={(v, n) => (n === 'Participação do marketplace' ? fmtPct(v) : fmtBRL(v))} />
              <Legend />
              {series.map((s) => <Bar yAxisId="l" key={s} dataKey={s} stackId="a" fill={s === 'Vendedores' ? COR_VEND : COR_ML[contas.indexOf(s.replace('ML · conta ', '')) % 3]} />)}
              {canal === 'todos' && <Line yAxisId="r" dataKey="share" name="Participação do marketplace" stroke="#151a2b" strokeWidth={2} dot={{ r: 3 }} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Cada vendedor × cada conta do marketplace" hint="Top 12 canais por faturamento.">
        <div className="chart h340">
          <ResponsiveContainer>
            <BarChart data={topCanais} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e8ebf2" />
              <XAxis type="number" tickFormatter={fmtCompact} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="nome" width={150} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
              <Tooltip {...tip} formatter={(v) => fmtBRL(v)} />
              <Bar dataKey="venda" name="Faturamento" radius={[0, 4, 4, 0]}>
                {topCanais.map((c) => <Cell key={c.nome} fill={c.tipo === 'Vendedor' ? COR_VEND : COR_ML[0]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Ranking de canais" hint="Vendedores e contas do marketplace lado a lado. Azul = vendedor, laranja = marketplace.">
        <RankTable rows={canais} columns={canalCols} defaultSort="venda" shareKey="venda" pageSize={20} />
      </Card>

      {mostraM && (
        <>
          <div className="grid2">
            <Card title="Marketplace por estado" hint="Top 10 UFs do comprador, por faturamento.">
              <div className="chart h340">
                <ResponsiveContainer>
                  <BarChart data={ufs} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                    <XAxis dataKey="nome" tickLine={false} axisLine={false} />
                    <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
                    <Tooltip {...tip} formatter={(v) => fmtBRL(v)} />
                    <Bar dataKey="venda" name="Faturamento" fill={COR_ML[0]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card title="Qualidade das vendas do marketplace" hint="Todas as vendas dos filtros acima, por situação final.">
              <RankTable
                rows={porStatus.map((s) => ({ ...s, perc: totalBase ? s.venda / totalBase : 0 }))}
                columns={[
                  { key: 'nome', label: 'Situação' },
                  { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
                  { key: 'venda', label: 'Valor', num: true, fmt: fmtBRL },
                  { key: 'perc', label: '% do valor', num: true, fmt: fmtPct },
                ]}
                defaultSort="venda" pageSize={8}
              />
            </Card>
          </div>

          <Card title="Produtos do marketplace" hint="Clique nos cabeçalhos para ver os que mais e os que menos saem. “Tarifa+frete %” = quanto do faturamento foi consumido pelo marketplace.">
            <RankTable
              rows={produtos}
              columns={[
                { key: 'nome', label: 'Anúncio' },
                { key: 'qtd', label: 'Unidades', num: true, fmt: fmtInt },
                { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
                { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
                { key: 'lucro', label: 'Líquido', num: true, fmt: fmtBRL },
                { key: 'take', label: 'Tarifa+frete %', num: true, fmt: fmtPct },
              ]}
              defaultSort="qtd" pageSize={15}
            />
          </Card>
        </>
      )}
    </>
  )
}
