# The ChordPro contract

One song, written once, must **read, sing and print the same** in the three places that handle it:

| Place | Repo | Language | What it does with a song |
|---|---|---|---|
| **Lista** | `lista.musicos-catolicos.com` | TypeScript, in the browser, offline | Writes (new song, edit, paste, import), reads, sings, prints |
| **The public site** | `musicos-catolicos` | PHP on the server, `song.js` in the browser | Reads and prints. Its HTML is what search engines and AdSense see, so it stays drawn by the server |
| **The admin** | `mc.musicos-catolicos` | PHP | Writes (the form of a song). Today it keeps the text as typed and never reads it |

**Authority (the owner, 2026-12-02): Lista's behaviour decides.** Where the others differ, they change, not Lista.
(Until now the public site was called the reference for parsing; this document replaces that: the public site's PHP
is where Lista's rules are *carried to*, and the two were identical on parsing, chords, HTML and print layout when
this was written.)

The rules are two groups, which the owner names "backend" and "frontend":

- **Input (§2):** what happens when a person writes, pastes or edits a song, and what the preview shows. Lista:
  *Canto nuevo* / *Editar canto*. Admin: the song's form.
- **Output (§3):** how a stored song is read, shown, sung and printed. Lista: the song's view, a list, singing,
  print. Public site: the song's page and its printouts.

A rule is **done** in a place only when a test there proves it. §4 says what proves what today, and §5 what is
still unproven or different.

---

## 1. What is stored

- The song's text is **ChordPro** (the subset in `web/src/chordpro/parser.ts`, which says each directive).
- **Chords are stored in English notation** (`C`, `F#m7`, `D/F#`). People see Latin by default; both are a view.
- Lines end in `\n`; the text is trimmed; an empty text is stored as nothing. (The admin already does this.)
- **The parser reads, it never repairs.** It takes only capitals and the English names. Everything sloppy is
  fixed *before* the text is stored (§2), never by the parser: `[c]`, `[Sol]`, `A-` are normalised by the editor
  or the importer, and a bracket that is not wholly a chord (`[bis]`, `[x2]`) stays as written.

## 2. Input rules (writing)

| ID | Rule | Where it lives in Lista |
|---|---|---|
| **I1** | A chord typed with a lowercase letter (`[c]`, `[am7]`, `[g/b]`, `[(g)]`) is capitalised when the editor previews and saves. A bracket that is not wholly a chord is left alone. | `chordpro/capitalise.ts` |
| **I2** | A chord typed in Latin (`[Sol]`, `[MIm]`, `[SOL]`) is stored in English. `Fa` followed by `dd`/`ug` stays English (`Fadd9`, `Faug`). | `chord.ts` `english()`, `importer.ts` |
| **I3** | Paste of a sheet with the **chords on their own line above the words** becomes ChordPro: each chord goes into the line at the column it was over, snapped to a syllable. Header `ENTRADA: Título` gives the title (and the Mass part); `1.` / `2)` before a line becomes `{c: Verso N}`; `Coro`, `Puente`… on a line of their own become sections; `A-` is `Am`; Latin in any case is English; a chord in parentheses keeps them. Nothing the person wrote is dropped; what is unsure is reported in words; the conversion can be undone. | `importer.ts` (`convertPastedSheet`, `importChordsOverLyrics`) |
| **I4** | A whole sheet read from a **PDF** or a **photo** reaches I3 as text. (Client only, WebAssembly; **not** carried to PHP, and the owner postponed any work on it, 2026-12-02.) | `pdf/`, `ocr/` |
| **I5** | **Changing the key in the editor writes the new key into the text**: every bracket that is wholly a chord (also `[(D)]`, also typed in Latin) and the `{key: …}` directive move; the rest is left byte for byte. | `chordpro/transpose-body.ts` |
| **I6** | The preview is the reading view drawn by the same renderer (`sheetHtml`); it only cuts each line at its syllables so a chord can be put on one by touching it. | `chordpro/edit-sheet.ts`, `places.ts` |
| **I7** | Editor tools: insert a section, a note, a chorus, capo, tempo, time; change the case of the words (not of chords or directives); a chord built from note, accidental, number, terms and bass. | `insert.ts`, `letter-case.ts`, `chord-builder.ts` |

I6 and I7 are about the *editor's interface*, not about what a song means; a place may offer them or not without
making a song read differently. I1 to I5 change **what is stored**, so a place that writes songs must do them or
the same input would be stored differently.

## 3. Output rules (reading, singing, printing)

| ID | Rule | Where in Lista |
|---|---|---|
| **O1** | Parsing: directives, the kind of each section (verse, chorus, other), labels, annotations, comments. | `parser.ts` |
| **O2** | Chord names: English ⇄ Latin, the key a chord stands for, `maj` is not minor, a bass note. | `chord.ts` |
| **O3** | **Spelling (Lista's rule):** `Cb Db Fb Gb Ab` are shown `B C# E F# G#`, `Eb` as `D#`, `E# B# A#` as `F C Bb`; in Latin `Si Do# Mi Fa# Sol#`, `Re#`, `Fa Do Sib`. The black keys read `C# D# F# G# Bb`, transposing included. Only what is drawn: what is stored is never rewritten. | `chord.ts` `PREFERRED_SPELLING` |
| **O4** | Transposition by semitones in either notation; a chord that is not a chord (`N.C.`, `x2`) stays as written. | `chord.ts` `transpose()` |
| **O5** | A chord in parentheses `[(G)]` keeps them in every notation and transposes. A note at the end of a line (`aleluya {ci: bis}`) belongs to that line; on a line of its own `{ci: x2}` stays under the stanza. | `parser.ts`, `chord.ts` |
| **O6** | Syllable underline: where a chord's syllable ends. | `syllable.ts` |
| **O7** | The HTML of a song (`sections › lines › words › segments`, the classes `song-section--verse`, `line--first`, `line--chords`, `line--plain`, `line--note`, `w`, `w--tail`, `seg`, `ch`, `lyr`, `syl`, `line__note`). | `sheet.ts` |
| **O8** | **Verse numbers on screen and on paper:** a stanza is numbered `1.`, `2.`… in the margin instead of a "Verso N" label; a label that is not "Verso N" is still shown. | `sheet.css`, `print/print.css` |
| **O9** | **A stanza of only chords and notes** (an intro: `{ci: Intro}` and a line of chords) takes **no verse number**, and its chords have **no empty row of text under them**, on screen and on paper. The HTML is the same; this is CSS. | `sheet.css`, `print/print.css` |
| **O10** | **Printing:** with chords / lyrics only, the cascade normal → compact → two columns → several pages, Letter paper, the header (title, author, part, musical data), the key of the list. | `print/layout.ts`, `plan.ts`, `print.css` |
| **O11** | **Copy:** selecting lyrics and copying puts each chord on a line above the words, over its syllable, and copies only what was selected; the verse label is copied even when a number is shown. | `copy-sheet.ts` |

Lista only, **by design** (not part of the contract): lists, sections and templates, sharing links, the player,
accounts, sync, offline, guests.

## 4. What proves what today

`web/test/fixtures/golden.json` is made by running the public site's PHP (`ChordPro`, `ChordSheet`, `Chord`,
`Syllable`, `PrintLayout`) and the transposition of `song.js` on a corpus of songs, labels, chords, words and print
cases (`npm run fixtures -- ../musicos-catolicos`; the corpus is `scripts/fixtures/corpus.ts`). Lista's
`golden.test.ts` checks the TypeScript against it.

Checked on 2026-12-02 with the public site at `main` (after its #42, #43 and #45): regenerating the fixtures
changed **nothing**, and all 2 800 tests of Lista pass.

| Rule | Proven by | Lista | Public site | Admin |
|---|---|---|---|---|
| O1 parsing | fixtures: 72 songs, labels | ✅ | ✅ identical | ❌ does not read |
| O2 chord names | fixtures: 97 chords | ✅ | ✅ identical | ❌ |
| O3 spelling | Lista's test only (the golden test applies it to the expected values) | ✅ | ❌ writes the flats | ❌ |
| O4 transposition | fixtures: 97 chords × 23 shifts | ✅ | ✅ identical (except O3) | ❌ |
| O5 parentheses, end note | fixtures | ✅ | ✅ (since #43) | ❌ |
| O6 syllables | fixtures: 131 words | ✅ | ✅ identical | ❌ |
| O7 HTML | fixtures | ✅ | ✅ identical | ❌ |
| O8 verse numbers | **no test** (CSS) | ✅ | ✅ on screen (#45) and on paper | ❌ |
| O9 chord-only stanza | **no test** (CSS) | ✅ | ❌ numbered, and on screen the empty row shows | ❌ |
| O10 print cascade | fixtures: 346 cases | ✅ | ✅ identical | ❌ |
| O10 print CSS | **no test** (copied by hand) | ✅ | ⚠️ copied; O9 missing | ❌ |
| O11 copy | unit tests on each side, **not compared** | ✅ | ✅ (#45, `song-copy.js`) | — |
| I1 capitalise | Lista's tests | ✅ | — | ❌ |
| I2 Latin → English | fixtures for `english()`; importer tests | ✅ | ✅ in the parser's chords only | ❌ |
| I3 paste conversion | Lista's tests | ✅ | — | ❌ |
| I5 key into the text | Lista's tests | ✅ | — | ❌ |

## 5. What is different or unproven today

Differences to close (Lista's behaviour wins):

1. **O3, spelling.** Public site: `Chord.php` and `song.js` (the transposition table `SCALE` and the display).
   The golden test of Lista already carries the exception (`SPELLED`); it disappears once the public site agrees.
2. **O9, chord-only stanza.** Public site: `site.css`, on screen and in `@media print`.
3. **The admin writes with none of I1 to I5** and shows none of O1 to O10: it cannot preview a song, and two
   people can store the same lyrics differently depending on where they typed it.

Not proven, so liable to drift without anyone noticing:

4. **CSS (O8, O9, O10).** The fixtures compare HTML, not how it looks. Proposed: a small set of cases drawn in
   Chromium at two widths and on paper, compared by structure (numbers shown, rows visible), not by pixels.
5. **The input rules (I1 to I5)** are tested only in Lista. Proposed: Lista writes `entrada.json` (input → stored
   text, with the warnings said) from its own tests, and any other place that writes songs must pass it. The
   direction is the opposite of `golden.json` because here Lista is the only implementation.
6. **Copy (O11)** has two tests that never meet.

## 6. How a rule changes

1. The change is **proposed to the owner** and written here (ID, rule, and its row in §4) in the same PR.
2. It enters Lista with a case in the corpus (`scripts/fixtures/corpus.ts`) or in `entrada.json`.
3. It is carried to the public site and the admin in their own PRs, which link to the row here. The row says ❌
   until each one has a test that proves it.
4. `npm run fixtures -- ../musicos-catolicos` is run and **the diff is read**; a change nobody asked for is a bug.
5. A change that affects what the public site loads, stores or shows about a person is first a question about the
   policies (`musicos-catolicos`, `src/Templates/legal/`); none of the rules above does.
