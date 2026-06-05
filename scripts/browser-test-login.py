from playwright.sync_api import sync_playwright

CODE = "246810"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("response", lambda r: print("  net:", r.status, r.url) if "/api/auth/session" in r.url else None)

    page.goto("http://localhost:3000/login")
    page.wait_for_load_state("networkidle")
    page.screenshot(path="/tmp/login-before.png", full_page=True)

    # The page renders one numeric input that auto-submits at 6 digits.
    inp = page.locator("input[inputmode='numeric']")
    print("input found:", inp.count() == 1)
    inp.fill(CODE)

    # Success path: signInWithCustomToken -> session cookie -> router.replace('/home')
    try:
        page.wait_for_url("**/home", timeout=15000)
        print("RESULT: redirected to", page.url)
    except Exception:
        print("RESULT: still at", page.url)
        # Surface any inline error the page rendered
        body = page.inner_text("body")
        for line in body.splitlines():
            if line.strip():
                print("  page text:", line.strip()[:120])

    # Give AuthContext's session POST time to complete after the redirect.
    page.wait_for_timeout(4000)
    page.screenshot(path="/tmp/login-after.png", full_page=True)

    cookies = {c["name"] for c in page.context.cookies()}
    print("has __session cookie:", "__session" in cookies)
    if errors:
        print("console errors:", errors[:5])

    browser.close()
