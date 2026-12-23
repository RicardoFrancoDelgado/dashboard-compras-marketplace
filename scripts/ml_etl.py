"""Lê as exportações de vendas do Mercado Livre e gera ml.json SEM dados pessoais
(nome, CPF, endereço e CEP do comprador são descartados)."""
import openpyxl, glob, json, re, sys, os, warnings, datetime as dt, collections as C
warnings.filterwarnings('ignore')
sys.stdout.reconfigure(encoding='utf-8')
SRC_DIR, OUT = sys.argv[1], sys.argv[2]
MES = {m: i + 1 for i, m in enumerate('janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split())}
UF = {'Acre':'AC','Alagoas':'AL','Amapá':'AP','Amazonas':'AM','Bahia':'BA','Ceará':'CE','Distrito Federal':'DF','Espírito Santo':'ES','Goiás':'GO','Maranhão':'MA','Mato Grosso':'MT','Mato Grosso do Sul':'MS','Minas Gerais':'MG','Pará':'PA','Paraíba':'PB','Paraná':'PR','Pernambuco':'PE','Piauí':'PI','Rio de Janeiro':'RJ','Rio Grande do Norte':'RN','Rio Grande do Sul':'RS','Rondônia':'RO','Roraima':'RR','Santa Catarina':'SC','São Paulo':'SP','Sergipe':'SE','Tocantins':'TO'}

def num(v): return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0
def clean(v): return re.sub(r'\s+', ' ', str(v)).strip() if v not in (None,) else ''
def data(v):
    m = re.match(r'(\d+) de (\w+) de (\d{4})', clean(v))
    return f'{m[3]}-{MES[m[2]]:02d}-{int(m[1]):02d}' if m else None
def dh(v):
    """'22 de outubro de 2026 15:24 hs.' -> datetime"""
    m = re.match(r'(\d+) de (\w+) de (\d{4})(?: (\d+):(\d+))?', clean(v))
    return dt.datetime(int(m[3]), MES[m[2]], int(m[1]), int(m[4] or 0), int(m[5] or 0)) if m else None
def dh_sem_ano(v, ref):
    """'6 de março | 04:42' (sem ano) -> datetime, ano inferido a partir da data de venda"""
    m = re.match(r'(\d+) de (\w+)(?: \| (\d+):(\d+))?', clean(v))
    if not m or m[2] not in MES or not ref: return None
    try:
        x = dt.datetime(ref.year, MES[m[2]], int(m[1]), int(m[3] or 0), int(m[4] or 0))
        if x < ref - dt.timedelta(days=2): x = x.replace(year=ref.year + 1)
    except ValueError: return None
    return x
def sn(v): return clean(v) == 'Sim'
def grupo(e):
    s = e.lower()
    if any(k in s for k in ('te demos o dinheiro', 'recusada', 'liberamos o dinheiro')): return 'Válida'
    if 'cancel' in s: return 'Cancelada'
    if 'devol' in s or 'reembols' in s: return 'Devolvida'
    if 'não entregue' in s or 'nao entregue' in s: return 'Não entregue'
    return 'Válida'

recs = {}
for f in sorted(glob.glob(os.path.join(SRC_DIR, '*Vendas_BR_Mercado_Libre*.xlsx')) + glob.glob(os.path.join(SRC_DIR, 'ML_vendas_conta_*.xlsx'))):  # ordem cronológica: o mais novo sobrescreve
    conta = re.findall(r'\d{8,}', os.path.basename(f))[-1]
    rows = list(openpyxl.load_workbook(f, read_only=True, data_only=True).active.iter_rows(values_only=True))
    h = next(i for i, r in enumerate(rows) if r[0] == 'N.º de venda')
    ix = {}
    for i, c in enumerate(rows[h]): ix.setdefault(c, i)
    if 'Data de venda' not in ix: ix['Data de venda'] = ix['Data da venda']
    uf_i = next(i for i, c in enumerate(rows[h]) if c == 'Estado' and i > ix['Cidade'])
    G = lambda r, k: r[ix[k]] if k in ix else None
    body = [r for r in rows[h + 1:] if r[0]]
    k = 0
    while k < len(body):
        r = body[k]; est = clean(G(r, 'Estado')); m = re.match(r'Pacote de (\d+) produtos', est)
        if m:
            kids = body[k + 1:k + 1 + int(m[1])]; k += 1 + int(m[1])
            w = [max(num(G(c, 'Unidades')) * num(G(c, 'Preço unitário de venda do anúncio (BRL)')), 0.01) for c in kids]
            money = r; pid = str(r[0])
        else:
            kids, w, money, pid = [r], [1], r, str(r[0]); k += 1
        tot = sum(w)
        uf = UF.get(clean(money[uf_i]), clean(money[uf_i])) or 'N/I'
        for c, wi in zip(kids, w):
            sh = wi / tot
            st = clean(G(c, 'Estado')) if m else est
            d = data(G(money, 'Data de venda'))
            sale = lambda col: round(num(G(money, col)) * sh, 2)
            dv = dh(G(money, 'Data de venda'))
            dcam, dent = dh_sem_ano(G(money, 'Data a caminho'), dv), dh_sem_ano(G(money, 'Data de entrega'), dv)
            dias = lambda a, b: round((a - b).total_seconds() / 86400, 1) if a and b and 0 <= (a - b).days <= 120 else None
            comp = {k: sale(col) for k, col in (('acr', 'Receita por acréscimo no preço (pago pelo comprador)'), ('parc', 'Taxa de parcelamento equivalente ao acréscimo'),
                    ('renv', 'Receita por envio (BRL)'), ('tenv', 'Tarifas de envio (BRL)'), ('desc', 'Descontos e bônus'), ('reemb', 'Cancelamentos e reembolsos (BRL)'))}
            comp['oenv'] = round(sum(sale(x) for x in ('Custo de envio por troca de produto', 'Custo de envio com base nas medidas e peso declarados', 'Custo por diferenças nas medidas e no peso do pacote')), 2)
            comp['outros'] = round(sale('Total (BRL)') - sum(comp.values()) - sale('Receita por produtos (BRL)') - sale('Tarifa de venda e impostos (BRL)'), 2)
            recs[str(c[0])] = {
                **comp,
                'hora': dv.hour if dv else None, 'dow': dv.weekday() if dv else None,
                'sku': clean(G(c, 'SKU')), 'anun': clean(G(c, '# de anúncio')), 'var': clean(G(c, 'Variação')), 'pu': num(G(c, 'Preço unitário de venda do anúncio (BRL)')),
                'kit': clean(G(c, 'SKU')).startswith('MLKIT') or sn(G(c, 'Pertence a um kit')), 'pacote': bool(m),
                'nfe': clean(G(money, 'NF-e em anexo')) or 'N/I', 'cid': clean(money[ix['Cidade']]), 'forma': clean(G(money, 'Forma de entrega')) or 'N/I',
                'transp': clean(G(money, 'Transportador')) or 'N/I', 'dsp': dias(dcam, dv), 'dias': dias(dent, dv),
                'res': clean(G(money, 'Resultado')), 'dest': clean(G(money, 'Destino')), 'motivo': clean(G(money, 'Motivo do resultado')),
                'recl': sn(G(money, 'Reclamação aberta')), 'recl_enc': num(G(money, 'Reclamação encerrada')) > 0, 'med': sn(G(money, 'Em mediação')),
                'id': pid, 'conta': conta, 'data': d, 'mes': int(d[5:7]), 'estado': st, 'grupo': grupo(st),
                'unid': num(G(c, 'Unidades')) or num(G(money, 'Unidades')),
                'venda': sale('Receita por produtos (BRL)'), 'tarifa': sale('Tarifa de venda e impostos (BRL)'),
                'frete': round((num(G(money, 'Tarifas de envio (BRL)')) + num(G(money, 'Receita por envio (BRL)'))) * sh, 2),
                'total': sale('Total (BRL)'), 'titulo': clean(G(c, 'Título do anúncio')) or '(SEM TÍTULO)',
                'tipo': clean(G(c, 'Tipo de anúncio')) or 'N/I', 'uf': uf, 'ads': clean(G(money, 'Venda por publicidade')) == 'Sim',
            }
CORE = {'hora', 'dow', 'id', 'conta', 'data', 'mes', 'estado', 'grupo', 'unid', 'venda', 'tarifa', 'frete', 'total', 'titulo', 'tipo', 'uf', 'ads'}
# campos vazios/zerados são omitidos para enxugar o arquivo; o dashboard preenche os padrões ao carregar (lib.js: loadMl)
out = [{k: v for k, v in r.items() if k in CORE or v not in (0, '', False, None)} for r in recs.values() if r['venda'] or r['total']]
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'registros')
for g in ('Válida', 'Cancelada', 'Devolvida', 'Não entregue'):
    s = [r for r in out if r['grupo'] == g]
    print(g, len(s), 'venda', round(sum(r['venda'] for r in s)), 'total', round(sum(r['total'] for r in s)))
print(sorted(C.Counter((r['conta'], r['mes']) for r in out).items()))
print(C.Counter(r['uf'] for r in out).most_common(6))
