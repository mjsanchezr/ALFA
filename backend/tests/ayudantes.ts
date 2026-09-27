import type { Rol } from '@alfa/shared';
import { cargarEnv } from '../src/config/env';
import { crearApp } from '../src/app';
import { firmarToken } from '../src/shared/middleware/autenticacion';
import { IDS } from '../src/shared/mocks/datos-fijos';

export const env = cargarEnv();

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
