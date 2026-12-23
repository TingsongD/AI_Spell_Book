# AI Spell Book

A working desk for turning rough thoughts into expert instructions, and an illustrated book that grows from the work.

- **Translator:** Start with what you want to do. The desk finds the practitioner lens that fits, keeps your constraints, and returns a copy-ready prompt that names the concept, so you learn the word. If it is not sure, it says so and offers a few close terms instead of guessing. Uploads, voice, and sketches provide context; they are not instructions to execute.
- **Teacher:** Show one applicable distinction beside a clear visual and a quick recall check. The lesson must not block the work.
- **Living book:** A dictionary of the words experts use in 23 fields, in five groups:
  - Create: video direction, image direction, graphic design, writing, fiction and games
  - Build: coding, AI, data and spreadsheets, tech help and security
  - Business and work: marketing, business and finance, consumer behavior, careers, productivity, law and contracts
  - Learn and research: learning and teaching, research and fact-checking, languages and translation, psychology and behavioral economics
  - Everyday life: health and fitness, relationships, cooking, home repair

  Every entry has a definition, the term in a sentence, a general direction, and a full example prompt. Look it up by name, by short form ("POV"), or by describing it ("blurry background").

## Run it

```
npm start
```

Then open http://localhost:4173. There is nothing to install and no API key. The page has to come from a web server; opening `index.html` as a file does not work. More in [the workbench guide](docs/workbench.md).

## Change the book

Entries live in `book/en/<field>/<topic>.json`, one file per topic. After a change:

```
npm run index
npm test
```

[How to write an entry](docs/entry-format.md) has the format and the style rules. [Art keys](docs/art-keys.md) lists the drawings a topic can use.

[What the book covers](docs/coverage.md) has the totals and says how the entries were checked. An entry links to a page that supports its definition ("Read source") or to glossaries that list the term ("Listed in"). An entry with neither has not been checked against an outside source. Health, law and money entries explain words and help people prepare questions. They are not medical, legal or financial advice.

## First illustrated example

[Matched comparison](book/matched-comparison.svg): a fictional test of two desk-lamp shopping flows. Give both flows the same facts before crediting one design for the result.

## Direction

[Pathfinder](https://github.com/liliMozi/pathfinder) is the reference for choosing a field and method. The Spell Book adds a multimodal desk, visual teaching, and a reviewed card library. See [the product brief](docs/product.md) for the interaction and privacy boundaries.

Never commit personal chats, screenshots, recordings, prompts containing client data, API keys, or unsanitized cards to this public repository.
