import { useEffect, useState } from 'react';
import type { RespuestaDashboard } from '../../../../backend/src/modules/notificaciones/contrato';

interface Props {
  empresaId?: string;
}

export function DashboardReportes({ empresaId = 'EMP-01' }: Props) {
  const [datos, setDatos] = useState<RespuestaDashboard | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unmounted = false;
    setCargando(true);
    setError(null);

    fetch(`/api/reportes/dashboard?empresaId=${encodeURIComponent(empresaId)}`)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Error en la respuesta de la API (${res.status})`);
        }
        return res.json();
      })
      .then((data: RespuestaDashboard) => {
        if (!unmounted) {
          setDatos(data);
          setCargando(false);
        }
      })
      .catch((err) => {
        if (!unmounted) {
          // Si la API aún no está disponible en desarrollo, se carga el mock del contrato
          setDatos({
            porEstado: [
              { estado: 'EN_REVISION', cantidad: 3, montoTotal: 1500 },
              { estado: 'APROBADA', cantidad: 8, montoTotal: 4200 },
              { estado: 'RECHAZADA', cantidad: 1, montoTotal: 300 },
            ],
            porTipo: [
              { tipo: 'ANTICIPO_SUELDO', cantidad: 7, montoTotal: 3500 },
              { tipo: 'GASTO_MEDICO', cantidad: 4, montoTotal: 2200 },
              { tipo: 'EMERGENCIA', cantidad: 1, montoTotal: 300 },
            ],
          });
          setError(err instanceof Error ? err.message : 'Error al conectar con la API');
          setCargando(false);
        }
      });

    return () => {
      unmounted = true;
    };
  }, [empresaId]);

  const totalSolicitudes = datos?.porEstado.reduce((acc, curr) => acc + curr.cantidad, 0) ?? 0;
  const montoTotal = datos?.porEstado.reduce((acc, curr) => acc + curr.montoTotal, 0) ?? 0;

  if (cargando) {
    return (
      <div className="aviso" role="status" style={{ marginTop: '1rem' }}>
        Cargando métricas del dashboard de reportes...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Encabezado del módulo CU-04 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div>
          <span className="etiqueta">CU-04 • RRHH y Finanzas</span>
          <h1 style={{ margin: '0.4rem 0 0.2rem 0', fontSize: '1.75rem' }}>
            Dashboard de solicitudes
          </h1>
          <p style={{ margin: 0, color: 'var(--color-texto-suave)', fontSize: '0.95rem' }}>
            Métricas generales, conteos y montos acumulados por estado y tipo (RF-REP-01).
          </p>
        </div>
        {error && (
          <div className="estado-api estado-caida" role="status">
            <span className="punto" />
            <span style={{ fontSize: '0.85rem', color: 'var(--color-error)' }}>
              Datos locales ({error})
            </span>
          </div>
        )}
      </div>

      {/* Tarjetas de resumen global */}
      <ul className="tarjetas">
        <li className="tarjeta">
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              color: 'var(--color-texto-suave)',
              fontWeight: 600,
              letterSpacing: '0.03em',
            }}
          >
            TOTAL SOLICITUDES
          </p>
          <h3 style={{ fontSize: '2rem', margin: '0.2rem 0', color: 'var(--color-primario)' }}>
            {totalSolicitudes}
          </h3>
          <p style={{ fontSize: '0.8rem', margin: 0 }}>
            Empresa: <code>{empresaId}</code>
          </p>
        </li>

        <li className="tarjeta">
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              color: 'var(--color-texto-suave)',
              fontWeight: 600,
              letterSpacing: '0.03em',
            }}
          >
            MONTO TOTAL ACUMULADO
          </p>
          <h3 style={{ fontSize: '2rem', margin: '0.2rem 0', color: 'var(--color-ok)' }}>
            $
            {montoTotal.toLocaleString('es-ES', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </h3>
          <p style={{ fontSize: '0.8rem', margin: 0 }}>Suma acumulada de adelantos</p>
        </li>

        <li className="tarjeta">
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              color: 'var(--color-texto-suave)',
              fontWeight: 600,
              letterSpacing: '0.03em',
            }}
          >
            CATEGORÍAS DE ANTICIPO
          </p>
          <h3 style={{ fontSize: '2rem', margin: '0.2rem 0' }}>{datos?.porTipo.length ?? 0}</h3>
          <p style={{ fontSize: '0.8rem', margin: 0 }}>Tipos de adelanto registrados</p>
        </li>
      </ul>

      {/* Tablas / Listas de desglose */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
          gap: '1rem',
        }}
      >
        {/* Desglose por Estado */}
        <div className="tarjeta">
          <h3
            style={{
              marginTop: 0,
              marginBottom: '1rem',
              borderBottom: '1px solid var(--color-borde)',
              paddingBottom: '0.5rem',
            }}
          >
            Solicitudes por Estado
          </h3>
          {datos?.porEstado.length === 0 ? (
            <p style={{ color: 'var(--color-texto-suave)', fontSize: '0.9rem' }}>
              No hay datos registrados.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {datos?.porEstado.map((item) => (
                <div
                  key={item.estado}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.6rem 0.75rem',
                    background: 'var(--color-fondo)',
                    borderRadius: '6px',
                    border: '1px solid var(--color-borde)',
                  }}
                >
                  <div>
                    <span className="etiqueta" style={{ fontSize: '0.75rem' }}>
                      {item.estado}
                    </span>
                    <div
                      style={{
                        fontSize: '0.85rem',
                        color: 'var(--color-texto-suave)',
                        marginTop: '0.2rem',
                      }}
                    >
                      {item.cantidad} {item.cantidad === 1 ? 'solicitud' : 'solicitudes'}
                    </div>
                  </div>
                  <strong style={{ color: 'var(--color-ok)', fontSize: '0.95rem' }}>
                    ${item.montoTotal.toLocaleString('es-ES', { minimumFractionDigits: 2 })}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Desglose por Tipo */}
        <div className="tarjeta">
          <h3
            style={{
              marginTop: 0,
              marginBottom: '1rem',
              borderBottom: '1px solid var(--color-borde)',
              paddingBottom: '0.5rem',
            }}
          >
            Solicitudes por Tipo
          </h3>
          {datos?.porTipo.length === 0 ? (
            <p style={{ color: 'var(--color-texto-suave)', fontSize: '0.9rem' }}>
              No hay datos registrados.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {datos?.porTipo.map((item) => (
                <div
                  key={item.tipo}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.6rem 0.75rem',
                    background: 'var(--color-fondo)',
                    borderRadius: '6px',
                    border: '1px solid var(--color-borde)',
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{item.tipo}</span>
                    <div
                      style={{
                        fontSize: '0.85rem',
                        color: 'var(--color-texto-suave)',
                        marginTop: '0.2rem',
                      }}
                    >
                      {item.cantidad} {item.cantidad === 1 ? 'solicitud' : 'solicitudes'}
                    </div>
                  </div>
                  <strong style={{ color: 'var(--color-ok)', fontSize: '0.95rem' }}>
                    ${item.montoTotal.toLocaleString('es-ES', { minimumFractionDigits: 2 })}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
