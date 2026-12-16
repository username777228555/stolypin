"""Check search history and accessibility. Run pnpm dev, then python3 scripts/qa/search_back.py."""
import os
import re
from urllib.parse import quote

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:5173/")
QUERY = "Витте"


def check(page):
    page.goto(BASE + "#/", wait_until="networkidle")
    page.locator(".tour .skip").click()
    start = page.get_by_role("button", name="Поиск", exact=True).first
    start.click()

    field = page.locator("main input").first
    before = page.evaluate("history.length")
    expect(field).to_be_focused()
    field.fill(QUERY)
    result = page.get_by_role("button", name=re.compile("Сергей Витте"))
    result.evaluate("row => row.scrollIntoView({block: 'center'})")
    saved_scroll = page.evaluate("window.scrollY")
    assert saved_scroll > 300
    assert page.evaluate("history.length") == before
    assert page.evaluate("location.hash") == "#/search"

    result.tap()
    page.wait_for_url("**/#/entity/p-vitte")
    page.get_by_role("button", name="Назад", exact=True).first.tap()
    expect(field).to_have_value(QUERY)
    expect(result).to_be_focused()
    page.wait_for_function("y => Math.abs(window.scrollY - y) <= 1", arg=saved_scroll)
    expect(result).to_be_in_viewport(ratio=0.9)
    expect(page.get_by_role("searchbox", name="Поисковый запрос")).to_be_in_viewport()

    # Enter from the field moves to, but does not open, the first result.
    field.press("Enter")
    lesson = page.locator("a[data-search-result]").first
    expect(lesson).to_be_focused()
    expect(lesson).to_be_in_viewport(ratio=0.9)
    assert page.evaluate("location.hash") == "#/search"
    lesson.press("Enter")
    page.wait_for_url("**/#/lesson/**")
    page.go_back()
    expect(field).to_have_value(QUERY)
    expect(lesson).to_be_focused()

    # Clear restores typing focus and hides results; a new visit is blank.
    page.get_by_role("button", name="Очистить запрос", exact=True).tap()
    expect(field).to_have_value("")
    expect(field).to_be_focused()
    expect(page.get_by_role("button", name=QUERY, exact=True)).to_be_visible()
    field.fill("В")
    expect(page.get_by_role("status").filter(has_text="Введите ещё один символ.")).to_be_visible()
    page.get_by_role("button", name="Очистить запрос", exact=True).tap()
    page.get_by_role("button", name=QUERY, exact=True).tap()
    expect(field).to_have_value(QUERY)
    page.get_by_role("button", name="Назад", exact=True).first.tap()
    page.wait_for_url("**/#/")
    start.click()
    expect(field).to_have_value("")

    # Direct links prefill the field without opening a keyboard.
    page.goto(BASE + "#/search?q=" + quote(QUERY), wait_until="networkidle")
    expect(field).to_have_value(QUERY)
    expect(result).to_be_attached()
    expect(field).not_to_be_focused()


with sync_playwright() as pw:
    with pw.chromium.launch(args=["--no-sandbox"], executable_path=os.environ.get("PW_CHROMIUM") or None) as browser:
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        check(page)
        assert not errors, errors
    print("OK: search query, scroll, result focus, Enter, clear, fresh visit, direct link")
