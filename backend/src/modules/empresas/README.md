# CU-02 Gestión de empresas + seguridad

**Responsable:** Marcel Garavito · **Revisión cruzada:** CU-04 Notificaciones

Empresas, tipos de anticipo, reglas de notificación, usuarios y roles, autenticación,
consentimiento y auditoría. Dueño de `empresa`, `tipo_anticipo`, `regla_notificacion`,
`usuario`, `consentimiento` y `registro_auditoria`.

- **Consume:** nada (es la base de los demás).
- **Ofrece:** `ServicioEmpresas` (`contrato.ts`) — empresa, tipos, reglas por evento, usuarios
  por rol, consentimiento y registro de auditoría.
- El middleware JWT, el control por rol y el aislamiento por empresa están en
  `backend/src/shared/middleware/autenticacion.ts`.
- `dependencias.ts` ya usa la implementación real (`ServicioEmpresasPg`). Para probar tu módulo
  sin base de datos usa el mock: `crearDependencias({ empresas: new ServicioEmpresasMock() })`.

### MVP implementado (v1.0)

| Archivo                                    | Qué hace                                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| `servicios/servicio-empresas-pg.ts`        | `ServicioEmpresasPg`: el contrato para los demás módulos, incluida la auditoría    |
| `servicios/servicio-autenticacion.ts`      | Login con bcrypt, recuperar y restablecer clave (enlace de un solo uso)            |
| `servicios/servicio-gestion-empresas.ts`   | Registro con configuración por defecto, modificación, desactivación y tipos        |
| `servicios/servicio-usuarios.ts`           | Usuarios y roles de la empresa; siempre queda un Administrador de RRHH activo      |
| `servicios/servicio-consentimiento.ts`     | `GET /auth/yo` y `POST /auth/consentimiento` (versión en `VERSION_POLITICA_DATOS`) |
| `datos/auditoria.ts`                       | Escritura en `registro_auditoria` (inmutable, RNF-09)                              |
| `dominio/claves.ts`, `servicios/correo.ts` | bcrypt, tokens de restablecimiento y correos propios de CU-02                      |

Acciones que CU-02 escribe en la auditoría: `LOGIN`, `LOGIN_FALLIDO`, `RECUPERAR_CLAVE`,
`RESTABLECER_CLAVE`, `EMPRESA_REGISTRADA`, `EMPRESA_MODIFICADA`, `EMPRESA_DESACTIVADA`,
`CAMBIO_CONFIG`, `USUARIO_CREADO`, `USUARIO_MODIFICADO`, `USUARIO_DESACTIVADO` y `CONSENTIMIENTO`.

Pendiente de fases posteriores (siguen en `501`): `PUT /empresas/{id}/reglas-notificacion`
(RF-EMR-07) y `GET /auditoria` (RF-EMR-08), en la iteración 2 (3 de noviembre); 2FA (RF-EMR-09), en una
entrega posterior.

| Entrega           | Alcance                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| v1.0 MVP (6 oct.) | Autenticación y roles, registro de empresas, usuarios, consentimiento, auditoría (RF-EMR-01 a RF-EMR-06) ✅ |
| v2.0 (3 nov.)     | Configuración de aprobadores y destinatarios, consulta de auditoría (RF-EMR-07, RF-EMR-08)                  |
| Posterior         | 2FA opcional (RF-EMR-09), fecha por definir                                                                 |
