"""Browser keyboard/Chromium AX regression for inline checks and the lesson recall flow.
Run pnpm dev, then python3 scripts/qa/course_accessibility.py (BASE, PW_CHROMIUM and QA_CAPTURE_DIR optional).
AX roles/states are from Chromium; this is not a native screen-reader test.
"""
from pathlib import Path
import json
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

base=os.environ.get("BASE","http://127.0.0.1:5173/").rstrip('/')+'/'
site=urlsplit(base)
width=int(os.environ.get("QA_WIDTH","390"))
height=640 if width == 320 else 700
out=Path(os.environ["QA_CAPTURE_DIR"]) if os.environ.get("QA_CAPTURE_DIR") else None
if out:
    out.mkdir(parents=True,exist_ok=True)
report={}
snapshots={}

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM") or None,
                              args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    ctx=browser.new_context(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,locale="ru-RU")
    page=ctx.new_page()
    page.route("**/*",lambda route: route.continue_() if urlsplit(route.request.url).netloc==site.netloc else route.abort())
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    dev=ctx.new_cdp_session(page)
    dev.send("Accessibility.enable")

    def snapshot(key, selector):
        snapshots[key]=page.locator(selector).aria_snapshot()

    def node(selector):
        root=dev.send("DOM.getDocument")["root"]["nodeId"]
        nid=dev.send("DOM.querySelector",{"nodeId":root,"selector":selector})["nodeId"]
        if not nid:
            return None
        raw=dev.send("Accessibility.getPartialAXTree",{"nodeId":nid,"fetchRelatives":False})["nodes"][0]
        return dict(role=raw.get("role",{}).get("value"),name=raw.get("name",{}).get("value"),
                    ignored=raw.get("ignored"),props={x["name"]:x["value"].get("value") for x in raw.get("properties",[])})

    def focus():
        return page.evaluate("""() => {
          const el=document.activeElement, r=el?.getBoundingClientRect();
          return {tag:el?.tagName, cls:el?.className, text:el===document.body?null:el?.innerText?.trim().slice(0,100),
            label:el?.ariaLabel, id:el?.id,
            y:r?.y, readerTop:document.querySelector('.reader-toolbar')?.getBoundingClientRect().bottom}
        }""")

    def activate(locator):
        locator.scroll_into_view_if_needed()
        locator.focus()
        page.keyboard.press("Enter")

    def move(path, selector):
        page.evaluate("path => assess.navigate(path)",path)
        page.wait_for_function("path=>location.hash==='#'+path",arg=path)
        page.locator(selector).first.wait_for()

    def screenshot(step):
        if out:
            page.screenshot(path=str(out / f"after-{step}.png"),animations="disabled")

    page.goto(base+"#/",wait_until="domcontentloaded",timeout=120000)
    page.locator(".tour .skip").click(timeout=60000)
    page.locator(".hero[aria-busy=false] .btn").first.wait_for()
    info=page.evaluate("""
    async () => {
      const {settings}=await import('/src/core/settings.svelte.ts');
      const {router,navigate}=await import('/src/core/router.svelte.ts');
      const {db}=await import('/src/core/db.ts');
      const {kb}=await import('/src/core/content/kb.svelte.ts');
      const starter=kb.lessons[0];
      Object.assign(settings,{uiScale:1.2,reducedMotion:true,checkUpdates:false,remindAsked:true});
      localStorage.setItem('stolypin-lesson-scale','4');
      document.documentElement.style.setProperty('--safe-area-inset-top','24px');
      document.documentElement.style.setProperty('--safe-area-inset-bottom','16px');
      window.assess={db,router,navigate,starter};
      return {id:starter.id, checks:starter.sections[0].check.map(x=>({type:x.type,prompt:x.prompt,answer:x.answer,options:x.options})),
         counts:starter.sections.map(x=>x.check?.length??0)};
    }""")
    lesson_path="/lesson/"+info["id"]
    move("/course",".course-next .btn")
    snapshot("course", ".course")
    report["course"]={"lead":node(".course-next h2"),"title":node(".course h1"),
                       "filter":node(".lesson-filters button"),"bare_progress":node(".group [role=progressbar]")}
    activate(page.get_by_role("button",name="Повторить 0",exact=True))
    page.get_by_text("По фильтру уроков нет",exact=True).wait_for()
    report["course_filtered"]={"header":node(".course .empty h3"),"focus":focus(),
        "live_count":page.locator(".course [aria-live], .course [role=status]").count()}
    activate(page.get_by_role("button",name="Показать все уроки",exact=True))
    activate(page.locator(".course-next .btn"))
    page.locator(".lesson .body").wait_for()
    cta=page.get_by_role("button",name="К первому разделу",exact=True)
    cta.wait_for()
    snapshot("first_lesson_toolbar",".reader-toolbar")
    report["lesson_entry"]={"heading":node(".lesson h1"),"toolbar":node(".reader-toolbar"),"focus":focus()}
    activate(cta)
    page.locator("#sec-0 h2").wait_for()
    page.locator("#sec-0 .check .ask").first.wait_for()
    next_button=page.locator(".next-section button")
    gate=page.locator(".next-section")
    snapshot("check_initial","#sec-0 .check")
    assert node("#sec-0 .ask")["name"]==info["checks"][0]["prompt"]
    report["gate_before"]={"id":info["id"],"q":info["checks"],"next":node(".next-section button"),
                           "first_focus":focus(),"prompt":node("#sec-0 .ask-q")}
    first=page.locator("#sec-0 .check").first
    opts=first.locator(".opt")
    assert opts.count() >= 2 and info["checks"][0]["type"]=="single"
    wrong=(info["checks"][0]["answer"]+1)%opts.count()
    assert next_button.is_disabled()
    # The same status region exists before and after submission.
    blank=node("#lesson-result-s0-0")
    assert blank["role"]=="status" and blank["props"]["live"]=="polite", blank
    activate(opts.nth(wrong))
    report["chosen"]={"selected_node":node("#sec-0 .opt.sel"),"focus":focus()}
    submit=first.get_by_role("button",name="Проверить",exact=True)
    activate(submit)
    page.wait_for_function("document.querySelector('#sec-0 .opt.wrong') && !document.querySelector('.next-section button').disabled")
    feedback=first.locator(".ask-result")
    page.wait_for_function("document.activeElement?.id === 'lesson-result-s0-0'")
    expected=info["checks"][0]["options"][info["checks"][0]["answer"]]
    assert feedback.inner_text().startswith("Неверно. Верный ответ: " + expected)
    after=node("#lesson-result-s0-0")
    assert after["props"]["focused"] and after["props"]["atomic"] and after["props"]["live"]=="polite", after
    feedback_box=feedback.bounding_box()
    assert 0 < focus()["readerTop"] < feedback_box["y"] < height - 90, focus()
    assert feedback_box["y"] + feedback_box["height"] < height - 70, feedback_box
    assert page.evaluate("document.documentElement.scrollWidth") == width
    snapshot("check_answered","#sec-0 .check")
    report["gate_after"]={"active":focus(),"wrong":node("#sec-0 .opt.wrong"),"right":node("#sec-0 .opt.right"),
       "feedback_nodes":first.locator("[aria-live], [role=status], [role=alert]").count(),"result":after,"next":node(".next-section button"),
       "result_text":first.locator(".exp").inner_text()}
    screenshot("gated-answer")
    page.keyboard.press("Tab")
    report["gate_after"]["first_tab_after_submit"]=focus()
    assert next_button.evaluate("(el) => document.activeElement === el")
    await_heading=page.locator("#sec-1 h2")
    page.keyboard.press("Enter")
    await_heading.wait_for()
    report["next_section"]={"focus":focus(),"heading":node("#sec-1 h2")}
    outline=page.get_by_role("button",name="Содержание урока",exact=True)
    activate(outline)
    page.get_by_role("dialog",name="Содержание урока",exact=True).wait_for()
    snapshot("outline","#reader-outline")
    activate(page.locator(".using-outline"))
    page.get_by_role("dialog",name="Литература к уроку",exact=True).wait_for()
    snapshot("books","#reader-outline")
    report["books"]={"focus":focus(),"dialog":node("#reader-outline"),"body_links_in_ax":page.locator("#reader-outline").aria_snapshot().count("К разделам")}
    assert report["books"]["dialog"]["props"]["modal"] and focus()["id"]=="reader-outline-title"
    assert node(".reader-toolbar")["ignored"]
    page.keyboard.press("Escape")
    page.locator("#reader-outline").wait_for(state="hidden")
    report["books"]["escape_focus"]=focus()
    assert outline.evaluate("(el) => document.activeElement === el")
    activate(page.get_by_role("button",name="Назад",exact=True).first)
    page.locator(".course-next .btn").wait_for()
    report["course_return"]={"path":page.evaluate("location.hash"),"focus":focus()}
    page.wait_for_function("document.activeElement?.closest('.course-next') !== null")

    page.evaluate("""
    async () => {
      const {db,starter}=assess,now=Date.now();
      await db.kv.put({key:'course-v1',value:{ [starter.id]:{done:now-86400000,due:now-2000,step:0} }});
      await db.kv.put({key:'lesson-session-v1',value:{}});
    }""")
    move(lesson_path,".lesson .body")
    activate(page.get_by_role("button",name="Начать повторение",exact=True))
    recall=page.locator("#lesson-recall")
    recall.wait_for()
    page.wait_for_function("document.activeElement?.id === 'lesson-recall'")
    report["recall_before"]={"focus":focus(),"textbox":node("#lesson-recall textarea")}
    snapshot("recall_before","#lesson-recall")
    form=recall.locator("textarea")
    textbox=node("#lesson-recall textarea")
    assert textbox["name"]=="Ваш пересказ" and textbox["props"]["multiline"], textbox
    assert form.evaluate("(el) => !!document.getElementById(el.getAttribute('aria-describedby'))")
    hint=recall.locator("summary.link")
    report["recall_before"]["hint_before"]=node("#lesson-recall .link")
    activate(hint)
    recall.locator("details.hints[open]").wait_for()
    report["recall_before"]["after_hint"]=focus()
    assert hint.evaluate("(el) => document.activeElement === el")
    assert node("#lesson-recall .link")["props"]["expanded"] is True
    page.keyboard.press("Tab")
    report["recall_before"]["first_tab_after_hint"]=focus()
    assert form.evaluate("(el) => document.activeElement === el")
    form.fill("Летопись и археология помогают изучать восточных славян.")
    activate(recall.get_by_role("button",name="Проверить себя",exact=True))
    recall_heading=recall.get_by_role("heading",name="Что вы вспомнили?",exact=True)
    recall_heading.wait_for()
    page.wait_for_function("document.activeElement?.matches('#lesson-recall h2')")
    assert focus()["readerTop"] < recall_heading.bounding_box()["y"] < 180
    snapshot("recall_checked","#lesson-recall")
    report["recall_checked"]={"focus":focus(),"heading":node("#lesson-recall h2"),"first_point":node("#lesson-recall .pt"),
        "score_before":recall.locator(".score").inner_text()}
    screenshot("recall-checklist")
    page.keyboard.press("Tab")
    report["recall_checked"]["first_tab_after_check"]=focus()
    first=recall.locator(".pt").first
    assert first.evaluate("(el) => document.activeElement === el")
    assert report["recall_checked"]["first_point"]["props"]["pressed"] == "false"
    page.keyboard.press("Space")
    report["recall_checked"]["first_point_after"]=node("#lesson-recall .pt")
    assert report["recall_checked"]["first_point_after"]["props"]["pressed"] == "true"
    report["recall_checked"]["score_after"]=recall.locator(".score").inner_text()
    reread = recall.locator("button.reread").first
    activate(reread)
    section = page.locator("#lesson-reread")
    reread_title = section.locator("h2")
    reread_title.wait_for()
    page.wait_for_function("document.activeElement?.id === 'lesson-reread-title'")
    assert focus()["readerTop"] < reread_title.bounding_box()["y"] < 180
    snapshot("recall_reread","#lesson-reread")
    screenshot("recall-reread")
    report["recall_checked"]["reread"]={"trigger":focus(),"heading":node("#lesson-reread-title"),"box":reread_title.bounding_box()}
    page.keyboard.press("Tab")
    back=section.get_by_role("button",name="К пункту пересказа",exact=True)
    assert back.evaluate("(el) => document.activeElement === el")
    page.keyboard.press("Enter")
    section.wait_for(state="detached")
    assert reread.evaluate("(el) => document.activeElement === el")
    report["recall_checked"]["reread"]["return"]=focus()
    assert node("#lesson-recall .pt")["props"]["pressed"] == "true"
    assert page.locator("#final").count() == 0
    phase=page.evaluate("""async () => {
      const {db,starter}=assess;
      const s=(await db.kv.get('lesson-session-v1')).value[starter.id];
      return {phase:s.phase, shown:s.shown};
    }""")
    assert phase == dict(phase="recall", shown=0), phase
    report["recall_checked"]["reread"]["session"]=phase

    # A real short-answer check: Enter in the still-present text field updates the
    # status without moving focus out of that field.
    route=page.evaluate("""async () => {
      const {kb}=await import('/src/core/content/kb.svelte.ts');
      for (const lesson of kb.lessons) {
        const section=lesson.sections.findIndex(s=>s.check?.some(q=>q.type==='text'));
        if (section>=0) return {path:'/lesson/'+lesson.id+'?sec='+section, selector:'#sec-'+section};
      }
      throw new Error('No short-answer lesson check available');
    }""")
    move(route["path"],route["selector"]+" .check input")
    written=page.locator(route["selector"]+" .check .ask").filter(has=page.locator("input"))
    field=written.locator("input")
    field.fill("тестовый неверный ответ")
    field.press("Enter")
    written.get_by_role("status").filter(has_text="Неверно.").wait_for()
    assert field.evaluate("(el) => document.activeElement === el")
    assert node(route["selector"]+" .check .ask:has(input) [role=status]")["props"]["live"]=="polite"
    snapshot("check_text_answered",route["selector"]+" .check .ask:has(input)")
    report["text_check"]={"focus":focus(),"result":written.get_by_role("status").inner_text()}
    report["errors"]=errors
    assert not errors, errors
    browser.close()

if out:
    (out/"after-ax.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    for name,snap in snapshots.items():
        (out/f"after-{name}.ax.txt").write_text(snap)
print("course AX: section feedback, bibliography, course return, review checklist and reread: OK")
