import {t} from "./locales/en.js";
import {fieldIds,catalog,starter,library,browseTopics,findCards,normalize} from "./catalog.js";
import {match,compile,validSource} from "./core.js";
import {art,icon} from "./art.js";
const $=id=>document.getElementById(id), el=(tag,txt)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;return n},btn=(txt,fn)=>{const b=el("button",txt);b.type="button";b.onclick=fn;return b};
const format=(key,values)=>t[key].replace(/\{(\w+)\}/g,(_,name)=>values[name]);
document.documentElement.lang=t.lang;document.querySelectorAll("[data-t]").forEach(n=>n.textContent=t[n.dataset.t]);$("ask").placeholder=t.placeholder;$("find").placeholder=t.filter;$("output").ariaLabel=t.output;$("shelf").ariaLabel=t.resultList;$("pages").ariaLabel=t.resultPages;
let notes=[];const key="spellbook:en:notes:v1";try{const a=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(a))notes=a.filter(c=>c&&["id","title","field","tags","definition","example","method","trap","source"].every(k=>typeof c[k]==="string")&&validSource(c.source)).slice(-100)}catch{}
const cards=()=>[...library,...notes], numbers=new Intl.NumberFormat(t.lang);
let viewed=null,manual=null,field="",page=0,items=[],session=null,pending=false,generation=0;
const pageSize=8, msg=s=>$("status").textContent=s;
$("librarySummary").textContent=format("catalogSummary",{fields:fieldIds.length,count:numbers.format(catalog.length)});
function options(){
  const value=manual?.id||$("lens").value;
  $("lens").replaceChildren(new Option(t.auto,""));
  const examples=el("optgroup");examples.label=t.workedExamples;
  for(const c of starter)examples.append(new Option(c.title,c.id));
  $("lens").append(examples);
  if(manual&&!starter.some(c=>c.id===manual.id)){
    const pinned=el("optgroup");pinned.label=t.book;
    pinned.append(new Option(manual.title,manual.id));$("lens").append(pinned)
  }
  $("lens").value=value;
}
$("lens").onchange=()=>{manual=cards().find(c=>c.id===$("lens").value)||null;options()};
function use(c){manual=c;options();$("ask").focus();msg(t.lensReady)}
function show(c){
  viewed=c;const a=$("plate");a.replaceChildren();a.className=c.fieldId?"field-"+c.fieldId:"";
  const fig=el("figure"),g=el("div");g.innerHTML=art(c.art);
  fig.append(g,el("figcaption",[c.worked||!c.isCatalog?t.bookTag:t.topicPlate,c.field,c.topic].filter(Boolean).join(" · ")));
  const head=el("h3",c.title);head.id="plate-title";
  if(c.isCatalog&&!c.worked){
    const split=el("div");split.className="plate-layout";const explanation=el("div");
    explanation.append(head,el("p",c.definition));split.append(fig,explanation);a.append(split);
  }else a.append(fig,head,el("strong",c.cue),el("p",c.definition),el("p",c.example));
  if(c.isCatalog){
    const prompt=el("div");prompt.className="prompt-inset";const fragment=el("p",c.method);prompt.append(el("strong",t.promptFragment),fragment);a.append(prompt);
    const row=el("div"),state=el("p");row.className="bar";state.className="plate-status";state.role="status";
    row.append(btn(t.copyFragment,async()=>{try{await navigator.clipboard.writeText(c.method);state.textContent=t.fragmentCopied}catch{const r=document.createRange();r.selectNodeContents(fragment);const s=window.getSelection();s.removeAllRanges();s.addRange(r);state.textContent=t.fragmentFallback}}),btn(t.use,()=>use(c)));a.append(row,state);
  }
  const d=el("details");d.append(el("summary",t.recall),el("p",c.recall||t.catalogRecall),el("p",c.answer||t.checkExample+" "+c.method));a.append(d);
  if(c.trap)a.append(el("p",t.trap+": "+c.trap));
  if(c.source){const ref=el("a",t.source);ref.href=c.source;ref.target="_blank";ref.rel="noopener noreferrer";a.append(ref)}
  if(!c.isCatalog)a.append(el("hr"),btn(t.use,()=>use(c)));
  for(const b of $("shelf").children)b.setAttribute("aria-pressed",String(b.dataset.card===c.id));
}
function tabs(){
  const wrap=$("fields");wrap.replaceChildren();
  const choices=[["",t.allFields,catalog.length],...fieldIds.map(id=>[id,t.fieldLabels[id],catalog.filter(c=>c.fieldId===id).length]),["starter",t.workedExamples,starter.length]];
  if(notes.length)choices.push(["notes",t.custom,notes.length]);
  for(const [id,label,count] of choices){
    const b=btn(label,()=>{field=id;page=0;refreshFields();shelf()});b.className="field-tab";b.dataset.field=id;
    b.setAttribute("aria-pressed",String(field===id));const n=el("span",numbers.format(count));n.className="tab-count";b.append(n);wrap.append(b);
  }
}
function refreshFields(){
  for(const b of $("fields").children)b.setAttribute("aria-pressed",String(b.dataset.field===field));
  const topics=browseTopics(field);$("topic").replaceChildren(new Option(t.allTopics,""),...topics.map(sub=>new Option(sub,sub)));$("topic").disabled=!topics.length;
}
function shelf(focusCard=null){
  const hits=findCards({field,topic:$("topic").value,query:$("find").value},notes);
  const total=Math.max(1,Math.ceil(hits.length/pageSize));
  if(focusCard){const at=hits.findIndex(c=>c.id===focusCard.id);if(at>=0)page=Math.floor(at/pageSize)}
  page=Math.min(Math.max(0,page),total-1);
  const block=hits.slice(page*pageSize,(page+1)*pageSize);
  $("libraryCount").textContent=hits.length===0?t.empty:hits.length===1?t.oneResult:format("resultCount",{count:numbers.format(hits.length)});
  $("shelf").replaceChildren();
  for(const c of block){
    const b=btn("",()=>{show(c);$("plate").focus()});b.dataset.card=c.id;b.className="tile"+(c.fieldId?" field-"+c.fieldId:"");
    const svg=el("span");svg.innerHTML=icon(c.topicArt||c.art);const name=el("span"),label=el("span",c.title),sub=el("span",c.topic||c.field);label.className="tile-label";sub.className="tile-tag";name.append(label,sub);b.append(svg,name);$("shelf").append(b);
  }
  $("plate").hidden=!hits.length;$("pages").hidden=total<2;$("prev").disabled=page===0;$("next").disabled=page===total-1;$("pageCount").textContent=format("pageCount",{page:page+1,total});
  if(hits.length)show(block.find(c=>c.id===(focusCard||viewed)?.id)||block[0]);
}
function locate(c){
  field=c.fieldId||(starter.some(x=>x.id===c.id)?"starter":"notes");$("find").value="";refreshFields();shelf(c);
}
tabs();refreshFields();shelf();options();
$("find").oninput=()=>{page=0;shelf()};
$("topic").onchange=()=>{page=0;shelf()};
$("prev").onclick=()=>{page--;shelf()};
$("next").onclick=()=>{page++;shelf()};
$("sample").onclick=()=>{$("ask").value=t.sampleAsk;manual=null;$("lens").value="";options();$("ask").focus()};
$("compose").onclick=()=>{
  const text=$("ask").value,c=manual||match(cards(),text+" "+items.map(i=>i.note).join(" "));
  const v=compile(text,items,c,t);if(!v){msg(t.noInput);$("ask").focus();return}
  $("output").value=v;$("result").hidden=false;if(c)locate(c);msg(c?(manual?t.manualSelection:t.localSelection):t.fallback)
};
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText($("output").value);msg(t.copied)}catch{$("output").select();msg(t.tryAgain)}};
function release(i){URL.revokeObjectURL(i.url)}function add(file){if(items.length>=8||file.size>40*1024*1024){msg(t.full);return}items.push({name:file.name,type:file.type,note:"",url:URL.createObjectURL(file)});tray()}
function tray(){$("tray").replaceChildren();for(const i of items){const wrap=el("div");wrap.className="evidence";wrap.append(el("strong",i.name));let media;if(/^image\/(png|jpeg|gif|webp|avif)$/.test(i.type))media=el("img");else if(i.type.startsWith("audio/"))media=el("audio");else if(i.type.startsWith("video/"))media=el("video");if(media){media.src=i.url;if(media.tagName==="IMG")media.alt=i.name;else media.controls=true;wrap.append(media)}const label=el("label",t.note),note=el("textarea");note.value=i.note;note.rows=2;note.maxLength=2000;note.oninput=()=>i.note=note.value;label.append(note);wrap.append(label,btn(t.remove,()=>{release(i);items=items.filter(j=>j!==i);tray()}));$("tray").append(wrap)}}
$("upload").onclick=()=>$("files").click();$("files").onchange=()=>{for(const f of $("files").files)add(f);$("files").value=""};
const pad=$("pad"),ctx=pad.getContext("2d");let pointer=null,ink=false;function wipe(){ctx.fillStyle="white";ctx.fillRect(0,0,pad.width,pad.height);ctx.strokeStyle="#19362e";ctx.lineJoin=ctx.lineCap="round";ctx.lineWidth=4;ink=false}wipe();
$("draw").onclick=()=>{$("drawing").hidden=!$("drawing").hidden;$("draw").setAttribute("aria-expanded",String(!$("drawing").hidden))};const point=e=>{const r=pad.getBoundingClientRect();return [(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height]};pad.onpointerdown=e=>{pointer=e.pointerId;pad.setPointerCapture(pointer);ctx.beginPath();const [x,y]=point(e);ctx.moveTo(x,y);ctx.lineTo(x+.01,y+.01);ctx.stroke();ink=true};pad.onpointermove=e=>{if(e.pointerId!==pointer)return;ctx.lineTo(...point(e));ctx.stroke()};pad.onpointerup=pad.onpointercancel=()=>pointer=null;$("erase").onclick=wipe;$("saveDrawing").onclick=()=>{if(!ink){msg(t.noInk);return}pad.toBlob(b=>{if(b)add(new File([b],t.sketch+".png",{type:"image/png"}))})};
function lock(on){$("mic").disabled=$("screen").disabled=on}
function stop(){if(!session)return;const s=session;if(s.rec.state!=="inactive")s.rec.stop();s.stream.getTracks().forEach(track=>track.stop())}
async function capture(screen){if(session||pending)return;if(!window.MediaRecorder||!navigator.mediaDevices?.[screen?"getDisplayMedia":"getUserMedia"]){msg(t.unsupported);return}if(items.length>=8){msg(t.full);return}const gen=generation;pending=true;lock(true);msg(t.capturePending);let stream;try{stream=screen?await navigator.mediaDevices.getDisplayMedia({video:true,audio:false}):await navigator.mediaDevices.getUserMedia({audio:true});if(gen!==generation){stream.getTracks().forEach(track=>track.stop());return}const rec=new MediaRecorder(stream),chunks=[];let length=0,overflow=false,failed=false;session={rec,stream};$("capture").hidden=false;$("live").hidden=!screen;$("live").srcObject=screen?stream:null;rec.ondataavailable=e=>{length+=e.data.size;if(length>40*1024*1024){overflow=true;stop()}else if(e.data.size)chunks.push(e.data)};rec.onerror=()=>{failed=true;stop();msg(t.captureFail)};rec.onstop=()=>{clearTimeout(timer);stream.getTracks().forEach(track=>track.stop());session=null;$("live").srcObject=null;$("capture").hidden=true;lock(false);if(gen!==generation)return;if(failed||overflow){msg(failed?t.captureFail:t.full);return}const type=rec.mimeType||chunks[0]?.type;if(chunks.length&&type)add(new File(chunks,[t.clip,Date.now()].join("-")+"."+(type.includes("mp4")?"mp4":type.includes("ogg")?"ogg":"webm"),{type}));msg(t.stopped)};stream.getTracks().forEach(track=>track.addEventListener("ended",stop,{once:true}));let timer=setTimeout(stop,60000);rec.start(500);msg(t.recording)}catch{stream?.getTracks().forEach(track=>track.stop());session=null;$("capture").hidden=true;$("live").srcObject=null;msg(t.denied)}finally{pending=false;lock(!!session)}}
$("mic").onclick=()=>capture(false);$("screen").onclick=()=>capture(true);$("stop").onclick=stop;
function clean(){generation++;stop();items.forEach(release);items=[];tray();wipe();$("output").value=$("ask").value="";$("result").hidden=true;manual=null;$("lens").value="";options();$("drawing").hidden=true;$("draw").setAttribute("aria-expanded","false");msg(t.resetMsg)}$("reset").onclick=()=>{if(confirm(t.wipe))clean()};window.addEventListener("pagehide",clean);
const f=$("draft");for(const k of ["title","field","definition","example","why","url"]){const l=el("label",t[k]),i=el("input");i.name=k;i.required=true;i.maxLength=k==="url"?1000:500;if(k==="url")i.type="url";l.append(i);f.append(l)}const l=el("label",t.review),box=el("input");box.type="checkbox";box.required=true;l.prepend(box);const submit=el("button",t.persist);f.append(l,submit);f.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f));for(const k in v)v[k]=v[k].trim();if(Object.values(v).some(s=>!s))return;if(!validSource(v.url)){$("cardStatus").textContent=t.sourceBad;return}if(cards().some(c=>normalize(c.title)===normalize(v.title))){$("cardStatus").textContent=t.exists;return}const c={id:crypto.randomUUID(),title:v.title,field:v.field,definition:v.definition,example:v.example,trap:v.why,source:v.url,method:v.definition+" "+v.why,tags:v.title+" "+v.field,cue:v.title,recall:t.recallCustom,answer:t.answerCustom,art:"note"};try{localStorage.setItem(key,JSON.stringify([...notes,c]));notes.push(c);tabs();locate(c);f.reset();$("cardStatus").textContent=t.saved}catch{$("cardStatus").textContent=t.storage}};