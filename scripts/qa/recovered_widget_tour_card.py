"""Integration smoke: production web app with a fake Capacitor bridge.

The browser invokes the actual JS handlers for a widget tap, notification, and
hardware Back. No device widget is installed and no real notification is sent.
"""
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect

BASE=os.environ.get("BASE","http://127.0.0.1:49175/").rstrip("/")+"/"
LOCAL=urlsplit(BASE).netloc
OUT=Path(os.environ["QA_CAPTURE_DIR"]) if os.environ.get("QA_CAPTURE_DIR") else None
if OUT: OUT.mkdir(parents=True,exist_ok=True)
BRIDGE="""() => {
  window.androidBridge = {};
  const listeners = new Map(), calls = [];
  window.qaBridge = {
    has: (name,event) => listeners.has(name+':'+event),
    send: (name,event,payload) => listeners.get(name+':'+event)?.(payload),
    calls,
  };
  const names = {
    VasilyWidget:['update','pin','placed','addListener','removeListener'],
    LocalNotifications:['addListener','removeListener','removeAllDeliveredNotifications','checkPermissions','getPending','cancel'],
    App:['addListener','removeListener','minimizeApp'],
    SplashScreen:['hide'],
    Filesystem:['readFile','writeFile'],
    SystemBars:['setStyle'],
    Haptics:['selectionChanged','impact','notification'],
  };
  window.Capacitor = {
    PluginHeaders:Object.entries(names).map(([name,methods])=>({name,methods:methods.map(name=>({name,rtype:name==='addListener'?'callback':'promise'}))})),
    nativeCallback:(name,method,args,cb)=> {
      listeners.set(name+':'+args.eventName,cb);
      return Promise.resolve('callback:'+name+':'+args.eventName);
    },
    nativePromise:async(name,method,args)=> {
      calls.push({name,method,args});
      if (name==='Filesystem' && method==='readFile') throw new Error('No backup in disposable profile');
      if (name==='VasilyWidget' && method==='pin') return {ok:true};
      if (name==='VasilyWidget' && method==='placed') return {styles:['floppa']};
      if (name==='LocalNotifications' && method==='checkPermissions') return {display:'denied'};
      if (name==='LocalNotifications' && method==='getPending') return {notifications:[]};
      return {};
    }
  };
  document.addEventListener('DOMContentLoaded',()=>{
    document.documentElement.style.setProperty('--safe-area-inset-top','18px');
    document.documentElement.style.setProperty('--safe-area-inset-bottom','24px');
  },{once:true});
}"""
FIGURE="«Боярыня Морозова»"

def test(p,width,height):
    p.goto(BASE+"#/",wait_until="domcontentloaded")
    tour=p.get_by_role("dialog",name="Знакомство с приложением",exact=True)
    expect(tour.locator('[aria-label="Шаг 1"][aria-current="step"]')).to_be_visible(timeout=60000)
    assert tour.evaluate("(d)=>d instanceof HTMLDialogElement && d.open")
    p.wait_for_function("qaBridge.has('VasilyWidget','open') && qaBridge.has('App','backButton') && qaBridge.has('LocalNotifications','localNotificationActionPerformed')")
    # Android opens the surface chosen by the widget even if this is a fresh profile.
    p.evaluate("qaBridge.send('VasilyWidget','open',{route:'/widgets'})")
    p.wait_for_function("location.hash==='#/widgets'")
    expect(tour).to_be_visible()
    tour.locator(".skip").click()
    expect(tour).to_have_count(0)
    expect(p.get_by_role("heading",name="Виджеты Василия",exact=True)).to_be_visible()
    cells=p.locator(".grid .tile")
    expect(cells).to_have_count(12)
    assert all("Шлёпа" not in name for name in cells.all_inner_texts())
    cells.filter(has_text="Ждун").click()
    expect(p.get_by_role("heading",name="Ждун",exact=True)).to_be_visible()
    p.get_by_role("button",name="На главный экран",exact=True).click()
    p.wait_for_function("qaBridge.calls.some(c=>c.name==='VasilyWidget' && c.method==='pin' && c.args.style==='zhdun')")
    if OUT: p.screenshot(path=str(OUT/f"widgets-{width}.png"),animations="disabled")

    tabs=p.get_by_role("navigation",name="Разделы",exact=True)
    tabs.get_by_role("button",name="Профиль",exact=True).click()
    expect(p.get_by_role("button",name=re.compile("Виджеты Василия.*12 стилей"))).to_be_visible()
    p.get_by_role("button",name="Настройки",exact=True).click()
    opener=p.locator("button.link.tour").first
    opener.focus()
    opener.press("Enter")
    expect(tour).to_be_visible()
    tour.get_by_role("button",name="Шаг 10",exact=True).click()
    assert "Шлёпа" not in tour.inner_text()
    p.evaluate("qaBridge.send('App','backButton',{})")
    expect(tour.locator('[aria-label="Шаг 9"][aria-current="step"]')).to_be_visible()
    p.keyboard.press("Escape")
    expect(tour).to_have_count(0)
    expect(opener).to_be_focused()

    opener.click()
    p.evaluate("qaBridge.send('LocalNotifications','localNotificationActionPerformed',{notification:{extra:{route:'/course'}}})")
    p.wait_for_function("location.hash==='#/course'")
    tour.locator(".skip").click()
    expect(tour).to_have_count(0)
    expect(p.get_by_role("heading",name="Карта эпох",exact=True)).to_be_visible()
    p.get_by_role("button",name="Все эпохи",exact=True).click()
    p.locator(".atlas-index").get_by_role("button",name=re.compile("Смута и XVII")).click()
    lesson="Церковный раскол: Никон, Аввакум и старая вера"
    entry=p.get_by_role("link",name=re.compile(lesson))
    if not entry.count() or not entry.is_visible():
        for branch in p.locator(".branch-head").all():
            if branch.get_attribute("aria-expanded")!="true":
                branch.click()
                if entry.count() and entry.is_visible(): break
    entry.click()
    expect(p.get_by_role("heading",name=lesson,exact=True)).to_be_visible()
    p.get_by_role("button",name="Содержание урока",exact=True).click()
    p.get_by_role("dialog",name="Содержание урока",exact=True).locator(".toc-item").filter(has_text="Судьба старообрядчества").click()
    photo=p.locator("#sec-2").get_by_role("button",name="Открыть: "+FIGURE,exact=True)
    photo.scroll_into_view_if_needed()
    p.wait_for_function("Array.from(document.images).some(i=>i.complete&&i.src.includes('c-boyarynya-morozova')&&i.naturalWidth>0)")
    lab=p.url
    photo.tap()
    dlg=p.get_by_role("dialog",name=FIGURE,exact=True)
    close=dlg.get_by_role("button",name="Закрыть",exact=True)
    expect(close).to_be_focused()
    p.keyboard.press("Tab")
    zoom=dlg.get_by_role("button",name="Приблизить",exact=True)
    expect(zoom).to_be_focused()
    zoom.press("Enter")
    expect(dlg.get_by_role("button",name="Уменьшить",exact=True)).to_be_visible()
    p.keyboard.press("Escape")
    expect(dlg).to_have_count(0)
    expect(photo).to_be_focused()
    photo.tap()
    card=dlg.get_by_role("button",name="Карточка",exact=True)
    card.scroll_into_view_if_needed()
    measure=dlg.evaluate("""view=>{
      const b=e=>{const r=e.getBoundingClientRect();return Math.round(r.bottom);};
      const button=view.querySelector('.info button'), r=button.getBoundingClientRect();
      return {viewer:b(view),card:b(button),credit:b(view.querySelector('.credit')),
        tab:Math.round(document.querySelector('.tabbar .inner').getBoundingClientRect().top),
        hit:button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
    }""")
    assert measure["card"]<measure["tab"] and measure["credit"]<measure["tab"] and measure["hit"],measure
    if OUT: p.screenshot(path=str(OUT/f"figure-card-{width}.png"),animations="disabled")
    card.tap()
    sheet=p.locator(".sheet")
    expect(sheet.get_by_role("heading",name=FIGURE,exact=True)).to_be_visible()
    expect(dlg).to_have_count(0)
    p.evaluate("qaBridge.send('App','backButton',{})")
    expect(sheet).to_have_count(0)
    assert p.url==lab
    # Reopen through the same user control and follow the entity redirect.
    photo.tap()
    dlg.get_by_role("button",name="Карточка",exact=True).tap()
    sheet.get_by_role("button",name="Подробнее",exact=True).click()
    p.wait_for_function("location.hash==='#/entity/c-boyarynya-morozova'")
    p.go_back()
    expect(p.get_by_role("heading",name=lesson,exact=True)).to_be_visible()
    return {"size":[width,height],"coldWidgetRedirect":True,"notificationRedirect":True,
      "legacyHidden":True,"pinBridgeStyle":"zhdun","overviewTrapAndReturn":True,"figure":measure,"entityReturn":True}

with sync_playwright() as pw:
    for width,height in [(320,740),(390,844)]:
        browser=pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM") or None,
          args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
        ctx=browser.new_context(viewport={"width":width,"height":height},is_mobile=True,
          has_touch=True,locale="ru-RU",reduced_motion="reduce")
        ctx.add_init_script("("+BRIDGE+")()")
        ctx.route("**/*",lambda req:req.continue_() if urlsplit(req.request.url).netloc==LOCAL else req.abort())
        p=ctx.new_page();p.set_default_timeout(10000)
        errors=[];p.on("pageerror",lambda e: errors.append(getattr(e,"stack",None) or str(e)))
        try:
            result=test(p,width,height)
            assert not errors,errors
            print(json.dumps(result,ensure_ascii=False),flush=True)
        except Exception:
            if OUT: p.screenshot(path=str(OUT/f"diagnostic-{width}.png"),animations="disabled")
            print(errors,flush=True)
            raise
        finally:
            browser.close()
