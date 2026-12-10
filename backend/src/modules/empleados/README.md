# Gestión de empleados (CU-03)

**Responsable:** Miguel Goncalves · **Revisión cruzada:** CU-01 Solicitudes

**Estado:** MVP implementado (RF-EML-01 a RF-EML-04) por Marcel Garavito (#44, #48), con pruebas de la API de Miguel (#49). Documentación completa en
[`docs/modulos/cu-03-empleados.md`](../../../../docs/modulos/cu-03-empleados.md).

Empleados, importación CSV, cálculo de garantía y saldo disponible. Dueño de `empleado` y
`saldo_disponible`.

- **Consume:** CU-02 (roles), CU-01 (`montosPorEmpleado`: pagado y comprometido).
- **Ofrece:** `ServicioEmpleados` (`contrato.ts`) — empleado, saldo precalculado y recálculo.
- El cálculo de garantía (RN-01) y de saldo (RN-02, RN-03) exige **90% de cobertura** y
  montos exactos al céntimo: calcula en céntimos enteros, nunca con punto flotante.
- Formato del CSV de importación: `cedula,nombre,area,cargo,salario_integral,fecha_ingreso`
  (`npm run datos -w backend -- --perfil demo --solo-csv` genera ejemplos).

| Entrega           | Alcance                                                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| v1.0 MVP (6 oct.) | Registro, modificación, desactivación y consulta de empleados; cálculo de garantía y saldo disponible (RF-EML-01 a RF-EML-04) ✅ |
| v2.0 (3 nov.)     | Modificar empleado (ya recalcula el saldo y audita) y Eliminar empleado con aviso de solicitudes en curso (Brief v1.1)           |
