# Trabajo en Equivalencias académicas

## Coordinación

- Para revisiones de seguridad, arquitectura, `/code-review`, `/security-review` y PR, aplicá [REVIEW.md](REVIEW.md).
- Confirmá el alcance, la rama base y las rutas vigentes. Conservá los cambios ajenos. Mantené las fichas internas, fuentes, datos de personas, credenciales y evidencias fuera del repositorio público.
- Si falta la ficha del caso de uso (CU), pedí sus criterios y reglas al responsable. No inventes permisos, relaciones académicas ni decisiones de publicación.

## Trabajo por caso de uso

1. Identificá el CU, sus reglas, riesgos y actores. Enumerá los recorridos autorizados, las variantes adversas y los criterios de aceptación observables.
2. **Escribí las pruebas antes del código de producto.** Cubrí cada criterio con al menos una prueba. Preferí recorridos completos en navegador o solicitudes HTTP a Supabase (REST/RPC) con PostgreSQL real y permisos del actor. Verificá también el estado persistido. Reservá las unitarias para reglas puras: una unitaria en verde no demuestra que el CU funcione.
3. Mostrale a Agustín el plan y, en pocas líneas por prueba, nombre, criterio y qué verifica. Esperá la aprobación explícita del plan y de la lista antes de implementar.
4. Ejecutá las pruebas en un entorno aislado con datos ficticios. Nunca pruebes escrituras en producción. Para cada cambio nuevo, demostrá el fallo esperado antes de implementarlo. Si pasa, revisá los datos y la prueba. Si el comportamiento ya existía, documentalo como regresión y demostrá que la prueba detecta su ruptura en una copia aislada. Un fallo de preparación no cuenta.
5. Implementá el cambio y repetí las mismas pruebas y las regresiones afectadas. **No modifiques ni debilites pruebas aprobadas para que pasen**: no cambies aserciones, esperas o datos, ni las saltees o marques pendientes. Si necesitás corregir una prueba, frená, explicale a Agustín el motivo, lo esperado y lo observado, y pedí nueva aprobación.
6. Aplicá la revisión que corresponda. Al cerrar, registrá en la ficha cada criterio, su prueba, el comando reproducible, resultado y referencia a la evidencia privada. Indicá el riesgo residual y la decisión del responsable. Sin ejecución no hay verificación.

## Formato del plan de iteración

1. Objetivo, CU, alcance, riesgos y criterios.
2. **Pruebas de aceptación**: nombre, criterio, qué verifica, entorno y aprobación.
3. **Implementación**: pasos, dependencias y recuperación.
4. Verificación, revisión y cierre.
