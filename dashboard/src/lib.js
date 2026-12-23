export const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const brl2 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const int = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })

export const fmtBRL = (v) => brl.format(v || 0)
export const fmtBRL2 = (v) => brl2.format(v || 0)
export const fmtInt = (v) => int.format(v || 0)
export const fmtCompact = (v) => compact.format(v || 0)
export const fmtPct = (v) => (Number.isFinite(v) ? (v * 100).toFixed(1).replace('.', ',') + '%' : '–')

export const EMPTY_FILTERS = { meses: [], vendedor: '', comprador: '', fornecedor: '', pagamento: '', busca: '', semCancelados: true }

export function applyFilters(rows, f) {
  const q = f.busca.trim().toLowerCase()
  return rows.filter(
    (r) =>
      (!f.meses.length || f.meses.includes(r.mes)) &&
      (!f.vendedor || r.vendedor === f.vendedor) &&
      (!f.comprador || r.comprador === f.comprador) &&
      (!f.fornecedor || r.fornecedor === f.fornecedor) &&
      (!f.pagamento || r.pagamento === f.pagamento) &&
      (!f.semCancelados || !r.cancelado) &&
      (!q || r.material.toLowerCase().includes(q) || (r.pedido || '').includes(q) || (r.cliente || '').toLowerCase().includes(q)),
  )
}

export function totals(rows) {
  const t = { venda: 0, custo: 0, lucro: 0, qtd: 0, linhas: 0 }
  const pedidos = new Set()
  for (const r of rows) {
    t.venda += r.venda
    t.custo += r.custo
    t.lucro += r.lucro
    t.qtd += r.qtd
    t.linhas++
    if (r.pedido) pedidos.add(r.pedido)
  }
  t.pedidos = pedidos.size
  t.margem = t.venda ? t.lucro / t.venda : 0
  t.ticket = t.pedidos ? t.venda / t.pedidos : 0
  return t
}

export function groupBy(rows, keyFn) {
  const m = new Map()
  for (const r of rows) {
    const k = keyFn(r)
    let g = m.get(k)
    if (!g) m.set(k, (g = { nome: k, venda: 0, custo: 0, lucro: 0, qtd: 0, linhas: 0, _p: new Set(), prejuizo: 0 }))
    g.venda += r.venda
    g.custo += r.custo
    g.lucro += r.lucro
    g.qtd += r.qtd
    g.linhas++
    if (r.pedido) g._p.add(r.pedido)
    if (r.lucro < 0) g.prejuizo++
  }
  return [...m.values()].map((g) => {
    const { _p, ...rest } = g
    return { ...rest, pedidos: _p.size, margem: g.venda ? g.lucro / g.venda : 0, ticket: _p.size ? g.venda / _p.size : 0 }
  })
}

export function toCSV(rows, cols) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  return [cols.map((c) => esc(c.label)).join(';'), ...rows.map((r) => cols.map((c) => esc(c.csv ? c.csv(r) : r[c.key])).join(';'))].join('\n')
}

export function download(name, text) {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

// campos que o ETL omite quando vazios/zerados (ver scripts/ml_etl.py)
const ML_PADRAO = {
  acr: 0, parc: 0, renv: 0, tenv: 0, desc: 0, reemb: 0, oenv: 0, outros: 0, hora: null, dow: null, sku: '', anun: '', var: '', pu: 0,
  kit: false, pacote: false, nfe: 'N/I', cid: '', forma: 'N/I', transp: 'N/I', dsp: null, dias: null, res: '', dest: '', motivo: '',
  recl: false, recl_enc: false, med: false,
}
let mlCache = null
export function loadMl() {
  mlCache ||= fetch('./ml.json').then((r) => r.json()).then((rs) => rs.map((r) => ({ ...ML_PADRAO, ...r })))
  return mlCache
}

// vendas do Mercado Livre no mesmo formato da planilha, categorizadas como um vendedor por conta ("MARKETPLACE <id da conta>").
// custo = tarifas + frete e lucro = líquido recebido (o relatório não traz o custo do produto)
export function mlToRows(ml) {
  return ml.map((r) => ({
    mes: r.mes, aba: 'MERCADO LIVRE', vendedor: `MARKETPLACE ${r.conta}`, comprador: '(MARKETPLACE)', fornecedor: '(MARKETPLACE)',
    cliente: null, pedido: r.id, material: r.titulo.toUpperCase(), pagamento: 'MARKETPLACE', qtd: r.unid,
    custo: Math.round((r.venda - r.total) * 100) / 100, venda: r.venda, lucro: r.total, data: r.data, status: r.estado,
    devolvido: r.grupo === 'Devolvida', cancelado: r.grupo !== 'Válida', canal: 'Marketplace', conta: r.conta,
  }))
}
