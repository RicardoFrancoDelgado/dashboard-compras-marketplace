// Funções de análise compartilhadas pelas abas novas (ABC, compras, calendário, alertas, cruzamentos)

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
const STOP = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'C', 'COM', 'P', 'PARA', 'E', 'A', 'O', 'EM', 'UND', 'UNID', 'UN', 'PCT', 'CX'])

// chave de produto tolerante a variações ("SACO RESISTEX GRANDE" = "SACO DE RESISTEX GRANDE")
export function chaveProduto(nome) {
  const t = semAcento(nome).replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter((x) => x && !STOP.has(x))
  return [...new Set(t)].sort().join(' ') || '(SEM DESCRIÇÃO)'
}
export function tokens(nome) {
  return new Set(semAcento(nome).replace(/[^A-Z0-9]+/g, ' ').split(' ').filter((x) => x.length > 2 && !STOP.has(x)))
}
export const jaccard = (a, b) => {
  let i = 0
  for (const x of a) if (b.has(x)) i++
  return i ? i / (a.size + b.size - i) : 0
}

// nome de exibição de cada chave = variação mais frequente
export function nomesPorChave(items, getNome) {
  const cont = new Map()
  for (const it of items) {
    const n = getNome(it)
    const k = chaveProduto(n)
    const m = cont.get(k) || new Map()
    m.set(n, (m.get(n) || 0) + 1)
    cont.set(k, m)
  }
  const out = new Map()
  for (const [k, m] of cont) out.set(k, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0])
  return out
}

// famílias de produto por palavra-chave (aproximadas), aplicadas aos dois canais
const FAMILIAS = [
  ['Pilhas e baterias', /\b(PILHA|PILHAS|BATERIA|BATERIAS|CR20\d\d|LITIO)\b/],
  ['Toner e tinta', /\b(TONER|CARTUCHO|TINTA|REFIL)\b/],
  ['Computadores', /\b(CPU|COMPUTADOR|DESKTOP|OPTIPLEX|NOTEBOOK|MONITOR|MINI PC|DELL|LENOVO)\b/],
  ['Cabos e acessórios', /\b(CABO|ADAPTADOR|HDMI|USB|CONECTOR|FONTE|CARREGADOR|MOUSE|TECLADO|HEADSET|FONE)\b/],
  ['Segurança', /\b(CADEADO|TRAVA|CAMERA|ALARME|SENSOR)\b/],
  ['Rede e energia', /\b(ROTEADOR|ACCESS POINT|SWITCH|ANTENA|INTELBRAS|PROTETOR|NOBREAK|FILTRO DE LINHA|TOMADA|LAMPADA|EXTENSAO)\b/],
  ['Papel e impressos', /\b(PAPEL|RESMA|SULFITE|CARTAO|ENVELOPE|ETIQUETA|BLOCO|CADERNO|BOBINA|FOLHA)\b/],
  ['Escritório', /\b(CANETA|LAPIS|PINCEL|BORRACHA|CLIPS|GRAMPO|FITA|COLA|TESOURA|PASTA|ARQUIVO|MARCA TEXTO|REGUA|CALCULADORA)\b/],
  ['Descartáveis e embalagens', /\b(COPO|PRATO|GUARDANAPO|TALHER|SACO|SACOS|SACOLA|RAFIA|EMBALAGEM|PLASTICO|PLASTICA)\b/],
  ['Limpeza', /\b(ALCOOL|DETERGENTE|SABAO|PANO|VASSOURA|DESINFETANTE|SANITARIA|LIMPA|HIGIENICO|INTERFOLHA|TOALHA|ASPIRADOR)\b/],
  ['Alimentos e bebidas', /\b(AGUA|CAFE|ACUCAR|BISCOITO|SUCO|LEITE)\b/],
  ['Saúde', /\b(SERINGA|AGULHA|LUVA|LUVAS|MASCARA|GAZE|HASTE|ALGODAO)\b/],
]
export function familia(nome) {
  const s = semAcento(nome)
  for (const [f, re] of FAMILIAS) if (re.test(s)) return f
  return 'Outros'
}

export const soma = (rs, k) => rs.reduce((s, r) => s + (r[k] || 0), 0)
export const mediana = (a) => {
  if (!a.length) return 0
  const s = [...a].sort((x, y) => x - y)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
export const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0)

// "27% MARGEM AUTORIZADA" na coluna OBS -> 0.27
export function margemAutorizada(obs) {
  if (!obs) return null
  const m = obs.match(/(\d{1,2}(?:[.,]\d+)?)\s*%/)
  return m ? parseFloat(m[1].replace(',', '.')) / 100 : null
}

// datas "AAAA-MM-DD" como dia absoluto (UTC), para diferenças e dia da semana
export const dia = (iso) => (iso && /^\d{4}-\d\d-\d\d$/.test(iso) ? Date.parse(iso + 'T00:00:00Z') / 86400000 : null)
export const diaSemana = (iso) => {
  const d = dia(iso)
  return d == null ? null : (((d + 3) % 7) + 7) % 7 // 0 = segunda
}
export const semanaDoMes = (iso) => Math.min(5, Math.ceil(+iso.slice(8, 10) / 7))

// concentração: participação dos N maiores e índice de Herfindahl (0–1)
export function concentracao(grupos, key = 'venda') {
  const tot = grupos.reduce((s, g) => s + Math.max(g[key], 0), 0)
  const v = grupos.map((g) => Math.max(g[key], 0)).sort((a, b) => b - a)
  const top = (n) => (tot ? v.slice(0, n).reduce((s, x) => s + x, 0) / tot : 0)
  return { n: grupos.length, top1: top(1), top3: top(3), top5: top(5), top10: top(10), hhi: tot ? v.reduce((s, x) => s + (x / tot) ** 2, 0) : 0 }
}
export const riscoConc = (c) => (c.top3 >= 0.6 || c.hhi >= 0.25 ? 'Alto' : c.top3 >= 0.4 || c.hhi >= 0.15 ? 'Médio' : 'Baixo')

// curva ABC: A até 80% acumulado, B até 95%, C o resto
export function curvaABC(grupos, key) {
  const v = [...grupos].filter((g) => g[key] > 0).sort((a, b) => b[key] - a[key])
  const tot = v.reduce((s, g) => s + g[key], 0)
  let ac = 0
  return v.map((g, i) => {
    const antes = ac / tot
    ac += g[key]
    return { ...g, rank: i + 1, acum: tot ? ac / tot : 0, classe: antes < 0.8 ? 'A' : antes < 0.95 ? 'B' : 'C' }
  })
}
