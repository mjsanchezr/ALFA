// Mock de CU-02 con datos fijos en memoria, para desarrollar y probar otros módulos sin base de datos.
import { CODIGOS_TIPO_ANTICIPO, type CodigoTipoAnticipo } from '@alfa/shared';
import {
  EMPRESAS,
  REGLAS_NOTIFICACION,
  TIPOS_ANTICIPO,
  USUARIOS,
} from '../../shared/mocks/datos-fijos';
import type { EntradaAuditoria, ServicioEmpresas } from './contrato';

/** Mock de CU-02 para desarrollar los demás módulos sin la implementación real. */
export class ServicioEmpresasMock implements ServicioEmpresas {
  /** Entradas de auditoría recibidas, para verificarlas en las pruebas. */
  readonly auditoria: EntradaAuditoria[] = [];

  async obtenerEmpresa(empresaId: string) {
    return EMPRESAS.find((e) => e.id === empresaId) ?? null;
  }

  async obtenerTipoAnticipo(empresaId: string, tipoId: string) {
    return TIPOS_ANTICIPO.find((t) => t.id === tipoId && t.empresaId === empresaId) ?? null;
  }

  async listarTiposAnticipo(empresaId: string) {
    const orden = (codigo: CodigoTipoAnticipo) => CODIGOS_TIPO_ANTICIPO.indexOf(codigo);
    return TIPOS_ANTICIPO.filter((t) => t.empresaId === empresaId).sort(
      (a, b) => orden(a.codigo) - orden(b.codigo),
    );
  }

  async listarReglas(empresaId: string, evento: string) {
    return REGLAS_NOTIFICACION.filter((r) => r.empresaId === empresaId && r.evento === evento);
  }

  async listarUsuariosPorRol(empresaId: string, rol: string) {
    return USUARIOS.filter((u) => u.empresaId === empresaId && u.rol === rol && u.activo);
  }

  async obtenerUsuarioDeEmpleado(empresaId: string, empleadoId: string) {
    return USUARIOS.find((u) => u.empresaId === empresaId && u.empleadoId === empleadoId) ?? null;
  }

  async tieneConsentimiento() {
    return true;
  }

  async registrarAuditoria(entrada: EntradaAuditoria) {
    this.auditoria.push(entrada);
  }
}
