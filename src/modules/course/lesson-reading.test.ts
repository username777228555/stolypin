import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { BookMeta } from '$lib/core/db';
import type { SourceItem } from '$lib/core/content/schema';
import type { CoreBook, GuideItem } from '$lib/core/guides';
import { matchShelfBook, parseGuideTitle, recommendationsForLesson } from './lesson-reading';

const SHELF: BookMeta[] = [
  {
    id: 'b-lieven',
    title: 'Россия против Наполеона. Битва за Европу, 1807–1814',
    author: 'Ливен Д.',
    format: 'pdf',
    fileName: 'Россия_против_Наполеона_Д_Ливен.pdf',
    size: 1024,
    addedAt: 1,
    progress: 0.35,
  },
  {
    id: 'b-yanin',
    title: 'Очерки истории средневекового Новгорода',
    author: 'В. Л. Янин',
    format: 'epub',
    fileName: 'yanin-novgorod.epub',
    size: 512,
    addedAt: 2,
    progress: 0.6,
  },
];

describe('lesson-reading', () => {
  it('parses Russian author + title strings from reading.json cleanly', () => {
    assert.deepEqual(parseGuideTitle('Скрынников Р.Г. Михаил Романов'), {
      who: 'Скрынников Р.Г.',
      work: 'Михаил Романов',
    });
    assert.deepEqual(parseGuideTitle('В. Л. Янин. Новгородские грамоты'), {
      who: 'В. Л. Янин',
      work: 'Новгородские грамоты',
    });
  });

  it('matches monographs against books imported onto the Library shelf', () => {
    const m1 = matchShelfBook({ who: 'Д. Ливен', work: 'Россия против Наполеона' }, SHELF);
    assert.equal(m1?.id, 'b-lieven');

    const m2 = matchShelfBook({ who: 'Янин В.Л.', work: 'Очерки истории средневекового Новгорода' }, SHELF);
    assert.equal(m2?.id, 'b-yanin');

    const miss = matchShelfBook({ who: 'П. А. Зайончковский', work: 'Отмена крепостного права в России' }, SHELF);
    assert.equal(miss, undefined);
  });

  it('prioritizes explicit lesson.reading and links imported Library books directly', () => {
    const catalogSources: SourceItem[] = [
      {
        id: 's-book-liven',
        title: 'Россия против Наполеона. Битва за Европу, 1807–1814',
        kind: 'literature',
        period: 'c19',
        authorName: 'Ливен Д.',
        excerpt: 'Монография о противостоянии России и Наполеона в 1807–1814 гг.',
      },
      {
        id: 's-book-gregory',
        title: 'Экономический рост Российской империи',
        kind: 'literature',
        period: 'c19',
        authorName: 'Грегори П.',
        excerpt: 'Экономический рост конца XIX века.',
      },
    ];
    const coreBooks: CoreBook[] = [
      { author: 'Корнилов А.А.', title: 'Курс истории России XIX века', periods: ['c19'], detail: 'Классический курс' },
    ];
    const guideRead: GuideItem[] = [];

    const recs = recommendationsForLesson({
      lesson: {
        title: 'Отечественная война 1812 года и заграничные походы',
        period: 'c19',
        sections: [{ title: 'Бородинское сражение и Тарутинский манёвр', text: '' }],
        literature: [{ who: 'Д. Ливен', work: 'Россия против Наполеона' }],
        reading: [
          {
            who: 'Д. Ливен',
            work: 'Россия против Наполеона. Битва за Европу, 1807–1814',
            chapters: 'гл. 5–7',
            why: 'Лучший современный разбор логистики, стратегии и роли русской кавалерии в 1812 г.',
          },
        ],
      },
      coreBooks,
      guideRead,
      catalogSources,
      shelfBooks: SHELF,
    });

    assert.equal(recs.length, 1);
    assert.equal(recs[0]?.origin, 'lesson');
    assert.equal(recs[0]?.chapters, 'гл. 5–7');
    assert.equal(recs[0]?.bookId, 'b-lieven');
    assert.equal(recs[0]?.bookProgress, 0.35);
  });

  it('auto-matches topical monographs from biblioteka and guides when lesson.reading is omitted', () => {
    const coreBooks: CoreBook[] = [
      { author: 'Янин В.Л.', title: 'Очерки истории средневекового Новгорода', periods: ['udel'], detail: 'Классика по Новгороду' },
      { author: 'Горский А.А.', title: 'Русское Средневековье', periods: ['udel'], detail: 'Общий синтез' },
    ];
    const recs = recommendationsForLesson({
      lesson: {
        title: 'Новгородская республика',
        period: 'udel',
        sections: [{ title: 'Вече, посадник и берестяные грамоты', text: '' }],
      },
      coreBooks,
      guideRead: [],
      catalogSources: [],
      shelfBooks: SHELF,
    });
    assert.ok(recs.length >= 2);
    assert.equal(recs[0]?.who, 'Янин В.Л.');
    assert.equal(recs[0]?.bookId, 'b-yanin');
  });
});
