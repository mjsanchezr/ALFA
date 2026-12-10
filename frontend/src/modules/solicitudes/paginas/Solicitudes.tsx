/**
 * Pantalla principal de solicitudes (CU-01). Cada rol ve su propio título y sus pestañas de estado:
 * el empleado su historial, RRHH su bandeja, Tesorería los pagos por confirmar y Finanzas el
 * resumen de la empresa. Consulta `GET /solicitudes` con el filtro de estado y la página.
 *
 * Diagramas: árbol de React (18), nodo Solicitudes.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { EstadoSolicitud, Paginado, Rol, SolicitudDeAnticipo } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { exportarSolicitudes, guardarArchivo, listarSolicitudes } from '../api';
import { useSesion } from '../../empresas/useSesion';
import { ListaSolicitudes } from './ListaSolicitudes';
import '../../empresas/empresas.css';
import '../solicitudes.css';
import { useLatido } from '../../../shared/hooks/useLatido';

/** Una pestaña de filtro; sin `estado` muestra todas las solicitudes. */
interface Pestana {
  etiqueta: string;
  estado?: EstadoSolicitud;
}

/** Qué ve cada rol al entrar a Solicitudes (matriz de impacto, sección 7.1). */
const VISTAS: Partial<Record<Rol, { titulo: string; pestanas: Pestana[] }>> = {
  EMPLEADO: {
    titulo: 'Mis solicitudes',
    pestanas: [{ etiqueta: 'Todas' }, { etiqueta: 'En revisión', estado: 'EN_REVISION' }],
  },
  ADMIN_RRHH: {
    titulo: 'Bandeja de RRHH',
    pestanas: [
      { etiqueta: 'Por revisar', estado: 'EN_REVISION' },
      { etiqueta: 'Pago instruido', estado: 'PAGO_INSTRUIDO' },
      { etiqueta: 'Todas' },
    ],
  },
  TESORERIA: {
    titulo: 'Pagos por confirmar',
    pestanas: [
      { etiqueta: 'Pago instruido', estado: 'PAGO_INSTRUIDO' },
      { etiqueta: 'Pagadas', estado: 'PAGADA' },
      { etiqueta: 'Todas' },
    ],
  },
  FINANZAS: {
    titulo: 'Solicitudes de la empresa',
    pestanas: [
      { etiqueta: 'Todas' },
      { etiqueta: 'Pago instruido', estado: 'PAGO_INSTRUIDO' },
      { etiqueta: 'Pagadas', estado: 'PAGADA' },
    ],
  },
};

/** Pantalla principal de CU-01: historial del empleado o bandeja de cada área. */
// [FLUJO BÁSICO - LLEGADA POST-LOGIN PARA EMPLEADO, ADMIN_RRHH Y TESORERÍA]
// Ruta `/solicitudes` (viene desde `App.tsx` + `navegacion.ts` tras el Login en `Ingresar.tsx`).
// - Al montar, llama a `listarSolicitudes` -> SALTA A: `frontend/src/modules/solicitudes/api.ts` (GET /api/solicitudes).
// - Para [HU 1 Sprint 2: Pagar solicitud]: `TESORERIA` llega aquí en la pestaña "Pago instruido",
//   hace clic en una solicitud de `<ListaSolicitudes />` y SALTA A: `/solicitudes/:id` -> `DetalleSolicitud.tsx`.
// Pantalla: «Solicitudes de anticipo». En producción: /solicitudes (declarada en
//   frontend/src/App.tsx:96).
//   Menú: «Mis solicitudes» (Empleado); «Solicitudes» (RRHH, Finanzas); «Pagos» (Tesorería).
//   Historias que se ven aquí: Consultar solicitudes.
// Acciones: lo que hace y el recorrido que sigue
//   al abrir o actualizar: [SOL-11.01] «Listar las solicitudes», GET /api/solicitudes
//     Después: SOL-11.02 frontend/src/modules/solicitudes/api.ts:53 (listarSolicitudes)
//   exportar(), línea 99: SOL-14.01 «Exportar la consulta a Excel», GET /api/solicitudes/exportar
// Diagramas: árbol de React (18), App > RutaProtegida > Layout > Solicitudes («pantalla ·
//   /solicitudes»).
export function Solicitudes() {
  const usuario = useSesion();
  // Configuración de la pantalla según el rol; un rol sin vista (p. ej. administrador de plataforma) no ve solicitudes.
  const vista = usuario ? VISTAS[usuario.rol] : undefined;
  // Pestaña activa (índice en `vista.pestanas`) y página actual del listado.
  const [pestana, setPestana] = useState(0);
  const [pagina, setPagina] = useState(1);
  // Última página recibida de la API y el error de la consulta, si lo hubo.
  const [datos, setDatos] = useState<Paginado<SolicitudDeAnticipo> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);
  // El estado a filtrar sale de la pestaña elegida.
  const estado = vista?.pestanas[pestana]?.estado;
  // `latido` repite la consulta cada cierto tiempo para que la bandeja se actualice sola.
  const latido = useLatido();

  /**
   * Lo que hay en la pestaña, completo, como CSV para Excel (por ejemplo, los pagos pendientes).
   *
   * Secuencia: [SOL-14.01] recorrido «Exportar la consulta a Excel» (GET
   *   /api/solicitudes/exportar), paso 1 de 26.
   *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
   *   Antes:   frontend/src/modules/solicitudes/paginas/Solicitudes.tsx:73 (Solicitudes), donde está el botón o el formulario
   *   Después: SOL-14.02 frontend/src/modules/solicitudes/api.ts:306 (exportarSolicitudes)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Solicitudes.
   */
  async function exportar() {
    setExportando(true);
    setError(null);
    try {
      const { blob, nombre } = await exportarSolicitudes({ estado });
      guardarArchivo(blob, nombre);
    } catch (err) {
      setError(err instanceof ErrorDeApi ? err.message : 'No se pudo exportar');
    } finally {
      setExportando(false);
    }
  }

  // Pide el listado cuando cambia la pestaña, la página o el latido. `activo` evita aplicar
  // la respuesta de una consulta vieja si ya cambió el filtro o se salió de la pantalla.
  useEffect(() => {
    if (!vista) return;
    let activo = true;
    listarSolicitudes({ estado, pagina })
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
  }, [vista, estado, pagina, latido]);

  // Sin sesión se invita a iniciar sesión.
  if (!usuario) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-01</span>
        <h1>Solicitudes de anticipo</h1>
        <p>
          <Link to="/ingresar">Inicia sesión</Link> para ver tus solicitudes.
        </p>
      </section>
    );
  }
  // Rol sin vista de solicitudes.
  if (!vista) {
    return (
      <section className="modulo">
        <h1>Solicitudes de anticipo</h1>
        <p>Las solicitudes son datos de cada empresa: esta sección no aplica a tu rol.</p>
      </section>
    );
  }

  // Al menos 1 página, aunque la lista esté vacía.
  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.tamanoPagina)) : 1;

  return (
    <section className="modulo">
      <div className="encabezado-modulo">
        <div>
          <span className="etiqueta">CU-01</span>
          <h1>{vista.titulo}</h1>
        </div>
        {/* Solo el empleado crea solicitudes; los demás roles pueden exportar lo que ven. */}
        {usuario.rol === 'EMPLEADO' ? (
          <Link className="boton" to="/solicitudes/nueva">
            Nueva solicitud
          </Link>
        ) : (
          <button
            type="button"
            className="boton boton-secundario"
            disabled={exportando || !datos}
            onClick={() => void exportar()}
          >
            {exportando ? 'Exportando…' : 'Exportar a Excel (CSV)'}
          </button>
        )}
      </div>

      {/* Filtro por estado; `aria-pressed` indica la pestaña activa. Al cambiar de pestaña se vuelve a la página 1. */}
      <ul className="pestanas" aria-label="Filtrar por estado">
        {vista.pestanas.map((p, i) => (
          <li key={p.etiqueta}>
            <button
              type="button"
              aria-pressed={i === pestana}
              onClick={() => {
                setPestana(i);
                setPagina(1);
              }}
            >
              {p.etiqueta}
            </button>
          </li>
        ))}
      </ul>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}
      {datos && (
        <>
          {/* Los roles que revisan ven también quién solicitó (columna Empleado). */}
          <ListaSolicitudes
            solicitudes={datos.datos}
            mostrarEmpleado={usuario.rol !== 'EMPLEADO'}
          />
          {/* La paginación solo aparece si hay más de una página. */}
          {totalPaginas > 1 && (
            <nav className="paginacion" aria-label="Páginas">
              <button
                type="button"
                className="boton boton-secundario"
                disabled={pagina <= 1}
                onClick={() => setPagina(pagina - 1)}
              >
                Anterior
              </button>
              <span>
                Página {pagina} de {totalPaginas}
              </span>
              <button
                type="button"
                className="boton boton-secundario"
                disabled={pagina >= totalPaginas}
                onClick={() => setPagina(pagina + 1)}
              >
                Siguiente
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
