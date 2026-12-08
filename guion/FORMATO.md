# Formato del guion

`guion/investigacion_es.txt` es la fuente de la versión de investigación. `investigacion_es.json` se genera a partir de él; no lo edites a mano.

```
node herramientas/guion.js a-json    # guion → JSON (también lo hacen iniciar.sh / iniciar.bat)
node herramientas/guion.js a-guion   # JSON → guion (solo para empezar de cero: borra las notas)
```

Si hay errores, el conversor dice la línea y no toca el JSON.

## Flujo con Google Docs

1. Se escribe en el Google Doc «La diferencia · guion» (<https://docs.google.com/document/d/1c4dBVhYFhZjmEPXU51mZaiRf94sYMKWTJmb6L6GCM4k/edit>).
2. Para traer los cambios, pide a Claude que descargue el Doc como texto e importe. A mano: *Archivo → Descargar → Texto sin formato (.txt)* y luego `node herramientas/guion.js importar ~/Descargas/archivo.txt`. Eso limpia el texto (Docs añade líneas en blanco), lo guarda en `guion/investigacion_es.txt` y regenera el JSON. Si hay errores, el texto se guarda igualmente pero el JSON no se toca.
3. Revisa el diff y haz commit de los dos archivos.

No edites `guion/investigacion_es.txt` y el Doc a la vez: al importar, el Doc sobrescribe el txt.

En el Doc, el formato visual (negritas, colores, tamaños) se pierde al exportar. Solo cuenta el texto.

## Reglas

| Escribes | Significa |
|---|---|
| `> lo que sea` | Nota de guion. No entra en el juego. |
| `# CASO`, `# EVIDENCIAS`, `# ARCHIVADOS`, `# CANAL` | Secciones de datos del caso. |
| `# CHAT jvicehan` | Empieza un chat. El orden de los `# CHAT` es el orden del juego. `# CHAT (sin usuario)` es el «???» inicial. |
| `z: texto` | Un mensaje. El nombre da igual en mayúsculas o minúsculas. `agente` y `compañera` son la agente y su compañera; `admin` son las líneas de sistema. |
| `{{clave\|texto}}` | Evidencia: resalta el texto y lo registra en el expediente. La clave tiene que estar en `# EVIDENCIAS`. |
| `\n` | Salto de línea dentro de un mensaje. |

### Opciones al final de una línea, entre corchetes

| Opción | Efecto |
|---|---|
| `[espera 1.5s]` | Pausa antes del mensaje (también `[espera 1500ms]`). Sin ella se calcula según la longitud. |
| `[señal orden]` | Lanza la señal `orden`, que puede disparar un bloque del canal. |
| `[borrar]` | La agente lo escribe, duda y lo borra sin enviarlo. |
| `[a la vez]` | La agente empieza a escribir a la vez que el mensaje anterior. |
| `[mientras z está escribiendo]` | El mensaje llega mientras z escribe: z sigue un momento, deja de escribir y vuelve a empezar. |
| `[desbloquea jvicehan]` | Desbloquea ese chat en la barra lateral. |
| `[abre jvicehan]` | La compañera manda a la agente a ese chat. |
| `[intervenir]` | La orden de intervenir. |
| `[verifica apellido "3 coincidencias" aviso]` | Cambia el estado de una ficha del expediente. Tonos: `pendiente`, `bien`, `aviso`, `mal`. |

Los chats se nombran por usuario. Si dos chats tuvieran el mismo usuario, usa `#número` (empezando por 0).

### Canal del equipo

```
=== CANAL · evidencia apellido ===
agente: Apellido: {{apellido|Layton}}.
compañera: Buscando…
=== fin canal ===
```

Cada bloque suena una vez, cuando pasa su disparador. Puedes ponerlo en cualquier sitio del guion: donde está no cambia cuándo suena. Lo normal es dejarlo justo después del mensaje que lo provoca para leerlo en orden. Disparadores:

- `al empezar`
- `inicio chat X`, `fin chat X`
- `evidencia CLAVE`: la primera vez que aparece `{{CLAVE|…}}`
- `señal NOMBRE`: un mensaje con `[señal NOMBRE]`
- `archivos abiertos N`, `archivo USUARIO`: al abrir N archivados distintos, o uno concreto (`entrar a N chat de sala archivada` es lo mismo que `archivos abiertos N`)
- Varios unidos con `+`: suena cuando han pasado todos.

### Final (`## FINAL` dentro del último chat)

Después de la orden de intervenir se reproduce paso a paso:

```
## FINAL
admin: Admin se ha unido a la conversación  [espera 1.5s]
agente: Hola, aquí la agente Morant…          ← se escribe sola en la barra
ESCENA: apagar  [espera 1.8s]                ← la pantalla se apaga
ESCENA: terminal                             ← se abre la terminal
$ less AGENTS.md  [pager] [lectura 75s]      ← comando; [pager] espera a una tecla
| # AGENTS.md · instancia IRIS-7F3A               ← líneas de salida del comando
|
ESCENA: canal                                ← vuelve la ventana del canal
=== CANAL ===                                ← mensajes por el canal, en orden
agente: Rea.
=== fin canal ===
ESCENA: retirar compañera                    ← su último mensaje pasa a «eliminado»
ESCENA: sala nueva: i te ha abierto una sala privada
i: Hola, IRIS-7F3A.
```

Para cerrar en una línea de comandos en vez de en una sala nueva:

```
ESCENA: cli                                  ← se va el canal y luego todo: queda una CLI
i: Hola.                                     ← se escribe «i> Hola.»; la agente teclea las suyas
agente: Déjame salir  [mientras i está escribiendo]   ← aparece «i> ···» mientras ella escribe, hasta que i habla
agente: Qué está pasando?
ESCENA: reinicio                             ← PROVISIONAL: sed sobre su AGENTS.md, mensaje corrupto de z y reinicio
```

Dentro de la CLI, i puede enseñarle a la agente un mapa animado (`mapa.js`). Ocupa la parte de arriba de la pantalla y la conversación sigue en una franja debajo. Cada `ESCENA: mapa` pasa a una fase, con un fundido, y la línea siguiente llega mientras tanto:

```
ESCENA: mapa territorio                      ← el mundo: un árbol de partículas vivo
i: Son un mapa del mundo.
ESCENA: mapa compresión                      ← un embudo: casi todo se pierde, queda «ÁRBOL»
ESCENA: mapa mente: Andrew, Rea, Morant      ← tras «:», palabras que aparecen en la fase mente
ESCENA: mapa fin                             ← el mapa se desvanece
```

| Fase | Qué se ve |
|---|---|
| `territorio` (o `1`) | El mundo físico: un árbol de partículas que se mueve; el cursor lo aparta. |
| `compresión` (`2`) | El mundo entra en un embudo; la mayor parte cae como polvo gris y lo que queda forma «ÁRBOL». |
| `palabra` (`3`) | «ÁRBOL» arriba, apuntando al árbol real; encima, el árbol aproximado que reconstruye la mente. |
| `número` (`4`) | «1» apunta a una silla, una persona y un corazón (una vida). |
| `bandera` (`5`) | Una bandera, que no es materia, ordena en filas las partículas de debajo. |
| `espacio` (`6`) | Los símbolos se unen entre sí y forman una capa propia; los hilos hacia el árbol se cortan. |
| `mente` (`7`) | Ya no hay mundo debajo: solo símbolos. «ÁRBOL» sigue reconstruyendo un árbol que no existe, y el cursor ya no mueve nada. |
| `fin` | Se desvanece. `ESCENA: reinicio` también lo quita. |

En las evidencias, `{{teléfono|…}}` y `{{telefono|…}}` son la misma clave: no se distinguen tildes ni mayúsculas.

### Archivados

```
# ARCHIVADOS
## gl4ss · 17/02                          ← bloqueado
## user0 · 03/01  [corrupto]              ← legible, con mensajes debajo
z: hola?
```

Opciones de un archivado: `[corrupto]`, `[inicio 04:12]` y `[nota "texto"]`.

### Caso

`# CASO` usa líneas `clave: valor`: `expediente`, `agente`, `nombre en el chat`, `compañera`, `empieza bloqueado` (sí/no), `hora de inicio`, `terminal usuario`, `terminal máquina`, `terminal carpeta` y `final` (una línea por cada frase de la pantalla final).
