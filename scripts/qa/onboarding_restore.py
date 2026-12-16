"""Fresh launch, exit/replay, and optional first lesson from the live tour."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

base = os.environ.get("BASE","http://127.0.0.1:5173/").rstrip("/") + "/"
local = urlsplit(base)
capture = Path(os.environ["QA_CAPTURE_DIR"]) if os.environ.get("QA_CAPTURE_DIR") else None
if capture:
    capture.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    for width, color in [(320,"dark"),(390,"light")]:
        browser = pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM") or None,
          args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
        ctx = browser.new_context(viewport={"width":width,"height":640 if width==320 else 820},
          is_mobile=True,has_touch=True,color_scheme=color,locale="ru-RU")
        ctx.route("**/*",lambda route:route.continue_() if urlsplit(route.request.url).netloc==local.netloc else route.abort())
        page=ctx.new_page()
        page.set_default_timeout(10000)
        page.add_init_script("""
        const setup = () => {
          document.documentElement.style.setProperty('--safe-area-inset-top','20px');
          document.documentElement.style.setProperty('--safe-area-inset-bottom','16px');
        };
        if (document.documentElement) setup();
        else document.addEventListener('DOMContentLoaded', setup, {once:true});
        """)
        errors=[]; page.on("pageerror",lambda e: errors.append(str(e)))
        tour=page.get_by_role("dialog",name="Знакомство с приложением",exact=True)
        skip=tour.locator(".skip")
        bubble=tour.get_by_role("button",name="Показать реплику целиком",exact=True)

        def snap(stage):
            if capture:
                page.screenshot(path=str(capture / f"{width}-{color}-{stage}.png"),animations="disabled")

        def shown(n):
            tour.locator(f'[aria-label="Шаг {n}"][aria-current="step"]').wait_for()
            visible=skip.evaluate("""b=>{const r=b.getBoundingClientRect();
              return [Math.round(r.top),Math.round(r.bottom),Math.round(r.height),
                document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b]}""")
            assert 0<=visible[0]<visible[1]<=page.viewport_size["height"] and visible[2]>=44 and visible[3],visible
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")

        def settings():
            page.locator(".tabbar").get_by_role("button",name="Профиль",exact=True).click()
            page.get_by_role("button",name="Настройки",exact=True).click()
            page.get_by_role("switch",name="Меньше анимаций",exact=True).wait_for()

        def replay():
            page.locator("button.link.tour").first.click()
            shown(1)
            assert skip.inner_text().strip()=="Закрыть"

        page.goto(base+"#/",wait_until="domcontentloaded")
        tour.wait_for()
        bubble.click()
        shown(1)
        assert "Я Василий, кот учёный. Покажу" in bubble.inner_text()
        assert skip.inner_text().strip()=="Пропустить"
        assert tour.get_by_role("button",name="Дальше",exact=True).is_visible()
        assert tour.get_by_role("button",name="К уроку",exact=True).is_enabled()
        assert tour.get_by_text("Обзор возможностей",exact=True).count()==0
        snap("true-first")
        # A visible exit on the optional permissions step must not itself grant anything.
        tour.get_by_role("button",name="Шаг 9",exact=True).click()
        shown(9)
        assert tour.get_by_text("Не напоминать",exact=True).is_visible()
        skip.click()
        tour.wait_for(state="detached")
        page.wait_for_function("""() => new Promise(resolve => {
          const req=indexedDB.open('stolypin'); req.onsuccess=()=>{const db=req.result;
            const row=db.transaction('kv').objectStore('kv').get('settings');
            row.onsuccess=()=>{db.close();resolve(row.result?.value?.onboarded === true && !row.result.value.remindAt);};
          };
        })""")
        page.reload(wait_until="domcontentloaded")
        page.locator(".hero[aria-busy=false] .btn").first.wait_for()
        assert not tour.count()
        settings()
        if width==320:
            page.get_by_text("A++",exact=True).click()
            page.wait_for_function("document.documentElement.style.getPropertyValue('--ui-scale') === '1.2'")
        replay()
        bubble.click()
        snap("replay-first")
        for n in range(2,13):
            tour.get_by_role("button",name=f"Шаг {n}",exact=True).click()
            # Insets, long copy, and a scrolled step must not scroll the exit away.
            tour.evaluate("el=>el.scrollTop=el.scrollHeight")
            shown(n)
            if n==6:
                snap("sticky")
        page.keyboard.press("Escape")
        tour.wait_for(state="detached")
        assert page.get_by_role("heading",name="Настройки",exact=True).is_visible()
        replay()
        tour.get_by_role("button",name="К уроку",exact=True).click()
        tour.wait_for(state="detached")
        page.wait_for_function("location.hash.startsWith('#/lesson/')")
        page.locator(".lesson .body").wait_for()
        assert not errors,errors
        print(json.dumps({"width":width,"palette":color,"steps":12,"fromFirst":"lesson",
          "onboardedPersisted":True,"optionalPermissionNotRequested":True},ensure_ascii=False),flush=True)
        browser.close()
