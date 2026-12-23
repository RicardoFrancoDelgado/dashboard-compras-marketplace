import React, { useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { Card, Kpi, RankTable, Segmented } from './components.jsx'
import { MESES, fmtBRL, fmtBRL2, fmtCompact, fmtInt, fmtPct, groupBy, totals } from './lib.js'
import { chaveProduto, margemAutorizada, nomesPorChave } from './analytics.js'

const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e3e6ee', fontSize: 13 } }
const NI = '(NÃO INFORMADO)'
const tag = (v, bom) => <span className={'tag ' + (bom ? 'ok' : 'bad')}>{v}</span>

// agrupa linhas por chave de produto, devolvendo { chave, nome, rs }
function porProduto(rows, nomes) {
  const m = new Map()
  for (const r of rows) {
    const k = chaveProduto(r.material)
    if (k === '(SEM DESCRIÇÃO)') continue
    let p = m.get(k)
    if (!p) m.set(k, (p = { chave: k, nome: nomes.get(k) || r.material, rs: [] }))
    p.rs.push(r)
  }
  return [...m.values()]
}
const custoUnit = (rs) => {
  const q = rs.reduce((s, r) => s + r.qtd, 0)
  return q ? rs.reduce((s, r) => s + r.custo, 0) / q : 0
}
const precoUnit = (rs) => {
  const q = rs.reduce((s, r) => s + r.qtd, 0)
  return q ? rs.reduce((s, r) => s + r.venda, 0) / q : 0
}

function Fornecedores({ rows }) {
  const t = totals(rows)
  const forn = useMemo(() => groupBy(rows.filter((r) => r.fornecedor !== NI), (r) => r.fornecedor)
    .map((g) => ({ ...g, partCusto: t.custo ? g.custo / t.custo : 0 })), [rows, t.custo])
  const dispersao = forn.filter((f) => f.custo >= 3000).map((f) => ({ ...f, x: f.custo, y: f.margem }))
  const cols = [
    { key: 'nome', label: 'Fornecedor' },
    { key: 'custo', label: 'Compras', num: true, fmt: fmtBRL },
    { key: 'partCusto', label: '% das compras', num: true, fmt: fmtPct },
    { key: 'venda', label: 'Faturamento gerado', num: true, fmt: fmtBRL },
    { key: 'lucro', label: 'Lucro', num: true, fmt: fmtBRL },
    { key: 'margem', label: 'Margem', num: true, fmt: fmtPct },
    { key: 'qtd', label: 'Itens', num: true, fmt: fmtInt },
    { key: 'pedidos', label: 'Pedidos', num: true, fmt: fmtInt },
  ]
  return (
    <div className="grid2 tables">
      <Card title="Fornecedor × margem" hint="Cada ponto é um fornecedor com ao menos R$ 3.000 em compras. Quanto mais para cima, melhor a margem; para a direita, mais volume.">
        <div className="chart h340">
          <ResponsiveContainer>
            <ScatterChart margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8ebf2" />
              <XAxis type="number" dataKey="x" name="Compras" tickFormatter={fmtCompact} tickLine={false} axisLine={false} />
              <YAxis type="number" dataKey="y" name="Margem" tickFormatter={(v) => fmtPct(v)} tickLine={false} axisLine={false} width={50} />
              <ZAxis type="number" dataKey="venda" range={[40, 400]} name="Faturamento" />
              <Tooltip {...tip} cursor={{ strokeDasharray: '3 3' }} formatter={(v, n) => (n === 'Margem' ? fmtPct(v) : fmtBRL(v))} labelFormatter={() => ''} content={({ payload }) => payload?.length ? (
                <div className="tt"><b>{payload[0].payload.nome}</b><br />Compras {fmtBRL(payload[0].payload.custo)}<br />Margem {fmtPct(payload[0].payload.margem)}</div>) : null} />
              <Scatter data={dispersao} fill="#2f5fd0" fillOpacity={0.7} />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Ranking de fornecedores" hint="Compras = custo total das linhas compradas dele.">
        <RankTable rows={forn} columns={cols} defaultSort="custo" pageSize={10} shareKey="custo" />
      </Card>
    </div>
  )
}

function MesmoProdutoFornecedores({ prods }) {
  const dados = useMemo(() => {
    const out = []
    for (const p of prods) {
      const f = groupBy(p.rs.filter((r) => r.qtd > 0 && r.custo > 0 && r.fornecedor !== NI && r.fornecedor !== 'ESTOQUE'), (r) => r.fornecedor)
        .map((g) => ({ ...g, cu: g.custo / g.qtd }))
      if (f.length < 2) continue
      f.sort((a, b) => a.cu - b.cu)
      const melhor = f[0]
      const pior = f[f.length - 1]
      const economia = f.slice(1).reduce((s, g) => s + (g.cu - melhor.cu) * g.qtd, 0)
      out.push({ nome: p.nome, forn: f.length, melhor: melhor.nome, cuMelhor: melhor.cu, pior: pior.nome, cuPior: pior.cu, dif: pior.cu / melhor.cu - 1, economia, qtd: f.reduce((s, g) => s + g.qtd, 0) })
    }
    return out
  }, [prods])
  const cols = [
    { key: 'nome', label: 'Produto' },
    { key: 'forn', label: 'Fornec.', num: true, fmt: fmtInt },
    { key: 'melhor', label: 'Mais barato' },
    { key: 'cuMelhor', label: 'Custo unit.', num: true, fmt: fmtBRL2 },
    { key: 'pior', label: 'Mais caro' },
    { key: 'cuPior', label: 'Custo unit.', num: true, fmt: fmtBRL2 },
    { key: 'dif', label: 'Diferença', num: true, fmt: fmtPct },
    { key: 'economia', label: 'Economia possível', num: true, fmt: fmtBRL },
  ]
  return (
    <Card
      title="Mesmo produto, fornecedores diferentes"
      hint={`Economia possível = o que se gastaria a menos comprando tudo pelo custo unitário do fornecedor mais barato. ${fmtInt(dados.length)} produtos comprados de 2+ fornecedores. Embalagens diferentes com o mesmo nome podem inflar a diferença.`}
      actions={<Kpi label="Economia total estimada" value={fmtBRL(dados.reduce((s, d) => s + d.economia, 0))} tone="good" />}
    >
      <RankTable rows={dados} columns={cols} defaultSort="economia" pageSize={12} />
    </Card>
  )
}

function VariacaoCusto({ prods }) {
  const [sentido, setSentido] = useState('alta')
  const [sel, setSel] = useState('')
  const dados = useMemo(() => {
    const out = []
    for (const p of prods) {
      const porMes = groupBy(p.rs.filter((r) => r.qtd > 0 && r.custo > 0), (r) => r.mes).sort((a, b) => a.nome - b.nome).map((g) => ({ mes: g.nome, cu: g.custo / g.qtd, qtd: g.qtd }))
      if (porMes.length < 2) continue
      const a = porMes[0]
      const b = porMes[porMes.length - 1]
      out.push({ nome: p.nome, chave: p.chave, meses: porMes.length, de: a.mes, ate: b.mes, cuInicio: a.cu, cuFim: b.cu, var: b.cu / a.cu - 1, impacto: (b.cu - a.cu) * b.qtd, serie: porMes })
    }
    return out
  }, [prods])
  const lista = dados.filter((d) => (sentido === 'alta' ? d.var > 0.02 : d.var < -0.02))
  const atual = dados.find((d) => d.chave === sel) || [...lista].sort((a, b) => Math.abs(b.impacto) - Math.abs(a.impacto))[0]
  const cols = [
    { key: 'nome', label: 'Produto' },
    { key: 'de', label: 'De', fmt: (v) => MESES[v - 1] },
    { key: 'ate', label: 'Até', fmt: (v) => MESES[v - 1] },
    { key: 'cuInicio', label: 'Custo unit. inicial', num: true, fmt: fmtBRL2 },
    { key: 'cuFim', label: 'Custo unit. final', num: true, fmt: fmtBRL2 },
    { key: 'var', label: 'Variação', num: true, fmt: fmtPct },
    { key: 'impacto', label: 'Impacto no último mês', num: true, fmt: fmtBRL },
  ]
  return (
    <div className="grid2 tables">
      <Card
        title="Variação de custo no tempo"
        hint="Custo unitário médio ponderado do produto: primeiro mês comprado × último. Variações acima de 100% costumam ser mudança de embalagem. Clique numa linha para ver a evolução."
        actions={<Segmented value={sentido} onChange={setSentido} options={[{ value: 'alta', label: 'Aumentos' }, { value: 'queda', label: 'Reduções' }]} />}
      >
        <RankTable key={sentido} rows={lista} columns={cols} defaultSort="impacto" defaultDir={sentido === 'alta' ? 'desc' : 'asc'} pageSize={10} onRowClick={(r) => setSel(r.chave)} />
      </Card>
      <Card title={atual ? atual.nome : 'Evolução do custo'} hint="Custo unitário médio por mês.">
        <div className="chart h340">
          {atual && (
            <ResponsiveContainer>
              <LineChart data={atual.serie.map((s) => ({ ...s, mes: MESES[s.mes - 1] }))} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf2" />
                <XAxis dataKey="mes" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={(v) => fmtBRL2(v)} tickLine={false} axisLine={false} width={70} domain={['auto', 'auto']} />
                <Tooltip {...tip} formatter={(v, n) => [n === 'Qtd' ? fmtInt(v) : fmtBRL2(v), n]} />
                <Line dataKey="cu" name="Custo unit." stroke="#d64545" strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>
    </div>
  )
}

function PrecoVenda({ prods, rows }) {
  const { produtos, vendedores } = useMemo(() => {
    const produtos = []
    const porVend = new Map()
    for (const p of prods) {
      const rs = p.rs.filter((r) => r.qtd > 0 && r.venda > 0)
      const v = groupBy(rs, (r) => r.vendedor).map((g) => ({ ...g, pu: g.venda / g.qtd }))
      if (v.length < 2) continue
      const medio = precoUnit(rs)
      v.sort((a, b) => a.pu - b.pu)
      produtos.push({ nome: p.nome, vend: v.length, min: v[0].pu, vMin: v[0].nome, max: v[v.length - 1].pu, vMax: v[v.length - 1].nome, medio, spread: v[v.length - 1].pu / v[0].pu - 1, qtd: rs.reduce((s, r) => s + r.qtd, 0) })
      for (const r of rs) {
        const a = porVend.get(r.vendedor) || { nome: r.vendedor, venda: 0, esperado: 0, lucro: 0, linhas: 0 }
        a.venda += r.venda
        a.esperado += r.qtd * medio
        a.lucro += r.lucro
        a.linhas++
        porVend.set(r.vendedor, a)
      }
    }
    const vendedores = [...porVend.values()].map((a) => ({ ...a, indice: a.esperado ? a.venda / a.esperado : 1, desconto: a.esperado - a.venda, margem: a.venda ? a.lucro / a.venda : 0 }))
    return { produtos, vendedores }
  }, [prods])
  const pcols = [
    { key: 'nome', label: 'Produto' },
    { key: 'vend', label: 'Vend.', num: true, fmt: fmtInt },
    { key: 'min', label: 'Menor preço', num: true, fmt: fmtBRL2 },
    { key: 'vMin', label: 'Quem' },
    { key: 'max', label: 'Maior preço', num: true, fmt: fmtBRL2 },
    { key: 'vMax', label: 'Quem' },
    { key: 'spread', label: 'Spread', num: true, fmt: fmtPct },
  ]
  const vcols = [
    { key: 'nome', label: 'Vendedor' },
    { key: 'indice', label: 'Índice de preço', num: true, fmt: (v) => (v * 100).toFixed(1).replace('.', ',') },
    { key: 'desconto', label: 'Acima(+)/abaixo(–) da média', num: true, fmt: (v) => fmtBRL(-v) },
    { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
    { key: 'margem', label: 'Margem', num: true, fmt: fmtPct },
  ]
  return (
    <div className="grid2 tables">
      <Card title="Preço de venda por vendedor" hint="Índice 100 = vende na média do produto. Abaixo de 100 o vendedor pratica preço menor que os colegas nos mesmos produtos. Considera só produtos vendidos por 2+ vendedores.">
        <RankTable rows={vendedores} columns={vcols} defaultSort="indice" defaultDir="asc" pageSize={12} />
      </Card>
      <Card title="Produtos com maior diferença de preço" hint="Preço unitário médio praticado por cada vendedor para o mesmo produto.">
        <RankTable rows={produtos} columns={pcols} defaultSort="spread" pageSize={10} />
      </Card>
    </div>
  )
}

function Prazo({ rows }) {
  const g = useMemo(() => groupBy(rows, (r) => r.pagamento).sort((a, b) => b.venda - a.venda), [rows])
  const vista = g.find((x) => x.nome === 'A VISTA')
  const prazo = g.find((x) => x.nome === 'A PRAZO')
  const cols = [
    { key: 'nome', label: 'Forma' },
    { key: 'venda', label: 'Faturamento', num: true, fmt: fmtBRL },
    { key: 'custo', label: 'Custo (capital)', num: true, fmt: fmtBRL },
    { key: 'lucro', label: 'Lucro', num: true, fmt: fmtBRL },
    { key: 'margem', label: 'Margem', num: true, fmt: fmtPct },
    { key: 'ticket', label: 'Ticket médio', num: true, fmt: fmtBRL },
    { key: 'linhas', label: 'Linhas', num: true, fmt: fmtInt },
  ]
  return (
    <>
      <div className="kpis">
        <Kpi label="Capital em vendas a prazo" value={fmtBRL(prazo?.custo)} sub="custo das linhas a prazo" />
        <Kpi label="Faturamento a prazo" value={fmtBRL(prazo?.venda)} sub={`${fmtPct(prazo && vista ? prazo.venda / (prazo.venda + vista.venda) : 0)} de vista + prazo`} />
        <Kpi label="Margem à vista" value={fmtPct(vista?.margem)} />
        <Kpi label="Margem a prazo" value={fmtPct(prazo?.margem)} sub={vista && prazo ? `${((prazo.margem - vista.margem) * 100).toFixed(1).replace('.', ',')} p.p. vs. à vista` : ''} tone={prazo && vista && prazo.margem < vista.margem ? 'bad' : 'good'} />
      </div>
      <Card title="À vista × a prazo" hint="N/I = linhas sem forma de pagamento informada na planilha. O prazo em dias não consta nos dados, então o custo do dinheiro parado não é calculado.">
        <RankTable rows={g} columns={cols} defaultSort="venda" pageSize={6} />
      </Card>
    </>
  )
}

function MargemAutorizada({ rows }) {
  const dados = useMemo(() => {
    const m = new Map()
    for (const r of rows) {
      if (!r.pedido) continue
      const a = m.get(r.pedido) || { nome: r.pedido, vendedor: r.vendedor, obs: null, aut: null, venda: 0, custo: 0, lucro: 0 }
      a.venda += r.venda
      a.custo += r.custo
      a.lucro += r.lucro
      const x = margemAutorizada(r.obs)
      if (x != null && a.aut == null) { a.aut = x; a.obs = r.obs }
      m.set(r.pedido, a)
    }
    return [...m.values()].filter((a) => a.aut != null && a.venda > 0).map((a) => ({ ...a, margem: a.lucro / a.venda, markup: a.custo ? a.lucro / a.custo : 0, desvio: a.lucro / a.venda - a.aut }))
  }, [rows])
  const media = (k) => (dados.length ? dados.reduce((s, d) => s + d[k], 0) / dados.length : 0)
  const abaixo = dados.filter((d) => d.desvio < -0.02)
  const cols = [
    { key: 'nome', label: 'Pedido' },
    { key: 'vendedor', label: 'Vendedor' },
    { key: 'obs', label: 'Observação' },
    { key: 'aut', label: 'Margem citada', num: true, fmt: fmtPct },
    { key: 'margem', label: 'Margem real', num: true, fmt: fmtPct },
    { key: 'markup', label: 'Markup real', num: true, fmt: fmtPct },
    { key: 'desvio', label: 'Real – citada', num: true, fmt: fmtPct },
    { key: 'venda', label: 'Venda', num: true, fmt: fmtBRL },
  ]
  return (
    <>
      <div className="kpis">
        <Kpi label="Pedidos com margem citada" value={fmtInt(dados.length)} sub="percentual escrito na coluna OBS" />
        <Kpi label="Margem citada (média)" value={fmtPct(media('aut'))} />
        <Kpi label="Margem real (média)" value={fmtPct(media('margem'))} sub={`markup médio ${fmtPct(media('markup'))}`} />
        <Kpi label="Pedidos abaixo do citado" value={fmtInt(abaixo.length)} sub="mais de 2 p.p. abaixo" tone={abaixo.length ? 'bad' : 'good'} />
      </div>
      <Card title="Margem autorizada × realizada" hint="Pedidos em que a observação cita um percentual (ex.: “27% margem autorizada”). Compara com a margem e o markup reais do pedido; não se sabe se o citado é margem ou markup, por isso os dois aparecem.">
        <RankTable rows={dados} columns={cols} defaultSort="desvio" defaultDir="asc" pageSize={10} />
      </Card>
    </>
  )
}

function Estoque({ rows, nomes }) {
  const dados = useMemo(() => {
    const m = new Map()
    for (const r of rows) {
      const entra = r.comprador === 'ESTOQUE'
      const sai = r.fornecedor === 'ESTOQUE'
      if (!entra && !sai) continue
      const k = chaveProduto(r.material)
      const a = m.get(k) || { nome: nomes.get(k) || r.material, entrada: 0, saida: 0, custoEntrada: 0, vendaSaida: 0 }
      if (entra) { a.entrada += r.qtd; a.custoEntrada += r.custo }
      if (sai) { a.saida += r.qtd; a.vendaSaida += r.venda }
      m.set(k, a)
    }
    return [...m.values()].map((a) => ({ ...a, saldo: a.entrada - a.saida }))
  }, [rows, nomes])
  const encalhe = dados.filter((d) => d.saldo > 0)
  const cols = [
    { key: 'nome', label: 'Produto' },
    { key: 'entrada', label: 'Comprado p/ estoque', num: true, fmt: fmtInt },
    { key: 'saida', label: 'Vendido do estoque', num: true, fmt: fmtInt },
    { key: 'saldo', label: 'Saldo', num: true, fmt: (v) => (v < 0 ? tag(fmtInt(v), false) : fmtInt(v)) },
    { key: 'custoEntrada', label: 'Custo comprado', num: true, fmt: fmtBRL },
    { key: 'vendaSaida', label: 'Venda do estoque', num: true, fmt: fmtBRL },
  ]
  return (
    <>
      <div className="kpis">
        <Kpi label="Produtos de estoque" value={fmtInt(dados.length)} />
        <Kpi label="Com saldo positivo" value={fmtInt(encalhe.length)} sub="comprado e ainda não vendido" />
        <Kpi label="Capital possivelmente parado" value={fmtBRL(encalhe.reduce((s, d) => s + (d.entrada ? d.custoEntrada * (d.saldo / d.entrada) : 0), 0))} sub="custo proporcional ao saldo" tone="bad" />
        <Kpi label="Saldo negativo" value={fmtInt(dados.filter((d) => d.saldo < 0).length)} sub="saiu mais do que entrou" />
      </div>
      <Card title="Estoque implícito" hint="Entrada = linhas com comprador “ESTOQUE”; saída = linhas com fornecedor “ESTOQUE”. É uma estimativa: saldo negativo indica estoque anterior a 2026 ou nome do produto diferente entre compra e venda.">
        <RankTable rows={dados} columns={cols} defaultSort="saldo" pageSize={12} />
      </Card>
    </>
  )
}

export default function Compras({ rows }) {
  const nomes = useMemo(() => nomesPorChave(rows, (r) => r.material), [rows])
  const prods = useMemo(() => porProduto(rows, nomes), [rows, nomes])
  const [sec, setSec] = useState('fornecedores')
  const SECS = [
    ['fornecedores', 'Fornecedores'], ['custo', 'Custo no tempo'], ['preco', 'Preço de venda'], ['prazo', 'À vista × a prazo'], ['margem', 'Margem autorizada'], ['estoque', 'Estoque'],
  ]
  return (
    <>
      <div className="toolbar">
        <Segmented value={sec} onChange={setSec} options={SECS.map(([value, label]) => ({ value, label }))} />
        <p className="hint inline">Setor de vendas (sem marketplace), respeitando os filtros do topo.</p>
      </div>
      {sec === 'fornecedores' && <><Fornecedores rows={rows} /><MesmoProdutoFornecedores prods={prods} /></>}
      {sec === 'custo' && <VariacaoCusto prods={prods} />}
      {sec === 'preco' && <PrecoVenda prods={prods} rows={rows} />}
      {sec === 'prazo' && <Prazo rows={rows} />}
      {sec === 'margem' && <MargemAutorizada rows={rows} />}
      {sec === 'estoque' && <Estoque rows={rows} nomes={nomes} />}
    </>
  )
}
