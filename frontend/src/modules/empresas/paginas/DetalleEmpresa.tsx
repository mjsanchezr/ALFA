// Ficha de una empresa dentro de AdministrarEmpresas: edición de sus datos y de sus tipos de anticipo.
// Diagramas: árbol de React (18), nodo DetalleEmpresa.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Empresa, PerfilEmpresa } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { modificarEmpresa } from '../api';
import { TiposDeAnticipo } from './TiposDeAnticipo';

/**
 * Texto para mostrar al usuario: el mensaje de la API o uno genérico si no hubo conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empresas/paginas/DetalleEmpresa.tsx:65 (guardar)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Historia «Modificar empresa»: el administrador de la plataforma cambia los datos de una
 * empresa cliente y configura sus tipos de anticipo (antes lo hacía RRHH; Brief v1.1).
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   guardar(), línea 65: EMR-06.01 «Guardar los cambios de la empresa», PUT /api/empresas/:id
 *   [INICIO HU] Aquí empieza la historia Modificar empresa (HU 7 del segundo Sprint, Gestión de
 *     empresas). Sus tramos: EMR-06 Guardar los cambios de la empresa; EMR-07 Configurar los tipos
 *     de anticipo; EMR-08 Cambiar las reglas de aviso (sin implementar, responde 501).
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104 (AdministrarEmpresas)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empresas > AdministrarEmpresas >
 *   DetalleEmpresa («componente»).
 */
export function DetalleEmpresa({
  empresa,
  onGuardada,
  onCerrar,
}: {
  empresa: Empresa;
  onGuardada: (empresa: Empresa) => void;
  onCerrar: () => void;
}) {
  const [nombre, setNombre] = useState(empresa.nombre);
  const [perfil, setPerfil] = useState<PerfilEmpresa>(empresa.perfil);
  const [moneda, setMoneda] = useState(empresa.moneda);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Referencia al título para mover el foco a la ficha al abrirla (accesibilidad para lector de pantalla y teclado).
  const titulo = useRef<HTMLHeadingElement>(null);

  // Cada vez que se abre la ficha de otra empresa, el foco pasa al título.
  useEffect(() => {
    titulo.current?.focus();
  }, [empresa.id]);

  // La moneda se envía en mayúsculas (código de 3 letras, p. ej. VES o USD).
  // [HU 7 SPRINT 2: MODIFICAR EMPRESA - PASO 1 FRONTEND (DATOS DE LA EMPRESA)]
  // Al pulsar "Guardar datos" -> SALTA A: `frontend/src/modules/empresas/api.ts` -> `modificarEmpresa(empresa.id, ...)`.
  // Nota: abajo también renderiza `<TiposDeAnticipo editable />` (`TiposDeAnticipo.tsx`), cuyo formulario salta a `configurarTipos`.
  // Secuencia: [EMR-06.01] recorrido «Guardar los cambios de la empresa» (PUT /api/empresas/:id),
  //   paso 1 de 13.
  //   Historia Modificar empresa (Gestión de empresas, segundo Sprint).
  //   Antes:   frontend/src/modules/empresas/paginas/DetalleEmpresa.tsx:32 (DetalleEmpresa), donde está el botón o el formulario
  //   Después: EMR-06.02 frontend/src/modules/empresas/api.ts:88 (modificarEmpresa)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas >
  //   AdministrarEmpresas > DetalleEmpresa.
  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    try {
      const guardada = await modificarEmpresa(empresa.id, {
        nombre: nombre.trim(),
        perfil,
        moneda: moneda.trim().toUpperCase(),
      });
      setAviso('Datos de la empresa guardados');
      onGuardada(guardada);
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  return (
    <section className="panel" aria-labelledby="titulo-detalle-empresa">
      <div className="encabezado-panel">
        <h2 id="titulo-detalle-empresa" tabIndex={-1} ref={titulo}>
          {empresa.nombre}
        </h2>
        <button type="button" className="boton boton-secundario" onClick={onCerrar}>
          Cerrar
        </button>
      </div>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}

      <form className="formulario" onSubmit={guardar}>
        <label>
          Nombre de la empresa
          <input
            required
            maxLength={200}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
        </label>
        <label>
          Perfil de la empresa
          <select value={perfil} onChange={(e) => setPerfil(e.target.value as PerfilEmpresa)}>
            <option value="GRANDE">Grande (más de 30 personas)</option>
            <option value="PYME">Pyme</option>
          </select>
        </label>
        <label>
          Moneda
          <input
            required
            maxLength={3}
            pattern="[A-Za-z]{3}"
            value={moneda}
            onChange={(e) => setMoneda(e.target.value)}
          />
        </label>
        {aviso && (
          <p className="mensaje-ok" role="status">
            {aviso}
          </p>
        )}
        <button className="boton" type="submit">
          Guardar datos
        </button>
      </form>

      {/* Los tipos de anticipo se editan aquí porque solo el administrador de la plataforma los configura. */}
      <TiposDeAnticipo empresaId={empresa.id} moneda={empresa.moneda} editable />
    </section>
  );
}
