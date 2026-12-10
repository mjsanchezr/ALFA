// Pantalla del administrador de la plataforma para gestionar las empresas cliente. La muestra Empresas.tsx según el rol.
// Diagramas: árbol de React (18), nodos PanelBaja, AdministrarEmpresas.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Empresa, PerfilEmpresa } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { desactivarEmpresa, listarEmpresas, registrarEmpresa, type EmpresaNueva } from '../api';
import { useLatido } from '../../../shared/hooks/useLatido';
import { ConfirmarAccion } from '../../../shared/componentes/ConfirmarAccion';
import { DetalleEmpresa } from './DetalleEmpresa';

/**
 * Texto para mostrar al usuario: el mensaje de la API o uno genérico si no hubo conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:129 (cargar)
 *   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:160 (registrar)
 *   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:202 (desactivar)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/** Nombre de cada perfil tal como aparece en el selector del formulario y en el resumen. */
const ETIQUETA_PERFIL: Record<PerfilEmpresa, string> = {
  GRANDE: 'Grande (más de 30 personas)',
  PYME: 'Pyme',
};

/**
 * Confirmación de la historia «Eliminar empresa»: se escribe el nombre de la empresa para
 * evitar dar de baja otra por error. No se borra nada: queda inactiva con su historial.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104 (AdministrarEmpresas)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empresas > AdministrarEmpresas >
 *   PanelBaja («componente»).
 */
function PanelBaja({
  empresa,
  onConfirmar,
  onCancelar,
}: {
  empresa: Empresa;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  // Texto que el administrador escribe; el botón se habilita solo si es igual al nombre.
  const [escrito, setEscrito] = useState('');
  const coincide = escrito.trim() === empresa.nombre;
  return (
    <section
      className="panel panel-confirmacion"
      role="alertdialog"
      aria-labelledby="titulo-baja-empresa"
      aria-describedby="texto-baja-empresa"
    >
      <h2 id="titulo-baja-empresa">¿Dar de baja a {empresa.nombre}?</h2>
      <p id="texto-baja-empresa">
        Sus usuarios ya no podrán ingresar. No se borra nada: se conservan sus solicitudes y su
        historial.
      </p>
      <label>
        Escribe el nombre de la empresa para confirmar
        <input autoFocus value={escrito} onChange={(e) => setEscrito(e.target.value)} />
      </label>
      <div className="acciones">
        <button type="button" className="boton" disabled={!coincide} onClick={onConfirmar}>
          Sí, dar de baja
        </button>
        <button type="button" className="boton boton-secundario" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </section>
  );
}

/** Registro, consulta y desactivación de empresas (UC-02.1). Solo el administrador de la plataforma. */
// ============================================================================
// [HU 7 Y HU 8 SPRINT 2: MODIFICAR Y ELIMINAR EMPRESA - INTERFAZ FRONTEND]
// Ruta `/empresas` (Rol: `ADMIN_PLATAFORMA`, llega desde `Empresas.tsx` tras el Login en `Ingresar.tsx`):
// - [HU 7: Modificar empresa] Pulsar "Ver y modificar" en una fila fija `setSeleccionada(e)` y abre `<DetalleEmpresa />`
//   -> SALTA A: `frontend/src/modules/empresas/paginas/DetalleEmpresa.tsx` (y `TiposDeAnticipo.tsx`).
// - [HU 8: Eliminar empresa] Pulsar "Desactivar" en una fila fija `setPorDarDeBaja(e)` y abre `<PanelBaja />` (arriba),
//   donde se exige escribir el nombre exacto de la empresa; al confirmar llama a `desactivar(porDarDeBaja)` abajo
//   -> SALTA A: `frontend/src/modules/empresas/api.ts` (`desactivarEmpresa`).
// ============================================================================
// Acciones: lo que hace y el recorrido que sigue
//   cargar(), línea 129: EMR-02.01 «Listar las empresas cliente», GET /api/empresas
//   registrar(), línea 160: EMR-01.01 «Registrar la empresa», POST /api/empresas
//   desactivar(), línea 202: EMR-09.01 «Dar de baja la empresa», DELETE /api/empresas/:id
//   [INICIO HU] Aquí empieza la historia Registrar empresa (HU 7 del primer Sprint, Gestión de
//     empresas). Sus tramos: EMR-01 Registrar la empresa.
//   [INICIO HU] Aquí empieza la historia Consultar empresa (HU 8 del primer Sprint, Gestión de
//     empresas). Sus tramos: EMR-02 Listar las empresas cliente; EMR-03 Ver la ficha de la empresa;
//     EMR-04 Listar los tipos de anticipo de la empresa; EMR-05 Consultar a quién se avisa en cada
//     evento.
//   [INICIO HU] Aquí empieza la historia Eliminar empresa (HU 8 del segundo Sprint, Gestión de
//     empresas). Sus tramos: EMR-09 Dar de baja la empresa.
// Secuencia: lo dibuja
//   Antes:   frontend/src/modules/empresas/paginas/Empresas.tsx:19 (Empresas)
// Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empresas > AdministrarEmpresas
//   («componente»).
export function AdministrarEmpresas() {
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [rif, setRif] = useState('');
  const [perfil, setPerfil] = useState<PerfilEmpresa>('GRANDE');
  const [emailRrhh, setEmailRrhh] = useState('');
  const [seleccionada, setSeleccionada] = useState<Empresa | null>(null);
  const [porDarDeBaja, setPorDarDeBaja] = useState<Empresa | null>(null);
  // Datos del alta que esperan la confirmación del administrador (historia Registrar empresa).
  const [porRegistrar, setPorRegistrar] = useState<EmpresaNueva | null>(null);
  // Bloquea los botones del resumen mientras se espera a la API.
  const [registrando, setRegistrando] = useState(false);
  // Referencia al campo Nombre para devolverle el foco al corregir los datos.
  const campoNombre = useRef<HTMLInputElement>(null);

  // useCallback mantiene la misma función entre renders para poder usarla como dependencia del efecto.
  // Secuencia: [EMR-02.01] recorrido «Listar las empresas cliente» (GET /api/empresas), paso 1 de
  //   10.
  //   Historia Consultar empresa (Gestión de empresas, primer Sprint).
  //   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104 (AdministrarEmpresas), donde está el botón o el formulario
  //   Después: EMR-02.02 frontend/src/modules/empresas/api.ts:31 (listarEmpresas)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas >
  //   AdministrarEmpresas.
  const cargar = useCallback(() => {
    listarEmpresas()
      .then((p) => setEmpresas(p.datos))
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, []);

  // El efecto vuelve a cargar la lista al montar y cada vez que cambia el latido (actualización automática).
  const latido = useLatido();
  useEffect(cargar, [cargar, latido]);

  // Al presionar «Registrar» (el navegador ya validó los campos) no se guarda todavía:
  // se muestra el resumen para que el administrador confirme.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104 (AdministrarEmpresas)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas >
  //   AdministrarEmpresas.
  function revisar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    setPorRegistrar({ nombre, rif, perfil, adminRrhh: { email: emailRrhh } });
  }

  // Desde el resumen, «Sí, registrar»: registra la empresa y vacía el formulario. Si la API rechaza
  // (RIF repetido, por ejemplo) se muestra su mensaje y se vuelve al formulario con lo escrito.
  // Secuencia: [EMR-01.01] recorrido «Registrar la empresa» (POST /api/empresas), paso 1 de 16.
  //   Historia Registrar empresa (Gestión de empresas, primer Sprint).
  //   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104 (AdministrarEmpresas), donde está el botón o el formulario
  //   Después: EMR-01.02 frontend/src/modules/empresas/api.ts:55 (registrarEmpresa)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas >
  //   AdministrarEmpresas.
  async function registrar(datos: EmpresaNueva) {
    setRegistrando(true);
    try {
      const empresa = await registrarEmpresa(datos);
      setAviso(
        `${empresa.nombre} registrada. ${datos.adminRrhh.email} recibirá un correo para definir su clave.`,
      );
      setNombre('');
      setRif('');
      setEmailRrhh('');
      cargar();
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setRegistrando(false);
      volverAlFormulario();
    }
  }

  // Cierra el resumen y enfoca el nombre: tras registrar (formulario vacío), si la API rechaza o con
  // «Corregir datos» (con lo escrito). `flushSync` muestra el formulario ya, para que el foco no caiga
  // en un elemento que aún no existe.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104 (AdministrarEmpresas)
  //   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:160 (registrar)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas >
  //   AdministrarEmpresas.
  function volverAlFormulario() {
    flushSync(() => setPorRegistrar(null));
    campoNombre.current?.focus();
  }

  // Se cierra el panel antes de llamar a la API. Si la ficha abierta es de esta empresa, se cierra.
  // [HU 8 SPRINT 2: ELIMINAR EMPRESA - PASO 1 FRONTEND]
  // Tras escribir el nombre exacto de la empresa y confirmar en `PanelBaja` -> SALTA A: `frontend/src/modules/empresas/api.ts` -> `desactivarEmpresa`
  // Secuencia: [EMR-09.01] recorrido «Dar de baja la empresa» (DELETE /api/empresas/:id), paso 1 de
  //   13.
  //   Historia Eliminar empresa (Gestión de empresas, segundo Sprint).
  //   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104 (AdministrarEmpresas), donde está el botón o el formulario
  //   Después: EMR-09.02 frontend/src/modules/empresas/api.ts:68 (desactivarEmpresa)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas >
  //   AdministrarEmpresas.
  async function desactivar(empresa: Empresa) {
    setPorDarDeBaja(null);
    try {
      await desactivarEmpresa(empresa.id);
      setAviso(`${empresa.nombre} quedó dada de baja.`);
      if (seleccionada?.id === empresa.id) setSeleccionada(null);
      cargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  return (
    <section className="modulo">
      <span className="etiqueta">Gestión de empresas</span>
      <h1>Empresas cliente</h1>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="mensaje-ok" role="status">
          {aviso}
        </p>
      )}

      {/* Solo uno de los dos paneles (ficha o confirmación de baja) está abierto a la vez. */}
      {seleccionada && (
        <DetalleEmpresa
          key={seleccionada.id}
          empresa={seleccionada}
          onGuardada={(e) => {
            setSeleccionada(e);
            cargar();
          }}
          onCerrar={() => setSeleccionada(null)}
        />
      )}
      {porDarDeBaja && (
        <PanelBaja
          empresa={porDarDeBaja}
          onConfirmar={() => desactivar(porDarDeBaja)}
          onCancelar={() => setPorDarDeBaja(null)}
        />
      )}

      <div className="tabla-contenedor">
        <table className="tabla">
          <thead>
            <tr>
              <th>Empresa</th>
              <th>RIF</th>
              <th>Perfil</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {empresas.map((e) => (
              <tr key={e.id}>
                <td>{e.nombre}</td>
                <td>{e.rif}</td>
                <td>{e.perfil === 'GRANDE' ? 'Grande' : 'Pyme'}</td>
                <td>{e.activa ? 'Activa' : 'Inactiva'}</td>
                <td className="acciones-fila">
                  <button
                    type="button"
                    className="boton boton-secundario"
                    aria-label={`Ver y modificar ${e.nombre}`}
                    onClick={() => {
                      setPorDarDeBaja(null);
                      setSeleccionada(e);
                    }}
                  >
                    Ver y modificar
                  </button>
                  {/* Una empresa ya inactiva no se puede desactivar de nuevo. */}
                  {e.activa && (
                    <button
                      type="button"
                      className="boton boton-secundario"
                      onClick={() => {
                        setSeleccionada(null);
                        setPorDarDeBaja(e);
                      }}
                    >
                      Desactivar
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* El RIF se valida con el patrón del navegador (letra-8 dígitos-dígito); la API vuelve a validarlo.
          Mientras se confirma, el resumen reemplaza al formulario; lo escrito se conserva en el estado. */}
      <h2 className="bloque">Registrar empresa</h2>
      {porRegistrar ? (
        <ConfirmarAccion
          titulo={`¿Registrar la empresa ${porRegistrar.nombre}?`}
          texto="Revisa los datos. Al confirmar, ALFA crea la empresa y envía al Administrador de RRHH un correo para definir su clave."
          datos={[
            { etiqueta: 'Nombre', valor: porRegistrar.nombre },
            { etiqueta: 'RIF', valor: porRegistrar.rif },
            { etiqueta: 'Perfil', valor: ETIQUETA_PERFIL[porRegistrar.perfil] },
            {
              etiqueta: 'Correo del primer Administrador de RRHH',
              valor: porRegistrar.adminRrhh.email,
            },
          ]}
          textoConfirmar="Sí, registrar"
          textoCorregir="Corregir datos"
          ocupado={registrando}
          textoOcupado="Registrando…"
          onConfirmar={() => void registrar(porRegistrar)}
          onCorregir={volverAlFormulario}
        />
      ) : (
        <form className="formulario" onSubmit={revisar}>
          <label>
            Nombre
            <input
              ref={campoNombre}
              required
              maxLength={200}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </label>
          <label>
            RIF
            <input
              required
              placeholder="J-12345678-9"
              pattern="[JGVEPjgvep]-\d{8}-\d"
              value={rif}
              onChange={(e) => setRif(e.target.value)}
            />
          </label>
          <label>
            Perfil
            <select value={perfil} onChange={(e) => setPerfil(e.target.value as PerfilEmpresa)}>
              <option value="GRANDE">{ETIQUETA_PERFIL.GRANDE}</option>
              <option value="PYME">{ETIQUETA_PERFIL.PYME}</option>
            </select>
          </label>
          <label>
            Correo del primer Administrador de RRHH
            <input
              type="email"
              required
              value={emailRrhh}
              onChange={(e) => setEmailRrhh(e.target.value)}
            />
          </label>
          <button className="boton" type="submit">
            Registrar
          </button>
        </form>
      )}
    </section>
  );
}
