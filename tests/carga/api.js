// Prueba de carga de la API con k6 (RNF-04 y RNF-05).
//
//   Humo (1 usuario, 30 s):      k6 run tests/carga/api.js
//   Carga (200 usuarios):        k6 run -e PERFIL=carga tests/carga/api.js
//   Contra otro servidor:        k6 run -e API_URL=http://servidor:3000/api tests/carga/api.js
//
// Antes de la prueba de carga, poblar la base: npm run datos:carga
// En el Sprint 0 solo existe /salud; cada módulo agrega aquí sus endpoints
// (listados paginados de solicitudes, empleados y notificaciones) cuando los implemente.
import http from 'k6/http';
import { check, sleep } from 'k6';

const API = __ENV.API_URL || 'http://localhost:3000/api';
const PERFIL = __ENV.PERFIL || 'humo';

const perfiles = {
  humo: { vus: 1, duration: '30s' },
  carga: {
    stages: [
      { duration: '1m', target: 200 },
      { duration: '3m', target: 200 },
      { duration: '30s', target: 0 },
    ],
  },
};

export const options = {
  ...perfiles[PERFIL],
  thresholds: {
    // RNF-04: el 95% de las respuestas en menos de 500 ms
    http_req_duration: ['p(95)<500'],
    // RNF-05: 200 usuarios simultáneos sin errores
    http_req_failed: ['rate==0'],
  },
};

export default function () {
  const res = http.get(`${API}/salud`);
  check(res, { 'salud responde 200': (r) => r.status === 200 });
  sleep(1);
}
