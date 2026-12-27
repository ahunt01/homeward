// Feed the same decision engine into the captioned movie.
const {assess,advise}=require('./engine');
const q=require('./quotes.json'),e=require('./box-update.json');
const {patch}=require('./box');
const scenes=[{}, {early:true}, {policy:'drive'}, {policy:'coach'}, {policy:'coach',delay:40},{update:true}];
const frames=scenes.map(({update,...p})=>{
 const sheet=update?patch(q,e):q;
 return {...assess(sheet,p),advice:advise(sheet,p)};
});
console.log(JSON.stringify(frames));
