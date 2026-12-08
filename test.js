import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import realizarLogin from './helpers/request/postLogin.js';
import {
  cadastrarProduto,
  cadastrarUsuario,
  listarProdutos,
} from './helpers/ecommerceApi.js';

const loadModel = __ENV.LOAD_MODEL || 'closed';
const openRate = Number(__ENV.OPEN_RATE || 55);
const thinkTime = Number(__ENV.THINK_TIME || 1);
const preAllocatedVUs = Math.max(50, Math.ceil(openRate * 3));
const maxVUs = Math.max(preAllocatedVUs, Math.ceil(openRate * 4));

if (loadModel !== 'closed' && loadModel !== 'open') {
  throw new Error('LOAD_MODEL deve ser "closed" ou "open".');
}
if (!Number.isInteger(openRate) || openRate < 1 || openRate > 100) {
  throw new Error('OPEN_RATE deve ser um inteiro entre 1 e 100 fluxos/s.');
}
if (!Number.isFinite(thinkTime) || thinkTime < 0) {
  throw new Error('THINK_TIME deve ser um número maior ou igual a zero.');
}
const catalogCases = new SharedArray('catalog-test-cases', () => (
  JSON.parse(open('./fixtures/catalog.json'))
));

export const options = {
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  scenarios: loadModel === 'closed'
    ? {
      closed_model: {
        executor: 'ramping-vus',
        startVUs: 0,
        stages: [
          { duration: '20s', target: 20 },
          { duration: '20s', target: 45 },
          { duration: '60s', target: 80 },
          { duration: '20s', target: 0 },
        ],
        exec: 'executarFluxo',
      },
    }
    : {
      open_model: {
        executor: 'ramping-arrival-rate',
        startRate: 1,
        timeUnit: '1s',
        preAllocatedVUs,
        maxVUs,
        stages: [
          { duration: '20s', target: Math.min(openRate, 35) },
          { duration: '20s', target: openRate },
          { duration: '45s', target: openRate },
          { duration: '20s', target: 0 },
        ],
        exec: 'executarFluxo',
      },
    },
  thresholds: {
    http_req_duration: ['p(95)<=400'],
    http_req_failed: ['rate<0.05'],
    checks: ['rate>0.95'],
    ecommerce_operation_duration: ['p(95)<=400'],
    ecommerce_operation_success: ['rate>0.95'],
  },
};

export function setup() {
  const senha = __ENV.ECOMMERCE_PASSWORD || 'K6test123!';
  const cadastro = cadastrarUsuario(senha);
  if (cadastro.status === 0) {
    throw new Error(
      'Sem conexão com a API. Inicie o servidor e confira BASE_URL (padrão: http://localhost:3000).',
    );
  }
  if (cadastro.status !== 201) {
    throw new Error(`Não foi possível cadastrar o usuário (HTTP ${cadastro.status}).`);
  }

  const email = cadastro.json('user.email');
  const response = realizarLogin(email, senha);
  const loginSucceeded = check(response, {
    'login de setup retorna HTTP 200': (res) => res.status === 200,
    'login de setup retorna token': (res) => Boolean(res.json('token')),
  });

  if (!loginSucceeded || !response.json('token')) {
    throw new Error(`Não foi possível autenticar no setup (HTTP ${response.status}).`);
  }

  return { token: response.json('token') };
}

export function executarFluxo(data) {
  const indice = (exec.vu.idInTest + exec.vu.iterationInScenario) % catalogCases.length;
  const dados = catalogCases[indice];

  cadastrarProduto(data.token, dados);
  listarProdutos(dados);

  if (loadModel === 'closed') {
    sleep(thinkTime);
  }
}

export function teardown() {
  console.log(`Teste finalizado no modelo "${loadModel}".`);
}
