<p align="center">
  <img src="../../assets/agents-wrapped/logo.png" width="136" alt="">
</p>

<h1 align="center">agents-wrapped</h1>

<p align="center">
  Tu año con la IA, al estilo Spotify Wrapped.<br>
  Lee lo que Claude Code, Codex y OpenCode ya guardaron, y lo cuenta en tu compu.
</p>

<p align="center">
  <a href="https://joaq.mx/ia/wrapped/"><b>Guía paso a paso → joaq.mx/ia/wrapped</b></a>
</p>

<p align="center">
  <img src="../../assets/agents-wrapped/laminas.jpg" width="100%" alt="Cinco láminas: 143 días usaste la IA; 3 gracias contra 47 groserías; Mi año con la IA, 2026; 312 veces te dijo «ya quedó»; tu personalidad, Mecha corta">
</p>
<p align="center"><sub>Los números de esta imagen son inventados.</sub></p>

## Haz el tuyo

**1. Instálala.** Pégale esto a tu agente:

```text
Instala las skills de github.com/joaquinrog/skills siguiendo su INSTALL.md
```

**2. Pídele tu Wrapped.** En un chat nuevo:

```text
/agents-wrapped Hazme mi Wrapped de 2026
```

Se abre en tu navegador; si no, toca el enlace que te da. Toca para avanzar, a la izquierda para regresar y deja presionado para pausar. En la última lámina guardas la tarjeta para tus historias.

En Codex, fuera de T3 Code, empieza con `$` en vez de `/`.

¿Te atoraste, o todavía no tienes agente? Está en la [guía](https://joaq.mx/ia/wrapped/).

### Otras formas de pedirlo

**No cuentes mi trabajo.** Dile qué carpeta deja fuera:

```text
/agents-wrapped Hazme mi Wrapped de 2026. No cuentes la carpeta trabajo
```

**Solo uso ChatGPT o Claude.** Se hace con tu historial, y [aquí dice cómo pedirlo](https://joaq.mx/ia/wrapped/#chat). Puede tardar una semana.

```text
/agents-wrapped Hazme mi Wrapped de 2026 con este archivo: Descargas/mi-historial.zip
```

**Sin agente.** Con Node 18 o más nuevo (22.13 si usas OpenCode), desde esta carpeta:

```bash
node scripts/wrapped.mjs
```

## Tus datos

- Un programa cuenta en tu compu. A tu agente le llegan los totales, no tus mensajes.
- La página no se conecta a internet.
- Tus historiales solo se leen. Se escriben dos archivos, en la carpeta `agents-wrapped`: la página y un `.json` con totales.
- La segunda lámina enseña tu primer mensaje del año. La tarjeta del final no trae mensajes, proyectos ni rutas.
- Si dejas fuera una carpeta, de Codex y de algunos chats de Claude Code hay que abrir el archivo para saber de cuál es. Si es de esa, se descarta.

## Qué cuenta

| | Cómo se cuenta |
|---|---|
| **Mensajes** | Los que escribiste tú. No cuentan subagentes, `claude -p`, `codex exec`, `opencode run`, avisos del sistema ni carpetas temporales. |
| **Horas** | Los ratos con tu agente activo. Si pasan más de 10 minutos sin nada, el reloj se para. Dos sesiones a la vez cuentan una. |
| **Gracias y groserías** | En español o en inglés. También en lo que contestas cuando tu agente te pregunta con opciones. No cuentan dentro de código, entre comillas ni en texto pegado que venga marcado. «Un chingo» no cuenta: es cantidad. |
| **«Ya quedó»** | Las respuestas que lo dicen, o dicen «quedó listo», «listo», «done» o «all set». |
| **Personalidad** | Es un juego. El número que la explica sí está contado. |

De un mensaje de más de 2,000 letras solo se revisa el principio: lo demás casi siempre es algo pegado.

## Para que el del próximo año salga completo

Claude Code borra tus chats a los 30 días. De los más viejos solo queda lo que escribiste en la terminal; de T3 Code, nada. Por eso algunos números salen de menos. Mándale esto:

```text
En mis ajustes de Claude Code, pon cleanupPeriodDays en 400 para que no borre mis chats.
No cambies nada más.
```

## Dónde se probó

En Linux, con Node 24, Edge y Firefox. Windows y Mac: sin probar. Los historiales de ChatGPT y de Claude se probaron con archivos inventados.

```bash
node --test tests/*.test.mjs
```

## Créditos

Hecha a partir de [claude-wrapped](https://github.com/nateherkai/claude-wrapped), de Nate Herk (MIT, en `LICENSE`). La letra es Archivo (SIL OFL 1.1, en `assets/archivo-OFL.txt`). No es de Spotify, Anthropic, OpenAI ni OpenCode.
