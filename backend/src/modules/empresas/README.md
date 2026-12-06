# Gestión de empresas (CU-02), con acceso y seguridad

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
| v2.0 (3 nov.)     | RRHH solo consulta su empresa; el administrador la modifica (con sus tipos) y confirma la baja (Brief v1.1) |
| Posterior         | 2FA opcional (RF-EMR-09), fecha por definir                                                                 |

### Sprint 2: acceso por rol (Brief v1.1)

- RRHH consulta su empresa y sus tipos de anticipo en «Mi empresa», pero no los cambia:
  `PUT /empresas/{id}/tipos-anticipo` es solo del administrador de la plataforma.
- El administrador de la plataforma solo gestiona empresas: en «Empresas cliente» abre la ficha de
  cada una (datos y tipos de anticipo) y confirma la baja escribiendo su nombre.
- Desde #62, un token deja de servir si el usuario o su empresa se desactivan.
