import { Router } from 'express';
import { z } from 'zod';
import { accesoDenegado, noImplementado } from '../../shared/http/errores';
import { idDeRuta } from '../../shared/http/ids';
import { leerPaginacion } from '../../shared/http/paginacion';
import { empresaDelUsuario, requerirRol } from '../../shared/middleware/autenticacion';
import type { ContextoEmpleados } from './contexto';
import { ServicioGestionEmpleados } from './servicio-empleados';

// Cédula venezolana: V o E seguidas de 6 a 9 dígitos (se guarda en mayúsculas).
const esquemaCedula = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[VE]-\d{6,9}$/, 'Cédula con formato V-12345678 o E-12345678');
// Los montos viajan como string decimal con dos cifras para no perder el céntimo (RNF-08).
const esquemaSalario = z
  .string()
  .regex(/^\d{1,12}\.\d{2}$/, 'Salario con dos decimales, p. ej. "400.00"')
  .refine((v) => Number(v) > 0, 'El salario integral debe ser mayor que cero');
const esquemaFecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha con formato AAAA-MM-DD');
const esquemaNombre = z.string().trim().min(1).max(200);
const esquemaArea = z.string().trim().min(1).max(100);
const esquemaCargo = z.string().trim().min(1).max(100);

const esquemaEmpleadoNuevo = z.object({
  cedula: esquemaCedula,
  nombre: esquemaNombre,
  area: esquemaArea,
  cargo: esquemaCargo,
  salarioIntegral: esquemaSalario,
  fechaIngreso: esquemaFecha,
});

const esquemaEmpleadoCambios = z
  .object({
    nombre: esquemaNombre,
    area: esquemaArea,
    cargo: esquemaCargo,
    salarioIntegral: esquemaSalario,
    fechaIngreso: esquemaFecha,
  })
  .partial()
  .strict();

const esquemaFiltros = z.object({
  buscar: z.string().trim().min(1).max(100).optional(),
  area: z.string().trim().min(1).max(100).optional(),
  activo: z.enum(['true', 'false']).optional(),
});

/** CU-03 Gestión de empleados. Responsable: Miguel Goncalves. */
export function crearRutasEmpleados(ctx: ContextoEmpleados): Router {
  const r = Router();
  const empleados = new ServicioGestionEmpleados(ctx);
  const rrhh = requerirRol('ADMIN_RRHH');
  // El empleado solo consulta sus propios datos y saldo (RF-EML-04); se verifica más abajo.
  const rrhhOEmpleado = requerirRol('ADMIN_RRHH', 'EMPLEADO');

  r.get('/', rrhh, async (req, res) => {
    const empresaId = empresaDelUsuario(req.usuario!);
    const { buscar, area, activo } = esquemaFiltros.parse(req.query);
    res.json(
      await empleados.listar(empresaId, leerPaginacion(req.query), {
        buscar,
        area,
        activo: activo === undefined ? undefined : activo === 'true',
      }),
    );
  });

  r.post('/', rrhh, async (req, res) => {
    const empresaId = empresaDelUsuario(req.usuario!);
    const datos = esquemaEmpleadoNuevo.parse(req.body);
    res.status(201).json(await empleados.registrar(empresaId, datos));
  });

  // Importación CSV: Fase 2 (RF-EML-05).
  r.post('/importar', rrhh, noImplementado('CU-03 Empleados'));

  r.get('/:id', rrhhOEmpleado, async (req, res) => {
    const empresaId = empresaDelUsuario(req.usuario!);
    const id = idDeRuta(req);
    if (req.usuario!.rol === 'EMPLEADO' && req.usuario!.empleadoId !== id) {
      throw accesoDenegado();
    }
    res.json(await empleados.obtener(empresaId, id));
  });

  r.put('/:id', rrhh, async (req, res) => {
    const empresaId = empresaDelUsuario(req.usuario!);
    const id = idDeRuta(req);
    const cambios = esquemaEmpleadoCambios.parse(req.body);
    res.json(await empleados.modificar(empresaId, id, cambios));
  });

  r.delete('/:id', rrhh, async (req, res) => {
    const empresaId = empresaDelUsuario(req.usuario!);
    await empleados.desactivar(empresaId, idDeRuta(req));
    res.status(204).end();
  });

  // Saldo disponible por tipo (UC-03.3, RN-02/RN-03): se implementa en su propia historia.
  r.get('/:id/saldos', rrhhOEmpleado, noImplementado('CU-03 Empleados'));

  return r;
}
