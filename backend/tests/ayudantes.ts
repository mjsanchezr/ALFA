/**
 * Ayudantes mínimos de las pruebas de la API con servicios simulados (mocks): configuración
 * de entorno, app lista y tokens de cada rol.
 *
 * Qué prueba: shared/src/index.ts, backend/src/config/env.ts, backend/src/app.ts,
 *   backend/src/shared/middleware/autenticacion.ts, backend/src/shared/mocks/datos-fijos.ts.
 */
import type { Rol } from '@alfa/shared';
import { cargarEnv } from '../src/config/env';
import { crearApp } from '../src/app';
import { firmarToken } from '../src/shared/middleware/autenticacion';
import { IDS } from '../src/shared/mocks/datos-fijos';

/** Configuración de pruebas, leída con la misma función que usa la aplicación. */
export const env = cargarEnv();

/** App Express con las dependencias por defecto (servicios simulados), sin base de datos. */
export function appDePrueba() {
  return crearApp(env);
}

/** Token válido para un rol. Por defecto, de la empresa grande de los mocks. */
export function tokenPara(rol: Rol, empresaId: string | null = IDS.empresaGrande): string {
  return firmarToken(
    {
      id: IDS.usuarioRrhhGrande,
      rol,
      empresaId: rol === 'ADMIN_PLATAFORMA' ? null : empresaId,
      empleadoId: rol === 'EMPLEADO' ? IDS.empleadoSinAnticipos : null,
    },
    env.JWT_SECRET,
    env.JWT_EXPIRA_MINUTOS,
  );
}
