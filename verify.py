"""Independent checks for the bundled demo, using Python and Node 20+."""
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from shutil import copy2
from datetime import datetime
from zoneinfo import ZoneInfo
from itertools import product

scenes=json.loads(subprocess.check_output(['node','demo.js']))
base,early,drive,bus,late,update=scenes
assert [s['winner']['id'] for s in scenes]==['bay','hill','bay','hill','loop','hill']
assert [s['winner']['total']//100 for s in scenes]==[820,831,820,834,876,787]
assert early['winner']['total']==100*(2*134+27+20+29+3*8+34+225+108+96)
assert base['winner']['total']==100*(2*88+38+59+4*13+34+225+108+128)
for s in scenes:
    w=s['winner']
    local=datetime.fromtimestamp(w['end']/1000,ZoneInfo('Europe/Dublin'))
    assert local.strftime('%a %d %H:%M')==w['home']
    assert local.day-22==w['nights']

# Ask the real CLI for a report in a clean folder and exercise the gateway lookup
# with a synthetic command and a local in-process response. Never access a network.
with TemporaryDirectory() as d:
    dest=Path(d)
    for name in ['agent.js','engine.js','page.html','box.js','quotes.json','box-update.json']:
        copy2(name,dest)
    subprocess.run(['node','agent.js'],cwd=d,check=True,capture_output=True)
    assert (dest/'Homeward.html').read_bytes()==Path('Homeward.html').read_bytes()
    (dest/'stub.cjs').write_text("""
const assert = require('node:assert/strict');
const cp = require('node:child_process');
cp.execFileSync = (name,args) => {
 assert.equal(name,'sprite-env');
 assert.deepEqual(args,['connectors','find','box']);
 return JSON.stringify({match:'connected',connector:{gateway_base_url:'http://sprite.internal/v1/gateway/mock/box/2.0/'}});
};
global.fetch=async (url,options)=>{
 assert.equal(url,'http://sprite.internal/v1/gateway/mock/box/2.0/files/112233?fields=id,description');
 assert.equal(options.method,'GET');
 return Response.json({id:'112233',description:JSON.stringify(require('./box-update.json'))});
};
process.env.BOX_FILE_ID='112233';
""")
    out=subprocess.check_output(['node','--require','./stub.cjs','agent.js','--box'],cwd=d)
    assert '€787' in out.decode() and (dest/'box-result.html').exists()
    # No gateway metadata or connection identifiers should survive in generated HTML.
    combined=out.decode()+(dest/'box-result.html').read_text()
    assert all(x not in combined for x in ('112233','sprite.internal','gateway_base_url'))
    subprocess.run(['node','agent.js','--example'],cwd=d,check=True,capture_output=True)
    assert (dest/'example.html').read_text().replace('Simulated update','Box via Sprite · fictional',1).split('<script>')[0]==(dest/'box-result.html').read_text().split('<script>')[0]
    (dest/'mock-github.cjs').write_text("""
const assert=require('node:assert/strict');
require('node:child_process').execFileSync=(cmd,args)=>{
 assert.equal(cmd,'sprite-env');
 assert.deepEqual(args,['connectors','find','api.github.com']);
 return JSON.stringify({match:'connected',connector:{gateway_base_url:'http://sprite.internal/v1/gateway/mock/github'}});
};
global.fetch=async (url,options)=>{
 assert.equal(url,'http://sprite.internal/v1/gateway/mock/github/repos/sample/homeward/contents/box-update.json');
 assert.equal(options.method,'GET');
 const b=require('node:fs').readFileSync('box-update.json');
 return Response.json({type:'file',encoding:'base64',size:b.length,path:'box-update.json',content:b.toString('base64')});
};
process.env.HOMEWARD_REPO='sample/homeward';
""")
    capture=subprocess.check_output(['node','--require','./mock-github.cjs','agent.js','--github'],cwd=d,text=True)
    assert '€787' in capture and '€820' in capture
    github=(dest/'github-result.html').read_text()
    assert 'sample/homeward' not in github and 'sprite.internal' not in github
    assert github.replace('GitHub via Sprite','Box via Sprite')==(dest/'box-result.html').read_text()
    script="""const {assess}=require('./engine'),q=require('./quotes.json');
    for(let pet of [0,800,2300,3200,4300,5600,15000])
    for(let bags=0;bags<4;bags++)
    for(let policy of ['drive','coach','any'])
    for(let early of [false,true]){
      const w=assess(q,{pet,bags,policy,early,budget:1000000}).winner;
      console.log(w.total);
    }"""
    actual=list(map(int,subprocess.check_output(['node','-e',script],cwd=d).split()))
    expected=[]
    for pet,bags,policy,early_only in product([0,800,2300,3200,4300,5600,15000],range(4),['drive','coach','any'],[False,True]):
        totals=[]
        if policy!='coach':
            totals.extend([100*(268+20+29+24+34+225+108+bags*27)+3*pet,
                           100*(190+20+29+148+32+56+255+135+bags*30)+3*pet])
            if not early_only:
                totals.append(100*(176+59+52+34+225+108+bags*38)+4*pet)
        if policy!='drive':
            totals.append(100*(268+20+56+34+225+108+bags*27)+3*pet)
            if not early_only:
                totals.append(100*(190+20+62+56+255+135+bags*30)+4*pet)
        expected.append(min(totals))
    assert expected==actual
    # Only two coaches could work. Knock has 25 minutes spare, Dublin 160.
    # Of these, only Dublin's Paris route works with a further 40 minutes.
    # Its last coach reaches Galway after midnight and costs €876 in total.
    matrix="""const {assess}=require('./engine'),q=require('./quotes.json');
    for(let delay of [0,20,25,26,40,90,119,120,121,160])
    for(let budget of [83400,87599,87600,90000])
    for(let early of [false,true]){
      const w=assess(q,{delay,budget,early,policy:'coach',protect:true}).winner;
      console.log(w ? [w.id,w.total,w.stress.home].join(' ') : '-');
    }"""
    results=subprocess.check_output(['node','-e',matrix],cwd=d,text=True).splitlines()
    oracle=['loop 87600 Tue 26 01:20' if delay+40<=160 and budget>=87600 and not early else '-'
            for delay,budget,early in product([0,20,25,26,40,90,119,120,121,160],[83400,87599,87600,90000],[False,True])]
    assert oracle==results
print('Passed six scenes, 168 cost comparisons, 80 delay checks, report rebuild and simulated GitHub and Box CLI.')
