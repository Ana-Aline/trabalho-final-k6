# Teste de performance com k6

Este projeto usa a [API de eCommerce Performance Lab](https://github.com/tiagotaq/ecommerce_performance_lab_api), executada localmente. O fluxo cadastra um usuário e faz login uma vez; em cada iteração, cadastra um produto e lista produtos. Utiliza somente `POST /auth/register`, `POST /auth/login`, `POST /products` e `GET /products`.

## Pré-requisitos e execução

- Node.js 18 ou superior e npm.
- k6 instalado na máquina.

### Terminal 1 — API

Se ainda não tiver baixado a API, faça a clonagem:

```bash
git clone https://github.com/tiagotaq/ecommerce_performance_lab_api.git "$HOME/ecommerce_performance_lab_api"
```

Inicie a API (deixe este terminal aberto):

```bash
cd "$HOME/ecommerce_performance_lab_api"
npm install
npm start
```

### Terminal 2 — teste k6

Abra outro terminal Bash na pasta deste projeto.

```bash
export BASE_URL="http://localhost:3000"
curl -f "$BASE_URL/status"
k6 run ./test.js
```

O `curl` deve retornar um JSON com `"status":"ok"`. Se não conectar, confira se a API está rodando e se `BASE_URL` aponta para a URL correta.

Para gerar o relatório HTML em `html-report.html` na raiz deste projeto:

```bash
LOAD_MODEL=open \
OPEN_RATE=55 \
K6_WEB_DASHBOARD=true \
K6_WEB_DASHBOARD_EXPORT=html-report.html \
K6_WEB_DASHBOARD_PERIOD=1s \
k6 run ./test.js
```

O relatório gerado na última execução está em [html-report.html](./html-report.html).
Com `OPEN_RATE=55`, cada fluxo faz duas requests, chegando a aproximadamente 110 requests/s. A API aumenta a latência de `GET /products` acima de 60 requests/s e pode levar o p95 acima do threshold de 400 ms. Nesse teste de degradação, a falha do threshold é esperada e indica que o limite foi ultrapassado.

O comando `k6 inspect ./test.js` é opcional: ele apenas mostra a configuração reconhecida pelo k6, sem executar o teste. Campos exibidos como `null` indicam opções não configuradas e não são erros.

Para executar o modelo aberto sem gerar o HTML:

```bash
export LOAD_MODEL="open"
export OPEN_RATE="55"
k6 run ./test.js
```

Para voltar ao modelo fechado no Bash, execute `export LOAD_MODEL="closed"` ou abra outro terminal. A API usa armazenamento em memória; reiniciá-la restaura os dados iniciais.

## Configuração por variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | URL base da API |
| `ECOMMERCE_PASSWORD` | `K6test123!` | Senha do usuário temporário criado pelo `setup` e usada no login |
| `LOAD_MODEL` | `closed` | Modelo `closed` (VUs) ou `open` (taxa) |
| `OPEN_RATE` | `55` | Taxa-alvo do modelo aberto, em fluxos por segundo (1 a 100; cada fluxo faz duas requests) |
| `THINK_TIME` | `1` | Pausa em segundos entre iterações no modelo fechado |

O `setup` gera um e-mail único para o usuário temporário, cadastra a conta e usa esse mesmo e-mail e a senha configurada para fazer login.

## Onde os requisitos foram aplicados

| Conceito | Implementação |
|---|---|
| Ramp-up e ramp-down (stages) | `test.js`: o cenário `closed_model` sobe gradualmente até 80 VUs e reduz para 0. `open_model` sobe até 55 fluxos/s, mantém a carga e reduz a taxa de chegada. |
| Think Time (`sleep`) | `executarFluxo` em `test.js` chama `sleep(THINK_TIME)` depois de cadastrar e listar um produto no modelo fechado. No modelo aberto, não há pausa para não limitar a taxa de chegada configurada. |
| Checks | `setup` valida o status e a presença do token; `ecommerceApi.js` verifica o status HTTP esperado em cada operação. |
| Thresholds | `test.js`: p95 de duração até 400 ms, menos de 5% de falhas HTTP e mais de 95% de checks e operações bem-sucedidos. |
| Dados únicos para cadastro | `setup` chama `cadastrarUsuario` uma vez; a função combina timestamp e aleatoriedade no e-mail enviado a `POST /auth/register`. O nome do produto também recebe dados variáveis em cada iteração. |
| Reaproveitamento de dados de outra request | `setup` cadastra o usuário, faz login com o e-mail retornado pelo cadastro e compartilha o token JWT com as iterações, que o enviam como `Authorization: Bearer` em `POST /products`. |
| Variáveis de ambiente | `BASE_URL`, `ECOMMERCE_PASSWORD`, `LOAD_MODEL`, `OPEN_RATE` e `THINK_TIME` são lidos de `__ENV`; a tabela acima lista os nomes e padrões. |
| Massa externa com `SharedArray` (DDT) | `test.js` carrega `fixtures/catalog.json` uma vez com `SharedArray`. `executarFluxo` seleciona categoria e faixa de preço para `GET /products` e categoria para `POST /products`. |
| Função `setup` | `test.js`: cadastra um usuário e faz login uma vez antes do teste; verifica as respostas e retorna o token para os VUs. |
| Métricas customizadas | `tests/helpers/metrics.js` define duração, quantidade de operações, taxa de sucesso e quantidade de falhas; `registrarMetricas` em `ecommerceApi.js` registra os valores e tags por endpoint. |
| Modelo fechado | O executor `ramping-vus` em `test.js` controla a quantidade de usuários virtuais simultâneos, chegando a 80 VUs para induzir a faixa de latência elevada. |
| Modelo aberto | O executor `ramping-arrival-rate` controla quantas iterações do fluxo de cadastro/listagem de produtos começam por segundo. |
| Modularização | `test.js` configura os modelos de carga e encadeia o fluxo; `helpers/` contém autenticação, requests e métricas; `fixtures/` contém os dados. |
