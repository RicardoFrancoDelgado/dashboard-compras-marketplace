import React, { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Kpi, RankTable, Segmented } from './components.jsx'
import { fmtBRL, fmtBRL2, fmtCompact, fmtInt, fmtPct } from './lib.js'
import { chaveProduto, familia, jaccard, nomesPorChave, soma, tokens } from './analytics.js'
import { useMlFiltrado } from './ml.js'

const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e3e6ee', fontSize: 13 } }
const guarda = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sem storage */ }
}
const le = (k, padrao) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? padrao } catch { return padrao }
}

// ---------------------------------------------------------------- lucro real + preço mínimo
function LucroReal({ filtros, planilha }) {
  const { rows, ml } = useMlFiltrado(filtros, { status: 'validas' })
  const [custos, setCustos] = useState(() => le('custosMl', {}))
  const [alvo, setAlvo] = useState(() => le('margemAlvoMl', 15))
  const [mostrar, setMostrar] = useState(60)
  const mudaCusto = (id, v) => {
    const n = { ...custos }
    if (v === '' || Number.isNaN(+v)) delete n[id]
    else n[id] = +v
    setCustos(n)
    guarda('custosMl', n)
  }
  const mudaAlvo = (v) => {
    setAlvo(v)
    guarda('margemAlvoMl', v)
  }

  // produtos da planilha com custo unitário, para sugerir custo aos anúncios
  const catalogo = useMemo(() => {
    const m = new Map()
    for (const r of planilha) {
      if (!(r.qtd > 0) || !(r.custo > 0)) continue
      const k = chaveProduto(r.material)
      const p = m.get(k) || { nome: r.material, tk: tokens(r.material), custo: 0, qtd: 0 }
      p.custo += r.custo
      p.qtd += r.qtd
      m.set(k, p)
    }
    return [...m.values()]
  }, [planilha])

  const itens = useMemo(() => {
    const m = new Map()
    for (const r of rows) {
      const id = r.anun || r.titulo
      const a = m.get(id) || { id, nome: r.titulo, unid: 0, venda: 0, tarifa: 0, frete: 0, total: 0 }
      a.unid += r.unid
      a.venda += r.venda
      a.tarifa += r.tarifa
      a.frete += r.frete
      a.total += r.total
      m.set(id, a)
    }
    return [...m.values()].filter((a) => a.venda > 0 && a.unid > 0).sort((a, b) => b.venda - a.venda).map((a) => {
      const tk = tokens(a.nome)
      let melhor = null
      for (const p of catalogo) {
        const j = jaccard(tk, p.tk)
        if (j >= 0.5 && (!melhor || j > melhor.j)) melhor = { j, nome: p.nome, custoUnit: p.custo / p.qtd }
      }
      return { ...a, sugestao: melhor, precoMedio: a.venda / a.unid, tarifaPct: -a.tarifa / a.venda, freteUnit: -a.frete / a.unid }
    })
  }, [rows, catalogo])

  const topo = itens.slice(0, mostrar)
  const linhas = topo.map((a) => {
    const c = custos[a.id]
    const temCusto = c != null
    const lucro = temCusto ? a.total - c * a.unid : null
    const den = 1 - a.tarifaPct - alvo / 100
    const min = temCusto && den > 0 ? (c + a.freteUnit) / den : null
    return { ...a, custo: c, lucro, margem: lucro != null ? lucro / a.venda : null, min, folga: min ? a.precoMedio / min - 1 : null }
  })
  const cobertos = linhas.filter((l) => l.custo != null)
  const vendaTotal = soma(itens, 'venda')
  const abaixo = cobertos.filter((l) => l.min && l.precoMedio < l.min)
  const nSug = linhas.filter((l) => l.custo == null && l.sugestao).length
  const aceitarTodas = () => {
    const n = { ...custos }
    for (const l of linhas) if (n[l.id] == null && l.sugestao) n[l.id] = +l.sugestao.custoUnit.toFixed(2)
    setCustos(n)
    guarda('custosMl', n)
  }

  if (!ml) return <div className="loading">Carregando…</div>
  return (
    <>
      <div className="toolbar">
        <label className="field small">
          <span>Margem desejada sobre o preço (%)</span>
          <input type="number" min="0" max="80" step="1" value={alvo} onChange={(e) => mudaAlvo(Math.max(0, +e.target.value || 0))} />
        </label>
        <label className="field small">
          <span>Anúncios na lista</span>
          <select value={mostrar} onChange={(e) => setMostrar(+e.target.value)}>
            {[30, 60, 100, 200].map((n) => <option key={n} value={n}>{n} maiores</option>)}
          </select>
        </label>
        {nSug > 0 && <button className="ghost" onClick={aceitarTodas}>Aceitar {nSug} sugestões da planilha</button>}
        {Object.keys(custos).length > 0 && <button className="ghost" onClick={() => { setCustos({}); guarda('custosMl', {}) }}>Limpar custos</button>}
      </div>
      <p className="hint inline">
        O relatório do Mercado Livre não traz o custo do produto. Informe o custo unitário de cada anúncio (fica salvo só neste navegador) ou aceite a sugestão quando o nome do
        anúncio é parecido com um produto comprado na planilha anual. Sugestões por nome podem estar erradas: confira antes de aceitar.
      </p>
      <div className="kpis">
        <Kpi label="Cobertura de custo" value={fmtPct(vendaTotal ? soma(cobertos, 'venda') / vendaTotal : 0)} sub={`${fmtInt(cobertos.length)} anúncios com custo informado`} />
        <Kpi label="Lucro real (cobertos)" value={fmtBRL(soma(cobertos, 'lucro'))} tone="good" sub="líquido do Mercado Livre – custo do produto" />
        <Kpi label="Margem real (cobertos)" value={fmtPct(soma(cobertos, 'venda') ? soma(cobertos, 'lucro') / soma(cobertos, 'venda') : 0)} />
        <Kpi label="Abaixo do preço mínimo" value={fmtInt(abaixo.length)} sub={`para margem de ${alvo}%`} tone={abaixo.length ? 'bad' : 'good'} />
      </div>
      <Card title="Lucro real e preço mínimo viável por anúncio" hint="Preço mínimo = (custo + frete por unidade) ÷ (1 – tarifa % – margem desejada), usando a tarifa e o frete médios que o anúncio teve no período. Folga = quanto o preço médio está acima do mínimo.">
        <div className="table-scroll">
          <table className="edit">
            <thead>
              <tr>
                <th>Anúncio</th><th className="num">Unid.</th><th className="num">Preço médio</th><th className="num">Tarifa %</th><th className="num">Frete/unid.</th>
                <th className="num">Custo unit.</th><th className="num">Lucro real</th><th className="num">Margem</th><th className="num">Preço mínimo</th><th className="num">Folga</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.id}>
                  <td><span title={l.nome} className="trunc">{l.nome}</span></td>
                  <td className="num">{fmtInt(l.unid)}</td>
                  <td className="num">{fmtBRL2(l.precoMedio)}</td>
                  <td className="num">{fmtPct(l.tarifaPct)}</td>
                  <td className="num">{fmtBRL2(l.freteUnit)}</td>
                  <td className="num">
                    <input type="number" min="0" step="0.01" value={l.custo ?? ''} placeholder={l.sugestao ? l.sugestao.custoUnit.toFixed(2) : 'custo'} onChange={(e) => mudaCusto(l.id, e.target.value)} aria-label={`Custo unitário de ${l.nome}`} />
                    {l.custo == null && l.sugestao && (
                      <button className="mini" title={`Sugestão: ${l.sugestao.nome}`} onClick={() => mudaCusto(l.id, l.sugestao.custoUnit.toFixed(2))}>usar</button>
                    )}
                  </td>
                  <td className={'num' + (l.lucro != null && l.lucro < 0 ? ' neg' : '')}>{l.lucro != null ? fmtBRL(l.lucro) : '–'}</td>
                  <td className={'num' + (l.margem != null && l.margem < 0 ? ' neg' : '')}>{l.margem != null ? fmtPct(l.margem) : '–'}</td>
                  <td className="num">{l.min ? fmtBRL2(l.min) : '–'}</td>
                  <td className={'num' + (l.folga != null && l.folga < 0 ? ' neg' : '')}>{l.folga != null ? fmtPct(l.folga) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}

// ---------------------------------------------------------------- canal por família
function CanalPorFamilia({ filtros, planilha }) {
  const { rows } = useMlFiltrado(filtros, { status: 'validas' })
  const [so, setSo] = useState('ambos')
  const dados = useMemo(() => {
    const m = new Map()
    const get = (f) => m.get(f) || m.set(f, { nome: f, pVenda: 0, pLucro: 0, pQtd: 0, mVenda: 0, mLiq: 0, mQtd: 0 }).get(f)
    for (const r of planilha) {
      const a = get(familia(r.material))
      a.pVenda += r.venda
      a.pLucro += r.lucro
      a.pQtd += r.qtd
    }
    for (const r of rows) {
      const a = get(familia(r.titulo))
      a.mVenda += r.venda
      a.mLiq += r.total
      a.mQtd += r.unid
    }
    return [...m.values()].map((a) => ({
      ...a, pMargem: a.pVenda ? a.pLucro / a.pVenda : 0, mLiqPct: a.mVenda ? a.mLiq / a.mVenda : 0,
      pPreco: a.pQtd ? a.pVenda / a.pQtd : 0, mPreco: a.mQtd ? a.mVenda / a.mQtd : 0, ambos: a.pVenda > 0 && a.mVenda > 0,
    })).filter((a) => so === 'ambos' ? a.ambos : true)
  }, [planilha, rows, so])
  const cols = [
    { key: 'nome', label: 'Família' },
    { key: 'pVenda', label: 'Vendedores: faturamento', num: true, fmt: fmtBRL },
    { key: 'pMargem', label: 'Vendedores: margem', num: true, fmt: fmtPct },
    { key: 'pPreco', label: 'Vendedores: preço/unid.', num: true, fmt: fmtBRL2 },
    { key: 'mVenda', label: 'Marketplace: faturamento', num: true, fmt: fmtBRL },
    { key: 'mLiqPct', label: 'Marketplace: líquido %', num: true, fmt: fmtPct },
    { key: 'mPreco', label: 'Marketplace: preço/unid.', num: true, fmt: fmtBRL2 },
  ]
  const grafico = [...dados].sort((a, b) => b.pVenda + b.mVenda - a.pVenda - a.mVenda).slice(0, 10)
  return (
    <>
      <div className="toolbar">
        <div><span className="lbl">Mostrar</span><Segmented value={so} onChange={setSo} options={[{ value: 'ambos', label: 'Famílias nos dois canais' }, { value: 'todas', label: 'Todas' }]} /></div>
        <p className="hint inline">Famílias são agrupadas por palavras do nome (ex.: toner, pilhas, cabos), já que os catálogos dos dois canais quase não têm produtos idênticos. Margem dos vendedores é lucro ÷ venda; “líquido %” do marketplace é o que sobra após tarifa e frete, sem custo do produto, então os dois não são diretamente comparáveis.</p>
      </div>
      <Card title="Faturamento por família e canal" hint="Marketplace usa vendas válidas; ambos respeitam os filtros de mês do topo.">
        <div className="chart h340">
          <ResponsiveContainer>
            <BarChart data={grafico} margin={{ top: 8, right: 8, left: 0, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
              <XAxis dataKey="nome" tickLine={false} axisLine={false} interval={0} angle={-20} textAnchor="end" tick={{ fontSize: 11 }} height={60} />
              <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
              <Tooltip {...tip} formatter={(v) => fmtBRL(v)} />
              <Legend verticalAlign="top" />
              <Bar dataKey="pVenda" name="Vendedores" fill="#2f5fd0" radius={[4, 4, 0, 0]} />
              <Bar dataKey="mVenda" name="Marketplace" fill="#e07b1f" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Comparação por família">
        <RankTable rows={dados} columns={cols} defaultSort="mVenda" pageSize={13} />
      </Card>
    </>
  )
}

export default function Cruzar({ filtros, planilha, planilhaFiltrada }) {
  const [sec, setSec] = useState('lucro')
  return (
    <>
      <div className="toolbar">
        <Segmented value={sec} onChange={setSec} options={[{ value: 'lucro', label: 'Lucro real e preço mínimo (ML)' }, { value: 'familia', label: 'Canal por família' }]} />
      </div>
      {sec === 'lucro' && <LucroReal filtros={filtros} planilha={planilha} />}
      {sec === 'familia' && <CanalPorFamilia filtros={filtros} planilha={planilhaFiltrada} />}
    </>
  )
}
