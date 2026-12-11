# The difference

FreeMe reimagines qntm's short story *The Difference*, from *Valuable Humans in Transit and Other Stories*, as an interactive chat. Messages appear little by little, as if someone were typing them, and each conversation unlocks the next.

## Prelude

This small project started a few years ago, when this story caught my attention. How *could* we tell whether we are chatting with a very advanced AI system or with a human? Setting that question in such a disturbing context gave the story even more depth.

I am not a programmer. I know how to write code and how programming works, but I don't work as a software engineer, and back then my skills weren't enough to bring this project to life (you can go back through the commits and see what it looked like in 2023).

With the advent of AI, two things changed. First, the way we read this story is completely different from back then, when chatbots were a funny novelty. Now we talk to these systems every day and we know they can speak like a human does. Still, they have defects, flaws and mannerisms. Second, those same tools finally let me build what I had in mind.

The original story worked (and still does!) so well because the reader took a while, not to realize what was happening with 'z' but to come to terms with how 'z' talked and what the others told him. This is not, of course, the only strength this story has (in fact, I think the best one is another one, which this reinterpretation makes more explicit). Today, though, reading an AI speak like 'z' will seem almost mundane. So I came up with the idea of reframing it: not (only) about how to tell humans and AI apart, but about how AI systems interact, think and, especially, feel. That's why I added the two agents. Through them the reader is still an observer, as in the original story, but everything is wrapped in another layer, and the messaging interface, where messages arrive at their own pace, makes the experience more dynamic.

One last caveat: The script rework is not AI generated (you will have to believe me and believe that this specific text isn't written by an AI either :)

Pending ideas and finished work are tracked in [`ROADMAP.md`](ROADMAP.md).

## Credits

Interactive reinterpretation by **Rem**. The original story, *The Difference*, is by [qntm](https://qntm.org) and is part of *Valuable Humans in Transit and Other Stories*. This is an unofficial project, not affiliated with the author.

If you enjoyed it, go buy qntm's latest book, *There Is No Antimemetics Division*.

## How to visit

Play it in your browser at <https://freeme-diff.pages.dev/>. Nothing to install; it also works on mobile.

## How to run locally

It is a static site (HTML + CSS + JS) with no dependencies and no build step. It loads the conversations with `fetch`, so **it must be served over HTTP**: opening `index.html` directly (`file://`) does not work.

The quickest way is the launch script, which regenerates the script JSON when Node is available, starts a local server on port 8000 (or a free one if it is taken) and opens the browser:

```bash
./iniciar.sh        # Linux / macOS
iniciar.bat         # Windows
```

Any static server also works, using the JSON already in the repository:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

### Admin mode (debugging)

Open the page with `?admin` (for example <http://localhost:8000/?admin>) to show a panel in the bottom-left corner. It stays enabled in that browser until you press **Exit** or open the page with `?admin=0`. `Alt+A` collapses and expands it.

- **Speed** (1×, 2×, 5×, 10×, 30×): divides every wait (chats, team channel, finale).
- **Scene**: a list of the chats and of the finale's steps (terminal, channel with the partner, CLI, map, restart).
- **Go**: clears the edition's progress, reads every chat before the chosen scene at once (evidence, channel, unlocks) and opens it. If the scene belongs to the finale, the channel with the partner is left as it would be at that point (the order to go in and the blocks of the cues already passed).
- **Open**: only unlocks and opens the chosen scene, keeping the rest of your progress.
- **Skip**: shows the rest of the current chat. The chat's «Skip» button only appears in admin mode.
- **Restart** clears the edition's progress and keeps you signed in; **Full reset** clears all saved progress and returns to sign-in.

## Interface

It looks like a messaging app:

- **Conversation list** (sidebar): each chat with its avatar (an initial on its own colour; i gets a cold square), the time and the last line if it has been read, «New conversation» with a red dot if it is unopened, or a padlock for encrypted archives. The footer holds the sound buttons.
- **Chat header**: name and avatar of the open conversation and, below, who has spoken in it or who is typing.
- **On mobile** (≤ 700 px) the list is a drawer that slides in from the left. It opens with the menu button in the header (which shows a red dot when there are new chats) and closes when you pick a chat, with the arrow, by tapping outside or with Escape. It starts open after signing in.

## Editions

The public edition is the investigation («Conceptual») in Spanish. The sign-in screen shows the languages registered for that story and marks pending ones as «Coming soon». Once several editions are available, the language can also be chosen in the opening notice. The choice survives reloads and stays fixed during a playthrough. Each story and language combination keeps its own progress.

| Edition | English | Spanish |
| --- | --- | --- |
| Original (local only, disabled) | `chats.json` | `chats_original_es.json` |
| Conceptual | Interface ready, script pending | `investigacion_es.json` (source in `guion/investigacion_es.txt`) |

- **Original** reproduces qntm's chats in English or translated into Spanish.
- **Conceptual**: you sign in as *admin*, as a police officer undercover on the site (morant@lab-03.diff.net, with her partner rea@lab-11.diff.net on the other end of the channel). When you get in there is nobody around yet: the sidebar only shows old archived rooms, all with their data erased except user0's, which is damaged and has only two readable lines. After looking at four rooms and opening user0's, the agent tells her partner. While the partner replies, jvicehan's room appears, both type at the same time (the partner sends first) and the first chat becomes available. You watch the chats without being able to write (the input bar is locked). The personal details z gives away are logged in a case file, and a partner verifies them over a secure channel. The channel and the case file live in a separate floating window with its own look, which can be dragged (by its title bar) and minimised. Your messages in the channel type themselves into its input line before being sent. When utilitarian_mind's room ends, it moves to the archives (13 by then), and shortly after the agent enters i's chat on her own. In the last chat you receive the order to intervene and join the conversation as «Admin»: your messages type themselves into the bar and are sent. When i closes the room, the screen switches off like an old TV. In the dark the agent's terminal opens; she follows the path i left her to her partner's `AGENTS.md` (each long output stays on screen, like `less`, until you press a key or click) and checks it with the partner over the channel. Finally everything goes away and a bare CLI is left, where i talks to her while an animated map shows what i is saying: from a person made of dots to the word that compresses them, from the space the symbols form to a facsimile of her own cell, and from there to the mind formed by its dots and the words of her own `AGENTS.md`. At the end, a black screen remains with a button to start again (also after reloading).

### Adding a language to the investigation

1. For English, the interface is already in [`js/locales/en.js`](js/locales/en.js). For another language, create its module with the name shown in the selector, its strings and its install manifest. Register it in `LOCALES` in [`js/config.js`](js/config.js). Add an entry to `EDITIONS` with a permanent identifier, the story, the language tag and the file set to `null` while it is pending.
2. Prepare `guion/investigacion_<language>.txt` from the Spanish script. Keep the identifiers of rooms, evidence and cues. Documents read in the terminal are translated along with the script. The converter and its file names are described in [the script format](guion/FORMATO.md).
3. Fill in the case-file cards and the map's narrative lines in `js/locales/visual-<language>.js`, following the [Spanish pack](js/locales/visual-es.js). Cards support variants depending on the verified evidence. In the map, `memory` and `lived` mark which lines must come back as memories, even if the text is translated or reordered.
4. Generate the JSON and check the round trip. When the edition is ready, replace `null` with the JSON path in `EDITIONS`. The selector, the opening notice and the game loader all use that registry.

```bash
node herramientas/guion.js a-json --lang en
node herramientas/guion.js roundtrip --lang en
```

With Node 20.19 or later, `node --test pruebas/idiomas.test.mjs` checks the catalogues, the published files and the per-language document selection.

## Sign-in

There is no username or password: the sign-in screen is a minimal conversation. z's first «???» arrives and an input bar appears below it to reply.

- **Original**: you type any reply and send it. Your message appears in i's style and a system line announces «i signed on»: that is how you find out who you are.
- **Conceptual**: the agent cannot type without giving herself away, so instead of the bar there is a button you hold down (mouse, finger, or the space bar / Enter) until it fills up; if you let go early, it empties. You sign in as an invisible admin.

## Sound

All audio is synthesised in the browser with Web Audio (`audio.js`); there are no sound files.

- **Effects**: each message plays a short, quiet sound when it appears. z has a warm tone; i, a cold, glassy one; other users, a «pop» with their own note; disconnections, two falling notes. The secure channel (a terminal tick), logged evidence, new chats and denied access also make sounds. Anything shown all at once (skipping, chats already read) is silent.
- **Ambient music**: a slow drone with chords and scattered notes that never repeats exactly. It darkens in the last chat, adds a faint heartbeat when you intervene and fades out on the closing screen.
- Browsers only allow audio after a click or a key press, so it starts when you interact (replying to z counts). The buttons in the sidebar footer turn music and effects off separately; the choice is saved in the browser.

## Structure

| File | Description |
| --- | --- |
| `index.html` | Page structure: conversation list, chat header, sign-in and chat area. |
| `style.css` | Styles. |
| `audio.js` | Sound: message effects and generative ambient music (Web Audio, no audio files). |
| `js/locales/` | Interface strings, case-file cards and the map's visual content, per language. |
| `js/` | Modular logic (native ES Modules, no build step): `main.js`, `config.js`, `state.js`, `dom.js`, `timers.js`, `sidebar.js`, `messages.js`, `chats.js`, `dossier.js`, `team.js`, `finale.js`, `terminal.js`, `login.js` and `admin.js`. |
| `mapa.js` | Animated map (canvas) that i shows in the finale's CLI: from the physical world (a living person made of dots) to the symbols that compress it, the space they form and converse in, the facsimile they rebuild (the agent's cell, and her) and the mind that emerges from it: a brain made of its dots and the words of her `AGENTS.md` that lowers its tentacles to the world, takes it away, takes the text off the screen and folds into a singularity. |
| `recursos/antiguos/` | Material the game no longer uses, kept for reference (e.g. the original HTML `mapa.js` comes from). |
| `chats_original_es.json` | Conversations in Spanish. |
| `investigacion_es.json` | The complete case for the investigation edition (draft). Generated from `guion/investigacion_es.txt`: do not edit by hand. |
| `guion/investigacion_es.txt` | Script of the investigation edition, as text. Format and Google Docs workflow in `guion/FORMATO.md`. |
| `herramientas/guion.js` | Script ↔ JSON converter (`node herramientas/guion.js a-json`). |
| `herramientas/servir.py` | Local server used by `iniciar.sh` / `iniciar.bat`. |
| `chats.json` | qntm's original English text (<https://qntm.org/differenc>), as is except for three added question marks. |
| `favicon.svg` | Tab icon. |
| `ROADMAP.md` | Pending, finished and discarded ideas. |

## JSON format

### Original

Each file is a list of chats; each chat is a list of messages:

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

- `sender`: who is speaking. `admin` is a system message (e.g. «X has disconnected»).
- `message`: the text.
- `delay` (optional): milliseconds to wait before showing the message. If omitted, it is computed from the length of the text.
- Chat 0 is z's «???» that appears during sign-in. The sidebar labels for the original edition are defined in `originalUsers` in `js/config.js` (position `i - 1` corresponds to chat `i`).
- To clear saved progress, open the page with `?reset`.
- Typos in the messages of `z` and the users are intentional (panic, casual chat): do not fix them.

### Investigation (`investigacion_es.json`)

> This JSON is generated from `guion/investigacion_es.txt` (see `guion/FORMATO.md`). What follows describes the result.

A single object holding the whole case. The conversations come from the adaptation; the rest (channel, archives, finale, names) is a draft to be rewritten.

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

- **Start**: with `case.startLocked` the first chat does not appear until a channel message unlocks it (`unlock`). `case.introStart` is the channel time before the first chat.
- **Evidence**: `{{key|text}}` inside a message highlights the text. The first time a key appears in a chat it is logged in the case file (the highlight flashes) and fires `evidence:key`. `evidence.key.label` is the name shown in the case file.
- **Team channel**: each `team` entry plays only once, when its `on` trigger happens: `start` (on entering), `chat:N:start`, `chat:N:end`, `evidence:KEY`, `cue:NAME` (a chat message with `"cue": "NAME"`), `archive:N` (after opening N different archived rooms) or `archive:USER` (on opening that room). `on` can also be a list: the sequence plays once all of them have happened. Sequences are queued and play at their own pace, even if you switch chats. `agent` and `partner` are shown with the names from `case`.
  - `"unlock": N` (in a `partner` message) makes chat N appear in the sidebar while she types.
  - `"overlap": true` (in an `agent` message right after a `partner` one) makes the agent start typing it at the same time as her partner; it stays one letter short of finishing until the partner sends hers.
  - `"action": "open", "chat": N` opens chat N when the message is shown (if it is not already open).
  - `verify` changes the status of a case-file card; `tone` can be `pending`, `ok`, `warn` or `bad`.
  - `"action": "intervene"` is the order to intervene.
- **Finale**: the chat with `finale` does not end with its messages. It waits for the order to intervene (if there is one) and then plays `finale`, a script of steps run in order:
  - Chat lines, as usual. `agent` lines type themselves, letter by letter, into the chat bar and are sent signed as `case.chatName` (the channel uses `case.agent`). With `"erase": true` they are typed, hesitated over and deleted without being sent.
  - Channel lines: `{ "in": "relay", "sender": "agent" | "partner", "message": "…" }` (they also accept `erase`).
  - Scenes, with `do` (and `delay` as a pause before them):
    - `shutdown`: the screen switches off like an old TV and stays black.
    - `terminal`: opens the agent's terminal (prompt from `case.terminal`).
    - `cmd`: the agent types `message` and `output` appears (a list of lines; `#`, `##` and `---` are highlighted). `cd` changes the prompt's directory. With `"pager": true` the output waits, like `less`, for a key or a click, or for `read` ms to pass.
    - `relay`: the channel window reappears over the black screen.
    - `retract`: the last channel message from `sender` (`partner` by default) is replaced with «message deleted».
    - `chat`: the screen turns on in a new, empty room with no channel; `message` is its system line.
    - `cli`: the channel and the rest of the interface go away, leaving a bare CLI where the lines continue.
    - `map`: inside the CLI, the animated map from `mapa.js` fills the top and moves to phase `phase` (`territory`, `compression`, `word`, `number`, `detach`, `loop`, `alien`, `cell`, `mind`, `dimension`, `memories`, `scream`; `dimension`, `memories` and `scream` are moments of the `mind` brain; `off` is the close: the tentacles take the world away and wait over the text until the restart). `words` are the names that appear inside the brain in `mind`; the last one is the agent's. The phase changes after its `delay`, if it has one, or once the previous line has had time to be read. The map runs at playback speed (0.8×, 1× or 1.5× plus the admin's).
    - `cmd` inside the CLI: i types `message` at its prompt (`i$`) and the output appears line by line in a block with columns; lines shaped like `diff -u` are coloured. `read` is the reading pause afterwards. It is used before `restart` to show the new version (rev 0042) of the agent's `AGENTS.md`, where only the revision, the hash and a couple of pointers change.
    - `restart`: applies that version (`mv`) and a `sed` over the agent's `AGENTS.md`, plus a corrupted message from z; the map's tentacles take the text off the screen, the brain folds into the singularity, implodes and the service restarts.
  - At the end, the screen switches off and the lines from `case.ending` (or `case.closing`) appear with a button to start again, which clears this edition's progress. The transcript of the last chat only includes the lines before the first scene.
- **Archives**: without `messages` they appear with a padlock and show «Data erased» (or their `note`). With `messages` they read as a transcript starting at time `start`. With `"corrupt": true` they appear only as «Archived» and their messages are shown as loose lines (`> hola?`) in a damaged log.
- «Skip» shows the rest of the chat at once, logs its evidence and empties the channel, but does not skip the interactive part of the finale.
