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
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page.goto(origin + "?demo=1")
        add = page.locator(".station-card [data-station-compare]")
        add.first.wait_for(state="attached")
        if width == 390:
            page.locator(".station-quick-compare").click()
            page.locator(".station-compare header button").click()
            page.locator(".map-focus-dock [data-focus-action=list]").click()
        page.locator('.station-views [data-density="simple"]').click()
        for i in range(2):
            add.nth(i).click()
            expect(add.nth(i)).to_have_attribute("aria-pressed","true")
            if page.locator(".hn-compare-close").is_visible():
                page.locator(".hn-compare-close").click()
        page.locator(".station-views [data-open]").click()
        expect(page.locator(".station-compare .hn-comparison-title")).to_have_count(2)
        page.locator(".hn-diff-bar button").click()
        expect(page.locator('.station-compare tr[data-diff="false"]:visible')).to_have_count(0)
        page.locator(".hn-comparison-remove").first.click()
        expect(page.locator(".station-compare .hn-comparison-title")).to_have_count(1)
        page.locator(".station-compare header button").click()
        page.reload()
        expect(page.locator(".station-views [data-open]")).to_have_text("비교함 1")
        expect(page.locator('.station-views [data-density="simple"]')).to_have_attribute("aria-pressed","true")
        page.close()
        print("PASS", width,flush=True)
    browser.close()
server.shutdown()
