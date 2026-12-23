import React, { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Kpi, RankTable, Segmented } from './components.jsx'
import { MESES, download, fmtBRL, fmtBRL2, fmtCompact, fmtInt, fmtPct, groupBy, toCSV } from './lib.js'
import { chaveProduto, dia, mediana, nomesPorChave, soma } from './analytics.js'
import { useMlFiltrado } from './ml.js'

const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e3e6ee', fontSize: 13 } }
const tag = (v, ok) => <span className={'tag ' + (ok ? 'ok' : 'bad')}>{v}</span>

// ---------------------------------------------------------------- planilha
function Devolucoes({ rows }) {
  const [dim, setDim] = useState('vendedor')
  const dev = rows.filter((r) => r.devolvido)
  const canc = rows.filter((r) => r.cancelado)
  const atraso = rows.filter((r) => r.status === 'EM ATRASO')
  const tabela = useMemo(() => {
    const g = groupBy(rows, (r) => r[dim])
    return g.map((x) => {
      const rs = rows.filter((r) => r[dim] === x.nome)
      const d = rs.filter((r) => r.devolvido)
      return { nome: x.nome, linhas: x.linhas, venda: x.venda, devolvidas: d.length, valorDev: soma(d, 'venda'), taxa: x.linhas ? d.length / x.linhas : 0, taxaValor: x.venda ? soma(d, 'venda') / x.venda : 0 }
    }).filter((x) => x.devolvidas > 0)
  }, [rows, dim])
  const cols = [
    { key: 'nome', label: 'Quem' },
    { key: 'linhas', label: 'Linhas', num: true, fmt: fmtInt },
    { key: 'devolvidas', label: 'Devolvidas', num: true, fmt: fmtInt },
    { key: 'taxa', label: '% das linhas', num: true, fmt: fmtPct },
    { key: 'valorDev', label: 'Valor devolvido', num: true, fmt: fmtBRL },
    { key: 'taxaValor', label: '% do faturamento', num: true, fmt: fmtPct },
  ]
  const lista = dev.map((r) => ({ ...r, nome: r.material, mesNome: MESES[r.mes - 1] }))
  const lcols = [
    { key: 'mesNome', label: 'Mês' }, { key: 'pedido', label: 'Pedido' }, { key: 'vendedor', label: 'Vendedor' }, { key: 'fornecedor', label: 'Fornecedor' },
    { key: 'nome', label: 'Produto' }, { key: 'qtd', label: 'Qtd', num: true, fmt: fmtInt }, { key: 'venda', label: 'Venda', num: true, fmt: fmtBRL2 }, { key: 'lucro', label: 'Lucro', num: true, fmt: fmtBRL2 },
  ]
  return (
    <>
      <div className="kpis">
        <Kpi label="Linhas devolvidas" value={fmtInt(dev.length)} sub={`${fmtPct(rows.length ? dev.length / rows.length : 0)} das linhas`} tone={dev.length ? 'bad' : ''} />
        <Kpi label="Valor devolvido" value={fmtBRL(soma(dev, 'venda'))} sub={`lucro envolvido ${fmtBRL(soma(dev, 'lucro'))}`} />
        <Kpi label="Cancelados" value={fmtInt(canc.length)} sub="desmarque “Ignorar cancelados” para ver" />
        <Kpi label="Entrega em atraso" value={fmtInt(atraso.length)} sub={fmtBRL(soma(atraso, 'venda'))} tone={atraso.length ? 'bad' : ''} />
      </div>
      <div className="grid2 tables">
        <Card title="Taxa de devolução" hint="Só aparece quem teve devolução. Poucas ocorrências no ano: use como alerta, não como estatística." actions={<Segmented value={dim} onChange={setDim} options={[{ value: 'vendedor', label: 'Vendedor' }, { value: 'fornecedor', label: 'Fornecedor' }, { value: 'comprador', label: 'Comprador' }]} />}>
          <RankTable key={dim} rows={tabela} columns={cols} defaultSort="valorDev" pageSize={8} />
        </Card>
        <Card title="Linhas devolvidas" hint="Marcadas como devolução na planilha.">
          <RankTable rows={lista} columns={lcols} defaultSort="venda" pageSize={8} />
        </Card>
      </div>
    </>
  )
}

function Entregas({ rows }) {
  const dados = useMemo(() => rows.map((r) => {
    const a = dia(r.dcompra || r.data)
    const b = dia(r.prev)
    return { ...r, prazo: a != null && b != null ? b - a : null }
  }).filter((r) => r.prazo != null && r.prazo >= 0 && r.prazo <= 90), [rows])
  const faixas = [['Mesmo dia', 0, 0], ['1–2 dias', 1, 2], ['3–5 dias', 3, 5], ['6–10 dias', 6, 10], ['11–20 dias', 11, 20], ['21+ dias', 21, 90]]
    .map(([nome, lo, hi]) => ({ nome, linhas: dados.filter((r) => r.prazo >= lo && r.prazo <= hi).length }))
  const forn = useMemo(() => groupBy(dados, (r) => r.fornecedor).map((g) => ({ ...g, prazoMedio: dados.filter((r) => r.fornecedor === g.nome).reduce((s, r) => s + r.prazo, 0) / g.linhas })).filter((g) => g.linhas >= 5), [dados])
  const cols = [
    { key: 'nome', label: 'Fornecedor' },
    { key: 'linhas', label: 'Linhas', num: true, fmt: fmtInt },
    { key: 'prazoMedio', label: 'Prazo prometido médio (dias)', num: true, fmt: (v) => v.toFixed(1).replace('.', ',') },
    { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
  ]
  return (
    <div className="grid2">
      <Card title="Prazo de entrega prometido" hint={`Previsão de entrega menos a data da compra, em ${fmtInt(dados.length)} linhas com as duas datas válidas (0 a 90 dias).`}>
        <div className="chart h260">
          <ResponsiveContainer>
            <BarChart data={faixas} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
              <XAxis dataKey="nome" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} width={40} />
              <Tooltip {...tip} formatter={(v) => fmtInt(v)} />
              <Bar dataKey="linhas" name="Linhas" fill="#2f5fd0" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Prazo por fornecedor" hint="Fornecedores com 5+ linhas com previsão. Prazos longos pedem estoque ou aviso ao cliente.">
        <RankTable rows={forn} columns={cols} defaultSort="prazoMedio" pageSize={7} />
      </Card>
    </div>
  )
}

function Anomalias({ rows, nomes }) {
  const [regra, setRegra] = useState('')
  const regras = useMemo(() => {
    const preco = new Map()
    for (const r of rows) {
      if (r.qtd > 0 && r.venda > 0) {
        const k = chaveProduto(r.material)
        preco.set(k, [...(preco.get(k) || []), r.venda / r.qtd])
      }
    }
    const med = new Map([...preco].filter(([, v]) => v.length >= 4).map(([k, v]) => [k, mediana(v)]))
    const vistos = new Map()
    for (const r of rows) {
      if (!r.pedido) continue
      const k = [r.pedido, chaveProduto(r.material), r.qtd, r.venda].join('|')
      vistos.set(k, (vistos.get(k) || 0) + 1)
    }
    const R = {
      'Markup acima de 100%': (r) => r.custo > 0 && r.lucro / r.custo > 1 && `markup ${fmtPct(r.lucro / r.custo)}`,
      'Venda abaixo do custo': (r) => r.lucro < 0 && `prejuízo ${fmtBRL2(r.lucro)}`,
      'Venda sem custo': (r) => r.venda > 0 && !(r.custo > 0) && 'custo zerado ou vazio',
      'Lucro ≠ venda – custo': (r) => Math.abs(r.lucro - (r.venda - r.custo)) > 1 && `diferença ${fmtBRL2(r.lucro - (r.venda - r.custo))}`,
      'Total ≠ preço × qtd': (r) => r.venda_unit && r.qtd && Math.abs(r.venda - r.venda_unit * r.qtd) > Math.max(1, r.venda * 0.01) && `unit × qtd = ${fmtBRL2(r.venda_unit * r.qtd)}`,
      'Preço fora do padrão': (r) => {
        const m = med.get(chaveProduto(r.material))
        const p = r.qtd > 0 ? r.venda / r.qtd : 0
        return m && p > 0 && (p / m > 3 || p / m < 1 / 3) && `unit ${fmtBRL2(p)} vs. mediana ${fmtBRL2(m)}`
      },
      'Data inválida': (r) => (!r.data || !r.data.startsWith('2026')) && `data ${r.data || 'vazia'}`,
      'Entrega antes do pedido': (r) => r.prev && (r.dcompra || r.data) && dia(r.prev) < dia(r.dcompra || r.data) && `previsão ${r.prev}`,
      'Possível duplicidade': (r) => r.pedido && vistos.get([r.pedido, chaveProduto(r.material), r.qtd, r.venda].join('|')) > 1 && 'mesmo pedido, produto, qtd e valor',
    }
    const out = {}
    for (const [nome, fn] of Object.entries(R)) {
      out[nome] = rows.map((r) => {
        const d = fn(r)
        return d ? { ...r, nome: nomes.get(chaveProduto(r.material)) || r.material, detalhe: d, mesNome: MESES[r.mes - 1] } : null
      }).filter(Boolean)
    }
    return out
  }, [rows, nomes])
  const nomesRegras = Object.keys(regras)
  const atual = regra || nomesRegras[0]
  const lista = regras[atual]
  const cols = [
    { key: 'mesNome', label: 'Mês' }, { key: 'pedido', label: 'Pedido' }, { key: 'vendedor', label: 'Vendedor' }, { key: 'nome', label: 'Produto' },
    { key: 'qtd', label: 'Qtd', num: true, fmt: fmtInt }, { key: 'custo', label: 'Custo', num: true, fmt: fmtBRL2 }, { key: 'venda', label: 'Venda', num: true, fmt: fmtBRL2 },
    { key: 'lucro', label: 'Lucro', num: true, fmt: fmtBRL2 }, { key: 'detalhe', label: 'Por que' },
  ]
  const exportar = () => download(`anomalias-${atual}.csv`, toCSV(lista, [
    { label: 'Mês', key: 'mesNome' }, { label: 'Pedido', key: 'pedido' }, { label: 'Vendedor', key: 'vendedor' }, { label: 'Produto', key: 'nome' }, { label: 'Qtd', key: 'qtd' },
    { label: 'Custo', key: 'custo', csv: (r) => String(r.custo).replace('.', ',') }, { label: 'Venda', key: 'venda', csv: (r) => String(r.venda).replace('.', ',') },
    { label: 'Lucro', key: 'lucro', csv: (r) => String(r.lucro).replace('.', ',') }, { label: 'Motivo', key: 'detalhe' },
  ]))
  return (
    <>
      <div className="kpis">
        {nomesRegras.map((n) => (
          <button key={n} className={'kpi btn' + (n === atual ? ' sel' : '') + (regras[n].length ? ' bad' : '')} onClick={() => setRegra(n)}>
            <span className="kpi-label">{n}</span>
            <strong className="kpi-value">{fmtInt(regras[n].length)}</strong>
            <span className="kpi-sub">{fmtBRL(soma(regras[n], 'venda'))} em vendas</span>
          </button>
        ))}
      </div>
      <Card title={`Anomalias: ${atual}`} hint="Regras automáticas de qualidade de dado. Nem toda ocorrência é erro, mas todas merecem uma olhada." actions={<button className="ghost" onClick={exportar}>Exportar CSV</button>}>
        <RankTable key={atual} rows={lista} columns={cols} defaultSort="venda" pageSize={12} />
      </Card>
    </>
  )
}

// ---------------------------------------------------------------- Mercado Livre
const entregue = (r) => /^(Entregue|Venda entregue)/.test(r.estado)

function PosVendaMl({ filtros }) {
  const [conta, setConta] = useState('')
  const { ml, base } = useMlFiltrado(filtros, { conta, status: 'todas' })
  const contas = useMemo(() => (ml ? [...new Set(ml.map((r) => r.conta))].sort() : []), [ml])

  const k = useMemo(() => {
    const por = (g) => base.filter((r) => r.grupo === g)
    const dev = por('Devolvida'), canc = por('Cancelada'), nent = por('Não entregue')
    return {
      pedidos: base.length, venda: soma(base, 'venda'), dev, canc, nent,
      reemb: -soma(base, 'reemb'), recl: base.filter((r) => r.recl).length, med: base.filter((r) => r.med).length,
    }
  }, [base])

  const porConta = useMemo(() => groupBy(base, (r) => r.conta).map((g) => {
    const rs = base.filter((r) => r.conta === g.nome)
    const dev = rs.filter((r) => r.grupo === 'Devolvida'), canc = rs.filter((r) => r.grupo === 'Cancelada')
    return { nome: g.nome, pedidos: rs.length, venda: g.venda, taxaDev: rs.length ? dev.length / rs.length : 0, taxaCanc: rs.length ? canc.length / rs.length : 0, valorDev: soma(dev, 'venda'), retido: soma(dev, 'total'), reemb: -soma(rs, 'reemb') }
  }), [base])

  const anuncios = useMemo(() => {
    const m = new Map()
    for (const r of base) {
      const key = r.anun || r.titulo
      const a = m.get(key) || { nome: r.titulo, pedidos: 0, dev: 0, canc: 0, venda: 0, valorDev: 0 }
      a.pedidos++
      if (r.grupo === 'Devolvida') { a.dev++; a.valorDev += r.venda }
      if (r.grupo === 'Cancelada') a.canc++
      a.venda += r.venda
      m.set(key, a)
    }
    return [...m.values()].filter((a) => a.pedidos >= 15).map((a) => ({ ...a, taxaDev: a.dev / a.pedidos, taxaCanc: a.canc / a.pedidos }))
  }, [base])

  const motivos = useMemo(() => groupBy(base.filter((r) => r.motivo), (r) => r.motivo.replace(/^(está|estão|tem|têm|apresenta) /, '$1 ')).sort((a, b) => b.linhas - a.linhas).slice(0, 10), [base])
  const resultados = useMemo(() => groupBy(base.filter((r) => r.res), (r) => r.res).sort((a, b) => b.linhas - a.linhas), [base])

  const nfe = useMemo(() => {
    const ent = base.filter((r) => r.grupo === 'Válida' && entregue(r))
    const g = groupBy(ent, (r) => r.nfe).sort((a, b) => b.linhas - a.linhas)
    const sem = ent.filter((r) => r.nfe !== 'Autorizada')
    const mensal = groupBy(ent, (r) => r.mes).sort((a, b) => a.nome - b.nome).map((m) => {
      const rs = ent.filter((r) => r.mes === m.nome)
      const s = rs.filter((r) => r.nfe !== 'Autorizada')
      return { mes: MESES[m.nome - 1], pct: rs.length ? s.length / rs.length : 0, valor: soma(s, 'venda') }
    })
    return { ent, g, sem, mensal }
  }, [base])

  if (!ml) return <div className="loading">Carregando vendas do marketplace…</div>
  const ccols = [
    { key: 'nome', label: 'Conta' }, { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
    { key: 'taxaDev', label: '% devolvidos', num: true, fmt: fmtPct }, { key: 'taxaCanc', label: '% cancelados', num: true, fmt: fmtPct },
    { key: 'valorDev', label: 'Venda devolvida', num: true, fmt: fmtBRL }, { key: 'retido', label: 'Líquido ainda recebido', num: true, fmt: fmtBRL }, { key: 'reemb', label: 'Reembolsos', num: true, fmt: fmtBRL },
  ]
  const acols = [
    { key: 'nome', label: 'Anúncio' }, { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
    { key: 'taxaDev', label: '% devolvidos', num: true, fmt: fmtPct }, { key: 'taxaCanc', label: '% cancelados', num: true, fmt: fmtPct },
    { key: 'valorDev', label: 'Venda devolvida', num: true, fmt: fmtBRL }, { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
  ]
  const ncols = [
    { key: 'nome', label: 'Situação da NF-e' }, { key: 'linhas', label: 'Pedidos entregues', num: true, fmt: fmtInt },
    { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
  ]
  return (
    <>
      <div className="toolbar">
        <label className="field">
          <span>Conta</span>
          <select value={conta} onChange={(e) => setConta(e.target.value)}>
            <option value="">Todas</option>
            {contas.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <p className="hint inline">Considera todas as situações de venda (válidas, devolvidas, canceladas). Segue os filtros de mês e busca do topo.</p>
      </div>
      <div className="kpis">
        <Kpi label="Devolvidos" value={fmtInt(k.dev.length)} sub={`${fmtPct(k.pedidos ? k.dev.length / k.pedidos : 0)} dos pedidos · ${fmtBRL(soma(k.dev, 'venda'))}`} tone="bad" />
        <Kpi label="Cancelados" value={fmtInt(k.canc.length)} sub={`${fmtPct(k.pedidos ? k.canc.length / k.pedidos : 0)} · ${fmtBRL(soma(k.canc, 'venda'))}`} />
        <Kpi label="Não entregues" value={fmtInt(k.nent.length)} sub={fmtBRL(soma(k.nent, 'venda'))} />
        <Kpi label="Reembolsos pagos" value={fmtBRL(k.reemb)} sub="cancelamentos e reembolsos do relatório" tone="bad" />
        <Kpi label="Reclamações abertas" value={fmtInt(k.recl)} sub={`${fmtInt(k.med)} em mediação`} />
        <Kpi label="Entregues sem NF-e autorizada" value={fmtInt(nfe.sem.length)} sub={`${fmtPct(nfe.ent.length ? nfe.sem.length / nfe.ent.length : 0)} · ${fmtBRL(soma(nfe.sem, 'venda'))}`} tone={nfe.sem.length ? 'bad' : 'good'} />
      </div>

      <Card title="Devoluções por conta" hint="Líquido ainda recebido = o que sobrou das vendas devolvidas depois dos estornos.">
        <RankTable rows={porConta} columns={ccols} defaultSort="pedidos" pageSize={6} />
      </Card>

      <div className="grid2">
        <Card title="Por que os produtos voltam" hint="Motivo registrado na inspeção do Mercado Livre nas devoluções recebidas.">
          <div className="chart h320">
            <ResponsiveContainer>
              <BarChart data={motivos} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e8ebf2" />
                <XAxis type="number" tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="nome" width={190} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                <Tooltip {...tip} formatter={(v) => fmtInt(v)} />
                <Bar dataKey="linhas" name="Devoluções" fill="#d64545" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Resultado da inspeção" hint="Se o produto devolvido pôde ser revendido.">
          <ul className="toplist">
            {resultados.map((x) => <li key={x.nome}><span>{x.nome}</span><b>{fmtInt(x.linhas)}</b><em>{fmtBRL(x.venda)}</em></li>)}
            {!resultados.length && <li><span>Sem inspeções no filtro.</span></li>}
          </ul>
        </Card>
      </div>

      <Card title="Anúncios que mais geram devolução" hint="Anúncios com 15+ pedidos no filtro. Ordene por “% devolvidos” para achar os problemáticos.">
        <RankTable rows={anuncios} columns={acols} defaultSort="valorDev" pageSize={10} />
      </Card>

      <div className="grid2 tables">
        <Card title="Risco fiscal: NF-e dos pedidos entregues" hint="Pedidos válidos já entregues, por situação da nota fiscal.">
          <RankTable rows={nfe.g} columns={ncols} defaultSort="linhas" pageSize={8} />
        </Card>
        <Card title="% entregues sem NF-e autorizada, por mês" hint="Inclui nota não emitida, cancelada, recusada e inutilizada.">
          <div className="chart h260">
            <ResponsiveContainer>
              <BarChart data={nfe.mensal} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="mes" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={(v) => fmtPct(v)} tickLine={false} axisLine={false} width={48} />
                <Tooltip {...tip} formatter={(v, n) => (n === '% sem NF-e' ? fmtPct(v) : fmtBRL(v))} />
                <Bar dataKey="pct" name="% sem NF-e" fill="#d64545" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </>
  )
}

export default function Alertas({ rows, filtros }) {
  const [sec, setSec] = useState('dev')
  const nomes = useMemo(() => nomesPorChave(rows, (r) => r.material), [rows])
  return (
    <>
      <div className="toolbar">
        <Segmented value={sec} onChange={setSec} options={[
          { value: 'dev', label: 'Devoluções (planilha)' }, { value: 'ent', label: 'Prazos de entrega' }, { value: 'anom', label: 'Anomalias de dados' }, { value: 'ml', label: 'Pós-venda e fiscal (Mercado Livre)' },
        ]} />
      </div>
      {sec === 'dev' && <Devolucoes rows={rows} />}
      {sec === 'ent' && <Entregas rows={rows} />}
      {sec === 'anom' && <Anomalias rows={rows} nomes={nomes} />}
      {sec === 'ml' && <PosVendaMl filtros={filtros} />}
    </>
  )
}
