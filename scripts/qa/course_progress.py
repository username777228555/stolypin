"""IndexedDB races and the lesson's «Даты урока» badge. Run pnpm dev, then python3 scripts/qa/course_progress.py."""
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get("BASE", "http://127.0.0.1:5173/")
ORIGIN = urlsplit(BASE).netloc

DATABASE_TEST = """async () => {
    const { db } = await import('/src/core/db.ts');
    const { kb } = await import('/src/core/content/kb.svelte.ts');
    const {
        courseState, lessonAt, lessonDatesDone, lessonRecalled, lessonFinished,
        lessonSession, saveLessonSession,
    } = await import('/src/modules/course/progress.ts');
    const DAY = 86_400_000;
    const passed = 'qa-finished';
    const cols = ['qa-course-a', 'qa-course-b'];
    const ids = Array.from({ length: 35 }, (_, i) => 'qa-session-' + i);
    const draft = (ts, shown = 1) => ({ shown, phase: 'read', scores: { w0: 1 }, ts });
    const results = {};
    await Promise.all([
        lessonAt(cols[0], 2), lessonDatesDone(cols[0]), lessonRecalled(cols[0], 0.75),
        lessonAt(cols[1], 3),
    ]);
    const state = await courseState();
    results.parallelMilestones = {
        section: state[cols[0]]?.at ?? null,
        dates: !!state[cols[0]]?.dates,
        recall: state[cols[0]]?.recall?.share ?? null,
        otherLesson: state[cols[1]]?.at ?? null,
    };

    await Promise.all(ids.map((id, i) => saveLessonSession(id, draft(i + 1))));
    const drafts = await Promise.all(ids.map((id) => lessonSession(id)));
    results.retained = drafts.flatMap((session, i) => session ? [i] : []);

    await lessonDatesDone(passed);
    await lessonRecalled(passed, 0.5);
    await lessonAt(passed, 4);
    await saveLessonSession(passed, draft(Date.now()));
    const other = 'qa-other-draft';
    const [first] = await Promise.all([
        lessonFinished(passed, 0.9), saveLessonSession(other, draft(Date.now(), 3)),
    ]);
    await lessonAt(passed, 8);
    const finished = (await courseState())[passed];
    results.completed = {
        dates: !!finished?.dates, recall: finished?.recall?.share ?? null,
        readingPositionCleared: finished?.at === undefined,
        onlyOwnDraftCleared: !(await lessonSession(passed)) && (await lessonSession(other))?.shown === 3,
    };
    function interval(record, days, since) {
        return record.due >= since + days * DAY && record.due <= Date.now() + days * DAY;
    }
    const before = Date.now();
    const retry = await lessonFinished(passed, 0.59);
    const week = await lessonFinished(passed, 0.6);
    const month = await lessonFinished(passed, 1);
    const last = await lessonFinished(passed, 1);
    results.reviewSteps = first.step === 0 && first.due === first.done + 2 * DAY &&
        retry.step === 0 && interval(retry, 2, before) && week.step === 1 && interval(week, 7, before) &&
        month.step === 2 && interval(month, 21, before) && last.step === 3 && last.due === undefined;

    const failed = 'qa-rollback';
    await lessonAt(failed, 2);
    await saveLessonSession(failed, draft(Date.now()));
    const failClear = (_changes, key) => {
        if (key === 'lesson-session-v1') throw new Error('test: storage write failed');
    };
    db.kv.hook('updating', failClear);
    try {
        await lessonFinished(failed, 0.7);
        results.rolledBack = false;
    } catch {
        const after = (await courseState())[failed];
        results.rolledBack = !after?.done && after?.at === 2 && !!(await lessonSession(failed));
    } finally {
        db.kv.hook('updating').unsubscribe(failClear);
    }
    const lesson = kb.lessons.find((item) => item.sections.length && item.dates?.length);
    return { ...results, lessonId: lesson.id };
}"""


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("PW_CHROMIUM"),
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        )
        context = browser.new_context(viewport={"width": 390, "height": 844}, locale="ru-RU")
        def allow_local(route):
            if urlsplit(route.request.url).netloc == ORIGIN and route.request.resource_type not in {"image", "media", "font"}:
                route.continue_()
            else:
                route.abort()

        context.route("**/*", allow_local)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.goto(BASE + "#/course", wait_until="networkidle", timeout=90_000)
        skip = page.locator(".tour .skip")
        if skip.count():
            skip.click()
        page.get_by_role("heading", name="Курс", exact=True).wait_for(timeout=45_000)
        actual = page.evaluate(DATABASE_TEST)
        lesson_id = actual.pop("lessonId")
        print(actual, flush=True)

        # The real dates screen persists this completion; the lesson's final check clears only its draft.
        page.goto(BASE + f"#/lesson/{lesson_id}/dates")
        page.get_by_role("button", name="Запоминать", exact=True).click()
        page.get_by_role("button", name="Закончить", exact=True).click()
        page.wait_for_function(
            """async id => {
                const { courseState } = await import('/src/modules/course/progress.ts');
                return Boolean((await courseState())[id]?.dates);
            }""", arg=lesson_id,
        )
        await_finish = """async id => {
            const { lessonFinished } = await import('/src/modules/course/progress.ts');
            await lessonFinished(id, 1);
        }"""
        page.evaluate(await_finish, lesson_id)
        page.close()
        page = context.new_page()  # a fresh reader, but the same persisted IndexedDB
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.goto(BASE + f"#/lesson/{lesson_id}", wait_until="domcontentloaded")
        page.get_by_role("button", name="Открыть текст", exact=True).click()
        done = page.locator("#final .steps li.done").filter(has_text="Даты урока")
        badge = done.count() == 1
        print("Dates badge after completing the lesson:", badge, flush=True)
        if path := os.environ.get("QA_SCREENSHOT"):
            page.locator("#final .card").first.screenshot(path=path)
        expect(page.get_by_role("button", name="Пройти проверку", exact=True).last).to_be_visible()
        assert actual == {
            "parallelMilestones": {"section": 2, "dates": True, "recall": 0.75, "otherLesson": 3},
            "retained": list(range(5, 35)),
            "completed": {"dates": True, "recall": 0.5, "readingPositionCleared": True, "onlyOwnDraftCleared": True},
            "reviewSteps": True,
            "rolledBack": True,
        }, actual
        assert badge, "The lesson lost its «Даты урока» checkmark"
        assert not errors, errors
        browser.close()


if __name__ == "__main__":
    main()
