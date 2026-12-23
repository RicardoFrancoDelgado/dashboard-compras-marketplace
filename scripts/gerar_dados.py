"""Gera planilhas FICTÍCIAS no mesmo formato das reais, com os problemas típicos de preenchimento manual.

Uso: python scripts/gerar_dados.py dados
Saída: dados/compras.xlsx (uma aba por mês) e dados/ml/ML_vendas_conta_<id>_ficticio.xlsx (uma por conta).
A semente é fixa: rodar de novo gera os mesmos valores.
"""
import datetime as dt, os, random, sys
import openpyxl

R = random.Random(42)
OUT = sys.argv[1] if len(sys.argv) > 1 else 'dados'
MESES = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro'.split()
ANO = 2026

VENDEDORES = {'BRUNA': 1.5, 'CAIO': 1.2, 'DIEGO': 1.0, 'ELISA': 0.8, 'OTAVIO': 0.6, 'GISELE': 0.4}
COMPRADORES = ['HELENA', 'IGOR', 'JULIO']
ERROS = {'BRUNA': 'BRUNNA', 'GISELE': 'GISELI', 'IGOR': 'YGOR'}  # digitação trocada, corrigida em config/apelidos.json
FORNECEDORES = ['ATACADO AURORA', 'PAPEL E CIA FICTICIA', 'DISTRIBUIDORA HORIZONTE', 'TEC MODELO', 'EMBALAGENS EXEMPLO',
                'CASA DO TESTE', 'SUPRIMENTOS ALFA', 'COMERCIAL BETA', 'IMPORTADORA GAMA', 'LOJA DELTA']
ERROS_FORN = {'ATACADO AURORA': 'ATACADO AURORRA', 'TEC MODELO': 'TECMODELO'}
# produto na planilha, título no marketplace, custo unitário base, quantidade típica na venda direta
PRODUTOS = [
    ('PAPEL SULFITE A4 500 FOLHAS', 'Papel Sulfite A4 Pacote 500 Folhas Branco', 21.0, 40), ('PILHA ALCALINA AA C/4', 'Pilha Alcalina AA Cartela com 4', 7.5, 30),
    ('PILHA ALCALINA AAA C/4', 'Pilha Alcalina AAA Cartela com 4', 7.2, 24), ('MOUSE USB OPTICO', 'Mouse USB Óptico com Fio Preto', 14.0, 12),
    ('TECLADO USB ABNT2', 'Teclado USB ABNT2 com Fio', 29.0, 10), ('CABO HDMI 2M', 'Cabo HDMI 2 Metros Alta Velocidade', 9.8, 15),
    ('MONITOR 24 POLEGADAS', 'Monitor LED 24 Polegadas Full HD', 460.0, 2), ('MINI PC 8GB 256GB SSD', 'Mini PC 8GB RAM 256GB SSD', 980.0, 2),
    ('TONER PRETO COMPATIVEL', 'Toner Preto Compatível Alto Rendimento', 38.0, 8), ('CADEADO 40MM', 'Cadeado de Latão 40mm com 2 Chaves', 16.0, 12),
    ('FILTRO DE LINHA 6 TOMADAS', 'Filtro de Linha 6 Tomadas Bivolt', 24.0, 10), ('ROTEADOR WIFI DUAL BAND', 'Roteador Wi-Fi Dual Band', 118.0, 4),
    ('CANETA AZUL CX 50', 'Caneta Esferográfica Azul Caixa com 50', 28.0, 10), ('PASTA SUSPENSA CX 50', 'Pasta Suspensa Caixa com 50', 72.0, 5),
    ('COPO DESCARTAVEL 200ML C/100', 'Copo Descartável 200ml Pacote com 100', 4.6, 80), ('SACO PLASTICO 60L C/100', 'Saco Plástico 60 Litros com 100', 19.0, 30),
    ('DETERGENTE NEUTRO 5L', 'Detergente Neutro Galão 5 Litros', 13.0, 20), ('ALCOOL 70 1L', 'Álcool Líquido 70 1 Litro', 7.0, 36),
    ('PAPEL TOALHA INTERFOLHA C/1000', 'Papel Toalha Interfolha 1000 Folhas', 12.5, 50), ('CAFE TORRADO MOIDO 500G', 'Café Torrado e Moído 500g', 15.5, 24),
    ('LUVA NITRILICA CX 100', 'Luva Nitrílica Caixa com 100', 26.0, 12), ('HEADSET USB', 'Headset USB com Microfone', 62.0, 6),
    ('WEBCAM FULL HD', 'Webcam Full HD com Microfone', 88.0, 4), ('CALCULADORA DE MESA', 'Calculadora de Mesa 12 Dígitos', 23.0, 6),
]
PESO_ML = [3, 9, 8, 6, 4, 6, 1, 2, 5, 7, 4, 2, 2, 1, 1, 1, .5, .5, 1, 1, 3, 3, 2, 2]


def escolhe(d):
    return R.choices(list(d), list(d.values()))[0]


def compras():
    wb = openpyxl.Workbook(); wb.remove(wb.active)
    pedido = 1000
    for m, nome in enumerate(MESES, 1):
        ws = wb.create_sheet(f'{nome.upper()} 26')
        ws.append(['PLANILHA FICTÍCIA']); ws.append([])
        novo = m >= 7  # o modelo da planilha muda no meio do ano, como acontece na prática
        h = ['ITEM', 'DATA DA COMPRA' if novo else 'DATA', 'VENDEDOR', 'COMPRADOR', 'FORNECEDOR', 'CLIENTE'] + (['DATA DO PEDIDO'] if novo else []) + \
            ['PEDIDO', 'MATERIAL', 'FORMA DE PAGAMENTO', 'CUSTO UNITÁRIO' if novo else 'CUSTO UNIT', 'QTD', 'CUSTO TOTAL', 'VENDA UNIT', 'VENDA TOTAL', 'LUCRO', 'MARGEM', 'PREV ENTREGA', 'STATUS', 'DEVOLUÇÃO', 'OBS']
        ws.append(h)
        item = 0
        for _ in range(R.randint(42, 60) + m):
            pedido += 1
            d = dt.datetime(ANO, m, R.randint(1, 28))
            while d.weekday() > 4: d = d.replace(day=R.randint(1, 28))
            vend, comp, cli = escolhe(VENDEDORES), R.choice(COMPRADORES), f'CLIENTE {R.randint(1, 45):03d}'
            alvo = R.gauss(.24, .07)
            obs = f'{round(alvo * 100)}% MARGEM AUTORIZADA' if R.random() < .08 else None
            for _ in range(R.choice([1, 1, 2, 2, 3])):
                item += 1
                i = R.randrange(len(PRODUTOS)); p, _, base, q0 = PRODUTOS[i]
                forn = FORNECEDORES[(i + R.choice([0, 0, 0, 3, 5])) % len(FORNECEDORES)]
                custo = round(base * (1 + .012 * m * R.uniform(-.3, 1.4)) * R.uniform(.92, 1.1), 2)
                qtd = max(1, round(q0 * R.lognormvariate(0, .5)))
                margem = min(max(R.gauss(alvo, .05), -.1), .55)
                venda = round(custo / (1 - margem), 2)
                estoque = R.random()
                if estoque < .04: comp_l, forn_l = 'ESTOQUE', forn
                elif estoque < .08: comp_l, forn_l = comp, 'ESTOQUE'
                else: comp_l, forn_l = comp, forn
                sujo = lambda v, e: e[v] if v in e and R.random() < .12 else v.lower() if R.random() < .03 else v
                ct, vt = round(custo * qtd, 2), round(venda * qtd, 2)
                linha = {'ITEM': item, 'DATA': d, 'DATA DA COMPRA': d, 'DATA DO PEDIDO': d - dt.timedelta(days=R.randint(0, 3)),
                         'VENDEDOR': sujo(vend, ERROS), 'COMPRADOR': sujo(comp_l, ERROS), 'FORNECEDOR': sujo(forn_l, ERROS_FORN), 'CLIENTE': cli,
                         'PEDIDO': pedido, 'MATERIAL': p.replace(' C/', ' COM ') if R.random() < .06 else p,
                         'FORMA DE PAGAMENTO': R.choices(['A VISTA', 'A PRAZO', None], [5, 4, .6])[0],
                         'CUSTO UNIT': custo, 'CUSTO UNITÁRIO': custo, 'QTD': None if R.random() < .06 else qtd, 'CUSTO TOTAL': ct, 'VENDA UNIT': venda,
                         'VENDA TOTAL': vt, 'LUCRO': round(vt - ct, 2), 'MARGEM': round((vt - ct) / vt, 4),
                         'PREV ENTREGA': d + dt.timedelta(days=R.randint(1, 14)) if R.random() < .85 else 'A COMBINAR',
                         'STATUS': R.choices(['OK', '0K', 'CANC', 'EM ATRASO', None], [90, 3, 2, 3, 4])[0],
                         'DEVOLUÇÃO': 'SIM' if R.random() < .015 else None, 'OBS': obs}
                ws.append([linha[c] for c in h])
    wb.save(os.path.join(OUT, 'compras.xlsx'))


CIDADES = [('São Paulo', 'São Paulo', 30), ('São Paulo', 'Campinas', 8), ('Rio de Janeiro', 'Rio de Janeiro', 15), ('Rio de Janeiro', 'Niterói', 4),
           ('Minas Gerais', 'Belo Horizonte', 10), ('Paraná', 'Curitiba', 7), ('Rio Grande do Sul', 'Porto Alegre', 6), ('Santa Catarina', 'Florianópolis', 5),
           ('Bahia', 'Salvador', 5), ('Pernambuco', 'Recife', 4), ('Ceará', 'Fortaleza', 3), ('Goiás', 'Goiânia', 3), ('Distrito Federal', 'Brasília', 3),
           ('Espírito Santo', 'Vitória', 3), ('Pará', 'Belém', 2), ('Amazonas', 'Manaus', 1)]
LONGE = {'Bahia', 'Pernambuco', 'Ceará', 'Pará', 'Amazonas'}
COLS = ['N.º de venda', 'Data de venda', 'Estado', 'Unidades', 'Receita por produtos (BRL)', 'Receita por acréscimo no preço (pago pelo comprador)',
        'Taxa de parcelamento equivalente ao acréscimo', 'Tarifa de venda e impostos (BRL)', 'Receita por envio (BRL)', 'Tarifas de envio (BRL)', 'Descontos e bônus',
        'Cancelamentos e reembolsos (BRL)', 'Total (BRL)', 'Venda por publicidade', 'SKU', '# de anúncio', 'Título do anúncio', 'Variação',
        'Preço unitário de venda do anúncio (BRL)', 'Tipo de anúncio', 'NF-e em anexo', 'Pertence a um kit', 'Cidade', 'Estado', 'Forma de entrega',
        'Data a caminho', 'Data de entrega', 'Transportador', 'Resultado', 'Destino', 'Motivo do resultado', 'Reclamação aberta', 'Reclamação encerrada', 'Em mediação']
HORAS = [1, .5, .3, .2, .2, .4, 1, 2, 4, 6, 7, 7, 6, 6, 7, 7, 6, 6, 6, 7, 8, 7, 5, 2]


def longa(d): return f'{d.day} de {MESES_ANO[d.month - 1]} de {d.year} {d:%H:%M} hs.'
def curta(d): return f'{d.day} de {MESES_ANO[d.month - 1]} | {d:%H:%M}'
MESES_ANO = MESES + ['novembro', 'dezembro']


def marketplace(conta, por_mes, premium, seq):
    wb = openpyxl.Workbook(); ws = wb.active
    ws.append(['Vendas fictícias']); ws.append([]); ws.append(COLS)
    for m in range(1, len(MESES) + 1):
        for _ in range(round(por_mes * (.75 + .06 * m) * R.uniform(.9, 1.1))):
            seq += 1
            d = dt.datetime(ANO, m, R.randint(1, 28), R.choices(range(24), HORAS)[0], R.randrange(60))
            n = 2 if R.random() < .015 else 1  # pacote: uma compra com dois anúncios
            itens = []
            for i in R.choices(range(len(PRODUTOS)), PESO_ML, k=n):
                tipo = 'Premium' if R.random() < premium else 'Clássico'
                kit = R.random() < .03; k = 3 if kit else 1
                preco = round(PRODUTOS[i][2] * k * (1.75 if PRODUTOS[i][2] < 60 else 1.42) * (1.06 if tipo == 'Premium' else 1) * (1 + .006 * m), 2)
                itens.append((i, tipo, kit, preco, R.choices([1, 2, 3], [88, 9, 3])[0]))
            venda = round(sum(p * q for *_, p, q in itens), 2)
            tarifa = -round(sum(p * q * (.17 if t == 'Premium' else .12) for _, t, _, p, q in itens) + (6 if venda < 79 else 0), 2)
            uf, cid, _ = R.choices(CIDADES, [c[2] for c in CIDADES])[0]
            tenv = -round(R.uniform(14, 24) * (1.5 if uf in LONGE else 1), 2) if venda >= 79 else 0
            acr = round(venda * .05, 2) if R.random() < .05 else 0
            desc = round(venda * .02, 2) if R.random() < .06 else 0
            sit = R.choices(['ok', 'canc', 'dev', 'nent'], [92, 4, 3.2, .8])[0]
            reemb = 0
            if sit != 'ok': reemb = -round(venda + tarifa + desc, 2)
            envio, entrega = d + dt.timedelta(hours=R.uniform(3, 50)), d + dt.timedelta(days=R.uniform(2, 6) + (4 if uf in LONGE else 0))
            est = {'ok': 'Entregue', 'canc': 'Cancelada pelo comprador', 'dev': 'Devolução finalizada com reembolso para o comprador', 'nent': 'Não entregue'}[sit]
            insp = sit == 'dev' and R.random() < .7
            bom = R.random() < .6
            comum = {'Data de venda': longa(d), 'Cidade': cid, 'UF': uf, 'Receita por produtos (BRL)': venda, 'Tarifa de venda e impostos (BRL)': tarifa,
                     'Tarifas de envio (BRL)': tenv, 'Receita por acréscimo no preço (pago pelo comprador)': acr, 'Taxa de parcelamento equivalente ao acréscimo': -acr,
                     'Descontos e bônus': desc, 'Cancelamentos e reembolsos (BRL)': reemb, 'Receita por envio (BRL)': 0, 'Total (BRL)': round(venda + tarifa + tenv + desc + reemb, 2),
                     'Venda por publicidade': 'Sim' if R.random() < .22 else 'Não', 'NF-e em anexo': R.choices(['Autorizada', 'Não emitida', 'Cancelada'], [94, 5, 1])[0],
                     'Forma de entrega': R.choices(['Coleta do Mercado Envios', 'Correios e pontos de envio', 'Mercado Envios Full', 'Mercado Envios Flex'], [50, 25, 18, 7])[0],
                     'Transportador': R.choices(['Transportadora A', 'Transportadora B', 'Transportadora C'], [6, 3, 1])[0],
                     'Data a caminho': curta(envio) if sit != 'canc' else None, 'Data de entrega': curta(entrega) if sit in ('ok', 'dev') else None,
                     'Resultado': ('Apto para venda' if bom else 'Não apto para venda') if insp else None, 'Destino': 'Vendedor' if insp else None,
                     'Motivo do resultado': ('está em boas condições' if bom else R.choice(['não funciona', 'apresenta marcas de uso', 'a caixa original está danificada'])) if insp else None,
                     'Reclamação aberta': 'Não', 'Reclamação encerrada': 1 if sit == 'dev' or R.random() < .02 else 0, 'Em mediação': 'Não'}
            def anuncio(j):
                i, tipo, kit, preco, q = itens[j]
                return {'N.º de venda': f'90{seq:010d}{j}', 'Estado': est, 'Unidades': q, 'SKU': f'{"MLKIT" if kit else "SKU"}{i:03d}', '# de anúncio': f'MLB{conta[-1]}{int(kit)}{i:04d}{tipo[0]}',
                        'Título do anúncio': ('Kit 3 ' if kit else '') + PRODUTOS[i][1], 'Preço unitário de venda do anúncio (BRL)': preco, 'Tipo de anúncio': tipo, 'Pertence a um kit': 'Sim' if kit else 'Não'}
            def grava(v):
                ws.append([v.get('UF') if j == COLS.index('Cidade') + 1 else v.get(c) for j, c in enumerate(COLS)])
            if n > 1:
                grava({**comum, 'N.º de venda': f'90{seq:010d}9', 'Estado': f'Pacote de {n} produtos'})
                for j in range(n): grava(anuncio(j))
            else: grava({**comum, **anuncio(0)})
    wb.save(os.path.join(OUT, 'ml', f'ML_vendas_conta_{conta}_ficticio.xlsx'))
    return seq


if __name__ == '__main__':
    os.makedirs(os.path.join(OUT, 'ml'), exist_ok=True)
    compras()
    marketplace('10000002', 90, .55, marketplace('10000001', 210, .3, 0))
    print('Planilhas fictícias em', OUT)
