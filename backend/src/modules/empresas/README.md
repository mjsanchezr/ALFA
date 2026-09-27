# CU-02 Gestión de empresas + seguridad

**Responsable:** Marcel Garavito · **Revisión cruzada:** CU-04 Notificaciones

Empresas, tipos de anticipo, reglas de notificación, usuarios y roles, autenticación,
consentimiento y auditoría. Dueño de `empresa`, `tipo_anticipo`, `regla_notificacion`,
`usuario`, `consentimiento` y `registro_auditoria`.

- **Consume:** nada (es la base de los demás).
- **Ofrece:** `ServicioEmpresas` (`contrato.ts`) — empresa, tipos, reglas por evento, usuarios
  por rol, consentimiento y registro de auditoría.
- El middleware JWT, el control por rol y el aislamiento por empresa ya existen en
  `backend/src/shared/middleware/autenticacion.ts`; falta el login real con bcrypt.

| Sprint | Alcance                                                                                        |
| ------ | ---------------------------------------------------------------------------------------------- |
| 1      | Autenticación y roles, registro de empresas, consentimiento, auditoría (RF-EMR-01 a RF-EMR-06) |
| 5      | Configuración de aprobadores y destinatarios, consulta de auditoría (RF-EMR-07, RF-EMR-08)     |
| 6      | 2FA opcional (RF-EMR-09)                                                                       |
