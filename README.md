# Dashboard de compras e marketplace

Pipeline em Python que lê planilhas de compras preenchidas à mão e relatórios de vendas do Mercado Livre, corrige os problemas de preenchimento e alimenta um painel em React com 13 abas de análise.

> **Todos os dados são fictícios.** Pessoas, empresas, produtos, marcas, pedidos e valores são inventados por `scripts/gerar_dados.py`. Qualquer semelhança com nomes reais é coincidência.

![Visão geral do painel, com faturamento, custo, lucro e margem](docs/visao-geral.jpg)

## O problema

Compras e vendas diretas ficam em uma planilha com uma aba por mês, e as vendas do marketplace saem em relatórios separados por conta. Os cabeçalhos mudam no meio do ano, nomes são digitados de formas diferentes e há campos vazios. Assim, fica difícil comparar canais ou saber quanto cada venda deixa de verdade.

Este projeto junta as duas fontes e responde a perguntas como:

- Quais produtos, fornecedores e vendedores concentram o faturamento e o lucro?
- Quanto se economizaria comprando cada item do fornecedor mais barato?
- Quais produtos ficaram mais caros ao longo do ano?
- Quanto sobra de cada venda no marketplace depois de tarifas e frete?
- Qual é o preço mínimo viável de cada anúncio?
- Quais linhas da planilha parecem erradas?

## O que há no painel

| Tema | Abas | Exemplos de análise |
| --- | --- | --- |
| Resultado | Visão geral, Vendedores, Compradores, Produtos, Detalhe | Faturamento, lucro, margem e ticket médio, com exportação para CSV |
| Compras | Fornecedores, Compras e preços | Comparação entre fornecedores, variação de custo, à vista × a prazo |
| Planejamento | Calendário e projeção, Curva ABC e risco | Sazonalidade, projeção do ano, dependência de poucos fornecedores |
| Marketplace | Marketplace × Vendedores, Mercado Livre em detalhe, Cruzamentos | Tarifas, frete por estado, horários de venda, preço mínimo |
| Qualidade | Devoluções e alertas | Devoluções, prazos e 9 regras que apontam dados suspeitos |

Os filtros de mês, vendedor, comprador, fornecedor, pagamento e busca ficam no topo do painel.

![Curva ABC de produtos e tabela de concentração](docs/curva-abc.jpg)

## Como funciona

```mermaid
flowchart LR
  G[gerar_dados.py] --> P[Planilha de compras]
  G --> M[Relatórios do marketplace]
  P --> E[etl.py] --> C[clean.py] --> D[data.json]
  M --> L[ml_etl.py] --> J[ml.json]
  D --> R[Painel React]
  J --> R
```

| Arquivo | O que faz |
| --- | --- |
| `scripts/gerar_dados.py` | Cria as planilhas fictícias já com os erros comuns. A semente é fixa, então os valores se repetem a cada execução |
| `scripts/etl.py` | Lê uma aba por mês e unifica cabeçalhos diferentes |
| `scripts/clean.py` | Corrige nomes, calcula quantidades vazias e marca cancelamentos e devoluções |
| `scripts/ml_etl.py` | Trata os relatórios do marketplace e não leva nome, CPF, endereço nem CEP do comprador para o painel |
| `scripts/pipeline.py` | Roda todas as etapas em ordem |
| `config/apelidos.json` | Lista de nomes digitados errado e o nome correto de cada um |

A base de exemplo tem 1.011 linhas de compras e vendas diretas e 3.316 vendas de marketplace, de janeiro a outubro de 2026.

## Como rodar

Requer Python 3.10+ e Node.js 18+.

Os dados do painel já estão no repositório. Para só abrir o painel:

```bash
cd dashboard
npm install
npm run dev
```

Para gerar os dados de novo e rodar os testes, a partir da raiz:

```bash
pip install -r requirements.txt
python scripts/pipeline.py
python -m pytest tests
```

## Testes

Os testes comparam o resultado com as planilhas de origem:

- o total de vendas do painel é igual ao da planilha;
- a receita do marketplace é igual à dos relatórios, sem contar pacotes em dobro;
- nomes digitados errado foram corrigidos;
- quantidades vazias foram calculadas;
- nenhum campo com dado pessoal do comprador chega ao painel.

## Decisões

- **Quantidade vazia:** é calculada por custo total ÷ custo unitário.
- **Lucro no marketplace:** o relatório não traz o custo do produto. O painel mostra o líquido após tarifas e frete, sem chamar isso de lucro.
- **Pacotes:** quando uma compra tem vários anúncios, o valor é dividido na proporção do preço de cada item.
- **Projeção do ano:** o cenário principal usa a mediana dos meses fechados, que sofre menos com um mês fora do padrão.
- **Nomes de produtos:** variações como "saco plástico" e "saco de plástico" contam como o mesmo item.

## Limitações

- O painel é estático: para atualizar os números, é preciso rodar o pipeline de novo.
- As análises de data consideram o ano de 2026.
- As famílias de produto são definidas por palavras-chave e podem errar em nomes incomuns.

## Tecnologias

Python, openpyxl, pytest, JavaScript, React, Recharts e Vite.

## Autor

Ricardo Franco · [LinkedIn](https://www.linkedin.com/in/ricardofrancodelgado-dev/) · [Portfólio](https://ricardinous.vercel.app)
