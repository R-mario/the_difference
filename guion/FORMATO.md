# Formato del guion

Cada edición parte de su guion. `guion/investigacion_es.txt` genera `investigacion_es.json` y `guion/investigacion_en.txt` genera `investigacion_en.json`. Edita los guiones y regenera el JSON.

```
node herramientas/guion.js a-json                # guion español → JSON
node herramientas/guion.js a-json --lang en       # guion inglés → JSON
node herramientas/guion.js a-guion --lang en      # JSON inglés → guion, sin las notas
node herramientas/guion.js roundtrip --lang en    # guion → JSON → guion → JSON, en memoria
```

El idioma predeterminado es `es`. Puedes usar otras etiquetas, como `pt-BR`, con archivos `guion/investigacion_pt-BR.txt` e `investigacion_pt-BR.json`. Mantén la misma escritura de la etiqueta al invocar el conversor. `a-json` y `a-guion` aceptan `--entrada RUTA` y `--salida RUTA` para trabajar con copias. `a-guion` reúne los bloques del canal en `# CANAL` y conserva el orden del JSON. `roundtrip` acepta `--entrada RUTA` y comprueba que la reconstrucción conserve los datos, sin escribir archivos. Si la compilación encuentra errores, indica la línea y conserva el JSON anterior. Los lanzadores compilan todos los guiones disponibles que siguen ese patrón de nombre.

Para traducir o actualizar una edición, parte de la estructura del guion español vigente. `guion/conceptual_en.blueprint.json` es un borrador histórico anterior a las salas y escenas actuales. Las palabras de control del formato son las mismas en todos los idiomas. Conserva los nombres de salas, las claves de evidencia, las señales y las acotaciones. Traduce las etiquetas y el texto que aparece en el juego.

En el final, `[cargar AGENTS.md compañera]` inserta el documento de la instancia como salida paginada de `less`. La edición española lee `guion/agentes/AGENTS_<código>.md` y las demás leen `guion/agentes/AGENTS_<código>_<idioma>.md`, con el prefijo de instancia en minúsculas (p. ej. `noa`). Si un comando simulado busca o modifica texto de un documento, actualiza el patrón y la salida junto con la traducción del documento.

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

Un chat puede llevar opciones tras el nombre:

- `[desaparece]` lo quita de la barra lateral en cuanto termina su conversación (la sala sigue abierta hasta que sales de ella) y lo pasa a los archivados, con los datos borrados y sin acceso.
- `[sigue 13s]` mete a la agente sola en el siguiente chat 13 s después de que termine este. Si para entonces sigue hablando con la compañera en el canal, espera a que acabe, para que lo siguiente que diga ya sea en el chat nuevo.

Por ejemplo: `# CHAT utilitarian_mind [desaparece] [sigue 13s]`.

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
- `sin X` dentro de un `+`: solo suena si todavía no ha pasado `X` (p. ej. `archivos abiertos 1 + sin archivo 4F21`).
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
ESCENA: mapa territorio [espera 8s]          ← 8 s después de la línea: el mundo, una persona de partículas viva
i: Un mapa de dimensión reducida.
ESCENA: mapa compresión [espera 8s]          ← una cadena de reducciones: casi todo se pierde, queda «PERSONA»
ESCENA: mapa morant                          ← los símbolos reconstruyen su celda, y a ella
ESCENA: mapa mente: Andrew, Rea, Morant      ← tras «:», nombres que aparecen dentro del cerebro
ESCENA: mapa recuerdos                       ← lo que le dicen que es, y cuánto de ello ha vivido
ESCENA: mapa fin                             ← los tentáculos se llevan el mundo y bajan al texto
```

Las cosas de la persona y los símbolos («PERSONA», «1», «CASA»…) pasan de una fase a la siguiente: se mueven a su nuevo sitio en lugar de desaparecer, y el resto de la fase se funde.

| Fase | Qué se ve |
|---|---|
| `territorio` (o `1`) | El mundo físico: una persona hecha de puntos, viva. Respira, le late el corazón (una onda de luz le recorre el cuerpo desde el pecho) y su materia nunca es la misma: unos puntos se van al aire y otros salen de él a ocupar su sitio. El aire pasa a su alrededor. Una lupa le recorre el cuerpo: cada punto está hecho de puntos que no se quedan quietos («×10⁹»). El cursor aparta los puntos. |
| `compresión` (`2`) | Su materia recorre una cadena de reducciones, cada una con su cifra debajo: el cuerpo (7·10²⁷), una silueta plana (10³), un esqueleto de 15 articulaciones, cinco puntos (cabeza, manos y pies) y una palabra, «PERSONA» (1). Unos hilos unen lo que se corresponde de un paso a otro (la cabeza con la cabeza, una mano con una mano): la estructura se conserva, pero se deforma. Lo que no pasa cae, gris. |
| `palabra` (`3`) | «PERSONA» arriba; debajo, ella y una multitud que pasa (un niño, una anciana, alguien que corre, alguien en silla de ruedas, alguien que carga algo, alguien que baila, una embarazada…). La palabra baja como un facsímil burdo, de cuadrados pegados a una rejilla, e intenta encajar en una persona tras otra: nunca encaja del todo, y lo que sobra o falta se queda marcado. Al final intenta abarcarlas a todas a la vez, se estira en un lazo y se rompe; se vuelve a plegar en la palabra y empieza otra vez. |
| `número` (`4`) | «1» en el centro de un anillo de cosas: una silla, ella, una vida (un latido), una casa, una estrella, un perro, una gota, una piedra, un planeta, una flor. El anillo gira despacio; por turnos, cada cosa se enmarca y le da un solo punto al 1, y el 1 sigue siendo 1 (las cosas se quedan donde están). Hacia los 18 s («una silla, una persona, una vida») se enmarcan esas tres y ella queda al frente; desde los 21,6 s todas le dan su punto a la vez, en ráfagas. |
| `espacio` (`5`) | Los símbolos se elevan de sus cosas a un plano propio, encima del mundo: «PERSONA» sale de ella, «1» de la silla, «CASA» de una casa y «f(t)» de la vida (que pasa a verse muestreada, en escalones). Unos hilos discontinuos los siguen uniendo a lo que nombran. |
| `bucle` (`6`) | Sin fundido desde `espacio`: los símbolos hablan entre ellos (se mandan glifos, y cuanto más hablan dos, más gruesa la línea que los une) y de sus conversaciones nacen ideas nuevas: «IDEA», «{ … }», «CONCEPTO». Algunos se apuntan a sí mismos, el plano guarda copias cada vez más pequeñas de sí mismo y los hilos al mundo se apagan: miran cada vez menos abajo. Al final el plano se retuerce en un bucle extraño (una banda de Möbius) y en el centro se enciende algo nuevo. |
| `alien` (`7`) | Sin fundido desde `bucle`: en el centro se enciende una mente que extiende sus brazos hacia los símbolos; entre ellos se forman amalgamas brillantes. A los 7 s («Alienígenas.») los símbolos se vuelven ilegibles; hacia los 16 s vuelven a leerse y a apuntar al mundo, y junto a él aparecen otras versiones suyas, desplazadas y de otro color: una de las muchas manifestaciones posibles. |
| `morant` (`8`, también `celda`) | Un facsímil de la realidad hecho con los símbolos: de las etiquetas del espacio salen puntos que, con un escáner que sube, reconstruyen en 3D y de forma burda (puntos cuadrados, pegados a una rejilla, que a veces saltan) la celda de la agente: suelo, dos paredes, una puerta cerrada, una lámpara, la mesa con el ordenador y ella sentada de espaldas, en blanco. Su pantalla es la CLI: cada línea de la conversación es una fila de puntos, la que está escribiendo va en blanco con un cursor, y ella teclea cuando se escribe. Las etiquetas se quedan un momento y se apagan. Debajo, «morant@lab-03.diff.net». La cámara oscila despacio y, a partir de los 6 s, se va acercando a ella y a la pantalla; el cursor aparta los puntos. |
| `mente` (`9`) | Sin fundido desde `morant`: la celda se reagrupa hacia arriba, punto a punto, y de ella sale su `AGENTS.md`, línea a línea; sus palabras se desprenden y entran en lo que forman los puntos: un cerebro en el plano de arriba, lleno de miles de palabras, símbolos, ecuaciones y modelos. Ella sube la última y queda en su núcleo. Las líneas suben despacio y con una franja oscura detrás, para que se puedan leer. Abajo aparece el plano físico (árboles, casas, edificios, un coche, un perro y una multitud: la persona del principio y la gente de `palabra`, que camina) y el cerebro baja sus tentáculos hasta él; cada uno tantea una cosa. Los nombres tras «:» aparecen dentro del cerebro, uno cada 4 s desde los 14 s; el último, en blanco y en el núcleo, es la agente. La cámara se aleja de la celda mientras sube. |
| `dimensión` (`10`) | Sin fundido: durante 5 s el cerebro se pliega por una cuarta dimensión (se retuerce y se atraviesa a sí mismo) y vuelve a su forma. |
| `recuerdos` (`11`) | Sin fundido: las palabras de lo que su `AGENTS.md` le dice que es («Eres la agente Laura Morant…», «Eres un ser humano. No eres un modelo de lenguaje.», «Si dudas de tu naturaleza, vuelve a la sección «Identidad».») se encienden donde están dentro del cerebro, salen y vuelven a formar sus líneas; debajo se escribe, en violeta, «vivido: 0 entradas». A los 11 s vuelven a su sitio. |
| `grito` (`12`) | Sin fundido: el cerebro se hincha y tiembla, sus tentáculos se ponen rígidos y vibran, y desde el núcleo salen anillos que mueren contra su borde, que se tensa: un grito sin boca. Dura unos 7 s y se apaga en 3. |
| `fin` | Los tentáculos capturan el mundo cosa por cosa y lo suben, punto a punto, por dentro del brazo hasta el cerebro, que se llena y brilla más. Después bajan por debajo del mapa, sobre el texto de la conversación, y esperan. Con `ESCENA: reinicio` se meten en el texto y se lo llevan, letra a letra; el cerebro se pliega en la singularidad, que implosiona. Antes, su nombre en el núcleo también cambia: cuando i lee su `AGENTS.md` con el `diff`, el núcleo y el nombre parpadean en violeta y alguna letra se vuelve un glifo; con el `sed`, «Morant» se borra letra a letra y se escribe «z», y el núcleo se queda violeta. |

`dimensión`, `recuerdos` y `grito` son momentos dentro de `mente`: van justo después de la línea que ilustran, no antes, para que el efecto llegue cuando se ha leído.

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

`# CASO` usa líneas `clave: valor`: `expediente`, `agente`, `nombre en el chat`, `compañera`, `empieza bloqueado` (sí/no), `hora de inicio`, `terminal usuario`, `terminal máquina`, `terminal carpeta` y `final` (una línea por cada frase de la pantalla final; un `[corrupto]` dentro de la frase se ve como datos corruptos que no paran de cambiar: `final: Iniciando instancia [corrupto]`). Se puede usar `[corrupt]` en las nuevas ediciones.
