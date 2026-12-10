/**
 * Pruebas de punta a punta de lo que cada rol puede y no puede hacer en el navegador:
 * notificaciones de RRHH al personal, gestión de empleados y de empresas, y que cada empresa ve
 * solo lo suyo.
 */
import { expect, test } from '@playwright/test';
import { USUARIOS, api, empleadoLibre, ingresar, salir } from './ayudantes';

/**
 * Lo que cada rol puede y no puede hacer en el navegador (Brief v1.1: acceso por rol,
 * notificaciones de RRHH al personal, gestión de empleados y de empresas).
 */

test('RRHH envía una notificación a todo el personal, la corrige y el trabajador la lee', async ({
  page,
  request,
}) => {
  const { correo } = await empleadoLibre(request);
  const titulo = `Pago de utilidades ${Date.now()}`;

  await ingresar(page, USUARIOS.rrhh);
  await page.getByRole('link', { name: 'Notificaciones' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Notificaciones al personal' }),
  ).toBeVisible();
  await page.getByLabel('Título').fill(titulo);
  await page.getByLabel('Mensaje').fill('El 15 de diciembre se pagan las utilidades.');
  await page.getByRole('button', { name: 'Enviar a todo el personal' }).click();
  await page
    .getByRole('alertdialog', { name: '¿Enviar esta notificación a todo el personal?' })
    .getByRole('button', { name: 'Sí, enviar' })
    .click();
  await expect(page.getByText(/Notificación enviada a \d+ personas?\./)).toBeVisible();
  await expect(page.getByText(titulo)).toBeVisible();
  await salir(page);

  await ingresar(page, correo);
  await page
    .getByRole('navigation', { name: 'Módulos' })
    .getByRole('link', { name: 'Avisos' })
    .click();
  const seccion = page.getByRole('region', { name: 'Notificaciones de RRHH' });
  await expect(seccion.getByText(titulo)).toBeVisible();
  await seccion
    .locator('li', { hasText: titulo })
    .getByRole('button', { name: 'Marcar como leída' })
    .click();
  await expect(
    seccion.locator('li', { hasText: titulo }).getByRole('button', { name: 'Marcar como leída' }),
  ).toHaveCount(0);
  await salir(page);

  await ingresar(page, USUARIOS.rrhh);
  await page.getByRole('link', { name: 'Notificaciones' }).click();
  const tarjeta = page.locator('li', { hasText: titulo });
  await expect(tarjeta.getByText(/Leída por 1 de \d+/)).toBeVisible();
  await tarjeta.getByRole('button', { name: `Modificar ${titulo}` }).click();
  // Al editar, la tarjeta se vuelve formulario (el título queda en un campo, ya no como texto).
  const lista = page.getByRole('list', { name: 'Notificaciones enviadas' });
  await lista.getByLabel('Mensaje').fill('Se pagan el 16 de diciembre.');
  await lista.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(
    page.getByText('Notificación corregida. El personal ve la versión nueva.'),
  ).toBeVisible();
  await expect(page.locator('li', { hasText: titulo }).getByText('(editada)')).toBeVisible();

  await page
    .locator('li', { hasText: titulo })
    .getByRole('button', { name: `Eliminar ${titulo}` })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, eliminar' }).click();
  await expect(page.getByText(`Notificación eliminada: ${titulo}.`)).toBeVisible();
  await expect(page.locator('li', { hasText: titulo })).toHaveCount(0);
});

test('RRHH solo consulta su empresa; el administrador de la plataforma la modifica', async ({
  page,
}) => {
  await ingresar(page, USUARIOS.rrhh);
  await page.getByRole('link', { name: 'Mi empresa' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Tipos de anticipo' })).toBeVisible();
  await expect(page.getByText(/los configura el administrador de la plataforma/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar configuración' })).toHaveCount(0);
  await salir(page);

  await ingresar(page, USUARIOS.plataforma);
  await expect(page.getByRole('heading', { level: 1, name: 'Empresas cliente' })).toBeVisible();
  // El administrador no ve solicitudes, empleados ni avisos: solo empresas.
  const menu = page.getByRole('navigation', { name: 'Módulos' });
  await expect(menu.getByRole('link')).toHaveCount(1);
  await page
    .getByRole('button', { name: /^Ver y modificar / })
    .first()
    .click();
  await expect(page.getByLabel('Nombre de la empresa')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar configuración' })).toBeVisible();
  // Dar de baja exige escribir el nombre: sin escribirlo, el botón sigue deshabilitado.
  await page.getByRole('button', { name: 'Desactivar' }).first().click();
  await expect(page.getByRole('button', { name: 'Sí, dar de baja' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await salir(page);
});

test('al desactivar a un empleado con una solicitud en curso, RRHH recibe el aviso', async ({
  page,
  request,
}) => {
  // Se crea y envía una solicitud por la API para que el empleado tenga una en revisión.
  const { correo } = await empleadoLibre(request);
  const empleado = await api(request, correo);
  const tipos = await empleado.get<{ id: string; codigo: string }[]>(
    `/empresas/${empleado.usuario.empresaId}/tipos-anticipo`,
  );
  const tipo = tipos.find((t) => t.codigo === 'PRESTACIONES')!;
  const borrador = await empleado.post<{ id: string }>('/solicitudes', {
    tipoId: tipo.id,
    causal: 'EDUCACION',
    montoSolicitado: '50.00',
  });
  const base = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173';
  const login = await request.post(`${base}/api/auth/login`, {
    data: { email: correo, clave: 'Alfa2026!' },
  });
  const { token } = (await login.json()) as { token: string };
  const subida = await request.post(`${base}/api/solicitudes/${borrador.id}/soportes`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: {
      tipo: 'PRESUPUESTO',
      archivo: {
        name: 'presupuesto.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
      },
    },
  });
  expect(subida.ok()).toBe(true);
  await empleado.post(`/solicitudes/${borrador.id}/enviar`, {});
  const nombre = (
    await empleado.get<{ nombre: string }>(`/empleados/${empleado.usuario.empleadoId}`)
  ).nombre;

  await ingresar(page, USUARIOS.rrhh);
  await page.getByRole('link', { name: 'Empleados' }).click();
  await page.getByLabel('Buscar por cédula o nombre').fill(nombre);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('button', { name: `Desactivar a ${nombre}` }).click();
  const confirmacion = page.getByRole('alertdialog', { name: `¿Desactivar a ${nombre}?` });
  await expect(confirmacion.getByText(/Tiene 1 solicitud en curso/)).toBeVisible();
  await confirmacion.getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmacion).toHaveCount(0);
  await salir(page);
});

test('cada empresa ve solo lo suyo', async ({ page }) => {
  await ingresar(page, USUARIOS.rrhhPyme);
  await expect(page.getByRole('heading', { level: 1, name: 'Bandeja de RRHH' })).toBeVisible();
  await page.getByRole('link', { name: 'Consultar solicitudes' }).click();
  await expect(page.getByText('E2E-PAGO-0001')).toHaveCount(0);
  await page.getByRole('link', { name: 'Mi empresa' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Comercial Pyme Demo C.A.' }),
  ).toBeVisible();
  await salir(page);
});
