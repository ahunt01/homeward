'use strict';
const fs=require('node:fs'),path=require('node:path');
const {assess,money}=require('./engine');
const {fromBox,fromGitHub,patch}=require('./box');
const original=require('./quotes.json');
const example=require('./box-update.json');
function preview(quotes,source){
 const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
 return read('page.html').replace('/*ENGINE*/',()=>read('engine.js'))
 .replace('/*BASE*/',()=>JSON.stringify(original).replaceAll('<','\\u003c'))
 .replace('/*QUOTES*/',()=>JSON.stringify(quotes).replaceAll('<','\\u003c'))
 .replace('/*EXAMPLE*/',()=>JSON.stringify(example)).replace('/*PATCH*/',()=>patch.toString())
 .replaceAll('SOURCE_LABEL',source);
}
function summary(quotes,p={}){
 const {winner:w,saving}=assess(quotes,p);
 if(!w)return 'No viable trip. Hold off.';
 return [w.place,w.route,w.mode,money(w.total)+' for two','home '+w.home,w.nights+' nights of care',
  saving===null?'Only viable quote':money(saving)+' below next option'].join(' | ');
}
async function main(){
 const args=process.argv.slice(2);
 if(args.length>1||args.length&&!['--box','--github','--example'].includes(args[0]))throw Error();
 const github=args[0]==='--github',live=github||args[0]==='--box',exampleMode=args[0]==='--example';
 const quotes=github?await fromGitHub(original,process.env.HOMEWARD_REPO):live?await fromBox(original,process.env.BOX_FILE_ID):exampleMode?patch(original,example):original;
 const source=github?'GitHub via Sprite · fictional':live?'Box via Sprite · fictional':exampleMode?'Simulated update':'Offline sample';
 const filename=github?'github-result.html':live?'box-result.html':exampleMode?'example.html':'Homeward.html';
 const before=summary(original),after=summary(quotes);
 const html=preview(quotes,source);
 fs.writeFileSync(filename+'.tmp',html,{mode:0o600});
 fs.renameSync(filename+'.tmp',filename);
 console.log(source,'|',filename);
 if(live||exampleMode)console.log('Original',before);
 console.log('Choice',after);
 console.log('Home by midnight',summary(quotes,{early:true}));
 console.log('Coach with 40 min safety margin',summary(quotes,{policy:'coach',protect:true}));
 console.log('Coach + 40 min delay',summary(quotes,{policy:'coach',delay:40}));
}
if(require.main===module)main().catch(()=>{console.error('No result generated. Verify the mode, directory, Sprite 2 gateway, approved quote source and quote format. Earlier reports may be stale.');process.exitCode=1});
module.exports={preview,summary};
