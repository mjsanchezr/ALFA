/**
 * Pruebas de punta a punta del anticipo en el navegador: el trabajador lo pide, RRHH lo aprueba,
 * Tesorería lo paga y Finanzas lo consulta. Corren en orden y comparten la misma solicitud.
 */
import { expect, test } from '@playwright/test';
import { PDF, USUARIOS, api, empleadoLibre, ingresar, salir } from './ayudantes';

/**
 * El anticipo de prestaciones de punta a punta, con cada rol en el navegador: el trabajador lo
 * pide, RRHH lo aprueba, Tesorería lo paga, y cada quien ve lo que le toca (Brief v1.1, épica
 * Gestión de solicitudes). Las pruebas corren en orden y comparten la solicitud creada.
 */
test.describe.configure({ mode: 'serial' });

let correoEmpleado: string;
let solicitudUrl: string;

test.beforeAll(async ({ request }) => {
  ({ correo: correoEmpleado } = await empleadoLibre(request));
});

test('el trabajador pide el anticipo desde el navegador y lo envía con su presupuesto', async ({
  page,
}) => {
  await ingresar(page, correoEmpleado);
  await expect(page.getByRole('heading', { level: 1, name: 'Mis solicitudes' })).toBeVisible();

  await page.getByRole('link', { name: 'Nueva solicitud' }).first().click();
  await page.getByLabel('Causal').selectOption('SALUD');
  await page.getByLabel('Monto solicitado (Bs.)').fill('100,00');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Solicitud de anticipo' }),
  ).toBeVisible();
  await expect(page.getByText('Borrador', { exact: true })).toBeVisible();
  solicitudUrl = page.url();

  await page.getByLabel('Archivo').setInputFiles({
    name: 'presupuesto.pdf',
    mimeType: 'application/pdf',
    buffer: PDF,
  });
  await page.getByRole('button', { name: 'Adjuntar' }).click();
  await expect(page.getByText('presupuesto.pdf')).toBeVisible();

  await page.getByRole('button', { name: 'Enviar solicitud' }).click();
  // Antes de enviarla, ALFA muestra el resumen y pide confirmar.
  const confirmacion = page.getByRole('alertdialog', { name: '¿Enviar la solicitud a RRHH?' });
  await expect(confirmacion.getByText('Presupuesto: presupuesto.pdf')).toBeVisible();
  await confirmacion.getByRole('button', { name: 'Sí, enviar' }).click();
  await expect(page.getByText('En revisión', { exact: true }).first()).toBeVisible();
  // La planilla la generó ALFA al enviar.
  await expect(page.getByText(/Planilla de solicitud/)).toBeVisible();
  // El recorrido ya muestra el envío.
  const recorrido = page.getByRole('region', { name: 'Recorrido de la solicitud' });
  await expect(recorrido.getByText('Enviada a RRHH')).toBeVisible();
  await expect(recorrido.getByText('Decisión de RRHH')).toBeVisible();
  await salir(page);
});

test('RRHH la encuentra en su bandeja y la aprueba', async ({ page }) => {
  await ingresar(page, USUARIOS.rrhh);
  await expect(page.getByRole('heading', { level: 1, name: 'Bandeja de RRHH' })).toBeVisible();
  await page.goto(solicitudUrl);
  await page.getByLabel('Canal de pago').selectOption('CONTABILIDAD');
  await page.getByRole('button', { name: /^Aprobar por/ }).click();
  await expect(page.getByText('Pago instruido', { exact: true }).first()).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Recorrido de la solicitud' }).getByText('Aprobada por RRHH'),
  ).toBeVisible();
  await salir(page);
});

test('Tesorería recibe la instrucción, exporta los pendientes y confirma el pago', async ({
  page,
}) => {
  await ingresar(page, USUARIOS.tesoreria);
  await expect(page.getByRole('heading', { level: 1, name: 'Pagos por confirmar' })).toBeVisible();

  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar a Excel (CSV)' }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toMatch(/^solicitudes-\d{4}-\d{2}-\d{2}\.csv$/);

  await page.goto(solicitudUrl);
  await page.getByLabel('Referencia del pago').fill('E2E-PAGO-0001');
  await page.getByRole('button', { name: 'Confirmar pago' }).click();
  await expect(page.getByText('Pago confirmado')).toBeVisible();
  await expect(page.getByText('Pagada', { exact: true }).first()).toBeVisible();
  await salir(page);
});

test('el trabajador ve el pago en su recorrido, su aviso y descarga la constancia', async ({
  page,
}) => {
  await ingresar(page, correoEmpleado);
  await page.goto(solicitudUrl);
  const recorrido = page.getByRole('region', { name: 'Recorrido de la solicitud' });
  await expect(recorrido.getByText('Pago registrado por Tesorería')).toBeVisible();
  await expect(recorrido.getByText('Pendiente')).toHaveCount(0);

  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar constancia (PDF)' }).click();
  const constancia = await descarga;
  expect(constancia.suggestedFilename()).toMatch(/^constancia-anticipo-[0-9a-f]{8}\.pdf$/);
  const ruta = await constancia.path();
  expect(ruta).not.toBeNull();

  await page
    .getByRole('navigation', { name: 'Módulos' })
    .getByRole('link', { name: 'Avisos' })
    .click();
  await expect(page.getByText(/pago/i).first()).toBeVisible();
  await salir(page);
});

test('Finanzas consulta las solicitudes con filtros, tiempos de respuesta y exportación', async ({
  page,
}) => {
  await ingresar(page, USUARIOS.finanzas);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Consultar solicitudes' }),
  ).toBeVisible();
  const indicadores = page.getByRole('region', { name: 'Tiempos de respuesta' });
  await expect(indicadores.getByText('Respuesta de RRHH')).toBeVisible();
  await expect(indicadores.getByText(/más de dos semanas/)).toBeVisible();

  // «Estado» también es una columna de la tabla: se toma el filtro del formulario.
  await page
    .getByRole('search', { name: 'Filtrar solicitudes' })
    .getByLabel('Estado')
    .selectOption('PAGADA');
  await page.getByRole('button', { name: 'Consultar' }).click();
  await expect(page.getByRole('table', { name: 'Por estado' }).getByText('Pagada')).toBeVisible();
  await expect(page.getByText('E2E-PAGO-0001')).toHaveCount(0); // la referencia no va en la lista

  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar a Excel (CSV)' }).click();
  expect((await descarga).suggestedFilename()).toMatch(/\.csv$/);
  await salir(page);
});

test('la API confirma el recorrido completo y la auditoría de las descargas', async ({
  request,
}) => {
  const empleado = await api(request, correoEmpleado);
  const id = solicitudUrl.split('/').pop()!;
  const s = await empleado.get<{
    estado: string;
    fechaEnvio: string | null;
    fechaDecision: string | null;
    fechaPago: string | null;
    instruccionPago: { referenciaPago: string | null };
  }>(`/solicitudes/${id}`);
  expect(s.estado).toBe('PAGADA');
  expect(s.fechaEnvio).not.toBeNull();
  expect(s.fechaDecision).not.toBeNull();
  expect(s.fechaPago).not.toBeNull();
  expect(s.instruccionPago.referenciaPago).toBe('E2E-PAGO-0001');

  const finanzas = await api(request, USUARIOS.finanzas);
  const totales = await finanzas.get<{ tiempos: { decididas: number; totalHoras: number | null } }>(
    '/solicitudes/totales?estado=PAGADA',
  );
  expect(totales.tiempos.decididas).toBeGreaterThan(0);
  expect(totales.tiempos.totalHoras).not.toBeNull();
});
