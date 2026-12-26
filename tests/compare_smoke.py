"""Run after npm run build. Uses bundled data only, without contacting map or ad services."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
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
        expect(page.locator('.service-ui[data-profile=hannun] .hn-canvas #map')).to_have_count(1)
        expect(page.locator('.service-ui .hn-row').first).to_be_attached()
        expect(page.locator('.hn-hud [data-action=fit]')).to_be_visible()
        expect(page.locator('.hn-mobile-filter')).to_have_count(3)
        if width == 390:
            page.locator('.hn-toggle').click()
            page.locator('.hn-menu button').filter(has_text='검색 조건').click()
            expect(page.locator('.service-filters')).to_be_visible()
            page.locator('.service-filters>button').click()
            page.locator('.hn-float button').first.click()
            expect(page.locator('.service-ui')).to_have_attribute('data-sheet','split')
        page.locator('.hn-segment [data-mode=list]').click()
        expect(page.locator('.hn-care-summary')).to_be_visible()
        page.screenshot(path=f"review-{width}-list.png")
        page.locator('.hn-views [data-view=compact]').click()
        page.locator('.hn-row').first.click()
        expect(page.locator('.hn-detail[open] .hn-content [data-station-compare]').first).to_be_attached()
        rail=page.locator('.hn-detail[open] .hn-detail-actions')
        expect(rail).to_be_visible()
        expect(rail.get_by_role('button',name='공유',exact=True)).to_be_visible()
        expect(rail.get_by_role('button',name='담기',exact=True)).to_be_visible()
        page.locator('.hn-close').click()
        expect(page.locator('.hn-detail')).not_to_be_visible()
        for i in range(2):
            add.nth(i).click()
            expect(add.nth(i)).to_have_attribute("aria-pressed","true")
            tray=page.locator(".service-ui > .hn-compare-tray")
            dock=page.locator(".service-ui > .hn-compare-restore")
            expect(tray).to_be_visible()
            expect(tray).to_have_css("position","absolute")
            expect(tray.locator(".hn-compare-item")).to_have_count(i+1)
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
        page.locator(".hn-bottomnav button:last-child" if width==390 else ".service-bar button:nth-child(2)").click()
        expect(page.locator(".station-compare .hn-comparison-title")).to_have_count(2)
        page.locator(".hn-diff-bar button").click()
        expect(page.locator('.station-compare tr[data-diff="false"]:visible')).to_have_count(0)
        page.locator(".hn-comparison-remove").first.click()
        expect(page.locator(".station-compare .hn-comparison-title")).to_have_count(1)
        page.locator(".station-compare header button").click()
        page.locator('.hn-header button:visible,.hn-bottomnav button:visible').filter(has_text='관심 충전소').first.click()
        expect(page.locator('.hn-care-actions')).to_be_visible()
        expect(page.locator('.hn-order-handle').first).to_be_visible()
        page.screenshot(path=f"review-{width}-saved.png")
        page.reload()
        expect(page.locator(".station-views [data-open]")).to_have_text("비교함 1")
        expect(page.locator('.hn-views [data-view="compact"]')).to_have_attribute("aria-pressed","true")
        assert not errors, errors
        page.close()
        print("PASS", width,flush=True)
    browser.close()
server.shutdown()
