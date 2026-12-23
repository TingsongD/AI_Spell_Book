# How to write an entry

The book is edited in one place only: `book/en/<field>/<topic-slug>.json`, one file per topic. The files in `book/en/index/` are made by a script. Never edit those by hand.

## A topic file

```json
{
  "topic": "Camera movement",
  "art": "rig",
  "entries": [
    {
      "title": "Dolly zoom",
      "aka": ["Vertigo effect", "Zolly"],
      "plain": ["the background stretches while the face stays the same size", "that dizzy effect when the person realizes something"],
      "definition": "A move that dollies one way while zooming the other, so the subject keeps its size and the background seems to stretch or shrink.",
      "sentence": "When the phone rings, use a dolly zoom to make the hallway fall away behind her.",
      "method": "Move the camera and zoom in opposite directions at matching speed. Keep the subject the same size while the background changes.",
      "prompt": "A man stands in a long hotel corridor and hears his name.\nDolly zoom: the camera rolls toward him while the lens zooms out.\n5 seconds, no music, only a low hum.",
      "use": "video"
    }
  ]
}
```

- `topic`: sentence case, 1 to 5 words, "and" instead of "&". The file name is the topic in lower case with hyphens: `camera-movement.json`.
- `art`: one key from [art-keys.md](art-keys.md).
- `entries`: in the order a reader should meet them. The library keeps this order inside a topic.

## The parts of an entry

| Part | What goes in |
| --- | --- |
| `title` | The most common name, sentence case, without brackets. Unique within the field. The same title may exist in another field; the cards then link to each other. |
| `aka` | Other real names and short forms, `[]` if there are none. "RAG" and "CI" go here, not into the title. |
| `plain` | 2 to 4 ways a beginner would describe it without knowing the word. Search and matching depend on these. |
| `asks` | Optional. 4 to 6 things people type when they need this term and have never heard of it, in different words from `plain`. They are never shown on the card. They only help the search. |
| `definition` | One or two plain sentences: what it is, and what sets it apart. |
| `sentence` | The term used the way people say it at work. The recall check blanks the term out of this sentence. |
| `method` | One general instruction that fits any project. **This is the only text the desk puts into a person's prompt**, so it names no invented props, people or products. |
| `prompt` | A full example prompt, ready to copy. Invented details belong here. `\n` starts a new line. |
| `use` | Where the example prompt is pasted: `video`, `image`, `audio`, `chat` or `code`. |
| `caution` | Optional. A common mistake or misreading. For video and image cards, only a caution that starts as an instruction ("Keep…", "Avoid…", "Do not…") goes into the composed prompt. |
| `evidence` | Optional, for claims about people. `A` strong, `B` solid but depends on context, `C` mixed or contested, `D` did not replicate. |
| `source` | Optional. An https page that supports the definition. |
| `listed` | Optional. https glossaries where the term appears. The card shows at most two, and only when there is no `source`. |
| `also` | Optional. Other places that list the same entry: `[{"field": "gtm", "topic": "Pricing strategy"}]`. The topic has to exist there. |

The id of an entry is `<field>:<title in lower case with hyphens>`, such as `video:dolly-zoom`. Changing a title changes the id.

A topic called `Common directions` is special: the sayings and commands of all fields ("Shift left", "Kill your darlings") are also gathered in a tab of their own.

## Style in short

- Write for someone who is new to the field. Short sentences, everyday words, no hype.
- Write everything yourself. Never copy a definition or a prompt from a source.
- Use a real name for a real thing. Do not invent a label to get a free title.
- An example prompt should work as it is, or say clearly what to paste: `[paste your text]`.
- Keep personal, client and company details out. Names, shops and numbers in examples are invented.

## Build and check

```
npm run index             # checks every file, then writes book/en/index/
npm run index -- --check  # only says whether the index is up to date
npm test
```

`npm run index` stops at the first run with a problem and lists every one with its file and entry: a missing part, a repeated title, an unknown topic in `also`, a link that is not https. Nothing is written until all are fixed. Commit the topic files and the index together.

To try a different folder, name it: `npm run index -- tests/fixtures/book/en`. That folder is a small test book. To see it in the app, change `bookFolder` at the top of `app.js`.

## Words that pick a wrong card

Many terms are also ordinary words: Set, State, Hook. The index marks a one-word name as everyday when other fields keep using the word. Such a name needs a second sign before it picks a card. If an ordinary word still picks a card, add it to `scripts/everyday-words.txt` and run `npm run index`. Add the sentence to `tests/match.test.js` too, so that it stays fixed.

## The index files

`book/en/index/<field>.json` holds only what lists, search and matching need. Topics are stored once, and each entry is one line:

```
[title, aka, plain, definition, number of its topic, words that only "asks" adds, [[field, topic], …] if it is cross-listed]
```

Everything else is read from the topic file when a card is opened.

## Add a field

1. Add a line to `fields` in `catalog.js` with its id and two colors.
2. Add its label to `fieldLabels` in `locales/en.js`.
3. Create `book/en/<id>/` with at least one topic file, and run `npm run index`.
