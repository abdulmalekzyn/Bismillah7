# حصون الحفظ — دليل المطوّر / Developer guide

> ملخّص بالعربية: التطبيق صفحة ويب تعمل دون إنترنت داخل غلاف أندرويد صغير (WebView). كل الواجهة في
> `app/src/main/assets/www`، وكل وحدة في ملف مستقل، والبيانات في `www/data` تُبنى بأدوات `tools/`.
> قبل أي تعديل: اقرأ «القواعد» أدناه، وشغّل الاختبارات (`node tools/test-plan.cjs` واختبارات المتصفح).

## 1. The shape of the app

```
app/src/main/java/com/bismillah/husoon/   Android shell (Java, no libraries)
  MainActivity.java   WebView, the JS bridge (window.Android), speech recognition, export, immersive mode
  Downloader.java     4-thread file downloader into the app's private "dl" folder (resumable)
  Reminders.java, *Receiver.java   daily notifications (AlarmManager), re-armed after boot
app/src/main/assets/www/                   the whole interface (plain JS, no framework, no build step)
  index.html          loads the scripts in dependency order (see the comments there)
  css/app.css         one stylesheet; newer rules are appended in dated blocks ("v1.5: …")
  js/*.js             one module per file (below)
  data/*.js           generated data (never edit by hand)
  i18n/<lang>.js      generated dictionaries
  fonts/              KFGQPC Uthmanic Hafs (unmodified, see its licence) and Tajawal
tools/                                     data builders and tests (Node 18+)
.github/workflows/build.yml                CI: scheduler test, translation check, APK build
```

The page is served from `https://app.husoon.local/` by `shouldInterceptRequest`; files the app downloads
are served from `/dl/<path>` (they live in `getFilesDir()/dl`).

## 2. Modules (`www/js`)

| file | global | what it does |
|---|---|---|
| core.js | `Q`, `Lines`, `F`, `W`, `DT`, `Store`, `$`, `esc`, `bare`, `num`, `num2`, `ic` | Quran index (surahs, pages, juz), the Madinah line layout, formatting, small widgets, dates, the saved state |
| plan.js | `Plan` | the schedule: methods, daily tasks (`day()`), completion, spaced reviews, late reviews, tasmee' → review link |
| ui.js | `UI`, `Act`, `Chg`, `ICONS` | screens and the back stack, bottom sheet, toast, quick note, copy, themes, the click/change dispatch |
| i18n.js | `I18N` | interface languages (runtime translation of the Arabic texts) and translations of the meanings |
| media.js | `Blobs`, `Rec`, `Reciters`, `Player` | IndexedDB storage, recorder, reciters catalogue, ayah player |
| net.js | `Net`, `DL` | the data policy (Wi-Fi / mobile data) and in-page download jobs |
| zoom.js / cats.js | `Zoom` / `Cats` | pinch zoom; user-named groups for notes and bookmarks |
| today.js | `Today` | the home screen: today's wird cards, guided session, late reviews |
| mushaf.js | `Mushaf` | the reader: line layout, images, hiding, gestures, ayah sheet, jump menu |
| editions.js | `Editions` | the text editions and the optional page-image editions |
| tafsir.js | `Tafsir` | tafsir/translation list, the bottom panel, downloads per surah |
| search.js | `Search` | word search without tashkeel |
| tools.js | `Tools` | the tools screen (grouped), counter, takrar, tests, listening, timer, guides |
| tasmee.js | `Tasmee` | automatic tasmee': speech → words → alignment with the text; also runs the repetition session |
| repeat.js | `Rep` | the repetition-and-linking session by voice: the plan (ayah ×N, links, page, page links), settings |
| sessions.js | `Sess` | the last 10 saved sessions (where a tasmee'/repetition stopped) and the list to continue them |
| mistakes.js | `Mist` | the mistakes log and its screen |
| similar.js | `Similar` | look-alike ayahs (المتشابهات) |
| khatma.js | `Khatma` | the recitation khatma |
| journal.js | `Journal` | notes, recordings, library (PDF viewer) |
| progress.js | — | the progress screen |
| downloads.js / srsetup.js | `Downloads` / `SrSetup` | the downloads screen; choosing and testing the speech engine |
| quiz.js | — | "which method suits me?" |
| settings.js | `Settings` | settings and onboarding |
| app.js | `Startup` | bootstrap and background jobs after start |

### Rules (please keep them)
- **Events**: buttons carry `data-a="name"` → `Act.name(el, event)`; inputs carry `data-c` (change) or
  `data-i` (input) → `Chg.name(el)`. No inline handlers, no `addEventListener` per button.
- **Screens**: tabs are `UI.screens.<tab> = root => …`; deeper pages use `UI.push(title, render)`;
  `UI.refresh()` redraws the current one. The back button goes through `UI.back()`.
- **State**: everything the user owns is in `Store.S` (see `Store.defaults()` in core.js for every field);
  change it, then `Store.save()`. Large things (recordings, downloaded tafsir) go to `Blobs` (IndexedDB) or
  to native files.
- **Modules are `const X = (() => { … })()`**. A `const` global is *not* `window.X`: test it with
  `typeof X !== 'undefined'`.
- **Older WebViews**: no `?.`, `??`, `||=` in JS; give a fallback before any `color-mix()` in CSS.
- **Texts**: write the interface in Arabic. Every new Arabic string must get a row in
  `tools/i18n/strings-NN.tsv` (id, en, tr, id, ur, fr) — CI fails otherwise (section 4). Quran text, tafsir and
  user notes are never translated: mark them `translate="no"`.
- **Network**: nothing is fetched by the app on its own unless `Net.auto()`; a download the user asks for goes
  through `Net.ask(name, mb, go)`.
- **Page numbers**: there is one numbering — the Madinah printing (data/lines.js wrote it into data/quran.js);
  use `Q.pageOf`, `Q.pageRange`, or `Mushaf.pageOfAyah` (the Warsh image editions number their pages differently).

## 3. Data (`www/data`, built by `tools/`)

| file | built by | content |
|---|---|---|
| quran.js | build-data.mjs, then build-lines.mjs | `QDATA`: Uthmani text (QuranEnc via quran-json, CC BY 4.0), surahs, pages, juz… |
| lines.js | build-lines.mjs | `QLINES`: the words that begin every page and line of the King Fahd printing (@quran.ws/text) |
| search.js | build-data.mjs | plain spelling of every ayah, and `QSPLIT` (Uthmani word ↔ plain words) |
| similar.js | build-similar.mjs | look-alike ayahs |
| pos-kfgqpc.js | build-positions.mjs | ayah-end positions on the page images (long press on an image) |

`cd tools && npm ci && node build-lines.mjs` etc. Each builder checks its result and fails loudly.

## 4. Translations of the interface
```
cd tools && node i18n-extract.mjs        # collects every Arabic text → i18n/keys.json
node i18n-missing.mjs [--prune]          # lists the texts with no translation (--prune drops rows no longer used)
# add them to a new i18n/strings-NN.tsv (6 tab-separated columns: id en tr id ur fr)
STRICT=1 node i18n-build.mjs             # writes www/i18n/<lang>.js, fails if anything is missing
```

## 5. Tests
- `node tools/test-plan.cjs` — the scheduler (runs in CI).
- Browser tests (Playwright, not in CI): `NODE_PATH=$(npm root -g) node tools/e2e/run.js [name]`
  - `t-screens` every screen and tool on four screen sizes (no errors, nothing wider than the screen)
  - `t-mushaf` line layout, fixed page on tap, tafsir panel, data policy
  - `t-tasmee` following, rough hearing, letter names, best guess, never going back, crossing surahs, hints, peeking, dictation fallback
  - `t-tools` mistakes log, tests, guided session, late reviews, plan editing
  `tools/e2e/lib.js` fakes the Android bridge and the network (tafsirs and translations are made-up files).
- Java: build with Gradle (`./gradlew assembleRelease`), or type-check against an `android.jar`.

## 6. The bridge (`window.Android`, MainActivity.Bridge)
`netType()` · `dlStart(id, json)` / `dlCancel(id)` → `window.onDl(id, done, total, fail, finished)` ·
`fileExists/dirInfo/deleteDir(path)` · `exportDir(path, folder)` → `window.onExport` ·
`httpGet(id, url)` (mp3quran only) → `window.onHttp` · `srAvailable()` · `srEngineList()` ·
`srStart(lang, engineId)` / `srStop()` → `window.onSr(type, text)` with type `ready`, `engine`, `partials`/`finals`
(JSON array of guesses), `error` (`perm`, `unavailable`, `engine`, `network`, `paused`), `diag` ·
`setReminders(json)` · `setDark(bool)` · `setImmersive(bool)` · `keepScreenOn(bool)` · `saveFile(name, mime, base64)`.

## 7. Adding a tool (example)
1. Write it in its own file (or in tools.js if small): `Act.toolX = () => UI.push('…', root => { … })`.
2. Add it to `GROUPS` in tools.js with an icon and a one-line explanation, and a line in `HELP` if it needs one.
3. Add its `<script>` to index.html, its texts to a tsv file, and a check to `tools/e2e`.

## 8. How tasmee' follows the voice (tasmee.js) — rules that must not be broken
1. **One direction.** `T.base` (the position) only ever grows. Nothing takes it back — not an error, a pause, a repeated
   ayah, nor a partial result that the recogniser later revises. Partial results are committed as they come (`take`),
   and `T.ub` (the position at the start of the current utterance) is what each utterance is aligned from.
2. **Alignment (`align`/`run`).** The heard words are matched, in order, with *consecutive* expected words: one heard =
   one expected; two heard = one expected (the engine split it); one heard = two expected (it joined them: choose
   the better fit); a heard word that matches nothing is noise and is skipped. A heard word is accepted if it is
   *roughly* the expected one (`close`: letters missing or changed anywhere, start or end cut, weak letters
   dropped, madd) — deliberately generous. Expected words are never skipped: after a wrong word the position
   waits for the right one (or a hint).
   The utterance may begin up to `WINDOW` words *behind* the position (the user went back to link words): every start
   is tried and the one that explains most of the heard words wins, so repeated words are absorbed and it carries on.
   Do not add pre-filters that drop "preamble" words (isti'adha/basmala): with generous matching they ate real words.
   `tools/e2e/t-tasmee.js` and the property test idea (recite to k, say m words back + j new, expect k+j; add noise)
   are how to check any change here.
3. **No jumping.** There is no "find where the user is" logic: to start elsewhere the user starts a new tasmee' there.
4. **It goes on by itself** into the following pages and surahs (`extend`/`ahead` keep the next words built) until the
   user stops it, 30 seconds pass without speech, or the Quran ends. The isti'adha and the basmala before a surah are ignored.

### 8b. Starting, ending, repetition (tasmee.js)
- **Starting from a page** (`{locate: true}`): the first words said decide the ayah (`findStart`: one word if enough, more
  when several ayahs of the page begin alike). **From an ayah** ("Recite from here") the start is fixed.
- **Ending** shows no percentage or accuracy (part of the "mistakes" are the microphone's). It lists the weak places (already
  saved in the mistakes log) with one-tap chips for the kind of slip (`Mist.TAGS`); that is three taps at most.
- **Repetition session** (`T.rep`): the text stays visible; every complete reading of the current step is counted
  (`repComplete`), words left over in the same utterance belong to the next reading (`T.hdone`). The plan grows page by page.
- **Sessions** are saved with `Sess.put` while going on and when stopping or leaving the app; `Tasmee.resume` continues one.
