#!/usr/bin/env python3
import json, os, re, subprocess, sys, time, urllib.parse
import requests, websocket
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SERVER_PORT=3000
CDP_PORT=9333
server=chrome=None
ws=None
exceptions=[]
msg_id=0

def build_inline_html():
    html=(ROOT/'index.html').read_text()
    css=(ROOT/'css/style.css').read_text()
    html=html.replace('<link rel="stylesheet" href="css/style.css">','<style>'+css+'</style>')
    html=re.sub(r'\s*<link href="https://fonts\.googleapis\.com[^>]+>', '', html)
    prelude="""<script>
    (()=>{try{localStorage.getItem('__probe__')}catch(_){
      const m=new Map(); Object.defineProperty(window,'localStorage',{configurable:true,value:{
        getItem:k=>m.has(String(k))?m.get(String(k)):null,
        setItem:(k,v)=>m.set(String(k),String(v)), removeItem:k=>m.delete(String(k)), clear:()=>m.clear(),
        key:i=>Array.from(m.keys())[i]||null, get length(){return m.size;}
      }});
    }})();
    </script>"""
    html=html.replace('</head>', prelude+'</head>')
    def repl(m):
        rel=m.group(1); content=(ROOT/rel).read_text()
        return '<script>\n'+content+'\n</script>'
    html=re.sub(r'<script src="([^"]+)"></script>', repl, html)
    return html

INLINE_HTML=build_inline_html()

def wait_http(url, timeout=12):
    end=time.time()+timeout
    while time.time()<end:
        try:
            r=requests.get(url,timeout=.5)
            if r.status_code<500:return r
        except Exception: pass
        time.sleep(.1)
    raise RuntimeError('Timed out waiting for '+url)

def call(method, params=None):
    global msg_id
    msg_id+=1; want=msg_id
    ws.send(json.dumps({'id':want,'method':method,'params':params or {}}))
    while True:
        m=json.loads(ws.recv())
        if m.get('method')=='Runtime.exceptionThrown': exceptions.append(m)
        if m.get('id')==want:
            if 'error' in m: raise RuntimeError(f"CDP {method}: {m['error']}")
            return m.get('result',{})

def ev(expr):
    r=call('Runtime.evaluate',{'expression':expr,'returnByValue':True,'awaitPromise':True})
    if 'exceptionDetails' in r: raise RuntimeError('JS exception: '+json.dumps(r['exceptionDetails']))
    return r.get('result',{}).get('value')

def wait_ready():
    end=time.time()+12
    while time.time()<end:
        try:
            if ev("document.readyState==='complete' && !!document.getElementById('utility-randomizer')"): return
        except Exception: pass
        time.sleep(.1)
    
    try: diag=ev("({url:location.href,ready:document.readyState,has:!!document.getElementById('utility-randomizer'),body:document.body&&document.body.innerText.slice(0,120)})")
    except Exception as e: diag={'evalError':str(e)}
    raise RuntimeError('Page never became ready: '+repr(diag))

def reset_viewport(w,h):
    call('Emulation.setDeviceMetricsOverride',{'width':w,'height':h,'deviceScaleFactor':1,'mobile':w<=390})
    call('Page.navigate',{'url':'about:blank'})
    time.sleep(.05)
    # Managed Chromium blocks local/file navigation in this environment, so load
    # the exact project HTML/CSS/JS bytes into an allowed about:blank document.
    ev('document.open();document.write('+json.dumps(INLINE_HTML)+');document.close();true')
    wait_ready()
    # Open panel, choose Full/Mixed, start.
    out=ev("""(()=>{
      document.getElementById('utility-randomizer').click();
      document.getElementById('prompt-profile-full').click();
      document.getElementById('prompt-mode-mixed').click();
      document.getElementById('prompt-randomize').click();
      const s=promptSession.snapshot();
      return {state:s.state,id:s.active&&s.active.target.promptId,profile:s.profile,mode:s.mode};
    })()""")
    assert out['state']=='active' and out['profile']=='full' and out['mode']=='mixed', out

def shell_sweep(w,h,n=250):
    return ev(f"""(()=>{{
      const card=document.getElementById('prompt-card');
      const first=card.getBoundingClientRect();
      let minSvgW=1e9,maxSvgW=0,minSvgH=1e9,maxSvgH=0, svgSeen=0;
      let failures=[]; let lastId=promptSession.snapshot().active.target.promptId;
      for(let i=0;i<{n};i++){{
        document.getElementById('prompt-skip').click();
        const s=promptSession.snapshot(); const r=card.getBoundingClientRect();
        if(s.state!=='active'||!s.active) failures.push('not-active@'+i);
        if(s.active&&s.active.target.promptId===lastId) failures.push('same-id@'+i);
        if(Math.abs(r.width-first.width)>.01||Math.abs(r.height-first.height)>.01||Math.abs(r.top-first.top)>.01||Math.abs(r.right-first.right)>.01) failures.push('shell-moved@'+i);
        if(!document.getElementById('prompt-idle').hidden) failures.push('idle-flash-state@'+i);
        if(!document.getElementById('prompt-close').hidden) failures.push('active-close-visible@'+i);
        const svg=document.querySelector('#prompt-reference .prompt-reference-svg');
        if(svg){{const q=svg.getBoundingClientRect(); svgSeen++; minSvgW=Math.min(minSvgW,q.width);maxSvgW=Math.max(maxSvgW,q.width);minSvgH=Math.min(minSvgH,q.height);maxSvgH=Math.max(maxSvgH,q.height);}}
        lastId=s.active&&s.active.target.promptId;
      }}
      const de=document.documentElement,b=document.body;
      return {{first:{{x:first.x,y:first.y,width:first.width,height:first.height,right:first.right,bottom:first.bottom}},failures,svgSeen,minSvgW,maxSvgW,minSvgH,maxSvgH,
        overflowX:Math.max(de.scrollWidth,b.scrollWidth)-innerWidth,overflowY:Math.max(de.scrollHeight,b.scrollHeight)-innerHeight,
        approx:document.getElementById('prompt-approximation').textContent,
        viewport:[innerWidth,innerHeight]}};
    }})()""")

def stop_test():
    return ev("""(()=>{
      const before=promptStats.snapshot(); const id=promptSession.snapshot().active.target.promptId;
      document.getElementById('prompt-stop').click();
      const after=promptStats.snapshot(),s=promptSession.snapshot();
      return {state:s.state,active:!!s.active,stoppedDelta:after.stopped-before.stopped,skippedDelta:after.skipped-before.skipped,id};
    })()""")

def auto_next_test():
    result=ev("""(()=>{
      if(promptSession.snapshot().state==='idle') document.getElementById('prompt-randomize').click();
      const old=promptSession.snapshot().active.target.promptId;
      const ok=completeActivePrompt({source:'browser-smoke'});
      return {ok,old,state:promptSession.snapshot().state,ack:!document.getElementById('prompt-complete').hidden};
    })()""")
    assert result['ok'] and result['state']=='completing' and result['ack'], result
    time.sleep(.7)
    return {**result,'after':ev("""(()=>{const s=promptSession.snapshot();return {state:s.state,id:s.active&&s.active.target.promptId,active:!!s.active};})()""")}

def stop_during_ack_test():
    r=ev("""(()=>{
      const old=promptSession.snapshot().active.target.promptId;
      completeActivePrompt({source:'browser-smoke-stop'});
      document.getElementById('prompt-stop-ack').click();
      return {old,state:promptSession.snapshot().state,active:!!promptSession.snapshot().active};
    })()""")
    time.sleep(.7)
    r['after']=ev("""(()=>{const s=promptSession.snapshot();return {state:s.state,active:!!s.active};})()""")
    return r


def best_attempt_retry_test():
    setup=ev("""(()=>{
      if(promptSession.snapshot().state!=='idle') stopActivePrompt();
      clearPromptCandidateEvidence();
      const template=FormReference.generate('Box',77123);
      const target={schemaVersion:2,promptId:'browser-best-'+Date.now(),seed:77123,mode:'3d',profile:'varied',generatedAtMs:Date.now(),family:'form',targetType:'Box',reference:{stage:FormReference.STAGE,svg:template.svg,template},match:{form:'Box',template},instruction:'Draw this box'};
      promptSession.start(target,recognitionStrokeId);
      renderPromptCard();
      const shift=(coords,dx,dy)=>Array.from(coords).map((v,i)=>v+(i%2===0?dx:dy));
      const ideal=FormReference.templateStrokes(template);
      const bad=ideal.slice(0,6).map((coords,i)=>({id:10+i,coords:shift(coords,-430,-100),sequence:i+1,endedAtMs:1000+i*80}));
      const rev=promptSession.bumpCandidateRevision(),s=promptSession.snapshot();
      formRecognitionEngine.analyze({promptId:target.promptId,generation:s.generation,revision:rev,target,strokes:bad});
      window.__bestAttemptSmoke={target,bad,ideal,shift};
      return {id:target.promptId,state:s.state};
    })()""")
    time.sleep(.45)
    mid=ev("""(()=>({state:promptSession.snapshot().state,approx:document.getElementById('prompt-approximation').textContent}))()""")
    send=ev("""(()=>{
      const x=window.__bestAttemptSmoke,t=x.target;
      const good=x.ideal.map((coords,i)=>({id:100+i,coords:x.shift(coords,520,180),sequence:100+i,endedAtMs:4000+i*80}));
      const strokes=x.bad.concat(good),rev=promptSession.bumpCandidateRevision(),s=promptSession.snapshot();
      formRecognitionEngine.analyze({promptId:t.promptId,generation:s.generation,revision:rev,target:t,strokes});
      return {old:t.promptId,revision:rev};
    })()""")
    time.sleep(.45)
    after_result=ev("""(()=>({state:promptSession.snapshot().state,ack:!document.getElementById('prompt-complete').hidden,approx:document.getElementById('prompt-approximation').textContent}))()""")
    time.sleep(.7)
    final=ev("""(()=>{const s=promptSession.snapshot();return {state:s.state,id:s.active&&s.active.target.promptId};})()""")
    return {'setup':setup,'mid':mid,'send':send,'afterResult':after_result,'final':final}

def stale_worker_test():
    setup=ev("""(()=>{
      if(promptSession.snapshot().state!=='idle') stopActivePrompt();
      document.getElementById('prompt-mode-3d').click();
      document.getElementById('prompt-profile-simple').click();
      document.getElementById('prompt-randomize').click();
      const s=promptSession.snapshot(),t=s.active.target;
      const strokes=FormReference.templateStrokes(t.match.template).map((coords,i)=>({id:i+1,coords}));
      const rev=promptSession.bumpCandidateRevision();
      formRecognitionEngine.analyze({promptId:t.promptId,generation:s.generation,revision:rev,target:t,strokes});
      const old=t.promptId;
      skipActivePrompt();
      const n=promptSession.snapshot();
      return {old,newId:n.active.target.promptId,state:n.state};
    })()""")
    time.sleep(.6)
    setup['after']=ev("""(()=>{const s=promptSession.snapshot();return {state:s.state,id:s.active&&s.active.target.promptId,approx:document.getElementById('prompt-approximation').textContent};})()""")
    return setup

try:
    profile=f'/tmp/art-trainer-chrome-{os.getpid()}'
    chrome=subprocess.Popen(['chromium','--headless=new','--no-sandbox','--disable-gpu',f'--remote-debugging-port={CDP_PORT}','--remote-allow-origins=*',f'--user-data-dir={profile}','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    wait_http(f'http://127.0.0.1:{CDP_PORT}/json/version')
    tab=requests.put(f'http://127.0.0.1:{CDP_PORT}/json/new?about:blank').json()
    ws=websocket.create_connection(tab['webSocketDebuggerUrl'],timeout=10)
    call('Page.enable'); call('Runtime.enable')
    reports=[]
    for w,h in [(1280,900),(390,844),(320,568),(900,480)]:
        reset_viewport(w,h); rep=shell_sweep(w,h,250)
        assert not rep['failures'], (w,h,rep['failures'][:10])
        assert rep['overflowX']<=0 and rep['overflowY']<=0, (w,h,rep)
        assert rep['svgSeen']>150, (w,h,rep['svgSeen'])
        assert abs(rep['minSvgW']-220)<.1 and abs(rep['maxSvgW']-220)<.1, (w,h,rep)
        assert abs(rep['minSvgH']-180)<.1 and abs(rep['maxSvgH']-180)<.1, (w,h,rep)
        reports.append({'viewport':[w,h],'card':rep['first'],'rerolls':250,'svg':[rep['minSvgW'],rep['minSvgH']],'overflow':[rep['overflowX'],rep['overflowY']]})
    # Lifecycle/race checks on a normal desktop viewport.
    reset_viewport(1280,900); stop=stop_test(); assert stop['state']=='idle' and not stop['active'] and stop['stoppedDelta']==1 and stop['skippedDelta']==0, stop
    auto=auto_next_test(); assert auto['after']['state']=='active' and auto['after']['active'] and auto['after']['id']!=auto['old'], auto
    stopack=stop_during_ack_test(); assert stopack['state']=='idle' and stopack['after']['state']=='idle' and not stopack['after']['active'], stopack
    retry=best_attempt_retry_test(); assert retry['setup']['state']=='active', retry
    assert retry['afterResult']['state']=='completing' and retry['afterResult']['ack'], retry
    assert retry['final']['state']=='active' and retry['final']['id']!=retry['send']['old'], retry
    stale=stale_worker_test(); assert stale['state']=='active' and stale['newId']!=stale['old'] and stale['after']['state']=='active' and stale['after']['id']==stale['newId'], stale
    assert stale['after']['approx'].strip().endswith('—'), stale
    # Drain any pending runtime exception events.
    time.sleep(.1); ev('true')
    assert not exceptions, f'Browser runtime exceptions: {len(exceptions)}'
    print('Phase 9.1 browser smoke passed')
    print(json.dumps({'viewports':reports,'stop':stop,'autoNext':auto,'stopDuringAck':stopack,'bestAttemptRetry':retry,'staleWorker':stale},indent=2))
finally:
    try:
        if ws: ws.close()
    except Exception: pass
    for p in (chrome,server):
        if p:
            try: p.terminate(); p.wait(timeout=3)
            except Exception:
                try: p.kill()
                except Exception: pass
