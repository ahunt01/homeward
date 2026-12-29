'use strict';
const {execFileSync}=require('node:child_process');
const {assess}=require('./engine');
function gateway(provider='box'){
 const data=execFileSync('sprite-env',['connectors','find',provider],{encoding:'utf8',timeout:6000,stdio:['ignore','pipe','ignore']});
 return JSON.parse(data);
}
// A dedicated Box file contains only a small quote patch in its Description.
// No link following, remote scripts, secrets, contact information or file upload.
function patch(original,value){
 if(value?.sheet!=='homeward-v1'||!value.fares||Array.isArray(value.fares)||typeof value.fares!=='object'||
   Object.keys(value).length!==2||!Object.keys(value.fares).length)throw Error('Unexpected quote format');
 for(const [id,fare] of Object.entries(value.fares)){
  if(!original.some(q=>q.id===id)||!Number.isSafeInteger(fare)||fare<1||fare>1000000)throw Error('Unknown quote or invalid fare');
 }
 return original.map(q=>({...q,fare:value.fares[q.id]??q.fare}));
}
async function fromBox(original,id,discover=gateway,get=fetch){
 if(typeof id!=='string'||!/^\d{1,24}$/.test(id))throw Error('Select one Box file');
 const f=await readQuote('box',discover,get,path=>(path.endsWith('/2.0')?'':'/2.0')+'/files/'+id+'?fields=id,description');
 if(f.id!==id||typeof f.description!=='string'||f.description.length>1000)throw Error('Wrong quote sheet');
 const updated=patch(original,JSON.parse(f.description));
 assess(updated);
 return updated;
}

async function readQuote(provider,discover,get,suffix){
 const info=discover(provider);
 if(info.candidates!==undefined&&(!Array.isArray(info.candidates)||info.candidates.length>1))throw Error('Ambiguous account');
 if(info.match!=='connected')throw Error('Provider access is not connected');
 const base=new URL(info.connector.gateway_base_url);
 if(base.origin!=='http://sprite.internal'||base.username||base.password||base.search||base.hash||
    !base.pathname.startsWith('/v1/gateway/'))throw Error('Unexpected Sprite gateway');
 const path=base.href.replace(/\/$/,'');
 const response=await get(path+suffix(path),
  {method:'GET',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('Could not read the quote');
 // Only a small metadata envelope is expected.
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let raw='',size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.length;
   if(size>16384){await reader.cancel();throw Error('Unexpected metadata size')}
   raw+=decoder.decode(value,{stream:true});
  }
 }finally{reader.releaseLock()}
 return JSON.parse(raw+decoder.decode());
}
// A single read from the public Homeward repo, without following download URLs.
async function fromGitHub(original,repository,discover=gateway,get=fetch){
 if(typeof repository!=='string'||!(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/homeward$/i.test(repository)))throw Error('Select the Homeward repository');
 const f=await readQuote('api.github.com',discover,get,()=>'/repos/'+repository+'/contents/box-update.json');
 if(f.type!=='file'||f.path!=='box-update.json'||f.encoding!=='base64'||typeof f.content!=='string')throw Error('Unexpected quote resource');
 const encoded=f.content.replace(/[\r\n]/g,'');
 const bytes=Buffer.from(encoded,'base64');
 if(bytes.length>1000||bytes.toString('base64')!==encoded||bytes.length!==f.size)throw Error('Invalid content');
 const updated=patch(original,JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
 assess(updated);
 return updated;
}
module.exports={patch,fromBox,fromGitHub};
