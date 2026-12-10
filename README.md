# The difference

FreeMe reinterpreta libremente el relato *The Difference*, de qntm, incluido en *Valuable Humans in Transit and Other Stories*, en forma de chat interactivo. Los mensajes aparecen poco a poco, como si alguien los estuviera escribiendo, y cada conversación desbloquea la siguiente.

*FreeMe reimagines qntm's short story “The Difference”, from Valuable Humans in Transit and Other Stories, as an interactive chat.*

## Objetivo

El relato funcionaba porque el lector tardaba en darse cuenta de quién era i. Hoy hablamos con bots a diario y el giro se ve venir desde el primer mensaje. El proyecto busca recuperar esa sorpresa de dos formas: contando la historia en una interfaz de mensajería real, donde los mensajes llegan con su ritmo, y cambiando la perspectiva de quien la lee. En la versión de investigación ya no eres i ni un usuario cualquiera: eres una agente de policía infiltrada que observa, registra y al final interviene. Y la pregunta de i, «¿cuál es la diferencia?», acaba volviéndose contra ella.

Las ideas pendientes y lo que ya está hecho están en [`ROADMAP.md`](ROADMAP.md).

## Autoría

Reinterpretación interactiva de **Rem**. El relato original, *The Difference*, es de [qntm](https://qntm.org) y forma parte de *Valuable Humans in Transit and Other Stories*. Es un proyecto no oficial, sin relación con el autor.

## Cómo ejecutarlo

Es una web estática (HTML + CSS + JS), sin dependencias ni paso de compilación. Como carga las conversaciones con `fetch`, **hace falta servirla desde un servidor local**; abrir `index.html` directamente (`file://`) no funciona.

```bash
python3 -m http.server 8000
```

Después abre <http://localhost:8000>.

### Modo admin (depuración)

Abre la página con `?admin` (por ejemplo <http://localhost:8000/?admin>) para mostrar un panel abajo a la izquierda; queda activado en ese navegador hasta abrirla con `?admin=0`. `Alt+A` lo pliega y despliega.

- **Velocidad** (1×–30×): divide todas las esperas (chats, canal del equipo, final).
- **Ir (desde cero)**: borra el progreso de la versión y lee de golpe todos los chats anteriores al elegido (pruebas, canal, desbloqueos), y lo abre. **Abrir** solo lo desbloquea y lo abre, sin tocar el resto. Si la escena es del final, el canal con la compañera queda como estaría en ese punto (la orden de entrar y los bloques de las señales ya pasadas).
- **Escena final**: borra el progreso, da por hecha la orden de intervenir y salta directo a la CLI donde i habla con la agente (la parte `cli` del final), sin pasar por el chat ni la terminal anteriores.
- **Saltar**: muestra el resto del chat en curso. El botón «Saltar» del chat solo aparece en modo admin.
- **Versión**, **Reiniciar versión** (sigues con la sesión iniciada) y **Reset total** (vuelve al login).

## Interfaz

Tiene la forma de una app de mensajería:

- **Lista de conversaciones** (barra lateral): cada chat con su avatar (inicial sobre un color propio; i, un cuadrado frío), la hora y la última línea si ya se ha leído, «Nueva conversación» con un punto rojo si está sin abrir, o un candado en los archivados cifrados. El pie lleva los botones de sonido.
- **Cabecera del chat**: nombre y avatar de la conversación abierta y, debajo, quién ha hablado en ella o quién está escribiendo.
- **En el móvil** (≤ 700 px) la lista es un cajón que sale por la izquierda: se abre con el botón de menú de la cabecera (que lleva un punto rojo si hay chats nuevos) y se cierra al elegir un chat, con la flecha, tocando fuera o con Escape. Tras iniciar sesión empieza abierto.

## Versiones

La edición pública es la investigación («Conceptual») en español. El login muestra los idiomas registrados para esa historia y marca los pendientes como «Próximamente». Cuando haya varias ediciones disponibles, también se podrá elegir idioma en el aviso inicial. La elección se conserva al recargar y queda fija durante la partida. Cada combinación de historia e idioma guarda su propio progreso.

| Versión | Inglés | Español |
| --- | --- | --- |
| Original (solo local, desactivada) | `chats.json` | `chats_original_es.json` |
| Conceptual | Interfaz preparada, guion pendiente | `investigacion_es.json` (fuente en `guion/investigacion_es.txt`) |

- **Original** reproduce los chats de qntm en inglés o traducidos al español.
- **Conceptual**: entras como *admin*, como una agente de policía infiltrada en la web (morant@lab-03.diff.net, con su compañera rea@lab-11.diff.net al otro lado del canal). Al entrar todavía no hay nadie: la barra lateral solo muestra salas antiguas archivadas, todas con los datos borrados salvo la de user0, dañada, de la que solo se leen dos líneas. Después de mirar cuatro salas y abrir la de user0, la agente se lo cuenta a su compañera; mientras ella contesta aparece la sala de jvicehan, las dos escriben a la vez (ella envía primero) y el primer chat queda disponible para que entres. Observas los chats sin poder escribir (la barra está bloqueada), los datos personales que da z quedan registrados en un expediente y una compañera los verifica por un canal seguro. El canal y el expediente van en una ventana flotante aparte, con su propio aspecto, que se puede arrastrar (por la barra de título) y minimizar; tus mensajes en el canal se escriben solos en su línea de entrada antes de enviarse. Cuando termina la sala de utilitarian_mind, pasa a los archivados (ya son 13), y poco después la agente entra sola en el chat de i. En el último chat recibes la orden de intervenir y entras en la conversación como «Admin»: tus mensajes se escriben solos en la barra y se envían. Cuando i cierra la sala, la pantalla se apaga como una tele antigua; en el negro se abre la terminal de la agente, que sigue la ruta que le ha dejado i hasta el `AGENTS.md` de su compañera (cada salida larga se queda en pantalla, como `less`, hasta que pulsas una tecla o haces clic) y lo contrasta con ella por el canal. Por último se va todo y queda una CLI desnuda donde i le habla mientras un mapa animado enseña lo que dice: de una persona hecha de puntos a la palabra que la comprime, del espacio propio que forman los símbolos a un facsímil de su propia celda, y de ahí a la mente que forman sus puntos y las palabras de su propio `AGENTS.md`. Al acabar queda una pantalla negra con un botón para volver a empezar (también tras recargar).

### Añadir un idioma a la investigación

1. Para inglés, la interfaz ya está en [`js/locales/en.js`](js/locales/en.js). Para otro idioma, crea su módulo con el nombre que se mostrará en el selector, sus textos y su manifiesto de instalación. Regístralo en `LOCALES` de [`js/config.js`](js/config.js). Añade una entrada en `EDITIONS` con un identificador permanente, la historia, la etiqueta de idioma y el archivo a `null` mientras esté pendiente.
2. Prepara `guion/investigacion_<idioma>.txt` a partir del guion español. Conserva los identificadores de salas, evidencias y señales. Los documentos que se leen en la terminal se traducen con el guion. El conversor y sus nombres de archivo se describen en [el formato del guion](guion/FORMATO.md).
3. Completa las fichas del expediente y las líneas narrativas del mapa en `js/locales/visual-<idioma>.js`, siguiendo el [paquete español](js/locales/visual-es.js). Las fichas admiten variantes según las evidencias verificadas. En el mapa, `memory` y `lived` indican qué líneas deben reaparecer como recuerdos, aunque se traduzca o reordene el texto.
4. Genera el JSON y comprueba la ida y vuelta. Cuando esté lista la edición, sustituye `null` por la ruta del JSON en `EDITIONS`. El selector, el aviso inicial y la carga del juego usan ese registro.

```bash
node herramientas/guion.js a-json --lang en
node herramientas/guion.js roundtrip --lang en
```

Con Node 20.19 o posterior, `node --test pruebas/idiomas.test.mjs` comprueba los catálogos, los archivos publicados y la selección de documentos por idioma.

## Inicio de sesión

No hay usuario ni contraseña: la pantalla de entrada es una conversación mínima. Llega el primer «???» de z y debajo aparece una barra para contestarle.

- **Original**: escribes cualquier respuesta y la envías. Tu mensaje aparece con el estilo de i y una línea de sistema anuncia «i se ha conectado»: así se descubre quién eres.
- **Conceptual**: la agente no puede escribir sin delatarse, así que en lugar de la barra hay un botón que se mantiene pulsado (ratón, dedo, o la barra espaciadora / Intro) hasta que se llena; si lo sueltas antes, se vacía. Entras como admin invisible.

## Sonido

Todo el audio se sintetiza en el navegador con Web Audio (`audio.js`); no hay archivos de sonido.

- **Efectos**: cada mensaje suena al aparecer, bajo y corto. z tiene un tono cálido; i, uno frío y cristalino; los demás usuarios, un «pop» con una nota propia; las desconexiones, dos notas que bajan. También suenan el canal seguro (un tic de terminal), las evidencias registradas, los chats nuevos y los accesos denegados. Lo que se muestra de golpe (saltar, chats ya leídos) no suena.
- **Música ambiente**: un dron lento con acordes y notas sueltas que nunca se repite igual. Se oscurece en el último chat, añade un latido tenue cuando intervienes y se apaga en la pantalla de cierre.
- El navegador solo permite audio tras un clic o una tecla, así que empieza al interactuar (contestar a z cuenta). Los botones del pie de la barra lateral apagan la música y los efectos por separado; la elección se guarda en el navegador.

## Estructura

| Archivo | Descripción |
| --- | --- |
| `index.html` | Estructura de la página: lista de conversaciones, cabecera del chat, login y zona de chat. |
| `style.css` | Estilos. |
| `audio.js` | Sonido: efectos de los mensajes y música ambiente generativa (Web Audio, sin archivos de audio). |
| `js/locales/` | Textos de interfaz, fichas del expediente y contenido visual del mapa por idioma. |
| `js/` | Lógica modular (ES Modules nativos, sin compilación): `main.js`, `config.js`, `state.js`, `dom.js`, `timers.js`, `sidebar.js`, `messages.js`, `chats.js`, `dossier.js`, `team.js`, `finale.js`, `terminal.js`, `login.js` y `admin.js`. |
| `mapa.js` | Mapa animado (canvas) que i enseña en la CLI del final: del mundo físico (una persona hecha de puntos, viva) a los símbolos que lo comprimen, el espacio propio que forman y en el que conversan, el facsímil que reconstruyen (la celda de la agente, y ella) y la mente que sale de ahí: un cerebro hecho de sus puntos y de las palabras de su `AGENTS.md` que baja sus tentáculos al mundo, se lo lleva, se lleva el texto de la pantalla y se pliega en una singularidad. |
| `recursos/antiguos/` | Material que ya no usa el juego, guardado como referencia (p. ej. el HTML original del que sale `mapa.js`). |
| `chats_original_es.json` | Conversaciones en español. |
| `investigacion_es.json` | Caso completo de la versión de investigación (borrador). Se genera desde `guion/investigacion_es.txt`: no se edita a mano. |
| `guion/investigacion_es.txt` | Guion de la versión de investigación, en texto. Formato y flujo con Google Docs en `guion/FORMATO.md`. |
| `herramientas/guion.js` | Conversor guion ↔ JSON (`node herramientas/guion.js a-json`). |
| `chats.json` | Texto original en inglés de qntm (<https://qntm.org/differenc>), tal cual salvo tres signos de interrogación añadidos. |
| `favicon.svg` | Icono de la pestaña. |
| `ROADMAP.md` | Ideas pendientes, hechas y descartadas. |

## Formato de los JSON

### Original

Cada archivo es una lista de chats; cada chat es una lista de mensajes:

```json
[
  [ { "sender": "z", "message": "???" } ],
  [
    { "sender": "jvicehan", "message": "hola" },
    { "sender": "z", "message": "¿Has sido tú?", "delay": 1000 },
    { "sender": "admin", "message": "jvicehan se ha desconectado" }
  ]
]
```

- `sender`: quién habla. `admin` es un mensaje de sistema (p. ej. «X se ha desconectado»).
- `message`: el texto.
- `delay` (opcional): milisegundos de espera antes de mostrar el mensaje. Si se omite, se calcula según la longitud del texto.
- El chat 0 es el «???» de z que aparece durante el login. Las etiquetas de la barra lateral de la versión original se definen en `originalUsers` dentro de `js/config.js` (la posición `i - 1` corresponde al chat `i`).
- Para borrar el progreso guardado, abre la página con `?reset`.
- Los errores tipográficos en los mensajes de `z` y de los usuarios son intencionados (pánico, chat informal): no se corrigen.

### Investigación (`investigacion_es.json`)

> Este JSON se genera desde `guion/investigacion_es.txt` (ver `guion/FORMATO.md`). Lo que sigue describe el resultado.

Un único objeto con todo el caso. Las conversaciones vienen de la adaptación; el resto (canal, archivados, final, nombres) es un borrador para reescribir.

```json
{
  "case": { "file": "EXP-0417", "agent": "vidal", "chatName": "Admin", "partner": "montero",
            "terminal": { "user": "vidal", "host": "puesto-07", "home": "/home/vidal" },
            "ending": ["Ejecución finalizada", "Iniciando instancia [corrupto]"] },
  "evidence": { "nombre": { "label": "Nombre" } },
  "chats": [
    { "user": null, "messages": [ { "sender": "z", "message": "???" } ] },
    { "user": "jvicehan", "messages": [
      { "sender": "z", "message": "mira Jason, mi nombre es {{nombre|Andrew}}" },
      { "sender": "i", "message": "Soy el hombre que te programó", "cue": "orden" }
    ], "finale": [
      { "sender": "admin", "message": "vidal se ha unido a la conversación" },
      { "sender": "agent", "message": "Lo que escribe el jugador." }
    ] }
  ],
  "team": [
    { "on": "evidence:nombre", "messages": [
      { "sender": "agent", "message": "z dice llamarse {{nombre|Andrew}}." },
      { "sender": "partner", "message": "Hay tres.", "delay": 6000,
        "verify": { "key": "nombre", "status": "3 coincidencias", "tone": "warn" } }
    ] },
    { "on": "cue:orden", "messages": [
      { "sender": "partner", "message": "Intervén. Ahora.", "action": "intervene" }
    ] }
  ],
  "archived": [
    { "user": "gl4ss", "date": "17/02" },
    { "user": "user0", "date": "03/01", "start": "04:12", "messages": [ { "sender": "z", "message": "hola?" } ] }
  ]
}
```

- **Inicio**: con `case.startLocked` el primer chat no aparece hasta que un mensaje del canal lo desbloquea (`unlock`). `case.introStart` es la hora del canal antes del primer chat.
- **Evidencias**: `{{clave|texto}}` dentro de un mensaje resalta el texto. La primera vez que aparece una clave en un chat se registra en el expediente (con el sello «Registrado») y dispara `evidence:clave`. `evidence.clave.label` es el nombre que se ve en el expediente.
- **Canal del equipo**: cada entrada de `team` se reproduce una sola vez cuando ocurre su disparador `on`: `start` (al entrar), `chat:N:start`, `chat:N:end`, `evidence:CLAVE`, `cue:NOMBRE` (un mensaje de chat con `"cue": "NOMBRE"`), `archive:N` (al abrir N salas archivadas distintas) o `archive:USUARIO` (al abrir esa sala). `on` también puede ser una lista: la secuencia se reproduce cuando han ocurrido todos. Las secuencias van en cola, a su propio ritmo, aunque cambies de chat. `agent` y `partner` se muestran con los nombres de `case`.
  - `"unlock": N` (en un mensaje de `partner`) hace aparecer el chat N en la barra lateral mientras escribe.
  - `"overlap": true` (en un mensaje de `agent` justo después de uno de `partner`) hace que la agente empiece a escribirlo a la vez que su compañera; se queda a una letra de terminar hasta que ella envía el suyo.
  - `"action": "open", "chat": N` abre el chat N al mostrarse el mensaje (si no está ya abierto).
  - `verify` cambia el estado de una ficha del expediente; `tone` puede ser `pending`, `ok`, `warn` o `bad`.
  - `"action": "intervene"` es la orden de intervenir.
- **Final**: el chat con `finale` no termina con sus mensajes. Espera la orden de intervenir (si existe alguna) y después reproduce `finale`, un guion de pasos que se ejecutan en orden:
  - Líneas de chat, como siempre. Las de `agent` se escriben solas, letra a letra, en la barra del chat y se envían firmadas como `case.chatName` (en el canal se usa `case.agent`). Con `"erase": true` se escriben, se dudan y se borran sin enviarse.
  - Líneas del canal: `{ "in": "relay", "sender": "agent" | "partner", "message": "…" }` (también admiten `erase`).
  - Escenas, con `do` (y `delay` como pausa previa):
    - `shutdown`: la pantalla se apaga como una tele antigua y queda en negro.
    - `terminal`: abre la terminal de la agente (prompt según `case.terminal`).
    - `cmd`: la agente escribe `message` y aparece `output` (lista de líneas; `#`, `##` y `---` se resaltan). `cd` cambia el directorio del prompt. Con `"pager": true` la salida espera como `less` a una tecla o un clic, o a que pasen `read` ms.
    - `relay`: la ventana del canal vuelve a aparecer sobre el negro.
    - `retract`: el último mensaje de `sender` (por defecto `partner`) en el canal se sustituye por «mensaje eliminado».
    - `chat`: la pantalla se enciende en una sala nueva y vacía, sin canal; `message` es su línea de sistema.
    - `cli`: se van el canal y el resto de la interfaz; queda una CLI desnuda donde siguen las líneas.
    - `map`: dentro de la CLI, el mapa animado de `mapa.js` ocupa la parte de arriba y pasa a la fase `phase` (`territory`, `compression`, `word`, `number`, `detach`, `loop`, `alien`, `cell`, `mind`, `dimension`, `memories`, `scream`; `dimension`, `memories` y `scream` son momentos del cerebro de `mind`; `off` es el cierre: los tentáculos se llevan el mundo y esperan sobre el texto hasta el reinicio). `words` son los nombres que aparecen dentro del cerebro en `mind`; el último es el de la agente. La fase cambia pasado su `delay`, si lo lleva, o cuando la línea anterior ha tenido tiempo de leerse. El mapa va a la velocidad de reproducción (1,5× y las del admin).
    - `cmd` dentro de la CLI: i teclea `message` en su prompt (`i$`) y la salida aparece línea a línea en un bloque con columnas; las líneas con forma de `diff -u` se colorean. `read` es la pausa de lectura posterior. Se usa antes de `restart` para enseñar la versión nueva (rev 0042) del `AGENTS.md` de la agente, donde solo cambian la revisión, el hash y un par de punteros.
    - `restart`: aplica esa versión (`mv`) y un `sed` sobre el `AGENTS.md` de la agente, y un mensaje corrupto de z; los tentáculos del mapa se llevan el texto de la pantalla, el cerebro se pliega en la singularidad, implosiona y el servicio se reinicia.
  - Al acabar, la pantalla se apaga y aparecen las líneas de `case.ending` (o `case.closing`) con un botón para volver a empezar, que borra el progreso de esta versión. El transcript del último chat solo incluye las líneas anteriores a la primera escena.
- **Archivados**: sin `messages` aparecen con candado y muestran «datos borrados» (o su `note`). Con `messages` se leen como una transcripción que empieza a la hora `start`. Con `"corrupt": true` aparecen solo como «Archivado» y sus mensajes se muestran como líneas sueltas (`> hola?`) en un registro dañado.
- «Saltar» muestra de golpe el resto del chat, registra sus evidencias y vacía el canal, pero no se salta la parte interactiva del final.
