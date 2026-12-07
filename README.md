# The difference

Adaptación de *The Difference*, relato de *Valuable Humans in Transit and Other Stories* (Qntm), a una pequeña aplicación web con aspecto de chat. Los mensajes aparecen poco a poco, como si alguien los estuviera escribiendo, y cada conversación desbloquea la siguiente.

*A small static web app that plays the short story "The Difference" (from Valuable Humans in Transit and Other Stories) as a chat.*

## Cómo ejecutarlo

Es una web estática (HTML + CSS + JS), sin dependencias ni paso de compilación. Como carga las conversaciones con `fetch`, **hace falta servirla desde un servidor local**; abrir `index.html` directamente (`file://`) no funciona.

```bash
python3 -m http.server 8000
```

Después abre <http://localhost:8000>.

## Versiones

En la pantalla de login se elige la versión, que queda fija hasta volver a empezar:

- **Español · adaptación** (`chats_es_adaptacion.json`).
- **English · original** (`chats.json`).
- **Español · investigación** (`investigacion_es.json`): entras como *admin*, como una agente de policía infiltrada en la web. Observas los chats sin poder escribir (la barra está bloqueada), los datos personales que da z quedan registrados en un expediente y una compañera los verifica por un canal seguro. El canal y el expediente van en una ventana flotante aparte, con su propio aspecto, que se puede arrastrar (por la barra de título) y minimizar; tus mensajes en el canal se escriben solos en su línea de entrada antes de enviarse. En el último chat recibes la orden de intervenir y escribes tú (cualquier tecla va revelando el guion; Enter lo completa y luego lo envía).

## Inicio de sesión

La pantalla de login pide usuario y contraseña. La pista está en la propia página:

<details>
<summary>Spoiler: credenciales</summary>

- Adaptación y original: usuario `i`, contraseña `z`.
- Investigación: usuario `admin`, contraseña `z` (provisional).

</details>

## Estructura

| Archivo | Descripción |
| --- | --- |
| `index.html` | Estructura de la página: barra lateral, login y zona de chat. |
| `style.css` | Estilos. |
| `script.js` | Lógica: login, barra lateral, versiones, reproducción de los chats y, en la versión de investigación, evidencias, canal del equipo, archivados y final interactivo. |
| `chats_es_adaptacion.json` | Conversaciones en español (idioma por defecto). |
| `investigacion_es.json` | Caso completo de la versión de investigación (borrador). |
| `chats.json` | Texto original en inglés de qntm (<https://qntm.org/differenc>), tal cual salvo tres signos de interrogación añadidos. |
| `favicon.svg` | Icono de la pestaña. |

## Formato de los JSON

### Adaptación y original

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
- El chat 0 es el «???» de z que aparece durante el login. Las etiquetas de la barra lateral se definen en `LANGS` dentro de `script.js` (`users[i - 1]` es la del chat `i`).
- Para borrar el progreso guardado, abre la página con `?reset`.
- Los errores tipográficos en los mensajes de `z` y de los usuarios son intencionados (pánico, chat informal): no se corrigen.

Para añadir otro idioma, crea su JSON con el mismo orden de chats y regístralo en `LANGS` (`script.js`) junto con las etiquetas de la barra lateral y una opción en el selector de `index.html`.

### Investigación (`investigacion_es.json`)

Un único objeto con todo el caso. Las conversaciones vienen de la adaptación; el resto (canal, archivados, final, nombres) es un borrador para reescribir.

```json
{
  "case": { "file": "EXP-0417", "agent": "vidal", "partner": "montero", "closing": "Conexión cerrada por el host" },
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

- **Evidencias**: `{{clave|texto}}` dentro de un mensaje resalta el texto. La primera vez que aparece una clave en un chat se registra en el expediente (con el sello «Registrado») y dispara `evidence:clave`. `evidence.clave.label` es el nombre que se ve en el expediente.
- **Canal del equipo**: cada entrada de `team` se reproduce una sola vez cuando ocurre su disparador `on`: `start` (al entrar), `chat:N:start`, `chat:N:end`, `evidence:CLAVE` o `cue:NOMBRE` (un mensaje de chat con `"cue": "NOMBRE"`). Las secuencias van en cola, a su propio ritmo, aunque cambies de chat. `agent` y `partner` se muestran con los nombres de `case`.
  - `verify` cambia el estado de una ficha del expediente; `tone` puede ser `pending`, `ok`, `warn` o `bad`.
  - `"action": "intervene"` es la orden de intervenir.
- **Final**: el chat con `finale` no termina con sus mensajes. Espera la orden de intervenir (si existe alguna) y después reproduce `finale`. Las líneas `agent` las escribe el jugador; las demás se animan como siempre. Al acabar aparece la pantalla de cierre (`case.closing`).
- **Archivados**: sin `messages` aparecen con candado y muestran «acceso denegado» (o su `note`). Con `messages` se leen como una transcripción que empieza a la hora `start`.
- «Saltar» muestra de golpe el resto del chat, registra sus evidencias y vacía el canal, pero no se salta la parte interactiva del final.
