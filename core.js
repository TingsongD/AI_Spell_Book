const ignore=new Set("the and for with into from about this that these those could should would need want make give help our your my new use show create using build project work".split(" "));
const words=value=>value.normalize("NFKD").replace(/\p{M}+/gu,"").toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
export function match(cards,text){
  const tokens=new Set(words(text));const phrase=" "+words(text).join(" ")+" ";let score=0,best=null;
  for(const c of cards){
    const name=words(c.title), strong=name.filter(w=>w.length>2&&!ignore.has(w));
    const alias = c.title.match(/\(([A-Z][A-Z0-9-]{1,9})\)$/)?.[1];
    const full=name.length&&phrase.includes(" "+name.join(" ")+" ");
    const matchAlias=alias&&phrase.includes(" "+words(alias).join(" ")+" ");
    const tagHits=new Set(words(c.tags||"").filter(w=>w.length>2&&!ignore.has(w)&&tokens.has(w))).size;
    const wordHits=new Set(strong.filter(w=>tokens.has(w))).size;
    const earned=full ? 50+name.length+tagHits/100 : matchAlias ? 48 : c.isCatalog&&!c.worked ? (strong.length>1&&wordHits===strong.length? 6+wordHits:0) : 2*tagHits+wordHits;
    if(earned>score){score=earned;best=c}
  }
  return best;
}
export function compile(ask,items,card,t){if(!ask.trim()&&!items.some(x=>x.note.trim()))return "";return [t.objective+": "+(ask.trim()||t.context),items.length?t.context+":\n"+items.map(x=>"- "+JSON.stringify({file:x.name,observation:x.note.trim()||t.noObservation})).join("\n")+"\n"+t.raw:"",t.method+": "+(card?card.method:t.defaultTask),card?.trap?t.trap+": "+card.trap:"",t.deliver].filter(Boolean).join("\n\n")}
export function validSource(s){try{return new URL(s).protocol==="https:"}catch{return false}}
