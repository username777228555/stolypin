import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { entryAt, planWidgets, type WidgetInput } from '../../src/modules/widgets/plan';
import { SCENES, STYLES, SCENE_IDS } from '../../src/modules/widgets/scenes';

const lesson = { id: 'l-c18-kultura', title: 'Культура XVIII века', minutes: 7 };
const value: WidgetInput = {
  now: new Date(2026, 11, 16, 18), studiedToday: false, streak: 3, xp: 0, goal: 50,
  cardsByDay: [1, 0], lessonByDay: [undefined, lesson], next: lesson, quiz: [], fact: [],
};

test('only active widget styles are offered; archived art remains available to the lab', () => {
  assert.equal(STYLES.length, 12);
  assert.equal(STYLES[0], 'live');
  assert.equal(SCENE_IDS.length, 11);
  assert.ok(!STYLES.some((s: string) => s === 'floppa'));
  assert.equal(SCENES.floppa.id, 'floppa');
});

test('every emitted Live scene and style is active, including past Floppa contexts', () => {
  for (let d = 0; d < 14; d++) for (const xp of [0, 25, 50, 75]) {
    const plan = planWidgets({
      ...value, now: new Date(2026, 11, 16 + d, 18), xp, studiedToday: xp > 0,
      sinceStudy: xp > 0 ? 0 : d,
    });
    assert.deepEqual(Object.keys(plan.styles), STYLES);
    assert.ok(plan.styles.live.scene!.every((s) => SCENE_IDS.includes(s)));
    assert.ok(plan.styles.live.say.every((s) => !/шл[её]па/i.test(s)));
    assert.ok(SCENE_IDS.includes(entryAt(plan, 'live', value.now.getTime()).scene));
  }
});

test('Android keeps the original provider and advertises only the normal Live artwork', () => {
  const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  const provider = manifest.match(/<receiver\s+android:name="\.widget\.VasilyWidget\$Floppa"[\s\S]*?<\/receiver>/)?.[0];
  assert.ok(provider);
  assert.match(provider, /android:exported="false"/);
  assert.match(provider, /android:label="@string\/widget_live"/);
  assert.match(provider, /android\.appwidget\.action\.APPWIDGET_UPDATE/);
  assert.match(provider, /android:resource="@xml\/widget_floppa"/);
  const metadata = readFileSync('android/app/src/main/res/xml/widget_floppa.xml', 'utf8');
  assert.match(metadata, /android:widgetFeatures="hide_from_picker"/);
  assert.match(metadata, /android:previewImage="@drawable\/wgp_live"/);
  assert.doesNotMatch(metadata, /@drawable\/wgp_floppa/);
});
