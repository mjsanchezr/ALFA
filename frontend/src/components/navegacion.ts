import {
  BarChart3,
  Bell,
  Building2,
  FilePlus2,
  FileSearch,
  FileText,
  Inbox,
  Megaphone,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { Rol } from '@alfa/shared';

export interface ItemMenu {
  ruta: string;
  titulo: string;
  icono: LucideIcon;
  /** Rutas que también lo marcan como activo (por ejemplo, el detalle de una solicitud). */
  tambien?: (ruta: string) => boolean;
}

const detalleSolicitud = (r: string) => /^\/solicitudes\/(?!nueva$)[^/]+$/.test(r);

/** Lo que ve cada rol en la barra lateral, en el orden en que lo usa. */
export const MENU_POR_ROL: Record<Rol, ItemMenu[]> = {
  EMPLEADO: [
    { ruta: '/solicitudes', titulo: 'Mis solicitudes', icono: FileText, tambien: detalleSolicitud },
    { ruta: '/solicitudes/nueva', titulo: 'Nueva solicitud', icono: FilePlus2 },
    { ruta: '/empleados', titulo: 'Mi información', icono: UserRound },
    { ruta: '/notificaciones', titulo: 'Avisos', icono: Bell },
  ],
  ADMIN_RRHH: [
    { ruta: '/solicitudes', titulo: 'Solicitudes', icono: Inbox, tambien: detalleSolicitud },
    { ruta: '/empleados', titulo: 'Empleados', icono: Users },
    { ruta: '/consultas', titulo: 'Consultar solicitudes', icono: FileSearch },
    { ruta: '/reportes', titulo: 'Dashboard', icono: BarChart3 },
    { ruta: '/comunicados', titulo: 'Notificaciones', icono: Megaphone },
    { ruta: '/notificaciones', titulo: 'Avisos', icono: Bell },
    { ruta: '/empresas', titulo: 'Mi empresa', icono: Building2 },
  ],
  TESORERIA: [
    { ruta: '/solicitudes', titulo: 'Pagos', icono: Wallet, tambien: detalleSolicitud },
    { ruta: '/notificaciones', titulo: 'Avisos', icono: Bell },
  ],
  FINANZAS: [
    { ruta: '/consultas', titulo: 'Consultar solicitudes', icono: FileSearch },
    { ruta: '/solicitudes', titulo: 'Solicitudes', icono: FileText, tambien: detalleSolicitud },
    { ruta: '/notificaciones', titulo: 'Avisos', icono: Bell },
  ],
  ADMIN_PLATAFORMA: [{ ruta: '/empresas', titulo: 'Empresas cliente', icono: Building2 }],
};

/** Pantalla con la que abre cada rol al iniciar sesión. */
export const inicioDeRol = (rol: Rol) => MENU_POR_ROL[rol][0].ruta;
