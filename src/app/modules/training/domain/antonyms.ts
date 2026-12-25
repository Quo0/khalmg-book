import { catalog, type Entry } from '../../books/domain/book';
import { shuffle } from './quiz';

export interface AntonymTerm {
  entries: Entry[];
  word: string;
  ru: string;
  context?: string;
}

export interface AntonymPair {
  left: AntonymTerm;
  right: AntonymTerm;
  contextual: boolean;
}

const cards = new Map(catalog.map((entry) => [entry.id, entry]));

// Ссылки имеют вид «урок-номер карточки». Несколько вариантов одного значения
// занимают одну клетку, чтобы для них всегда оставалась ровно одна пара.
function term(ru: string, ids: string[], context?: string) {
  const entries = ids.map((id) => cards.get('p1-' + id)!);
  return { entries, ru, context };
}

type Source = ReturnType<typeof term>;

function pair(left: Source, right: Source) {
  return { left, right, contextual: false };
}

function contrast(left: Source, right: Source) {
  return { left, right, contextual: true };
}

const sources = [
  contrast(term('этот', ['1-1']), term('тот', ['1-3'])),
  pair(term('да', ['1-19']), term('нет', ['1-20'])),
  pair(term('длинный', ['2-10']), term('короткий', ['2-12'])),
  pair(term('белый', ['2-14']), term('чёрный', ['2-17'])),
  pair(term('толстый', ['2-21'], 'плоский предмет'), term('тонкий', ['2-23'], 'плоский предмет')),
  pair(term('новый', ['2-26']), term('старый', ['2-28'], 'предмет')),
  pair(term('хороший', ['2-45']), term('плохой', ['2-43'])),
  pair(term('высокий', ['3-30']), term('низкий', ['3-27'])),
  pair(term('большой', ['3-31']), term('маленький, малый', ['3-11', '9-3'])),
  pair(term('старший', ['3-32'], 'в семье'), term('младший', ['3-2'], 'в семье')),
  pair(term('толстый', ['4-9'], 'толщина'), term('тоненький', ['4-37'], 'толщина')),
  pair(term('молодой', ['4-22']), term('старый', ['4-27'], 'возраст')),
  contrast(term('есть', ['5-3'], 'наличие'), term('нет', ['4-3'], 'наличие')),
  pair(term('много', ['5-15', '5-14', '5-53']), term('мало, немного', ['5-16', '4-4'])),
  pair(term('давно', ['5-13']), term('недавно', ['5-41'])),
  pair(term('далеко', ['5-24']), term('близко', ['5-25', '6-6'])),
  pair(term('войти', ['5-36']), term('выйти', ['5-52'])),
  pair(term('широкий', ['6-27']), term('узкий', ['6-36', '21-40'], 'ширина')),
  pair(term('правый', ['6-7']), term('левый', ['6-9'])),
  pair(term('внутри', ['6-22']), term('снаружи', ['6-28'])),
  pair(term('впереди', ['6-4'], 'место'), term('позади', ['6-41'])),
  pair(term('юг', ['6-4'], 'сторона света'), term('север', ['6-19'])),
  pair(term('до', ['6-4', '10-19'], 'время'), term('после', ['6-46', '7-27'])),
  pair(term('здесь', ['6-39']), term('там', ['6-34'])),
  pair(term('брать', ['6-32']), term('давать', ['6-35'])),
  contrast(term('утро', ['6-50']), term('вечер', ['6-43'])),
  pair(term('старший ребёнок', ['7-45']), term('младший ребёнок', ['7-23'])),
  contrast(term('вчера', ['7-46']), term('завтра', ['7-37'])),
  pair(term('одинаковый', ['7-34']), term('разный', ['8-3'])),
  pair(term('дорогой', ['8-12']), term('дешёвый', ['8-15'])),
  pair(term('горячий', ['8-21'], 'на ощупь'), term('холодный', ['8-39'], 'на ощупь')),
  pair(term('жидкий', ['8-44']), term('густой', ['8-46'])),
  pair(term('тёплый', ['4-36'], 'погода'), term('прохладный', ['9-34'], 'погода')),
  pair(term('день', ['6-37']), term('ночь', ['10-17'])),
  pair(term('рано', ['6-51']), term('поздно', ['10-22'])),
  contrast(term('работа', ['6-52']), term('отдых', ['10-25'])),
  contrast(term('работать', ['6-53']), term('отдыхать', ['10-32'])),
  contrast(term('постоянно, всегда', ['5-44', '19-31', '17-29']), term('иногда', ['10-18'])),
  pair(term('слабеть', ['9-35']), term('крепнуть', ['11-17'])),
  pair(term('здоровье', ['11-1']), term('болезнь', ['11-38', '11-39'])),
  contrast(term('болеть', ['11-2', '11-31']), term('выздоравливать', ['11-14'])),
  pair(term('сюда', ['8-23']), term('туда', ['13-12'])),
  contrast(term('начинать', ['9-53']), term('заканчиваться', ['13-37', '19-14'])),
  pair(term('в начале', ['13-22']), term('в конце', ['13-21'])),
  pair(term('друг', ['6-20', '19-2']), term('враг', ['14-31'])),
  pair(term('свой', ['7-24']), term('чужой', ['14-43'])),
  pair(term('древний', ['12-24']), term('современный', ['14-35'])),
  contrast(term('прошлый (год)', ['14-16']), term('в будущем году', ['14-46', '17-20'])),
  pair(term('радость', ['7-35']), term('печаль', ['15-10', '15-44'])),
  pair(term('уметь', ['8-50']), term('не уметь', ['15-9'])),
  contrast(term('намокнуть', ['11-4']), term('высыхать', ['15-32'])),
  pair(term('закрывать', ['13-36']), term('открывать', ['15-50'])),
  pair(term('свет', ['6-48', '20-25']), term('темнота', ['16-11'], 'освещение')),
  pair(term('сон', ['10-34']), term('бодрствование', ['16-1'])),
  contrast(term('полный', ['10-47']), term('пустой', ['16-9'], 'помещение')),
  pair(term('польза', ['11-15', '22-20']), term('вред', ['16-19', '23-28'])),
  contrast(term('рождаться', ['15-2']), term('умереть', ['16-13'])),
  contrast(term('осень', ['9-1']), term('весна', ['17-7'])),
  pair(term('холодать', ['9-37']), term('теплеть', ['17-32'])),
  contrast(term('зима', ['11-30']), term('лето', ['18-33'])),
  pair(term('тяжёлый', ['12-42']), term('лёгкий', ['18-7'])),
  pair(term('встречать', ['13-42', '13-44']), term('провожать', ['18-16'])),
  pair(term('жёсткий', ['9-38']), term('мягкий', ['19-9'])),
  pair(term('плакать', ['13-49']), term('смеяться', ['19-48'])),
  pair(term('вверху', ['7-36']), term('внизу', ['20-48'])),
  pair(term('правильный', ['10-45', '12-30', '14-36'], 'признак'), term('неправильный', ['20-42'])),
  pair(term('находить', ['15-12']), term('терять', ['20-31'])),
  contrast(term('светлеть', ['15-38']), term('темнеть', ['20-19'], 'облака')),
  pair(term('светлый', ['20-33']), term('тёмный', ['16-11'], 'признак')),
  pair(term('западный, верхний', ['20-5']), term('восточный, нижний', ['20-36'])),
  pair(term('восходить', ['20-38'], 'солнце'), term('заходить', ['20-24'], 'солнце')),
  pair(term('низина', ['20-12']), term('возвышенность', ['21-33'])),
  pair(term('глубокий', ['21-38']), term('мелкий (о водоёме)', ['21-39'])),
  contrast(term('кочевать', ['17-51']), term('жить оседло', ['21-3'])),
  pair(term('вперёд', ['22-34']), term('назад', ['11-3', '16-30'])),
  pair(term('отделяться', ['19-47']), term('объединяться', ['22-26'])),
  pair(term('правда', ['11-21', '12-30'], 'суждение'), term('ложь', ['23-19'])),
  pair(term('прибавлять', ['12-28']), term('убавлять', ['23-7'])),
  pair(term('увеличиваться', ['15-3', '17-31']), term('уменьшаться', ['23-8'])),
  contrast(term('грех', ['16-40', '23-15']), term('добродетель', ['23-16'])),
  pair(term('быстро', ['11-13']), term('медленно', ['24-12'])),
  contrast(term('голодать', ['13-38']), term('насытиться', ['24-43'])),
  pair(term('собираться', ['13-43', '19-50']), term('расходиться', ['24-17'])),
  pair(term('подниматься', ['10-4', '24-30']), term('спускаться', ['13-3', '19-38'])),
  contrast(term('тот же самый', ['25-42']), term('другой', ['19-49', '18-18', '14-10'])),
  pair(term('сверху', ['25-16']), term('снизу', ['21-35'])),
];

function resolve(source: Source, selected: ReadonlySet<number>): AntonymTerm | undefined {
  const entries = source.entries.filter((e) => selected.has(e.lesson));
  if (!entries.length) return;
  return { ...source, entries, word: entries.map((e) => e.word).join(' / ') };
}

export function antonymPairs(selected: ReadonlySet<number>, includeContext = true): AntonymPair[] {
  const result: AntonymPair[] = [];
  for (const source of sources) {
    if (!includeContext && source.contextual) continue;
    const left = resolve(source.left, selected);
    const right = resolve(source.right, selected);
    if (left && right) result.push({ left, right, contextual: source.contextual });
  }
  return result;
}

// Для урока без собственных пар подсказываем, где найти вторую половину.
export function partnerLesson(selected: ReadonlySet<number>, includeContext: boolean) {
  for (const source of sources) {
    if (!includeContext && source.contextual) continue;
    for (const [a, b] of [
      [source.left, source.right],
      [source.right, source.left],
    ]) {
      if (
        a.entries.some((e) => selected.has(e.lesson)) &&
        !b.entries.some((e) => selected.has(e.lesson))
      ) {
        return b.entries[0].lesson;
      }
    }
  }
  return undefined;
}

export const fieldSizes = [20, 40, 50, 'all'] as const;
export type AntonymLimit = (typeof fieldSizes)[number];
const refillPairs = 5;

export interface AntonymRound {
  pool: (AntonymTerm | null)[];
  waiting: AntonymPair[];
  limit: AntonymLimit;
  mixOnRefill: boolean;
  solved: AntonymPair[];
  selected?: AntonymTerm;
  wrong?: AntonymTerm;
  mistakes: number;
}

function words(pairs: AntonymPair[]) {
  return pairs.flatMap((p) => [p.left, p.right]);
}

export function startAntonyms(
  pairs: AntonymPair[],
  limit: AntonymLimit,
  mixOnRefill = false,
): AntonymRound {
  // Сначала отбираем пары целиком, только потом перемешиваем отдельные слова.
  const order = shuffle(pairs);
  const count = limit === 'all' ? order.length : limit / 2;
  return {
    pool: shuffle(words(order.slice(0, count))),
    waiting: order.slice(count),
    limit,
    mixOnRefill,
    solved: [],
    mistakes: 0,
  };
}

function removeMatch(round: AntonymRound, pair: AntonymPair) {
  const { pool, waiting, limit, mixOnRefill } = round;
  const keep = (t: AntonymTerm | null) => t !== pair.left && t !== pair.right;
  if (limit === 'all') return { pool: pool.filter(keep), waiting };
  const slots = pool.map((t) => (keep(t) ? t : null));
  if (!waiting.length) return { pool: slots.some(Boolean) ? slots : [], waiting };
  if ((round.solved.length + 1) % refillPairs !== 0) return { pool: slots, waiting };

  const added = words(waiting.slice(0, refillPairs));
  const rest = waiting.slice(refillPairs);
  if (mixOnRefill) return { pool: shuffle([...slots.filter(Boolean), ...added]), waiting: rest };
  const incoming = shuffle(added);
  return { pool: slots.map((t) => t ?? incoming.pop() ?? null), waiting: rest };
}

export function selectAntonym(
  round: AntonymRound,
  pairs: AntonymPair[],
  word: AntonymTerm,
): AntonymRound {
  if (!round.pool.includes(word)) return round;
  const first = round.selected;
  if (!first || first === word)
    return { ...round, selected: first ? undefined : word, wrong: undefined };
  const match = pairs.find(
    (p) => (p.left === first && p.right === word) || (p.right === first && p.left === word),
  );
  if (!match) return { ...round, wrong: word, mistakes: round.mistakes + 1 };
  return {
    ...removeMatch(round, match),
    limit: round.limit,
    mixOnRefill: round.mixOnRefill,
    solved: [match, ...round.solved],
    mistakes: round.mistakes,
  };
}
