/**
 * Ayudantes de las pruebas de punta a punta: usuarios de demostración, ingreso y salida por la
 * pantalla, un cliente de la API con token y un empleado sin solicitudes para empezar en limpio.
 */
import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** Usuarios de los datos simulados (`npm run datos:demo`); todos con la misma clave. */
export const CLAVE = 'Alfa2026!';
export const USUARIOS = {
  rrhh: 'rrhh@industrias-demo.demo',
  tesoreria: 'tesoreria@industrias-demo.demo',
  finanzas: 'finanzas@industrias-demo.demo',
  rrhhPyme: 'rrhh@comercial-pyme-demo.demo',
  plataforma: 'admin@alfa.demo',
};

/** Inicia sesión por la pantalla de ingreso y espera la pantalla principal del rol. */
export async function ingresar(page: Page, correo: string) {
  await page.goto('/ingresar');
  await page.getByLabel('Correo').fill(correo);
  await page.getByLabel('Contraseña').fill(CLAVE);
  await page.locator('form button[type=submit]').click();
  await expect(page.getByRole('navigation', { name: 'Módulos' })).toBeVisible();
}

export async function salir(page: Page) {
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible();
}

/** Cliente de la API con el token de un usuario, para preparar y comprobar datos. */
export async function api(request: APIRequestContext, correo: string) {
  const base = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173';
  const login = await request.post(`${base}/api/auth/login`, {
    data: { email: correo, clave: CLAVE },
  });
  expect(login.ok(), `login de ${correo}`).toBe(true);
  const { token, usuario } = (await login.json()) as {
    token: string;
    usuario: { id: string; empresaId: string | null; empleadoId: string | null };
  };
  const cab = { Authorization: `Bearer ${token}` };
  return {
    usuario,
    get: async <T>(ruta: string) => {
      const r = await request.get(`${base}/api${ruta}`, { headers: cab });
      expect(r.ok(), `GET ${ruta} → ${r.status()}`).toBe(true);
      return (await r.json()) as T;
    },
    post: async <T>(ruta: string, data: unknown) => {
      const r = await request.post(`${base}/api${ruta}`, { headers: cab, data });
      expect(r.ok(), `POST ${ruta} → ${r.status()}`).toBe(true);
      return (await r.json()) as T;
    },
  };
}

interface Usuario {
  email: string;
  empleadoId: string | null;
  activo: boolean;
}

/**
 * Un empleado de la empresa grande con saldo disponible y sin solicitudes, para que la
 * prueba empiece en limpio aunque se repita.
 */
export async function empleadoLibre(
  request: APIRequestContext,
): Promise<{ correo: string; empleadoId: string }> {
  const rrhh = await api(request, USUARIOS.rrhh);
  const empresaId = rrhh.usuario.empresaId!;
  const usuarios = await rrhh.get<{ datos: Usuario[] }>(
    `/empresas/${empresaId}/usuarios?rol=EMPLEADO&tamanoPagina=100`,
  );
  for (const u of usuarios.datos) {
    if (!u.activo || !u.empleadoId) continue;
    const solicitudes = await rrhh.get<{ total: number }>(
      `/solicitudes?empleadoId=${u.empleadoId}&tamanoPagina=1`,
    );
    if (solicitudes.total > 0) continue;
    const saldos = await rrhh.get<{ montoDisponible: string }[]>(
      `/empleados/${u.empleadoId}/saldos`,
    );
    if (saldos.some((s) => Number(s.montoDisponible) >= 100)) {
      return { correo: u.email, empleadoId: u.empleadoId };
    }
  }
  throw new Error('No queda ningún empleado con saldo y sin solicitudes: regenera los datos demo');
}

/** Un PDF mínimo válido, como presupuesto. */
export const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);
