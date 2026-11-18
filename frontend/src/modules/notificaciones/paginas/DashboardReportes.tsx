// Ruta /reportes: dashboard de solicitudes por estado y por tipo. Solo ADMIN_RRHH y FINANZAS (Gerencia en una pyme).
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ESTADOS_SOLICITUD, type CodigoTipoAnticipo, type EstadoSolicitud } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { obtenerDashboard, puedeVerDashboard, type Dashboard } from '../api';
import { useSesion } from '../../empresas/useSesion';
import { etiquetaEstado, formatoMonto } from '../../solicitudes/formato';
import '../../empresas/empresas.css';
import '../../solicitudes/solicitudes.css';
import '../dashboard.css';
import { useLatido } from '../../../shared/hooks/useLatido';

/** Nombre visible de cada tipo de anticipo: el servidor solo entrega el código. */
const ETIQUETA_TIPO: Record<CodigoTipoAnticipo, string> = {
  PRESTACIONES: 'Prestaciones sociales',
  JORNADA_EXTENDIDA: 'Reembolso por jornada extendida',
  VIATICOS: 'Viáticos',
};

/** Si llega un código desconocido se muestra tal cual en lugar de dejar la celda vacía. */
const etiquetaTipo = (codigo: CodigoTipoAnticipo) => ETIQUETA_TIPO[codigo] ?? codigo;

/** Resultado de la última consulta; `usuarioId` dice de quién es (si la sesión cambia, se vuelve a pedir). */
interface Respuesta {
  usuarioId: string;
  datos?: Dashboard;
  error?: string;
}

/** Dashboard de solicitudes por estado y tipo para RRHH y Finanzas (CU-04, RF-REP-01). */
export function DashboardReportes() {
  const usuario = useSesion();
  // Se usa el id (un texto) y no el objeto usuario como dependencia del efecto, para no repetir la consulta sin necesidad.
  const usuarioId = usuario?.id;
  // Los demás roles ven un aviso en lugar de las tablas; la API también les negaría el acceso.
  const puedeVer = !!usuario && puedeVerDashboard(usuario.rol);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const latido = useLatido();

  // Pide el dashboard al entrar y cada vez que cambia el latido. "activo" descarta respuestas de consultas ya reemplazadas.
  useEffect(() => {
    if (!puedeVer || !usuarioId) return;
    let activo = true;
    obtenerDashboard()
      .then((datos) => {
        if (activo) setRespuesta({ usuarioId, datos });
      })
      .catch((err: unknown) => {
        if (!activo) return;
        const error = err instanceof ErrorDeApi ? err.message : 'No se pudo cargar el dashboard';
        setRespuesta({ usuarioId, error });
      });
    return () => {
      activo = false;
    };
  }, [puedeVer, usuarioId, latido]);

  // Tres casos antes de dibujar: sin sesión, rol sin acceso, o con acceso.
  if (!usuario) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-04</span>
        <h1>Dashboard de solicitudes</h1>
        <p>
          <Link to="/ingresar">Inicia sesión</Link> para ver el dashboard.
        </p>
      </section>
    );
  }
  if (!puedeVer) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-04</span>
        <h1>Dashboard de solicitudes</h1>
        <p>
          El dashboard es para el Administrador de RRHH y para Finanzas (Gerencia en una pyme): esta
          sección no aplica a tu rol.
        </p>
      </section>
    );
  }

  // Una respuesta guardada de otro usuario (si se cambió de sesión) se ignora hasta que llegue la nueva.
  const actual = respuesta?.usuarioId === usuario.id ? respuesta : null;
  const datos = actual?.datos;
  const error = actual?.error;

  // Siempre los ocho estados, en el orden de la máquina de estados; los que el servidor no trae van en cero.
  const porEstado = ESTADOS_SOLICITUD.map((estado) => {
    const fila = datos?.porEstado.find((f) => f.estado === estado);
    return { estado, cantidad: fila?.cantidad ?? 0, monto: fila?.monto ?? '0.00' };
  });
  // Las cantidades son enteros; los montos no se suman aquí (exactitud al céntimo, RNF-08).
  const total = porEstado.reduce((suma, f) => suma + f.cantidad, 0);
  // Suma las cantidades de los estados indicados; sirve para las cifras de resumen.
  const cantidadEn = (...estados: EstadoSolicitud[]) =>
    porEstado.filter((f) => estados.includes(f.estado)).reduce((suma, f) => suma + f.cantidad, 0);
  const pagadas = porEstado.find((f) => f.estado === 'PAGADA');

  return (
    <section className="modulo dashboard">
      <div className="encabezado-modulo">
        <div>
          <span className="etiqueta">CU-04</span>
          <h1>Dashboard de solicitudes</h1>
        </div>
        {datos && (
          <p className="dashboard-total">
            Total: {total} {total === 1 ? 'solicitud' : 'solicitudes'}
          </p>
        )}
      </div>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}
      {/* Mientras no hay respuesta vigente se muestra el mensaje de carga. */}
      {!actual && <p role="status">Cargando el dashboard…</p>}

      {datos && (
        <>
          {/* Lo que más se consulta, de un vistazo; el detalle sigue en las tablas. */}
          <dl className="cifras" aria-label="Resumen">
            <div className="cifra">
              <dt>Por revisar</dt>
              <dd>{cantidadEn('ENVIADA', 'EN_REVISION')}</dd>
            </div>
            <div className="cifra">
              <dt>Por pagar</dt>
              <dd>{cantidadEn('APROBADA', 'PAGO_INSTRUIDO')}</dd>
            </div>
            <div className="cifra">
              <dt>Pagadas</dt>
              <dd>{pagadas?.cantidad ?? 0}</dd>
            </div>
            <div className="cifra">
              <dt>Monto pagado</dt>
              <dd className="monto">{formatoMonto(pagadas?.monto ?? '0.00')}</dd>
            </div>
          </dl>

          <div className="dashboard-bloques">
            <section className="dashboard-bloque">
              <h2 id="dashboard-por-estado">Por estado</h2>
              <div className="tabla-contenedor">
                <table className="tabla dashboard-tabla" aria-labelledby="dashboard-por-estado">
                  <thead>
                    <tr>
                      <th scope="col">Estado</th>
                      <th scope="col" className="dashboard-numero">
                        Cantidad
                      </th>
                      <th scope="col" className="dashboard-numero">
                        Monto
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {porEstado.map((f) => (
                      <tr
                        key={f.estado}
                        className={f.cantidad === 0 ? 'dashboard-vacia' : undefined}
                      >
                        <th scope="row">
                          <span className={`estado estado-${f.estado}`}>
                            {etiquetaEstado(f.estado)}
                          </span>
                        </th>
                        <td className="dashboard-numero">{f.cantidad}</td>
                        <td className="dashboard-numero monto">{formatoMonto(f.monto)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="dashboard-bloque">
              <h2 id="dashboard-por-tipo">Por tipo</h2>
              {datos.porTipo.length === 0 ? (
                <p>Todavía no hay solicitudes para mostrar por tipo de anticipo.</p>
              ) : (
                <div className="tabla-contenedor">
                  <table className="tabla dashboard-tabla" aria-labelledby="dashboard-por-tipo">
                    <thead>
                      <tr>
                        <th scope="col">Tipo de anticipo</th>
                        <th scope="col" className="dashboard-numero">
                          Cantidad
                        </th>
                        <th scope="col" className="dashboard-numero">
                          Monto
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {datos.porTipo.map((f) => (
                        <tr key={f.codigo}>
                          <th scope="row">{etiquetaTipo(f.codigo)}</th>
                          <td className="dashboard-numero">{f.cantidad}</td>
                          <td className="dashboard-numero monto">{formatoMonto(f.monto)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <p className="dashboard-nota">
            Cada monto suma el monto aprobable de las solicitudes del grupo; si una solicitud aún no
            tiene monto aprobable, se suma el solicitado.
          </p>
        </>
      )}
    </section>
  );
}
