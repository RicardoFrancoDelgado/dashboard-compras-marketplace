import React, { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Kpi, RankTable, Segmented } from './components.jsx'
import { fmtBRL, fmtBRL2, fmtCompact, fmtInt, fmtPct, groupBy } from './lib.js'
import { DIAS_SEMANA, soma, useMlFiltrado } from './ml.js'
import { media } from './analytics.js'

const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e3e6ee', fontSize: 13 } }
const COR = { azul: '#2f5fd0', verde: '#13a085', laranja: '#e07b1f', vermelho: '#d64545', cinza: '#9aa3b5' }

const REGIAO = {
  SP: 'Sudeste', RJ: 'Sudeste', MG: 'Sudeste', ES: 'Sudeste', PR: 'Sul', SC: 'Sul', RS: 'Sul',
  DF: 'Centro-Oeste', GO: 'Centro-Oeste', MT: 'Centro-Oeste', MS: 'Centro-Oeste',
  BA: 'Nordeste', SE: 'Nordeste', AL: 'Nordeste', PE: 'Nordeste', PB: 'Nordeste', RN: 'Nordeste', CE: 'Nordeste', PI: 'Nordeste', MA: 'Nordeste',
  PA: 'Norte', AM: 'Norte', AP: 'Norte', RR: 'Norte', RO: 'Norte', AC: 'Norte', TO: 'Norte',
}

const pedidosUnicos = (rs) => new Set(rs.map((r) => r.id)).size
const mediaCampo = (rs, k) => media(rs.filter((r) => r[k] != null).map((r) => r[k]))
const pct = (a, b) => (b ? a / b : 0)
const dec = (v) => (v == null || Number.isNaN(v) ? '–' : v.toFixed(1).replace('.', ','))

// métricas padrão de um conjunto de vendas; `todas` = mesmas vendas em todas as situações (para taxas de devolução)
function resumo(rs, todas = rs) {
  const venda = soma(rs, 'venda')
  const pedidos = pedidosUnicos(rs)
  const tarifa = -soma(rs, 'tarifa')
  const frete = -(soma(rs, 'tenv') + soma(rs, 'renv') + soma(rs, 'oenv'))
  const total = soma(rs, 'total')
  return {
    pedidos, unid: soma(rs, 'unid'), venda, tarifa, frete, total,
    ticket: pct(venda, pedidos), tarifaPct: pct(tarifa, venda), fretePct: pct(frete, venda), liquidoPct: pct(total, venda),
    fretePedido: pct(frete, pedidos), dias: mediaCampo(rs, 'dias'), despacho: mediaCampo(rs, 'dsp'),
    taxaDev: pct(todas.filter((r) => r.grupo === 'Devolvida').length, todas.length), taxaCanc: pct(todas.filter((r) => r.grupo === 'Cancelada').length, todas.length),
    ads: pct(soma(rs.filter((r) => r.ads), 'venda'), venda), premium: pct(soma(rs.filter((r) => r.tipo === 'Premium'), 'venda'), venda),
  }
}

const COLS_RESUMO = [
  { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
  { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
  { key: 'ticket', label: 'Ticket', num: true, fmt: fmtBRL },
  { key: 'tarifaPct', label: 'Tarifa %', num: true, fmt: fmtPct },
  { key: 'fretePct', label: 'Frete %', num: true, fmt: fmtPct },
  { key: 'liquidoPct', label: 'Líquido %', num: true, fmt: fmtPct },
]

// resume cada grupo de `rs` por `keyFn`, com taxas de devolução calculadas sobre `todas`
function agrupa(rs, todas, keyFn) {
  const idx = new Map()
  for (const r of todas) {
    const k = keyFn(r)
    if (!idx.has(k)) idx.set(k, [])
    idx.get(k).push(r)
  }
  const m = new Map()
  for (const r of rs) {
    const k = keyFn(r)
    if (!m.has(k)) m.set(k, [])
    m.get(k).push(r)
  }
  return [...m].map(([nome, g]) => ({ nome, ...resumo(g, idx.get(nome) || g) }))
}

// ---------------------------------------------------------------- cascata
function Cascata({ rows }) {
  const itens = useMemo(() => {
    const passos = [
      ['Faturamento', soma(rows, 'venda'), 'total'],
      ['Acréscimo pago pelo comprador', soma(rows, 'acr')],
      ['Taxa de parcelamento', soma(rows, 'parc')],
      ['Tarifa de venda e impostos', soma(rows, 'tarifa')],
      ['Receita de envio', soma(rows, 'renv')],
      ['Tarifa de envio', soma(rows, 'tenv')],
      ['Outros custos de envio', soma(rows, 'oenv')],
      ['Descontos e bônus', soma(rows, 'desc')],
      ['Cancelamentos e reembolsos', soma(rows, 'reemb')],
      ['Ajustes', soma(rows, 'outros')],
    ]
    let acc = 0
    const out = []
    for (const [nome, v, t] of passos) {
      if (t) { acc = v; out.push({ nome, valor: v, base: 0, delta: v, tipo: 'total' }); continue }
      if (Math.abs(v) < 0.5) continue
      out.push({ nome, valor: v, base: Math.min(acc, acc + v), delta: Math.abs(v), tipo: v >= 0 ? 'ganho' : 'perda' })
      acc += v
    }
    out.push({ nome: 'Líquido recebido', valor: acc, base: 0, delta: acc, tipo: 'total' })
    return out
  }, [rows])
  const venda = itens[0].valor
  const cor = { total: COR.azul, ganho: COR.verde, perda: COR.vermelho }
  const consumido = venda - itens[itens.length - 1].valor
  return (
    <>
      <div className="kpis">
        <Kpi label="Faturamento" value={fmtBRL(venda)} />
        <Kpi label="Consumido pelo marketplace" value={fmtBRL(consumido)} sub={`${fmtPct(pct(consumido, venda))} do faturamento`} tone="bad" />
        <Kpi label="Líquido recebido" value={fmtBRL(itens[itens.length - 1].valor)} sub={`${fmtPct(pct(itens[itens.length - 1].valor, venda))} do faturamento`} tone="good" />
      </div>
      <div className="grid2">
        <Card title="Para onde vai cada real do faturamento" hint="Cascata: o que entra e o que o Mercado Livre desconta até o líquido. Sem o custo do produto.">
          <div className="chart h340">
            <ResponsiveContainer>
              <BarChart data={itens} margin={{ top: 8, right: 8, left: 0, bottom: 56 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="nome" tickLine={false} axisLine={false} interval={0} angle={-30} textAnchor="end" tick={{ fontSize: 11 }} height={70} />
                <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={52} />
                <Tooltip {...tip} formatter={(v, n, p) => (n === 'base' ? null : [fmtBRL(p.payload.valor), p.payload.nome])} />
                <Bar dataKey="base" stackId="a" fill="transparent" isAnimationActive={false} />
                <Bar dataKey="delta" stackId="a" isAnimationActive={false}>
                  {itens.map((it, i) => <Cell key={i} fill={cor[it.tipo]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Detalhe da cascata" hint="Percentual sobre o faturamento.">
          <ul className="toplist cascata">
            {itens.map((it) => (
              <li key={it.nome}>
                <span>{it.nome}</span>
                <b className={it.valor < 0 ? 'neg' : ''}>{fmtBRL2(it.valor)}</b>
                <em className={it.valor < 0 ? 'neg' : ''}>{fmtPct(pct(it.valor, venda))}</em>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- anúncios
function Anuncios({ rows, base }) {
  const tipos = useMemo(() => agrupa(rows, base, (r) => r.tipo), [rows, base])
  const ads = useMemo(() => agrupa(rows, base, (r) => (r.ads ? 'Com publicidade' : 'Orgânica')), [rows, base])
  const lista = useMemo(() => {
    const titulos = new Map()
    for (const r of rows) titulos.set(r.anun || r.titulo, r.titulo)
    return agrupa(rows, base, (r) => r.anun || r.titulo).map((a) => {
      const rs = rows.filter((r) => (r.anun || r.titulo) === a.nome)
      return { ...a, id: a.nome, nome: titulos.get(a.nome), tipo: rs[0].tipo, preco: pct(a.venda, a.unid) }
    })
  }, [rows, base])
  const cols = [
    { key: 'nome', label: 'Anúncio' },
    { key: 'tipo', label: 'Tipo' },
    { key: 'unid', label: 'Unid.', num: true, fmt: fmtInt },
    { key: 'preco', label: 'Preço médio', num: true, fmt: fmtBRL2 },
    ...COLS_RESUMO.slice(1),
    { key: 'ads', label: '% por ads', num: true, fmt: fmtPct },
    { key: 'taxaDev', label: '% devol.', num: true, fmt: fmtPct },
  ]
  const tcols = [{ key: 'nome', label: 'Grupo' }, ...COLS_RESUMO, { key: 'taxaDev', label: '% devol.', num: true, fmt: fmtPct }, { key: 'taxaCanc', label: '% cancel.', num: true, fmt: fmtPct }]
  const comAds = ads.find((a) => a.nome === 'Com publicidade')
  const org = ads.find((a) => a.nome === 'Orgânica')
  return (
    <>
      <div className="kpis">
        <Kpi label="Vendas por publicidade" value={fmtPct(comAds ? comAds.venda / (comAds.venda + (org?.venda || 0)) : 0)} sub={fmtBRL(comAds?.venda)} />
        <Kpi label="Líquido % com ads" value={fmtPct(comAds?.liquidoPct)} sub="sem o custo da campanha" />
        <Kpi label="Líquido % orgânica" value={fmtPct(org?.liquidoPct)} tone="good" />
        <Kpi label="Anúncios ativos" value={fmtInt(lista.length)} sub="com venda no filtro" />
      </div>
      <div className="grid2 tables">
        <Card title="Clássico × Premium" hint="Premium cobra tarifa maior e libera parcelamento; veja se compensa em ticket e líquido.">
          <RankTable rows={tipos} columns={tcols} defaultSort="venda" pageSize={5} />
        </Card>
        <Card title="Com publicidade × orgânica" hint="O relatório de vendas não traz o custo da campanha (vem na fatura de publicidade). O líquido da venda por ads está superestimado.">
          <RankTable rows={ads} columns={tcols} defaultSort="venda" pageSize={5} />
        </Card>
      </div>
      <Card title="Ranking de anúncios" hint="Por número de anúncio. “Líquido %” = o que sobra após tarifa e frete, sobre o faturamento (sem custo do produto).">
        <RankTable rows={lista} columns={cols} defaultSort="venda" pageSize={12} shareKey="venda" />
      </Card>
    </>
  )
}

// ---------------------------------------------------------------- logística
function Logistica({ rows, base }) {
  const forma = useMemo(() => agrupa(rows, base, (r) => r.forma), [rows, base])
  const transp = useMemo(() => agrupa(rows, base, (r) => r.transp), [rows, base])
  const comDias = rows.filter((r) => r.dias != null)
  const faixas = [['Até 1 dia', 0, 1], ['2–3 dias', 1.0001, 3], ['4–5 dias', 3.0001, 5], ['6–7 dias', 5.0001, 7], ['8–10 dias', 7.0001, 10], ['Mais de 10', 10.0001, 999]]
    .map(([nome, lo, hi]) => ({ nome, pedidos: comDias.filter((r) => r.dias >= lo && r.dias <= hi).length }))
  const cols = [
    { key: 'nome', label: 'Grupo' }, { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
    { key: 'dias', label: 'Dias até entregar', num: true, fmt: dec }, { key: 'despacho', label: 'Dias até despachar', num: true, fmt: dec },
    { key: 'fretePedido', label: 'Frete líquido/pedido', num: true, fmt: fmtBRL2 }, { key: 'fretePct', label: 'Frete %', num: true, fmt: fmtPct },
    { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
  ]
  const r = resumo(rows, base)
  return (
    <>
      <div className="kpis">
        <Kpi label="Prazo médio até a entrega" value={`${dec(r.dias)} dias`} sub={`${fmtInt(comDias.length)} pedidos com data de entrega`} />
        <Kpi label="Tempo até despachar" value={`${dec(r.despacho)} dias`} sub="da venda ao “a caminho”" />
        <Kpi label="Entregues em até 3 dias" value={fmtPct(pct(comDias.filter((x) => x.dias <= 3).length, comDias.length))} tone="good" />
        <Kpi label="Frete líquido por pedido" value={fmtBRL2(r.fretePedido)} sub={`${fmtPct(r.fretePct)} do faturamento`} />
      </div>
      <div className="grid2">
        <Card title="Distribuição do prazo de entrega" hint="Dias entre a venda e a entrega.">
          <div className="chart h260">
            <ResponsiveContainer>
              <BarChart data={faixas} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="nome" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={44} />
                <Tooltip {...tip} formatter={(v) => fmtInt(v)} />
                <Bar dataKey="pedidos" name="Pedidos" fill={COR.azul} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Por forma de entrega" hint="Full, Flex, coleta e agência: prazo e custo de cada uma.">
          <RankTable rows={forma} columns={cols} defaultSort="venda" pageSize={6} />
        </Card>
      </div>
      <Card title="Por transportador" hint="Prazo de despacho e entrega e custo de frete por transportador.">
        <RankTable rows={transp} columns={cols} defaultSort="venda" pageSize={8} />
      </Card>
    </>
  )
}

// ---------------------------------------------------------------- geografia
function Geografia({ rows, base }) {
  const ufs = useMemo(() => agrupa(rows, base, (r) => r.uf).map((u) => ({ ...u, regiao: REGIAO[u.nome] || 'N/I' })), [rows, base])
  const regioes = useMemo(() => agrupa(rows, base, (r) => REGIAO[r.uf] || 'N/I'), [rows, base])
  const cidades = useMemo(() => agrupa(rows.filter((r) => r.cid), base, (r) => `${r.cid} / ${r.uf}`), [rows, base])
  const cols = [
    { key: 'nome', label: 'UF' }, { key: 'regiao', label: 'Região' }, ...COLS_RESUMO,
    { key: 'fretePedido', label: 'Frete/pedido', num: true, fmt: fmtBRL2 }, { key: 'dias', label: 'Dias entrega', num: true, fmt: dec }, { key: 'taxaDev', label: '% devol.', num: true, fmt: fmtPct },
  ]
  const ccols = [{ key: 'nome', label: 'Cidade / UF' }, ...COLS_RESUMO, { key: 'fretePedido', label: 'Frete/pedido', num: true, fmt: fmtBRL2 }, { key: 'dias', label: 'Dias entrega', num: true, fmt: dec }]
  const grafico = [...ufs].filter((u) => u.pedidos >= 30).sort((a, b) => b.venda - a.venda).slice(0, 14)
  return (
    <>
      <div className="grid2">
        <Card title="Frete e líquido por estado" hint="Estados com 30+ pedidos, ordenados por faturamento. Frete alto em estados distantes come a margem.">
          <div className="chart h340">
            <ResponsiveContainer>
              <BarChart data={grafico} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="nome" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={(v) => fmtPct(v)} tickLine={false} axisLine={false} width={48} />
                <Tooltip {...tip} formatter={(v) => fmtPct(v)} />
                <Legend />
                <Bar dataKey="fretePct" name="Frete %" fill={COR.laranja} radius={[4, 4, 0, 0]} />
                <Bar dataKey="liquidoPct" name="Líquido %" fill={COR.verde} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Por região" hint="Soma dos estados de cada região.">
          <RankTable rows={regioes} columns={[{ key: 'nome', label: 'Região' }, ...COLS_RESUMO, { key: 'dias', label: 'Dias entrega', num: true, fmt: dec }]} defaultSort="venda" pageSize={6} />
        </Card>
      </div>
      <Card title="Estados" hint="Clique nos cabeçalhos para ordenar.">
        <RankTable rows={ufs} columns={cols} defaultSort="venda" pageSize={10} />
      </Card>
      <Card title="Cidades" hint="Ordene por frete/pedido para achar onde entregar custa mais.">
        <RankTable rows={cidades} columns={ccols} defaultSort="venda" pageSize={12} />
      </Card>
    </>
  )
}

// ---------------------------------------------------------------- horário
function Horario({ rows }) {
  const [metrica, setMetrica] = useState('pedidos')
  const datados = rows.filter((r) => r.hora != null && r.dow != null)
  const grade = useMemo(() => {
    const g = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ pedidos: 0, venda: 0 })))
    for (const r of datados) {
      const c = g[r.dow][r.hora]
      c.pedidos++
      c.venda += r.venda
    }
    return g
  }, [datados])
  const max = Math.max(...grade.flat().map((c) => c[metrica]), 1)
  const porHora = Array.from({ length: 24 }, (_, h) => ({ hora: `${h}h`, pedidos: grade.reduce((s, d) => s + d[h].pedidos, 0), venda: grade.reduce((s, d) => s + d[h].venda, 0) }))
  const porDow = DIAS_SEMANA.map((nome, d) => ({ nome, pedidos: grade[d].reduce((s, c) => s + c.pedidos, 0), venda: grade[d].reduce((s, c) => s + c.venda, 0) }))
  const picoH = [...porHora].sort((a, b) => b[metrica] - a[metrica])[0]
  const picoD = [...porDow].sort((a, b) => b[metrica] - a[metrica])[0]
  const fmt = metrica === 'venda' ? fmtBRL : fmtInt
  return (
    <>
      <div className="toolbar">
        <div><span className="lbl">Medir por</span><Segmented value={metrica} onChange={setMetrica} options={[{ value: 'pedidos', label: 'Pedidos' }, { value: 'venda', label: 'Faturamento' }]} /></div>
        <p className="hint inline">Hora e dia da semana da venda, no horário do relatório.</p>
      </div>
      <div className="kpis">
        <Kpi label="Hora de pico" value={picoH.hora} sub={fmt(picoH[metrica])} />
        <Kpi label="Dia mais forte" value={picoD.nome} sub={fmt(picoD[metrica])} />
        <Kpi label="Vendas à noite (0h–6h)" value={fmtPct(pct(porHora.slice(0, 6).reduce((s, h) => s + h.pedidos, 0), datados.length))} sub="dos pedidos" />
        <Kpi label="Fim de semana" value={fmtPct(pct(porDow[5].pedidos + porDow[6].pedidos, datados.length))} sub="dos pedidos" />
      </div>
      <Card title="Mapa de calor: dia da semana × hora" hint="Quanto mais escuro, mais vendas. Útil para escolher horário de subir anúncio, trocar preço ou responder perguntas.">
        <div className="heat" role="img" aria-label="Mapa de calor de vendas por dia e hora">
          <div className="heat-row head"><span />{Array.from({ length: 24 }, (_, h) => <i key={h}>{h % 3 === 0 ? h : ''}</i>)}</div>
          {grade.map((linha, d) => (
            <div className="heat-row" key={d}>
              <span>{DIAS_SEMANA[d]}</span>
              {linha.map((c, h) => (
                <b key={h} title={`${DIAS_SEMANA[d]} ${h}h: ${fmtInt(c.pedidos)} pedidos · ${fmtBRL(c.venda)}`} style={{ background: `rgba(47,95,208,${(0.06 + 0.94 * (c[metrica] / max)).toFixed(3)})` }} />
              ))}
            </div>
          ))}
        </div>
      </Card>
      <div className="grid2">
        <Card title="Por hora do dia">
          <div className="chart h260">
            <ResponsiveContainer>
              <BarChart data={porHora} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="hora" tickLine={false} axisLine={false} interval={1} tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={metrica === 'venda' ? fmtCompact : undefined} tickLine={false} axisLine={false} width={48} />
                <Tooltip {...tip} formatter={(v) => fmt(v)} />
                <Bar dataKey={metrica} name={metrica === 'venda' ? 'Faturamento' : 'Pedidos'} fill={COR.azul} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Por dia da semana">
          <div className="chart h260">
            <ResponsiveContainer>
              <BarChart data={porDow} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="nome" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={metrica === 'venda' ? fmtCompact : undefined} tickLine={false} axisLine={false} width={48} />
                <Tooltip {...tip} formatter={(v) => fmt(v)} />
                <Bar dataKey={metrica} name={metrica === 'venda' ? 'Faturamento' : 'Pedidos'} fill={COR.verde} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- kits
function Kits({ rows, base }) {
  const tipo = (r) => (r.kit ? 'Kit' : r.pacote ? 'Pacote com vários produtos' : 'Avulso')
  const g = useMemo(() => agrupa(rows, base, tipo).map((x) => ({ ...x, unidPedido: pct(x.unid, x.pedidos) })), [rows, base])
  const kits = useMemo(() => agrupa(rows.filter((r) => r.kit), base, (r) => r.titulo), [rows, base])
  const cols = [{ key: 'nome', label: 'Formato' }, ...COLS_RESUMO, { key: 'unidPedido', label: 'Unid./pedido', num: true, fmt: (v) => dec(v) }, { key: 'taxaDev', label: '% devol.', num: true, fmt: fmtPct }]
  return (
    <>
      <div className="kpis">
        {g.map((x) => <Kpi key={x.nome} label={x.nome} value={fmtBRL(x.venda)} sub={`${fmtInt(x.pedidos)} pedidos · ticket ${fmtBRL(x.ticket)}`} />)}
      </div>
      <Card title="Kit × avulso × pacote" hint="Kit = anúncio de kit (SKU MLKIT). Pacote = uma compra com vários anúncios diferentes.">
        <RankTable rows={g} columns={cols} defaultSort="venda" pageSize={5} />
      </Card>
      <Card title="Kits mais vendidos">
        <RankTable rows={kits} columns={cols.filter((c) => c.key !== 'unidPedido')} defaultSort="venda" pageSize={10} shareKey="venda" />
      </Card>
    </>
  )
}

// ---------------------------------------------------------------- contas
function Contas({ rows, base }) {
  const contas = useMemo(() => [...new Set(base.map((r) => r.conta))].sort(), [base])
  const dados = useMemo(() => contas.map((c) => {
    const rs = rows.filter((r) => r.conta === c)
    const b = base.filter((r) => r.conta === c)
    const ent = b.filter((r) => r.grupo === 'Válida' && /^(Entregue|Venda entregue)/.test(r.estado))
    return { conta: c, ...resumo(rs, b), semNfe: pct(ent.filter((r) => r.nfe !== 'Autorizada').length, ent.length), recl: b.filter((r) => r.recl).length, kit: pct(soma(rs.filter((r) => r.kit), 'venda'), soma(rs, 'venda')) }
  }), [contas, rows, base])
  const linhas = [
    ['Faturamento', 'venda', fmtBRL], ['Pedidos', 'pedidos', fmtInt], ['Unidades', 'unid', fmtInt], ['Ticket médio', 'ticket', fmtBRL],
    ['Tarifa de venda %', 'tarifaPct', fmtPct], ['Frete líquido %', 'fretePct', fmtPct], ['Líquido %', 'liquidoPct', fmtPct],
    ['Devolução %', 'taxaDev', fmtPct], ['Cancelamento %', 'taxaCanc', fmtPct], ['Entregues sem NF-e %', 'semNfe', fmtPct],
    ['Dias até entregar', 'dias', dec], ['Dias até despachar', 'despacho', dec], ['Vendas Premium %', 'premium', fmtPct], ['Vendas por ads %', 'ads', fmtPct], ['Vendas em kit %', 'kit', fmtPct], ['Reclamações abertas', 'recl', fmtInt],
  ]
  const graf = ['tarifaPct', 'fretePct', 'liquidoPct', 'taxaDev', 'premium', 'ads'].map((k) => {
    const nome = linhas.find((l) => l[1] === k)[0].replace(' %', '')
    return { nome, ...Object.fromEntries(dados.map((d) => [d.conta, d[k]])) }
  })
  const cores = [COR.azul, COR.laranja, COR.verde]
  return (
    <>
      <Card title="Contas lado a lado" hint="Mesmos indicadores para cada conta do marketplace, com o filtro de situação escolhido acima (taxas de devolução e cancelamento usam todas as situações).">
        <div className="table-scroll">
          <table>
            <thead><tr><th>Indicador</th>{dados.map((d) => <th key={d.conta} className="num">Conta {d.conta}</th>)}</tr></thead>
            <tbody>
              {linhas.map(([nome, k, f]) => (
                <tr key={k}><td>{nome}</td>{dados.map((d) => <td key={d.conta} className="num">{f(d[k])}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Perfil em percentuais" hint="Comparação direta das contas nos indicadores que são proporções.">
        <div className="chart h320">
          <ResponsiveContainer>
            <BarChart data={graf} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
              <XAxis dataKey="nome" tickLine={false} axisLine={false} />
              <YAxis tickFormatter={(v) => fmtPct(v)} tickLine={false} axisLine={false} width={48} />
              <Tooltip {...tip} formatter={(v) => fmtPct(v)} />
              <Legend />
              {dados.map((d, i) => <Bar key={d.conta} dataKey={d.conta} name={`Conta ${d.conta}`} fill={cores[i % cores.length]} radius={[4, 4, 0, 0]} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <p className="hint inline">
        Recompra de clientes não pode ser medida: o relatório anonimizado não tem comprador, CPF nem endereço, então não há como saber quem comprou mais de uma vez.
      </p>
    </>
  )
}

const SECS = [
  ['cascata', 'Cascata de tarifas'], ['anuncios', 'Anúncios e publicidade'], ['logistica', 'Logística'], ['geo', 'Geografia'], ['horario', 'Horário'], ['kits', 'Kits e pacotes'], ['contas', 'Comparar contas'],
]

export default function MlPlus({ filtros }) {
  const [sec, setSec] = useState('cascata')
  const [conta, setConta] = useState('')
  const [status, setStatus] = useState('validas')
  const { ml, base, rows } = useMlFiltrado(filtros, { conta: sec === 'contas' ? '' : conta, status })
  const contas = useMemo(() => (ml ? [...new Set(ml.map((r) => r.conta))].sort() : []), [ml])
  if (!ml) return <div className="loading">Carregando vendas do marketplace…</div>
  // a cascata com “todas” mostra o efeito dos reembolsos; as demais usam o recorte escolhido
  return (
    <>
      <div className="toolbar">
        <Segmented value={sec} onChange={setSec} options={SECS.map(([value, label]) => ({ value, label }))} />
      </div>
      <div className="toolbar">
        {sec !== 'contas' && (
          <label className="field">
            <span>Conta</span>
            <select value={conta} onChange={(e) => setConta(e.target.value)}>
              <option value="">Todas</option>
              {contas.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        )}
        <div><span className="lbl">Situação</span>
          <Segmented value={status} onChange={setStatus} options={[{ value: 'validas', label: 'Válidas' }, { value: 'todas', label: 'Todas' }]} />
        </div>
        <p className="hint inline">{fmtInt(rows.length)} vendas no recorte, segue os filtros de mês e busca do topo. Tarifas, frete e líquido vêm do relatório do Mercado Livre; o custo do produto não consta nele.</p>
      </div>
      {sec === 'cascata' && <Cascata rows={rows} />}
      {sec === 'anuncios' && <Anuncios rows={rows} base={base} />}
      {sec === 'logistica' && <Logistica rows={rows} base={base} />}
      {sec === 'geo' && <Geografia rows={rows} base={base} />}
      {sec === 'horario' && <Horario rows={rows} />}
      {sec === 'kits' && <Kits rows={rows} base={base} />}
      {sec === 'contas' && <Contas rows={rows} base={base} />}
    </>
  )
}
