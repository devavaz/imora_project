from playwright.sync_api import sync_playwright

CODE = "135790"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()
    page.goto("http://localhost:3000/")
    page.wait_for_load_state("networkidle")

    # Open sign-in modal, then the Telegram step.
    page.get_by_role("button", name="Sign in").first.click()
    page.wait_for_timeout(400)
    page.get_by_role("button", name="Telegram").click()
    page.wait_for_timeout(500)

    print("shows 'Continue with Telegram':", page.get_by_text("Continue with Telegram").is_visible())
    print("shows bot button:", page.get_by_role("link", name="Open @imorauzbot").is_visible())
    page.screenshot(path="/tmp/modal-telegram.png", full_page=False)

    # Fill the 6 segmented digit boxes; the 6th triggers auto-submit.
    for i, d in enumerate(CODE):
        page.get_by_label(f"Digit {i+1}").fill(d)

    try:
        page.wait_for_url("**/home", timeout=15000)
        print("RESULT: logged in, routed to", page.url)
    except Exception:
        print("RESULT: still at", page.url)
        print("  err:", page.inner_text("body")[:200])

    browser.close()
