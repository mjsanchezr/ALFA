import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ETIQUETA_ESTADO } from '@alfa/shared';
import { ErrorDeApi } from '../../api/cliente';
import { obtenerDashboard, type Dashboard } from '../../api/reportes';
import { formatoMonto } from '../solicitudes/formato';
import { useSesion } from '../empresas/useSesion';
import '../empresas/empresas.css';
import '../solicitudes/solicitudes.css';
import './dashboard.css';

/** El dashboard es para RRHH y Finanzas (matriz de impacto, sección 7.1). */
const ROLES_DASHBOARD: readonly string[] = ['ADMIN_RRHH', 'FINANZAS'];

/** CU-04 RF-REP-01: conteos y montos de solicitudes por estado y por tipo. */
export function DashboardReportes() {
  const usuario = useSesion();
  const [datos, setDatos] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const puedeVer = usuario ? ROLES_DASHBOARD.includes(usuario.rol) : false;

  useEffect(() => {
    if (!puedeVer) return;
    let activo = true;
    obtenerDashboard()
      .then((d) => {
        if (activo) {
          setDatos(d);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (activo) setError(err instanceof ErrorDeApi ? err.message : 'No se pudo cargar');
      });
    return () => {
      activo = false;
    };
  }, [puedeVer]);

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
        <p>El dashboard es para RRHH y Finanzas: esta sección no aplica a tu rol.</p>
      </section>
    );
  }

  const totalSolicitudes = datos ? datos.porEstado.reduce((n, e) => n + e.cantidad, 0) : 0;

  return (
    <section className="modulo">
      <div className="encabezado-modulo">
        <div>
          <span className="etiqueta">CU-04</span>
          <h1>Dashboard de solicitudes</h1>
        </div>
        {datos && (
          <span className="dashboard-total" aria-label={`${totalSolicitudes} solicitudes`}>
            {totalSolicitudes} solicitudes
          </span>
        )}
      </div>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}

      {datos && (
        <div className="dashboard-tablas">
          <section aria-labelledby="dash-estado">
            <h2 id="dash-estado">Por estado</h2>
            {datos.porEstado.length === 0 ? (
              <p>Sin solicitudes todavía.</p>
            ) : (
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Estado</th>
                    <th>Cantidad</th>
                    <th>Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.porEstado.map((e) => (
                    <tr key={e.estado}>
                      <td>{ETIQUETA_ESTADO[e.estado] ?? e.estado}</td>
                      <td>{e.cantidad}</td>
                      <td className="monto">{formatoMonto(e.monto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section aria-labelledby="dash-tipo">
            <h2 id="dash-tipo">Por tipo</h2>
            {datos.porTipo.length === 0 ? (
              <p>Sin solicitudes todavía.</p>
            ) : (
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th>Cantidad</th>
                    <th>Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.porTipo.map((t) => (
                    <tr key={t.codigo}>
                      <td>{t.codigo}</td>
                      <td>{t.cantidad}</td>
                      <td className="monto">{formatoMonto(t.monto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
