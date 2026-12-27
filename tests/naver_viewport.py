"""Use the live Naver SDK on the authorized loopback preview and the fixed demo stations.
No account, location, ads, upstream charging API or production changes are needed.
"""
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import os, tempfile, threading, shutil, ssl
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

class Static(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

# The read-only probe is appended exclusively to the temporary test copy.
probe="""
window.readEvViewport=()=>{
 if(!map||state.loading||!state.manifest)return null;
 const bounds=map.getBounds();
 if(!bounds)return null;
 const wanted=allStations().filter(s=>s.lat>=bounds.south&&s.lat<=bounds.north&&
   s.lng>=bounds.west&&s.lng<=bounds.east).map(s=>s.id).sort();
 const displayed=state.visible.map(s=>s.id).sort();
 const markers=[...document.querySelectorAll('#map .ev-map-pin')].map(x=>x.dataset.stationId).sort();
 const cards=[...document.querySelectorAll('#listContent .station-name[data-id]')].map(x=>x.dataset.id).sort();
 return {revision:state.navigationRevision,bounds,zoom:map.getZoom(),wanted,displayed,markers,cards};
};
"""

def check(browser,width):
    page=browser.new_page(viewport={'width':width,'height':844},locale='ko-KR',
                          service_workers='block',has_touch=width==390)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:120]))
    def allow(route):
        domain=urlparse(route.request.url).hostname or ''
        if domain=='localhost' or domain.endswith(('.naver.com','.naver.net','.pstatic.net','.navercloud.com')):
            route.continue_()
        else:
            route.abort()
    page.route('**/*',allow)
    page.goto('https://localhost:4187/?demo=1',wait_until='domcontentloaded')
    page.wait_for_selector('#map[data-map-provider="naver"] .ev-map-pin',timeout=40000)
    page.wait_for_function("""()=>window.readEvViewport?.()?.displayed.length &&
        [...document.querySelectorAll('#map img')].some(i=>i.complete&&i.naturalWidth>=200)""",timeout=30000)
    page.wait_for_timeout(1000)
    def read():
        return page.evaluate('window.readEvViewport()')
    point=page.locator('#map .ev-map-canvas').bounding_box()
    x,y=point['x']+point['width']*.53,point['y']+point['height']*(.35 if width==390 else .49)
    for kind in (['button','wheel'] if width==1360 else ['button','drag','pinch']):
        changes=0
        for i in range(10):
            d=1 if i%2==0 else -1
            previous=read()
            if kind=='button':
                page.locator('.hn-hud [data-action='+('plus' if d>0 else 'minus')+']').first.click(timeout=5000)
            elif kind=='wheel':
                page.mouse.move(x,y)
                page.mouse.wheel(0,-d*120)
            elif kind=='pinch':
                # Dispatch two-finger touch sequences to the SDK itself. The
                # probe never invokes zoom methods or the app's search code.
                page.evaluate('''async ([x,y,d])=>{
                  const el=document.elementFromPoint(x,y);
                  const step=async (type,r)=>{
                    const touches=[-1,1].map((k,i)=>new Touch({identifier:i+1,target:el,
                      clientX:x+k*r,clientY:y,screenX:x+k*r,screenY:y,pageX:x+k*r,pageY:y}));
                    const live=type==='touchend'?[]:touches;
                    el.dispatchEvent(new TouchEvent(type,{touches:live,targetTouches:live,
                      changedTouches:touches,bubbles:true,cancelable:true,view:window}));
                    await new Promise(done=>requestAnimationFrame(done));
                  };
                  const a=d>0?44:95,b=d>0?95:44;
                  await step('touchstart',a);
                  for(let i=1;i<=12;i++)await step('touchmove',a+(b-a)*i/12);
                  await step('touchend',b);
                }''',[x,y,d])
            else:
                page.mouse.move(x,y)
                page.mouse.down()
                page.mouse.move(x+d*100,y+20*d,steps=15)
                page.mouse.up()
            page.wait_for_function('old=>window.readEvViewport()?.revision>old',arg=previous['revision'],timeout=6500)
            page.wait_for_timeout(600)
            current=read()
            assert current['bounds']!=previous['bounds'],(width,kind,i,'unchanged bounds')
            if kind!='drag':
                assert (current['zoom']-previous['zoom'])*d>0,(width,kind,i,current)
            assert current['wanted']==current['displayed']==current['cards'],(width,kind,i,current)
            assert current['markers']==current['wanted'],(width,kind,i,current)
            changes+=int(current['wanted']!=previous['displayed'])
            print(width,kind,i+1,current,flush=True)
        assert changes, (width,kind,'Never changed the results')
        print('PASS',width,kind,'10 gestures',changes,'result changes',flush=True)
    assert not errors,errors
    page.close()

with tempfile.TemporaryDirectory() as root,sync_playwright() as playwright:
    shutil.copytree('dist',root,dirs_exist_ok=True)
    with (Path(root)/'js/app.js').open('a') as f:
        f.write(probe)
    server=ThreadingHTTPServer(('127.0.0.1',4187),partial(Static,directory=root))
    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain('.cache/localhost.crt','.cache/localhost.key')
    server.socket=ctx.wrap_socket(server.socket,server_side=True)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser=playwright.chromium.launch(executable_path=os.environ['CHROMIUM_BIN'],
        args=['--ignore-certificate-errors-spki-list='+os.environ['PREVIEW_SPKI']])
    try:
        for width in (1360,390):
            check(browser,width)
    finally:
        browser.close()
        server.shutdown()
