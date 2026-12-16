"""
Browser regression: opening lesson literature must never advance the reading pass.
Run a Vite dev server, then python3 scripts/qa/course_literature.py.
BASE defaults to localhost:5173. PW_CHROMIUM and QA_CAPTURE_DIR are optional.
Viewport/inset settings emulate the device; they do not replace native TalkBack testing.
"""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:5173/").rstrip("/") + "/"
SITE = urlsplit(BASE)
CAPTURES = Path(os.environ["QA_CAPTURE_DIR"]) if os.environ.get("QA_CAPTURE_DIR") else None
VIEWS = [
    ("phone", 320, 640, 32, 24),
    ("landscape", 700, 320, 0, 20),
    ("tablet", 900, 820, 24, 16),
]


def run(browser, name, width, height, top, bottom):
    context = browser.new_context(
        viewport={"width": width, "height": height}, is_mobile=True, has_touch=True, locale="ru-RU",
    )
    page = context.new_page()
    page.route("**/*", lambda route: route.continue_()
               if urlsplit(route.request.url).netloc == SITE.netloc else route.abort())
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def capture(step):
        if CAPTURES:
            CAPTURES.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(CAPTURES / f"after-{name}-{step}.png"), animations="disabled")

    def move(path, ready):
        page.evaluate("path => literatureQA.navigate(path)", path)
        page.wait_for_function("path => location.hash === '#' + path", arg=path)
        page.locator(ready).first.wait_for()

    page.goto(BASE + "#/", wait_until="domcontentloaded", timeout=120000)
    page.locator(".tour .skip").click(timeout=60000)
    home_cta = page.locator(".hero[aria-busy=false] .btn").first
    home_cta.wait_for()
    info = page.evaluate("""
    async ({top,bottom}) => {
      const {settings}=await import('/src/core/settings.svelte.ts');
      const {router,navigate}=await import('/src/core/router.svelte.ts');
      const {kb}=await import('/src/core/content/kb.svelte.ts');
      const {db}=await import('/src/core/db.ts');
      Object.assign(settings,{uiScale:1.2,reducedMotion:true,checkUpdates:false,remindAsked:true});
      localStorage.setItem('stolypin-lesson-scale','4');
      document.documentElement.style.setProperty('--safe-area-inset-top',top+'px');
      document.documentElement.style.setProperty('--safe-area-inset-bottom',bottom+'px');
      const starter=kb.lessons[0];
      window.literatureQA={db,router,navigate,starter,
        async state() {
          const s=(await db.kv.get('lesson-session-v1'))?.value?.[starter.id];
          const p=(await db.kv.get('course-v1'))?.value?.[starter.id];
          return {shown:s?.shown ?? 0, section:s?.readingSection ?? null, phase:s?.phase ?? 'read',
            scores:s?.scores ?? {}, at:p?.at ?? null, done:!!p?.done};
        },
        async ageSession() {
          const sessions=(await db.kv.get('lesson-session-v1')).value;
          sessions[starter.id].ts-=4*86400000;
          await db.kv.put({key:'lesson-session-v1',value:sessions});
        }
      };
      return {id:starter.id, total:starter.sections.length, citations:starter.literature.length,
              second:starter.sections[1].title};
    }
    """, {"top": top, "bottom": bottom})
    lesson_path = "/lesson/" + info["id"]
    home_cta.click()
    page.wait_for_function("() => literatureQA.state().then(state => !state.shown)")
    page.locator(".lesson .body").wait_for()
    page.evaluate("document.fonts.ready")
    intro = page.locator(".reading-intro")
    intro.wait_for()
    cta = page.get_by_role("button", name="К первому разделу", exact=True)
    outline = page.get_by_role("button", name="Содержание урока", exact=True)
    outline_panel = page.get_by_role("dialog", name="Содержание урока", exact=True)
    reading = page.get_by_role("dialog", name="Литература к уроку", exact=True)
    read_title = reading.get_by_role("heading", level=2, name="Литература к уроку")
    read_action = outline_panel.get_by_role("button", name="Литература к уроку", exact=True)

    def state():
        return page.evaluate("literatureQA.state()")

    def open_outline():
        outline.click()
        outline_panel.wait_for()

    def from_outline():
        read_action.focus()
        page.keyboard.press("Enter")
        reading.wait_for()

    def assert_reading_state(expected):
        assert state() == expected, (state(), expected)
        assert page.locator(".reading-progress [role=progressbar]").get_attribute("aria-label") == (
            f"Открыто разделов: {expected['shown']} из {info['total']}"
        )

    first_cta = cta.bounding_box()
    assert first_cta["height"] >= 44 and intro.bounding_box()["height"] >= 44
    assert page.evaluate("document.documentElement.scrollWidth") == width
    capture("entry")
    initial = state()
    assert initial == dict(shown=0, section=None, phase="read", scores={}, at=None, done=False)
    open_outline()
    capture("outline")
    from_outline()
    assert read_title.evaluate("(el) => document.activeElement === el")
    assert reading.get_by_role("heading", level=3, name="Литература для эссе").count() == 1
    assert reading.locator(".citations > li").count() == info["citations"]
    assert reading.get_by_role("heading", level=3, name="Что почитать по теме").count() == 1
    panel_box = reading.bounding_box()
    first_citation = reading.locator(".citations > li").first.bounding_box()
    # The first citation title is discoverable in the sheet even in a short landscape viewport.
    assert first_citation["y"] < height - bottom, (first_citation, height, bottom)
    assert panel_box["y"] >= top and panel_box["width"] <= width
    assert reading.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
    capture("books")

    background = page.evaluate("scrollY")
    last = reading.get_by_role("button", name="Весь список книг", exact=True)
    last.scroll_into_view_if_needed()
    last_box = last.bounding_box()
    assert last_box["height"] >= 44 and last_box["y"] + last_box["height"] <= height
    assert page.evaluate("scrollY") == background
    assert_reading_state(initial)

    reading.get_by_role("button", name="К разделам", exact=True).click()
    outline_panel.wait_for()
    assert read_action.evaluate("(el) => document.activeElement === el")
    page.keyboard.press("Escape")
    reading.wait_for(state="hidden")
    outline_panel.wait_for(state="hidden")
    assert outline.evaluate("(el) => document.activeElement === el")
    assert_reading_state(initial)

    intro.click()
    reading.wait_for()
    assert page.evaluate("literatureQA.router.handleHardwareBack()")
    reading.wait_for(state="hidden")
    assert intro.evaluate("(el) => document.activeElement === el"), page.evaluate("document.activeElement?.outerHTML")
    # Same Home CTA as a novice coming back several days after browsing the books.
    page.evaluate("literatureQA.ageSession()")
    move("/", ".hero[aria-busy=false] .btn")
    home_cta.click()
    cta.wait_for()
    assert page.locator("#final").count() == 0
    assert_reading_state(initial)
    capture("novice-return")

    if name == "phone":
        cta.click()
        page.locator("#sec-0 h2").wait_for()
        page.wait_for_function("() => literatureQA.state().then(s=>s.shown===1 && s.at===1)")
        pending = page.get_by_role("button", name="Продолжить чтение", exact=True)
        assert pending.is_disabled()
        step = state()
        assert step["section"] == 0
        open_outline()
        assert outline_panel.locator("[aria-current=location]").count() == 1
        from_outline()
        reading.get_by_role("button", name="Закрыть литературу", exact=True).click()
        reading.wait_for(state="hidden")
        assert_reading_state(step)
        assert pending.is_disabled()

        page.evaluate("literatureQA.ageSession()")
        move("/", ".hero[aria-busy=false] .btn")
        assert home_cta.inner_text() == "Продолжить"
        home_cta.click()
        page.locator("#sec-0 h2").wait_for()
        assert_reading_state(step)
        assert pending.is_disabled()

        # The existing full list link keeps the app's local return point.
        open_outline()
        from_outline()
        last.click()
        page.wait_for_function("location.hash === '#/reading'")
        page.get_by_role("button", name="К уроку", exact=False).first.click()
        page.wait_for_function("path => location.hash === '#' + path", arg=lesson_path)
        page.locator("#sec-0 h2").wait_for()
        assert_reading_state(step)
        assert pending.is_disabled()

        # Recall text must stay intact if the student checks a bibliography and closes it.
        move("/", ".hero[aria-busy=false] .btn")
        page.evaluate("""
        async () => {
          const {db,starter}=literatureQA;
          const now=Date.now();
          await db.kv.put({key:'course-v1',value:{ [starter.id]:{done:now-86400000,due:now-1000,step:0} }});
          await db.kv.put({key:'lesson-session-v1',value:{}});
        }
        """)
        move(lesson_path, ".lesson .body")
        page.get_by_role("button", name="Начать повторение", exact=True).click()
        recall = page.locator("#lesson-recall textarea")
        recall.fill("Летопись и археология помогают изучать восточных славян.")
        before_recall = state()
        assert before_recall["phase"] == "recall"
        open_outline()
        from_outline()
        page.keyboard.press("Escape")
        reading.wait_for(state="hidden")
        assert recall.input_value() == "Летопись и археология помогают изучать восточных славян."
        assert_reading_state(before_recall)

    if name == "landscape":
        # Stress beyond the app slider, as when a browser or assistive setting enlarges the UI.
        page.evaluate("document.documentElement.style.setProperty('font-size','200%','important')")
        open_outline()
        from_outline()
        assert reading.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
        last.scroll_into_view_if_needed()
        assert last.bounding_box()["y"] + last.bounding_box()["height"] <= height
        assert page.evaluate("document.documentElement.scrollWidth") == width
        assert_reading_state(initial)
        page.keyboard.press("Escape")
        reading.wait_for(state="hidden")
        page.evaluate("document.documentElement.style.removeProperty('font-size')")
        # Auto-scroll to the saved last section never hides access to literature.
        open_outline()
        outline_panel.locator(".toc-item").last.click()
        page.locator("#sec-" + str(info["total"] - 1) + " h2").wait_for()
        open_outline()
        resumed = outline_panel.locator("[aria-current=location]")
        assert resumed.count() == 1
        assert outline_panel.locator(".outline-scroll").evaluate("(el) => el.scrollTop") > 100
        assert read_action.is_visible()
        action_box, marker_box = read_action.bounding_box(), resumed.bounding_box()
        assert action_box["y"] >= top and action_box["y"] + action_box["height"] <= marker_box["y"] < height
        capture("resumed-outline")
        from_outline()
        assert state()["section"] == info["total"] - 1
        page.keyboard.press("Escape")
        reading.wait_for(state="hidden")

    if name == "tablet":
        move("/", ".hero[aria-busy=false] .btn")
        # A lesson pack may supply suggested monographs, but no explicit list of works to cite.
        # Reuse the real lesson with that field removed only in this isolated browser.
        page.evaluate("delete literatureQA.starter.literature")
        move(lesson_path, ".lesson .body")
        intro.click()
        reading.wait_for()
        assert reading.get_by_role("heading", name="Литература для эссе", exact=True).count() == 0
        assert reading.get_by_role("heading", name="Что почитать по теме", exact=True).count() == 1
        page.keyboard.press("Escape")
        reading.wait_for(state="hidden")
        assert_reading_state(initial)
        move("/", ".hero[aria-busy=false] .btn")
        # Legacy WebView fallback still opens books without completing the lesson.
        page.evaluate("Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { value: undefined })")
        move(lesson_path, ".lesson .body")
        intro.click()
        inline = page.locator("#lesson-reading-inline[open]")
        inline.wait_for()
        assert inline.get_by_role("heading", name="Что почитать по теме", exact=True).count() == 1
        assert inline.locator("summary").evaluate("(el) => document.activeElement === el")
        assert_reading_state(initial)

    assert not errors, errors
    return dict(view=name, primary_hit=first_cta["height"],
                literature_height=panel_box["height"], first_citation_y=first_citation["y"],
                zero_progress_preserved=True)


def main():
    report = []
    with sync_playwright() as pw:
        for name, width, height, top, bottom in VIEWS:
            browser = pw.chromium.launch(
                executable_path=os.environ.get("PW_CHROMIUM") or None,
                args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
            )
            try:
                report.append(run(browser, name, width, height, top, bottom))
            finally:
                browser.close()
    print(json.dumps(report, ensure_ascii=False))
    print("course literature: novice return, paused reader, recall, native dialog, links and fallback: OK")


if __name__ == "__main__":
    main()
