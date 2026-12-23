"""Confere o resultado do pipeline. Rode antes: python scripts/pipeline.py"""
import json, pathlib

import openpyxl

RAIZ = pathlib.Path(__file__).resolve().parent.parent
compras = json.loads((RAIZ / 'dashboard/public/data.json').read_text(encoding='utf-8'))
ml = json.loads((RAIZ / 'dashboard/public/ml.json').read_text(encoding='utf-8'))


def test_total_de_vendas_bate_com_a_planilha():
    total = 0
    for ws in openpyxl.load_workbook(RAIZ / 'dados/compras.xlsx', data_only=True):
        col = [c.value for c in ws[3]].index('VENDA TOTAL')
        total += sum(r[col] for r in ws.iter_rows(min_row=4, values_only=True) if r[0])
    assert abs(total - sum(r['venda'] for r in compras)) < 0.01


def test_apelidos_foram_corrigidos():
    apelidos = json.loads((RAIZ / 'config/apelidos.json').read_text(encoding='utf-8'))
    for campo, mapa in apelidos.items():
        assert not {r[campo] for r in compras} & set(mapa)


def test_quantidade_vazia_foi_calculada():
    for r in compras:
        assert r['qtd'] > 0
        assert abs(r['qtd'] * r['custo_unit'] - r['custo']) < 0.05


def test_marketplace_bate_com_as_planilhas_e_nao_repete_pacotes():
    receita = 0
    for arq in (RAIZ / 'dados/ml').glob('*.xlsx'):
        linhas = list(openpyxl.load_workbook(arq, read_only=True).active.iter_rows(values_only=True))
        col = linhas[2].index('Receita por produtos (BRL)')
        receita += sum(l[col] or 0 for l in linhas[3:])
    assert abs(receita - sum(r['venda'] for r in ml)) < 1


def test_saida_nao_tem_dados_pessoais():
    proibidos = {'comprador', 'cpf', 'cep', 'endereco', 'documento'}
    assert not proibidos & {k for r in ml for k in r}
