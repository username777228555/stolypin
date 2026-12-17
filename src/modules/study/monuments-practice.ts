import type { ImageInfo } from '$lib/core/content/schema';

// The four pictures are already in the XVIII-century course. These descriptions
// name visible details, not the building or the architect, before the answer.
export const MONUMENTS = {
  'c-petropavlovskiy-sobor': {
    architect: 'Доменико Трезини',
    question: 'Какое здание построено по проекту Доменико Трезини?',
    alt: 'Высокая ярусная колокольня с тонким золочёным шпилем над невысоким зданием.',
    evidence: 'На снимке ярусная колокольня поднимается над продольным корпусом собора. Длинный тонкий шпиль, а не только золочение, отличает силуэт от трёх дворцов.',
    limit: 'По силуэту нельзя установить автора проекта или отделить первоначальные детали от поздних восстановлений.',
    source: 'https://spbmuseum.ru/exhibits_and_exhibitions/permanent_displays/1316/',
    sourceName: 'Государственный музей истории Санкт-Петербурга',
  },
  'c-zimniy-dvorets': {
    architect: 'Франческо Бартоломео Растрелли',
    question: 'Какой дворец спроектировал Франческо Бартоломео Растрелли?',
    alt: 'Протяжённый фасад с белыми колоннами, тремя центральными арками и скульптурами вдоль крыши.',
    evidence: 'Фасад разбит выступами и частым ритмом колонн; центр выделяют три арки, а линию крыши — ряд скульптур.',
    limit: 'Сегодняшняя окраска фасада и флаг не датируют здание. Проект дворца подтверждает музейный источник.',
    source: 'https://www.hermitagemuseum.org/explore/buildings/building_B10?lng=ru',
    sourceName: 'Государственный Эрмитаж',
  },
  'c-tavricheskiy-dvorets': {
    architect: 'Иван Старов',
    question: 'Какое здание спроектировал Иван Старов?',
    alt: 'Прямой портик с треугольным фронтоном; за ним низкий широкий купол и по сторонам ровные корпуса.',
    evidence: 'Прямой портик с треугольным фронтоном закрывает вход, над центральной частью возвышается широкий купол. На снимке Сената, напротив, колонны идут по кривой ротонды.',
    limit: 'Портики и купола есть у разных архитекторов. Авторство Старова устанавливают по истории постройки, а не по одному признаку на фото.',
    source: 'https://testreg.iacis.ru/deyatelnost/nauchno-issledovatelskaya_deyatelnost/istoriya_tavricheskogo_dvortca',
    sourceName: 'История здания: МПА СНГ',
  },
  'c-senatskiy-dvorets': {
    architect: 'Матвей Казаков',
    question: 'Какое здание спроектировал Матвей Казаков?',
    alt: 'Внутренний двор с обращённой к нему круглой колоннадой под куполом и двумя боковыми крыльями.',
    evidence: 'Из двора видна ротонда: колонны стоят по кривой, над ними купол. Боковые корпуса сходятся к ней под углом.',
    limit: 'Купол можно увидеть и на другом снимке. Фото помогает различить композицию, но не устанавливает историю заказа и строительства.',
    source: 'https://www.cbr.ru/cash_circulation/memorable_coins/coins_base/showcoins/?cat_num=5115-0095',
    sourceName: 'Историческая справка Банка России',
  },
} as const;

export type MonumentId = keyof typeof MONUMENTS;
export const MONUMENT_LETTERS = ['А', 'Б', 'В', 'Г'] as const;
export const MONUMENT_ROUNDS = [
  { target: 'c-tavricheskiy-dvorets', order: ['c-petropavlovskiy-sobor', 'c-zimniy-dvorets', 'c-tavricheskiy-dvorets', 'c-senatskiy-dvorets'] },
  { target: 'c-petropavlovskiy-sobor', order: ['c-zimniy-dvorets', 'c-petropavlovskiy-sobor', 'c-senatskiy-dvorets', 'c-tavricheskiy-dvorets'] },
  { target: 'c-zimniy-dvorets', order: ['c-zimniy-dvorets', 'c-senatskiy-dvorets', 'c-petropavlovskiy-sobor', 'c-tavricheskiy-dvorets'] },
  { target: 'c-senatskiy-dvorets', order: ['c-tavricheskiy-dvorets', 'c-zimniy-dvorets', 'c-petropavlovskiy-sobor', 'c-senatskiy-dvorets'] },
] as const satisfies readonly { target: MonumentId; order: readonly MonumentId[] }[];

const LICENSES: Readonly<Record<string, string>> = {
  'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
};

export function monumentPhotoCredit(info: ImageInfo | undefined) {
  if (!info?.author?.trim() || !info.source || !info.license) return undefined;
  if (!Object.hasOwn(LICENSES, info.license)) return undefined;
  const licenseUrl = LICENSES[info.license]!;
  try {
    const source = new URL(info.source);
    if (source.origin !== 'https://commons.wikimedia.org' || !source.pathname.startsWith('/wiki/File:')) return undefined;
    return { author: info.author.trim(), source: source.href, license: info.license, licenseUrl };
  } catch {
    return undefined;
  }
}
