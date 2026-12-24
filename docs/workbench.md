# Run the illustrated workbench
From the repository root run `npm start` (or `python3 -m http.server 4173 --bind 127.0.0.1`) and open http://localhost:4173. No dependencies or API key. Tests: `npm test`.

Start with a rough task, try the lamp example or choose a practitioner lens. A deterministic local prompt compiler selects a card and builds a copyable request. It is not a hosted reasoning model. It looks for the names and short forms of entries in your text and for the plain descriptions that beginners would use. Ordinary words that happen to be terms ("set", "state") never pick a card alone. A description in everyday words picks a card only when one fits far better than the rest. In every other case the desk uses general framing and offers up to five close terms: press one and the prompt is written again with it.

The composed prompt holds your task, your notes on attached files, and the card's general direction with the name of the concept. It never holds the card's example. Prompts for video and image generators stay short; prompts for assistants end by asking for assumptions and one check. The card that was used appears beside the result, and your place in the library does not change.

The book loads after the page is visible, so the desk works right away. If the book cannot be loaded, the page says so and offers to try again. Every entry has a definition, the term in a sentence, a general direction and a full example prompt. Browse by field, topic and letter, open the common directions of all fields, or search by name, short form or description. The six original starter plates still offer individual worked examples. "Use this lens" pins an entry to your next composition. Entries live in `book/en/`, one file per topic ([format](entry-format.md)); the interface strings and starter plates live in `locales/en.js`; field IDs are independent of display labels.

You can save separately reviewed notes in browser storage. Notes from two open tabs are both kept, there is no limit that drops old ones, and a stored note that cannot be read is left as it is. Saved field notes remain local and must not contain personal information.

Attach files, draw, or explicitly capture microphone audio or a user-selected screen. Browser permissions and a secure origin (localhost or HTTPS) are required. Capture stops at 60 seconds; returning to the tab or navigating away never restarts a device. Your text and attachments remain in this page's memory; they are cleared by clearing the desk or leaving the page. The offline compiler uses your descriptions, not OCR, media transcription, video analysis or a live voice session. It does not send bytes: the page only downloads its own files. To use a prompt elsewhere, copy it and separately choose which attachments to share. No public publishing or background web search occurs.

## How the code is laid out

| File | What it does |
| --- | --- |
| `app.js` | Starts the page and connects the parts. `bookFolder` at the top says which book is shown. |
| `desk.js` | Files, sketch and recordings |
| `library.js`, `plate.js` | Tabs, filters and tiles; one card |
| `catalog.js` | Loads the book, lists and searches it |
| `core.js` | Chooses a card for a text, offers close terms and writes the prompt |
| `finder.js` | Ranks cards by a description in everyday words: shared words first, then related ones |
| `text.js` | How words are compared: endings, spelling, hyphens |
| `notes.js` | Saved notes |
| `scripts/build-index.mjs` | Checks the topic files and writes the index |
| `scripts/related-words.mjs` | Learns from the whole book which words belong together, for the search |

`catalog.js`, `core.js`, `finder.js`, `text.js` and `notes.js` never touch the page, so the tests run them in Node.

## Muse Video direction terms

Some video terms were curated from the [Muse Video Prompts collection by apimodels.app](https://github.com/apimodels/muse-video-prompts), which credits the original creators. Definitions and prompts were written for this book, not copied from the collection. Generative video controls vary by model. See [Adobe’s frame-reference guide](https://helpx.adobe.com/firefly/web/work-with-audio-and-video/work-with-video/generate-videos-using-images.html) for one documented implementation.
