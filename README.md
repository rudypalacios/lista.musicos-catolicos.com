# Lista

Offline-first PWA to plan the music of a Mass. Private for now, built to be folded into
[Músicos Católicos](https://www.musicos-catolicos.com) later.

- **Client:** TypeScript, no framework, bundled with esbuild. IndexedDB for data, a service
  worker for the app shell.
- **Server:** Slim 4 + PDO, JSON API under `/api`, MySQL in production (SQLite locally).
- **Deploy:** GitHub Actions builds and uploads by FTPS on every merge to `main`.

## Layout

| Path | What |
|---|---|
| `web/src/` | The app: `main.ts` (the entry point: picks the visitor's page or the app and puts the parts together), `shell/` (`screen.ts` where the views are shown, `frame.ts` the bar, the menu and pull-to-sync, `routes.ts` which view an address is, `navigation.ts` the address bar and the back button, `session.ts` who is in: the welcome, signing in and out, trying with no account), `views/header.ts` (the menu, the bar with its way back and sync dot), `sync-line.ts` (what the header says about the sync), `views/` (songs: list, editor, importer, viewer; setlists: `lists`, `setlist`, `add`, `perform`; `reader` is the song reader both viewers share; `install` is the install guide; `settings` is the Ajustes index and its categories (`settings-sections.ts`; the map and the search words are `settings-index.ts`)), `app.ts` (store, sync), `icons.ts` (the app's own SVG icons), `pull.ts` (pull down to sync) |
| `mc-chordpro` (a dependency) | ChordPro parser, chords, transposition, lyrics renderer, the editor's pure rules and the print cascade: ports of the public site's PHP and `song.js`, with the contract and the golden fixtures. Imported as `mc-chordpro/chordpro/parser`; pinned to a commit in `package.json` |
| `web/src/views/float.ts` | Makes an element a window dragged by its handle (the player): pure place geometry tested, the place kept on the device |
| `web/src/listen-url.ts`, `web/src/views/listen.ts` | The link a song carries to hear the original: what a pasted text is (a YouTube or YouTube Music video, another `https` link, or nothing usable; pure, tested), and what listens: the option of the "⋯" sheets, the ♪ of a list's rows, YouTube's player fixed above the lyrics of a song and the floating window it is in a list and in singing (`float.ts`: drag, place kept) |
| `mc-chordpro`'s `places.ts`, `edit-sheet.ts`, `chord-builder.ts`, `web/src/views/chord-sheet.ts`, `web/src/sheet-detents.ts` | Chords put on the syllables of the editor's preview: where each syllable is in the text and how a chord is written there (pure, tested), the preview cut at every syllable, the chord put together from note, sharp or flat, number, terms and bass, the sheet that opens when a syllable is touched, and where a sheet comes to rest when its handle is let go |
| `web/src/data/` | Songs and setlists on the device (IndexedDB, one store contract for both collections), the queues of unsent records, the sync engine; `library.ts` and `setlists.ts` are the operations on each |
| `web/src/views/account-card.ts`, `delete-account.ts`, `keep-account.ts`, `web/src/export.ts`, `zip.ts`, `download.ts` | The account in Ajustes (card, "Cerrar sesión", the way to delete), the screen that starts a deletion, what a person who asked to delete sees when they sign in again (keep it?), and "Descargar mis cantos": a `.zip` made on the device (one ChordPro file per song and a `listados.txt`; pure, tested) |
| `web/src/` (others) | `importer.ts` moved to `mc-chordpro` (chords above the words → ChordPro; one song or a whole Mass; the names of the Mass parts it reads headers against are there too, `mass.ts` adds the tags and notes), `fit.ts` (fit to the screen), `mass.ts` (the parts of the Mass: what a new list starts with, and what the importer recognises), `views/sections.ts` and `views/section-editor.ts` (the sections of a list, and of a template), `views/templates.ts` and `views/template.ts` (the templates), `data/templates.ts` (the Misa and the person's own templates), `data/parts.ts` (what is done to sections), `data/tags.ts` (the tags of a song and of a section), `views/tag-field.ts` (the tags in the song editor), `install.ts` (is this Safari on iOS, or the installed app?), `toast.ts` (the "Guardado" message), `bottom-chrome.ts` (keeps the messages above the menu and the install bar), `settings.ts` (lyric colours; the settings themselves are in `prefs.ts`, on the device), `sw.ts` (service worker) |
| `web/src/views/shared.ts`, `share-sheet.ts`, `web/src/share.ts`, `shared-model.ts`, `shared-store.ts` | Sharing a list or a song: the visitor's page (thin, in the public site's look; a song as when singing; read with no connection from a copy kept apart on the device), the sheet of whoever shares (the link, the lyrics switch, stop sharing) and what both need that is pure and tested |
| `src/Share/` | The links: `ShareRepository` and `SongShareRepository` (make, change, stop, and what a visitor sees, for a list and for one song), `SharePreview` (the name a chat app shows for a link; `Http/ShellPage` writes it into the page) and `MissThrottle` (slows an address that keeps asking for links that do not exist) |
| `web/src/import-list.ts` | A list from an import: which songs of the review go in the list and in which section (pure, tested); `Setlists.createWithSongs` makes it in one write |
| `web/src/ocr/` | Importing from a photo: `words.ts` (pure, tested: puts the two readings of a photo together, takes the tilt out, tells the columns apart and hands the words to the PDF layout), `read.ts` (the Tesseract glue, loaded lazily), `progress.ts` (the bar). `web/src/pdf/` is the PDF reader: `layout.ts` (pure, tested), `read.ts` (pdf.js glue), `measure.ts` |
| `web/src/print/` | Printing: `layout.ts` moved to `mc-chordpro` (the `PrintLayout.php` cascade, ported as it is), `plan.ts` (what a page prints: header, musical data, key), `print.ts` (fills `#print-root`, names the PDF after the song or list, and calls `window.print()`), `jobs.ts` (print a song or a whole list, in the key it is seen in), `print.css` (the page around the lyrics: margins, header, musical data, fonts; the lyrics' own paper rules are `mc-chordpro/css/sheet-print.css`, imported by `print.ts`) |
| `web/fonts/` | The fonts the public site prints with (Atkinson Hyperlegible, Bricolage Grotesque; OFL), served from this origin so a printout looks the same and works offline; Bricolage is also the name of Músicos Católicos on the welcome |
| `web/brand/`, `web/src/views/brand.ts` | The mark of Músicos Católicos (the ring with a cross of the public site's header): `brand.ts` draws it in the welcome, `brand/icon.svg` is the source of the icons in `public/` (192, 512, apple-touch, favicons) |
| `web/test/` | Unit tests of the client (`node --test`); the ChordPro ones and the golden fixtures are in `mc-chordpro` |
| `scripts/` | The build |
| `src/` | PHP: `Http/` (actions, middleware), `Auth/`, `Sync/` (songs, setlists, the shared change counter and the combined feed), `Database/` |
| `migrations/` | Numbered SQL files, applied by the app on its first request after a deploy |
| `public/` | Web root: `index.php`, `.htaccess`, icons, manifest; the build adds the rest |
| `tests/` | PHPUnit tests, and `e2e/` (Chromium: sign-in and offline, songs and sync between two devices, setlists) |

## Develop

Requires PHP 8.3+, Composer, Node 22.18+.

```
composer install && npm install
cp .env.example .env.development      # set DB_DRIVER=sqlite, OWNER_EMAIL, OWNER_PASSWORD
npm run build
composer start                        # http://localhost:8080
```

Checks (all of them before a commit, see `CLAUDE.md`):

```
vendor/bin/phpunit && vendor/bin/phpcs && vendor/bin/phpstan
npm run check
npm run build && npm run e2e
```

The rules of a song are in `mc-chordpro` (contract, code, tests, golden fixtures). When musicos-catolicos changes how a song is parsed,
rendered or transposed, regenerate the golden file there and read the diff: `npm run fixtures -- ../musicos-catolicos`.

## API

All JSON, Spanish messages, `Cache-Control: no-store`. Requests that change data must be
`Content-Type: application/json` (CSRF protection) and carry the session cookie.

| Method and path | Answers |
|---|---|
| `GET /api/health` | `200 {status, schema}` |
| `POST /api/login` `{email, password}` | `200 {email}` + cookie · `400` · `401` · `429` |
| `POST /api/logout` | `200 {ok}` and clears the cookie |
| `GET /api/me` | `200 {email, verified, google, deleteAfter}` (`google`: the account signs in with Google; `deleteAfter`: when it will be deleted, epoch ms, while it is in its 3 days, else `null`) · `401`. A locked account answers this and `keep`, nothing else (`403 deletion_pending`) |
| `POST /api/account/delete-request` (session) | `200 {mailSent}`: sends the link that asks to confirm deleting the account (1 hour); nothing changes yet · `401` · `429` (3 an hour) |
| `POST /api/account/delete-preview` `{token}` | `200 {email, songs, lists, templates}`: what the link will do, without spending it (no session) · `400 invalid_token` |
| `POST /api/account/delete-confirm` `{token}` | `200 {email, deleteAfter}`: the account is locked for 3 days, its sessions end, its shared links stop; deleted for good after (`AccountDeletion::purgeDue`, on any API request) · `400 invalid_token` |
| `POST /api/account/keep` (session) | `200 {ok}`: the person changed their mind in the 3 days; the account is as it was · `401` |
| `GET /api/auth-options` | `200 {google: bool}`: whether the server offers signing in with Google (the owner set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`) |
| `GET /api/google/start` | `302` to Google's page (and a cookie of 10 minutes that ties the return to this browser) · `302` to `/?google=unavailable` or `busy`. A page the browser is sent to, not a call of the app (`src/Http/Actions/GoogleStartAction.php`) |
| `GET /api/google/callback?code&state` | `302` to `/?google=ok`, `new`, `cancelled`, `unverified`, `busy`, `unavailable` or `failed`, with the session cookie when it worked (`GoogleCallbackAction.php`). Google sends the browser here |
| `GET /api/challenge` | `200 {challenge, bits, expiresAt}`: a proof-of-work puzzle for sign-up and password reset (`src/Security/ProofOfWork.php`) |
| `POST /api/register` `{email, password, pow: {challenge, nonce}}` | `201 {email, verified: false, mailSent}` and the session cookie · `400` (`invalid_email`, `weak_password`) · `403 invalid_proof` · `409 email_taken` · `429` (6 an hour per address) |
| `POST /api/verify-email` `{token}` | `200 {email}` (no session needed) · `400 invalid_token` |
| `POST /api/verify-email/resend` (session) | `200 {mailSent}` · `401` · `429` (3 an hour) |
| `POST /api/forgot` `{email, pow}` | `200 {ok: true}` whether or not the address has an account · `400` · `403 invalid_proof` |
| `POST /api/reset` `{token, password}` | `200 {email}` and every session of the account ends · `400` (`weak_password`, `invalid_token`) |
| `GET /api/sync?since=N` | `200 {songs, setlists, templates, cursor, hasMore}`: songs, setlists and templates changed after change number N (one counter for both), tombstones included · `400` · `401` |
| `POST /api/sync` `{songs?: [{id, title, author, body, tags?, myShift?, status?, updatedAt, deleted}], setlists?: [{id, title, eventDate, notes, starred?, items, parts, updatedAt, deleted}], templates?: [{id, name, parts, updatedAt, deleted}]}` (`starred`, `tags`, `status` (`draft` or `published`) and `myShift`, "mi tono" in semitones from the written key, −11…11, left out keep the stored value; `tags` is at most 8 texts of at most 30 characters) | `200 {applied, ignored}`; the newest `updatedAt` (client clock, epoch ms) wins · `400` (nothing stored; `invalid_song`, `invalid_setlist` or `invalid_template`) · `401` |

A setlist is one record: `parts` is its sections, 1 to 30 `{id, name, off?, optional?, note?}` (required; a list
with none is refused with `400`), and `items` a list of at most 80 `{id, part, songId, transpose, note, fixed?, withNext?}` (`withNext`: the id of the song that shares its page with this one, when the person divided the page while singing; the shared link carries it) (`fixed: true` marks a key saved for that list: a new "mi tono" leaves it alone, otherwise the item follows "mi tono") (a song in
a section, with its key in semitones for that list only); both travel inside it. The whole list is the unit of the
newest-edit-wins rule. A template is the sections a new list starts with under a name (1 to 30 sections, a name of at most 60
characters); a list takes a copy when it is made and a template never changes one that exists. `GET /api/sync` answers `{songs,
setlists, templates, cursor, hasMore}`: the three kinds share one counter and one cursor.

### Sharing a list by a link

A list can be given out as a link anyone can open (read only, no account). The person's side needs a session; the visitor's does not.

| Method and path | Answers |
|---|---|
| `GET /api/lists/{id}/share` | `200 {shared: false}` or `{shared: true, code, withLyrics}` · `401` · `404` |
| `PUT /api/lists/{id}/share` `{withLyrics: bool}` | `200 {shared: true, code, withLyrics}`: shares the list (the first time, making the link) or changes whether the lyrics and chords go with it (the link stays) · `400` · `401` · `404` (not the user's, deleted, or not synced to the server yet) |
| `DELETE /api/lists/{id}/share` | `200 {shared: false}`: the link stops working for good; sharing again makes a new one · `401` · `404` |
| `GET /api/songs/{id}/share` | `200 {shared: false}` or `{shared: true, code}` · `401` |
| `PUT /api/songs/{id}/share` `{}` | `200 {shared: true, code}`: shares one song (the first time, making the link; its lyrics and chords always go with it) · `401` · `404` (not the user's, deleted, or not synced to the server yet) |
| `DELETE /api/songs/{id}/share` | `200 {shared: false}`: the link stops working for good · `401` · `404` |
| `GET /api/shared/{code}` (no session) | `200 {kind, title, withLyrics, updatedAt, parts, items, songs}` (`kind` is `list`, or `song`: a list of one section and one song, in the song's own key), `Cache-Control: public, max-age=60` and an `ETag` (`304` with `If-None-Match`) · `404` for a link that is stopped, never given, malformed or whose list is deleted (the same answer for all) · `429` after 30 misses in 15 minutes from one address |

The public answer says only what a visitor needs: the title, the sections the list shows, the songs in order with the key each has in the
list and, if the person chose it, the lyrics. Never the account, the notes, the tags or any other list or song. The code is 128 random bits as
32 hex characters (`src/Share/`; migrations `0012` for lists and `0014` for songs). The visitor's page is `/c/:code` (and `/c/:code/:n` for a song of a list), served by the app shell
and drawn like the pages of the public site (`web/src/views/shared.ts`). The shell for `/c/:code` carries the name of the list or song in its `<title>` and `og:` tags, for the
preview a chat app draws (those apps do not run scripts); a link that shows nothing gets the plain shell.

Errors: `{error: "<code>", message: "<texto en español>"}`.

## Documents

- [`DEPLOY.md`](DEPLOY.md): hosting, first deploy, testing on the devices (Spanish).
- [`TODO.md`](TODO.md): what is left.
- [`CLAUDE.md`](CLAUDE.md): working rules for this repository.

## Third-party code

- Atkinson Hyperlegible and Bricolage Grotesque (SIL Open Font License, licenses in `web/fonts/`): the print
  fonts, the same files the public site serves, bundled and served from this origin.
- [pdf.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`, Apache-2.0), the legacy build, bundled
  by `scripts/build.ts` and served from this origin: it reads the PDFs of the import screen in the
  browser. The text never leaves the device. Its license banner is kept in the built files.
- [Tesseract.js](https://github.com/naptha/tesseract.js) (`tesseract.js` and `tesseract.js-core`, Apache-2.0) and
  its Spanish language data (`@tesseract.js-data/spa`, Apache-2.0): a character reader that runs in the
  browser. `scripts/build.ts` copies its worker, its engine and the language data to `/assets/ocr/`, served
  from this origin; it reads the photos of the import screen on the device, and the photo never leaves it.
