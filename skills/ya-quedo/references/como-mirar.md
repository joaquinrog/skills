# Cómo mirar una página sin abrir ventanas

Chrome y Edge funcionan igual, y Edge viene en todo Windows. Las rutas van entre comillas.

| Sistema | Programa |
|---|---|
| Windows | `"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"` |
| Mac | `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"` (o `Microsoft Edge`) |
| Linux | El primero que exista: `google-chrome`, `microsoft-edge`, `chromium` |

**Si uno no abre, prueba el que sigue** antes de darte por vencido. En Ubuntu, `chromium` suele venir de Snap: no ve
`/tmp` ni las carpetas ocultas, así que deja la página y las fotos en una carpeta normal.

## Foto en tamaño compu

```bash
<programa> --headless --user-data-dir=<carpeta-temporal> --window-size=1280,900 --virtual-time-budget=3000 --screenshot=<ruta-completa>/compu.png "file:///<ruta-completa>/index.html"
```

Pon siempre rutas completas. Después **abre la imagen y mírala**: que exista el archivo no es la prueba.

## Foto en tamaño celular

La ventana no baja de unos 500 de ancho, así que se mete la página en un marco. Guarda esto junto a la
página como `celular.html`, tómale la foto a ese archivo y bórralo al final:

```html
<!doctype html><body style="margin:0"><iframe src="index.html" style="width:390px;height:844px;border:0"></iframe>
```

Si algo se sale por la derecha, en la foto se ve cortado o sale una barra abajo.

## Picar botones y llenar campos

Copia la página a `prueba.html` y agrégale al final un `<script>` que haga lo que haría la persona y
escriba el resultado en el título. Así la prueba no toca el archivo bueno:

```html
<script>
addEventListener("load", () => {
  const escribe = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
  escribe("monto", "50"); document.querySelector("#agregar").click();
  document.title = "total: " + document.querySelector("#total").textContent;
});
</script>
```

Tómale foto a `prueba.html`, o pide el texto con `--dump-dom` en lugar de `--screenshot`.

**¿Sigue ahí al cerrar?** Abre dos veces con el mismo `--user-data-dir`: primero `prueba.html`, después otra
copia que solo lea. Tienen que estar en la misma carpeta.

## Algo que se mueve

Tomar fotos «cuando toque» no sirve: salen iguales. Hay que detener la animación en el momento exacto. Busca en
el código cuánto dura la más corta, y toma varias fotos adentro de ella. Si dura 0.6 segundos: 100, 200, 300, 400 y 500
milésimas. Míralas en orden: ahí se ven los textos encimados y los brincos.

**Si se mueve con CSS** (`transition`, `animation`), agrega esto al final de la copia, y pide
`prueba.html#100`, `prueba.html#200`…

```html
<script>
addEventListener("load", () => {
  document.querySelector("#siguiente").click(); // lo que la empieza; quítalo si empieza sola
  requestAnimationFrame(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = Number(location.hash.slice(1)); }));
});
</script>
```

**Si la mueve el programa** (`requestAnimationFrame`, GSAP), agrega esto al **principio** de la copia, antes de los
demás scripts. Lleva el reloj a mano hasta la milésima que pidas:

```html
<script>
{ let t = 0; const cola = [], hasta = Number(location.hash.slice(1)); performance.now = Date.now = () => t; requestAnimationFrame = (f) => cola.push(f);
  addEventListener("load", () => { while (t < hasta) { t += 10; cola.splice(0).forEach((f) => f(t)); } }); }
</script>
```

## Si no hay navegador, o no te deja

Dilo en «Lo que no pude probar». Leer el código no lo reemplaza.
