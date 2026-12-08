import http from 'k6/http';
import { check } from 'k6';
import exec from 'k6/execution';
import {
  operationDuration,
  operationFailures,
  operationRequests,
  operationSuccess,
} from './metrics.js';

const base_url = __ENV.BASE_URL || 'http://localhost:3000';

function registrarMetricas(resposta, endpoint, statusEsperado) {
  const sucesso = resposta.status === statusEsperado;

  operationDuration.add(resposta.timings.duration, { endpoint });
  operationRequests.add(1, { endpoint });
  operationSuccess.add(sucesso, { endpoint });

  if (!sucesso) {
    operationFailures.add(1, { endpoint });
  }

  check(resposta, {
    [`${endpoint} - status deve ser ${statusEsperado}`]:
      (res) => res.status === statusEsperado,
  });
}

export function listarProdutos(dados) {
  const url = `${base_url}/products?category=${encodeURIComponent(dados.category)}`
    + `&minPrice=${dados.minPrice}&maxPrice=${dados.maxPrice}&page=1&limit=10`;
  const resposta = http.get(url, { tags: { endpoint: 'products' } });

  registrarMetricas(resposta, 'products', 200);
  return resposta;
}

export function cadastrarProduto(token, dados) {
  const nomeUnico = `Produto K6 ${Date.now()}-${exec.vu.idInTest}-`
    + `${exec.vu.iterationInScenario}-${Math.floor(Math.random() * 1000000)}`;
  const resposta = http.post(
    `${base_url}/products`,
    JSON.stringify({
      name: nomeUnico,
      description: 'Produto criado durante o teste de performance',
      categoryId: dados.categoryId,
      price: 99.99,
      stock: 100,
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      tags: { endpoint: 'create_product' },
    },
  );

  registrarMetricas(resposta, 'create_product', 201);
  return resposta;
}

export function cadastrarUsuario(senha = 'K6test123!') {
  const emailUnico = `k6-${Date.now()}-${Math.floor(Math.random() * 1000000000)}`
    + '@loadtest.local';
  const resposta = http.post(
    `${base_url}/auth/register`,
    JSON.stringify({
      name: `Usuario ${emailUnico}`,
      email: emailUnico,
      password: senha,
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'register_user' },
    },
  );

  registrarMetricas(resposta, 'register_user', 201);
  return resposta;
}
