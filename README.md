# Dashboard de compras e marketplace

Pipeline em Python que transforma planilhas de compras preenchidas à mão e exportações de vendas do Mercado Livre em um painel React com 13 visões de análise.

> **Todos os dados são fictícios.** Pessoas, empresas, pedidos e valores são gerados por `scripts/gerar_dados.py`. O projeto parte de um problema real de trabalho, sem nenhum dado real.

![Visão geral do painel](docs/visao-geral.jpg)

## Perguntas que o painel responde

- Quais produtos, fornecedores e vendedores concentram o faturamento e o lucro? (curva ABC e risco de concentração)
- Quanto se economizaria comprando cada item do fornecedor mais barato?
- Quais produtos ficaram mais caros ao longo do ano?
- Quanto sobra de cada venda no marketplace depois de tarifas e frete?
- Qual é o preço mínimo viável de cada anúncio?
- Quais linhas da planilha parecem erradas?

![Curva ABC](docs/curva-abc.jpg)

## Como funciona

```
gerar_dados.py  ->  etl.py  ->  clean.py  ->  data.json  \
(planilhas .xlsx)                                          painel React
                ->  ml_etl.py             ->  ml.json    /
```

| Etapa | O que faz |
| --- | --- |
| `scripts/gerar_dados.py` | Cria as planilhas fictícias com erros comuns: nomes digitados errado, cabeçalhos que mudam no meio do ano, quantidades vazias |
| `scripts/etl.py` | Lê uma aba por mês e unifica cabeçalhos diferentes |
| `scripts/clean.py` | Corrige nomes com `config/apelidos.json`, calcula quantidades ausentes, marca cancelamentos e devoluções |
| `scripts/ml_etl.py` | Trata o relatório do Mercado Livre, reparte pacotes com vários produtos e não leva dados pessoais do comprador para a saída |
| `tests/` | Compara os totais do resultado com os das planilhas de origem |

## Rodar

Requer Python 3.10+ e Node.js 18+.

```bash
pip install -r requirements.txt
python scripts/pipeline.py
python -m pytest tests

cd dashboard
npm install
npm run dev
```

Os arquivos do painel já estão no repositório, então dá para rodar só a parte do `dashboard`.

## Decisões

- **Quantidade vazia:** calculada por custo total ÷ custo unitário.
- **Lucro no marketplace:** o relatório não traz o custo do produto, então o painel mostra o líquido após tarifas e frete, e não chama isso de lucro.
- **Pacotes:** o valor de uma compra com vários anúncios é dividido na proporção do preço de cada item.
- **Projeção:** usa a mediana dos meses fechados, que sofre menos com meses fora do padrão.

## Tecnologias

Python, openpyxl, pytest, JavaScript, React, Recharts e Vite.

## Autor

Ricardo Franco: [LinkedIn](https://www.linkedin.com/in/ricardofrancodelgado-dev/) · [Portfólio](https://ricardinous.vercel.app)
