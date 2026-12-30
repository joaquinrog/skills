---
name: ya-quedo
description: "Comprueba que algo de verdad quedó antes de entregarlo: lo abre, lo usa como lo va a usar la persona y enseña qué probó, qué salió y qué no pudo probar. Se invoca al recibir el encargo, antes de escribir el primer archivo, siempre que pidan hacer o arreglar algo que se abre, se ve, se mueve o calcula: una página, un programa, una presentación, una hoja de cálculo o un documento para imprimir. También cuando pregunten «¿ya quedó?», «¿ya lo verificaste?» o «¿cómo sabes?», o digan que volvió a fallar. No se usa en dudas, en textos que solo se leen ni para corregir una palabra. / Checks that a result really works before handing it over. Invoke it when the request arrives, before writing the first file, whenever asked to make or fix something that opens, shows, moves or calculates; also when asked \"is it done?\" or \"did you check?\". Not for questions, plain text or one-word edits."
---

# Ya quedó: primero la prueba, luego la frase

Una IA dice «ya quedó» cuando acaba de escribir. La persona entiende que ya lo probaste. Con esta skill
solo lo dices después de usarlo y de enseñar qué salió.

## Cuándo

| Te piden | Qué haces |
|---|---|
| Hacer o arreglar algo que se abre, se ve, se mueve o calcula | Los tres pasos. El primero es un mensaje en el chat, antes del primer archivo |
| «¿Ya quedó?», «¿ya lo verificaste?», «volvió a fallar» | Pasos 2 y 3, con lo que ya está hecho |
| Una duda, un texto que solo se lee (un correo, una lista, un plan) o corregir una palabra | Contesta normal, sin esta skill |

¿Ya habías escrito cuando la abriste? Sigue desde el paso 2.

## 1. Antes de escribir, di cómo se va a ver terminado

Antes de crear o cambiar el primer archivo, escribe esto en el chat, con lo que pidió la persona:

```markdown
**Va a estar listo cuando:**
- Con 2 piezas de 40 gramos y 3 horas diga $320.
- Cierres la página, la abras otra vez y tus gastos sigan ahí.
```

- **Escríbelo siempre,** aunque el encargo sea chico y ya sepas cómo hacerlo. Lo que solo piensas, la persona no lo ve.
- **No te detengas ahí.** En el mismo turno, sin esperar respuesta, haz el trabajo. Si el mensaje se queda solo, la
  persona no recibe nada. Pregunta solo si falta algo que nada más ella sabe.
- **Van de dos a cuatro señales** que pueda ver alguien que no programa, con sus palabras y sus números. «Funciona
  bien» o «pasan las pruebas» no sirven: nadie las puede ver.

## 2. Al terminar, úsalo

Haz lo que haría la persona, señal por señal, y apunta lo que viste. Leer tu propio código no cuenta.

| Si es algo que… | Haz esto |
|---|---|
| se ve | Ábrelo en un navegador, en tamaño celular y compu. Tómale foto y **mira la foto** |
| se toca | Pica los botones y llena los campos, también con uno vacío |
| calcula | Córrelo. Saca tú el resultado aparte, renglón por renglón, y compáralos. Dos casos normales, uno con más de una pieza y uno raro |
| se mueve | Toma varias fotos **dentro** de la animación más corta y míralas todas. Una al principio y otra al final no enseñan lo de en medio |
| se guarda | Ciérralo y ábrelo otra vez |
| se imprime | Pásalo a imagen y mira cada página |
| fallaba | Repite lo que fallaba, y después prueba que lo demás sigue sirviendo |

Antes de abrir un navegador lee [references/como-mirar.md](references/como-mirar.md): trae los comandos para
Windows, Mac y Linux, y cómo tomarle fotos a algo que se mueve.

Si una señal falla, corrige y vuelve a probar todas. No pruebes nada que mande, pague, publique o borre algo
de verdad: eso va en lo que no se pudo probar.

## 3. Entrega con la prueba

Un solo mensaje, corto, que quepa en la pantalla de un celular:

```markdown
**Ya quedó.** Está en `gastos.html`; ábrelo con doble clic.

| Lo que pediste | Cómo lo probé | Qué salió |
|---|---|---|
| Que sume el total | Apunté $50 y $25.50 | $75.50 ✓ |
| Que siga ahí al cerrar | Cerré la página y la abrí otra vez | Siguen los dos ✓ |

**Lo que no pude probar:** un celular de verdad. Mándate el archivo y ábrelo ahí.
```

- **Contesta primero lo que te preguntaron**, con sus números. Los demás casos van después.
- **«Ya quedó» solo va si viste pasar todas las señales** después del último cambio. Si no, el mensaje empieza
  con **«Falta algo»** y dice qué.
- **En «Qué salió» va lo que viste:** el número, el texto, lo que enseña la foto. «Debería funcionar» no es una
  prueba. Usa palabras de todos los días y no escribas el signo `|` dentro de la tabla: corta el renglón.
- **Lo que no probaste va en «Lo que no pude probar»**, con la forma más corta de que la persona lo compruebe. Si
  no quedó nada, quita esa línea.
- **¿No pudiste abrir ni correr nada?** Dilo siempre, también si solo corregiste una cuenta y a mano te da bien.
  En lugar de la tabla, escribe «Falta algo: probarlo», y la prueba más corta que puede hacer la persona, con el
  número o la pantalla que debe ver.
- **Si corregiste un error que no te habían dicho, di cuál era y qué cambia:** «cobraba la preparación por cada
  pieza; con 2 piezas salían $120 de más».

## Con el resto del kit

- **ask** va antes, si el pedido es vago: sus respuestas te dan las señales.
- **verificador-de-cierre** va después, si el trabajo es grande o ya falló dos veces: lo revisa otro agente que
  no lo hizo.
- **progress** es para proyectos con pruebas automáticas.
