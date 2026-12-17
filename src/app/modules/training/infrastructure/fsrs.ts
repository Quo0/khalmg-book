import { DefaultScheduler } from 'ts-fsrs';
import { Memory, StudyScheduler, Grade } from '../domain/study';

export class FsrsScheduler implements StudyScheduler {
  private engines = new Map<number, Awaited<ReturnType<typeof DefaultScheduler<'FSRS-7'>>>>();
  readonly ready = Promise.all(
    [0.85, 0.9, 0.95].map(async (target) =>
      this.engines.set(
        target,
        await DefaultScheduler({
          version: 'FSRS-7',
          desiredRetention: target,
          enableFuzz: false,
          enableShortTerm: true,
          allowModelOverride: false,
          learningSteps: ['1m', '10m'],
          relearningSteps: ['10m'],
        }),
      ),
    ),
  ).then(() => {});
  next(
    key: string,
    previous: Memory | undefined,
    at: number,
    grade: number,
    retention = 0.9,
  ): Memory {
    const engine = this.engines.get(retention) ?? this.engines.get(0.9)!;
    const now = new Date(at);
    type Card = ReturnType<typeof engine.newCard>;
    const card = previous ? (previous.state as Card) : { ...engine.newCard({ now }), cardId: key };
    const result = engine.review({ card, now, grade: grade as Grade });
    return { state: result.card, due: result.card.dueAt.getTime(), reps: result.card.reps };
  }
}
