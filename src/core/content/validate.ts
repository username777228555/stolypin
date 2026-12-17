/**
 * Whole-corpus validation: schema, id uniqueness, references and sanity checks.
 * Runs in Node (`pnpm content:check`) and in the app (importing user packs).
 */
import type { z } from 'zod';
import { pluralN, WORDS } from '../utils/format';
import { undatedCollisions } from './titles';
import { blockTexts } from './lesson-blocks';
import {
  FragmentSchema, PackManifestSchema, PeriodsFileSchema, ID_PREFIX, SYMMETRIC_LINKS,
  type EntityKind, type Fragment, type PackManifest, type Period, type Question,
} from './schema';

export type IssueLevel = 'error' | 'warning';
export interface Issue {
  level: IssueLevel;
  file: string;
  path: string;
  message: string;
}

export interface PackInput {
  manifestFile: string;
  manifest: unknown;
  fragments: { file: string; data: unknown }[];
  /** Returns true when a pack-relative asset exists. Omit to skip asset checks. */
  assetExists?: (relPath: string) => boolean;
}

export interface ValidateOptions {
  /** Report dangling references as warnings (single-file checks while other files are in progress). */
  lenientRefs?: boolean;
  /** Only report issues from files matching this predicate (the whole corpus is still loaded). */
  onlyFile?: (file: string) => boolean;
}

export interface ValidatedPack {
  manifest: PackManifest;
  fragments: { file: string; data: Fragment }[];
}

export interface ValidationResult {
  issues: Issue[];
  periods: Period[];
  packs: ValidatedPack[];
}

interface Located {
  kind: EntityKind;
  pack: string;
  file: string;
  path: string;
}

const fmtPath = (path: PropertyKey[]): string =>
  path.reduce<string>((acc, seg) => (typeof seg === 'number' ? `${acc}[${seg}]` : acc ? `${acc}.${String(seg)}` : String(seg)), '');

function zodIssues(error: z.ZodError, file: string, prefix = ''): Issue[] {
  return error.issues.map((i) => ({
    level: 'error' as const,
    file,
    path: [prefix, fmtPath(i.path)].filter(Boolean).join('.'),
    message: i.message,
  }));
}

/** Small, static WebP source plates in authored pack questions, not a bypass for generic asset checks. */
const QUIZ_WEBP_LIMIT = 128 * 1024;
const QUIZ_WEBP_PREFIX = 'data:image/webp;base64,';
function quizWebpIssue(image: string): string | undefined {
  const format = 'встроенная иллюстрация теста должна быть обычным WebP в каноническом base64';
  const limit = 'встроенная иллюстрация теста превышает 128 КиБ';
  if (!image.startsWith(QUIZ_WEBP_PREFIX)) return format;
  const encoded = image.slice(QUIZ_WEBP_PREFIX.length);
  if (encoded.length > 4 * Math.ceil(QUIZ_WEBP_LIMIT / 3)) return limit;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) return format;
  const bytes = atob(encoded);
  if (bytes.length > QUIZ_WEBP_LIMIT) return limit;
  if (btoa(bytes) !== encoded || bytes.length < 21 || bytes.slice(0, 4) !== 'RIFF' || bytes.slice(8, 12) !== 'WEBP') return format;
  const u32 = (offset: number) => (
    bytes.charCodeAt(offset) | (bytes.charCodeAt(offset + 1) << 8) |
    (bytes.charCodeAt(offset + 2) << 16) | (bytes.charCodeAt(offset + 3) << 24)
  ) >>> 0;
  const chunkSize = u32(16);
  if (u32(4) !== bytes.length - 8 || 20 + chunkSize + (chunkSize % 2) !== bytes.length) return format;
  const kind = bytes.slice(12, 16);
  // Only the simple still-image container (one VP8 key frame or one VP8L chunk) is needed here.
  const keyFrame = kind === 'VP8 ' && chunkSize >= 10 && (bytes.charCodeAt(20) & 1) === 0 && bytes.slice(23, 26) === '\x9d\x01\x2a';
  const lossless = kind === 'VP8L' && chunkSize >= 6 && bytes.charCodeAt(20) === 0x2f;
  return keyFrame || lossless ? undefined : format;
}

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е');
const ROMAN = /^[ivxlcdm]+$/i;

/** Name tokens that would give away the answer in a hint (first names and surnames, not patronymics). */
function revealingTokens(names: string[]): string[] {
  const tokens = new Set<string>();
  for (const name of names) {
    for (const raw of name.split(/[\s\-–—().,«»"]+/)) {
      const t = norm(raw);
      if (t.length < 4 || ROMAN.test(t) || /(вич|вна|ична|ич)$/.test(t)) continue;
      tokens.add(t.length > 5 ? t.slice(0, t.length - 2) : t);
    }
  }
  return [...tokens];
}

export function validatePeriods(data: unknown, file: string): { periods: Period[]; issues: Issue[] } {
  const res = PeriodsFileSchema.safeParse(data);
  if (!res.success) return { periods: [], issues: zodIssues(res.error, file) };
  const issues: Issue[] = [];
  const seen = new Set<string>();
  res.data.periods.forEach((p, i) => {
    if (seen.has(p.id)) issues.push({ level: 'error', file, path: `periods[${i}].id`, message: `повтор id «${p.id}»` });
    seen.add(p.id);
    if (p.to < p.from) issues.push({ level: 'error', file, path: `periods[${i}]`, message: 'to < from' });
  });
  return { periods: res.data.periods, issues };
}

export function validateContent(periods: Period[], packs: PackInput[], opts: ValidateOptions = {}): ValidationResult {
  const issues: Issue[] = [];
  const add = (level: IssueLevel, file: string, path: string, message: string) => issues.push({ level, file, path, message });
  const periodById = new Map(periods.map((p) => [p.id, p]));
  const registry = new Map<string, Located>();
  /** Event years (from, to) for the year check of lesson texts. */
  const eventYears = new Map<string, [number, number]>();
  /** Cards with a picture that does not give answers away: `figure` of a question must point to one of them. */
  const pictured = new Set<string>();
  const validated: ValidatedPack[] = [];

  // 1. Schemas + id registry.
  for (const input of packs) {
    const m = PackManifestSchema.safeParse(input.manifest);
    if (!m.success) {
      issues.push(...zodIssues(m.error, input.manifestFile));
      continue;
    }
    const manifest = m.data;
    const pack: ValidatedPack = { manifest, fragments: [] };
    for (const frag of input.fragments) {
      const r = FragmentSchema.safeParse(frag.data);
      if (!r.success) {
        issues.push(...zodIssues(r.error, frag.file));
        continue;
      }
      pack.fragments.push({ file: frag.file, data: r.data });
      const register = (id: string, kind: EntityKind, path: string) => {
        const prev = registry.get(id);
        if (prev) {
          const samePack = prev.pack === manifest.id;
          add(samePack ? 'error' : 'warning', frag.file, path,
            samePack
              ? `повтор id «${id}» (уже есть в ${prev.file} › ${prev.path})`
              : `id «${id}» уже определён в пакете «${prev.pack}» — будет использована версия с большим priority`);
          if (samePack) return;
        }
        registry.set(id, { kind, pack: manifest.id, file: frag.file, path });
      };
      const d = r.data;
      for (const x of [...(d.events ?? []), ...(d.persons ?? []), ...(d.culture ?? [])]) if (x.image && x.imageQuiz !== false) pictured.add(x.id);
      d.events?.forEach((x, i) => {
        register(x.id, 'event', `events[${i}]`);
        eventYears.set(x.id, [x.year, x.endYear ?? x.year]);
      });
      d.persons?.forEach((x, i) => register(x.id, 'person', `persons[${i}]`));
      d.culture?.forEach((x, i) => register(x.id, 'culture', `culture[${i}]`));
      d.terms?.forEach((x, i) => register(x.id, 'term', `terms[${i}]`));
      d.sources?.forEach((x, i) => register(x.id, 'source', `sources[${i}]`));
      d.decks?.forEach((x, i) => register(x.id, 'deck', `decks[${i}]`));
      d.quizzes?.forEach((x, i) => register(x.id, 'quiz', `quizzes[${i}]`));
      d.maps?.forEach((x, i) => register(x.id, 'map', `maps[${i}]`));
      d.lessons?.forEach((x, i) => register(x.id, 'lesson', `lessons[${i}]`));
    }
    validated.push(pack);
  }

  // Guards for hand-added materials (see docs/content-guide.md):
  //  · «TODO» placeholders left by `pnpm content:add` are errors — a half-filled stub must not ship;
  //  · the same title/name under a different id is probably a duplicate;
  //  · Wikipedia links belong to the short `wiki` field, not to `refs`;
  //  · `short` is the famous name («Дмитрий Донской»), not a name with patronymic.
  const titleKey = (s: string) => norm(s).replace(/[«»"“”„.,:;!?()]/g, '').replace(/\s+/g, ' ').trim();
  const seenTitles = new Map<string, { id: string; file: string }>();
  const dup = (file: string, path: string, id: string, key: string) => {
    const prev = seenTitles.get(key);
    if (prev && prev.id !== id) add('warning', file, path, `похоже на дубликат «${prev.id}» (${prev.file}) — проверьте, не добавлено ли это уже`);
    else if (!prev) seenTitles.set(key, { id, file });
  };
  const wikiRefs = (file: string, path: string, refs: string[] | undefined) => {
    if (refs?.some((r) => /wiki(pedia|media)\.org/.test(r))) add('warning', file, `${path}.refs`, 'ссылка на Википедию: перенесите название статьи в поле wiki');
  };
  const findTodos = (value: unknown, path: string, report: (path: string) => void): void => {
    if (typeof value === 'string') {
      if (/\bTODO\b/.test(value)) report(path);
    } else if (Array.isArray(value)) value.forEach((x, i) => findTodos(x, `${path}[${i}]`, report));
    else if (value && typeof value === 'object') for (const [k, x] of Object.entries(value)) findTodos(x, path ? `${path}.${k}` : k, report);
  };

  // 2. References and sanity checks.
  const refLevel: IssueLevel = opts.lenientRefs ? 'warning' : 'error';
  for (const [pi, pack] of validated.entries()) {
    const assetExists = packs.find((p) => (p.manifest as { id?: string })?.id === pack.manifest.id)?.assetExists ?? packs[pi]?.assetExists;
    const checkAsset = (file: string, path: string, asset: string | undefined) => {
      if (!asset || /^https?:\/\//.test(asset) || !assetExists) return;
      if (!assetExists(asset)) add('error', file, path, `файл «${asset}» не найден в папке пакета`);
    };
    // Pictures must say who made them and when (shown to students under every image).
    const checkCredit = (file: string, path: string, it: { image?: string; imageInfo?: { author?: string; date?: string } }) => {
      if (it.image && !it.imageInfo) add('warning', file, path, 'у картинки нет сведений (imageInfo): заполните вручную или запустите scripts/media/wiki_images.py');
    };
    // The entity page shows `details` right under `summary`: a repeated text reads as a glitch.
    const checkDetails = (file: string, path: string, it: { summary: string; details?: string }) => {
      if (!it.details) return;
      const s = it.summary.replace(/\s+/g, ' ').trim();
      const d = it.details.replace(/\s+/g, ' ').trim();
      if (d === s || s.startsWith(d)) add('warning', file, path, 'details повторяет summary — удалите details');
      else if (s.length > 60 && d.startsWith(s)) add('warning', file, path, 'details начинается с текста summary — уберите повтор');
    };
    // A lowercase Latin word between Russian words is a translation slip («подстрекательство Франции, pushed Турцию»);
    // foreign names and quotes («лат. iustitia», «Lena Goldfields», «liberum veto») don't match.
    const SLIP = /[а-яё][,;:]?\s([a-z]{3,})\s[а-яёА-ЯЁ]/u;
    const checkLatin = (file: string, path: string, text: string | undefined) => {
      const m = text && SLIP.exec(text);
      if (m) add('warning', file, path, `английское слово «${m[1]}» посреди русского текста — переведите`);
    };
    for (const { file, data: d } of pack.fragments) {
      findTodos(d, '', (path) => add('error', file, path, 'не заполнено («TODO…»): допишите значение или удалите поле'));
      const ref = (path: string, id: string | undefined, kinds?: EntityKind[]) => {
        if (!id) return;
        const hit = registry.get(id);
        if (!hit) return add(refLevel, file, path, `ссылка на несуществующий id «${id}»`);
        if (kinds && !kinds.includes(hit.kind)) add('warning', file, path, `«${id}» — это ${hit.kind}, ожидается ${kinds.join('/')}`);
      };
      const period = (path: string, id: string | undefined, year?: number, endYear?: number) => {
        if (!id) return;
        const p = periodById.get(id);
        if (!p) return add('error', file, path, `неизвестный период «${id}» (см. content/core/periods.json)`);
        if (year !== undefined && (year < p.from - 40 || (endYear ?? year) > p.to + 40 || year > p.to + 40)) {
          add('warning', file, path, `год ${year} далеко за рамками периода «${p.short}» (${p.from}–${p.to})`);
        }
      };

      d.events?.forEach((e, i) => {
        const at = `events[${i}]`;
        period(`${at}.period`, e.period, e.year, e.endYear);
        e.persons?.forEach((id, j) => ref(`${at}.persons[${j}]`, id, ['person']));
        if (e.endYear !== undefined && e.endYear < e.year) add('error', file, `${at}.endYear`, 'endYear раньше year');
        if (e.day !== undefined && e.month === undefined) add('error', file, `${at}.day`, 'day без month');
        checkAsset(file, `${at}.image`, e.image);
        checkCredit(file, `${at}.imageInfo`, e);
        checkDetails(file, `${at}.details`, e);
        checkLatin(file, `${at}.summary`, e.summary);
        checkLatin(file, `${at}.details`, e.details);
        dup(file, at, e.id, `e|${titleKey(e.title)}|${e.year}`);
        wikiRefs(file, at, e.refs);
      });
      d.persons?.forEach((p, i) => {
        const at = `persons[${i}]`;
        p.periods.forEach((id, j) => period(`${at}.periods[${j}]`, id));
        if (p.born != null && p.died != null && p.died < p.born) add('error', file, at, 'died раньше born');
        if (p.born != null && p.died != null && p.died - p.born > 105) add('warning', file, at, `прожил ${pluralN(p.died - p.born, WORDS.year)} — проверьте даты`);
        p.reigns?.forEach((r, j) => {
          if (r.to < r.from) add('error', file, `${at}.reigns[${j}]`, 'to раньше from');
          if (r.to === r.from && r.fromDate && r.toDate && r.toDate < r.fromDate) add('error', file, `${at}.reigns[${j}]`, 'toDate раньше fromDate');
          if ((p.born != null && r.from < p.born) || (p.died != null && r.to > p.died + 1)) {
            add('warning', file, `${at}.reigns[${j}]`, 'правление выходит за годы жизни');
          }
        });
        const tokens = revealingTokens([p.name, p.short ?? '', ...(p.aliases ?? [])]);
        p.hints?.forEach((h, j) => {
          const hit = tokens.find((t) => norm(h).includes(t));
          if (hit) add('warning', file, `${at}.hints[${j}]`, `подсказка выдаёт имя («${hit}…»)`);
        });
        checkAsset(file, `${at}.image`, p.image);
        checkCredit(file, `${at}.imageInfo`, p);
        checkDetails(file, `${at}.details`, p);
        checkLatin(file, `${at}.summary`, p.summary);
        checkLatin(file, `${at}.details`, p.details);
        dup(file, at, p.id, `p|${titleKey(p.name)}`);
        wikiRefs(file, at, p.refs);
        if (p.short && p.short.split(/\s+/).length > p.name.split(/\s+/).length && /(вич|вна|ична)\b/.test(p.short)) {
          add('warning', file, `${at}.short`, 'short — это известное имя без отчества («Дмитрий Донской»); полное имя с отчеством положите в aliases');
        }
      });
      d.culture?.forEach((c, i) => {
        const at = `culture[${i}]`;
        period(`${at}.period`, c.period, c.year, c.endYear);
        c.authors?.forEach((id, j) => ref(`${at}.authors[${j}]`, id, ['person']));
        if (c.endYear !== undefined && c.endYear < c.year) add('error', file, `${at}.endYear`, 'endYear раньше year');
        checkAsset(file, `${at}.image`, c.image);
        checkCredit(file, `${at}.imageInfo`, c);
        dup(file, at, c.id, `c|${titleKey(c.title)}`);
        wikiRefs(file, at, c.refs);
        checkLatin(file, `${at}.summary`, c.summary);
      });
      d.terms?.forEach((t, i) => {
        checkLatin(file, `terms[${i}].definition`, t.definition);
        t.periods?.forEach((id, j) => period(`terms[${i}].periods[${j}]`, id));
        t.related?.forEach((id, j) => ref(`terms[${i}].related[${j}]`, id));
      });
      const seenLinks = new Set<string>();
      d.links?.forEach((l, i) => {
        const at = `links[${i}]`;
        ref(`${at}.from`, l.from);
        ref(`${at}.to`, l.to);
        if (l.from === l.to) add('error', file, at, 'связь элемента с самим собой');
        const key = SYMMETRIC_LINKS.has(l.type) ? [l.type, ...[l.from, l.to].sort()].join('|') : [l.type, l.from, l.to].join('|');
        if (seenLinks.has(key)) add('warning', file, at, 'повторная связь');
        seenLinks.add(key);
        const kindOf = (id: string) => registry.get(id)?.kind;
        const personOnly = ['successor', 'parent', 'spouse'];
        if (personOnly.includes(l.type) && (kindOf(l.from) !== 'person' || kindOf(l.to) !== 'person')) {
          if (kindOf(l.from) && kindOf(l.to)) add('warning', file, at, `связь «${l.type}» — только между персоналиями`);
        }
        if (['participant', 'leader', 'author'].includes(l.type) && kindOf(l.from) && kindOf(l.from) !== 'person') {
          add('warning', file, at, `в связи «${l.type}» поле from должно быть персоналией`);
        }
      });
      d.sources?.forEach((s, i) => {
        period(`sources[${i}].period`, s.period, s.year);
        ref(`sources[${i}].author`, s.author, ['person']);
      });
      d.decks?.forEach((deck, i) => {
        period(`decks[${i}].period`, deck.period);
        const ids = new Set<string>();
        deck.cards.forEach((c, j) => {
          if (ids.has(c.id)) add('error', file, `decks[${i}].cards[${j}].id`, `повтор id карточки «${c.id}»`);
          ids.add(c.id);
          checkAsset(file, `decks[${i}].cards[${j}].image`, c.image);
          ref(`decks[${i}].cards[${j}].entity`, c.entity, ['event', 'person', 'culture', 'term']);
        });
      });
      const checkQuestion = (at: string, q: Question, packQuiz = false) => {
          if (packQuiz && assetExists && q.image?.startsWith('data:')) {
            const issue = quizWebpIssue(q.image);
            if (issue) add('error', file, `${at}.image`, issue);
          } else checkAsset(file, `${at}.image`, q.image);
          if (q.figure) {
            ref(`${at}.figure`, q.figure, ['event', 'person', 'culture']);
            if (registry.has(q.figure) && !pictured.has(q.figure)) add('warning', file, `${at}.figure`, `у «${q.figure}» нет картинки или она выдаёт ответ (imageQuiz: false)`);
          }
          switch (q.type) {
            case 'single':
              if (q.answer >= q.options.length) add('error', file, `${at}.answer`, 'индекс ответа вне списка options');
              if (new Set(q.options).size !== q.options.length) add('error', file, `${at}.options`, 'повтор вариантов');
              break;
            case 'multiple':
              if (q.answers.some((a) => a >= q.options.length)) add('error', file, `${at}.answers`, 'индекс вне списка options');
              if (new Set(q.answers).size !== q.answers.length) add('error', file, `${at}.answers`, 'повтор индексов');
              if (q.answers.length >= q.options.length) add('warning', file, `${at}.answers`, 'верны все варианты');
              break;
            case 'order':
              if (new Set(q.items).size !== q.items.length) add('error', file, `${at}.items`, 'повтор элементов');
              break;
            case 'match': {
              const left = q.pairs.map((p) => p[0]);
              const right = q.pairs.map((p) => p[1]);
              if (new Set(left).size !== left.length || new Set(right).size !== right.length) add('error', file, `${at}.pairs`, 'повтор в парах');
              break;
            }
            case 'errors':
              if (!q.segments.some((s) => s.wrong)) add('error', file, `${at}.segments`, 'нет ни одного фрагмента с wrong: true');
              break;
            case 'hints': {
              const answers = q.answers.map(norm);
              q.hints.forEach((h, k) => {
                if (answers.some((a) => a.length > 3 && norm(h).includes(a))) add('warning', file, `${at}.hints[${k}]`, 'подсказка содержит ответ');
              });
              break;
            }
          }
      };
      d.quizzes?.forEach((quiz, i) => {
        period(`quizzes[${i}].period`, quiz.period);
        quiz.questions.forEach((q, j) => checkQuestion(`quizzes[${i}].questions[${j}]`, q, true));
      });
      d.lessons?.forEach((l, i) => {
        const at = `lessons[${i}]`;
        period(`${at}.period`, l.period);
        l.entities.forEach((id, j) => ref(`${at}.entities[${j}]`, id));
        l.dates?.forEach((id, j) => ref(`${at}.dates[${j}]`, id, ['event']));
        l.points?.forEach((pt, j) => {
          if (pt.section && pt.section > l.sections.length) add('error', file, `${at}.points[${j}].section`, `в уроке ${l.sections.length} разделов`);
        });
        l.views?.forEach((v, j) => ref(`${at}.views[${j}].person`, v.person, ['person']));
        l.warmup?.forEach((q, j) => checkQuestion(`${at}.warmup[${j}]`, q));
        l.quiz.forEach((q, j) => checkQuestion(`${at}.quiz[${j}]`, q));
        // [[id]] links must exist; a year written right after a linked event must be its year («[[e-x|битва]] (1242)»).
        const checkText = (path: string, text: string) => {
          checkLatin(file, path, text);
          for (const m of text.matchAll(/\[\[([a-z0-9-]+)(?:\|[^\]]+)?\]\](?:\s*\(|\s+в\s+)?(\d{3,4})?/g)) {
            ref(path, m[1]);
            const hit = registry.get(m[1]!);
            if (m[2] && hit?.kind === 'event') {
              const ev = eventYears.get(m[1]!);
              if (ev && +m[2] !== ev[0] && +m[2] !== ev[1]) add('warning', file, path, `у «${m[1]}» в базе ${ev[0]}${ev[1] !== ev[0] ? `–${ev[1]}` : ''}, в тексте ${m[2]}`);
            }
          }
        };
        if (l.question) checkText(`${at}.question`, l.question);
        l.sections.forEach((sec, j) => {
          const sp = `${at}.sections[${j}]`;
          sec.check?.forEach((q, k) => checkQuestion(`${sp}.check[${k}]`, q));
          sec.figures?.forEach((id, k) => ref(`${sp}.figures[${k}]`, id));
          checkText(`${sp}.text`, sec.text);
          const paras = sec.text.split(/\n{2,}/).length;
          sec.blocks?.forEach((b, k) => {
            const bp = `${sp}.blocks[${k}]`;
            if (b.at && b.at > paras) add('error', file, `${bp}.at`, `в тексте раздела ${pluralN(paras, WORDS.paragraph)}`);
            for (const [path, text] of blockTexts(b)) checkText(`${bp}.${path}`, text);
            if (b.type === 'table') b.rows.forEach((r, n) => r.length !== b.head.length && add('error', file, `${bp}.rows[${n}]`, `в строке ${r.length} ячеек, в шапке ${b.head.length}`));
            if (b.type === 'document') ref(`${bp}.source`, b.source, ['source']);
            if (b.type === 'debate') b.positions.forEach((p, n) => ref(`${bp}.positions[${n}].person`, p.person, ['person']));
          });
        });
      });
      d.maps?.forEach((map, i) => {
        period(`maps[${i}].period`, map.period);
        checkAsset(file, `maps[${i}].image`, map.image);
        map.points.forEach((pt, j) => {
          ref(`maps[${i}].points[${j}].entity`, pt.entity);
          if (pt.x > map.width || pt.y > map.height) add('error', file, `maps[${i}].points[${j}]`, 'точка за пределами изображения');
        });
      });
    }
    if (pack.manifest.cover) checkAsset(`${pack.manifest.id}/pack.json`, 'cover', pack.manifest.cover);
  }

  // Links that contradict the dates: a cause after its effect, a part (event) outside the span of the whole.
  const eventById = new Map(allEventsFor(validated).map((e) => [e.id, e]));
  for (const pack of validated) {
    for (const { file, data } of pack.fragments) {
      data.links?.forEach((l, i) => {
        const a = eventById.get(l.from);
        const b = eventById.get(l.to);
        if (!a || !b) return;
        if (l.type === 'cause' && a.year > (b.endYear ?? b.year)) add('warning', file, `links[${i}]`, `причина «${a.title}» (${a.year}) позже следствия «${b.title}» (${b.year}) — перепутано направление?`);
        if (l.type === 'part-of' && (a.year < b.year - 1 || a.year > (b.endYear ?? b.year) + 1)) {
          add('warning', file, `links[${i}]`, `«${a.title}» (${a.year}) — часть «${b.title}» (${b.year}${b.endYear ? `–${b.endYear}` : ''})? Проверьте направление part-of`);
        }
      });
    }
  }

  // Date questions show titles without years: «Русско-турецкая война 1768–1774 годов» and «… 1787–1791 годов»
  // would both read «Русско-турецкая война». Such events need `quizTitle`.
  const eventFile = new Map<string, string>();
  const allEvents = validated.flatMap((pack) => pack.fragments.flatMap(({ file, data }) => (data.events ?? []).map((e) => (eventFile.set(e.id, file), e))));
  for (const [title, ids] of undatedCollisions(allEvents)) {
    add('warning', eventFile.get(ids[0]!) ?? '', ids.join(', '), `без года названия совпадают («${title}»): добавьте quizTitle — как спрашивать о дате, не выдавая её`);
  }

  const filtered = opts.onlyFile ? issues.filter((i) => opts.onlyFile!(i.file)) : issues;
  return { issues: filtered, periods, packs: validated };
}

function allEventsFor(packs: { fragments: { data: { events?: { id: string; title: string; year: number; endYear?: number }[] } }[] }[]) {
  return packs.flatMap((p) => p.fragments.flatMap((f) => f.data.events ?? []));
}

export const idKindOf = (id: string): EntityKind | undefined =>
  (Object.entries(ID_PREFIX) as [EntityKind, string][]).find(([, p]) => id.startsWith(p))?.[0];
