"""Limpa a base de compras: corrige nomes, deriva quantidades ausentes e marca cancelamentos e devoluções."""
import json, pathlib, sys, re, unicodedata, collections as C
sys.stdout.reconfigure(encoding='utf-8')
SRC, OUT = sys.argv[1], sys.argv[2]

def key(s):
    return re.sub(r'[^A-Z0-9 ]', '', unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().upper()).strip()

# correções de digitação ficam fora do código: cada empresa tem as suas
AP = json.load(open(pathlib.Path(__file__).resolve().parent.parent / 'config' / 'apelidos.json', encoding='utf-8'))
VEND, COMP, FORN = AP['vendedor'], AP['comprador'], AP['fornecedor']
NAO = '(NÃO INFORMADO)'

def pessoa(v, amap):
    if not v: return NAO
    k = key(v)
    if not k or re.match(r'^\d{4}-\d\d-\d\d', v) or set(v) <= set('/ '): return NAO
    return amap.get(k, k)

rows = json.load(open(SRC, encoding='utf-8'))
out, dropped = [], C.Counter()
for r in rows:
    if not ((r['venda_total'] or 0) > 0 or (r['custo_total'] or 0) > 0):
        dropped['vazia'] += 1; continue
    if not r['material'] and not r['venda_total']:
        dropped['sem venda'] += 1; continue
    # quantidade: a planilha às vezes deixa vazia; derivar de custo_total/custo_unit
    q = r['qtd']
    if not q:
        if r['custo_unit'] and r['custo_total']: q = r['custo_total'] / r['custo_unit']
        elif r['venda_unit'] and r['venda_total']: q = r['venda_total'] / r['venda_unit']
        q = round(q) if q and abs(q - round(q)) < 0.05 and round(q) >= 1 else (q or 1)
    venda = r['venda_total'] or 0
    custo = r['custo_total'] or 0
    lucro = r['lucro'] if r['lucro'] is not None else venda - custo
    st = r['status'] or ''
    obs = r['obs'] or ''
    cancel = st == 'CANC' or 'CANCELADO' in obs
    dev = r['devolucao']
    devolvido = bool(dev) and not (isinstance(dev, str) and dev.startswith('MARGE')) and not isinstance(dev, float)
    forn = key(r['fornecedor'])
    forn = FORN.get(forn, forn) or NAO
    pg = r['pagamento'] if r['pagamento'] in ('A VISTA', 'A PRAZO') else None
    out.append({
        'mes': r['mes'], 'aba': r['aba'],
        'vendedor': pessoa(r['vendedor'], VEND), 'comprador': pessoa(r['comprador'], COMP), 'fornecedor': forn,
        'cliente': r['cliente'], 'pedido': (r['pedido'] or '').replace('.0', ''),
        'material': r['material'] or '(SEM DESCRIÇÃO)', 'pagamento': pg or 'N/I',
        'qtd': q, 'custo': round(custo, 2), 'venda': round(venda, 2), 'lucro': round(lucro, 2),
        'data': r['data_pedido'] or r['data_compra'], 'status': st, 'devolvido': devolvido, 'cancelado': cancel,
        'custo_unit': r['custo_unit'], 'venda_unit': r['venda_unit'], 'dcompra': r['data_compra'], 'prev': r['prev_entrega'],
        'obs': obs or None,
    })
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), dict(dropped))
print('vend', C.Counter(o['vendedor'] for o in out).most_common(25))
print('comp', C.Counter(o['comprador'] for o in out).most_common())
print('cancel', sum(o['cancelado'] for o in out), 'dev', sum(o['devolvido'] for o in out))
print('venda', round(sum(o['venda'] for o in out)), 'lucro', round(sum(o['lucro'] for o in out)))
