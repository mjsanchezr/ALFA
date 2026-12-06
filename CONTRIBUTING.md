# Guía de contribución — reglas para trabajar sin conflictos

Esta guía resume cómo trabajamos los cuatro en el mismo repositorio sin pisarnos.
Sale de la sección 14.4 del documento del proyecto (_Control de versiones e integración_)
y de la definición de terminado de la sección 14.1. Léela completa una vez; después
basta con la [chuleta](#chuleta) del final.

## 1. Las ramas

```
main ─────────●─────────────────●──────────  solo entregas: v1.0 (MVP), v2.0
               \               /
develop ────●───●───●───●───●───●──────────  integración: aquí llega todo
             \     /     \     /
feature/...   ●───●       ●───●              una rama por historia
```

| Rama                                        | Para qué                                        | Quién fusiona                                                                    | Cómo llega el código                      |
| ------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------- |
| `main`                                      | Versiones entregadas (v1.0 MVP, v2.0)           | **Solo Mario Sánchez** (Product Owner)                                           | PR desde `develop` (o `hotfix/*`)         |
| `develop`                                   | Integración de todo el equipo                   | Cualquiera, con 1 aprobación y CI en verde (el PO puede fusionar sin aprobación) | PR desde tu rama de historia              |
| `feature/*`                                 | Una historia de usuario                         | —                                                                                | Tus commits                               |
| `fix/*`                                     | Corrección de un error encontrado en develop    | —                                                                                | Tus commits                               |
| `hotfix/*`                                  | Corrección urgente de algo ya entregado         | —                                                                                | PR directo a `main` (y luego a `develop`) |
| `docs/*`, `test/*`, `refactor/*`, `chore/*` | Documentación, pruebas, refactor, mantenimiento | —                                                                                | Tus commits                               |

Protecciones configuradas en GitHub (no se pueden saltar):

- **Nadie hace push directo** a `main` ni a `develop`: todo entra por Pull Request.
- En `develop`, el PR necesita **1 aprobación** de otro integrante y **CI en verde**.
  Si subes commits nuevos después de la aprobación, hay que volver a aprobar.
- En `main`, **solo Mario** puede fusionar.
- **Excepción del Product Owner:** Mario (administrador del repositorio) puede fusionar sus
  propios PR a `develop` sin esperar aprobación. Igual debe entrar por PR: tampoco él puede
  hacer push directo. Para todos los demás, la aprobación es obligatoria.
- No se permite `push --force` ni borrar `main` o `develop`.
- El workflow _Reglas del PR_ rechaza el PR si la rama o el título no siguen el formato.

### Nombre de la rama

```
<tipo>/CU-0X-descripcion-corta
```

Ejemplos: `feature/CU-01-planilla-digital`, `feature/CU-03-calculo-garantia`,
`fix/CU-04-reintentos-correo`, `docs/guia-de-despliegue`.

Los únicos prefijos que acepta el workflow _Reglas del PR_ son `feature/`, `fix/`, `hotfix/`,
`docs/`, `test/`, `refactor/` y `chore/`. Un cambio del CI va en `chore/…` (por ejemplo,
`chore/ci-cache`): `ci/…` no se acepta. Hacia `main` solo pueden ir `develop` y `hotfix/…`.

## 2. El flujo de cada historia, paso a paso

```bash
# 1. Parte SIEMPRE de develop actualizado
git switch develop
git pull

# 2. Crea tu rama
git switch -c feature/CU-01-planilla-digital

# 3. Trabaja en commits pequeños
git add backend/src/modules/solicitudes
git commit -m "feat(cu-01): valida los soportes requeridos por la causal"

# 4. Antes de abrir el PR (y al menos una vez al día), trae lo nuevo de develop
git fetch origin
git rebase origin/develop          # o: git merge origin/develop, si prefieres
npm test && npm run lint           # asegúrate de que sigue todo en verde

# 5. Sube tu rama y abre el PR hacia develop
git push -u origin feature/CU-01-planilla-digital
# (después de un rebase: git push --force-with-lease, solo en TU rama)
```

6. Abre el PR en GitHub hacia **`develop`**, llena la plantilla y asigna a tu **revisor cruzado**:

   | Si trabajas en…                   | Te revisa…                                           |
   | --------------------------------- | ---------------------------------------------------- |
   | Gestión de solicitudes (CU-01)    | Gestión de empleados (comparten saldos)              |
   | Gestión de empleados (CU-03)      | Gestión de solicitudes                               |
   | Gestión de empresas (CU-02)       | Gestión de notificaciones (comparten reglas y roles) |
   | Gestión de notificaciones (CU-04) | Gestión de empresas                                  |

   Ponle al PR la etiqueta de su épica (`Gestión de solicitudes`, `Gestión de notificaciones`,
   `Gestión de empleados`, `Gestión de empresas` o `transversal`) y enlaza el issue de la historia
   con `Closes #N`. Las tareas de cada historia están en el
   [tablero de Trello](https://trello.com/b/qwdA9Ihg/alfa-plan-de-trabajo-equipo-1).

7. Cuando está aprobado y el CI en verde, fusiona con **"Squash and merge"** y borra la rama.

## 3. Las 10 reglas para no tener conflictos

1. **Trabaja solo en la carpeta de tu módulo.** Cada épica tiene la suya
   (`backend/src/modules/<modulo>/`, y sus pantallas en `frontend/src/modules/<modulo>/`).
   Si dos personas no tocan los mismos archivos, no hay conflicto. ESLint bloquea que un
   módulo importe archivos internos de otro: solo se usa su `index.ts` o `contrato.ts`.

2. **Ramas cortas y PR pequeños.** Una rama vive 1 a 3 días y un PR ideal tiene menos de
   ~400 líneas. Una historia grande se parte en varias. Mientras más vive una rama, más
   diverge de `develop`.

3. **Actualízate con `develop` todos los días** (`git fetch && git rebase origin/develop`).
   Un conflicto chico hoy es mucho más fácil que uno grande el viernes.

4. **Un PR = una historia.** No mezcles "de paso arreglé esto otro" en el mismo PR.

5. **No reformatees archivos ajenos.** El formato lo pone Prettier con la misma
   configuración para todos (`.prettierrc.json`). Activa _format on save_ en VS Code
   (el repo ya trae la configuración en `.vscode/`) y no cambies espacios, comillas ni
   saltos de línea de código que no estás tocando.

6. **Los archivos compartidos se tocan con aviso.** Estos archivos los usan todos:

   | Archivo                                 | Qué hacer                                                                                                                |
   | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
   | `docs/api/openapi.yaml`                 | Es el contrato. Avisa en el grupo, PR pequeño y solo de ese cambio, con revisión del módulo dueño y de los consumidores. |
   | `shared/src/*`                          | Igual que el contrato: cambia tipos que usan todos.                                                                      |
   | `backend/src/modules/*/contrato.ts`     | Igual que el contrato.                                                                                                   |
   | `backend/src/app.ts`, `dependencias.ts` | Solo agrega tu línea; no reordenes ni reformatees las de otros.                                                          |
   | `package.json`, `package-lock.json`     | Ver regla 8.                                                                                                             |
   | `backend/db/migrations/*`               | Ver regla 7.                                                                                                             |

7. **Migraciones de base de datos:**
   - **Nunca edites una migración que ya está en `develop`.** El modelo quedó congelado en el
     Sprint 0 (`001_modelo_inicial.sql`). Todo cambio va en una migración nueva.
   - Nómbrala con el siguiente número libre: `002_indice_solicitudes_por_area.sql`.
   - **Anuncia el número en el grupo** antes de crearla. Si al actualizarte con `develop`
     alguien ya usó tu número, renombra la tuya al siguiente.
   - Si cambias un enum, actualiza también `shared/src` y `docs/api/openapi.yaml`: la prueba
     `modelo-congelado.test.ts` falla si no coinciden.

8. **`package-lock.json` nunca se resuelve a mano.** Si hay conflicto:

   ```bash
   git checkout origin/develop -- package-lock.json   # parte del lockfile de develop
   npm install                                        # le agrega tus dependencias
   git add package-lock.json
   git rebase --continue                     # o git commit, si estabas en un merge
   ```

   Y evita agregar dependencias sin avisar: cada dependencia nueva es un cambio compartido.

9. **Nunca `git push --force` a ramas compartidas.** En tu propia rama, después de un
   rebase, usa `git push --force-with-lease` (falla si alguien más subió algo, en vez de
   borrarlo).

10. **Si el CI falla, tu PR no entra.** Arréglalo en tu rama; no pidas que se salte el check.
    Corre lo mismo que el CI antes de subir: `npm run lint && npm run typecheck && npm test`.

## 4. Si igual aparece un conflicto

```bash
git fetch origin
git rebase origin/develop
# Git se detiene y lista los archivos en conflicto
git status
```

1. Abre cada archivo en conflicto. VS Code muestra los bloques con
   _Accept Current / Incoming / Both_. Entre `<<<<<<<` y `=======` está una versión y entre
   `=======` y `>>>>>>>` la otra.
2. **Si el conflicto es en código de otro módulo, no adivines:** pregúntale a su responsable.
3. Deja el archivo como debe quedar, sin marcas `<<<<<<<`, `=======` ni `>>>>>>>`.
4. Marca como resuelto y continúa:
   ```bash
   git add <archivo>
   git rebase --continue
   ```
5. Verifica que todo sigue funcionando: `npm test && npm run lint`.
6. Sube con `git push --force-with-lease`.

¿Te perdiste? `git rebase --abort` deja todo como estaba antes de empezar.

### PR apilados (una historia que depende de otra que aún no entra)

Si la historia B necesita el código de la historia A, puedes abrir B con base en la rama de A
(`feature/A` en vez de `develop`). El CI corre igual en ambos. Dos cuidados:

1. **Fusiona en orden** (A y después B) y **antes de borrar la rama de A, cambia la base de B a
   `develop`** (_Edit_ junto al título del PR). Si la rama base se borra primero, GitHub puede
   cerrar B solo y no dejar reabrirlo.
2. Como A entra con _squash_, la rama de B todavía trae el commit original de A y va a mostrar
   conflictos. No los resuelvas a mano: deja en B solo sus propios commits.
   ```bash
   git fetch origin
   git switch feature/B
   git rebase --onto origin/develop <último-commit-de-A>   # el hash del commit de A en tu rama
   git push --force-with-lease
   ```

## 5. Mensajes de commit y títulos de PR

Usamos [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/) en español:

```
<tipo>(<ámbito>): <qué hace, en presente y minúscula>
```

| Tipo       | Cuándo                                       |
| ---------- | -------------------------------------------- |
| `feat`     | Funcionalidad nueva                          |
| `fix`      | Corrección de un error                       |
| `test`     | Solo pruebas                                 |
| `docs`     | Solo documentación                           |
| `refactor` | Cambio interno sin cambiar el comportamiento |
| `chore`    | Mantenimiento (dependencias, configuración)  |
| `ci`       | Workflows de GitHub Actions                  |

Ámbitos: `cu-01`, `cu-02`, `cu-03`, `cu-04`, `shared`, `api` (contrato), `db`, `web`, `ci`.

Ejemplos:

```
feat(cu-01): ajusta el monto aprobable al saldo disponible
fix(cu-03): corrige el cálculo de trimestres completos
test(cu-01): agrega los casos de prueba de la sección 15.1
docs(api): documenta el endpoint de cancelación
```

El **título del PR** sigue el mismo formato (se convierte en el commit al hacer squash).

## 6. Definición de terminado

Una historia está terminada cuando (sección 14.1):

- [ ] Cumple sus criterios de aceptación.
- [ ] Tiene pruebas automatizadas que pasan (cobertura: 90% en cálculo y validaciones, 60% en el resto).
- [ ] Fue revisada en un Pull Request por otro integrante (revisión cruzada).
- [ ] Está integrada en `develop` sin romper otros módulos (CI en verde).

### Cerrar issues desde el PR

GitHub solo reconoce las palabras clave **en inglés**: escribe `Closes #24` en la descripción del
PR. Con "Cierra #24" el issue **no** se cierra solo.

## 7. Entregas, hotfix y sincronización (solo el Product Owner)

**Regla de oro: `develop` siempre está igual o más adelantado que `main`.** Todo lo que llega a
`main` vuelve a `develop`.

| Situación                        | Rama                                 | Cómo se fusiona                       | Después                                 |
| -------------------------------- | ------------------------------------ | ------------------------------------- | --------------------------------------- |
| Historia nueva                   | `feature/…` → `develop`              | **Squash and merge**                  | —                                       |
| Entrega (v1.0, v2.0…)            | `develop` → `main`                   | **Create a merge commit** + etiqueta  | Render despliega `main` solo            |
| Corrección urgente en producción | `hotfix/…` (desde `main`) → `main`   | **Create a merge commit**             | La misma rama → `develop` (squash)      |
| Sincronizar `develop` con `main` | `chore/sincronizar-main` → `develop` | **Create a merge commit** (no squash) | `main` queda como ancestro de `develop` |

**Entrega.** Al cierre de cada fase, Mario abre un PR de `develop` a `main`, lo fusiona con
**"Create a merge commit"** y etiqueta la versión:

```bash
git switch main && git pull
git tag -a v1.0 -m "v1.0 — MVP"
git push origin v1.0
```

**Hotfix.** Sale de `main`, entra a `main` por PR y luego se lleva a `develop`. Si GitHub borró la
rama al fusionar, se vuelve a subir y se abre el segundo PR:

```bash
git switch -c hotfix/descripcion origin/main
# … arreglo y commits …
git push -u origin HEAD          # PR a main (merge commit)
git push -u origin HEAD          # después de fusionar, si la rama se borró
gh pr create --base develop      # el mismo arreglo, a develop
```

**Sincronizar `develop` con `main`.** Después de una entrega o un hotfix, para que los commits de
fusión de `main` también estén en `develop`:

```bash
git switch -c chore/sincronizar-main origin/develop
git merge --no-ff origin/main -m "chore: sincroniza develop con main"
git push -u origin HEAD          # PR a develop → "Create a merge commit"
```

Comprobación: `git rev-list --count origin/develop..origin/main` debe dar `0`.

## Chuleta

```bash
git switch develop && git pull                 # empezar
git switch -c feature/CU-0X-lo-que-haces       # nueva rama
git commit -m "feat(cu-0x): lo que hace"       # commits pequeños
git fetch && git rebase origin/develop         # actualizarse (a diario)
npm run lint && npm run typecheck && npm test  # lo mismo que el CI
git push -u origin HEAD                        # subir
# → PR a develop, revisor cruzado, squash and merge, borrar rama
```
