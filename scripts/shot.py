from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    pg = b.new_page(viewport={"width": 1280, "height": 800})
    pg.goto("http://localhost:3009/")
    pg.wait_for_load_state("networkidle")
    pg.screenshot(path="/tmp/ielts-home.png", full_page=True)
    b.close()
print("done")
