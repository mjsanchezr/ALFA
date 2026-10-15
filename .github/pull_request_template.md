## ¿Qué cambia?

<!-- Una o dos frases. Enlaza la historia con "Closes #12": GitHub solo cierra el issue con la palabra en inglés. -->

Closes #

## Épica (módulo)

- [ ] Gestión de solicitudes (`solicitudes`, CU-01)
- [ ] Gestión de notificaciones (`notificaciones`, CU-04)
- [ ] Gestión de empleados (`empleados`, CU-03)
- [ ] Gestión de empresas, con acceso y seguridad (`empresas`, CU-02)
- [ ] Transversal (shared, CI, docs, infraestructura)

## ¿Toca un contrato compartido?

- [ ] No
- [ ] Sí: `docs/api/openapi.yaml`, `shared/`, `contrato.ts` o una migración → pedí revisión a los módulos consumidores

## Definición de terminado (sección 14.1)

- [ ] Cumple los criterios de aceptación de la historia
- [ ] Tiene pruebas automatizadas y pasan (`npm test`)
- [ ] `npm run lint` y `npm run typecheck` sin errores
- [ ] Actualicé mi rama con `develop` antes de pedir revisión
- [ ] Revisión cruzada asignada (Solicitudes ↔ Empleados, Empresas ↔ Notificaciones)

## ¿Cómo probarlo?

<!-- Pasos para que quien revisa lo verifique -->
