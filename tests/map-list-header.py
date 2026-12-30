"""EV demo only. No external data collection, SDK calls or ads."""
import shutil, json, hashlib
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]/'public'
lock=json.loads((root/'js/map-discovery.lock.json').read_text())['mapListHeader']
assert lock['version']=='0.4.66' and len(lock['commit'])==40
for name,digest in lock['files'].items():
    assert hashlib.sha256((root/'js'/name).read_bytes()).hexdigest()==digest

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def check(browser,url,w,h):
    page=browser.new_page(viewport=dict(width=w,height=h),service_workers='block',locale='ko-KR')
    page.set_default_timeout(3300)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
    # External SDK requests are blocked in this fixture. Supply only the
    # viewport adapter, preserving the real EV filtering and rendering.
    if w>1000:
        def fixed_bounds(route):
            source=(root/'js/map.js').read_text().replace('export async function createMap(', 'async function unusedMap(')
            route.fulfill(content_type='text/javascript',body=source+"""
export async function createMap(){
    return {getCenter:()=>({lat:37.5658,lng:126.979}),getZoom:()=>12,
      getBounds:()=>window.testBounds||({south:37.3,north:37.8,west:126.6,east:127.4}),
      setStations:rows=>window.testPins=rows.map(x=>x.id),resize(){},setCenter(){},focus(){}}
}
""")
        page.route(url+'js/map.js',fixed_bounds)
    page.goto(url+'?demo=1',wait_until='domcontentloaded')
    loc=page.locator
    views=loc('.hn-tools .hn-views')
    rows=loc('[data-hn-list-row]')
    expect(loc('#resultCount')).to_have_text('8')
    expect(views).to_be_hidden()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    expect(loc('.hn-segment [data-mode=list]')).to_be_visible()
    if w>1000:
        expect(rows).to_have_count(3)
        assert rows.evaluate_all('(els)=>els.map(e=>e.dataset.hnListRow)')==['search','results','switches']
        assert rows.evaluate_all("""els=>els.every((e,i)=>{
            const r=e.getBoundingClientRect()
            return r.width>0 && e.scrollWidth<=e.clientWidth+1 && (!i||els[i-1].getBoundingClientRect().bottom<=r.top)
        })""")
        expect(loc('.hn-search [type=submit]')).to_have_text('조회')
        expect(loc('.service-bar .hn-filter-count')).to_have_count(0)
        expect(loc('.hn-share [data-action=share]')).to_be_visible()
        expect(loc('#connectorSelect')).to_be_hidden()
        expect(loc('.hn-search [data-hn-list-filter]')).to_be_visible()
        expect(loc('[data-hn-list-row=results] strong')).to_have_text('검색 결과 8곳')
        loc('[data-hn-list-row=results] select').select_option('name')
        expect(loc('#sortSelect')).to_have_value('name')
        loc('#availableToggle').click()
        expect(loc('[data-hn-list-row=results] strong')).to_have_text('검색 결과 5곳')
        loc('#unrestrictedToggle').click()
        expect(loc('[data-hn-list-row=results] strong')).to_have_text('검색 결과 4곳')
        trigger=loc('[data-hn-list-filter]')
        expect(trigger.locator('.hn-filter-count')).to_have_text('2')
        trigger.click()
        expect(loc('#draftPublic')).to_be_checked()
        expect(loc('#draftAvailable')).to_be_checked()
        loc('#resetFilters').click()
        loc('#closeFilters').click()
        expect(loc('#resultCount')).to_have_text('4')
        trigger.click()
        loc('#resetFilters').click()
        loc('#draftConnector').select_option('ac')
        loc('#viewFilterResults').click()
        expect(loc('#connectorSelect')).to_have_value('ac')
        expect(loc('#availableToggle')).to_have_attribute('aria-pressed','false')
        expect(loc('#unrestrictedToggle')).to_have_attribute('aria-pressed','false')
        trigger.click()
        loc('#resetFilters').click()
        loc('#viewFilterResults').click()
        expect(loc('#resultCount')).to_have_text('8')
        loc('[data-hn-list-row=results] button').click()
        expect(loc('#refreshButton')).to_be_visible()
        expect(loc('.ev-legends')).to_be_visible()
        loc('[data-hn-list-row=results] button').click()
        loc('#searchInput').fill('시청')
        loc('.hn-search [type=submit]').click()
        expect(loc('[data-hn-list-row=results] strong')).to_have_text('검색 결과 1곳')
        reset=loc('.hn-active-filters > .hn-reset-filters:first-child')
        expect(reset).to_have_text('↻ 조건 초기화')
        expect(loc('.hn-discovery-reset')).to_be_hidden()
        reset.click()
        expect(loc('#searchInput')).to_have_value('')
        expect(loc('.hn-discovery-reset')).to_be_visible()
        expect(loc('#resultCount')).to_have_text('8')
        page.evaluate('window.testBounds={south:37.566,north:37.567,west:126.977,east:126.979}')
        loc('.hn-discovery-region select').first.select_option('auto')
        expect(loc('#resultCount')).to_have_text('1')
        assert page.evaluate('window.testPins')==['DEMO001']
        area=page.get_by_role('button',name='지도 영역 조건 해제')
        expect(area).to_be_visible()
        expect(reset).to_be_visible()
        expect(loc('.hn-discovery-reset')).to_be_hidden()
        loc('#unrestrictedToggle').click()
        expect(loc('#resultCount')).to_have_text('1')
        area.click()
        expect(loc('#resultCount')).to_have_text('6')
        assert len(page.evaluate('window.testPins'))==6
        expect(loc('#regionSelect')).to_have_value('all')
        expect(loc('#unrestrictedToggle')).to_have_attribute('aria-pressed','true')
        expect(area).to_have_count(0)
        expect(reset).to_be_visible()
        loc('.hn-discovery-region select').first.select_option('auto')
        expect(area).to_be_visible()
        reset.click()
        expect(loc('#regionSelect')).to_have_value('all')
        expect(loc('#unrestrictedToggle')).to_have_attribute('aria-pressed','false')
        expect(loc('.hn-active-filters')).to_be_hidden()
        expect(loc('#resultCount')).to_have_text('8')
        assert len(page.evaluate('window.testPins'))==8
        expect(loc('.hn-discovery-reset')).to_be_visible()
        expect(loc('#resultCount')).to_have_text('8')
    else:
        expect(rows).to_have_count(0)
        loc('.hn-filterrow [data-action=filter]').click()
        expect(loc('#filterDialog')).to_be_visible()
        loc('#closeFilters').click()
        loc('.hn-float [aria-label="목록 열기"]').click()
        expect(views).to_be_hidden()
    loc('.hn-segment [data-mode=list]').click()
    expect(views).to_be_visible()
    expect(rows).to_have_count(0)
    views.get_by_role('button',name='간단형').click()
    loc('.hn-segment [data-mode=map]').click()
    expect(views).to_be_hidden()
    page.set_viewport_size(dict(width=390,height=844))
    expect(rows).to_have_count(0)
    page.set_viewport_size(dict(width=1360,height=820))
    expect(rows).to_have_count(3)
    expect(loc('[data-hn-list-filter]')).to_have_count(1)
    loc('.hn-segment [data-mode=list]').click()
    expect(views.get_by_role('button',name='간단형')).to_have_attribute('aria-pressed','true')
    assert not errors,errors
    page.close()
    print('PASS',w,h,flush=True)

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root))) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    for width,height in [(1440,900),(1001,700),(1360,550),(390,844),(320,568),(740,360)]:
        check(browser,f'http://127.0.0.1:{server.server_port}/',width,height)
    browser.close()
    server.shutdown()
