"""Lesson artwork caption regression on a local Vite server.

Use the 1786 charter and Surikov lesson anchors (historical content or
equivalent temporary test fixture). Arguments: base URL, proof directory.
Set CHROMIUM to the browser binary when not using Playwright's download.
"""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
import json
import os
import re
import sys

BASE=(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173').rstrip('/')+'/'
PROOF=Path(sys.argv[2]) if len(sys.argv)>2 else None
CASES=[
    ('ustav','XVIII век','Культура XVIII века: от Ломоносова до Карамзина',
     'Образование, наука','#sec-0','Страница Устава народным училищам (1786)','ustav-narodnym-uchilishcham-1786',960,'с. 646'),
    ('surikov','Смута и XVII в.','Церковный раскол: Никон, Аввакум и старая вера',
     'Судьба старообрядчества','#sec-2','«Боярыня Морозова»','c-boyarynya-morozova',900,'Василий Иванович Суриков'),
]
RECTS="""v => {
  const box = el => {
    const b = el.getBoundingClientRect();
    const x = b.left + Math.min(20, b.width / 2);
    return { top: b.top, bottom: b.bottom, hit: el.contains(document.elementFromPoint(x, b.bottom - 3)) };
  };
  return { viewport: box(v), credit: box(v.querySelector('.credit')), card: box(v.querySelector('.info button')),
    tabTop: document.querySelector('.tabbar .inner').getBoundingClientRect().top,
    maxScroll: v.scrollHeight - v.clientHeight, width: document.documentElement.scrollWidth };
}"""
BACK="""async () => (await import('/src/core/router.svelte.ts')).router.handleHardwareBack()"""


def swipe(ctx,page,view):
    pixels=view['maxScroll']
    if pixels<2: return
    cdp=ctx.new_cdp_session(page)
    x=view['width']-24; y=view['viewport']['bottom']-9
    try:
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
        for i in range(1,9):
            cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y-(pixels+54)*i/8}]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        page.wait_for_function("""() => {
          const v=document.querySelector('.viewer');
          return v && v.scrollTop >= v.scrollHeight-v.clientHeight-2;
        }""",timeout=3000)
    finally:
        cdp.detach()


def main():
    if PROOF: PROOF.mkdir(parents=True,exist_ok=True)
    rows=[]
    with sync_playwright() as pw:
        for width,height,safe in [(320,740,0),(390,844,0),(320,740,24)]:
            launch={'executable_path':os.environ['CHROMIUM']} if 'CHROMIUM' in os.environ else {}
            with pw.chromium.launch(**launch) as browser:
                ctx=browser.new_context(viewport={'width':width,'height':height},screen={'width':width,'height':height},
                                        has_touch=True,is_mobile=True,device_scale_factor=2,reduced_motion='reduce',service_workers='block')
                ctx.add_init_script(f"""document.addEventListener('DOMContentLoaded',()=>{{
                    document.documentElement.style.setProperty('--safe-area-inset-bottom','{safe}px');
                    document.documentElement.style.setProperty('--safe-area-inset-top','{18 if safe else 0}px');
                }});""")
                ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(BASE) else r.abort('internetdisconnected'))
                p=ctx.new_page(); p.set_default_timeout(12000)
                errors=[]; p.on('pageerror',lambda e: errors.append(str(e)))
                for index,(key,period,lesson,section,sid,title,stem,nw,credit) in enumerate(CASES):
                    p.goto(BASE+'#/explore',wait_until='domcontentloaded',timeout=90000)
                    if index==0: p.locator('.tour .skip').first.click(timeout=65000)
                    p.get_by_role('button',name=re.compile('Весь курс')).click()
                    p.locator('.period-chips').get_by_role('button',name=period,exact=True).click()
                    p.get_by_text(lesson,exact=True).click()
                    expect(p.get_by_role('heading',name=lesson,exact=True)).to_be_visible(timeout=12000)
                    p.locator('.toc summary').click()
                    p.locator('.toc-list').get_by_text(re.compile(section)).click()
                    in_lesson=p.url
                    opener=p.locator(sid).get_by_role('button',name='Открыть: '+title,exact=True)
                    opener.scroll_into_view_if_needed()
                    p.wait_for_function("""q => Array.from(document.images).some(
                        i=>i.src.includes(q.stem)&&i.complete&&i.naturalWidth===q.width)""",arg={'stem':stem,'width':nw})
                    opener.tap()
                    dlg=p.get_by_role('dialog',name=title,exact=True)
                    close=dlg.get_by_role('button',name='Закрыть',exact=True)
                    zoom=dlg.get_by_role('button',name='Приблизить',exact=True)
                    expect(close).to_be_focused(); expect(zoom).to_be_visible()
                    p.keyboard.press('Tab'); expect(zoom).to_be_focused()
                    p.keyboard.press('Enter'); expect(dlg.get_by_role('button',name='Уменьшить',exact=True)).to_be_visible()
                    p.keyboard.press('Escape'); expect(dlg).to_have_count(0); expect(opener).to_be_focused()
                    opener.press('Enter'); expect(close).to_be_focused()
                    assert p.evaluate(BACK) and p.url==in_lesson
                    expect(dlg).to_have_count(0); expect(opener).to_be_focused()
                    opener.tap(); expect(close).to_be_focused()
                    p.evaluate('document.fonts.ready')
                    expect(dlg.locator('.credit')).to_contain_text(credit)
                    initial=dlg.evaluate(RECTS)
                    assert initial['width']==width,initial
                    swipe(ctx,p,initial)
                    end=dlg.evaluate(RECTS)
                    assert end['viewport']['bottom']<=end['tabTop']+.5,end
                    for part in ('credit','card'): assert end[part]['bottom']<end['tabTop'] and end[part]['hit'],end
                    if PROOF: p.screenshot(path=str(PROOF/f'{key}-{width}-safe{safe}-credit.png'),animations='disabled')
                    dlg.get_by_role('button',name='Карточка',exact=True).tap()
                    expect(dlg).to_have_count(0)
                    preview=p.locator('.sheet')
                    expect(preview.get_by_role('heading',name=title,exact=True)).to_be_visible()
                    expect(preview.get_by_role('button',name='Подробнее',exact=True)).to_be_visible()
                    assert p.url==in_lesson and p.evaluate(BACK)
                    expect(preview).to_have_count(0)
                    opener.tap(); expect(dlg).to_be_visible()
                    p.get_by_role('navigation',name='Разделы').get_by_role('button',name='Библиотека').tap()
                    expect(dlg).to_have_count(0)
                    assert urlsplit(p.url).fragment=='/library',p.url
                    rows.append({'figure':key,'width':width,'height':height,'safeBottom':safe,'initial':initial,'afterSwipe':end})
                    print(f'{key} {width}×{height} + safe {safe}: caption/card hit, zoom, Back/Escape and tab PASS',flush=True)
                assert not errors,errors
    if PROOF: (PROOF/'measurements.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':
    main()
