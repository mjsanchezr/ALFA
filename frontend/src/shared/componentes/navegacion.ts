/**
 * Menú de la aplicación por rol: qué opciones ve cada usuario, en qué orden y a qué ruta llevan.
 * Lo dibuja Layout.tsx (barra lateral en la computadora, barra inferior en el teléfono) y lo usa
 * App.tsx para saber a qué pantalla mandar a cada rol al iniciar sesión.
 *
 * Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
 *   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
 */
import {
  BarChart3,
  Bell,
  Building2,
  FilePlus2,
  FileText,
  Inbox,
  Megaphone,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { Rol } from '@alfa/shared';

/** Una opción del menú. */
export interface ItemMenu {
  /** Ruta a la que lleva (la misma que define App.tsx). */
  ruta: string;
  /** Nombre completo: se ve en la computadora y es el que leen los lectores de pantalla. */
  titulo: string;
  /** Nombre corto para la barra inferior del teléfono, cuando el completo no cabe bajo el ícono. */
  corto?: string;
  /** Ícono de lucide-react que acompaña al nombre. */
  icono: LucideIcon;
  /** Rutas que también lo marcan como activo (por ejemplo, el detalle de una solicitud). */
  tambien?: (ruta: string) => boolean;
}

/**
 * ¿La ruta es el detalle de una solicitud (/solicitudes/<id>)? «/solicitudes/nueva» no cuenta.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/shared/componentes/navegacion.ts:55 (MENU_POR_ROL)
 */
const detalleSolicitud = (r: string) => /^\/solicitudes\/(?!nueva$)[^/]+$/.test(r);

/** Lo que ve cada rol en el menú, en el orden en que lo usa. La primera opción es su inicio. */
// [FLUJO BÁSICO - MENÚ Y PANTALLA INICIAL POR ROL]
// La primera opción (`[0]`) de cada arreglo es a donde salta automáticamente tras el Login (`inicioDeRol`).
// Las demás opciones son los botones del menú lateral en `Layout.tsx`:
// - EMPLEADO         -> abre `/solicitudes` (`frontend/src/modules/solicitudes/paginas/Solicitudes.tsx`)
// - ADMIN_RRHH       -> abre `/solicitudes`, y desde el menú salta a `/empleados` (HU 5/6), `/consultas` (HU 2), `/comunicados` (HU 3/4), `/empresas`
// - TESORERIA        -> abre `/solicitudes` (pestaña "Pago instruido") -> al abrir una fila salta a `/solicitudes/:id` (`DetalleSolicitud.tsx`, HU 1)
// - FINANZAS         -> abre `/consultas` (`frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx`, HU 2)
// - ADMIN_PLATAFORMA -> abre `/empresas` (`frontend/src/modules/empresas/paginas/Empresas.tsx` -> `AdministrarEmpresas.tsx`, HU 7/8)
export const MENU_POR_ROL: Record<Rol, ItemMenu[]> = {
  EMPLEADO: [
    {
      ruta: '/solicitudes',
      titulo: 'Mis solicitudes',
      corto: 'Solicitudes',
      icono: FileText,
      tambien: detalleSolicitud,
    },
    { ruta: '/solicitudes/nueva', titulo: 'Nueva solicitud', corto: 'Nueva', icono: FilePlus2 },
    { ruta: '/empleados', titulo: 'Mi información', corto: 'Mis datos', icono: UserRound },
    { ruta: '/notificaciones', titulo: 'Avisos', icono: Bell },
  ],
  // RRHH tiene seis opciones: en el teléfono cada una mide unos 60 px, así que todas llevan un
  // nombre corto de 9 letras o menos («Bandeja» es como se llama su pantalla de solicitudes).
  ADMIN_RRHH: [
    {
      ruta: '/solicitudes',
      titulo: 'Solicitudes',
      corto: 'Bandeja',
      icono: Inbox,
      tambien: detalleSolicitud,
    },
    { ruta: '/empleados', titulo: 'Empleados', corto: 'Personal', icono: Users },
    { ruta: '/consultas', titulo: 'Consultar solicitudes', corto: 'Consultas', icono: BarChart3 },
    { ruta: '/comunicados', titulo: 'Notificaciones', corto: 'Notificar', icono: Megaphone },
    { ruta: '/notificaciones', titulo: 'Avisos', icono: Bell },
    { ruta: '/empresas', titulo: 'Mi empresa', corto: 'Empresa', icono: Building2 },
  ],
  TESORERIA: [
    { ruta: '/solicitudes', titulo: 'Pagos', icono: Wallet, tambien: detalleSolicitud },
    { ruta: '/notificaciones', titulo: 'Avisos', icono: Bell },
  ],
  FINANZAS: [
    { ruta: '/consultas', titulo: 'Consultar solicitudes', corto: 'Consultas', icono: BarChart3 },
    { ruta: '/solicitudes', titulo: 'Solicitudes', icono: FileText, tambien: detalleSolicitud },
    { ruta: '/notificaciones', titulo: 'Avisos', icono: Bell },
  ],
  ADMIN_PLATAFORMA: [
    { ruta: '/empresas', titulo: 'Empresas cliente', corto: 'Empresas', icono: Building2 },
  ],
};

/**
 * Pantalla con la que abre cada rol al iniciar sesión: la primera opción de su menú.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/App.tsx:29 (InicioSegunRol)
 *   Antes:   frontend/src/App.tsx:39 (SoloSinSesion)
 */
export const inicioDeRol = (rol: Rol) => MENU_POR_ROL[rol][0].ruta;
