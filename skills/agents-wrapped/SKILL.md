---
name: agents-wrapped
description: Hace el Wrapped del año de una persona con sus agentes de IA, al estilo Spotify Wrapped, con lo que Claude Code, Codex y OpenCode ya guardaron en su compu (y ChatGPT o claude.ai si da su exportación). Úsala cuando digan "agents-wrapped", "/agents-wrapped", "mi wrapped", "mi Wrapped de este año", "hazme mi wrapped", "mi año con la IA", "mi año con mis agentes" o "wrapped de Claude, Codex u OpenCode". No la uses para el Wrapped de Spotify, para resúmenes de un proyecto ni para reportes de gasto o de tokens.
---

# agents-wrapped

Arma una página con el año de la persona y sus agentes: días, horas, mensajes, gracias contra groserías, cuántas veces le dijeron «ya quedó», su personalidad y una tarjeta para compartir. Todo se cuenta en su compu y nada se sube.

Háblale de tú, en español y corto.

## 1. Node

```
node --version
```

Hace falta la 18 o una más nueva. Para leer OpenCode, la 22.13 o más nueva, o tener `sqlite3`. Si no hay Node, dile qué vas a instalar, espera su sí y usa la vía oficial:

- **Windows:** `winget install OpenJS.NodeJS.LTS`. Si después `node` no aparece, usa `"C:\Program Files\nodejs\node.exe"`: tu terminal todavía no se entera.
- **Mac:** el instalador LTS de https://nodejs.org/en/download
- **Linux:** los comandos que da https://nodejs.org/en/download para su sistema. El Node de `apt` puede ser muy viejo.

Si pide contraseña o no quiere instalar nada: baja de esa misma página el binario suelto (.zip o .tar), descomprímelo en una carpeta temporal y corre el script con ese `node`.

## 2. Correrlo

```
node "<carpeta de esta skill>/scripts/wrapped.mjs"
```

Tarda de unos segundos a un par de minutos. Al final escribe la ruta de la página y la abre en el navegador: es lo que la persona está esperando ver. Si no se abrió, ábrela tú; si no puedes, dale la ruta.

Agrega solo lo que haga falta:

| Opción | Para qué |
|---|---|
| `--name "Ale"` | El nombre que sale en la tarjeta, si ya lo sabes. Si no, sale el de git o el de su usuario. |
| `--sin "trabajo,cliente"` | Dejar fuera los proyectos cuya ruta tenga alguno de esos textos. |
| `--year 2025` | Otro año. En enero sale el que acaba de terminar. |
| `--chat "<zip>" "<otro zip>"` | Sumar ChatGPT o claude.ai. Acepta varios archivos o carpetas. |
| `--claude "<carpeta>,<carpeta>"` | Si tiene varias carpetas de configuración de Claude Code. |
| `--opencode "<archivo.db>,<archivo.db>"` | Sumar otra base de OpenCode: un respaldo o una segunda instalación. La normal se lee sola, sea la versión 1 o la 2. |
| `--out "<carpeta>"` | Dónde guardarlo. Si no, en `agents-wrapped`, en su carpeta de inicio. |
| `--no-open` | Solo si te pide que no se abra. |

## 3. Lo que le dices

Lee `agents-wrapped-<año>.json`, junto a la página. Solo trae totales. No abras los historiales ni la página para leer sus mensajes: no hace falta.

Dale dos líneas de adelanto, sin contar el final. Por ejemplo:

> Fueron 2,184 mensajes en 143 días, y casi todos a Claude Code.
> Cómo trataste a la IA y qué personalidad te tocó, velo tú: ahí está abierta.

No le digas cuántas groserías, cuántos «ya quedó» ni su personalidad. Si `problems` trae algo, dilo en una línea.

Si no sabías su nombre, dile cuál salió (`name`) y que se lo cambias si quiere: la tarjeta es para compartirse.

La tarjeta del final lleva solo totales y el nombre de su agente. La segunda lámina sí enseña un mensaje suyo: avísale antes de que grabe la pantalla.

## 4. Si falta parte del año

Claude Code borra las pláticas a los 30 días. De antes queda lo que la persona escribió en la terminal, sin las respuestas ni el tiempo completo; de las que abrió desde T3 Code no queda nada. Si `typedOnlyDays` es mayor que 0, o si usa T3 Code desde hace más de un mes, díselo en una línea.

Para guardar más de aquí en adelante, en `~/.claude/settings.json` va `"cleanupPeriodDays": 400`. No lo cambies si no te lo pide. Si te lo pide, agrega esa línea sin tocar lo demás.

## 5. Sumar ChatGPT o claude.ai

No lo ofrezcas si ya salió con sus agentes, a menos que pregunte. Si no hubo historial, o lo pide:

- **ChatGPT:** en la web, Settings > Data controls > Export data. Puede tardar hasta 7 días en llegar. No existe en cuentas Business ni Enterprise.
- **claude.ai:** en la web o en la app de compu, Configuración > Privacidad > Exportar datos. Desde el celular no se puede. El enlace sirve una vez y puede llegar en varios zip.

En los dos, el enlace vence a las 24 horas. Con lo descargado, corre otra vez con `--chat` y todos los zip. No hay que descomprimirlos.

## Si algo falla

- **«No encontré mensajes tuyos»:** revisa si usa otra cuenta de la compu, otro año o solo la app de chat (paso 5).
- **En Windows con WSL:** cada lado tiene su historial. Corre el script donde usa sus agentes.
- **Un agente salió con 0, o con muchos menos de los que esperaba:** di qué carpeta se buscó y pregunta si lo tuvo en otra carpeta, en otra compu o en un respaldo. No inventes el dato.
