import test from "node:test";
import assert from "node:assert/strict";
import {match, suggest} from "../core.js";
import {t} from "../locales/en.js";
import {noteCard} from "../notes.js";
import {prepare} from "../catalog.js";
import {books, fixtureBook, goesBy, hasRealBook, openBook, realBook} from "./helpers.js";

// Each row: what a person types, then the names that count as right. "none" means that no card is a right answer.
// Any name of a card counts, so "UGC" accepts the card "User-generated content".
// Rows whose cards are not in the book that is tested are skipped and counted.

// The asks that the December 2026 review quotes, where one-word titles and single tags used to pick wrong cards.
const reviewAsks = [
  ["What price should I set for this dress?", "none"],
  ["Set up a weekly newsletter for my store", "none", "Newsletter", "Email newsletter"],
  ["Create a graph of my sales", "none"],
  ["I need a state of the market report", "none", "Market report"],
  ["Attention: rewrite this apology email", "none", "Apology email"],
  ["Help me test my website before launch", "none"],
  ["What is a fair offer for a used car?", "none"],
  ["First, summarize this contract", "none"],
  ["Reduce cost of my AI agent", "none", "AI agent"],
  ["Edit this essay for grammar", "none"],
  ["Help me make this less dull", "none"],
  ["There is a bug in my cart", "none", "State machine"],
  ["Design a logo for my bakery", "none", "Logo", "Logo design"],
  ["Orbit shot of the model in the red dress", "Orbit shot"],
  ["Low-angle shot of the model on the stairs", "Low-angle shot"],
  ["Write UGC scripts for TikTok", "UGC"],
  ["My checkout conversion rate dropped 20% this week, why?", "Conversion rate"],
  ["Explain retrieval-augmented generation for my help desk", "RAG"],
  ["Use RAG for the approved docs", "RAG"],
  ["Dolly in on the model", "Dolly in"],
  ["Use a push-in on the dress", "Push in"],
  [t.sampleAsk, "Matched comparison"],
  [t.placeholder, "Matched comparison"],
];

const rightCard = [
  ["Write a hook for the first three seconds of my video", "Hook"],
  ["Add bokeh behind the perfume bottle", "Bokeh"],
  ["Fix the kerning on this logo", "Kerning"],
  ["make this API call idempotent", "Idempotency"],
  ["Let's shift left on security for this feature", "Shift left"],
  ["Set up CI for my repo", "Continuous integration"],
  ["what is our cac for the spring campaign", "CAC"],
  ["how do i improve my seo", "SEO"],
  ["Whip-pan from the door to the window", "Whip pan"],
  ["Add a call to action at the end of the email", "Call to action"],
  ["Use a match cut between the spinning wheel and the clock", "Match cut"],
  ["Explain loss aversion with a pricing example", "Loss aversion"],
  ["Golden hour portrait of a woman on the beach", "Golden hour"],
  ["Rule of thirds photo of a lighthouse", "Rule of thirds"],
  ["Kill your darlings: cut this essay by half", "Kill your darlings"],
  ["Rewrite the scene. Show, don't tell.", "Show, don't tell"],
  ["Reduce hallucinations in the answers", "Hallucination"],
  ["Add rate limiting to this endpoint", "Rate limiting"],
  ["Score these ideas with RICE", "RICE"],
  ["I want a POV clip of someone opening a letter", "POV"],
  ["Write a thank you note to my landlord", "none", "Thank-you note"],
  ["Translate this sentence into Mandarin", "none", "Mandarin"],
  ["Rewrite my elevator pitch for the job fair", "Elevator pitch"],
  ["Is this a false friend in Spanish?", "False friend"],
  ["Turn these columns into a pivot table", "Pivot table"],
  ["What should I cook with eggs and rice tonight?", "none", "Fried rice"],
  ["How long should I boil pasta for eight people?", "none", "Boil"],
  ["Which frying pan is easy to clean?", "none", "Frying pan"],
  ["Write the nut graf for my story about the ferry strike", "Nut graf"],
  ["How do I proof active dry yeast for this bread?", "none", "Proof", "Proofing", "Proof the yeast", "Blooming yeast"],
  ["Set up two-factor authentication on my mother's phone", "Two-factor authentication", "2FA"],
  ["Use lateral reading to check this website", "Lateral reading"],
  ["How do I get a coffee stain out of a white shirt?", "none", "Red wine, coffee and tea stains"],
  ["Which bus goes to the airport from downtown?", "none", "Airport transfer"],
  ["Is this non-compete clause enforceable in Ontario?", "Non-compete clause", "Non-compete agreement"],
  ["Write a villanelle about a lighthouse keeper", "Villanelle"],
  ["My ac stopped blowing cold air last night", "none", "Car air conditioning", "Short cycling"],
  ["How do I use the Pomodoro technique with small kids around?", "Pomodoro technique"],
  ["Help me set a boundary with my mother", "none", "Boundary", "Setting a boundary", "Boundaries"],
];

// Told in everyday words, without the name. The right card is picked, or it is one of the five that the desk offers.
const described = [
  ["the camera circles around her", "Orbit shot", "Arc shot"],
  ["blurry background", "Depth of field", "Shallow depth of field", "Bokeh", "Background blur"],
  ["the sound of the next scene starts early", "J-cut"],
  ["AI makes things up", "Hallucination"],
  ["people add to cart but never pay", "Cart abandonment", "Checkout abandonment"],
  ["ad stops working after people see it too many times", "Creative fatigue", "Ad fatigue"],
  ["the first number people hear changes what they think is fair", "Anchoring", "Price anchoring"],
  ["warm light just before sunset", "Golden hour"],
  ["how many months until we run out of money at this pace", "Runway", "Cash runway"],
  ["everything on the shelf is too much, customers can't decide because there is so much", "Choice overload"],
  ["please test earlier instead of at the end", "Shift left"],
  ["letters look too far apart in a logo I made", "Kerning"],
  ["the app gets stuck in an impossible state after I cancel", "State machine"],
];

const noCard = [
  "Write a birthday poem for my grandmother",
  "Help me plan a weekend trip to Victoria",
  "Is it going to rain tomorrow?",
  "Give me a list of baby names that start with M",
  "Explain this joke to me",
  "Which running shoes are best for flat feet?",
  "Draft a text to my sister about dinner on Friday",
  "Find me a quiet cafe near the office",
  "What are the visa rules for a trip to Japan?",
  "Tell me a story about a dragon and a shy princess",
  "How can I sleep better on a long flight?",
  "Remind me what we talked about at the end of the meeting",
  "Help me write a letter to my son's school",
  "Suggest five gifts for a friend who loves plants",
  "Can you check my math homework?",
  "My knee hurts after tennis, what should I do?",
  "The runway was closed, so our flight was late",
  "Is a grid of four photos fine for my fridge?",
  "Help me track down my lost suitcase",
];

for (const [name, folder] of books) {
  const rows = [...reviewAsks, ...rightCard, ...noCard.map(ask => [ask, "none"])];
  test(`${name}: ${rows.length} asks get the right card or no card`, async context => {
    const book = await openBook(folder);
    const inBook = wanted => [...book.entries, ...book.starters].some(card => goesBy(card, wanted));
    const wrong = [];
    let skipped = 0;
    for (const [ask, ...right] of rows) {
      if (!right.includes("none") && !right.some(inBook)) { skipped++; continue; }
      const card = match(book, ask);
      const fine = card ? right.some(name => name !== "none" && goesBy(card, name)) : right.includes("none");
      if (!fine) wrong.push(`${ask} -> ${card ? card.id : "no card"}, wanted ${right.join(" or ")}`);
    }
    if (skipped) context.diagnostic(`${skipped} asks skipped: their cards are not in this book`);
    assert.deepEqual(wrong, []);
  });
}

for (const [name, folder] of books) {
  test(`${name}: ${described.length} descriptions in everyday words lead to the right card`, async context => {
    const book = await openBook(folder);
    const wrong = [];
    for (const [ask, ...right] of described) {
      if (!right.some(wanted => book.entries.some(card => goesBy(card, wanted)))) { context.diagnostic(`skipped: ${ask}`); continue; }
      const offered = [match(book, ask), ...suggest(book, ask)].filter(Boolean);
      if (!offered.some(card => right.some(wanted => goesBy(card, wanted)))) wrong.push(`${ask} -> ${offered.map(card => card.id).join(", ")}`);
    }
    assert.deepEqual(wrong, []);
  });
}

const book = await openBook(fixtureBook);
const picked = (ask, options) => match(book, ask, options)?.id;

test("an everyday name needs a second sign or its field open in the library", () => {
  assert.equal(picked("Tidy up the grid"), undefined);
  assert.equal(picked("Tidy up the grid", {field: "design"}), "design:grid");
  assert.equal(picked("Tidy up the grid", {field: "coding"}), undefined);
  assert.equal(picked("Use a grid with 12 columns and equal margins"), "design:grid");
});

test("RICE in capitals is the term, rice is food, and shouting proves nothing", () => {
  assert.equal(picked("Use RICE on this list"), "business:rice-scoring");
  assert.equal(picked("Use rice on this list"), undefined);
  assert.equal(picked("WHAT CAN I COOK WITH RICE"), undefined);
});

test("the longest name wins, and the rest of the text decides between fields", () => {
  assert.equal(picked("Dolly in, then a dolly zoom on the face"), "video:dolly-zoom");
  assert.equal(picked("Low-angle shot: photo of a tall building, 35mm look, clean background"), "image:low-angle-shot");
  assert.equal(picked("Low-angle shot of the coach, who walks in with slow steps"), "video:low-angle-shot");
  assert.equal(picked("Fix the visual hierarchy of this flyer headline"), "design:visual-hierarchy");
  assert.equal(picked("Improve the visual hierarchy", {field: "image"}), "image:visual-hierarchy");
});

test("names and descriptions do not run across sentences", () => {
  assert.equal(picked("I love this shoulder orbit. Shot by my brother."), undefined);
  assert.equal(picked("The camera broke. She walks in circles. A person called."), undefined);
});

test("a starter plate needs two of its tags", () => {
  assert.equal(picked("Is this a fair deal?"), undefined);
  assert.equal(picked("Compare both quizzes with the same facts"), "matched");
});

test("a saved note matches on its name, never on its field", () => {
  const notes = [prepare(noteCard({id: "n1", title: "Three-lamp rule", field: "Marketing", definition: "Never show more than three lamps."}))];
  assert.equal(picked("Plan my marketing for spring", {notes}), undefined);
  assert.equal(picked("Apply the three lamp rule to this page", {notes}), "n1");
});

test("a very long text stays quick", () => {
  const text = "We met again on Monday and talked about the order, the price and the team. ".repeat(230);
  const start = performance.now();
  match(book, text);
  assert.ok(performance.now() - start < 500);
});

test("related words help to choose between cards that share the same words", {skip: hasRealBook ? false : "book/en has no topic files yet"}, async () => {
  const book = await openBook(realBook);
  const titles = suggest(book, "my landlord won't give my deposit back").map(card => card.title);
  assert.ok(titles.includes("Security deposit") && titles.includes("Deposit demand letter"), titles.join(", "));
});
