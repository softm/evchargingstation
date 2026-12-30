"""Run after npm run build. Uses bundled data only, without contacting map or ad services."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
from datetime import datetime, timezone
import threading
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root / "dist")))
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"))
    for width in (1360, 390):
        page = browser.new_page(viewport={"width":width, "height":844}, service_workers="block")
        page.set_default_timeout(18000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page.goto(origin + "?demo=1")
        add = page.locator(".station-card [data-station-compare]")
        add.first.wait_for(state="attached")
        # At every scale, changing rank or selection must not move the geographic point.
        page.wait_for_selector('#ev-map-adapter-styles',state='attached')
        delta=page.evaluate('''async()=>{
          const {markerHtml}=await import('./js/map.js');
          const host=document.createElement('div');
          host.className='ev-map-host';host.style.cssText='width:300px;height:200px;position:fixed;left:0;top:0;pointer-events:none;visibility:hidden';
          document.body.append(host);
          let error=0;
          try {
            for(const scale of ['dot','pin','name','detail'])for(const variant of ['normal','rank','selected','both']){
              const ranked=variant==='rank'||variant==='both', selected=variant==='selected'||variant==='both';
              host.dataset.markerScale=scale;
              host.innerHTML=markerHtml({station:{name:'검증'},id:'demo',rank:ranked?1:null,topRank:ranked?1:null,selected,available:1,total:2,count:'12,500',tone:'available',label:'정보'});
              const pin=host.querySelector('.ev-map-pin'),box=host.firstElementChild.getBoundingClientRect();
              const face=pin.querySelector('.hn-rank-face');
              if(Boolean(face)!==ranked || pin.getAttribute('aria-pressed')!==String(selected))throw Error('rank and selection');
              if(ranked && !face.getAnimations().some(a=>a.animationName==='hn-rank-hop'))throw Error('missing hop');
              for (const t of [0,222,240,680]) {
                for(const a of host.getAnimations({subtree:true})){a.pause();a.currentTime=t}
                const r=pin.getBoundingClientRect(),dot=scale==='dot'&&variant==='normal';
                error=Math.max(error,Math.abs(r.x+r.width/2-(box.x+box.width/2)),Math.abs((dot?r.y+r.height/2:r.bottom+6)-box.bottom));
              }
            }
            return error;
          }finally{host.remove()}
        }''')
        assert delta<=1,delta
        print('marker anchor',width,delta,flush=True)
        expect(page.locator('.service-ui[data-profile=hannun] .hn-canvas #map')).to_have_count(1)
        expect(page.locator('.service-ui .hn-row').first).to_be_attached()
        expect(page.locator('.hn-hud [data-action=fit]')).to_be_visible()
        expect(page.locator('.hn-mobile-filter')).to_have_count(3)
        expect(page.locator('.service-controls .hn-result-tools')).to_have_count(0)
        if width > 1000:
            expect(page.locator('.hn-discovery-reset:visible,#reset:visible,.hn-reset-filters:visible')).to_have_count(1)
            expect(page.locator('.hn-tools .hn-discovery-share')).to_be_hidden()
            expect(page.locator('.hn-share [data-action=share]')).to_be_visible()
            expect(page.locator('.hn-views')).to_be_hidden()
            page.locator('.hn-share [data-action=share]').click()
            shared=page.locator('dialog[data-link-actions] input').input_value()
            assert 'lat=' in shared and 'lng=' in shared and 'z=' in shared
            page.locator('dialog[data-link-actions] header button').first.click()
        if width > 1000:
            heading = page.locator('.results-heading')
            info = page.locator('[data-hn-list-row=results] button')
            expect(heading).to_be_hidden()
            info.click()
            expect(heading).to_be_visible()
            expect(heading.locator('h2')).to_be_hidden()
            expect(heading.locator('#refreshButton')).to_be_visible()
            assert heading.evaluate('''node => {
                const title = node.querySelector('#scopeLabel').getBoundingClientRect()
                const tools = node.querySelector('.result-tools').getBoundingClientRect()
                return title.right <= tools.left && title.bottom > tools.top && title.top < tools.bottom
            }''')
            legend = page.locator('.ev-legends summary')
            expect(page.locator('.ev-legends .power-legend')).to_be_hidden()
            legend.click()
            expect(page.locator('.ev-legends .power-legend')).to_be_visible()
            expect(page.locator('.ev-legends .map-legend')).to_be_visible()
            legend.click()
            info.click()
            expect(heading).to_be_hidden()
        if width == 390:
            page.locator('.hn-filterrow [data-action=search]').click()
            sheet=page.locator('dialog.hn-discovery-dialog[open]')
            expect(sheet.locator('.hn-discovery-query')).to_be_focused()
            expect(sheet.locator('.hn-discovery-place')).to_be_visible()
            assert sheet.locator('.hn-discovery-region').bounding_box()['y'] < sheet.locator('.hn-discovery-query').bounding_box()['y']
            sheet.locator('strong button').first.click()
            page.locator('.hn-toggle').click()
            page.locator('.hn-menu button').filter(has_text='검색 조건').click()
            expect(page.locator('.service-filters')).to_be_visible()
            page.locator('.service-filters>button:last-child').filter(has_text='조회').click()
            page.locator('.hn-float button').first.click()
            expect(page.locator('.service-ui')).to_have_attribute('data-sheet','split')
        page.locator('.hn-segment [data-mode=list]').click()
        expect(page.locator('.hn-bottomnav button')).to_have_count(4)
        expect(page.locator('.hn-care-title').first).to_be_visible()
        if width==390:
            expect(page.locator('.hn-care-shortcuts button:visible')).to_have_count(3)
            expect(page.locator('.hn-tools .hn-discovery-select')).to_be_visible()
            expect(page.locator('.hn-care-shortcuts [aria-label^="정렬"]:visible')).to_have_count(0)
            page.locator('.hn-care-shortcuts button').nth(1).click()
            expect(page.locator('.service-filters')).to_be_visible()
            page.screenshot(path=f'review-{width}-filters.png')
            page.locator('.service-filters>button:last-child').filter(has_text='조회').click()
            expect(page.locator('.hn-bottomnav button[aria-label="필터"]')).to_be_hidden()
            page.locator('.hn-care-shortcuts button').first.click()
            expect(page.locator('#filterDialog')).to_be_visible()
            expect(page.locator('.service-filters')).to_be_hidden()
            page.locator('#draftConnector').select_option('combo')
            page.locator('#closeFilters').click()
            expect(page.locator('#connectorSelect')).to_have_value('')
            page.locator('.hn-care-shortcuts button').first.click()
            page.locator('#draftConnector').select_option('combo')
            page.locator('#viewFilterResults').click()
            expect(page.locator('#connectorSelect')).to_have_value('combo')
            page.locator('.hn-active-filters button[aria-label*="DC콤보"]:visible').first.click()
            expect(page.locator('#connectorSelect')).to_have_value('')
            page.locator('.hn-care-shortcuts button').first.click()
            page.keyboard.press('Escape')
            expect(page.locator('.hn-care-shortcuts')).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        expect(page.locator('.hn-care-summary')).to_be_visible()
        page.screenshot(path=f"review-{width}-list.png")
        page.locator('.hn-views [data-view=compact]').click()
        page.locator('.hn-row').first.click()
        expect(page.locator('.hn-detail[open] .hn-content [data-station-compare]').first).to_be_attached()
        pane=page.locator('.hn-detail[open] .hn-content')
        expect(pane).to_be_visible()
        page.screenshot(path=f"review-{width}-detail.png")
        expect(pane.locator('[data-action=detail-favorite]')).to_contain_text('즐겨찾기')
        expect(pane.locator('.detail-status-lead')).to_be_visible()
        for target in ('ev-fees','ev-units','ev-nearby'):
            pane.locator(f'[data-jump="{target}"]').click()
            expect(pane.locator('#'+target)).to_be_focused()
        rail=page.locator('.hn-detail[open] .hn-detail-actions')
        expect(rail).to_be_visible()
        expect(rail.get_by_role('button',name='공유',exact=True)).to_be_visible()
        expect(rail.get_by_role('button',name='담기',exact=True)).to_be_visible()
        page.locator('.hn-close').click()
        expect(page.locator('.hn-detail')).not_to_be_visible()
        # Overlap is valid. Neither removal may change the other membership.
        heart=page.locator('.station-card [data-service-action=favorite]').first
        tray=page.locator('.hn-care-tray')
        heart.click()
        expect(heart).to_have_attribute('aria-pressed','true')
        expect(add.first).to_have_attribute('aria-pressed','false')
        add.first.click()
        expect(tray).to_be_visible()
        tray.locator('.hn-compare-close').click()
        heart.click()
        expect(heart).to_have_attribute('aria-pressed','false')
        expect(add.first).to_have_attribute('aria-pressed','true')
        heart.click()
        add.first.click()
        expect(heart).to_have_attribute('aria-pressed','true')
        expect(add.first).to_have_attribute('aria-pressed','false')
        page.screenshot(path=f'review-{width}-favorite.png')
        heart.click()
        for i in range(2):
            add.nth(i).click()
            expect(add.nth(i)).to_have_attribute("aria-pressed","true")
            tray=page.locator(".service-ui > .hn-compare-tray")
            dock=page.locator(".service-ui > .hn-compare-restore")
            expect(tray).to_be_visible()
            expect(tray).to_have_css("position","absolute")
            if width==390:
                bar=page.locator('.hn-tools .hn-discovery-select').bounding_box()
                tray_box=tray.bounding_box()
                assert bar['y']+bar['height'] <= tray_box['y'], 'open compare tray covers result sort'
                assert tray_box['y']+tray_box['height'] <= page.locator('.hn-bottomnav').bounding_box()['y']+1
            expect(tray.locator(".hn-compare-item")).to_have_count(i+1)
            if width==390 and i==1:
                page.set_viewport_size({"width":740,"height":360})
                expect(tray).to_be_visible()
                side=tray.bounding_box()
                for selector in ['.hn-tools .hn-discovery-select','.hn-tools .hn-discovery-share']:
                    button=page.locator(selector)
                    expect(button).to_be_visible()
                    assert side['x']+side['width'] <= button.bounding_box()['x']+1, 'landscape compare overlaps '+selector
                page.set_viewport_size({"width":width,"height":844})
            expect(heart).to_have_attribute('aria-pressed','false')
            if i==1:
                page.screenshot(path=f"review-{width}-tray.png")
                tray.locator('.hn-compare-route').click()
                expect(page.locator('.hn-visit-dialog')).to_be_visible()
                page.keyboard.press('Escape')
                tray.locator('.hn-compare-report').click()
                expect(page.locator('.hn-report')).to_be_visible()
                page.keyboard.press('Escape')
            tray.locator(".hn-compare-close").click()
            expect(dock).to_be_visible()
            if width==390 and i==1:
                page.set_viewport_size({"width":740,"height":360})
                expect(dock).to_be_visible()
                side=dock.bounding_box()
                for selector in ['.hn-tools .hn-discovery-select','.hn-tools .hn-discovery-share']:
                    button=page.locator(selector)
                    expect(button).to_be_visible()
                    assert side['x']+side['width'] <= button.bounding_box()['x']+1, 'landscape compare overlaps '+selector
                page.set_viewport_size({"width":width,"height":844})
        page.locator(".hn-segment [data-mode=map]").click()
        expect(dock).to_be_visible()
        if width == 390:
            assert dock.bounding_box()["x"] > width / 2
        page.locator(".hn-segment [data-mode=list]").click()
        dock.click()
        tray.locator(".hn-compare-open").click()
        expect(page.locator(".station-compare")).to_be_visible()
        page.locator(".station-compare header button").click()
        page.locator('.hn-row').first.click()
        expect(tray).to_be_hidden()
        if width == 1360: expect(dock).to_be_visible()
        page.locator('.hn-close').click()
        nav=page.locator('.hn-header .service-bar button:visible,.hn-bottomnav button:visible')
        fav=nav.filter(has_text='즐겨찾기')
        cmp=nav.filter(has_text='비교함')
        fav.click()
        tabs=page.locator('.hn-care-tabs button')
        expect(tabs).to_have_text(['즐겨찾기 0','비교함 2'])
        expect(tabs.first).to_have_attribute('aria-pressed','true')
        cmp.click()
        expect(tabs.last).to_have_attribute('aria-pressed','true')
        expect(page.locator('.station-card')).to_have_count(2)
        page.locator('.hn-care-actions button').filter(has_text='비교하기').click()
        expect(page.locator(".station-compare .hn-comparison-title")).to_have_count(2)
        page.locator(".hn-diff-bar button").click()
        expect(page.locator('.station-compare tr[data-diff="false"]:visible')).to_have_count(0)
        page.locator(".hn-comparison-remove").first.click()
        expect(page.locator(".station-compare .hn-comparison-title")).to_have_count(2)
        restore=page.locator('.station-compare [data-removed] .hn-comparison-remove')
        expect(restore).to_contain_text('다시 담기')
        restore.click()
        expect(restore).to_have_count(0)
        page.locator(".hn-comparison-remove").first.click()
        page.locator(".station-compare header button").click()
        page.locator('.hn-care-actions button').filter(has_text='비교하기').click()
        expect(page.locator(".station-compare .hn-comparison-title")).to_have_count(1)
        page.locator(".station-compare header button").click()
        heart.click()
        fav.click()
        expect(tabs.first).to_have_attribute('aria-pressed','true')
        expect(heart).to_have_attribute('aria-pressed','true')
        cmp.click()
        expect(tabs.last).to_have_attribute('aria-pressed','true')
        fav.click()
        expect(page.locator('.hn-care-actions')).to_be_visible()
        expect(page.locator('.hn-order-handle').first).to_be_visible()
        page.locator('.hn-views [data-view=cards]').click()
        expect(page.locator('.hn-saved-body:visible .hn-saved-cell')).to_have_count(4)
        page.screenshot(path=f"review-{width}-favorite-card.png")
        cmp.click()
        expect(page.locator('.hn-saved-body:visible .hn-saved-cell')).to_have_count(4)
        page.screenshot(path=f"review-{width}-comparison-card.png")
        page.locator('.hn-views [data-view=compact]').click()
        fav.click()
        page.screenshot(path=f"review-{width}-saved.png")
        page.reload()
        expect(page.locator(".station-views [data-open]")).to_have_text("비교함 1")
        expect(page.locator('.hn-views [data-view="compact"]')).to_have_attribute("aria-pressed","true")
        assert not errors, errors
        # Delayed snapshot must not eliminate candidates for the direct check.
        old = "2020-01-01T00:00:00Z"
        data = dict(schemaVersion=1, mode="snapshot", statusCoverageAt=old)
        station = dict(id="TEST001", name="테스트 충전소", regionCode="11", lat=37.566, lng=126.978,
                       chargers=[dict(id="01",type="04",status="3",outputKw=100,observedAt=old)])
        page.route("**/data/manifest.json*", lambda r: r.fulfill(json=dict(data,totalStations=1,
                   regions=[dict(code="11",name="서울",path="fixture.json",stationCount=1)])))
        page.route("**/data/fixture.json*",lambda r:r.fulfill(json=dict(data,regionCode="11",complete=True,stations=[station])))
        def status(route):
            at=datetime.now(timezone.utc).isoformat()
            route.fulfill(headers={"Access-Control-Allow-Origin":origin.rstrip("/")},json=dict(
                schemaVersion=1,kind="station-status",stationId="TEST001",regionCode="11",
                observedAt=at,complete=True,chargers=[dict(id="01",status="2",observedAt=at)]))
        page.route("**/api/status?*",status)
        page.goto(origin+"?region=11&available=1&connector=combo")
        expect(page.locator("#resultCount")).to_have_text("1",timeout=10000)
        expect(page.locator("#mapSummary")).to_contain_text("충전 대기 1기")
        expect(page.locator(".station-card[data-station-id=TEST001]")).to_have_count(1)
        assert not errors, errors
        page.close()
        print("PASS", width,flush=True)
    # Regression fixture only. A detail refresh promotes the tenth row to available.
    for width,entry in [(390,""),(1440,""),(320,"new/"),(390,"new/"),(740,"new/"),(1360,"new/")]:
        page=browser.new_page(viewport={"width":width,"height":844},service_workers="block")
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        region=dict(code="11",name="서울특별시",path="fixture.json",stationCount=60)
        rows=[dict(station,id="CV002057" if i==9 else f"FIX{i:03}",name=f"회귀 시험 {i:03}") for i in range(60)]
        page.route("**/data/manifest.json*", lambda r:r.fulfill(json=dict(data,totalStations=60,regions=[region])))
        page.route("**/data/fixture.json*",lambda r:r.fulfill(json=dict(data,regionCode="11",complete=True,stations=rows)))
        replies=[]
        def detail_status(route):
            now=datetime.now(timezone.utc).isoformat()
            replies.append(route.request.url)
            route.fulfill(headers={"Access-Control-Allow-Origin":origin.rstrip("/")},json=dict(
                schemaVersion=1,kind="station-status",stationId="CV002057",regionCode="11",
                observedAt=now,complete=True,chargers=[dict(id="01",status="2",observedAt=now)]))
        page.route("**/api/status?*",detail_status)
        page.goto(origin+entry+"?region=11")
        cards=page.locator(".station-card")
        expect(cards).to_have_count(60)
        page.locator('.hn-segment [data-mode=list]').click()
        target=page.locator('[data-station-id="CV002057"].station-card')
        # Let the list-mode layout finish restoring its initial scroll. Only
        # prepare the baseline here. Never reposition after opening the detail.
        page.evaluate("document.fonts.ready")
        for _ in range(3):
            target.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
            page.wait_for_timeout(450)
            if target.evaluate("e=>e.closest('.hn-list').scrollTop > 0"):
                break
        def measurement():
            # A refresh can briefly park the list before the workspace puts it back.
            expect(page.locator('.hn-list .station-card')).to_have_count(60)
            return cards.evaluate_all("""rows=>[rows.map(r=>r.dataset.stationId),
                rows[9].closest('.hn-list').scrollTop,rows[9].getBoundingClientRect().top]""")
        before=measurement()
        assert before[0][9]=="CV002057" and before[1]>0
        target.locator('.he-open' if entry else '.hn-row').click()
        expect(page.locator('.hn-detail[open]')).to_be_visible()
        if entry:
            expect(target.locator('.he-value').first).to_have_text('1기')
            expect(page.locator('.he-identity .he-value').first).to_have_text('1기')
        else:
            expect(target.locator('.availability')).to_contain_text('대기')
        assert any("CV002057" in url for url in replies)
        page.locator('.he-stage .he-close' if entry else '.hn-detail .hn-close').click()
        expect(page.locator('.hn-detail')).to_be_hidden()
        page.wait_for_timeout(450)
        after=measurement()
        assert before[0]==after[0] and abs(before[1]-after[1])<=1 and abs(before[2]-after[2])<=1,(before,after)
        expect(target.locator('.he-open' if entry else '.hn-row')).to_be_focused()
        # A second render starts while the first has temporarily detached the list.
        for queued in [False,True]:
            page.evaluate("""queued=>{
              const list=document.getElementById('listContent');
              const draw=()=>list.dispatchEvent(new Event('comparisonchange'));
              draw();if(queued)queueMicrotask(draw);else draw();
            }""",queued)
            expect(target.locator('.he-open' if entry else '.hn-row')).to_be_focused()
            page.wait_for_timeout(180)
            after=measurement()
            assert before[0]==after[0] and abs(before[1]-after[1])<=1 and abs(before[2]-after[2])<=2,(before,after)
        page.close()
        print("PASS detail status and list return",entry,width,flush=True)
    # Verify the sheet transition with preview slots only. No ad SDK or live data.
    for width,expected in [(390,3),(320,0)]:
        sheet=browser.new_page(viewport={"width":width,"height":844},service_workers="block")
        sheet.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        region=dict(code="11",name="서울특별시",path="fixture.json",stationCount=60)
        rows=[dict(station,id=f"FIX{i:03}",name=f"서울 {i:03}") for i in range(60)]
        sheet.route("**/data/manifest.json*", lambda r:r.fulfill(json=dict(data,totalStations=60,regions=[region])))
        sheet.route("**/data/fixture.json*",lambda r:r.fulfill(json=dict(data,regionCode="11",complete=True,stations=rows)))
        sheet.goto(origin+"?region=11&sort=name&ad-preview=1")
        expect(sheet.locator("#welcomeAdDialog")).to_be_visible()
        sheet.keyboard.press("Escape")
        sheet.locator('.hn-float button:first-child').click()
        expect(sheet.locator(".service-ui")).to_have_attribute("data-sheet","split")
        sheet.locator(".hn-grip").press("End")
        expect(sheet.locator(".service-ui")).to_have_attribute("data-sheet","list")
        expect(sheet.locator(".station-card")).to_have_count(60)
        expect(sheet.locator(".adfit-banner[data-after-station]")).to_have_count(3)
        expect(sheet.locator(".adfit-banner[data-after-station]:visible")).to_have_count(expected)
        assert sheet.locator(".adfit-creative iframe").count()==0
        sheet.close()
        print("PASS sheet layout",width,flush=True)
    # The native shell puts its ad below the WebView. A browser still needs the OS inset.
    for width, native in ((384, False), (320, True), (384, True), (412, True)):
        ua = "Mozilla/5.0 (Linux; Android 15; wv)" + (" EVChargingStationAndroid/1 AdMobNative/1" if native else "")
        mobile = browser.new_page(viewport={"width":width, "height":750}, user_agent=ua, service_workers="block")
        mobile.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        cdp = mobile.context.new_cdp_session(mobile)
        cdp.send("Emulation.setSafeAreaInsetsOverride", {"insets":{"bottom":48}})
        mobile.goto(origin + "?demo=1" + ("&ad-preview=1" if native else ""))
        nav = mobile.locator(".hn-bottomnav")
        expect(nav).to_be_visible()
        expect(nav).to_have_css("padding-bottom", "4px" if native else "48px")
        expect(mobile.locator("#bottomAd")).to_be_hidden()
        assert nav.evaluate('n => Math.abs(n.getBoundingClientRect().bottom - innerHeight) < 1')
        mobile.locator('.hn-segment [data-mode=list]').click()
        mobile.locator('.hn-row').first.click()
        pane = mobile.locator('.hn-detail[open] .hn-content')
        expect(pane.locator('.detail-status-grid')).to_be_visible()
        assert pane.evaluate("""p => {
            const box = s => p.querySelector(s).getBoundingClientRect();
            const copy = box('[data-action=copy-address]');
            const counts = [...p.querySelectorAll('.detail-status strong')].map(n=>n.getBoundingClientRect());
            return copy.height >= 44 &&
                copy.bottom + 4 <= box('.detail-actions').top &&
                counts.length === 4 && counts[0].top === counts[1].top && counts[2].top === counts[3].top;
        }""")
        mobile.screenshot(path=f"review-{width}-{'native' if native else 'web'}-station.png")
        mobile.close()
        print("PASS station layout",width,native,flush=True)
    browser.close()
server.shutdown()
