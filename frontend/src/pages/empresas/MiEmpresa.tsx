import { useEffect, useState } from 'react';
import type { Empresa } from '@alfa/shared';
import { ErrorDeApi } from '../../api/cliente';
import { UsuariosEmpresa } from './UsuariosEmpresa';
import { TiposDeAnticipo } from './TiposDeAnticipo';
import { obtenerEmpresa } from '../../api/empresas';

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Historia «Consultar empresa»: el Administrador de RRHH consulta su empresa y sus tipos de
 * anticipo (RF-EMR-02). No la crea, modifica ni elimina (Brief v1.1, acceso por rol).
 */
export function MiEmpresa({ empresaId, usuarioId }: { empresaId: string; usuarioId: string }) {
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [error, setError] = useState<string | null>(null);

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
