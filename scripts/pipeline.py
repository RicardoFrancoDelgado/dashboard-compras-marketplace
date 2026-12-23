"""Roda tudo: planilhas fictícias -> tratamento -> arquivos do painel. Uso: python scripts/pipeline.py"""
import pathlib, subprocess, sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
D, P = RAIZ / 'dados', RAIZ / 'dashboard' / 'public'
for passo in (['gerar_dados.py', D], ['etl.py', D / 'compras.xlsx', D / 'bruto.json'], ['clean.py', D / 'bruto.json', P / 'data.json'], ['ml_etl.py', D / 'ml', P / 'ml.json']):
    print('==', passo[0])
    subprocess.run([sys.executable, str(RAIZ / 'scripts' / passo[0]), *map(str, passo[1:])], check=True)
