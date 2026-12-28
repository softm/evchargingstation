"""Use the live Naver SDK on the authorized loopback preview and the fixed demo stations.
No account, location, ads, upstream charging API or production changes are needed.
"""
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import os, re, tempfile, threading, shutil, ssl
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

def check_group_poll(browser,width):
    """Real Naver tiles, recorded state from two releases, no provider calls.
    ST601273, from the 20261227T183405 and 20261227T193938 Pages artifacts.
    The browser's normal 60 s timer runs. Only the archival wall clock is set.
    """
    from datetime import datetime
    from time import monotonic
    from playwright.sync_api import expect
    page=browser.new_page(viewport={'width':width,'height':844},locale='ko-KR',
                          service_workers='block',has_touch=width==390)
    first='2026-12-27T18:33:24Z'
    second='2026-12-27T19:39:00Z'
    def clock(at):
        page.clock.set_fixed_time(datetime.fromisoformat(at.replace('Z','+00:00')))
    clock(first)
    def chargers(latest):
        observed='2026-12-27T19:38:58Z' if latest else '2026-12-27T18:33:16Z'
        return [dict(id='01',status='2',statusChangedAt='2026-12-27T11:48:28Z',observedAt=observed),
                dict(id='02',status='2' if latest else '3',observedAt=observed,
                     statusChangedAt='2026-12-27T18:36:01Z' if latest else '2026-12-27T17:35:59Z')]
    station=dict(id='ST601273',regionCode='11',lat=37.5696913,lng=126.9803037,name='SK서린빌딩',
                 chargers=chargers(False))
    data=dict(schemaVersion=1,mode='snapshot',statusCoverageAt=first,inventoryUpdatedAt=first)
    calls=[]
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:120]))
    def route(r):
        u=urlparse(r.request.url)
        if u.hostname=='localhost':
            if u.path=='/data/manifest.json':
                return r.fulfill(json=dict(data,totalStations=1,regions=[
                    dict(code='11',name='서울',path='fixture.json',stationCount=1)]))
            if u.path=='/data/fixture.json':
                return r.fulfill(json=dict(data,regionCode='11',complete=True,stations=[station]))
            return r.continue_()
        if u.path=='/api/status/batch' and u.query=='ids=ST601273':
            latest=bool(calls)
            calls.append(monotonic())
            return r.fulfill(headers={'Access-Control-Allow-Origin':'https://localhost:4187'},
                json=dict(schemaVersion=1,kind='group-status',seq=0,
                    generation='20261227T193938-5a11040c5e' if latest else '20261227T183405-c2ef857563',
                    statusCoverageAt=second if latest else first,stations=[
                        dict(stationId=station['id'],regionCode='11',chargers=chargers(latest))]))
        if (u.hostname or '').endswith(('.naver.com','.naver.net','.pstatic.net','.navercloud.com')):
            return r.continue_()
        return r.abort()
    page.route('**/*',route)
    with page.expect_response(lambda r:'/api/status/batch?' in r.url,timeout=40000) as initial:
        page.goto('https://localhost:4187/?status-preview=1&lat=37.5696913&lng=126.9803037&z=15',wait_until='domcontentloaded')
    assert initial.value.status==200 and initial.value.json()['statusCoverageAt']==first
    pin=page.locator('#map[data-map-provider=naver] .ev-map-pin[data-station-id=ST601273]')
    card=page.locator('.station-card[data-station-id=ST601273] .availability')
    expect(pin).to_have_attribute('aria-label',re.compile('1기 충전 대기'),timeout=30000)
    expect(card).to_contain_text('1기 충전 대기')
    page.wait_for_function('()=>document.querySelectorAll("#map img").length>0')
    expect(page.locator('#availableToggle')).to_be_attached()
    clock(second)
    expect(pin).to_have_attribute('aria-label',re.compile('2기 충전 대기'),timeout=78000)
    expect(card).to_contain_text('2기 충전 대기')
    expect(page.locator('#mapSummary')).to_contain_text('충전 대기 2기')
    expect(page.locator('#freshnessLine')).to_contain_text('1곳 변경분')
    page.locator('.hn-segment [data-mode=list]').click()
    expect(card).to_be_visible()
    expect(card).to_contain_text('2기 충전 대기')
    assert len(calls)==2 and 45< calls[1]-calls[0] <75,(width,calls)
    assert not errors,errors
    print('PASS recorded group poll',width,'ST601273 1->2 map/card/list seconds',round(calls[1]-calls[0],2),flush=True)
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
            check_group_poll(browser,width)
    finally:
        browser.close()
        server.shutdown()
