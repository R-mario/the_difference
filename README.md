# The difference

Adaptación de *The Difference*, relato de *Valuable Humans in Transit and Other Stories* (Qntm), a una pequeña aplicación web con aspecto de chat. Los mensajes aparecen poco a poco, como si alguien los estuviera escribiendo, y cada conversación desbloquea la siguiente.

*A small static web app that plays the short story "The Difference" (from Valuable Humans in Transit and Other Stories) as a chat.*

## Cómo ejecutarlo

Es una web estática (HTML + CSS + JS), sin dependencias ni paso de compilación. Como carga las conversaciones con `fetch`, **hace falta servirla desde un servidor local**; abrir `index.html` directamente (`file://`) no funciona.

```bash
python3 -m http.server 8000
```

Después abre <http://localhost:8000>.

## Inicio de sesión

La pantalla de login pide usuario y contraseña. La pista está en la propia página (`u:i;p:z`):

<details>
<summary>Spoiler: credenciales</summary>

- Usuario: `i`
- Contraseña: `z`

</details>

## Estructura

| Archivo | Descripción |
| --- | --- |
| `index.html` | Estructura de la página: barra lateral, login y zona de chat. |
| `style.css` | Estilos. |
| `script.js` | Lógica: login, barra lateral, selección de idioma y reproducción de los chats. |
| `chats_es_adaptacion.json` | Conversaciones en español (idioma por defecto). |
| `chats.json` | Texto original en inglés de qntm (<https://qntm.org/differenc>), tal cual salvo tres signos de interrogación añadidos. |
| `favicon.svg` | Icono de la pestaña. |

## Formato de los JSON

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
- El índice de cada chat coincide con el de su entrada en la barra lateral, que se define en `LANGS` dentro de `script.js`. La entrada 0 es el título y no es un chat de verdad.
- Los errores tipográficos en los mensajes de `z` y de los usuarios son intencionados (pánico, chat informal): no se corrigen.

Para añadir otro idioma, crea su JSON con el mismo orden de chats y regístralo en `LANGS` (`script.js`) junto con las etiquetas de la barra lateral y una opción en el selector de `index.html`.
