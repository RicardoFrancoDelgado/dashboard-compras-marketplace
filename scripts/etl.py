"""Lê a planilha de compras (uma aba por mês, cabeçalhos que variam) e gera uma lista única de linhas."""
import openpyxl, json, sys, unicodedata, re, datetime as dt
sys.stdout.reconfigure(encoding='utf-8')
SRC = sys.argv[1]; OUT = sys.argv[2]

def norm(h):
    h = unicodedata.normalize('NFKD', str(h or '')).encode('ascii', 'ignore').decode().upper().strip()
    return re.sub(r'\s+', ' ', h)

ALIAS = {
 'DATA': 'data_compra', 'DATA DA COMPRA': 'data_compra', 'DATA DO PEDIDO': 'data_pedido',
 'VENDEDOR': 'vendedor', 'COMPRADOR': 'comprador', 'FORNECEDOR': 'fornecedor', 'CLIENTE': 'cliente',
 'PEDIDO': 'pedido', 'MATERIAL': 'material', 'FORMA DE PAGAMENTO': 'pagamento',
 'CUSTO UNIT': 'custo_unit', 'CUSTO UNITARIO': 'custo_unit', 'QTD': 'qtd',
 'CUSTO TOTAL': 'custo_total', 'VENDA UNIT': 'venda_unit', 'VENDA UNITARIA': 'venda_unit',
 'VENDA TOTAL': 'venda_total', 'LUCRO': 'lucro', 'MARGEM': 'margem', 'MARKUP': 'markup',
 'PREV ENTREGA': 'prev_entrega', 'DATA PREVISTA DE ENTREGA': 'prev_entrega',
 'STATUS': 'status', 'STATUS DA ENTREGA': 'status_entrega', 'DEVOLUCAO': 'devolucao', 'OBS': 'obs', 'SLA': 'sla',
 'DATA DE NECESSIDADE': 'data_necessidade',
}
MESES = ['JANEIRO','FEVEREIRO','MARCO','ABRIL','MAIO','JUNHO','JULHO','AGOSTO','SETEMBRO','OUTUBRO','NOVEMBRO','DEZEMBRO']

def iso(v):
    if isinstance(v, (dt.datetime, dt.date)): return v.strftime('%Y-%m-%d')
    return None
def num(v):
    if isinstance(v, bool): return None
    if isinstance(v, (int, float)): return float(v)
    return None
def txt(v):
    if v is None: return None
    s = re.sub(r'\s+', ' ', str(v)).strip().upper()
    return s or None

wb = openpyxl.load_workbook(SRC, data_only=True)
rows = []; report = []
for ws in wb:
    t = norm(ws.title)
    mes = next((i+1 for i, m in enumerate(MESES) if t.startswith(m)), None)
    prazo = 'A PRAZO' if 'PRAZO' in t else ('A VISTA' if 'VISTA' in t else None)
    hdr = None
    for r in range(1, 15):
        if norm(ws.cell(r, 1).value) == 'ITEM': hdr = r; break
    if hdr is None: report.append((ws.title, 'sem cabecalho')); continue
    cols = {}
    for c in range(1, ws.max_column + 1):
        k = ALIAS.get(norm(ws.cell(hdr, c).value))
        if k and k not in cols: cols[k] = c
    n = 0
    for r in range(hdr + 1, ws.max_row + 1):
        g = lambda k: ws.cell(r, cols[k]).value if k in cols else None
        d = {'aba': ws.title.strip(), 'mes': mes}
        for k in ('vendedor','comprador','fornecedor','cliente','material','pagamento','status','status_entrega','obs'):
            d[k] = txt(g(k))
        for k in ('custo_unit','qtd','custo_total','venda_unit','venda_total','lucro','margem','markup','sla'):
            d[k] = num(g(k))
        for k in ('data_compra','data_pedido','prev_entrega','data_necessidade'):
            d[k] = iso(g(k))
        d['pedido'] = txt(g('pedido'))
        d['devolucao'] = g('devolucao')
        d['devolucao'] = num(d['devolucao']) if num(d['devolucao']) is not None else txt(d['devolucao'])
        if not d['pagamento']: d['pagamento'] = prazo
        if not d['material'] and d['venda_total'] is None and d['custo_total'] is None: continue
        rows.append(d); n += 1
    report.append((ws.title.strip(), n, sorted(cols)))
json.dump(rows, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
for x in report: print(x)
print('TOTAL', len(rows))
