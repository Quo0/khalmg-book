import type { GrammarLesson } from './grammar';

export const grammarLessons = new Map<number, () => Promise<{ default: GrammarLesson }>>([
  [1, () => import('../../../../../content/pkkya-1/grammar/01.json')],
  [2, () => import('../../../../../content/pkkya-1/grammar/02.json')],
  [3, () => import('../../../../../content/pkkya-1/grammar/03.json')],
  [4, () => import('../../../../../content/pkkya-1/grammar/04.json')],
  [5, () => import('../../../../../content/pkkya-1/grammar/05.json')],
  [6, () => import('../../../../../content/pkkya-1/grammar/06.json')],
  [7, () => import('../../../../../content/pkkya-1/grammar/07.json')],
  [8, () => import('../../../../../content/pkkya-1/grammar/08.json')],
  [9, () => import('../../../../../content/pkkya-1/grammar/09.json')],
  [10, () => import('../../../../../content/pkkya-1/grammar/10.json')],
  [11, () => import('../../../../../content/pkkya-1/grammar/11.json')],
  [12, () => import('../../../../../content/pkkya-1/grammar/12.json')],
  [13, () => import('../../../../../content/pkkya-1/grammar/13.json')],
  [14, () => import('../../../../../content/pkkya-1/grammar/14.json')],
  [15, () => import('../../../../../content/pkkya-1/grammar/15.json')],
  [16, () => import('../../../../../content/pkkya-1/grammar/16.json')],
  [17, () => import('../../../../../content/pkkya-1/grammar/17.json')],
  [18, () => import('../../../../../content/pkkya-1/grammar/18.json')],
  [19, () => import('../../../../../content/pkkya-1/grammar/19.json')],
  [20, () => import('../../../../../content/pkkya-1/grammar/20.json')],
]);
