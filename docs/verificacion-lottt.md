# Verificación de RN-01, RN-02 y RN-06 contra la LOTTT (issue #7)

**Fecha:** 17 de octubre de 2026 · **Responsable:** Mario Sánchez

**Fuente:** texto de la LOTTT (Gaceta Oficial N° 6.076 Extraordinario, 7 de mayo de 2012),
artículos 142 y 144, en el PDF que publica el Ministerio del Poder Popular para el Proceso Social
de Trabajo ([mpppst.gob.ve](https://www.mpppst.gob.ve/mpppstweb/wp-content/uploads/2014/03/LEY_ORGANICA_DEL_TRABAJO_LOS_TRABAJADORES_Y_LAS_TRABAJADORAS.pdf)).

**Código revisado:** `backend/src/modules/empleados/dominio/calculo.ts` (garantía y tope) y
`shared/src/dominio.ts` (causales).

## Resultado

| Regla     | Qué dice la ley                                                                                                                                                                                                                          | Qué hace ALFA                                                                      | Resultado                                 |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------- |
| **RN-02** | Art. 144: anticipo «de hasta un setenta y cinco por ciento de lo depositado como garantía de sus prestaciones sociales»                                                                                                                  | Tope = 75 % de la garantía acumulada (`PORCENTAJE_TOPE_POR_DEFECTO`)               | ✅ Coincide                               |
| **RN-06** | Art. 144, literales a) a d): vivienda (construcción, adquisición, mejora o reparación), liberación de hipoteca o cualquier otro gravamen sobre la vivienda, educación, y atención médica y hospitalaria, para el trabajador y su familia | Causales `VIVIENDA`, `LIBERACION_HIPOTECA`, `EDUCACION` y `SALUD`, con esos textos | ✅ Coincide                               |
| **RN-01** | Art. 142 a): 15 días cada trimestre, al último salario; b): después del primer año, 2 días de salario por cada año, acumulativos hasta 30 días                                                                                           | 15 días por trimestre completo; 2 días por año después del primero, hasta 30       | ✅ Coincide, con dos puntos por confirmar |

## Dos puntos de RN-01 para confirmar con la empresa de validación

No son errores del código: son lecturas posibles de la ley que conviene confirmar con quien lleva
la nómina (WinLedger) o con su asesor laboral. Si cambian, se corrige solo en las constantes y en
`diasDeGarantia` de `calculo.ts`, y se recalculan los saldos.

1. **Días adicionales del literal b.** ALFA suma 2 días por cada año de servicio después del
   primero, con un tope total de 30 (lectura literal: «dos días de salario, por cada año,
   acumulativos hasta treinta días»). Otra lectura, heredada del artículo 108 de la ley de 1997,
   hace que el depósito de cada año crezca 2 días (2, 4, 6… hasta 30 por año) y que esos depósitos
   se sumen. Con antigüedades largas la diferencia es grande: con 10 años, 18 días frente a 90.
2. **Cuándo se adquiere el trimestre.** La ley dice que el derecho al depósito «se adquiere desde
   el momento de iniciar el trimestre». ALFA cuenta solo los trimestres completos: un trabajador
   con menos de 3 meses tiene saldo cero. Contar el trimestre en curso daría 15 días desde el
   primer día.

Además, la jurisprudencia de la Sala de Casación Social ha tomado como base de los días
adicionales el salario integral **promedio** del año; ALFA usa el salario integral registrado.
Para un anticipo (que es un tope) es una simplificación aceptable, pero conviene mencionarlo en la
defensa.

## Qué queda

- RN-02 y RN-06 están verificadas.
- RN-01 está verificada en su forma literal. Los dos puntos de arriba se llevan a la reunión con la
  empresa de validación, junto con la pregunta del estándar ISO de su política de datos (#8).
