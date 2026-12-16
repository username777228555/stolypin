"""Exercise Back from an epoch's filtered list. Run with pnpm dev + python3 scripts/qa/period_back.py."""
import os
import re

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:5173/")


def center(locator):
    locator.evaluate("el => el.scrollIntoView({block: 'center'})")


def check(page):
    page.goto(BASE + "#/explore", wait_until="networkidle")
    page.locator(".tour .skip").click()
    epoch = page.locator(".pc.wide").filter(has_text="Начало XX века и революция")
    epoch.evaluate("el => Promise.all(el.getAnimations().map(a => a.finished))")
    center(epoch)
    epochs_y = page.evaluate("window.scrollY")
    epoch.click()

    people = page.get_by_role("tab", name=re.compile("Люди"))
    important = page.get_by_role("button", name="Главное", exact=True)
    center(people)
    people.click()
    important.click()
    row = page.get_by_role("button", name=re.compile("Сергей Витте"))
    center(row)
    list_y = page.evaluate("window.scrollY")
    row.click()
    page.wait_for_url("**/#/entity/p-vitte")
    # Chromium dispatches both popstate and hashchange. Back should create just one view.
    page.evaluate("""() => {
        window.views = 0;
        new MutationObserver(records => {
            for (const r of records) for (const node of r.addedNodes)
                if (node.matches?.('main.view')) window.views++;
        }).observe(document.querySelector('#app'), { childList: true });
    }""")
    page.locator("header").get_by_role("button", name="Назад", exact=True).click()
    expect(people).to_have_attribute("aria-selected", "true")
    expect(important).to_have_attribute("aria-pressed", "true")
    page.wait_for_function("y => Math.abs(window.scrollY - y) <= 1", arg=list_y)
    expect(row).to_be_in_viewport(ratio=0.9)
    assert page.evaluate("window.views") == 1, "Back remounted the same page twice"

    # No extra history entries for filters. Reopening the epoch starts fresh.
    page.go_back()
    page.wait_for_function("y => Math.abs(window.scrollY - y) <= 1", arg=epochs_y)
    expect(epoch).to_be_in_viewport()
    epoch.click()
    events = page.get_by_role("tab", name=re.compile("События"))
    expect(events).to_have_attribute("aria-selected", "true")
    expect(important).to_have_attribute("aria-pressed", "false")

    # A pinned tab must bring the first result into view instead of keeping a
    # position hundreds of rows down. Full captions should fit a small phone.
    page.set_viewport_size({"width": 320, "height": 700})
    center(page.locator("button.row:not(.compact)").nth(25))
    people.click()
    first = page.locator("button.row:not(.compact)").first
    expect(first).to_be_in_viewport(ratio=0.9)
    chip = important.bounding_box()
    assert first.bounding_box()["y"] >= chip["y"] + chip["height"]
    assert page.get_by_role("tab").evaluate_all("tabs => tabs.every(t => t.scrollWidth <= t.clientWidth + 1)")
    assert page.locator("nav.tabbar button").evaluate_all("""buttons => buttons.every(b =>
        Math.abs(b.getBoundingClientRect().width - buttons[0].getBoundingClientRect().width) <= 1
        && b.querySelector('span').getBoundingClientRect().width <= b.clientWidth + 1)""")


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--no-sandbox"], executable_path=os.environ.get("PW_CHROMIUM") or None)
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    check(page)
    assert not errors, errors
    print("OK: period tabs, filter, restored scroll, single Back, fresh visit, narrow screen")
    browser.close()
