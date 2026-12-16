"""Prove lesson card reviews and the course marker either save together or all roll back."""
import argparse
import json
import os
from pathlib import Path
from time import perf_counter

from playwright.sync_api import expect, sync_playwright

from lesson_date_drill_runtime import COUNTS
from local_offline import context, offline_assets, serve

FIRST='l-c18-kultura'
SECOND='l-c18-obshchestvennaya-mysl'
PROBE=r"""() => {
    window.qaDate={count:0,failAt:0,failMarker:false,aborted:[],scopes:[]};
    const transaction=IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction=function(stores,mode,...rest) {
        const native=transaction.call(this,stores,mode,...rest);
        const names=typeof stores==='string'?[stores]:Array.from(stores);
        if(mode==='readwrite' && names.includes('reviews')) qaDate.scopes.push(names.sort());
        return native;
    };
    for (const action of ['put','add']) {
        const native=IDBObjectStore.prototype[action];
        IDBObjectStore.prototype[action]=function(...args) {
            const request=native.apply(this,args);
            let reason;
            if(this.name==='reviews' && ++qaDate.count===qaDate.failAt) reason='review';
            if(this.name==='kv' && args[0]?.key==='course-v1' && qaDate.failMarker) {
                qaDate.failMarker=false;reason='course marker';
            }
            if(reason) {
                const tx=this.transaction;
                request.addEventListener('success',()=>{qaDate.aborted.push(reason);tx.abort()},{once:true});
            }
            return request;
        };
    }
}"""
HOLD=r"""async()=>{
    const db=await new Promise((ok,no)=>{const r=indexedDB.open('stolypin');
        r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    const tx=db.transaction(['srs','reviews'],'readwrite'), store=tx.objectStore('srs');
    const done=new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error)});
    let released=false;const limit=performance.now()+12000;
    window.qaReleaseLesson=async()=>{released=true;await done;db.close()};
    await new Promise(ok=>{
        const keep=()=>{if(released||performance.now()>limit)return;
            const r=store.count();r.onsuccess=()=>{ok();keep()};};
        keep();
    });
}"""
COURSE=r"""async ids=>{
    const db=await new Promise((ok,no)=>{const r=indexedDB.open('stolypin');
        r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    try {return await new Promise((ok,no)=>{
        const r=db.transaction('kv').objectStore('kv').get('course-v1');
        r.onsuccess=()=>ok(ids.map(id=>!!r.result?.value?.[id]?.dates));r.onerror=()=>no(r.error);
    });} finally {db.close()}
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
        page.add_init_script(f'({PROBE})()')
        page.on('pageerror',lambda e: errors.append(str(e)))
        saving=page.get_by_role('status').filter(has_text='Сохраняем даты в карточки…')
        finished=page.get_by_text('Тренировка закончена',exact=True)
        finish=page.get_by_role('button',name='Закончить',exact=True)
        retry=page.get_by_role('button',name='Повторить сохранение',exact=True)
        failure=page.get_by_role('alert').filter(has_text='Не удалось сохранить даты')
        markers=lambda:page.evaluate(COURSE,[FIRST,SECOND])
        counts=lambda:page.evaluate(COUNTS)
        emit=lambda case,**data:print(json.dumps({'case':case,**data},ensure_ascii=False),flush=True)

        def start(id):
            page.goto(base+f'#/lesson/{id}/dates')
            expect(page.locator('main .node')).to_have_count(4)
            page.get_by_role('button',name='Запоминать',exact=True).click()
            expect(finish).to_be_visible()

        page.goto(base+'#/')
        page.locator('.tour .skip').first.click()
        expect(page.locator('main .hero[aria-busy="false"] .btn').first).to_be_visible()
        start(FIRST)
        empty=counts()
        assert empty['enrolled']==0 and markers()==[False,False]
        page.evaluate('qaDate.failAt=3')
        page.evaluate(HOLD)
        page.evaluate('qaDate.scopes=[]')
        try:
            finish.click()
            if opts.baseline:
                expect(finished).to_be_visible()
                assert page.evaluate('qaDate.count')==0
                emit('baselineClaimsDoneBeforeStorage',**empty)
            else:
                expect(saving).to_be_visible()
                expect(finished).to_have_count(0)
                expect(finish).to_have_count(0)
                page.wait_for_function('qaDate.scopes.length === 1',timeout=8000)
                assert page.evaluate('qaDate.scopes')==[['kv','reviews','srs']]
                if opts.proof:
                    page.screenshot(path=opts.proof,animations='disabled')
                emit('savingIsNotSuccess',scope=page.evaluate('qaDate.scopes')[0])
        finally:
            page.evaluate('qaReleaseLesson()')
        page.wait_for_function('qaDate.aborted.includes("review")')
        if opts.baseline:
            expect(finished).to_be_visible()
            rows=counts()
            assert rows['enrolled']==4 and rows['graded']==2 and rows['reviews']==2,rows
            assert markers()==[False,False]
            emit('baselinePartialSaveStillClaimsDone',**rows)
            browser.close()
            return

        expect(failure).to_be_visible()
        assert counts()==empty and markers()==[False,False]
        emit('reviewFailureRollsBackEnrollmentAndMarker',**counts())
        retry.click()
        expect(finished).to_be_visible()
        first=counts()
        assert first['enrolled']==first['graded']==first['reviews']==4 and markers()==[True,False],first
        emit('wholeLessonRetry',markers=markers(),**first)

        start(SECOND)
        page.evaluate('qaDate.failMarker=true')
        finish.click()
        expect(failure).to_be_visible()
        assert page.evaluate('qaDate.aborted')==['review','course marker']
        assert counts()==first and markers()==[True,False]
        emit('lateMarkerFailureRollsBackSecondLesson',markers=markers(),**counts())
        retry.click()
        expect(finished).to_be_visible()
        second=counts()
        assert second['enrolled']==second['graded']==second['reviews']==8 and markers()==[True,True],second
        page.reload(wait_until='domcontentloaded')
        page.get_by_role('button',name='Запоминать',exact=True).wait_for()
        assert counts()==second and markers()==[True,True] and not errors,errors
        emit('wholeSecondLessonSurvivesReopen',markers=markers(),**second)
        browser.close()


if __name__ == '__main__':
    main()
