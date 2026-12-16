"""Offline learner flow and real save contention through the mobile review UI."""
import argparse
import json
import os
from pathlib import Path
from time import perf_counter

from playwright.sync_api import TimeoutError, expect, sync_playwright

from local_offline import context, offline_assets, serve

SNAPSHOT = r"""async () => {
    const db = await new Promise((ok,no) => {const r=indexedDB.open('stolypin');
        r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error)});
    try {
        const tx=db.transaction(['reviews','activity','srs']);
        const read=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error)});
        const [reviews,days,srs]=await Promise.all(['reviews','activity','srs'].map(n=>read(tx.objectStore(n).getAll())));
        const sum=key=>days.reduce((a,x)=>a+(x[key]||0),0);
        return {reviews,recorded:sum('reviews'),xp:sum('xp'),newlyMarked:sum('newCards'),
            enrolled:srs.length, graded:srs.filter(r=>r.reps>0).map(r=>({id:r.id,reps:r.reps,state:r.state}))};
    } finally {db.close()}
}"""

LOCK_REVIEWS = r"""async () => {
    const db=await new Promise((ok,no)=>{const r=indexedDB.open('stolypin');
        r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error)});
    const tx=db.transaction(['srs','reviews'],'readwrite'), store=tx.objectStore('srs');
    let released=false;
    const until=performance.now()+12000;
    const done=new Promise((ok,no)=>{tx.oncomplete=ok; tx.onabort=()=>no(tx.error)});
    window.qaCardUnlock=async()=>{released=true; await done; db.close()};
    await new Promise(ok=>{
        const pump=()=>{
            if(released||performance.now()>until)return;
            const request=store.count(); request.onsuccess=()=>{ok();pump()};
        };
        pump();
    });
}"""

# Abort after a native request succeeds so the test checks rollback, not just a thrown mock.
TRACK_WRITES = r"""() => {
    window.qaReviewWrites={abort:null, attempts:[], aborted:[]};
    for (const action of ['add','put']) {
        const native=IDBObjectStore.prototype[action];
        IDBObjectStore.prototype[action]=function(...args) {
            const request=native.apply(this,args);
            qaReviewWrites.attempts.push(this.name);
            if(qaReviewWrites.abort===this.name) {
                qaReviewWrites.abort=null;
                const transaction=this.transaction, name=this.name;
                request.addEventListener('success',()=>{
                    qaReviewWrites.aborted.push(name);transaction.abort();
                },{once:true});
            }
            return request;
        };
    }
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dist', type=Path)
    parser.add_argument('--baseline', action='store_true')
    parser.add_argument('--proof', type=Path)
    opts = parser.parse_args()
    errors = []
    with serve(opts.dist) as base, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('PW_CHROMIUM'), args=[
            '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-proxy-server',
            '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        ])
        ctx = context(browser)
        offline_assets(ctx, base, opts.dist)
        page = ctx.new_page()
        page.set_default_timeout(10000)
        page.add_init_script(f'({TRACK_WRITES})()')
        page.on('pageerror', lambda e: errors.append(str(e)))
        snapshot = lambda: page.evaluate(SNAPSHOT)
        scene = page.locator('main .scene')
        reveal = page.get_by_role('button', name='Показать ответ', exact=True)
        good = page.locator('main .g.good')

        def goal(expected):
            expect(page.locator('main .remain')).to_contain_text(f'+{expected} опыта', timeout=5000)

        def wait_activity(expected):
            deadline = perf_counter() + 8
            row = snapshot()
            while row['recorded'] != expected and perf_counter() < deadline:
                page.wait_for_timeout(35)
                row = snapshot()
            return row

        def settle_awards():
            dialog = page.locator('.dialog.celebrate').first
            award = dialog.get_by_role('button', name='Служу Отечеству!', exact=True)
            for _ in range(5):
                if not award.is_visible():
                    break
                try:
                    title = dialog.get_attribute('aria-label',timeout=800)
                    award.focus(timeout=800)
                except TimeoutError:
                    if not award.is_visible():
                        break
                    raise
                page.keyboard.press('Enter')
                page.wait_for_function('title => document.querySelector(".dialog.celebrate")?.getAttribute("aria-label") !== title',
                                       arg=title,timeout=3000)

        def emit(case, **data):
            print(json.dumps({'case':case,**data}, ensure_ascii=False), flush=True)

        page.goto(base+'#/',wait_until='domcontentloaded')
        page.locator('.tour .skip').first.click()
        expect(page.locator('main .hero[aria-busy="false"] .btn').first).to_be_visible()
        page.get_by_role('navigation',name='Разделы').get_by_role('button',name='Практика',exact=True).click()
        page.get_by_role('button',name='Колоды',exact=True).click()
        page.locator('main .mini').first.click()
        deck_route = page.url
        page.get_by_role('button',name='Учить эту колоду',exact=True).click()
        page.get_by_role('button',name='Повторение',exact=True).click()
        scene.wait_for()
        if opts.proof:
            page.get_by_text('Добавлено в повторение:',exact=False).wait_for(state='hidden')
        seed = snapshot()
        assert seed['enrolled'] >= 20 and not seed['reviews'],seed
        first = page.locator('main .front .main').inner_text()

        scene.focus()
        page.keyboard.press('Enter')
        revealed = scene.get_attribute('aria-label') == 'Ответ'
        emit('focusedEnter',revealed=revealed)
        if opts.baseline:
            assert not revealed
            reveal.click()
        else:
            expect(scene).to_have_attribute('aria-label','Ответ')

        good.click(trial=True)
        b = good.bounding_box()
        x,y = b['x']+b['width']/2,b['y']+b['height']/2
        page.evaluate(LOCK_REVIEWS)
        started = perf_counter()
        try:
            page.touchscreen.tap(x,y)
            page.touchscreen.tap(x,y)
            if not opts.baseline:
                status=page.get_by_role('status').filter(has_text='Сохраняем оценку…')
                expect(status).to_be_visible()
                emit('visibleSaveFeedback',ms=round(1000*(perf_counter()-started),1))
                for button in page.locator('main .g').all():
                    expect(button).to_be_disabled()
                page.keyboard.press('3')
        finally:
            page.evaluate('qaCardUnlock()')
        expect(reveal).to_be_visible()
        goal(4 if opts.baseline else 2)
        count = 2 if opts.baseline else 1
        after = wait_activity(count)
        assert len(after['reviews']) == after['recorded'] == after['newlyMarked'] == count,after
        # e765aa4 grades the same stale snapshot on both taps: duplicate logs and XP,
        # but a single persisted rep. The fixed path also has one row/rep/award, not two.
        assert len(after['graded'])==1 and after['graded'][0]['reps']==1,after
        assert {r['cardId'] for r in after['reviews']} == {after['graded'][0]['id']},after
        assert after['xp']==2*count and after['enrolled']==seed['enrolled'],after
        emit('realDoubleTap',first=first,next=page.locator('main .front .main').inner_text(),**after)
        if opts.baseline:
            browser.close()
            return

        settle_awards()
        reveal.click()
        # A canceled gesture after crossing the threshold must not become a rating.
        scene.scroll_into_view_if_needed()
        box=scene.bounding_box()
        x,y=round(box['x']+70),round(max(50,min(680,box['y']+140)))
        cdp=ctx.new_cdp_session(page)
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+150,'y':y}]})
        expect(page.locator('main .stamp.ok')).to_be_visible()
        cdp.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]})
        expect(page.locator('main .stamp.ok')).to_be_hidden()
        expect(scene).to_have_attribute('aria-label','Ответ')
        assert snapshot()==after
        emit('canceledSwipe',canceled=True)

        # Native Enter on a focused rating activates that button; its first write is rolled back.
        page.evaluate("qaReviewWrites.abort='reviews'")
        before_prompt=page.locator('main .front .main').inner_text()
        good.focus()
        page.keyboard.press('Enter')
        expect(page.get_by_role('alert').filter(has_text='Не удалось сохранить оценку')).to_be_visible()
        expect(scene).to_have_attribute('aria-label','Ответ')
        expect(good).to_be_enabled()
        assert page.locator('main .front .main').inner_text()==before_prompt
        assert page.evaluate('qaReviewWrites.aborted')==['reviews'] and snapshot()==after
        if opts.proof:
            good.click(trial=True)
            page.evaluate(LOCK_REVIEWS)
            try:
                good.click()
                expect(page.get_by_role('status').filter(has_text='Сохраняем оценку…')).to_be_visible()
                page.screenshot(path=opts.proof,animations='disabled')
            finally:
                page.evaluate('qaCardUnlock()')
        else:
            good.click()
        expect(reveal).to_be_visible()
        goal(4)
        retried=snapshot()
        assert len(retried['reviews'])==2 and retried['recorded']==2 and retried['xp']==4,retried
        assert retried['reviews'][0]['cardId']!=retried['reviews'][1]['cardId'],retried
        emit('rollbackAndRetry',**retried)

        settle_awards()
        reveal.click()
        page.evaluate("qaReviewWrites.abort='activity'")
        good.click()
        expect(page.get_by_text('Ответ сохранён, но опыт не обновился.',exact=True)).to_be_visible()
        expect(reveal).to_be_visible()
        goal(4)
        partial=snapshot()
        assert len(partial['reviews'])==3 and partial['recorded']==2 and partial['xp']==4,partial
        assert page.evaluate('qaReviewWrites.aborted')==['reviews','activity']
        emit('committedReviewWhenXpFails',**partial)
        settle_awards()
        # A failed daily activity request must not poison the writer for the next answer.
        before_activity_attempts = page.evaluate("qaReviewWrites.attempts.filter(n=>n==='activity').length")
        reveal.click()
        good.click()
        expect(reveal).to_be_visible()
        continued = wait_activity(3)
        activity_attempts = page.evaluate("qaReviewWrites.attempts.filter(n=>n==='activity').length")
        emit('nextRatingAfterXpFailure', activityAttempts=activity_attempts-before_activity_attempts, **continued)
        assert len(continued['reviews'])==4 and continued['recorded']==3 and continued['xp']==6,continued
        assert len({review['cardId'] for review in continued['reviews']})==4,continued
        assert activity_attempts==before_activity_attempts+1
        goal(6)
        settle_awards()
        page.get_by_role('button',name='Закрыть',exact=True).click()
        expect(page).to_have_url(deck_route)
        page.reload(wait_until='domcontentloaded')
        page.get_by_role('button',name='Повторение',exact=True).wait_for()
        assert snapshot()==continued and not errors,errors
        emit('reopened',reviews=len(continued['reviews']),xp=continued['xp'])
        browser.close()


if __name__ == '__main__':
    main()
