import React, { useMemo, useState } from 'react'
import { fmtPct } from './lib.js'

export function Kpi({ label, value, sub, tone }) {
  return (
    <div className={'kpi' + (tone ? ' ' + tone : '')}>
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value">{value}</strong>
      {sub && <span className="kpi-sub">{sub}</span>}
    </div>
  )
}

export function Card({ title, hint, children, actions, className = '', style }) {
  return (
    <section className={'card ' + className} style={style}>
      <header className="card-head">
        <div>
          <h3>{title}</h3>
          {hint && <p className="hint">{hint}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  )
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const margemClass = (m) => (m < 0 ? 'neg' : m < 0.2 ? 'low' : m >= 0.35 ? 'high' : '')

export function RankTable({ rows, columns, defaultSort, defaultDir = 'desc', pageSize = 15, onRowClick, shareKey }) {
  const [sort, setSort] = useState({ key: defaultSort, dir: defaultDir })
  const [page, setPage] = useState(0)
  const sorted = useMemo(() => {
    const k = sort.key
    const s = [...rows].sort((a, b) => (typeof a[k] === 'string' ? a[k].localeCompare(b[k]) : a[k] - b[k]))
    return sort.dir === 'desc' ? s.reverse() : s
  }, [rows, sort])
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const cur = Math.min(page, pages - 1)
  const slice = sorted.slice(cur * pageSize, cur * pageSize + pageSize)
  const maxShare = shareKey ? Math.max(...rows.map((r) => Math.abs(r[shareKey])), 1) : 1

  const head = (c) => (
    <th key={c.key} className={c.num ? 'num' : ''} aria-sort={sort.key === c.key ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
      <button onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key && s.dir === 'desc' ? 'asc' : 'desc' }))}>
        {c.label}
        <i>{sort.key === c.key ? (sort.dir === 'desc' ? '▼' : '▲') : ''}</i>
      </button>
    </th>
  )

  return (
    <div className="table-wrap">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th className="rk">#</th>
              {columns.map(head)}
            </tr>
          </thead>
          <tbody>
            {slice.map((r, i) => (
              <tr key={r.nome + i} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'click' : ''}>
                <td className="rk">{cur * pageSize + i + 1}</td>
                {columns.map((c, ci) => (
                  <td key={c.key} className={(c.num ? 'num ' : '') + (c.key === 'margem' ? margemClass(r.margem) : '') + (c.key === 'lucro' && r.lucro < 0 ? ' neg' : '')}>
                    {ci === 0 && shareKey ? (
                      <div className="namecell">
                        <span title={r[c.key]}>{r[c.key]}</span>
                        <div className="bar"><div style={{ width: `${(Math.abs(r[shareKey]) / maxShare) * 100}%` }} /></div>
                      </div>
                    ) : c.fmt ? (
                      c.fmt(r[c.key], r)
                    ) : (
                      <span title={r[c.key]}>{r[c.key]}</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {!slice.length && (
              <tr><td colSpan={columns.length + 1} className="empty">Nenhum dado para os filtros atuais.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          <span>{sorted.length.toLocaleString('pt-BR')} registros</span>
          <div>
            <button disabled={cur === 0} onClick={() => setPage(cur - 1)}>‹ Anterior</button>
            <span>{cur + 1} / {pages}</span>
            <button disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Próxima ›</button>
          </div>
        </div>
      )}
    </div>
  )
}

export { fmtPct }
