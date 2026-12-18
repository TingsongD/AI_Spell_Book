import test from "node:test";
import assert from "node:assert/strict";
import {art} from "../art.js";
import {catalog,fields,fieldIds,browseTopics,findCards,library,normalize,starter} from "../catalog.js";
import {compile,match} from "../core.js";
import {t} from "../locales/en.js";

test("528 globally unique entries with 128 in Video Direction",()=>{
  assert.equal(catalog.length,528);assert.equal(fieldIds.length,5);
  assert.equal(new Set(catalog.map(c=>normalize(c.title).replaceAll(" ",""))).size,528);
  assert.equal(new Set(catalog.map(c=>c.id)).size,528);
  for(const id of fieldIds){
    assert.equal(fields[id].length,id==="video"?128:100);
    assert.equal(browseTopics(id).length,id==="video"?11:10);
    for(const topic of browseTopics(id))assert.ok(findCards({field:id,topic}).length>= (topic==="Generative Video"?7:10));
  }
  for(const c of catalog){
    assert.ok(c.definition.length>12&&c.method.length>14);
    assert.notEqual(art(c.topicArt),art("note"));
  }
});
test("field search distinguishes related concepts and keeps exact terminology first",()=>{
  assert.equal(findCards({query:"RAG"})[0].title,"Retrieval-augmented generation (RAG)");
  assert.equal(findCards({query:"light wrap",field:"image"})[0].title,"Light Wrap");
  assert.equal(findCards({query:"shot coverage",field:"video"})[0].title,"Shot coverage");
  assert.equal(findCards({query:"test coverage",field:"coding"})[0].title,"Test coverage");
  assert.equal(findCards({query:"time to first",field:"ai"})[0].title,"Time to first token");
  assert.equal(findCards({query:"zzzzzzzzzz"}).length,0);
  assert.ok(findCards({query:"matched comparison"}).some(c=>c.id==="matched"));
});
test("starter lessons remain available; overlapping entries reuse their worked plates",()=>{
  assert.equal(starter.length,6);
  assert.deepEqual(starter.map(c=>c.id),["matched","margin","anchor","state","hierarchy","cut"]);
  assert.ok(starter.every(c=>c.example&&c.source&&c.recall&&c.trap));
  assert.equal(library.filter(c=>c.id==="cut").length,1);
  assert.ok(catalog.some(c=>c.id==="cut"&&c.worked));
  assert.equal(findCards({field:"starter"}).length,6);
});
test("new terms feed the compiler without guessing from weak overlap",()=>{
  const auto=match(library,"Use RAG for the approved docs");
  assert.equal(auto.title,"Retrieval-augmented generation (RAG)");
  assert.ok(compile("Apply the concept to the approved docs",[],auto,t).includes(auto.method));
  assert.ok(!compile("Apply the concept to the approved docs",[],auto,t).includes("undefined"));
  assert.equal(match(library,t.sampleAsk).id,"matched");
  assert.equal(match(library,"Help me make this less dull"),null);
});

test("Muse terms are linked, searchable and usable as lenses",()=>{
  const added=catalog.filter(c=>c.source?.startsWith("https://github.com/apimodels/muse-video-prompts/"));
  assert.equal(added.length,28);
  assert.ok(added.every(c=>c.fieldId==="video" && /\/MV\d+\.md$/.test(c.source)));
  assert.equal(findCards({field:"video",topic:"Generative Video"}).length,7);
  for(const query of ["Whip pan","Orbit shot","First-frame conditioning","Clip chaining"]){
    const card=findCards({query,field:"video"})[0];
    assert.equal(card.title,query);
    assert.equal(match(library,"Use "+query+" in this shot").id,card.id);
    assert.ok(compile("Plan the scene",[],card,t).includes(card.method));
  }
});
