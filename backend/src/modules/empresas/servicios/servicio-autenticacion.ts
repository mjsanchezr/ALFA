/**
 * Capa de servicios (reglas de negocio) de la autenticación: inicio de sesión, recuperación y
 * restablecimiento de clave, y revocación del JWT. Lo usan las rutas de `/auth` y `app.ts`.
 *
 * Diagramas: componentes (33), empresas/servicios (src > modules > empresas); clases (21), cajas
 *   Sesion, «type» FilaCredenciales, «utility» servicio-autenticacion, «control»
 *   ServicioAutenticacion.
 */
import type { Usuario } from '@alfa/shared';
import { ErrorHttp, noAutenticado } from '../../../shared/http/errores';
import { firmarToken } from '../../../shared/middleware/autenticacion';
import { registrarAuditoria } from '../datos/auditoria';
import {
  firmarTokenRestablecer,
  hashearClave,
  MINUTOS_ENLACE_CUENTA_NUEVA,
  MINUTOS_ENLACE_RECUPERAR,
  tokenRestablecerValido,
  usuarioDelToken,
  verificarClave,
} from '../dominio/claves';
import { enTransaccion, type Consultor } from '../../../shared/db/transaccion';
import type { ContextoEmpresas } from '../contexto';
import { enviarEnSegundoPlano } from './correo';
import { aUsuario, COLUMNAS_USUARIO, type FilaUsuario } from '../datos/filas';

/**
 * Respuesta de un inicio de sesión correcto.
 *
 * Diagramas: clases (21), caja Sesion, fila «Datos de entrada y salida (DTO)», columna «Empresas y
 *   seguridad (CU-02)».
 */
export interface Sesion {
  token: string;
  /** Segundos de vigencia del token (RNF-01: 3600 o menos). */
  expiraEn: number;
  usuario: Usuario;
}

/**
 * Usuario con su hash de clave y el estado de su empresa (null para ADMIN_PLATAFORMA, que no tiene empresa).
 *
 * Diagramas: clases (21), caja «type» FilaCredenciales, fila «Alias de tipo», columna «Empresas y
 *   seguridad (CU-02)».
 */
type FilaCredenciales = FilaUsuario & { hash_clave: string; empresa_activa: boolean | null };

// Mensaje único para todos los fallos de login: no distingue entre correo inexistente y clave errónea.
const CREDENCIALES_INVALIDAS = 'Correo o contraseña incorrectos';

/**
 * Autenticación y recuperación de clave (RF-EMR-04, RNF-01).
 *
 * Diagramas: clases (21), caja «control» ServicioAutenticacion, fila «Servicios», columna «Empresas
 *   y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules > empresas).
 */
export class ServicioAutenticacion {
  /**
   * Recibe el contexto del módulo de empresas: base de datos, configuración, servicios de los otros
   * módulos y envío de correo.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/empresas/rutas/rutas-empresas.ts:164 (crearRutasAuthPublicas)
   *   Antes:   backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:157 (constructor)
   *   Antes:   backend/src/modules/empresas/servicios/servicio-usuarios.ts:84 (constructor)
   * Diagramas: clases (21), caja «control» ServicioAutenticacion, fila «Servicios», columna
   *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
   *   empresas).
   */
  constructor(private readonly ctx: ContextoEmpresas) {}

  /**
   * Busca el usuario por correo (sin distinguir mayúsculas) junto con el estado de su empresa.
   *
   * Secuencia: [ACC-01.06] recorrido «Iniciar sesión» (POST /api/auth/login), paso 6 de 10.
   *   Acceso (inicio de sesión y clave, común a todas las historias).
   *   Antes:   ACC-01.05 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:113 (iniciarSesion)
   *   Después: ACC-01.07 backend/src/modules/empresas/dominio/claves.ts:62 (verificarClave)
   *   También es [ACC-04.06] «Pedir el enlace para recuperar la clave».
   * Diagramas: clases (21), caja «control» ServicioAutenticacion, fila «Servicios», columna
   *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
   *   empresas).
   */
  private async buscarPorEmail(email: string): Promise<FilaCredenciales | null> {
    const { rows } = await this.ctx.db.query<FilaCredenciales>(
      `SELECT ${COLUMNAS_USUARIO}, u.hash_clave, e.activa AS empresa_activa
         FROM usuario u LEFT JOIN empresa e ON e.id = u.empresa_id
        WHERE lower(u.email) = lower($1)`,
      [email],
    );
    return rows[0] ?? null;
  }

  /**
   * Verifica correo y clave y emite el JWT. Ante cualquier fallo responde lo mismo
   * (401 sin decir si el correo existe) y tarda lo mismo, porque siempre compara con bcrypt.
   */
  // [FLUJO BÁSICO - LOGIN PASO FINAL EN BACKEND]
  // Viene desde `POST /api/auth/login` en `backend/src/modules/empresas/rutas/rutas-empresas.ts`.
  // 1. `buscarPorEmail` consulta en PostgreSQL (`usuario` LEFT JOIN `empresa`).
  // 2. `verificarClave` valida el hash con bcrypt (`dominio/claves.ts`).
  // 3. `firmarToken` genera el JWT con `{ id, rol, empresaId, empleadoId }` (`shared/middleware/autenticacion.ts`).
  // 4. `registrarAuditoria` inserta la acción `LOGIN` en `registro_auditoria` (`datos/auditoria.ts`).
  // 5. REGRESA `{ token, expiraEn, usuario }` -> `frontend/src/modules/empresas/api.ts` (lo guarda en sessionStorage)
  //    -> `Ingresar.tsx` redirige a `/` -> `App.tsx` abre la interfaz inicial del rol.
  // Secuencia: [ACC-01.05] recorrido «Iniciar sesión» (POST /api/auth/login), paso 5 de 10.
  //   Acceso (inicio de sesión y clave, común a todas las historias).
  //   Antes:   ACC-01.04 backend/src/modules/empresas/rutas/rutas-empresas.ts:178 (ruta POST /api/auth/login)
  //   Después: ACC-01.06 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:84 (buscarPorEmail)
  // Diagramas: clases (21), caja «control» ServicioAutenticacion, fila «Servicios», columna
  //   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
  //   empresas).
  async iniciarSesion(email: string, clave: string): Promise<Sesion> {
    const fila = await this.buscarPorEmail(email);
    const claveCorrecta = await verificarClave(clave, fila?.hash_clave ?? null);
    // Habilitado: usuario activo y empresa no desactivada (`null` = sin empresa, vale para la plataforma).
    const habilitado = !!fila && fila.activo && fila.empresa_activa !== false;

    if (!fila || !claveCorrecta || !habilitado) {
      // Solo se audita el intento fallido de una cuenta real; el motivo queda en el detalle.
      if (fila) {
        await registrarAuditoria(this.ctx.db, {
          empresaId: fila.empresa_id,
          usuarioId: fila.id,
          accion: 'LOGIN_FALLIDO',
          entidad: 'usuario',
          entidadId: fila.id,
          detalle: { motivo: claveCorrecta ? 'CUENTA_INACTIVA' : 'CLAVE_INCORRECTA' },
        });
      }
      throw noAutenticado(CREDENCIALES_INVALIDAS);
    }

    // Credenciales correctas: se emite el JWT con rol y empresa y se audita el acceso.
    const usuario = aUsuario(fila);
    const minutos = this.ctx.env.JWT_EXPIRA_MINUTOS;
    const token = firmarToken(
      {
        id: usuario.id,
        rol: usuario.rol,
        empresaId: usuario.empresaId,
        empleadoId: usuario.empleadoId,
      },
      this.ctx.env.JWT_SECRET,
      minutos,
    );
    await registrarAuditoria(this.ctx.db, {
      empresaId: usuario.empresaId,
      usuarioId: usuario.id,
      accion: 'LOGIN',
      entidad: 'usuario',
      entidadId: usuario.id,
    });
    return { token, expiraEn: minutos * 60, usuario };
  }

  /**
   * Siempre termina bien: si el correo no existe o está inactivo, simplemente no se envía nada.
   *
   * Secuencia: [ACC-04.05] recorrido «Pedir el enlace para recuperar la clave» (POST
   *   /api/auth/recuperar-clave), paso 5 de 10.
   *   Acceso (inicio de sesión y clave, común a todas las historias).
   *   Antes:   ACC-04.04 backend/src/modules/empresas/rutas/rutas-empresas.ts:193 (ruta POST /api/auth/recuperar-clave)
   *   Después: ACC-04.06 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:84 (buscarPorEmail)
   * Diagramas: clases (21), caja «control» ServicioAutenticacion, fila «Servicios», columna
   *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
   *   empresas).
   */
  async recuperarClave(email: string): Promise<void> {
    const fila = await this.buscarPorEmail(email);
    // Misma respuesta exista o no la cuenta: no se revela si el correo está registrado.
    if (!fila || !fila.activo || fila.empresa_activa === false) return;

    await registrarAuditoria(this.ctx.db, {
      empresaId: fila.empresa_id,
      usuarioId: fila.id,
      accion: 'RECUPERAR_CLAVE',
      entidad: 'usuario',
      entidadId: fila.id,
    });
    // El token se firma con el hash actual de la clave: al cambiarla, el enlace deja de servir.
    const token = firmarTokenRestablecer(
      fila.id,
      fila.hash_clave,
      this.ctx.env.JWT_SECRET,
      MINUTOS_ENLACE_RECUPERAR,
    );
    // El correo no bloquea la respuesta: el endpoint termina aunque el envío tarde o falle.
    enviarEnSegundoPlano(this.ctx.correo, {
      para: fila.email,
      asunto: 'ALFA — Recupera tu contraseña',
      cuerpo: [
        'Recibimos una solicitud para cambiar la contraseña de tu cuenta de ALFA.',
        '',
        `Para definir una nueva, entra en este enlace (vence en ${MINUTOS_ENLACE_RECUPERAR} minutos):`,
        this.enlace(token),
        '',
        'Si no fuiste tú, ignora este correo: tu contraseña no cambia.',
      ].join('\n'),
    });
  }

  /**
   * Envía a una cuenta recién creada el enlace para definir su clave.
   *
   * Secuencia: [EMR-01.13] recorrido «Registrar la empresa» (POST /api/empresas), paso 13 de 16.
   *   Historia Registrar empresa (Gestión de empresas, primer Sprint). Diagrama de secuencia 11,
   *     mensaje 17.
   *   Antes:   EMR-01.12 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
   *   Después: EMR-01.14 backend/src/modules/empresas/dominio/claves.ts:88 (firmarTokenRestablecer)
   *   También es [USU-02.20] «Crear un usuario de la empresa».
   * Diagramas: clases (21), caja «control» ServicioAutenticacion, fila «Servicios», columna
   *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
   *   empresas).
   */
  enviarEnlaceCuentaNueva(usuarioId: string, email: string, hashActual: string): void {
    const token = firmarTokenRestablecer(
      usuarioId,
      hashActual,
      this.ctx.env.JWT_SECRET,
      MINUTOS_ENLACE_CUENTA_NUEVA,
    );
    enviarEnSegundoPlano(this.ctx.correo, {
      para: email,
      asunto: 'ALFA — Activa tu cuenta',
      cuerpo: [
        'Se creó una cuenta de ALFA para ti.',
        '',
        `Define tu contraseña en este enlace (vence en ${MINUTOS_ENLACE_CUENTA_NUEVA / 60} horas):`,
        this.enlace(token),
        '',
        'Si pasado ese plazo no la definiste, usa "¿Olvidaste tu contraseña?" en la pantalla de ingreso.',
      ].join('\n'),
    });
  }

  /**
   * Cambia la clave con el token del correo. El token deja de servir en cuanto se usa.
   *
   * Secuencia: [ACC-05.05] recorrido «Cambiar la clave con el enlace» (POST
   *   /api/auth/restablecer-clave), paso 5 de 10.
   *   Acceso (inicio de sesión y clave, común a todas las historias).
   *   Antes:   ACC-05.04 backend/src/modules/empresas/rutas/rutas-empresas.ts:207 (ruta POST /api/auth/restablecer-clave)
   *   Después: ACC-05.06 backend/src/modules/empresas/dominio/claves.ts:111 (usuarioDelToken)
   * Diagramas: clases (21), caja «control» ServicioAutenticacion, fila «Servicios», columna
   *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
   *   empresas).
   */
  async restablecerClave(token: string, clave: string): Promise<void> {
    const invalido = new ErrorHttp(
      400,
      'TOKEN_INVALIDO',
      'El enlace no es válido o ya venció. Solicita uno nuevo.',
    );
    const usuarioId = usuarioDelToken(token);
    if (!usuarioId) throw invalido;

    // El hash se calcula antes de abrir la transacción para no mantener la fila bloqueada durante bcrypt.
    const nuevoHash = await hashearClave(clave);
    await enTransaccion(this.ctx.db, async (c) => {
      // FOR UPDATE bloquea la fila: dos usos simultáneos del mismo enlace no pueden cambiar la clave a la vez.
      const { rows } = await c.query<{ hash_clave: string; empresa_id: string | null }>(
        `SELECT hash_clave, empresa_id FROM usuario
          WHERE id::text = $1 AND activo
          FOR UPDATE`,
        [usuarioId],
      );
      const fila = rows[0];
      // La firma se verifica con el hash vigente: si la clave ya cambió, el token es inválido.
      if (!fila || !tokenRestablecerValido(token, fila.hash_clave, this.ctx.env.JWT_SECRET)) {
        throw invalido;
      }
      await c.query(`UPDATE usuario SET hash_clave = $2 WHERE id = $1`, [usuarioId, nuevoHash]);
      await registrarAuditoria(c, {
        empresaId: fila.empresa_id,
        usuarioId,
        accion: 'RESTABLECER_CLAVE',
        entidad: 'usuario',
        entidadId: usuarioId,
      });
    });
  }

  /**
   * Enlace del frontend para definir la clave; el token se codifica para ir seguro en la URL.
   *
   * Secuencia: [EMR-01.15] recorrido «Registrar la empresa» (POST /api/empresas), paso 15 de 16.
   *   Historia Registrar empresa (Gestión de empresas, primer Sprint).
   *   Antes:   EMR-01.14 backend/src/modules/empresas/dominio/claves.ts:88 (firmarTokenRestablecer)
   *   Después: EMR-01.16 backend/src/modules/empresas/servicios/correo.ts:66 (enviarEnSegundoPlano)
   *   También es [USU-02.22] «Crear un usuario de la empresa»; [ACC-04.09] «Pedir el enlace para
   *     recuperar la clave».
   * Diagramas: clases (21), caja «control» ServicioAutenticacion, fila «Servicios», columna
   *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
   *   empresas).
   */
  private enlace(token: string): string {
    return `${this.ctx.env.CORS_ORIGEN}/restablecer-clave?token=${encodeURIComponent(token)}`;
  }
}

// Formato UUID: evita que PostgreSQL falle al comparar un id mal formado con una columna uuid.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Revocación del JWT: el usuario del token sigue activo y su empresa también
 * (ADMIN_PLATAFORMA no tiene empresa). Una consulta por clave primaria en cada petición.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 * Diagramas: clases (21), caja «utility» servicio-autenticacion, fila «Funciones de apoyo», columna
 *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
 *   empresas).
 */
export async function usuarioHabilitado(db: Consultor, usuarioId: string): Promise<boolean> {
  if (!UUID.test(usuarioId)) return false;
  // Una sola fila indica que el usuario existe, está activo y su empresa (si tiene) también.
  const { rowCount } = await db.query(
    `SELECT 1 FROM usuario u LEFT JOIN empresa e ON e.id = u.empresa_id
      WHERE u.id = $1 AND u.activo AND (u.empresa_id IS NULL OR e.activa)`,
    [usuarioId],
  );
  return rowCount === 1;
}
