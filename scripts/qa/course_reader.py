"""
Browser regression for the learning flow: Home → reader → Course, outline focus, and re-entry.
Run a Vite dev server, then python3 scripts/qa/course_reader.py. BASE defaults to localhost:5173.
PW_CHROMIUM can override Playwright Chromium; QA_CAPTURE_DIR is optional. Fixtures exist only in
the disposable browser context. Insets are simulated CSS values, not an Android device test.
"""
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:5173/").rstrip("/") + "/"
CAPTURES = os.environ.get("QA_CAPTURE_DIR")


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("PW_CHROMIUM") or None,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        )
        context = browser.new_context(
            viewport={"width": 320, "height": 640}, is_mobile=True, has_touch=True, locale="ru-RU",
        )
        site = urlsplit(BASE)
        page = context.new_page()
        page.route("**/*", lambda route: route.continue_()
                   if urlsplit(route.request.url).netloc == site.netloc else route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def tap(locator):
            locator.evaluate("(el) => el.scrollIntoView({block:'center', behavior:'instant'})")
            locator.click()

        def move(path, ready):
            page.evaluate("path => learning.navigate(path)", path)
            page.wait_for_function("path => location.hash === '#' + path", arg=path)
            page.locator(ready).first.wait_for()
            page.evaluate("document.fonts.ready")

        def capture(name):
            if CAPTURES:
                directory = Path(CAPTURES)
                directory.mkdir(exist_ok=True, parents=True)
                page.screenshot(path=str(directory / f"{name}.png"), animations="disabled")

        def heading_near_toolbar(index):
            page.wait_for_function("""index => {
                const h = document.querySelector('#sec-' + index + ' h2');
                const toolbar = document.querySelector('.reader-toolbar');
                if (!h || !toolbar) return false;
                const gap = h.getBoundingClientRect().top - toolbar.getBoundingClientRect().bottom;
                return gap >= 4 && gap <= 26;
            }""", arg=index, timeout=8000)

        page.goto(BASE + "#/", wait_until="domcontentloaded", timeout=120000)
        page.locator(".tour .skip").click(timeout=60000)
        page.locator(".hero[aria-busy=false] .btn").first.wait_for()
        ids = page.evaluate("""async () => {
            const { settings } = await import('/src/core/settings.svelte.ts');
            const { router, navigate } = await import('/src/core/router.svelte.ts');
            const { kb } = await import('/src/core/content/kb.svelte.ts');
            const { db } = await import('/src/core/db.ts');
            Object.assign(settings, { uiScale:1.2, reducedMotion:true, checkUpdates:false, remindAsked:true });
            localStorage.setItem('stolypin-lesson-scale','4');
            document.documentElement.style.setProperty('--safe-area-inset-top','32px');
            document.documentElement.style.setProperty('--safe-area-inset-bottom','24px');
            const starter = kb.lessons[0];
            const { lessonTrack } = await import('/src/modules/course/tracks.ts');
            const culture = kb.lessons.find(l => lessonTrack(l) === 'culture' && l.sections.length >= 4);
            window.learning={ router, navigate, db, culture, starter, settings };
            return { first:starter.id, culture:culture.id, period:culture.period,
                     title:culture.title, fourth:culture.sections[3].title };
        }""")
        page.locator(".hero .btn").first.click()
        page.locator(".lesson .body").wait_for()
        begin = page.get_by_role("button", name="К первому разделу", exact=True)
        b = begin.bounding_box()
        assert b["y"] + b["height"] <= 544 and b["height"] >= 44, b
        capture("first-lesson")
        tap(begin)
        heading_near_toolbar(0)
        assert page.locator("#sec-0 h2").evaluate("(el) => document.activeElement === el")
        page.locator(".reader-toolbar").get_by_role("button", name="Назад", exact=True).click()
        page.locator(".hero[aria-busy=false] .btn").first.wait_for()
        assert page.url.endswith("#/") and page.locator(".hero .btn").first.inner_text() == "Продолжить"

        course = "/course?period=" + ids["period"]
        move(course, ".group-head")
        filter_button = page.get_by_role("button", name=re.compile("^Не пройдены"))
        tap(filter_button)
        items = page.locator(".group .item, .group .b-item")
        items.first.focus()
        page.keyboard.press("Enter")
        page.locator(".lesson .body").wait_for()
        page.locator(".reader-toolbar").get_by_role("button", name="Назад", exact=True).click()
        page.locator(".group-head").first.wait_for()
        assert page.url.endswith("#" + course) and filter_button.get_attribute("aria-pressed") == "true"
        page.wait_for_function("document.activeElement?.matches('.group .item, .group .b-item')")
        assert items.first.evaluate("(el) => document.activeElement === el")
        for button in page.locator(".lesson-filters button").all():
            assert button.bounding_box()["height"] >= 44
            assert button.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")

        page.evaluate("""async () => {
            const { db, culture }=learning;
            await db.kv.put({key:'course-v1',value:{ [culture.id]:{at:4,step:0} }});
            await db.kv.put({key:'lesson-session-v1',value:{
              [culture.id]:{shown:4,phase:'read',scores:{},ts:Date.now()},
            }});
        }""")
        move("/", ".hero[aria-busy=false] .btn")
        assert page.locator(".hero h2").inner_text() == ids["title"]
        move("/course", ".course-next .btn")
        assert page.locator(".course-next").get_by_role("heading", name=ids["title"], exact=True).count() == 1
        capture("course-resume-branch")
        tap(page.locator(".course-next .btn"))
        heading_near_toolbar(3)
        # Reproduce a late layout shift independently of the browser's own overflow anchoring.
        page.evaluate('''() => {
            document.documentElement.style.overflowAnchor = 'none';
            const placeholder = document.createElement('div');
            placeholder.id = 'qa-figure-placeholder';
            placeholder.style.height = '240px';
            document.querySelector('#sec-0').append(placeholder);
        }''')
        heading_near_toolbar(3)
        page.keyboard.press("Shift")  # User input cancels the temporary correction.
        page.evaluate("document.getElementById('qa-figure-placeholder').style.height='480px'")
        page.wait_for_function("() => {\n            const heading = document.querySelector('#sec-3 h2');\n            const bar = document.querySelector('.reader-toolbar');\n            return heading.getBoundingClientRect().top - bar.getBoundingClientRect().bottom > 120;\n        }")
        page.evaluate('''() => {
            document.getElementById('qa-figure-placeholder').remove();
            document.documentElement.style.removeProperty('overflow-anchor');
        }''')

        outline = page.get_by_role("button", name="Содержание урока", exact=True)
        outline.focus()
        page.keyboard.press("Enter")
        dialog = page.get_by_role("dialog", name="Содержание урока", exact=True)
        dialog.wait_for()
        assert ids["fourth"] in dialog.locator('[aria-current="location"]').inner_text()
        assert page.evaluate("document.activeElement.closest('dialog') !== null")
        capture("reader-outline")
        page.keyboard.press("Escape")
        dialog.wait_for(state="hidden")
        assert outline.evaluate("(el) => document.activeElement === el")
        outline.click()
        dialog.wait_for()
        assert page.evaluate("learning.router.handleHardwareBack()")
        dialog.wait_for(state="hidden")
        outline.click()
        dialog.wait_for()
        tap(dialog.locator(".toc-item").first)
        dialog.wait_for(state="hidden")
        heading_near_toolbar(0)
        assert page.locator("#sec-0 h2").evaluate("(el) => document.activeElement === el")
        move("/", ".hero[aria-busy=false] .btn")
        move("/lesson/" + ids["culture"], ".lesson .body")
        heading_near_toolbar(0)
        assert page.locator(".reading-progress [role=progressbar]").get_attribute("aria-label").startswith("Открыто разделов: 4")
        move("/course", ".course-next .btn")
        page.evaluate('''async () => {
            const {db, starter} = learning;
            const now=Date.now();
            await db.kv.put({key:'course-v1',value:{ [starter.id]:{done:now-86400000,due:now-1000,step:0} }});
            await db.kv.put({key:'lesson-session-v1',value:{}});
        }''')
        move("/", ".hero[aria-busy=false] .btn")
        tap(page.get_by_role("button", name="Повторить урок", exact=True).first)
        tap(page.get_by_role("button", name="Начать повторение", exact=True).first)
        recall = page.locator("#lesson-recall")
        recall.wait_for()
        assert recall.evaluate("(el) => document.activeElement === el")
        assert recall.bounding_box()["y"] < 160
        recall.locator("textarea").fill("Летопись и археология помогают изучать восточных славян.")
        tap(recall.get_by_role("button", name="Проверить себя", exact=True))
        tap(recall.locator(".btn").last)
        final = page.locator("#final h2")
        final.wait_for()
        assert final.evaluate("(el) => document.activeElement === el")
        assert final.bounding_box()["y"] < 190
        capture("review-final")
        assert not errors, errors
        print("course reader: Home, filters/Back, branch resume, outline, late figures and due review: OK")
        browser.close()


if __name__ == "__main__":
    main()
