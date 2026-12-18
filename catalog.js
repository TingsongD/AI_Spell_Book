import {t,seed} from "./locales/en.js";
import coding from "./locales/en/coding.js";
import ai from "./locales/en/ai.js";
import gtm from "./locales/en/gtm.js";
import video from "./locales/en/video.js";
import image from "./locales/en/image.js";

export const fields=Object.freeze({coding,ai,gtm,video,image});
export const fieldIds=Object.keys(fields);
export const normalize=(value)=>value.normalize("NFKD").replace(/\p{M}+/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const titleKey=title=>normalize(title).replaceAll(" ","");
const starterByTitle=new Map(seed.map(c=>[titleKey(c.title),c]));
export const catalog=Object.entries(fields).flatMap(([fieldId, rows])=>rows.map(([topic,title,definition,method,art,source])=>{
  const original=starterByTitle.get(titleKey(title));
  return {...original,id:original?.id||fieldId+":"+normalize(title).replaceAll(" ","-"),title,fieldId,field:t.fieldLabels[fieldId],topic,definition,method,source:original?.source||source,art:original?.art||art,topicArt:art,tags:original?.tags||"",isCatalog:true,worked:!!original};
}));
const catalogById=new Map(catalog.map(c=>[c.id,c]));
export const starter=seed.map(c=>catalogById.get(c.id)||c);
export const library=[...catalog,...starter.filter(c=>!c.isCatalog)];

export const browseTopics=(fieldId)=>[...new Set(catalog.filter(c=>c.fieldId===fieldId).map(c=>c.topic))];
const indexed=new Map(library.map(c=>[c,describe(c)]));
function describe(c){return {title:normalize(c.title),meta:normalize([c.title,c.topic,c.field,c.tags,c.cue].filter(Boolean).join(" ")),body:normalize([c.definition,c.method].join(" "))}}
function searchRank(c,q){
  const {title,meta,body}=indexed.get(c)||describe(c);
  if(title===q)return 100;
  if(q.length<=3){const whole=(" "+q+" ");return (" "+title+" ").includes(whole)?85:(" "+meta+" ").includes(whole)?40:(" "+body+" ").includes(whole)?20:0}
  if(title.startsWith(q))return 80;
  if(title.includes(q))return 60;
  if(meta.includes(q))return 40;
  if(body.includes(q))return 20;
  const terms=q.split(" ");
  return terms.every(word=>(meta+" "+body).includes(word)) ? 10 : 0;
}
export function findCards({field="",topic="",query=""}={},notes=[]){
  const q=normalize(query);
  const pool=field==="starter"?starter:field==="notes"?notes:field?catalog.filter(c=>c.fieldId===field):q?[...library,...notes]:catalog;
  const filtered=topic?pool.filter(c=>c.topic===topic):pool;
  return q?filtered.map(c=>[c,searchRank(c,q)]).filter(([,score])=>score).sort((a,b)=>b[1]-a[1]).map(([c])=>c):filtered;
}
