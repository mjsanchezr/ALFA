// Mock de CU-02 con datos fijos en memoria, para desarrollar y probar otros módulos sin base de datos.
// Diagramas: componentes (33), Archivos propios de empresas/ (src > modules > empresas); clases
//   (21), caja «control» ServicioEmpresasMock.
import { CODIGOS_TIPO_ANTICIPO, type CodigoTipoAnticipo } from '@alfa/shared';
import {
  EMPRESAS,
  REGLAS_NOTIFICACION,
  TIPOS_ANTICIPO,
  USUARIOS,
} from '../../shared/mocks/datos-fijos';
import type { EntradaAuditoria, ServicioEmpresas } from './contrato';

/**
 * Mock de CU-02 para desarrollar los demás módulos sin la implementación real.
 *
 * Diagramas: clases (21), caja «control» ServicioEmpresasMock, fila «Implementaciones de los
 *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), Archivos propios de
 *   empresas/ (src > modules > empresas).
 */
export class ServicioEmpresasMock implements ServicioEmpresas {
  /** Entradas de auditoría recibidas, para verificarlas en las pruebas. */
  readonly auditoria: EntradaAuditoria[] = [];

  /**
   * Busca la empresa por su id en los datos fijos; devuelve null si no existe.
   *
   * Diagramas: clases (21), caja «control» ServicioEmpresasMock, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), Archivos propios de
   *   empresas/ (src > modules > empresas).
   */
  async obtenerEmpresa(empresaId: string) {
    return EMPRESAS.find((e) => e.id === empresaId) ?? null;
  }

  /**
   * Busca el tipo de anticipo por su id entre los de la empresa; devuelve null si no existe o es de
   * otra empresa.
   *
   * Diagramas: clases (21), caja «control» ServicioEmpresasMock, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), Archivos propios de
   *   empresas/ (src > modules > empresas).
   */
  async obtenerTipoAnticipo(empresaId: string, tipoId: string) {
    return TIPOS_ANTICIPO.find((t) => t.id === tipoId && t.empresaId === empresaId) ?? null;
  }

  /**
   * Lista los tipos de anticipo de la empresa, en el orden del catálogo de códigos.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Después: backend/src/modules/empresas/mock.ts:64 (orden)
   * Diagramas: clases (21), caja «control» ServicioEmpresasMock, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), Archivos propios de
   *   empresas/ (src > modules > empresas).
   */
  async listarTiposAnticipo(empresaId: string) {
    /**
     * Devuelve la posición de un código en el catálogo de tipos de anticipo, para ordenar la lista.
     *
     * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
     *   Antes:   backend/src/modules/empresas/mock.ts:56 (listarTiposAnticipo)
     * Diagramas: componentes (33), Archivos propios de empresas/ (src > modules > empresas).
     */
    const orden = (codigo: CodigoTipoAnticipo) => CODIGOS_TIPO_ANTICIPO.indexOf(codigo);
    return TIPOS_ANTICIPO.filter((t) => t.empresaId === empresaId).sort(
      (a, b) => orden(a.codigo) - orden(b.codigo),
    );
  }

  /**
   * Lista las reglas de notificación de la empresa para un evento.
   *
   * Diagramas: clases (21), caja «control» ServicioEmpresasMock, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), Archivos propios de
   *   empresas/ (src > modules > empresas).
   */
  async listarReglas(empresaId: string, evento: string) {
    return REGLAS_NOTIFICACION.filter((r) => r.empresaId === empresaId && r.evento === evento);
  }

  /**
   * Lista los usuarios activos de la empresa que tienen el rol indicado.
   *
   * Diagramas: clases (21), caja «control» ServicioEmpresasMock, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), Archivos propios de
   *   empresas/ (src > modules > empresas).
   */
  async listarUsuariosPorRol(empresaId: string, rol: string) {
    return USUARIOS.filter((u) => u.empresaId === empresaId && u.rol === rol && u.activo);
  }

  /**
   * Busca el usuario de la empresa que corresponde a un empleado; devuelve null si no tiene cuenta.
   *
   * Diagramas: clases (21), caja «control» ServicioEmpresasMock, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), Archivos propios de
   *   empresas/ (src > modules > empresas).
   */
  async obtenerUsuarioDeEmpleado(empresaId: string, empleadoId: string) {
    return USUARIOS.find((u) => u.empresaId === empresaId && u.empleadoId === empleadoId) ?? null;
  }

  /**
   * Responde siempre que sí: en el servicio simulado todos los usuarios ya aceptaron la política de
   * datos.
   *
   * Diagramas: clases (21), caja «control» ServicioEmpresasMock, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), Archivos propios de
   *   empresas/ (src > modules > empresas).
   */
  async tieneConsentimiento() {
    return true;
  }

  /**
   * Guarda la entrada de auditoría en memoria, para verificarla en las pruebas.
   *
   * Diagramas: clases (21), caja «control» ServicioEmpresasMock, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), Archivos propios de
   *   empresas/ (src > modules > empresas).
   */
  async registrarAuditoria(entrada: EntradaAuditoria) {
    this.auditoria.push(entrada);
  }
}
