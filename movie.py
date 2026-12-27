"""Optional, silent demo renderer. Run with the supplied fictional fixtures only."""
import json,subprocess
from PIL import Image,ImageDraw,ImageFont
from functools import lru_cache

data=json.loads(subprocess.check_output(['node','demo.js']))
ink='#103f3b'
mint='#a9efce'
gold='#ffdb87'
paper='#f7f5eb'
@lru_cache(None)
def font(size,bold):
    return ImageFont.truetype('DejaVuSans'+('-Bold' if bold else '')+'.ttf',size)
def put(x,y,text,size=24,color=ink,bold=False,width=1100,anchor='lm'):
    while draw.textlength(text,font=font(size,bold))>width:
        size-=1
    draw.text((x,y),text,color,font=font(size,bold),anchor=anchor)
def euro(n):
    return '—' if n is None else '€'+str(n//100)
titles=['Which €176 flight costs €820?','What if we want to be home tonight?','The car is still at Knock.','What if we leave the car at home?','Delay the flight by 40 minutes.','A cheaper quote changes the answer.']
captions=[
 'Dublin wins on cost. The late return adds a fourth night of pet care.',
 'For €11 more, Knock gets us home 5 hours 50 minutes earlier.',
 'Paris needs a €148 ride back to the car. That breaks our €900 budget.',
 'The agent checks the last coach and warns us before we choose.',
 'Knock misses its coach by 15 minutes. Paris still works by coach.',
 'At €112 each from Knock, we save €33 overall and get home on Monday.']
labels=['DEFAULT  /  TWO ADULTS','HOME BY MIDNIGHT','DRIVE  /  MIXED AIRPORTS','COACH ONLY','COACH ONLY  /  +40 MIN','SIMULATED BOX QUOTE']
ids=[['bay','hill','arch'],['hill','bay','loop'],['loop','hill','bay'],['hill','loop','bay'],['loop','hill','arch'],['hill','bay','loop']]
def slide(i):
    global draw
    im=Image.new('RGB',(1280,720),paper)
    draw=ImageDraw.Draw(im)
    draw.rectangle((0,0,1280,212),ink)
    draw.ellipse((1115,35,1310,230),gold)
    draw.polygon([(910,212),(1040,111),(1110,174),(1180,124),(1280,172),(1280,212)],'#377762')
    draw.polygon([(890,212),(1134,179),(1280,117),(1280,212)],'#82c9a8')
    put(56,44,'⌂  Homeward',30,'white',True)
    put(56,92,labels[i],19,gold,True)
    put(52,151,titles[i],48,'white',True,980)
    put(56,245,'GALWAY    /    22–26 OCT 2027    /    SOL + KIT',18,ink,True)
    put(1220,245,'Fictional trips  •  Local demo',20,ink,False,500,'rm')
    rows={r['best']['id']:r['best'] for r in data[i]['routes']}
    for j,key in enumerate(ids[i]):
        r=rows[key]; y=274+93*j
        win=r['id']==data[i]['winner']['id']
        color='#dbf3e5' if win else '#ffffff'
        draw.rounded_rectangle((53,y,1227,y+82),14,color,'#478d78' if win else '#dcded8',2)
        put(76,y+27,r['place']+'   '+r['route'],24,ink,True)
        put(76,y+57,'Flights '+euro(r['flights'])+'  /  '+r['mode'],19)
        reason=r['reason']
        if r['recover']: reason='Car retrieval +€148  •  '+reason
        put(492,y+27,reason or ('Best fit' if win else 'Available'),23,'#9b411e' if reason else ink,True,510)
        put(492,y+57,('Home '+r['home']+'  /  '+str(r['nights'])+' nights of care') if r['home'] else 'No ride home',19)
        put(1202,y+41,euro(r['total']),34,ink,True,180,'rm')
    draw.rectangle((0,571,1280,720),ink)
    put(56,618,captions[i],26,'white',True,1160)
    put(56,672,'0'+str(i+1)+'   /   06',19,mint,True)
    return im
if __name__=='__main__':
    proc=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r','15','-i','-','-an','-vcodec','libx264','-preset','veryfast','-threads','3','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart','Homeward.mp4'],stdin=subprocess.PIPE)
    for i in range(6):
        base=slide(i)
        for t in range(75):
            frame=base.copy()
            pen=ImageDraw.Draw(frame)
            pen.rounded_rectangle((210,668,1218,676),4,'#39625b')
            pen.rounded_rectangle((210,668,211+int(1007*(75*i+t+1)/450),676),4,mint)
            proc.stdin.write(frame.tobytes())
    proc.stdin.close()
    assert proc.wait()==0
