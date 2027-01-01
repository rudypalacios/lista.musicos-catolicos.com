# To do

What is left. Tick an item when it is closed (`[x]`) and delete it once there is no need to
remember it.

## Where things stand

Phases 0 to 5 are written and merged (songs, setlists, print, the quiet usage fixes and Ajustes), and the
interface is settled: the bar and sync dot, the menu, the lists screen, the inside of a list and singing are
**locked** (`DESIGN-LOCK.md`: not to be changed unless the owner asks in that session). Phase 7 (ChordPro) is done; phase 6
(sections, templates and tags) is under way, one PR at a time (see its item below).

Merged elsewhere (2026-12-01): `musicos-catolicos` #42 (PHP 8.3 only; tests run only when called or by hand), #43 (a note
at the end of a line, a chord in parentheses) and #45 (copy with the chords above, verse numbers on screen), and `mc.musicos-catolicos` #43.

## One contract for Lista, the public site and the admin

The owner's decision (2026-12-02): Lista's behaviour decides, and the public site and the admin are brought to it. The rules
are in the contract of `mc-chordpro` (`docs/chordpro-contract.md` there: input and output, what proves each, what differs). Phases:

- [x] **1. The contract written**, and checked: the fixtures regenerated against the public site's `main` change nothing.
- [x] **2. The public site to Lista's rules:** done in its #48 (spelling in `song.js`; the chord-only stanza in `site.css`, on screen and on paper); the golden test no longer has a `SPELLED` exception.
- [x] **2b. The code moved to `mc-chordpro`** (public repo): parser, chords, transposition, lyrics HTML, syllables, the editor's pure rules and the print cascade, with their tests, the golden fixtures and the contract. Lista imports it, pinned to a commit. `sheet.css` and the lyrics' paper rules (`sheet-print.css`) have moved too; what is left of `print/print.css` is Lista's page (margins, header, fonts). The format bar of the editor has moved too (`editor/lyrics-toolbar.ts` and `css/lyrics-toolbar.css`: the same bar in Lista and the admin). Still to move there: the chord sheet.
- [ ] **3. The admin** (build from `mc-chordpro`, see above): a preview and validation with the public site's PHP (how it is shared is open: Composer or a copy), then
      the input rules (I1 to I3 and I5 of the contract) when a song is saved or pasted. Importing from a PDF or a photo (I4) is left out for now (the owner, 2026-12-02).
- [ ] **4. What is not proven yet:** the CSS (a few cases drawn in Chromium), the input rules (`entrada.json` made from Lista's tests),
      copy (two tests that never meet).

## Next: flow review (its own session)

The screens are settled; what is left to weigh is how a person gets through them. Walk each flow from the
person's side (on the phone first, then the tablet), find where it takes more steps, asks for something it
already knows or leaves the person unsure, and **propose** fixes: nothing is changed before the owner approves
the list, and nothing in `DESIGN-LOCK.md` is touched unless the owner unlocks it. Flows to walk:

- Preparing next Sunday: create a list (or copy last Sunday's: "copiar listado" is paused, see below), add songs
  to each part, change a key, check it, sing it.
- Adding songs: one at a time per part today (a round trip per song), from the library, by import, by writing one.
- Changing a key: only while singing today ("Cantar desde aquí"); decide whether it should also be possible from
  the list or the song's sheet.
- At the church with no connection: open, find the list, sing, go back, what the dot says.
- Leaving and coming back: where the app opens, what it remembers, signing out and in.
- Settings and account: Ajustes and Cerrar sesión (it was Salir) are two taps away since the menu.

Candidates already noted: the key only while singing; duplicating a list; the order and wording of the sheets;
adding several songs to a part without leaving the picker; moving a song to the start or the end of its part;
dragging to reorder (phase 6).

## Compatibility shims (what is kept, and why)

The owner has real data in the app (`CLAUDE.md`, "Compatibility with the owner's data"). A shim stays while
something the owner has could break without it:

- `withShift` (`data/library.ts`) and the `Number.isInteger(song.myShift)` guard in `Setlists.addItem`: songs saved
  on a device before "mi tono" have no `myShift` until they change; without the default the song page and the key
  of a new item would be `NaN`.
- `myShift` / `starred` / `status` optional on the server (`SongChange`, `SetlistChange`, the `COALESCE` in both repositories):
  a record queued or saved on a device before those fields is pushed without them, and must keep what is stored.
- Items with no `fixed` mark (`Setlists.followMyShift`): made before "mi tono" reached the lists, they are read as following it only while their key is the old "mi tono"; any other key is marked `fixed` the first time "mi tono" changes.
  Remove once every list of the owner has been through one change of "mi tono".
- `withDefaults` (`data/library.ts`) reads a song stored before the state (`Song.status`) as published, and `pickSong`
  (`api.ts`) does the same for a record the server sent without it.
- `songs` / `setlists` each optional in `PushAction` (at least one): an app from before the lists pushes songs only.
- The upgrade of the on-device database (`data/idb-store.ts`, versions 1 → 3: cursor reset). Version 3 also drops the
  lists of the device (the sections, phase 6 PR 1): remove the whole upgrade once every device has opened the new version.
- `partsOf` (`data/setlists.ts`) reads a list with no sections as the Mass instead of an empty screen: a guard with a defined
  default; the server never stores such a list any more (migration `0008`).

Removed (nothing the owner has needs them): `withStar` (a list with no star reads as falsy anyway), `myShift ?? 0`
and `page.setlists ?? []` in `api.ts` (the server always sends both). When the owner confirms every device was
opened after the lists and "mi tono" shipped, the rest can go too.

## Owner's checks (cannot be done from the sandbox: Safari, real devices, the host)

**Deferred to the end of all the phases:** every iPad check below waits until then, when Claude writes
the owner one complete list of what to try on the iPad. Until then only the Android is tested.

- [ ] **A link of Compartidos → Conmigo blinks** (2026-12-05, the owner): the page of a shared link is a real page load (`main.ts` draws it; the router has no screen for it), unlike Cantos ↔ Listados, which are screens of the router. The way to make it the same is to draw the shared page inside the router like any other screen; not done yet, the owner has not decided it.
- [ ] **Ajustes as an index** (2026-12-05, the owner's mockup): on the iPad and a phone, Ajustes opens as the account card, a search and four rows (Lectura, Instrumentos, Pantalla, Ayuda y privacidad) that each open their screen with "← Ajustes"; in landscape on the iPad the index stays at the left. "Mostrar diagramas" turns the chord diagrams off everywhere (a chord is then plain text) and comes back on the other device after it syncs; no migration (the account's settings are JSON). Check the switches (iOS draws its own `appearance: none` ones) and that the search keyboard shows a "search" key.
- [ ] **Chord diagrams and settings in the account** (2026-12-05): on the iPad and a phone, touching a chord of the lyrics opens its diagram (a sheet from the bottom on the phone, a window beside the chord on the iPad in landscape), the two-finger pinch and the swipe between songs still work with chords on screen, and a change in Ajustes (notation, Instrumentos) shows up on the other device after it syncs. The server applies migration 0025 by itself on the first request after the deploy; nothing to run. The instruments' shapes are worked out from the notes (`web/src/chords/fingering.ts`): the owner should look at a few chords he knows by heart on each instrument and say which look wrong.
- [ ] On the iPad and the Android, installed (`DEPLOY.md`, "Pruebas en los dispositivos", "Cantos (fase 1)"
      and "Listados (fase 2)"): write a song offline, reload, sync; fit-to-screen on the iPad and the
      phone; import the real PDF and see how it lands; the "Descargando… / Hay una versión nueva /
      Actualizando…" flow after a deploy; the 8-day test that a home-screen app keeps its songs.
- [ ] **Phase 2, on the iPad and the Android:** build a list, change a key, sing it (swipe, buttons),
      go offline and sing it again, see it on the other device; delete a song that is in a list.
      Safari's touch events (swipe) and the date field are the parts only a real iPad can confirm.
- [ ] After the deploy, check the tables are `utf8mb4` (migrations `0003` and `0005`; `DEPLOY.md`,
      "Comprobar el primer deploy", step 3), `setlists` included.
- [ ] After a squash merge, delete the work branch: its early commits hold fragments of real lyrics
      (the squash commit of #3 on `main` still does; rewriting `main` is the owner's call).

## Small things to do when convenient

- [x] **Import what a link shows** (phase 1 of "Compartidos e Importar"; the owner approved the plan and the mockup of the preview on 2026-12-04: `web/src/import-shared.ts` (pure),
      `views/import-shared.ts`, route `/importar/:code`, `Setlists.createFromItems`, `tests/e2e/import-shared.ts`). The visitor's page has an "Importar" button beside "Cantar"; it leaves for
      the app (the visitor's page holds no data of the device), which opens the preview: one mark per song, and a song the person already has starts unmarked as "Ya lo tienes" (the same title and
      author and, when the link carries the lyrics, the same lyrics; with no lyrics only title and author), so the new list uses theirs unless they mark it for another copy. It copies only what the
      link carries (title, author, lyrics if shared, key of each song in the list, sections, order, divided pages); tags, notes and "mi tono" of the owner never travel. A link with no lyrics imports
      songs with title and author only. It writes to the device like any song, so it works signed in, offline (from the visitor's reading copy) and with no account (a guest, who is asked about it
      when they sign up). Songs come in as drafts, as in every import. **Open:** the entry point for a single shared song (its page is the singing reader, whose "⋯" sheet is locked); the route and the
      preview already handle `kind: 'song'`, and "Compartidos conmigo" (phase 3) will link to it. `/privacidad` says that a visitor can import a copy (updated 4 December 2026).
- [x] **Compartidos "Por mí"** (phase 2 of "Compartidos e Importar"; `GET /api/shares` → `{lists, songs}` of the active links, `views/shares.ts`; the 4th menu entry after Listados; `DESIGN-LOCK.md` "Menu" updated). It has no tabs yet: they come with "Conmigo".
- [x] **Compartidos "Conmigo"** (phase 3 and last of "Compartidos e Importar"; `opened_shares (user_id, code, opened_at)`, migrations 0027 and 0028, `GET/PUT/DELETE /api/opened`,
      `Share/OpenedShares.php`: only codes are kept, up to 100 per person, and what each link is gets read from it every time; the shared page keeps the link when somebody signed in opens it;
      nobody is named; a stopped link stays as "Ya no está disponible" until removed; the tabs Conmigo | Por mí; `/privacidad` says it, updated 5 December 2026). Not done on purpose: importing a
      single shared song from its singing page (the locked "⋯" sheet): from "Conmigo" it is one touch.

- [x] **Verse numbers instead of "Verso N" labels** (`sheet.css`, end of file; the owner chose version E of the mockup on 2026-11-21 and asked for it everywhere a
      processed song is shown: the song page, the editor preview, the import review, a shared list, singing). Each stanza is numbered (1., 2.…) as on paper and the label
      is not drawn; a label that is not "Verso N" still is. The number hangs in the sheet's own left padding (`--verse-gutter`, 1.5em; 1.9em from 900px, where the chorus rule
      moves to the title's edge, as the PDF) and not in the page's margin as on the public site: the screens here have a 1rem gutter and the stage clips what hangs outside.
      Copying a song still writes "Verso N" (`copy-sheet.ts`), so the stanzas stay apart in the pasted text. The public site does the same (musicos-catolicos PR). **Owner's check:**
      singing on the tablet (the lyrics lose about 1.5em of width, which "ajustar a la pantalla" gives back by a smaller size).
- [x] **Duplicate a song, copy it with chords above, align pasted sheets by letter width** (`Library.duplicate`, `copy-sheet.ts`, `importer.ts` `columnModel`; the owner's request, 2026-11-21).
      "Duplicar canto" is in the menu of a row of Cantos and in the "⋯" of a song (a copy titled "Copia de …", opened at once). Copying a selection of a song on screen puts
      the chords on a line above the words (only what was selected); it pastes back into the editor as the same song. A sheet pasted from Word, Docs or a PDF viewer has its chords
      lined up with spaces in a proportional font: when half or more of its chord lines run past the end of their lyric the importer measures both lines with Arial's letter widths
      (`chordpro/glyph-width.ts`) and puts each chord on the nearest syllable; a monospaced sheet is read by columns as before. **Also:** in a list, "Enviar a…" in a song's sheet lists only the names of the other sections (the song goes to the end of that one, key and note kept; `Setlists.moveItemToPart`); "Mover" stays for the position. **Not done:** copying from a *saved PDF* in a
      PDF viewer gives whatever order the viewer extracts (a chord, a piece of words, the next chord…: the print puts each word's chord and words together in the PDF); fixing it
      would mean drawing the printed sheet as two rows (chords, words), a change to the print layout of the public site. The OCR of a photo still reads some lone `G` as `C` (see `ocr/words.ts`).
- [ ] Tune the fit limits (`DEFAULT_LIMITS`, `COMFORTABLE_SIZE`, `TWO_COLUMNS_GAIN` in `web/src/fit.ts`) after seeing it on the devices.
- [x] **Reading colours: lyrics and chords as one pair** (`settings.ts`, `views/settings.ts`; the owner approved the mockup): the "Color de la letra" list became four cards
      with a sample each (Clásico, Blanco y rojo, Ámbar y celeste, Verde y rosa), applied as `--lyric-color` / `--chord-color` through the CSSOM (the page's policy refuses
      `style` attributes: the old colour circles were empty in production, which this replaces). Every pair has contrast ≥ 7:1 on the app's background (`web/test/settings.test.ts`).
      Paper stays fixed (black lyrics, dark red chords; e2e under print media). **Decided with the owner:** no free colours (contrast cannot be guaranteed; if ever wanted, a
      picker that rejects what does not read) and no separate colours for paper (the same cause as the white-lyrics PDF bug). Stored ids: `predeterminado`, `blanco`, `ambar` and `verde`
      keep their lyrics; `celeste` reads as the default (nothing breaks). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 37.
- [x] **The lyric colour never reaches the paper** (`print/print.css`): a colour chosen in Ajustes (white, for a dark screen) made the printed lyrics vanish;
      on paper `#print-root .song-sheet` is always black. Checked by `tests/e2e/print.ts` under print media. **Owner's check:** `DEPLOY.md`, item 11 (print).
- [x] Keep the screen awake while a song is open or a list is being sung (Screen Wake Lock, `web/src/wakelock.ts`;
      on by default, an Ajustes choice turns it off). **Owner's check:** Android and iPad (Safari 16.4+; a
      home-screen app only from iOS 18.4), see `DEPLOY.md`.
- [x] A song missing from the picker of a part is written right there: with text in the search the picker offers
      "Crear «texto»" (or "Crear canto nuevo" with an empty library); the form opens with the title typed, and
      saving puts the song in that part and returns to the list (`paths.new(into, title)`, `Route` `new`,
      `editView`'s `start`). Importing from the picker is not offered: a PDF can hold several songs and they do
      not all belong to one part. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 13.
- [x] The picker of a part tells songs apart before adding: each row shows the first two lines of the lyrics
      (no chords or labels, one row each, cut with "…"), and an eye (44px, `icons.ts`) opens a sheet with the whole
      song in the person's notation and "Cerrar" / "Agregar a …" (`views/add.ts`, `songSnippet` in `search.ts`).
      Search now also reads the lyrics (title and author matches first; a song found only through its lyrics shows
      the lines that matched, also on Cantos). No highlight of the matched words on purpose: showing the matching
      line does the job with no offset mapping across accents. Not added: searching inside the key or chords.
      **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 14.
- [x] **The editor's bar: the key, "Formato" and "Insertar" flush on top of the lyrics** (`views/lyrics-toolbar.ts`, `chordpro/insert.ts`, `chordpro/lines.ts`; the owner asked on 2026-11-24 after the mockup "Barra del editor de letra"). One wrapper (`.composer`) has the only border and the radius; the bar and the text sit flush inside it (the text area is untouched). The bar keeps "− key +" in sight and has two menus, so more tools can be added to a menu without widening it:
      **Formato** (minúsculas, MAYÚSCULAS, Tipo oración) and **Insertar**, whose items are drawn as they will look in the song: Sección `{c: }`, Indicación `{ci: }`, Coro `{soc}`, and Capo, Tempo and Compás (`{capo: }`, `{tempo: }`, `{time: }`, which go at the top of the text, and when the song has one the cursor goes to its value). With text selected, Coro wraps the lines (`{soc}` before, `{eoc}` after) and Sección / Indicación turn them into the label or the note; with only a cursor they write the empty block with the cursor inside.
      The preview shows capo, tempo and compás as chips. The three rows under the box (Tono, Formato, Insertar) are gone. Tests: `web/test/chordpro/insert.test.ts`, `tests/e2e/format.ts`.
- [x] **Chords put on the syllables of the editor's preview** (`chordpro/places.ts`, `chordpro/edit-sheet.ts`, `chordpro/chord-builder.ts`, `views/chord-sheet.ts`, `sheet-detents.ts`; the owner asked on 2026-11-24 after the mockups "Acordes sobre sílabas", v1 to v8). Touching a syllable of the preview opens a sheet in the editor's foot, just above Guardar and Cancelar; the chord is put together from its pieces (note, `#` / `b`, number, terms m maj dim aug sus2 sus4 add9, a bass note, "Otro" for anything else: **no list of chords**) and written into the text with every touch, so there is nothing to confirm and the preview, the draft and the leave guard follow as if typed.
      The rules the owner settled: a marked note touched again takes the chord out (no "Quitar", no undo); another note changes the note and keeps the pieces; **"En este canto"** (the chords already in the song, in one row that slides sideways, with an arrow at the side where more wait, that also works with the mouse wheel) repeats a chord with one touch and does not open the details; "En este canto" marks the chord the syllable has and "Nota" only while it is being built (a note touched on a syllable that has a chord starts from zero; pulling the handle up loads the chord into the builder instead); the notes and the chords follow the notation of Ajustes (the text stays English); a syllable touched while the sheet is open moves it there. **On a phone** the sheet has three levels (expanded, low, closed): its handle follows the finger and rests at the nearest, counting the speed of the gesture (`sheet-detents.ts`), grey at rest and the colour of the text while touched; a tap on it toggles; the ✕, Escape, an empty place of the preview and the other tab close it. It is laid out once at its full height and only moved with a transform (nothing that moves touches the layout of the lyrics; the part below the fold is clipped, so it adds nothing to the page's scroll), and `prefers-reduced-motion` turns the animations off. **From 900px** there is room: the sheet is shown whole across the foot in two columns, with no handle and no gesture.
      The preview is drawn another way only in the editor (`CLAUDE.md`, "Source of truth"): every syllable has a slot for its chord, empty where it has none, and a dotted line says it is a place (the space between two words is a place too, for a note played there; the owner asked on 2026-11-24); the chords of the preview follow the notation of Ajustes, like everywhere else (the sheet draws Latin and the editor rewrites it); what is read, sung, shared and printed is `sheetHtml` as it was. `markPlaces` checks that the drawing and the pieces are the same thing before naming any place, so a chord is never written in a wrong one. Sharps and flats are the buttons `#` and `b`, not the musical signs (a font may not have them on every phone). **Not done on purpose:** syllables are not reachable with the keyboard (the textarea is the way for that), and the preview cannot drag a chord from one syllable to another. Tests: `web/test/chordpro/places.test.ts`, `chord-builder.test.ts`, `edit-sheet.test.ts`, `web/test/sheet-detents.test.ts`, `tests/e2e/chords.ts` (a phone and a wide screen, with the drag, the notation and the saved song). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 65.
- [x] **A link to hear the original of a song** (`listen-url.ts`, `views/listen.ts`, `Song.listenUrl` / `songs.listen_url`, migration `0020`; the owner asked on 2026-11-24 after the mockup "Escuchar el canto original", made from the app's real HTML and CSS). One optional link per song, a **reference** (nothing is hosted, it is not a music player). The editor has "Enlace para escuchar" right under the author, which says as the person types what it understood (a YouTube / YouTube Music video "se podrá escuchar aquí", another site "se abrirá aparte", or what is wrong); the server refuses what is not a plain `https` link. **The way in costs the lyrics nothing** (the owner, after comparing a row, an icon in the tools and the menu on the real screens; the mockups "Escuchar el original" and "Escuchar desde el listado"): an option **"Escuchar el original"** in the "⋯" sheet of the song, in three places (the owner unlocked the row of a song in a list, its sheet and the sheet of singing for it, 2026-11-25): **the page of a song** (the sheet's "Este canto", where it opens YouTube's own player **fixed above the lyrics**, which scroll under it and stay in sight; a column at the right from 900px), **a row of a list** and **singing** (where the player is **a sheet from the bottom**: a list has no lyrics on screen, and singing covers them for a moment and gives them back). In a list the songs with a link also have **a ♪** in the row (the same 44px button as the "⋯", just before it; a title that is long is cut with "…" a little sooner; the songs with none have nothing). A link to another site (Spotify…) has no player: the option or the ♪ opens it apart (a link with `noopener`). The song page's tools row has the same ♪ before its "⋯" (the owner, 2026-11-25: the icon is the same everywhere; it toggles the player and hides under 371px wide; singing's bar has it beside the key from 600px and, on a phone, in the place of the dot and the key when the song has a link, with its sheet no longer repeating the option: the owner, 2026-12-06). There is no row on the page of a song (a row cost about 50px of lyrics always; the icon in the tools row does not fit a 390px phone). ✕, a touch outside or the back button close the sheet; ✕ closes the fixed player; closing removes the frame, which ends the sound; offline it says so. **Policy (the owner's decision):** the CSP gains `frame-src https://www.youtube-nocookie.com` and `Referrer-Policy` is now `strict-origin-when-cross-origin` (the player refuses to play with no referrer); **nothing of YouTube is loaded before the touch**; the frame's address is built from the video id, never from the pasted text; `/privacidad` says it ("terceros"); a shared list or song never carries the link. **Not done on purpose:** no audio-only (YouTube's terms do not allow hiding or shrinking the player under 200 px), no Spotify / Apple Music / SoundCloud players (each is a new domain: a deliberate widening of the CSP with the privacy text in the same PR), no link in the shared list yet (the owner is deciding: a switch "Incluir enlaces para escuchar" in the share sheet and/or "copy the list as text" with the links), no "Abrir en YouTube Music" rewrite of a YouTube link. **Later (the owner):** the references will be the owner's own (musicoscatolicos.com and the tutorials): a new case of `readListenUrl`. Tests: `web/test/listen-url.test.ts`, `data/library.test.ts`, `song-draft.test.ts`, `privacy.test.ts`, `tests/Sync/*`, `tests/e2e/listen.ts`. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 67.
      Shared lists and songs carry the link when the song has one, **with no switch** (the owner, 2026-11-25): `listenUrl` in `GET /api/shared/:code` (only when set), a ♪ in the visitor's list rows and "Escuchar el original" in the visitor's tools, the player in a sheet, nothing of YouTube before the touch; `views/privacy.ts` says so. "Copy the list as text" with the links was not asked for.
      The editor has the link field right under the author, and the "Borrador" box moved to the head of the page, at the right of "Nuevo canto" / "Editar canto" (the owner, 2026-11-25: no scrolling down to publish; its explanation is now its tooltip).
      **The player is a floating window** (`views/float.ts`, the owner 2026-11-25): in a list, while singing and on the song page, on a phone too (no sheet, no backdrop, so the lyrics can be touched and scrolled with it open; the docked player with its fold chevron was removed on 2026-11-26). Dragged by its bar; on a phone it may be pushed past an edge leaving its bar; the place is remembered per device (`localStorage`, optional). **Known risk, the owner's call:** YouTube's terms ask for the embedded player to be in sight, and hiding or folding it while it plays may be restricted by YouTube; and Safari may pause an iframe that is out of sight (to be checked on the devices). The back button no longer closes the player (it is not a sheet).
      **A full sync** (2026-11-26, the owner's tablet showed the song without its link: it had read the song with the older app, which dropped `listenUrl`, and the cursor was already past it): a sync the person asks for (the dot, pull down) reads everything again from cursor 0 (`SyncEngine.sync({ full: true })`), and `PULL_SHAPE` (`data/pull-shape.ts`) makes every device do one full sync by itself after an update that adds a field to a record. Cost: a manual sync downloads every song once (one user, a few hundred songs).
      **Tablets** (2026-11-26, the owner's tablet showed it big and undraggable: it is under 900px wide, so it got the docked phone layout): the player of the song's page floats from 600px (`FLOATS_FROM`), small and draggable; the same day the phone got the same window (no docked player left). The remembered place is kept per kind of screen (phone, tablet, wide).
- [x] **The page of a song shows what a sync brings** (2026-11-26, the owner's tablet kept the old author after a sync until the app was closed and opened again: the page of a song was read when it opened and did not listen to `onData`, as the lists do). **Audit of every screen:** the lists, templates, sections and the list's own page already listened to `onData`; the pages that hold one record did not. Now `views/redraw.ts` (`redrawOnChange`) makes the page of a song and the singing of a list draw themselves again when what they show changed on another device (title, author, lyrics, link, state; for singing also the order and the sections; never the person's own key), a playing player is not cut (it waits for the ✕), and the song picker of a section reloads. The importer is left alone (it holds what the person is typing). **The editor of a song** draws itself again from what arrived while nothing was typed in it (the link taken away on the web showed on the tablet's open editor), and with something typed it is left alone and says "Este canto cambió en otro dispositivo… Si guardas, tu versión reemplaza a la otra" with "Cargar lo nuevo" (saving counts as busy: it changes the song and goes on to another page). `tests/e2e/refresh.ts` covers the song page, singing and F5 with two devices.
- [x] **The back button closes the sheet of chords; leaving the editor of a song with changes asks first** (`holdBack` in `views/sheet.ts`, `views/edit.ts`; the owner asked on 2026-11-24 after leaving a song by mistake, almost finished). The open sheet of chords takes an entry in the history like the other sheets, so the back button closes it (with the way down) and the person stays in the editor; closed any other way it gives the entry back. The editor of a song had **no** protection (only the editor of a template did): now, with something changed and not saved, the back button, the menu, a link of the bar and Cancelar ask "¿Salir sin guardar?" with **Seguir editando** (also Escape and a touch outside), **Descartar** and **Guardar**; saving there goes on to where the person was heading, and with no title it stays and asks for it. Nothing changed asks nothing. **A new song has both, by the owner's decision (2026-11-24): the draft is for the app closing or hanging, the question is for leaving by mistake;** "Descartar" there also takes the draft away, and Cancelar with something written asks before it drops anything. Tests: `tests/e2e/leave.ts`. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 66.
- [x] **Format of the words and indications in the editor** (`web/src/chordpro/letter-case.ts`, the "Formato" and "Insertar" rows of `views/edit.ts`; the owner asked on 2026-11-23): three buttons change the case of the lyrics only (minúsculas, MAYÚSCULAS, Tipo oración: a capital at each paragraph and sentence; a chord or a directive is never touched, since "Am" in capitals would be another chord), on the selected lines or on all of them, with "Deshacer";
      "Indicación" inserts `{ci: }` on a line of its own. An indication already existed (`{ci: Intro}`, an italic note in the stanza) but read as a verse: a stanza of only chords and notes was numbered and left an empty row under the chords; both fixed in CSS (`sheet.css`, `print/print.css`),
      which is a **difference from the public site** (listed in `CLAUDE.md`; to tell the site's owner). Tests: `web/test/chordpro/letter-case.test.ts`, `tests/e2e/format.ts`.
- [x] **A divided page: two songs on one page while singing** (`SetlistItem.withNext`, `data/pages.ts`, `Setlists.joinWithNext` / `separate`, `views/perform.ts`, the visitor's `views/shared.ts`; the owner asked on 2026-11-23 after three mockups, and unlocked singing, its "⋯" sheet and the shared page in `DESIGN-LOCK.md`).
      The person divides the page of a song with the next one from the "⋯" sheet; the two share a page in two squares (side by side on a wide screen, one over the other otherwise; the layout is the device's, the union is the list's and travels with the shared link).
      The bar, the key tools and the dock speak of the selected square. **"Solo hoy" moved from the bar to a dock** (one row at the foot, every screen size, with "Deshacer"; new). No migration (a field of the item, optional on the wire). Tests: `web/test/data/pages.test.ts`, `tests/e2e/split.ts`.
- [x] **"Mi tono" reaches the lists** (`SetlistItem.fixed`, `Setlists.followMyShift`, `App.setMyShift`; the owner asked on 2026-11-23). Saving "mi tono" (from the song page's "Como mi tono", or from singing) moves the song in every list that follows it.
      Precedence: **only today › this list (`fixed`) › "mi tono" › the song's own key.** A key saved "En este listado" (or a song added in another key than "mi tono") marks the item `fixed` and "mi tono" leaves it. Items made before the mark:
      the first time "mi tono" changes, one still at the old "mi tono" follows it and one at another key is marked `fixed` (it was a key of its own). Side effect: a list that follows and moves is rewritten, so it rises in "Recientes"
      (one record per list, newest edit wins). Test: `tests/e2e/mytone.ts`.
- [x] **Cb Db Fb Gb Ab are shown as B C# E F# G#, Eb as D#, and E# B# A# as F C Bb** (Si Do# Mi Fa# Sol#; `PREFERRED_SPELLING` in `web/src/chordpro/chord.ts`; the owner asked on 2026-11-08, Ab → G# included, confirmed twice). It is the app's one deliberate difference from the public site's `song.js` (golden test adapted); the editor's − / + writes the new spelling into the text; songs already holding those flats are untouched until a chord is moved. **To tell the public site's owner when the two systems are mixed.**
- [x] **The state of a song: draft or published** (`Song.status`, migration `0019`, synced; the owner asked on 2026-11-08 and unlocked the song rows of Cantos, of the picker and of a list in `DESIGN-LOCK.md`):
      a draft carries a grey "Borrador" pill after its author and key wherever it is listed (`draftTag` in `web/src/dom.ts`); publishing only takes it away, there is no "Publicado" tag. The editor has a
      "Borrador" box under the tags (a new song, imported ones too, starts as a draft so it is checked first; every song that existed is published). It is also in the head of the song page, in the "⋯" sheets of a song, in the picker's preview and in singing (its bar, its strip and the list of songs; the owner asked for "everywhere" on 2026-11-08). Not marked: the shared page (a link shows nothing of it).
      **Also, on the same day:** from 900px the key and Guardar of the song page ride in its bar, just left of the "⋯" (`.song-tools` in `styles.css`; a phone is as it was). The page of a song names itself in the bar (name, key on screen, "Borrador") like singing does, and from 900px singing has the key and Guardar in its bar too. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 61.
- [x] The key of a song in a list (PR 1 of 3, the owner's design: `maquetas del tono`): in Cantar's "⋯" sheet, **Tono**
      (`views/tone-control.ts`): − / + move the key **for today only** (kept on the device in `today-keys.ts`, never synced,
      expiring at 5 in the morning, surviving a reload) and **Guardar** leaves it in the list; "Listado Fa" goes back to the
      saved key. The row of the list shows "hoy" beside a key of today and the folded strip shows it in amber. The sheet
      is Tono + Letra only: Nota (already gone), Pantalla, Ajustes and Salir left it; a screen lock that fails now says so
      with a toast. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 15.
- [x] The key of a song in a list, PR 2 of 3: **"mi tono"** (`Song.myShift`, migration `0007`, synced; 0 is the written key, the
      same as none): a song added to a list starts in it (superseded on 2026-11-23: it now follows it, see "Mi tono reaches the lists"). "Guardar ▾" in Cantar offers
      "Solo hoy / En este listado / Como mi tono / En el listado y como mi tono" and the line under it says "Mío Re"; the song
      page in Cantos has the same control (compact: the line shows only while there is a change) with "Guardar como mi tono", and
      the song opens in it (the address carries `?t=` only when the key is not the person's own). **Owner's check:** `DEPLOY.md`
      "Fases 4 y 5", item 16.
- [x] The key of a song in a list, PR 3 of 3: **touching a row sings it from there** (a button, no longer nothing), and **"Editar
      letra y acordes"** at the end of Cantar's "⋯" sheet (`/cantos/:id/editar?volver=…`, which comes back to Cantar). The edit
      screen says in one line "Está en 3 listados" and, when the edit moves the song's written key, "El tono original pasó de
      Do a Re" (each opens its text with an info button). **Rule:** editing a chart never changes what is sung: when the written key
      moves, "mi tono" (if set), every use of the song in a list and the keys of today move the other way (`keys.ts`,
      `Setlists.retuneSong`, `App.updateKeepingKeys`). A song with no key (no chords, no `{key}`) is never retuned.
      **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 17.
- [x] A chord typed in lowercase (`[c]`, `[am]`, `[bb]`, `[g/b]`) is capitalised by the editor when it previews and
      saves (`chordpro/capitalise.ts`), so it is read as a chord without the person fixing the case; the parser is not
      touched (as the public site's). A bracket that is not wholly a chord (`[bis]`, `[x2]`) stays as written.
      **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 18. The Cantar sheet also gives its "Editar letra y acordes" room
      above and below its line.
- [x] The lists screen: the star of each row became a "⋯" that opens a sheet (`views/lists.ts`) with "Destacar" / "Quitar de
      destacados" and **"Duplicar listado"** (`Setlists.duplicate`: a copy with the title "Copia de …" and no day, the songs in
      their parts and order and the key each has in the list; no star, no notes, songs deleted since left out; it opens at once and
      a toast says where it came from). The sheet is where sharing and other per-list actions will go. Not done: copying from
      "＋ Nuevo" (the owner chose the row's sheet), an undo for the copy ("Eliminar listado" is in the same sheet).
      **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 19.
- [x] "More options" is one drawn icon, three dots one above the other, on every screen (owner's choice; Cantar's bar no longer
      types a character). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 20.
- [x] A starred list shows a small yellow star (drawn, `--star`) after its details on the lists screen ("10 cantos ★"),
      so the yellow is seen without opening the sheet. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 21.
- [x] Every icon is drawn (SVG, `icons.ts`), none typed: the back arrows, the "＋" of "Nuevo" and "Fecha", the − and + of the key
      and of A− / A+, the arrow of "Do → C", the check of "App actualizada", the ✕ of the install bar, the chevron of the
      position button and the star of "Destacados" (yellow). In the lists sheet "Destacar" shows an empty grey star and
      "Quitar de destacados" the filled yellow one. The reader's old key group (− / key / +, only used before `externalTone`)
      is gone. Back links are named "Volver a …" for screen readers (their text is still the name of the screen).
      **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 22.
- [x] **"Guardar" does what is marked** in the arrow's menu (`views/tone-control.ts`): touching an option only marks it (it starts on
      "En este listado"; the mark is forgotten when the change goes), and "Guardar" does the marked one. With "Solo hoy" marked it
      writes nowhere and says "Queda solo para hoy". The look of the menu is unchanged. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 16.
- [x] **A copy of a list is "Copia de …" with no day** (`copyTitle`; a copy of a copy keeps one "Copia de", and a long name is cut to
      the limit), and a day could be removed from a list (**superseded: the day is no longer shown inside a list**): a "✕" of 44px (`Quitar la fecha`) beside the day chip, only while there is
      a day (a date field cannot always be emptied by hand, e.g. on an iPad). The day was already optional in the model;
      "＋ Nuevo" still starts for today. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 24.
- [x] **"Eliminar listado" moved to the lists screen**: it is the last action (red, set apart) of the row's "⋮" sheet, and it
      asks first with a dialog drawn by the app (`views/confirm-dialog.ts`: "Cancelar" is the focused answer, Escape, a touch
      outside and the back button also cancel) instead of the browser's `confirm()`, which looks different on each device. A
      toast says "Listado eliminado". It is gone from inside a list, whose "⋮" now only prints (so it is hidden while the list has
      no songs; **superseded by the next item**). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 23.
- [x] **Delete a list from inside it too** (the owner unlocked the "Inside a list" row for this, `DESIGN-LOCK.md` updated): the list's "⋯"
      is always shown (it used to hide with no songs) and sits in the corner beside the name; under it one row with the count
      and a smaller "Cantar" at the right. **The day is no longer shown or edited inside a list** (the owner: not needed for now); it is
      still stored, so it can come back, and **the lists screen's row no longer shows it either**; the chip and its "✕" are gone. Its sheet prints only while there are songs and ends with "Eliminar listado" (red, set apart),
      which asks with the same dialog as the lists screen (`views/delete-list.ts`, shared) and goes back to Listados.
      **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 29.
- [x] **Cantos like Listados** (the owner's mockup; `views/list.ts`): search, Importar and Nuevo canto in one row (the search alone on a phone),
      "N cantos" under it, flat rows in one column (title, "Autor · key", "⋯"; touching a song opens it), and a sheet with "Editar letra y
      acordes" and "Eliminar canto". Deleting a song (here and from the edit screen) asks with `confirmDialog` and names the lists it is in
      (`views/delete-song.ts`); the browser's `confirm()` is gone there. Signing out with unsent changes (`signOut`, in `main.ts`) asks with `confirmDialog` too (`DEPLOY.md` "Fases 4 y 5", item 32): no `confirm()` is left in the app.
      **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 30.
- [x] **New song, PR A of the review** (`views/edit.ts`, `views/import.ts`): a missing title is said at the title field (marked,
      focused, message under it) and no longer at the foot of the form; a song saved with no lyrics says so in a toast (allowed: a
      title first, the lyrics later); a **repeated title is neither warned nor blocked** (the owner: several "Santo" and "Gloria"
      exist); Importar draws its own "Elegir PDF" button instead of the browser's, with a shorter explanation; the import cards
      capitalise a lowercase chord (preview and save) like the editor. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 25.
- [x] **Import from a photo or a screenshot** (`web/src/ocr/`, `views/import.ts`; the owner approved the mockup, version A: three cards, no tabs): "Importar" has two more cards,
      **Tomar fotografía** (the camera; hidden where the pointer is a mouse, so on a computer) and **Cargar imagen** (the gallery; a file can be dropped on it from a computer), with a note under
      them ("Mejor con acordes impresos…, los escritos a mano también se intentan leer, pero sin garantía de calidad"). The picture is read **on the device** by Tesseract (WebAssembly in a worker of this
      origin, Spanish data; nothing is sent anywhere, so the privacy text is unchanged): once for the letters and once with an alphabet of only what a chord is made of, and `words.ts` puts them together (it
      straightens the page by the baseline of its lines, drops the noise the first reading leaves in the chord rows, reads a stray low-confidence letter above the lyrics as the C the second pass missed, sets a title
      across two columns apart) before the PDF's own layout puts each chord on its syllable. The review shows "Leído de una imagen. Revisa los acordes…". Measured on the owner's three photos (not in the
      repo): printed chords come out almost all right (a sheet in two columns with a decorated background: every chord but one), a screenshot with printed chords is good, and chords written by hand in pen
      mostly are not read (the lyrics are). **Known limits:** sharps (`#`) are often lost, a sheet turned 90° is not turned back, the reader (~6 MB: engine + language data) is not kept for offline use (like the PDF
      reader), and the policy in `public/.htaccess` now allows `wasm-unsafe-eval` (the only widening). **Not done on purpose:** a model of vision on a server (not free, and it would send the photo to a third party). Public
      use would not cost anything per person (it runs on each device). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 45 (the iPad at the end: Safari must accept `wasm-unsafe-eval`; if it does not, the card must say so).
- [x] **Share a list by a link** (`src/Share/`, migrations `0012` and `0013`, `web/src/views/shared.ts` and `share-sheet.ts`; the owner approved the mockup, unlocked the two "⋯" sheets for it
      and chose "cualquiera": the link is public): "Compartir listado" is a new action in the "⋯" of each row of Listados and of the list itself. Its sheet has a switch **"Incluir letra y acordes"**
      (on by default, with the notice that the words belong to their authors), "Crear enlace" and, once shared, the link (to copy, or "Compartir…" where the phone has its own), the same switch (it applies at
      once, the link stays) and "Dejar de compartir" (asks first; the link dies for good, sharing again makes a new code). Anyone with the link reads the list at `/c/:code` with no account, in
      the look of the public site (its header, footer, tracks list and lyrics; no menu, nothing to edit), opens a song (`/c/:code/:n`), moves the key for themselves and prints. The server's public answer
      carries only the title, the sections shown, the songs in order with the key each has in the list and (if chosen) the lyrics; a stopped, never given, malformed or deleted-list link all answer the same
      404, an address that keeps missing is slowed down (`MissThrottle`), and the answer can be kept a minute with an ETag. The visitor's page has no cookies, analytics or ads and asks for nothing from another
      origin (checked under the production policy). **Left for the owner:** publish the privacy text proposed in the PR in `musicos-catolicos` (Privacidad) and decide whether the lyrics switch stays on by default.
      **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 46.
- [x] **`main.ts` split by concern** (`web/src/shell/`; no change in what the app does): it had grown to 530 lines that mixed the page's entry, the frame (bar, menu, toasts), the map of addresses to views, the address bar and the back button, and
      the session (who is in, the welcome, signing in and out, trying with no account), all sharing module-level variables. Each is now a module that owns its state and receives what it needs (`createScreen`, `createFrame`, `runNavigation`,
      `routeView`, `createSession`), and `main.ts` only puts them together. Behaviour is checked by the whole e2e suite, which is unchanged.
- [x] **Try the app with no account** (`web/src/guest.ts`, `views/welcome.ts`, `App.startGuest` / `adoptKeepingGuestWork`; step 2 of open sign-up; the owner approved the mockup and the changes to the bar, the dot and Ajustes on 2026-11-03):
      a device with nothing on it and no session opens on a welcome ("Probar sin cuenta" / "Ya tengo cuenta"); a guest writes to the device, nothing is synced, the dot is an empty circle, a line under the bar says so and offers
      "Iniciar sesión", and Ajustes says "Sin cuenta". Signing in asks, only if something was written, to add it to the account, drop it or cancel (cancelling changes nothing). The Mass of the account always wins over the guest's.
      **Not done:** creating an account (step 3), so "Crear cuenta" is not offered yet. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 58.
- [x] **Share one song by a link, and a preview that names what the link opens** (`SongShareRepository`, `SongShareAction`, `SharePreview`, `Http/ShellPage`, migrations `0014` and `0015`; the owner asked
      for it on 2026-11-02): "Compartir canto" is in the "⋯" of the song's page. Its sheet is the list's without the lyrics switch (a song's words always go; the owner's plan said "the same switch", but a song
      without its words shows nothing, so I left it out: say if you want "solo título" anyway). The visitor opens straight on the song, in its own key (not the owner's "mi tono"), with the reader's tools and no list around it.
      The link of a list or of a song now carries its name in the page's `<title>` and `og:` tags, so WhatsApp and the like show "Misa del domingo" and not "Listas". No image in the preview yet.
      **Next, by the owner's plan:** "Compartidos conmigo" (links opened, kept for the account) and then sign-up with Google; neither is started. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 55.
- [x] **"Compartir" as a button at the right of each menu's title** (`sheetShare` in `web/src/views/sheet.ts`; the owner asked on 2026-11-02, after a mockup, and unlocked the two sheets in `DESIGN-LOCK.md`): the song page, the "⋯" of a row of Cantos
      (which had no share before), the "⋯" of a row of Listados and the "⋯" inside a list show it; "Compartir canto/listado" is no longer a row. The title of every menu has 1rem under it before its line. The Listados row menu had lost its
      title in the previous change: it is back. **Not done:** the song rows inside a list keep their sheet as it was (no share). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 56.
- [x] **The visitor's page, thin and offline** (`web/src/views/shared.ts`, `shared-store.ts`; the owner approved mockup v6): the page is the same PWA, so it registers the app's service worker
      and **keeps a copy of the list it opens** in a database of its own (`lista-shared`, at most 20 copies, nothing mixed with the person's data): with no connection it opens the copy and
      says "Sin conexión. Estás leyendo la copia guardada el …"; a link found stopped deletes its copy; a list never opened says it needs a connection. The layout gives the lyrics the screen:
      a header of one row (the mark of the site), a list with small titles, the foot of the site **folded away** (a small tab ⌃ at the bottom edge opens it over the page, ⌄ closes it), and a song
      as when singing a list: a thin bar (back, title and place, ‹ ›, the tools button), **the app's own reader** with the lyrics fitted to the screen, the tools (key, size, Do/C, print) **folded
      under the bar** and dropping over the lyrics without moving them, **a swipe** (or ← →) to change song, and no "Siguiente" block. The privacy text proposed in the PR says that a copy of the
      list and the reading preferences stay on the visitor's device. **Left for the owner:** publish that text in `musicos-catolicos` (Privacidad). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 47.
- [x] **A list from an import** (`web/src/import-list.ts`, `views/import.ts`, `Setlists.createWithSongs`, `createTemplatePickSheet` in `views/template-choices.ts`; the owner approved the mockup; it was first decided against, 2026-11-01,
      and came back once the template was in the middle): next to **Guardar**, **"Guardar y crear listado"** (shown when at least two songs would go in the list: the marked ones and the ones the person already has). It opens the
      same sheet as "＋ Nuevo" ("Selecciona una plantilla": the person's templates, last used first, and "En blanco"; no "Administrar plantillas", it would leave the review). Picking one saves the songs as Guardar does and
      makes the list in **one write** with the template's sections, titled from the template and the day; each song goes in the section whose tag (`tagOf`: the Mass's short tag, or the section's name) is one of its tags, a blank list
      (one section) takes everything in the order of the file, a song the person already has ("Ya la tienes") goes in as their own song (not a copy, and a repeat in the file stands for the first), one unmarked on purpose goes
      nowhere, and what fits no section is saved but left out of the list (the notice says how many). If nothing fits, nothing is saved and the person is told to try another template ("En blanco"). The list opens and the
      notice offers **Deshacer**, which removes the list and leaves the songs. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 48.
- [ ] A help page (FAQ) in the app: `faq.md` holds the first notes (the draft of "Nuevo canto"); make it a screen later, in Spanish, reachable from Ajustes.
- [x] **New song, PR B** (`views/edit.ts`, `song-draft.ts`, `importer.ts` `convertPastedSheet`; the owner approved the mockup): "Escribir | Ver"
      above the lyrics on a phone (side by side from 900px), Guardar / Cancelar fixed at the foot, a sheet pasted with chords over the words is
      converted once with "N acordes convertidos" and "Deshacer", and a draft of the new song is kept on the device (`localStorage`, one per
      device, cleared by Guardar, Cancelar, Descartar and sign-out; not used when the song starts from a part's picker). **Owner's check:**
      `DEPLOY.md` "Fases 4 y 5", item 26. Not done on purpose: converting Latin chord names to English on save (the owner has not decided; the
      parser already reads both), "Agregar a un listado" after saving from Cantos.
- [x] **Import review, in rows** (`views/import.ts`, `import-review.ts`, `attentionOf` in `importer.ts`; the owner approved the mockup): pasting converts at
      once; one row per song (mark, title, "N acordes · M líneas"), flagged only with what needs a look (`attentionOf`: Sin acordes, Dos columnas,
      Acordes sin letra, Cejilla; the report of chords written in the standard form is not one of them); a song with no title shows its field in the row with
      "Título requerido" and a suggestion under it (the first line of the lyrics); Guardar at a fixed foot, blocked while a marked song has no title; a song
      with the same title and text as one held starts unmarked ("Ya la tienes"). Measured on the owner's four PDFs (not in the repo): 12 songs went from 5673px
      to 2040px. The PDF reader message says a connection is needed every time (it is not cached). **Left out on purpose (the owner):** creating a list from
      an import (revisit with the templates, phase 6, since not every list is a Mass) and reading titles and authors by their layout in the PDF headers.
      **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 28.
- [x] **Import, the file and the tabs** (`views/import.ts`, `import-review.ts`, `pdf/read.ts` `onProgress`; the owner approved the mockup): "Elegir PDF" is a card
      with the `upload` icon (drop a file on it from 900px), the chosen file shows its name, pages, size and a bar that fills page by page
      ("Leyendo página 2 de 4…", then "Listo" and "Cambiar PDF"; new icon `file`), the PDF's text is no longer poured into the paste box, each open row has
      **Letra con acordes | Vista previa** opening on the preview, and a song repeated inside one import ("Repetido", `repeatedInBatch`) starts unmarked.
      **Decided with the owner:** the PDF reader (about 1.7 MB: chunk 0.49 + worker 1.24) is **not** kept for offline use; the message says reading
      a PDF needs a connection and pasting does not. Pasting stays (offline, text from Word or the web, fixing by hand); only the "Convertir" button is now
      secondary. Nothing about privacy changes (the PDF is still read on the device). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 34.
- [x] **The song page: one row of tools, the rest behind "⋯"** (`views/view.ts`, `reader.ts`, `tone-control.ts`; the owner approved the mockup): the key
      (− Do +), A− / A+ and "⋯" are one row above the lyrics (a second line shows only while the key is changed, with the same "Guardar ▾" as singing: "Solo por ahora" / "Como mi tono");
      the "Tono Do" pill is gone from the head (`keyPill: false`; singing keeps it); the sheet of "⋯" has **Letra** (notation, fit, columns: `reader.display`)
      and **Este canto** (print with chords / lyrics only, "Editar letra y acordes", and last, red and set apart, "Eliminar canto", which asks first
      and goes back to Cantos). The loose "Imprimir" (`print-menu.ts`) and "Editar" buttons, `.viewer__bar` and the old overrides of the tone control
      inside `.toolbar` are gone. **Next, its own PR:** "Agregar a un listado" in this sheet (pick a list and a part). Not touched: the "C → Do" of singing
      (locked; the owner may ask to change it). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 35.
- [x] **Add a song to a list from its page** (`views/add-to-list.ts`, the owner approved the mockup): "Agregar a un listado" is the first action of the song
      sheet; its own sheet has two steps, the list (starred first, "Nuevo listado" at the end) and the part of the Mass (counts, "opcional", "Ya está aquí");
      touching a part adds the song at its end (`Setlists.addItem(…, transpose)`), closes the sheet and says where. The song goes in the **key on screen** when it is
      not "mi tono" (the sheet says "Entra en Re"). Depends on #50 (the song page's sheet). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 36.
      **Phase 6 did all of this:** the second step lists *that list's* sections, `addItem` validates against them (PR 1) and "Nuevo listado" in this sheet
      asks which template (PR 3).
- [x] **New song / edit song on a wide screen** (from 900px, `views/edit.ts`, `styles.css`): "Vista previa" is titled outside its box like "Letra con
      acordes" and the two boxes are level; Guardar / Cancelar keep their size at the right, level with "Eliminar" (the same button, moved into the foot
      while the window is wide; a new song has none). The phone is unchanged. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 31.
- [x] **The picker of a part lists songs like Cantos** (`views/add.ts`, `styles.css`): flat rows, the title, "Autor · Do" under it (the key a little brighter),
      the eye at the end (blue, it reads the song); the first lines of the lyrics still show under it to tell songs apart, and "Ya está aquí" goes in the
      detail line. The cards and chips it had are gone. **Rule (the owner):** a song looks the same wherever it is listed. **Owner's check:** `DEPLOY.md`
      "Fases 4 y 5", item 33.
- [ ] Adding several songs to one part takes a round trip per song (the picker returns to the list).
      If that is slow in practice, let the picker stay open and show what has been added.
- [ ] **Paused (owner, after the UI session).** Duplicate a list ("copiar listado") to start next Sunday's from this
      Sunday's (the "Nuevo listado" sheet with "copy of the last one" was sketched with the owner; no schema change).
- [x] The setlist screen (`views/setlist.ts`), lighter: flat sections, one line per song (title, "Autor · key"),
      a song is not a link here (touching its title does nothing; it is opened by singing from it), a "⋯" per song (sing from here, move up/down within the part, remove with an
      "undo"), a compact header (title edited in place and growing, the day as a chip, "▶ Cantar", and a "⋯" with
      print and delete), an empty part as one line, two columns in the order of the Mass on a wide screen. The key is
      no longer changed here (it is changed while singing, which saves it to the list item); it is shown to read, in
      amber when it is not the song's own. The app's own icons are in `web/src/icons.ts` (Simple Icons is for brand
      logos only and has none of these). Adding a song is always in the head of the part (words while it is empty,
      a "+" once it has songs, and from the fourth song also one at the end: `ADD_AT_END_FROM` in `setlist.ts`).
      The head of a part is a band, a song carries its number (2026-12-30; before it had no mark, only the indent: a dash, a square, a dot, a note and a bar were weighed with the owner; the marks that depend on the device's font were ruled out: everything must look the same on every device), empty parts are a dashed outline, and the gap between
      parts is 1.15rem (the rows keep their 3.5rem: they are what is touched).
      Owner's check: `DEPLOY.md` "Fases 4 y 5", item 11.
- [x] Dragging a song to reorder it, and "al inicio / al final" (phase 6, PR 6, above).

## Phase 2: setlists (done, awaiting the owner's devices)

- [x] Mass template from `MASS_PARTS` (`web/src/mass.ts`): every part is a slot, five are marked
      "opcional", and the sign of peace has its explanation behind a visible ⓘ button.
- [x] One or several songs per part; key per item (semitones, −11…11) **for that list only**; order within the part; at most 80 items and 60,000 bytes of items per list.
- [x] A list is one record with its items inside, in the same store, queue and sync as songs, with one
      change counter for both (`Sequence`, `ChangeFeed`; `GET`/`POST /api/sync` carry `songs` and `setlists`).
- [x] Screens: `/listados`, `/listados/:id`, `/listados/:id/agregar/:part`, `/listados/:id/cantar/:n`, and
      the "Cantos | Listados" tabs. The song reader (`views/reader.ts`) is shared with the song page.
- [x] Deleting a song that is in lists asks first and names them; the lists then show "Canto eliminado".
- [x] IndexedDB version 2 (`setlists`, `pending-setlists`); upgrading from version 1 keeps the songs and
      the unsent queue and pulls everything again once, because a version-1 cursor may have gone past
      setlists it could not read.

## Usage feedback (owner's list, in phases)

Phase 4, quiet and quick (no schema change):

- [x] A toast says a change was saved ("Guardado en este dispositivo", then "Guardado y sincronizado");
      no save button, everything saves as it is typed (`web/src/toast.ts`).
- [x] After picking a song the list opens at that part with the new song marked; "back" from a song
      returns to the same place in the list.
- [x] "Aclamación memorial" explains itself with the ⓘ button.
- [x] The same song in two parts is allowed, with a notice when it is added (not while searching) and on both rows.
- [x] No notes anywhere (owner's call: unused; a capo goes in the lyrics as `{capo: 2}`). The "Nota" field behind "⋯"
      while singing, its dot on "⋯" and `Setlists.setNote` are gone, and the setlist screen showed none already.
      **The data keeps them** (`Setlist.notes`, `SetlistItem.note`, the API and the columns, untouched), so what was
      written is not lost and an old copy of the app still syncs; they are just not shown or edited. Removing the
      fields from the API and the database would be a destructive migration: only if the owner asks.
- [x] Swiping between songs: no browser rubber-band or sideways pull (`overscroll-behavior`,
      `touch-action`), and the next song slides in. **Owner's check on the Android:** the stretch is gone.
- [x] Wide screens: parts in two columns, each song's tools on one line.

Next, in this order (design agreed with the owner):

- [x] Phase 5, settings (this branch): an Ajustes screen per device (chord names, lyric colour,
      fit, columns auto / 1 / 2, keep the screen on); a columns button in the reader on wide screens;
      the Ensayo / Evento modes were dropped: the only difference was whether the note could be edited.
      Singing has one floating bar: a row with back, part and song, the position button (a list of the
      songs to jump to) and "⋯" (a sheet with every tool, the note, Ajustes and Salir); it folds
      to a strip with the title and key while the lyrics scroll down and returns on scroll up or a tap;
      The song follows the finger on a swipe; the lyric size is kept on the device, one per song (the same in
      the library, in any list and on a shared link; the owner's decision, 2026-11-15). The quick pill was tried and removed (the owner prefers just "⋯");
      it can come back later if wanted. A± nudge the size the fit chose. Settings are not synced between
      devices on purpose (a tablet on a stand and a phone want different things); sync them later if
      the owner asks.
- [x] The lists screen, lighter (`web/src/views/lists.ts`): flat rows with no cards, the starred lists first under
      "★ Destacados" (by title) and the rest under "Recientes" (most recently edited first; the day of the Mass no
      longer orders anything, so lists with no day work), a title search, and a 44px star on each row. The star is a
      field of the list (`starred`, migration `0006`) and syncs between devices; an older copy of the app that sends
      no value keeps the stored one. "＋ Nuevo" still creates a list at once. Left out on purpose: a cap on
      "Recientes" with "Ver todos" (the search covers a long list), and "Crear «texto»" from an empty search.
      The "Toca ☆ para dejar un listado arriba" hint was removed on purpose (the owner finds the star natural);
      it can come back if people do not find it.
- [x] Pull down to sync (`web/src/pull.ts`): at the top of a screen, a drag down and let go syncs now and says how it
      ended ("Sincronizado", "Sin conexión", …). It does nothing on a short drag, on a screen that is scrolled, or while
      singing (the stage has its own touches). The automatic sync is unchanged (back to the front, network back, every
      5 minutes while open): the owner saw a change from the web take about a minute to arrive. **Owner's check on the
      Android and the iPad** (`DEPLOY.md`, "Fases 4 y 5", item 10): the browser must not reload the page by itself.
      On a computer with no touch screen the dot in the bar syncs when clicked (see the menu item below).
- [x] The menu and the bar (`views/header.ts`, `sync-line.ts`, `parentOf`/`sectionOf`/`titleOf` in `router.ts`): a menu with
      Cantos, Listados and Ajustes at the bottom of a phone (fixed, on every screen but
      singing; a screen that hangs from another also has one "← parent" in the bar) and as a rail at the left from 900px,
      always there, with the account at its foot. The bar says the name of the screen; the in-screen back links and the
      repeated titles are gone (the title stays as a hidden heading for screen readers). A dot for the sync (silent when
      all is sent; a line under the bar only when there is no connection, the session ended, a sync failed or a record
      was refused; an amber dot, with no line, while something is about to be sent, so the screen does not jump after
      every edit; touching it syncs now). The account (email, Salir) is a block at the end of Ajustes. The install guide
      has numbered steps in round badges. Weighed with the owner: tabs in the bar (merged in #23, replaced by this) and
      "Listados first" (the library becomes secondary). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 12. The messages that
      float over the screen (saved, sync, update) rest above the menu and the install bar (`bottom-chrome.ts`,
      `--chrome-bottom`), and the screen pulled down to sync is clipped so it never paints over the menu. Open: confirm on the iPad that the menu does not fight the home gesture.
- [x] **Pull to sync starts only at the top** (`pull.ts`): from the top third of the screen (`inPullZone`) and not when the touched element or
      anything above it is scrolled (`scrolledWithin`): a song's stage scrolls inside `#view`, whose own `scrollTop` stayed 0, so dragging down at the
      bottom of a long song began a sync. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 10.
- [ ] **Owner's check on the Android** for phases 4 and 5 (`DEPLOY.md`, "Fases 4 y 5", item 9 for the lists screen).
- [ ] **Phase 6, sections, templates and tags** (the owner approved the plan and mockups on 2026-10-31; the person reads "sección",
      the code says "part"). A list carries its own sections (`Setlist.parts`, the Mass is the template a new list starts from);
      templates are a synced collection; tags are on songs. The owner's decisions: the Mass is one template among others; "＋ Nuevo"
      asks which template (the last used first; with one template it creates at once); "Administrar plantillas" is the last action of
      that sheet (a screen that hangs from Listados, not in Ajustes); tags go **below the lyrics**, optional; no compatibility with old
      versions (`CLAUDE.md`). Six PRs, in order:
      1. [x] **Sections per list** (migration `0008`, `views/sections.ts`; the owner unlocked "Inside a list"): every list stores its sections,
         the Mass's by default; "⋯" → "Secciones del listado" switches each on and off (a section with songs, or the last one on, stays on);
         "Otras partes" became "Otras secciones" and the labels say "sección". The migration removes the lists that exist (the owner chose to
         start them again) and the devices drop theirs when they open the new version (IndexedDB 3): nothing to run by hand. "Agregar a un
         listado" (second step), the picker, singing and print follow the list's sections. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 38.
      2. [x] **Own sections** (`views/sections.ts`, `Setlists.addPart` / `renamePart` / `movePart` / `removePart`; no migration, no locked row): on the
         sections screen each row has its switch, its name (touch it to rename it; the songs stay, they hold the id), the arrows and "✕"; at the end a field
         to add a section of the person's own (an id made on the device, `p-…`) and, as chips, the Mass's sections the list does not have ("O una de la Misa").
         A section with songs cannot be deleted or switched off; the last one cannot either; at most 30. The switch stays in the row (the approved mockup of
         this PR drew a rosary with none). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 39.
      3. [x] **Templates** (a third synced collection: `templates` table, migrations `0009` and `0010` for MySQL; `data/templates.ts`, `views/templates.ts`,
         `views/template.ts`; the owner unlocked "＋ Nuevo" of the lists screen and `DESIGN-LOCK.md` says so): the Misa is a template like any other (made by the
         app after a sync, fixed id, editable and deletable); "＋ Nuevo" opens "Selecciona una plantilla" (the last one used first, kept on the device; "En blanco";
         "Administrar plantillas" last); a list starts with a copy of the sections and a title from the template ("Rosario del 1 de noviembre"); templates are saved
         from a list ("Guardar como plantilla" on the sections screen) and managed on `/plantillas` (open, rename, sections with the same editor as a list's, duplicate,
         delete after a question). Up to 20. The sheet is shown **always**, even with one template (so "Administrar plantillas" is always reachable); the plan said
         "with one template it creates at once": say if the owner prefers that. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 40.
      4. [x] **Tags and the filter of the picker** (`songs.tags`, migration `0011`; `data/tags.ts`, `views/tag-field.ts`, `views/add.ts`; no locked row): a song has up to 8 free
         tags of up to 30 characters (compared without accents or capitals), edited **below the lyrics, optional** (`Etiquetas`: chips that go away when touched, Enter or a comma adds one,
         and the ones in use plus the Mass's offered to touch); a section asks for a tag (`tagOf`: the Mass's short one by its id, "Entrada" for "Canto de entrada", else its name);
         the picker of a section shows **every song at first, with the section's tag as a filter one touch away** (the owner asked on 2026-12-30; it showed the tagged songs first until then), and **no filter while no song carries the tag**; picking a song without it offers "Etiquetar
         «Entrada»" in the toast; a song written from the picker starts with the section's tag; the search reads the tags like the title. Tags are drawn only in the rows of the picker, the section's first and in blue (the owner asked on 2026-12-30;
         elsewhere a song looks the same wherever it is listed). **Left for the owner to decide:** the one-time button "Etiquetar con lo que ya usas" (mockup in the plan's page; not built). **Owner's check:** `DEPLOY.md`
         "Fases 4 y 5", item 41.
      5. [x] **Tag when importing** (`views/import.ts`; no locked row, no migration): the part a header names ("ENTRADA: …") is the song's tag (the Mass's short one, "Entrada"), said in its row
         ("Etiqueta: Entrada", or "Sin etiqueta" when the importer found no part) and saved with the song; the open row has the same tag field as the song editor (below the lyrics) to change
         or take it off, with the tags in use offered. Not done on purpose: aliases for the person's own sections (a list made from the import came later: see "A list from an import"). **Owner's check:** `DEPLOY.md`
         "Fases 4 y 5", item 42.
      5b. [x] **"Etiquetarlos como «Entrada»"** (the owner approved the wording; `views/add.ts`, `untaggedUses` in `data/tags.ts`, `Library.addTag` / `removeTag`; no migration, no locked row): in the picker of a section, a card says how many
         songs the lists already use in that section and lack its tag ("6 cantos de tus listados están en Canto de entrada y no tienen la etiqueta «Entrada»") with one button; it opens a sheet that names the songs
         (five, then "Y N más") and says what is added and what is not touched; "Etiquetar N cantos" does it and the toast says so with "Deshacer", which takes off exactly the tag it put. It is per section (clearer than a global
         button) and only appears when there is something to tag (so it shows nothing until lists hold songs). **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 44.
      6. [x] **Drag to reorder** (`drag-reorder.ts`, `Setlists.reorderItem` / `reordered`; the owner unlocked "Inside a list"): holding a song (0.45 s) lifts its row, the finger moves it among the songs of its
         own section with a line showing where it lands, and letting go drops it there; auto-scrolls at the edges; a short touch still sings, a touch that moves first scrolls, the drop does not sing
         and is not a pull to sync (`pull.ts`), a sync that arrives meanwhile waits for the drop. Later (2026-11-01, the owner): the key on screen can be written into the song itself ("En el canto original" in the arrow of "Guardar" on the song page: `transposeBody`, `writeKeyToSong`; the owner asked that singing stay as it was) and the editor has its own − / + that moves every chord of the text, keeping every saved key sounding as it did. The song's sheet keeps (now behind one "Mover" submenu, next to a new "Editar") "Subir / Bajar en esta sección" and gains **"Al inicio / Al final de esta sección"**
         (only with more than two songs in the section). A tip, "Mantén pulsado un canto para moverlo", is said once per device the first time a list has a section with two songs or more. Not done on purpose:
         dragging between sections and dragging the sections themselves. **Owner's check:** `DEPLOY.md` "Fases 4 y 5", item 43 (a real finger: Android and, at the end, the iPad).
      Not done on purpose: ready-made templates, updating lists when a template changes, lists with no sections, dragging between sections.
      **Revisit with the templates (PR 3):** "Nuevo listado" in "Agregar a un listado" creates a Mass list (it must ask which template).
- [x] Phase 7, ChordPro (the owner's mockup, done first in `musicos-catolicos` [#43](https://github.com/rudypalacios/musicos-catolicos/pull/43),
      the reference, then ported here with new golden fixtures): **a note at the end of a line of lyrics**
      (`{ci: bis}` / `{comment_italic: …}` after the words) is drawn beside the words, in italics (`line__note`; the last segment
      carries `note`), on screen and on paper; on a line of its own an annotation stays below the stanza as before (`{ci: x2}`);
      when the line ends in chords after the last word the note goes under the first of them, one space from the words;
      **a chord in parentheses** (`[(G)]`, played only on some repetitions) keeps them, shows `(Sol)` and transposes (`(La)`), the
      importer keeps the parentheses (before it dropped them: `(G)` came out as `G`), and the editor capitalises `[(g)]`. Decided with
      the owner: no special case for "bis" on its own line (it stays below like any note; write it at the end of the line). Nothing
      stored changes. **Merge order:** #43 of `musicos-catolicos` first (the fixtures were made from it). **Owner's check:** `DEPLOY.md`
      "Fases 4 y 5", item 27. Chord diagrams are not planned.

## Phase 3: print and safety nets

- [x] Print a song or a whole list, one song per page, with the `PrintLayout` cascade ported
      from musicos-catolicos (`web/src/print/`): "Imprimir" → with chords / lyrics only, key of the list,
      Letter paper like the public site. Checked against golden fixtures and Chromium's PDF printer.
- [ ] **Owner's check on the iPad** (deferred to the end: until then only the Android can be tested): "Imprimir" opens the AirPrint sheet (also from the installed app), and
      *Compartir → Guardar en Archivos* makes the PDF. If `window.print()` does nothing in the installed app,
      the fallback is to build the PDF in the app (decision pending).
- [ ] **Backup and restore: decide at the end of all the phases.** The owner's idea is a server-side job
      (cron on the host) that backs up the whole system, not only the owner's songs, and a way to restore it
      complete. Until then there is no export file from the app; printing to PDF (Compartir → Guardar en
      Archivos) covers sharing a list. Questions to settle then: what "the whole system" includes (all
      users' data, the database, the `.env`?), where the copies go, how often, and how a restore is done
      without a shell (the host has none).
- [x] Install guide (`/ayuda/instalar`, also offline) for iPad, iPhone and Android, linked from Ajustes,
      and an install bar at the bottom of every screen but singing, on every visit until the app is installed
      (`web/src/install.ts`, `web/src/views/install-banner.ts`): a button that opens Chrome's own dialog when
      Chrome offers it (it cannot be forced: the browser decides, and the dialog needs a tap), the steps for
      Safari on iOS (no dialog exists): "Cómo" opens the three steps right in the bar, so they work before
      signing in (the guide screen is behind the sign-in) and offline. "Ahora no" lasts one visit. It never says data is lost: the account
      holds everything; only unsent changes depend on the device.
- [ ] **Owner's check:** on the Android, in Chrome (not installed), the bar offers "Instalar" and the dialog opens;
      after installing, the bar is gone. On the iPad, at the end: the bar shows "Cómo" in Safari, signed out too, and it opens the steps;
      the bar is not there in the installed app.

## Later

- [ ] Songs from the Músicos Católicos catalogue (approved songs per part of the Mass).
- [ ] Personal key preference per song ("change everywhere").
- [ ] **Sharing, what comes after the list's link** (the owner's plan, 2026-11-01; (1) a song by a link is done, below): (2) accounts of other people: see "Open sign-up" below. Public and private profiles stay for later.
- [ ] **Open sign-up** (the owner's decision, 2026-11-02: anyone can register; no invitations; Google and the merge of accounts come after the password one). Steps, one PR each:
      (1) **done:** records keyed by (user, id) (migration `0016`), so two accounts can hold the same ids and never touch each other's rows (tests: `AccountIsolationTest`, the repositories, the migration on SQLite and MariaDB).
      (2) **done:** guest mode (see the item above): the app opens with no account; the data stays on the device, no sync, and it says so.
      (3a) **done (server):** `/api/register`, `/api/verify-email`(+`/resend`), `/api/forgot`, `/api/reset`, `/api/challenge`; the mailbox over SMTP; limits. **(3b) done (the app):** the sign-up form, the "Te mandamos un enlace" page, the pages of the two links, "Olvidé mi contraseña", the proof of work solved on the device (not in a worker: it is fast enough in slices), "Crear cuenta" in the welcome, the guest's line and Ajustes, the bring-it / start-from-zero / cancel question, and the note in Ajustes while the address is not confirmed. **Sign-up is open as soon as this is deployed (the owner removed the `SIGNUP_OPEN` switch on 2026-11-04).** The text about the data is the app's own (`/privacidad`, `web/src/views/privacy.ts`, linked from the sign-up form and from Ajustes); the public site's *Privacidad* page will have to say the same once the owner mixes the two systems (not before: his call, 2026-11-04).
      (3) **sign-up and sign-in with email and password**, email verification and password recovery by email (the owner will create a cPanel mailbox for SMTP and give its data as secrets in the `production` environment),
      throttles per address, a quota per account and a proof-of-work check of our own (no third-party captcha: the policy forbids another domain; the owner agreed to a captcha if it is the safe option); on signing up the guest
      is asked **bring what I have to my account / start from zero**, and on signing in to an account that exists **add it to my account / discard it** (the records have client UUIDs, so bringing them is just sending them).
      (4) **done (2026-11-27):** **Google** (redirect flow on the server, no script of Google in the page) and the **merge by email**: only into an account whose email is verified; a password account never verified is claimed by Google,
      which drops its password and sessions (otherwise someone who registered a stranger's email with a password would get the stranger's data when the stranger signed in with Google). See CLAUDE.md, "Signing in with Google";
      migrations `0021` and `0022`; tests `GoogleIdentityTest`, `OAuthStatesTest`, `GoogleAccountsTest`, `GoogleApiTest`, `web/test/google-return.test.ts` and `tests/e2e/google.ts`. **Owner's part:** the OAuth client in Google Cloud and the two values in `.env`
      (`DEPLOY.md`, "Entrar con Google"); **the iPad is checked by hand.** **Not done, on purpose:** Ajustes does not say whether the account has Google linked, there is no "unlink", and Google's address is not compared with a person who typed
      the same Gmail with or without dots (they are two accounts).
      (5) **done (2026-11-28):** delete my account (a link by email, 3 days to change one's mind, then gone: `Auth/AccountDeletion.php`, migration `0023`, `/ajustes/eliminar`, `/eliminar/:token`) and a copy to take ("Descargar mis cantos", a `.zip` made on the device); see CLAUDE.md, "Deleting an account, and signing out". The privacy text lives in the app (`/privacidad`), as the owner wanted.
      **Not done, on purpose:** the public site's privacy text is not changed until the owner mixes the two systems; a "recover my songs" import of the `.zip` (the files are ChordPro, so the importer reads them one by one); deleting the account from the link without being signed in on any device is the same flow.
- [ ] Share the key a list has each song in when the lyrics are not shared: today the visitor of a list shared with no lyrics sees the order, the titles and the authors
      but no keys (the key comes from the chords, which the server does not read: the parser lives in the app).
- [ ] `develop` branch and a preview environment, if more people use it.

## Known limits

- The newest edit wins by the clock of the device that made it; a device with a wrong clock can
  lose edits to, or win over, another. The server pulls a clock more than 5 minutes ahead back.
- `songs` has no index (SQLite and MySQL spell `CREATE INDEX IF NOT EXISTS` differently); it is
  fine for a personal library, add a MySQL-only migration if it ever is not.
- A song is limited to 60,000 bytes of lyrics (the MySQL `TEXT` column).
- A setlist is one record: if two devices edit the same list while apart, the later edit wins as a whole
  and the other is lost (a personal tool, where that is rare). Edit a list on one device at a time.
- The (no longer shown) notes of a list are limited to 2,000 characters, the note of an item to 500, a list to 80 items
  and 60,000 bytes of items.
- An upgrade of the on-device database waits while another window of an older version of the app is open
  (the splash says to close it).
