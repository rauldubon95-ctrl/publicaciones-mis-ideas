# Evaluación de la recuperación del asistente

Antes de cambiar cómo el asistente busca o qué modelo usa, **se mide**. Este directorio guarda el
banco de preguntas y el método, para poder repetir la medición y comparar «antes» y «después».

## Qué se mide

El asistente responde con lo que el buscador le entrega. Si el pasaje que contiene la respuesta no
llega al modelo, ninguna instrucción ni modelo lo arregla. Por eso la métrica principal es:

> **¿Llega al modelo el pasaje que responde la pregunta?** (`pasaje`)

- **Preguntas específicas (28):** cada una trae una `fraseTestigo` tomada de un pasaje profundo de un
  texto. Hay acierto si esa frase aparece, normalizada (minúsculas, sin tildes), en el contexto que
  recibe el modelo **y** procede de uno de los textos esperados. El contexto se corta a 1 800
  caracteres por fuente, igual que hacen las skills.
- **Preguntas generales (4):** solo comprueban que el texto correcto esté entre las fuentes.
- **Fuera del corpus (1):** el asistente debe admitir que no tiene información, no improvisar.

## Resultados (diciembre de 2026)

Corpus de la prueba: 39 publicaciones propias y 101 documentos de la lista blanca, cortados en 1 574
fragmentos de ~1 250 caracteres.

| | Método anterior (inicio de cada texto) | Pasajes (texto + vectores) |
|---|---|---|
| El pasaje con la respuesta llega al modelo (28 específicas) | **3 / 28 (11 %)** | **26 / 28 (93 %)** |
| El texto correcto está entre las fuentes (28 + 4 generales) | 32 / 32 | 32 / 32 |
| Contexto medio entregado al modelo | ≈ 10 600 caracteres | ≈ 9 700 caracteres |

Lectura: el texto correcto **ya aparecía** antes, pero se le mostraba **el inicio** (los primeros
2 200 caracteres de textos de ~30 000), no el pasaje. Los pasajes arreglan eso sin aumentar el
contexto que se paga por consulta.

**Comparación de modelos** (misma recuperación para todos; 5 preguntas reales + 1 fuera del corpus):
el modelo actual (Llama 3.1 8B) ya responde con fidelidad cuando recibe el pasaje correcto, y los
cuatro modelos probados admiten que no saben ante la pregunta fuera del corpus. Los modelos
grandes dieron matices algo más ricos, pero ninguna mejora decisiva en esa muestra, con un costo de
≈ $0,001–0,002 por consulta y mayor latencia. No se cambió de modelo.

## Límites (léelos antes de fiarte de los números)

- Las `fraseTestigo` salen de los propios pasajes, así que las preguntas comparten vocabulario con
  ellos. Quien pregunta de verdad parafrasea más: **el 93 % es una cota optimista**, no una promesa.
- Dos preguntas siguen fallando (E04 y E18): ambas del mismo texto, que tiene ~40 pasajes sobre el
  mismo tema; llegan 4 pasajes de ese texto sobre el mismo argumento, pero no el de la frase testigo.
- 32 preguntas son pocas. La comparación de modelos es una muestra de 6, juzgada a mano y sin cegar.
- Se midió solo lo que estaba indexado; no se puede medir lo que falta.
- La métrica de «fundamentación» del propio asistente premia copiar el texto; no equivale a calidad.

## Cómo se ejecutó

El código real del Worker (`src/retrieval.ts`, la skill) se empaquetó con `esbuild` y se ejecutó con
una fachada mínima de `env` (D1, Workers AI y Vectorize por la API REST de Cloudflare). Así se
compara **exactamente el código que se despliega**, no una réplica. Falta un ejecutor autónomo
(script con token de API) para repetirlo sin ese conector; es una mejora pendiente.
