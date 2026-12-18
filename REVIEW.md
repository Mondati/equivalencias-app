# Revisión de Equivalencias académicas

Usá estas reglas en revisiones de seguridad, arquitectura, `/code-review`, `/security-review` y PR. Compará el cambio con los criterios del caso de uso (CU) y el contrato de datos aplicable.

## Cuándo revisar

Revisá siempre cambios de acceso, privacidad, integridad académica, publicación, concurrencia, eliminación, restauración o migraciones. Los cambios solo de documentación o redacción quedan exentos si pasan las verificaciones pertinentes. Un cambio de condición académica o de visibilidad no es solo redacción.

## Prioridades, en orden

1. **Autorización.** En Gestión, cada decano opera en su facultad y cada director solo en sus carreras asignadas. Comprobá permisos por objeto y operación en servidor, políticas por fila (RLS), funciones RPC y vías anteriores. Ocultar botones no alcanza.
2. **Privacidad.** El portal de todas las facultades entrega solo información publicada y vigente. Revisá respuestas, eventos, caché, enlaces e impresión: sin borradores, notas internas, usuarios ni historial privado.
3. **Integridad académica.** Verificá planes, resoluciones, pertenencia y conjuntos completos de materias, condiciones y tipo de reconocimiento. Un error no puede dejar vínculos parciales ni alterar orígenes compartidos.
4. **Publicación y versionado.** Verificá las transiciones entre borrador, publicado, archivado y papelera. La revisión vigente sigue visible hasta el reemplazo atómico por otra completa y válida.
5. **Concurrencia.** Evitá sobrescrituras silenciosas y duplicados por reintentos. Las ediciones independientes deben poder coexistir. Dos bajas simultáneas no pueden dejar al sistema sin administrador.
6. **Eliminación y recuperación.** Revisá dependencias, restauración como borrador y controles para borrar definitivamente: permiso general, respaldo, confirmación y ausencia de referencias activas.
7. **Migraciones.** Agregá migraciones SQL nuevas; no edites las ya aplicadas. Verificá identificadores, relaciones, orden, autoría y recuperación, además de los totales.
8. **Autenticación y secretos.** Google identifica; el servidor autoriza y revalida tras una baja. Protegé credenciales, claves privilegiadas, sesiones y tokens en cliente, registros y evidencias.
9. **Auditoría.** Comprobá actor, ámbito histórico, fecha y cambios, incluso tras bajas o reasignaciones. Restringí los eventos de usuarios a administración general.
10. **Portal estudiantil.** Contrastá el contrato de las respuestas públicas con consulta, mapa, lista, simulador e impresión: mismo plan, materias y condiciones.
11. **Rendimiento y disponibilidad.** Revisá consultas, transferencia, límites de Supabase y caché. Si no se confirma vigencia, informá indisponibilidad sin recuperar datos retirados.
12. **Experiencia y accesibilidad.** Español rioplatense, WCAG 2.2 AA, foco visible y recuperable, teclado, zoom, avisos accesibles y uso desde el celular.

## Cómo informar

| Severidad | Criterio |
|---|---|
| Alta | Pérdida de datos, acceso indebido, exposición privada o información académica incorrecta presentada como vigente. |
| Media | Comportamiento distinto del CU sin impacto alto. |
| Baja | Riesgo menor o deuda acotada. |
| Detalle | Estilo, nombres o redacción. |

- Ordená por severidad. Cada hallazgo de comportamiento requiere `archivo:línea`, rol y condiciones iniciales, pasos para reproducirlo, resultado esperado, observado e impacto. Sin evidencia, plantealo como duda.
- Informá como máximo cinco detalles. Omití lo que ya detectan las pruebas o el compilador.
- En una segunda vuelta revisá solo el diff nuevo desde la revisión anterior. No repitas hallazgos resueltos o descartados por Agustín.
