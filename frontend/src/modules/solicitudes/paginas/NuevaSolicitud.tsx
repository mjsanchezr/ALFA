/**
 * Pantalla para crear una solicitud de anticipo (CU-01, paso 1 y 2). Solo la ve el rol EMPLEADO.
 * Al guardar, `POST /solicitudes` la crea en BORRADOR y se navega al detalle, donde se adjuntan
 * soportes y se envía.
 *
 * Diagramas: árbol de React (18), nodo NuevaSolicitud.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { TipoDeAnticipo } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { listarTipos } from '../../empresas/api';
import { crearSolicitud } from '../api';
import { useSesion } from '../../empresas/useSesion';
import { etiquetaCausal, normalizarMonto } from '../formato';
import '../../empresas/empresas.css';
import '../solicitudes.css';

/** En el MVP solo se solicita el anticipo de prestaciones; los demás llegan en entregas siguientes. */
const TIPOS_DEL_MVP = new Set(['PRESTACIONES']);

/**
 * Planilla digital de solicitud (UC-01.1 pasos 1 y 2, RF-SOL-01).
 *
 * Pantalla: «Nueva solicitud» / «Nueva solicitud de anticipo». En producción: /solicitudes/nueva
 *   (declarada en frontend/src/App.tsx:98).
 *   Menú: «Nueva solicitud» (Empleado).
 *   Historias que se ven aquí: Crear solicitud, Consultar empresa.
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [EMR-04.01] «Listar los tipos de anticipo de la empresa», GET /api/empresas/:id/tipos-anticipo
 *     Después: EMR-04.02 frontend/src/modules/empresas/api.ts:103 (listarTipos)
 *   guardar(), línea 92: SOL-01.01 «Guardar el borrador», POST /api/solicitudes
 *   [INICIO HU] Aquí empieza la historia Crear solicitud (HU 1 del primer Sprint, Gestión de
 *     solicitudes). Sus tramos: SOL-01 Guardar el borrador; SOL-02 Cambiar el monto del borrador;
 *     SOL-03 Adjuntar un soporte; SOL-04 Quitar un soporte; SOL-05 Enviar la solicitud; SOL-06
 *     Descartar o cancelar la solicitud.
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > NuevaSolicitud («pantalla ·
 *   /solicitudes/nueva»).
 */
export function NuevaSolicitud() {
  const usuario = useSesion();
  const navegar = useNavigate();
  // Tipos de anticipo activos de la empresa; `tipoId` y `causal` son lo elegido; `monto` es el texto tal como se tecleó.
  const [tipos, setTipos] = useState<TipoDeAnticipo[]>([]);
  const [tipoId, setTipoId] = useState('');
  const [causal, setCausal] = useState('');
  const [monto, setMonto] = useState('');
  // `codigo` permite reaccionar a errores concretos de la API (p. ej. falta de consentimiento).
  const [error, setError] = useState<{ codigo?: string; mensaje: string } | null>(null);
  // Bloquea el botón mientras se envía el formulario (evita doble envío).
  const [guardando, setGuardando] = useState(false);

  // Carga los tipos de anticipo al conocer la empresa de la sesión y preselecciona el primero disponible en el MVP.
  const empresaId = usuario?.empresaId;
  useEffect(() => {
    if (!empresaId) return;
    listarTipos(empresaId)
      .then((t) => {
        const disponibles = t.filter((x) => x.activo);
        setTipos(disponibles);
        const primero = disponibles.find((x) => TIPOS_DEL_MVP.has(x.codigo));
        if (primero) setTipoId(primero.id);
      })
      .catch(() => setError({ mensaje: 'No se pudieron cargar los tipos de anticipo' }));
  }, [empresaId]);

  // Solo un empleado solicita anticipos; los otros roles ven un aviso. Va después de los hooks para respetar las reglas de React.
  if (usuario?.rol !== 'EMPLEADO') {
    return (
      <section className="modulo">
        <h1>Nueva solicitud</h1>
        <p>
          Solo un empleado puede registrar solicitudes.{' '}
          {!usuario && <Link to="/ingresar">Inicia sesión</Link>}
        </p>
      </section>
    );
  }

  // El tipo elegido define qué causales se ofrecen.
  const tipo = tipos.find((t) => t.id === tipoId);

  /**
   * Valida el monto en el navegador y crea la solicitud; si la API rechaza, muestra su mensaje.
   *
   * Secuencia: [SOL-01.01] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 1 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   frontend/src/modules/solicitudes/paginas/NuevaSolicitud.tsx:40 (NuevaSolicitud), donde está el botón o el formulario
   *   Después: SOL-01.02 frontend/src/modules/solicitudes/api.ts:87 (crearSolicitud)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > NuevaSolicitud.
   */
  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const montoApi = normalizarMonto(monto);
    if (!montoApi) {
      setError({ mensaje: 'Escribe un monto mayor que cero, por ejemplo 1.500,00' });
      return;
    }
    setGuardando(true);
    try {
      const s = await crearSolicitud({ tipoId, causal, montoSolicitado: montoApi });
      // La vista previa del cálculo viaja en el estado de la navegación para no volver a pedirla.
      navegar(`/solicitudes/${s.id}`, { state: { vistaPrevia: s } });
    } catch (err) {
      setError(
        err instanceof ErrorDeApi
          ? { codigo: err.codigo, mensaje: err.message }
          : { mensaje: 'No se pudo conectar con ALFA' },
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="modulo">
      <span className="etiqueta">CU-01</span>
      <h1>Nueva solicitud de anticipo</h1>
      <p>
        Completa la planilla. Al guardar verás tu saldo disponible y el monto que se puede aprobar;
        después adjuntas el presupuesto y la envías.
      </p>

      {/* Los tipos de anticipo aún no implementados en el MVP aparecen deshabilitados en el selector. */}
      <form className="formulario" onSubmit={guardar}>
        <label>
          Tipo de anticipo
          <select
            value={tipoId}
            onChange={(e) => {
              setTipoId(e.target.value);
              setCausal('');
            }}
            required
          >
            {tipos.map((t) => (
              <option key={t.id} value={t.id} disabled={!TIPOS_DEL_MVP.has(t.codigo)}>
                {t.nombre}
                {TIPOS_DEL_MVP.has(t.codigo) ? '' : ' (próximamente)'}
              </option>
            ))}
          </select>
        </label>

        <label>
          Causal
          <select value={causal} onChange={(e) => setCausal(e.target.value)} required>
            <option value="" disabled>
              Elige la causal
            </option>
            {tipo?.causalesPermitidas.map((c) => (
              <option key={c} value={c}>
                {etiquetaCausal(c)}
              </option>
            ))}
          </select>
        </label>

        <label>
          Monto solicitado (Bs.)
          <input
            inputMode="decimal"
            placeholder="1.500,00"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            required
          />
        </label>

        {/* Si falta el consentimiento de datos, se ofrece el enlace para aceptarlo. */}
        {error && (
          <p className="mensaje-error" role="alert">
            {error.mensaje}{' '}
            {error.codigo === 'CONSENTIMIENTO_REQUERIDO' && (
              <Link to="/consentimiento">Aceptar la política de datos</Link>
            )}
          </p>
        )}

        <div className="acciones">
          <button className="boton" type="submit" disabled={guardando || !tipoId}>
            {guardando ? 'Guardando…' : 'Guardar y continuar'}
          </button>
          <Link className="boton boton-secundario" to="/solicitudes">
            Volver
          </Link>
        </div>
      </form>
    </section>
  );
}
