"""Browser check for the lesson-only completion summary with real scored runs.
Run pnpm dev, then python3 scripts/qa/course_completion.py; BASE, PW_CHROMIUM,
QA_WIDTH and QA_CAPTURE_DIR optional. Test progress is disposable.
"""
from pathlib import Path
import json
import os
import re
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

base=os.environ.get("BASE","http://127.0.0.1:5173/").rstrip('/')+'/'
site=urlsplit(base)
out=Path(os.environ["QA_CAPTURE_DIR"]) if os.environ.get("QA_CAPTURE_DIR") else None
if out:
    out.mkdir(parents=True,exist_ok=True)
report={}
WIDTH=int(os.environ.get("QA_WIDTH","390"))
HEIGHT=700 if WIDTH==320 else 820

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM") or None,
                              args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    ctx=browser.new_context(viewport={"width":WIDTH,"height":HEIGHT},is_mobile=True,has_touch=True,locale="ru-RU",device_scale_factor=2)
    page=ctx.new_page()
    page.route("**/*",lambda route: route.continue_() if urlsplit(route.request.url).netloc==site.netloc else route.abort())
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto(base+"#/",wait_until="domcontentloaded",timeout=120000)
    page.locator(".tour .skip").click(timeout=60000)
    page.locator(".hero[aria-busy=false] .btn").first.wait_for()
    info=page.evaluate("""
    async () => {
      const {settings,applyTheme}=await import('/src/core/settings.svelte.ts');
      const {router,navigate}=await import('/src/core/router.svelte.ts');
      const {db}=await import('/src/core/db.ts');
      const {kb}=await import('/src/core/content/kb.svelte.ts');
      const {epochBranches}=await import('/src/modules/course/tracks.ts');
      const starter=kb.lessons[0], epoch=epochBranches(kb.lessons,starter.period);
      const later=kb.periods.find(p=>p.id!==starter.period && kb.lessons.some(l=>l.period===p.id));
      Object.assign(settings,{theme:'light',winter:'off',uiScale:1,reducedMotion:true,checkUpdates:false,remindAsked:true,olympiad:null});
      applyTheme();
      document.documentElement.style.setProperty('--safe-area-inset-top','20px');
      document.documentElement.style.setProperty('--safe-area-inset-bottom','16px');
      window.completeQA={db,router,navigate,kb,settings,applyTheme,starter,epoch,later};
      return {id:starter.id,period:starter.period,n:epoch.core.length,last:epoch.core.at(-1).id,later:later.id};
    }""")
    def move(path,selector):
        page.evaluate("path => completeQA.navigate(path)",path)
        page.wait_for_function("path=>location.hash==='#'+path",arg=path)
        page.locator(selector).first.wait_for()
        page.evaluate("document.fonts.ready")

    def capture(name):
        if out:
            page.screenshot(path=str(out / f"after-{WIDTH}-{name}.png"),animations="disabled")

    def ask_prompt():
        return page.locator("article.q h2.prompt").first.inner_text()[:100]

    def answer_current():
        q=page.locator("article.q").first
        q.wait_for()
        if q.locator(".row-m").count():
            for i in range(q.locator(".row-m").count()):
                q.locator(".row-m").nth(i).click()
                q.locator(".chip-m:not(.used)").first.click()
        elif q.locator("button.opt").count():
            q.locator("button.opt").first.click()
        elif q.locator(".pad button").count():
            q.locator(".pad button").first.click()
        elif q.get_by_role("button",name="Сравнить с эталоном",exact=True).count():
            q.get_by_role("button",name="Сравнить с эталоном",exact=True).click()
            q.get_by_role("button",name=re.compile("^Засчитать")).click()
            return
        elif q.locator("input").count():
            clue=q.get_by_role("button",name="Подсказка",exact=True)
            while clue.count():
                clue.click()
            q.locator("input").first.fill("Не помню")
        submit=q.get_by_role("button",name=re.compile("^(Проверить|Ответить)$"))
        if submit.count()!=1 or not submit.is_enabled():
            raise AssertionError((ask_prompt(),q.inner_text()[:600]))
        submit.click()
    def dismiss_medals(remember=False):
        for i in range(12):
            medal=page.locator(".dialog.celebrate").first
            if not medal.is_visible():
                return
            title=medal.get_attribute("aria-label")
            if remember and i == 0:
                capture("medal-after-first")
            medal.get_by_role("button",name="Служу Отечеству!",exact=True).click()
            page.wait_for_function(
                "title => document.querySelector('.dialog.celebrate')?.getAttribute('aria-label') !== title",arg=title)
        raise AssertionError("Unexpected medal queue")
    def finish_quiz():
        for i in range(50):
            if page.locator(".results").count(): break
            answer_current()
            q=page.locator("article.q").first
            q.locator(".feedback .btn").last.click()
            if page.get_by_text("Определите вид этого источника по цели создания",exact=True).count():
                break
        for _ in range(3):
            skip=page.get_by_role("button",name=re.compile("^Пропустить (этот источник|источник и перейти к итогам)$"))
            if not skip.count(): break
            skip.click()
        page.locator(".results h1").wait_for()
        page.evaluate("document.fonts.ready")
        page.wait_for_function("window.scrollY <= 2")
    def enter_quiz(started_review=False):
        if started_review:
            page.get_by_role("button",name="Начать повторение",exact=True).click()
            recall=page.locator("#lesson-recall")
            page.wait_for_function("document.querySelector('#lesson-recall textarea')?.value === 'Летопись и археология помогают изучать восточных славян.'")
            recall.get_by_role("button",name="Проверить себя",exact=True).click()
            recall.get_by_role("button",name=re.compile("дальше$",re.I)).click()
        else:
            page.get_by_role("button",name="Содержание урока",exact=True).click()
            panel=page.get_by_role("dialog",name="Содержание урока",exact=True)
            panel.locator(".toc-item").last.click()
            page.get_by_role("button",name="Пропустить пересказ",exact=True).click()
        closing=page.locator("#final")
        closing.get_by_role("button",name=re.compile("^(Сразу к проверке|Начать проверку|Пройти проверку)$")).click()
        page.locator("article.q").first.wait_for()
        finish_quiz()
        page.locator(".results .lesson-next").wait_for()
        page.locator(".lesson-check-summary .finish-buttons").wait_for()
    def layout(name):
        capture(name)
        data=page.evaluate("""() => {
          const info=(el)=>{const r=el.getBoundingClientRect();return {y:r.y,height:r.height,txt:el.innerText.trim().slice(0,140)}};
          const root=document.querySelector('.results');
          return {heading:info(root.querySelector('h1')), controls:[...root.querySelectorAll('.finish-buttons button')].map(info),
            result:root.innerText.trim().slice(0,350), reviewCount:root.querySelectorAll('.review button').length,
            width:document.documentElement.scrollWidth, viewport:[innerWidth,innerHeight]};
        }""")
        report[name]=data
        for control in data["controls"]:
            assert control["y"] + control["height"] <= HEIGHT - 18 and control["height"] >= 44, control
        assert data["width"] == WIDTH, data
        print(name,data,flush=True)
    summary=page.locator(".lesson-check-summary")
    advance=summary.locator(".finish-buttons")

    page.locator(".hero .btn").first.click()
    page.locator(".lesson .body").wait_for()
    enter_quiz()
    dismiss_medals(remember=True)
    layout("first-light")
    assert "урок пройден" in summary.locator(".lesson-result-title").inner_text().casefold()
    assert f"1 из {info['n']} основных уроков" in summary.inner_text()
    assert summary.get_by_role("button",name="Следующий урок",exact=True).count()==1
    assert page.locator(".results .review").is_visible()
    state=page.evaluate("""async id => (await completeQA.db.kv.get('course-v1')).value[id]""",info["id"])
    assert state.get("done") and state.get("due") and state["step"]==0,state
    first_rating=page.evaluate("""async id => {
      const {db}=completeQA;
      const row=await db.results.where('ref').equals('lesson:'+id).last();
      return {score:row.score,total:row.total};
    }""",info["id"])
    assert f"Без ошибок: {first_rating['score']} из {first_rating['total']}" in summary.inner_text()
    advance.get_by_role("button",name="К курсу",exact=True).click()
    page.wait_for_function("location.hash === '#/course'")
    page.locator(".course-atlas").wait_for()
    capture("course-after-first")

    move("/",".hero[aria-busy=false] .btn")
    page.evaluate("""
    async () => {
      const {db,starter,settings,applyTheme}=completeQA,now=Date.now();
      await db.kv.put({key:'course-v1',value:{ [starter.id]:{done:now-86400000*8,due:now-5000,step:1,dates:now-86400000*8} }});
      await db.kv.put({key:'lesson-session-v1',value:{}});
      await db.kv.put({key:'lesson-recall-drafts',value:{[starter.id]:'Летопись и археология помогают изучать восточных славян.'}});
      Object.assign(settings,{theme:'dark'}); applyTheme();
    }""")
    move("/lesson/"+info["id"],".lesson .body")
    enter_quiz(started_review=True)
    dismiss_medals()
    layout("repeat-dark")
    repeated=page.evaluate("""async id => (await completeQA.db.kv.get('course-v1')).value[id]""",info["id"])
    assert repeated["done"] and "повторение" in summary.locator(".lesson-result-title").inner_text().casefold()
    assert ("зачтено" if repeated["step"]>1 else "записано") in summary.locator(".lesson-result-title").inner_text().casefold()
    assert f"1 из {info['n']} основных уроков" in summary.inner_text()

    move("/",".hero[aria-busy=false] .btn")
    page.evaluate("""
    async () => {
      const {db,epoch,settings,applyTheme}=completeQA,now=Date.now();
      await db.kv.put({key:'course-v1',value:Object.fromEntries(epoch.core.slice(0,-1).map(l=>[l.id,{done:now-86400000,due:now+86400000*3,step:0}]))});
      await db.kv.put({key:'lesson-session-v1',value:{}});
      await db.kv.put({key:'epoch-exams-v1',value:{}});
      Object.assign(settings,{theme:'light'}); applyTheme();
    }""")
    move("/lesson/"+info["last"],".lesson .body")
    enter_quiz()
    dismiss_medals()
    layout("last-lesson-light")
    assert f"{info['n']} из {info['n']} основных уроков" in summary.inner_text()
    assert "Зачёт по желанию" in summary.inner_text()
    advance.get_by_role("button",name="К зачёту",exact=True).click()
    page.wait_for_function("id=>location.hash==='#/course/exam/'+id",arg=info["period"])
    page.get_by_role("button",name="Начать зачёт",exact=True).wait_for()
    capture("exam-entry")
    if WIDTH == 390:
        page.get_by_role("button",name="Начать зачёт",exact=True).click()
        finish_quiz()
        page.locator(".results .finish-buttons").wait_for()
        dismiss_medals()
        layout("epoch-exam-light")
        assert page.locator(".results .skills-card").is_visible()
        assert page.locator(".results .actions").get_by_role("button",name="Новый вариант зачёта",exact=True).count()==1
        check=page.evaluate("""async id => {
          const {db}=completeQA;
          const saved=(await db.kv.get('epoch-exams-v1')).value[id];
          const result=(await db.results.where('ref').equals('exam:'+id).last());
          return {status:saved.status, score:saved.score, total:saved.total, resultScore:result.score, resultTotal:result.total};
        }""",info["period"])
        assert check["status"]=="passed" and check["score"]==check["resultScore"] and check["total"]==check["resultTotal"],check
        page.locator(".results .finish-buttons").get_by_role("button",name="Следующая эпоха",exact=True).click()
        page.wait_for_function("id=>location.hash==='#/course?period='+id",arg=info["later"])
        page.locator(".course-atlas .atlas-era[aria-pressed='true']").wait_for()
        page.evaluate("scrollTo(0,0)")
        capture("course-after-exam")

    # Non-lesson results keep the old practice debrief and destination.
    move("/quiz/run?src=gen&count=3&types=single","article.q")
    finish_quiz()
    dismiss_medals()
    assert page.locator(".lesson-check-summary").count()==0
    assert page.locator(".results .actions").get_by_role("button",name="К тестам",exact=True).count()==1
    assert not errors,errors
    browser.close()

if out:
    (out/f"after-{WIDTH}.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
print("course completion: first, repeat, epoch milestone/return, and unchanged practice result: OK")
