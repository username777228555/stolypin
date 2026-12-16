"""Real mobile Chromium navigation and scored lesson for restored course ink.

Use a running web build. BASE/PW_CHROMIUM override the local URL and binary;
QA_WIDTH=320 or 390; QA_MOTION=full/app/system; QA_CAPTURE_DIR is optional.
"""
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

base = os.environ.get("BASE", "http://127.0.0.1:5173/").rstrip("/") + "/"
site = urlsplit(base)
mode = os.environ.get("QA_MOTION", "full")
width = int(os.environ.get("QA_WIDTH", "390"))
baseline = os.environ.get("QA_BASELINE") == "1"
height = 700 if width == 320 else 820
active = mode == "full" and not baseline
out = Path(os.environ["QA_CAPTURE_DIR"]) if os.environ.get("QA_CAPTURE_DIR") else None
if out:
    out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM") or None,
        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    ctx = browser.new_context(viewport={"width": width, "height": height}, is_mobile=True,
        has_touch=True, locale="ru-RU", device_scale_factor=1,
        reduced_motion="reduce" if mode == "system" else "no-preference",
        color_scheme="dark" if width == 320 else "light")
    page = ctx.new_page()
    page.set_default_timeout(10000)
    page.route("**/*", lambda route: route.continue_()
        if urlsplit(route.request.url).netloc == site.netloc else route.abort())
    ctx.add_init_script("""
      // Keep real questions and scoring, but hold randomized answer order constant between revisions.
      { let seed = 369; Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296); }
      window.inkEvents = [];
      window.clickWhileInking = false;
      document.addEventListener('animationstart', e => {
        if (e.target.closest?.('.lesson-seal,.score-ink,.atlas-passage')) inkEvents.push(e.animationName);
      }, true);
      document.addEventListener('click', e => {
        if (e.target.closest?.('.course-next .btn')) clickWhileInking =
          !!document.querySelector('.atlas-passage');
      }, true);
    """)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "#/", wait_until="domcontentloaded", timeout=120000)
    page.locator(".tour .skip").click(timeout=60000)
    page.locator(".hero[aria-busy=false] .btn").first.wait_for()
    if mode == "app" or width == 320:
        page.locator(".tabbar").get_by_role("button", name="Профиль", exact=True).click()
        page.get_by_role("button", name="Настройки", exact=True).click()
        if mode == "app":
            page.get_by_role("switch", name="Меньше анимаций", exact=True).click()
            page.wait_for_function("document.documentElement.dataset.motion === 'reduced'")
        if width == 320:
            page.get_by_text("A++", exact=True).click()
            page.wait_for_function("document.documentElement.style.getPropertyValue('--ui-scale') === '1.2'")
        page.locator(".tabbar").get_by_role("button", name="Главная", exact=True).click()
        page.locator(".hero[aria-busy=false] .btn").first.wait_for()

    course_link = page.locator('a[href="#/course"]').first
    next_card = page.locator(".course-next")
    next_name = next_card.locator("h2")
    goal = next_card.locator(".btn")
    eras = page.locator(".atlas-rail .atlas-era")
    trace = page.locator(".atlas-passage")
    main_lesson = page.locator(".hero[aria-busy=false] .btn").first

    def capture(name):
        if out:
            page.screenshot(path=str(out / f"{width}-{mode}-{name}.png"), timeout=5000)

    def geometry():
        return goal.evaluate("(b) => {const a=b.getBoundingClientRect();return [a.x,a.y,a.width,a.height]}")

    def select(card, new_title, show):
        card.tap()
        next_card.get_by_role("heading", name=new_title, exact=True).wait_for(timeout=1500)
        assert goal.is_enabled()
        rect = geometry()
        if show:
            trace.wait_for(timeout=1200)
            assert trace.evaluate("el => getComputedStyle(el).pointerEvents") == "none"
            assert trace.get_attribute("aria-hidden") == "true"
        else:
            assert trace.count() == 0
        return rect

    course_link.click()
    eras.first.wait_for()
    page.evaluate("window.scrollTo(0,0)")
    page.evaluate("document.fonts.ready")
    assert trace.count() == 0
    early_title = next_name.inner_text()
    second = eras.nth(1)
    second_title = 'Политическая раздробленность'
    select(eras.first, early_title, False)  # No effect for the same destination.
    select(second, second_title, active)
    page.wait_for_timeout(145)
    capture("course")
    assert goal.is_enabled()
    rect = geometry()
    if active:
        trace.wait_for(state="detached", timeout=1500)
        assert geometry() == rect, (rect, geometry())
    select(second, early_title, False)  # Reset is not a new mapped passage.

    page.get_by_role("button", name="Все эпохи", exact=True).click()
    choice = page.locator(".atlas-index-era").nth(1)
    select(choice, second_title, active)
    goal.tap()
    assert page.evaluate("window.clickWhileInking") == active
    page.wait_for_function("location.hash.startsWith('#/lesson/')")
    page.locator(".lesson .body").wait_for()
    page.go_back()
    next_card.get_by_role("heading", name=second_title, exact=True).wait_for()
    assert trace.count() == 0  # Back restores the selected scope, not the animation.

    page.locator(".tabbar").get_by_role("button", name="Главная", exact=True).click()
    main_lesson.click()
    page.locator(".lesson .body").wait_for()
    page.get_by_role("button", name="Содержание урока", exact=True).click()
    page.get_by_role("dialog", name="Содержание урока", exact=True).locator(".toc-item").last.click()
    page.get_by_role("button", name="Пропустить пересказ", exact=True).click()
    page.locator("#final").get_by_role("button", name=re.compile(r"^(Сразу к проверке|Начать проверку|Пройти проверку)$")).click()
    page.locator("article.q").first.wait_for()

    for _ in range(50):
        if page.locator(".results").count() or page.get_by_text("Определите вид этого источника по цели создания", exact=True).count():
            break
        q = page.locator("article.q").first
        q.wait_for()
        if q.locator(".row-m").count():
            for i in range(q.locator(".row-m").count()):
                q.locator(".row-m").nth(i).click()
                q.locator(".chip-m:not(.used)").first.click()
        elif q.locator("button.opt").count():
            q.locator("button.opt").first.click()
        elif q.locator(".pad button").count():
            q.locator(".pad button").first.click()
        elif q.get_by_role("button", name="Сравнить с эталоном", exact=True).count():
            q.get_by_role("button", name="Сравнить с эталоном", exact=True).click()
            q.get_by_role("button", name=re.compile("^Засчитать")).click()
        elif q.locator("input").count():
            tips = q.get_by_role("button", name="Подсказка", exact=True)
            while tips.count():
                tips.click()
            q.locator("input").first.fill("Не помню")
        submit = q.get_by_role("button", name=re.compile("^(Проверить|Ответить)$"))
        if submit.count() and submit.is_enabled():
            submit.click()
        q.locator(".feedback .btn").last.click()
    for _ in range(4):
        skip = page.get_by_role("button", name=re.compile("^Пропустить (этот источник|источник и перейти к итогам)$"))
        if not skip.count():
            break
        skip.click()

    summary = page.locator(".lesson-check-summary")
    summary.locator(".lesson-next").wait_for(timeout=8000)
    for _ in range(8):
        medal = page.locator(".dialog.celebrate").first
        if not medal.is_visible():
            break
        title = medal.get_attribute("aria-label")
        medal.get_by_role("button", name="Служу Отечеству!", exact=True).click()
        page.wait_for_function("title => document.querySelector('.dialog.celebrate')?.getAttribute('aria-label') !== title", arg=title)
    summary.get_by_role("button", name="Следующий урок", exact=True).wait_for()
    # Allow all scheduled keyframes to start before checking both reduced-motion cases.
    page.wait_for_timeout(340)
    events = page.evaluate("inkEvents")
    atlas_events = [x for x in events if 'route-' in x]
    seal_events = [x for x in events if 'seal-' in x or 'score-ink' in x]
    assert bool(atlas_events) == active, events
    assert (len(seal_events) >= 4) == active, events
    assert summary.locator(".lesson-seal").count() == (0 if baseline else 1)
    score = summary.locator(".score-number strong").inner_text()
    scores = page.evaluate("""() => new Promise((resolve,reject) => {
        const req=indexedDB.open('stolypin'); req.onerror=reject; req.onsuccess=()=>{
          const db=req.result; const tx=db.transaction(['kv','results']);
          const state=tx.objectStore('kv').get('course-v1'); const all=tx.objectStore('results').getAll();
          tx.oncomplete=()=>{db.close(); resolve({state:state.result.value,
            rows:all.result.filter(r=>r.ref.startsWith('lesson:'))});};
        };
    })""")
    assert len(scores["rows"]) == 1, scores
    assert any(v.get("done") for v in scores["state"].values())
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    capture("lesson")
    report={"viewport":[width,height], "motion":mode, "score":score,
        "color":page.evaluate("document.documentElement.dataset.theme"),
        "scale":page.evaluate("document.documentElement.style.getPropertyValue('--ui-scale')"),
        "atlasEvents": atlas_events, "sealEvents": seal_events, "persistedScore":scores["rows"][0]["score"],
        "tapDuringInk":page.evaluate("clickWhileInking")}
    print(json.dumps(report,ensure_ascii=False),flush=True)
    summary.get_by_role("button",name="Следующий урок",exact=True).click()
    page.wait_for_function("location.hash.startsWith('#/lesson/')")
    assert not errors, errors
    browser.close()
