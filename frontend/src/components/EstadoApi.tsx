import { useEffect, useState } from 'react';
import { obtenerSalud } from '../api/cliente';

type Estado = 'cargando' | 'ok' | 'caida';

/** Indicador de conexión con el backend (GET /api/salud). */
export function EstadoApi() {
  const [estado, setEstado] = useState<Estado>('cargando');

  useEffect(() => {
    let activo = true;
    obtenerSalud()
      .then(() => activo && setEstado('ok'))
      .catch(() => activo && setEstado('caida'));
    return () => {
      activo = false;
    };
  }, []);

  const texto = {
    cargando: 'Verificando conexión con la API…',
    ok: 'API conectada',
    caida: 'API no disponible',
  }[estado];

  return (
    <p className={`estado-api estado-${estado}`} role="status">
      <span className="punto" aria-hidden="true" />
      {texto}
    </p>
  );
}
