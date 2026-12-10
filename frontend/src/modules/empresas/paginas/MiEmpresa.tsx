// Vista del Administrador de RRHH sobre su propia empresa. La muestra Empresas.tsx.
// Diagramas: árbol de React (18), nodo MiEmpresa.
import { useEffect, useState } from 'react';
import type { Empresa } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { UsuariosEmpresa } from './UsuariosEmpresa';
import { TiposDeAnticipo } from './TiposDeAnticipo';
import { obtenerEmpresa } from '../api';

/**
 * Texto para mostrar al usuario: el mensaje de la API o uno genérico si no hubo conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empresas/paginas/MiEmpresa.tsx:31 (MiEmpresa)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Historia «Consultar empresa»: el Administrador de RRHH consulta su empresa y sus tipos de
 * anticipo (RF-EMR-02). No la crea, modifica ni elimina (Brief v1.1, acceso por rol).
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [EMR-03.01] «Ver la ficha de la empresa», GET /api/empresas/:id
 *     Después: EMR-03.02 frontend/src/modules/empresas/api.ts:44 (obtenerEmpresa)
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empresas/paginas/Empresas.tsx:19 (Empresas)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empresas > MiEmpresa
 *   («componente»).
 */
export function MiEmpresa({ empresaId, usuarioId }: { empresaId: string; usuarioId: string }) {
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Carga la empresa una vez por id; mientras llega se muestra el título genérico.
  useEffect(() => {
    obtenerEmpresa(empresaId)
      .then(setEmpresa)
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, [empresaId]);

  return (
    <section className="modulo">
      <span className="etiqueta">Gestión de empresas</span>
      <h1>{empresa?.nombre ?? 'Mi empresa'}</h1>
      {empresa && (
        <dl className="ficha">
          <dt>RIF</dt>
          <dd>{empresa.rif}</dd>
          <dt>Perfil</dt>
          <dd>{empresa.perfil === 'GRANDE' ? 'Grande' : 'Pyme'}</dd>
          <dt>Moneda</dt>
          <dd>{empresa.moneda}</dd>
        </dl>
      )}

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}

      {/* editable={false}: RRHH solo consulta los tipos; los configura el administrador de la plataforma. */}
      <TiposDeAnticipo empresaId={empresaId} moneda={empresa?.moneda ?? 'VES'} editable={false} />

      {empresa && (
        <UsuariosEmpresa
          empresaId={empresaId}
          perfil={empresa.perfil}
          usuarioActualId={usuarioId}
        />
      )}
    </section>
  );
}
