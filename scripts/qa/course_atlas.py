"""
Visual/browser regression for Course B: the era atlas, real filters, and resume states.
Run pnpm dev, then python3 scripts/qa/course_atlas.py. BASE, PW_CHROMIUM,
QA_WIDTH (320 or 390) and QA_CAPTURE_DIR are optional. All progress fixtures are
kept in an isolated browser context.
"""
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:5173/").rstrip("/") + "/"
SITE = urlsplit(BASE)
WIDTH = int(os.environ.get("QA_WIDTH", "390"))
HEIGHT = 700 if WIDTH == 320 else 820
CAPTURES = Path(os.environ["QA_CAPTURE_DIR"]) if os.environ.get("QA_CAPTURE_DIR") else None


def main():
    report = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("PW_CHROMIUM") or None,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        )
        ctx = browser.new_context(
            viewport=dict(width=WIDTH, height=HEIGHT), is_mobile=True, has_touch=True, locale="ru-RU",
            device_scale_factor=2,
        )
        page = ctx.new_page()
        page.route("**/*", lambda route: route.continue_()
                   if urlsplit(route.request.url).netloc == SITE.netloc else route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(BASE + "#/", wait_until="domcontentloaded", timeout=120000)
        page.locator(".tour .skip").click(timeout=60000)
        page.locator(".hero[aria-busy=false] .btn").first.wait_for()
        info = page.evaluate("""
        async () => {
          const {settings,applyTheme}=await import('/src/core/settings.svelte.ts');
          const {router,navigate}=await import('/src/core/router.svelte.ts');
          const {db}=await import('/src/core/db.ts');
          const {kb}=await import('/src/core/content/kb.svelte.ts');
          const {epochBranches, lessonsInTrack}=await import('/src/modules/course/tracks.ts');
          const {offsetIsoDate}=await import('/src/modules/course/olymp-plan.ts');
          const starter=kb.lessons[0], epoch=epochBranches(kb.lessons,starter.period);
          const later=kb.periods.find(p=>p.id!==starter.period && kb.lessons.some(l=>l.period===p.id));
          Object.assign(settings,{theme:'light',winter:'off',uiScale:1,reducedMotion:true,checkUpdates:false,remindAsked:true,olympiad:null});
          applyTheme();
          document.documentElement.style.setProperty('--safe-area-inset-top','20px');
          document.documentElement.style.setProperty('--safe-area-inset-bottom','16px');
          window.atlasQA={db,router,navigate,kb,settings,applyTheme,starter,epoch,offsetIsoDate};
          return {first:starter.id,firstTitle:starter.title,era:starter.period,n:epoch.core.length,
            total:lessonsInTrack(kb.lessons,'core').length,lessons:kb.lessons.length,
            eras:kb.periods.filter(p=>kb.lessons.some(l=>l.period===p.id)).length,
            last:kb.periods.at(-1).id,lastShort:kb.periods.at(-1).short,
            resume:epoch.core.at(-2).id,resumeTitle:epoch.core.at(-2).title,later:later.id,laterShort:later.short};
        }""")
        course = page.locator(".course")
        top = course.locator(".course-next")
        arrival = top.locator(".btn")
        atlas = course.locator(".course-atlas")
        rail = atlas.locator(".atlas-rail")
        cards = rail.locator(".atlas-era")
        index_button = atlas.get_by_role("button", name="Все эпохи", exact=True)
        index = atlas.locator(".atlas-index")
        filters = course.locator(".lesson-filters")
        groups = course.locator(".group[data-course-period]")

        def move(path, ready):
            page.evaluate("path => atlasQA.navigate(path)", path)
            page.wait_for_function("path => location.hash === '#' + path", arg=path)
            page.locator(ready).first.wait_for()

        def course_from_home():
            page.locator('a[href="#/course"]').first.click()
            arrival.wait_for()
            page.evaluate("document.fonts.ready")
            page.evaluate("scrollTo(0,0)")

        def capture(name):
            if CAPTURES:
                CAPTURES.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(CAPTURES / f"after-{name}.png"), animations="disabled")

        def fixture(kind, theme="light", winter="off"):
            move("/", ".hero[aria-busy=false] .btn")
            page.evaluate("""
            async ({kind,theme,winter}) => {
              const {db,epoch,starter,settings,applyTheme,offsetIsoDate}=atlasQA;
              const all=epoch.core, now=Date.now();
              const completed=kind==='exam'?all:kind==='resume'?all.slice(0,-2):[];
              const progress=Object.fromEntries(completed.map((l,i)=>[l.id,{done:now-(i+1)*86400000,due:now+5*86400000,step:1}]));
              if (kind==='resume') progress[all.at(-2).id]={at:2,step:0};
              if (kind==='review') progress[starter.id]={done:now-86400000,due:now-1000,step:0};
              await db.kv.put({key:'course-v1',value:progress});
              await db.kv.put({key:'epoch-exams-v1',value:{}});
              await db.kv.put({key:'lesson-session-v1',value:kind==='resume'?{
                [all.at(-2).id]:{shown:2,readingSection:0,phase:'read',scores:{},ts:now}
              }:{}});
              Object.assign(settings,{theme,winter,uiScale:1,olympiad:kind==='sprint'?{kind:'vsosh',date:offsetIsoDate(3)}:null});
              applyTheme();
            }
            """, dict(kind=kind, theme=theme, winter=winter))
            course_from_home()

        def era_card(id):
            return rail.locator(f'.atlas-era[data-era="{id}"]')

        def measure(name):
            target = groups.first.locator("a.item,a.b-item").first
            measures = dict(cta=arrival.bounding_box(), atlas=atlas.bounding_box(), first_row=target.bounding_box(),
                            nav=page.locator(".tabbar").bounding_box(),
                            viewport=page.viewport_size, root_width=page.evaluate("document.documentElement.scrollWidth"),
                            local=era_card(info["era"]).locator("small").inner_text())
            assert measures["root_width"] == WIDTH, measures
            assert measures["cta"]["height"] >= 44, measures
            assert measures["cta"]["y"] + measures["cta"]["height"] + 14 < measures["nav"]["y"], measures
            assert cards.count() == info["eras"] and all(c.bounding_box()["height"] >= 44 for c in cards.all())
            report[name] = measures
            capture(name)
            return measures

        course_from_home()
        assert top.get_by_role("heading", name=info["firstTitle"], level=2).count() == 1
        assert atlas.get_by_role("heading", name="Карта эпох", exact=True).count() == 1
        assert f"0 из {info['total']}" in atlas.locator(".atlas-head").inner_text()
        assert f"0 из {info['n']} основных" in era_card(info["era"]).inner_text()
        assert rail.evaluate("(el) => el.scrollWidth > el.clientWidth")
        assert not index.is_visible() and index_button.get_attribute("aria-expanded") == "false"
        fresh = measure("fresh-light")
        assert fresh["first_row"]["y"] < (746 if WIDTH == 320 else 698), fresh

        arrival.click()
        page.wait_for_function("id => location.hash === '#/lesson/' + id", arg=info["first"])
        page.get_by_role("button", name="К первому разделу", exact=True).wait_for()
        page.locator(".reader-toolbar").get_by_role("button", name="Назад", exact=True).click()
        arrival.wait_for()
        assert not index.is_visible()

        era_card(info["later"]).click()
        assert era_card(info["later"]).get_attribute("aria-pressed") == "true"
        assert groups.count() == 1 and groups.first.get_attribute("data-course-period") == info["later"]
        assert info["laterShort"] in course.locator(".controls-title small").inner_text()
        status = filters.get_by_role("button", name=re.compile("^Не пройдены"))
        status.click()
        first_link = groups.first.locator("a.item,a.b-item").first
        href = first_link.get_attribute("href")
        first_link.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("href => location.hash === href", arg=href)
        page.locator(".reader-toolbar").get_by_role("button", name="Назад", exact=True).click()
        arrival.wait_for()
        assert status.get_attribute("aria-pressed") == "true"
        assert era_card(info["later"]).get_attribute("aria-pressed") == "true"
        page.wait_for_function("href => document.activeElement?.getAttribute('href') === href",arg=href)
        capture("filters-restored")

        index_button.click()
        assert index.is_visible() and index_button.get_attribute("aria-expanded")=="true"
        assert not rail.is_visible()
        assert index.locator(".atlas-index-era").count() == info["eras"]
        assert page.evaluate("document.documentElement.scrollWidth") == WIDTH
        capture("all-epochs")
        index.get_by_role("button", name=re.compile("^" + info["lastShort"])).click()
        assert not index.is_visible() and index_button.get_attribute("aria-expanded")=="false"
        assert era_card(info["last"]).get_attribute("aria-pressed")=="true"
        assert groups.count()==1 and groups.first.get_attribute("data-course-period")==info["last"]
        page.wait_for_function("document.querySelector('.atlas-rail')?.scrollLeft > 300")
        assert era_card(info["last"]).evaluate("(el) => document.activeElement === el")
        index_button.click()
        index.get_by_role("button",name="Показать весь курс",exact=True).click()
        assert rail.locator(".atlas-era[aria-pressed=true]").count()==0
        assert groups.count()>1 and not index.is_visible()
        assert status.get_attribute("aria-pressed")=="true"

        fixture("resume", "dark")
        assert top.get_by_role("heading", name=info["resumeTitle"], level=2).count() == 1
        assert arrival.inner_text() == "Продолжить"
        assert f"{info['n']-2} из {info['n']} основных" in era_card(info["era"]).inner_text()
        resume = measure("resuming-dark")
        assert resume["first_row"]["y"] < (746 if WIDTH == 320 else 724), resume
        page.evaluate("atlasQA.settings.theme='light'; atlasQA.applyTheme()")
        measure("resuming-light")

        arrival.click()
        page.wait_for_function("id => location.hash === '#/lesson/' + id", arg=info["resume"])
        page.locator("#sec-0 h2").wait_for()
        page.wait_for_function("""() => {
          const h=document.querySelector('#sec-0 h2'),bar=document.querySelector('.reader-toolbar');
          const gap=h.getBoundingClientRect().top-bar.getBoundingClientRect().bottom;
          return gap>4 && gap<26;
        }""")
        page.locator(".reader-toolbar").get_by_role("button", name="Назад", exact=True).click()
        arrival.wait_for()
        assert arrival.inner_text()=="Продолжить"

        if WIDTH == 320:
            fixture("fresh", "light", "gzhel")
            measure("fresh-gzhel")
            fixture("resume", "dark", "khokhloma")
            measure("resuming-khokhloma")
            page.set_viewport_size(dict(width=320,height=640))
            page.evaluate("atlasQA.settings.uiScale=1.2; atlasQA.applyTheme()")
            measure("resuming-khokhloma-short-large")
            assert all(button.bounding_box()["height"] >= 44 for button in filters.locator("button").all())
            assert page.evaluate("document.documentElement.scrollWidth") == WIDTH
        else:
            fixture("exam")
            assert arrival.inner_text() == "К зачёту" and atlas.is_visible()
            assert "Зачёт необязательный" in top.inner_text()
            capture("exam-available")
            fixture("review")
            assert arrival.inner_text() == "Повторить урок"
            fixture("sprint")
            assert arrival.inner_text() == "Открыть карточки"
            assert page.locator(".olymp-bar.sprint").is_visible()
        assert not errors, errors
        browser.close()
    if CAPTURES:
        (CAPTURES / "metrics.json").write_text(json.dumps(report,indent=2,ensure_ascii=False))
    print("course atlas: every era, Back/filter, fresh/resume and review/exam/sprint or winter/large text: OK")
    print(json.dumps({k:{"cta":v["cta"]["y"],"first_row":v["first_row"]["y"],"epoch":v["local"]}
                      for k,v in report.items()},ensure_ascii=False))


if __name__ == "__main__":
    main()
