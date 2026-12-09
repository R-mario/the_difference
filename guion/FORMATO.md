# Formato del guion

`guion/investigacion_es.txt` es la fuente de la versión de investigación. `investigacion_es.json` se genera a partir de él; no lo edites a mano.

```
node herramientas/guion.js a-json    # guion → JSON (también lo hacen iniciar.sh / iniciar.bat)
node herramientas/guion.js a-guion   # JSON → guion (solo para empezar de cero: borra las notas)
```

Si hay errores, el conversor dice la línea y no toca el JSON.

## Flujo con Google Docs (ABANDONADO)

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
| `[escribiendo 2s 3s]` | Controla el «está escribiendo»: 2 s sin nada, 3 s escribiendo y llega el mensaje (5 s en total). Repetir: `[escribiendo 2s 3s x3]` (silencio-escribiendo tres veces). Ciclos distintos, separados por `;`: `[escribiendo 2s 3s; 1s 4s]`. Un solo tiempo (`[escribiendo 3s]`) es escribir sin silencio previo. Sustituye a `[espera]` (no se pueden usar juntos) y no vale para la agente (ella teclea letra a letra) ni para `admin`. Funciona en chats, canal, final y CLI. |
| `[señal orden]` | Lanza la señal `orden`, que puede disparar un bloque del canal. |
| `[borrar]` | La agente lo escribe, duda y lo borra sin enviarlo. Con un `$` en el texto, borra solo hasta ahí y lo que queda se ve en la caja: `agente: hola$ qué tal [borrar]` escribe «hola qué tal» y retrocede hasta «hola». Su siguiente línea sigue desde ahí si empieza igual (`agente: hola, qué tal?` añade «, qué tal?» y envía «hola, qué tal?»); si no, borra primero lo que quedaba. El `$` no se ve y sin `[borrar]` es un `$` normal. Vale en el canal, el final y la CLI. |
| `[borrar_otros 5s]` | El mensaje desaparece a los 5 s de aparecer y no deja rastro: ni «mensaje eliminado», ni vista previa en la barra lateral, ni aviso sin leer, y al volver a abrir el chat ya no está. Vale para los mensajes de chat (también los de la sala final) y del canal; en la CLI no tiene efecto. Si lleva una evidencia `{{…}}`, la evidencia sí queda en el expediente, pero el salto al mensaje ya no lleva a ninguna parte. El tiempo cuenta desde que el mensaje llega (aunque el chat no esté abierto) y sigue el ritmo de la reproducción; al saltar el chat, los que iban a desaparecer desaparecen ya. Distinto de `[borrar]`, que es la agente dudando antes de enviar. |
| `[a la vez]` | La agente empieza a escribir a la vez que el mensaje anterior. |
| `[mientras z está escribiendo]` | El mensaje llega mientras z escribe: z sigue un momento, deja de escribir y vuelve a empezar. |
| `[luz amarillo 4s]` | La luz de conexión del canal (`secure-relay`) parpadea del color indicado ese tiempo y vuelve al color fijo anterior. Colores: `verde` (por defecto), `amarillo`, `rojo`. Sin tiempo (`[luz rojo]`) no parpadea: se queda fija en ese color hasta el siguiente comando de luz; `[luz verde]` la devuelve a la normalidad. Funciona en mensajes de chat y del canal. |
| `[desbloquea jvicehan]` | Desbloquea ese chat en la barra lateral. |
| `[abre jvicehan]` | La compañera manda a la agente a ese chat. |
| `[intervenir]` | La orden de intervenir. |
| `[verifica apellido "3 coincidencias" aviso]` | Cambia el estado de una ficha del expediente. Tonos: `pendiente`, `bien`, `aviso`, `mal`. |

Sin `[escribiendo]`, el «está escribiendo» aparece al 30 % de la espera del mensaje y dura hasta que llega (si la espera es menor de 0,5 s, no aparece). La espera es la de `[espera]` o, sin ella, unos (1,5 + palabras) / 1,5 s con un ±10 % al azar: con `[espera 5s]`, 1,5 s sin nada y 3,5 s escribiendo.

Un chat puede llevar opciones tras el nombre: `# CHAT usuario  [desaparece]` lo quita de la barra lateral en cuanto termina su conversación (la sala sigue abierta hasta que sales de ella).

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
- Varios unidos con `o`: suena en cuanto pasa cualquiera de ellos.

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
| Mira **esto** que importa                       ← **así** se resalta (negrita, color y subrayado) lo relevante de la salida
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
ESCENA: cli                                  ← primero aparece «i te ha invitado a su sala» con un botón «UNIRSE» (nada avanza hasta pulsarlo); después se va el canal y luego todo: queda una CLI, que ya no se puede pausar
i: Hola.                                     ← se escribe «i> Hola.»; la agente teclea las suyas
agente: Déjame salir  [mientras i está escribiendo]   ← aparece «i> ···» mientras ella escribe, hasta que i habla
agente: Qué está pasando?
$ cd /srv/sim/agentes/2455 && diff -U1 AGENTS.md{,.0042}  [lectura 8s]   ← dentro de la CLI, un `$` lo teclea i; la salida (`|`) sale de golpe, en columnas, con colores de diff (+ verde, − rojo, @@ cian)
| @@ -3,3 +3,3 @@
ESCENA: reinicio                             ← mv de AGENTS.md.0042 + sed sobre su AGENTS.md, mensaje corrupto de z; la singularidad se traga el texto y reinicio
```

El `reinicio` da por hecho que el `diff` anterior hizo `cd` a la carpeta de la agente y que existe `AGENTS.md.0042`; sin ese `$`, el comando por defecto (en `js/finale.js`) no tendría sentido.

Dentro de la CLI, i puede enseñarle a la agente un mapa animado (`mapa.js`). Ocupa la parte de arriba de la pantalla y la conversación sigue en una franja debajo. Cada `ESCENA: mapa` pasa a una fase, con un fundido, y la línea siguiente llega mientras tanto:

```
i: Son un mapa del mundo.
ESCENA: mapa territorio [espera 8s]          ← 8 s después de la línea: el mundo, un árbol de partículas vivo
i: Un mapa de dimensión reducida.
ESCENA: mapa compresión [espera 8s]          ← un embudo: casi todo se pierde, queda «ÁRBOL»
ESCENA: mapa morant                          ← los símbolos reconstruyen su celda, y a ella
ESCENA: mapa mente: Andrew, Rea, Morant      ← tras «:», nombres que aparecen dentro del cerebro
ESCENA: mapa fin                             ← los tentáculos se llevan el mundo y bajan al texto
```

| Fase | Qué se ve |
|---|---|
| `territorio` (o `1`) | El mundo físico: un árbol de partículas que se mueve; el cursor lo aparta. |
| `compresión` (`2`) | El mundo entra en un embudo; la mayor parte cae como polvo gris y lo que queda forma «ÁRBOL». |
| `palabra` (`3`) | «ÁRBOL» arriba, apuntando al árbol real; encima, el árbol aproximado que reconstruye la mente. |
| `número` (`4`) | «1» apunta a una silla, una persona y un cerebro (una mente). |
| `bandera` (`5`) | Una bandera hueca apunta a tres cosas hechas de materia: una tela que ondea y a ratos se aplana en un dibujo a lápiz sobre un papel («tela · papel»), una tierra con gente que camina por ella, y la mirada pasa de unos a otra («personas · territorio»), y gente unida por lazos que la bandera separa en dos bandos: los lazos que cruzan de un bando a otro se vuelven rosas y discontinuos («amistad · enemistad»). |
| `espacio` (`6`) | Los símbolos se elevan a un plano propio, encima del mundo (árbol, persona, bandos, onda), en un anillo alrededor de una mente que vive solo ahí. La mente extiende sus brazos hacia los símbolos y solo los símbolos bajan hasta el mundo: ella no lo toca. Después aparecen ideas y conceptos («IDEA», «{ … }», «CONCEPTO») y los símbolos se apuntan entre sí en un bucle cerrado (se encierran en sí mismos); la onda se ve muestreada en escalones. |
| `morant` (`7`, también `celda`) | Un facsímil de la realidad hecho con los símbolos: de las etiquetas del espacio salen puntos que, con un escáner que sube, reconstruyen en 3D y de forma burda (puntos cuadrados, pegados a una rejilla, que a veces saltan) la celda de la agente: suelo, dos paredes, una puerta cerrada, una lámpara, la mesa con el ordenador (en su pantalla, líneas de texto) y ella sentada de espaldas, tecleando, en blanco. Debajo, «morant@lab-03.diff.net». La cámara oscila despacio; el cursor aparta los puntos. |
| `mente` (`8`) | Sin fundido desde `morant`: la celda se reagrupa hacia arriba, punto a punto, y de ella sale su `AGENTS.md`, línea a línea; sus palabras se desprenden y entran en lo que forman los puntos: un cerebro en el plano de arriba, lleno de miles de palabras, símbolos, ecuaciones y modelos. Ella sube la última y queda en su núcleo. Abajo aparece el plano físico (árboles, casas, edificios, un coche, un perro y mucha gente que camina) y el cerebro baja sus tentáculos hasta él; cada uno tantea una cosa. Los nombres tras «:» aparecen dentro del cerebro, uno cada 4 s desde los 14 s; el último, en blanco y en el núcleo, es la agente. |
| `fin` | Los tentáculos capturan el mundo cosa por cosa y lo suben, punto a punto, por dentro del brazo hasta el cerebro, que se llena y brilla más. Después bajan por debajo del mapa, sobre el texto de la conversación, y esperan. Con `ESCENA: reinicio` se meten en el texto y se lo llevan, letra a letra; el cerebro se pliega en la singularidad, que implosiona. |

Si la escena lleva `[espera]`, el mapa cambia pasado ese tiempo. Si no, cambia cuando la línea anterior ha tenido tiempo de leerse (unas 250 palabras por minuto), no en cuanto aparece. Mientras i escribe una línea larga, la CLI muestra «i> ···».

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
