"""Start real same-year and distinct-year lessons in packaged offline production Chromium."""
import argparse
import json
import os
from pathlib import Path
from time import perf_counter

from playwright.sync_api import expect, sync_playwright

from local_offline import context, offline_assets, serve

SAME_YEAR='l-revolution-fevral'
DISTINCT_YEARS='l-c18-kultura'
COUNTS=r"""async () => {
    const db=await new Promise((ok,no)=>{const r=indexedDB.open('stolypin');
        r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    try {
        const tx=db.transaction(['srs','reviews','answers']);
        const read=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
        const [cards,reviews,answers]=await Promise.all([
            read(tx.objectStore('srs').getAll()),read(tx.objectStore('reviews').getAll()),read(tx.objectStore('answers').count()),
        ]);
        return {enrolled:cards.filter(r=>r.deck==='lessons').length,graded:cards.filter(r=>r.deck==='lessons'&&r.reps===1).length,
            reviews:reviews.length,good:reviews.filter(r=>r.rating===3).length,hard:reviews.filter(r=>r.rating===2).length,answers};
    } finally {db.close()}
}"""


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dist',type=Path)
    parser.add_argument('--baseline',action='store_true')
    parser.add_argument('--proof',type=Path)
    opts=parser.parse_args()
    errors=[]
    with serve(opts.dist) as base,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('PW_CHROMIUM'),args=[
            '--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server',
            '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        ])
        ctx=context(browser)
        offline_assets(ctx,base,opts.dist)
        page=ctx.new_page()
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e: errors.append(str(e)))
        emit=lambda case,**data:print(json.dumps({'case':case,**data},ensure_ascii=False),flush=True)
        page.goto(base+'#/')
        page.locator('.tour .skip').first.click()
        expect(page.locator('main .hero[aria-busy="false"] .btn').first).to_be_visible()
        page.goto(base+f'#/lesson/{SAME_YEAR}/dates')
        expect(page.locator('main .node')).to_have_count(7)
        page.get_by_role('button',name='Запоминать',exact=True).click()
        finish=page.get_by_role('button',name='Закончить',exact=True)
        if opts.baseline:
            deadline=perf_counter()+4
            while not errors and perf_counter()<deadline:
                page.wait_for_timeout(30)
            assert any('each_key_duplicate' in error for error in errors),errors
            expect(finish).to_have_count(0)
            emit('baselineCrashesOnRepeatedVisibleYear',errors=errors)
            browser.close()
            return

        expect(finish).to_be_visible()
        expect(page.get_by_text('1 из 7',exact=True)).to_be_visible()
        expect(page.locator('main .chip-m')).to_have_count(0)
        recalls=0
        for index in range(8):
            prompt=page.locator('main .prompt').inner_text()
            assert 'год' in prompt or 'Ещё раз' in prompt,prompt
            recalls+=int('Ещё раз' in prompt)
            for digit in ('1600' if index==0 else '1917'):
                page.locator('main .pad').get_by_role('button',name=digit,exact=True).click()
            page.get_by_role('button',name='Проверить',exact=True).click()
            expect(page.locator('main .fb .v')).to_contain_text('Неверно' if index==0 else 'Верно')
            page.get_by_role('button',name='Готово' if index==7 else 'Дальше',exact=True).click()
        expect(page.get_by_text('Даты урока запомнены',exact=True)).to_be_visible()
        deadline=perf_counter()+8
        results=page.evaluate(COUNTS)
        while results['graded']!=7 and perf_counter()<deadline:
            page.wait_for_timeout(35)
            results=page.evaluate(COUNTS)
        assert recalls==1 and results=={'enrolled':7,'graded':7,'reviews':7,'good':6,'hard':1,'answers':8},(recalls,results)
        emit('sameYearAllSevenPracticedAndPersisted',retryPrompts=recalls,**results)
        page.goto(base+'#/cards')
        expect(page.get_by_role('button',name='Даты уроков')).to_contain_text('7')

        page.goto(base+f'#/lesson/{DISTINCT_YEARS}/dates')
        page.get_by_role('button',name='Запоминать',exact=True).click()
        expect(page.get_by_role('heading',name='Соедините события с годами',exact=True)).to_be_visible()
        chips=page.locator('main .chip-m')
        expect(chips).to_have_count(4)
        labels=chips.all_inner_texts()
        assert len(set(labels))==4,labels
        if opts.proof:
            page.screenshot(path=opts.proof,animations='disabled')
        for chip in chips.all():
            chip.click()
        page.get_by_role('button',name='Проверить',exact=True).click()
        page.get_by_role('button',name='Дальше',exact=True).click()
        expect(page.get_by_role('heading',name='Расположите события по годам начала',exact=True)).to_be_visible()
        expect(page.locator('main .list .item')).to_have_count(4)
        assert not errors,errors
        emit('distinctYearsStillMatchAndOrder',uniqueMatchLabels=len(set(labels)),orderItems=4)
        browser.close()


if __name__ == '__main__':
    main()
