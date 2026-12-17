/** Four researched reproductions. Reuse the shipped event art without changing the course pool. */
export interface VisualSourceRecord {
  id: string;
  genre: string;
  heading: string;
  media: { kind: 'local'; file: 'bilibin-donkey' } | { kind: 'event'; id: string; path: string };
  alt: string;
  prompt: string;
  title: string;
  date: string;
  context: string;
  limit: string;
  credit: string;
  rights: string;
  sourceLabel: string;
  sourceHref: string;
  imageHref: string;
}
const zelenskyTitle = 'Чтобы больше иметь — надо больше производить. Чтобы больше производить — надо больше знать.jpg';
const commonsFile = (name: string) => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(name.replaceAll(' ', '_'));

export const VISUAL_SOURCE_COLLECTION: readonly VisualSourceRecord[] = [
  {
    id: 'bilibin-donkey-1906',
    genre: 'Карикатура',
    heading: 'Торжественная рамка',
    media: { kind: 'local', file: 'bilibin-donkey' },
    alt: 'Чёрно-белый рисунок: осёл в сияющем круге. Вокруг него геральдическое обрамление с занавесями и двумя крылатыми фигурами.',
    prompt: 'Какие две детали делают рисунок похожим на парадное изображение? Что превращает этот образ в насмешку?',
    title: 'Иван Билибин. «Осёл»',
    date: '1906 · «Жупел», № 3, с. 7',
    context: 'Занавеси, лучи и геральдические фигуры создают торжественную рамку; на месте парадного героя оказался осёл. В каталоге Донской государственной публичной библиотеки рисунок описан как сатира на Николая II.',
    limit: 'Контраст можно увидеть на рисунке. Чтобы назвать адресата насмешки и связать её с конкретным временем, нужны номер журнала и исторический контекст, а не только изображение осла.',
    credit: 'И. Я. Билибин; журнальная иллюстрация. Репродукция Wikimedia Commons (загрузка Shakko).',
    rights: 'Общественное достояние (PD-Art, Public Domain Mark 1.0)',
    sourceLabel: 'Донская ГПБ: номер журнала',
    sourceHref: 'https://vivaldi.dspl.ru/pm0000480/details',
    imageHref: commonsFile('Ivan Bilibin 044.jpeg'),
  },
  {
    id: 'zelensky-literacy-poster',
    genre: 'Агитационный плакат',
    heading: 'Книга и серп',
    media: { kind: 'event', id: 'e-likvidatsiya-negramotnosti', path: 'images/events/e-likvidatsiya-negramotnosti.webp' },
    alt: 'Плакат: рука с серпом над раскрытой книгой; крупные печатные лозунги сверху и снизу связывают знание с производством.',
    prompt: 'К какому действию плакат с книгой и серпом подталкивает зрителя? Чем призыв отличается от отчёта о результате?',
    title: 'Александр Зеленский. «Чтобы больше иметь — надо больше производить…»',
    date: 'Около 1920 · Петроград, Наркомзем (каталожная дата [1920])',
    context: 'Книга обозначает учёбу, серп — сельский труд. Плакат предлагает связать грамотность с производительностью и убеждает зрителя учиться.',
    limit: 'Это свидетельство о том, как и для кого объясняли пользу обучения, а не отчёт о том, сколько людей действительно научились читать.',
    credit: 'А. Н. Зеленский; издатель Наркомзем, экземпляр Российской государственной библиотеки.',
    rights: 'Общественное достояние (PD-Russia-expired)',
    sourceLabel: 'РГБ: экземпляр № 01006706637',
    sourceHref: 'https://dlib.rsl.ru/viewer/01006706637',
    imageHref: commonsFile(zelenskyTitle),
  },
  {
    id: 'north-pole-postage-1938',
    genre: 'Почтовая марка',
    heading: 'Полярники на борту',
    media: { kind: 'event', id: 'e-severnyy-polyus-1', path: 'images/events/e-severnyy-polyus-1.webp' },
    alt: 'На печатном поле показаны четверо людей на борту. Сверху напечатано «Почта СССР», внизу — номинал 30 копеек.',
    prompt: 'Какие две надписи позволяют отличить марку от портрета полярников? Что датирует год выпуска: саму марку или начало экспедиции?',
    title: 'Почта СССР. «Герои-полярники на борту парохода», ЦФА № 604',
    date: '1938 · 30 копеек; станция начала работу в 1937 году',
    context: 'Надпись «Почта СССР» обозначает почтового эмитента, «30 коп.» — стоимость оплаты. Марка серии 1938 года напоминала о завершении работы станции; началась она годом раньше.',
    limit: 'Это почтовая миниатюра, а не фотография. Из неё нельзя установить точную дату начала экспедиции или без другого источника назвать судно на рисунке.',
    credit: 'Почта СССР; рисунок Ивана Дубасова. Приведено полное печатное поле с номиналом и наименованием.',
    rights: 'Официальный знак почтовой оплаты (PD-RU-exempt)',
    sourceLabel: 'Президентская библиотека: материалы станции',
    sourceHref: 'https://www.prlib.ru/item/1618540',
    imageHref: commonsFile('1938 CPA 604 picture.jpg'),
  },
  {
    id: 'petrine-reform-coin-2004',
    genre: 'Памятная монета',
    heading: 'Два изображения на реверсе',
    media: { kind: 'event', id: 'e-denezhnaya-reforma-petra-i', path: 'images/events/e-denezhnaya-reforma-petra-i.webp' },
    alt: 'Круглая серебристая монета с надписью в память о денежной реформе. В золотистой вставке видны портрет и двуглавый орёл.',
    prompt: 'Какая надпись выдаёт памятный выпуск? Что на нём воспроизвели с монеты петровского времени?',
    title: 'Банк России. 25 рублей «300-летие денежной реформы Петра I»',
    date: 'Выпуск 2004 года · изображения рубля 1704 года',
    context: 'На реверсе юбилейного выпуска 2004 года помещены рельефы двух сторон рубля 1704 года. Номинал памятной монеты — 25 рублей; её собственный год выпуска читается на аверсе, которого здесь нет.',
    limit: 'Это отдельная памятная монета, а не рубль, ходивший при Петре. По этой стороне можно изучать современную память о реформе, а не устройство всего денежного обращения XVIII века.',
    credit: 'Банк России; А. В. Бакланов (художник), И. С. Комшилов (скульптор), Санкт-Петербургский монетный двор.',
    rights: 'Официальный денежный знак (PD-RU-exempt); полный реверс',
    sourceLabel: 'Банк России: № 5615-0001, обе стороны',
    sourceHref: 'https://www.cbr.ru/cash_circulation/memorable_coins/coins_base/ShowCoins/?cat_num=5615-0001',
    imageHref: commonsFile('RR5615-0001R.gif'),
  },
];

/** Curated attribution applies only to the reviewed built-in file. */
export function matchesReviewedVisualAsset(
  media: Extract<VisualSourceRecord['media'], { kind: 'event' }>,
  pack: { source: 'builtin' | 'user'; dir?: string } | undefined,
  image?: string,
): boolean {
  return pack?.source === 'builtin' && pack.dir === 'osnova' && image === media.path;
}
