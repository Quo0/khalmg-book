const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { randomUUID } = require('node:crypto');
const { FieldValue } = require('firebase-admin/firestore');
const { check, uuid, prepare, file } = require('./review-media.cjs');
const counts = [
  38, 45, 46, 45, 53, 53, 50, 52, 53, 47, 53, 50, 54, 46, 51, 42, 53, 51, 51, 48, 46, 51, 42, 47,
  45,
];
const categories = [
  'Картинка',
  'Подпись к фото',
  'Слово или перевод',
  'Транскрипция',
  'Произношение',
  'Произношение в группе',
  'Неверный перевод',
  'Неверный правильный ответ',
  'Несколько допустимых ответов',
  'Некорректные варианты ответа',
  'Непонятная формулировка',
  'Ошибка в упражнении',
  'Другое',
];
function wordLesson(word) {
  const match = /^p1-([1-9]|1\d|2[0-5])-(extra-)?([1-9]\d?)$/.exec(word);
  check(
    match &&
      (!match[2] || match[1] === '21') &&
      +match[3] <= (match[2] ? 7 : counts[+match[1] - 1]),
  );
  return +match[1];
}
function snapshot(c, field) {
  const word = field(c?.id);
  const lesson = wordLesson(word);
  check(Number.isInteger(c.page) && c.page > 0 && c.page <= 329);
  check(
    Array.isArray(c.keys) &&
      c.keys.length <= 3 &&
      c.keys.every((key) => typeof key === 'string' && /^[a-z]\d{1,4}$/.test(key)),
  );
  check(Number.isInteger(c.frame) && c.frame >= -1 && c.frame < c.keys.length);
  return {
    edition: 'pkkya-1',
    id: word,
    lesson,
    page: c.page,
    word: field(c.word, 200),
    translation: field(c.translation, 1200),
    ipa: c.ipa ? field(c.ipa, 200) : '',
    keys: c.keys,
    frame: c.frame,
    caption: c.caption ? field(c.caption, 600) : '',
    version: field(c.version, 100),
  };
}
function exerciseSnapshot(id, context) {
  const match = /^exercise-([1-9]|1\d|2[0-5])$/.exec(id);
  check(match && context);
  return {
    edition: 'pkkya-1',
    id,
    lesson: +match[1],
    page: 0,
    word: 'Упражнение',
    translation: 'Урок ' + match[1],
    ipa: '',
    keys: [],
    frame: -1,
    caption: '',
    version: 'exercise',
  };
}
const { sweep, deleteAfter, closedRemarks } = require('./review-cleanup.cjs');
const transitions = {
  new: ['working', 'approved', 'question', 'ready', ...closedRemarks],
  revision: ['working', 'approved', 'question', 'ready', ...closedRemarks],
  working: ['approved', 'question', 'ready', ...closedRemarks],
  approved: ['working', 'question', 'ready', ...closedRemarks],
  ready: ['working', 'confirm', 'revision', ...closedRemarks],
  question: ['new', 'working', 'approved', 'ready', ...closedRemarks],
  fixed: ['working'],
  declined: ['working'],
  closed: ['working'],
};
const authorActions = ['new', 'confirm', 'revision'];
const decisions = {
  approved: 'Правка утверждена для учебника',
  closed: 'Закрыто',
  fixed: 'Сделано',
  declined: 'Не буду делать',
  working: 'В работе',
  question: 'Нужно уточнение',
  ready: 'Ждёт подтверждения',
  revision: 'На доработке',
  confirm: 'Подтверждено автором',
};

function decideRemark(t, d, event) {
  check(transitions[t.status]?.includes(d.status), 'Недопустимое изменение статуса.');
  if (d.status === 'approved') check(t.suggestion, 'Нет предложенного варианта.');
  if (closedRemarks.includes(d.status))
    check(t.allowDirectClose !== false, 'Нужно подтверждение автора. Отправьте ему решение.');
  if (['declined', 'question', 'new', 'fixed', 'ready', 'revision'].includes(d.status))
    check(event.text, 'Добавьте пояснение для получателя.');
  if (d.status === 'ready') {
    // Older clients sent a completed fix for review without naming the outcome.
    event.resolution = d.resolution ?? 'fixed';
    check(closedRemarks.includes(event.resolution), 'Выберите решение.');
  }
  if (d.status === 'confirm') {
    // Only the pending decision on the version read in this transaction can be accepted.
    event.status = t.history.at(-1).resolution ?? 'fixed';
    check(closedRemarks.includes(event.status));
    event.confirmed = true;
  }
  check(
    t.history.length < 100 ||
      closedRemarks.includes(event.status) ||
      (t.allowDirectClose === false && ['ready', 'revision'].includes(d.status)),
    'Достигнут предел сообщений.',
  );
}

function conflict(ok) {
  if (!ok)
    throw new HttpsError('failed-precondition', 'Обращение уже изменилось. Обновите список.');
}
module.exports = ({ transfers, db, actor, requireAccess: allow, key, field, log, hash }) => {
  const tickets = db.collection('cardReviews');
  const checks = db.collection('cardChecks');
  const audio = require('./review-audio.cjs')({ db, allow, key, log, conflict });
  const requireRole = (p) => allow(p.teacher || p.admin);
  const authorize = (p, t) => allow(t && (p.admin || t.author === p.id));
  return onCall({ memory: '1GiB' }, async (req) => {
    const d = req.data || {};
    if (['grant', 'grants', 'revoke'].includes(d.action)) return transfers.manage(req);
    const p = await db.runTransaction((tx) => actor(tx, req));
    requireRole(p);
    if (d.action === 'coverage') {
      if (d.admin !== true) return (await checks.doc(p.id).get()).get('words') ?? [];
      allow(p.admin);
      const rows = await checks.select('words').get();
      return [...new Set(rows.docs.flatMap((row) => row.get('words')))];
    }
    if (d.action === 'check') {
      const word = field(d.word);
      wordLesson(word);
      check(typeof d.checked === 'boolean');
      await db.runTransaction(async (tx) => {
        const current = await actor(tx, req);
        requireRole(current);
        allow(current.id === p.id);
        tx.set(
          checks.doc(current.id),
          {
            words: d.checked ? FieldValue.arrayUnion(word) : FieldValue.arrayRemove(word),
          },
          { merge: true },
        );
      });
      return true;
    }
    if (d.action === 'list') {
      const all = d.admin === true;
      if (all) {
        allow(p.admin);
        await sweep(db).catch((e) => console.warn('Очистка файлов отложена', e.code));
      }
      const result = await (all ? tickets : tickets.where('author', '==', p.id)).get();
      return result.docs
        .map((s) => s.data())
        .map((item) => ({ ...item, deleteAfter: deleteAfter(item) }))
        .sort((a, b) => b.updated - a.updated);
    }
    if (d.action === 'purgeAudio') {
      const ref = tickets.doc(uuid(d.id));
      const path = await db.runTransaction(async (tx) => {
        const current = await actor(tx, req);
        allow(current.admin);
        const t = (await tx.get(ref)).data();
        allow(t?.kind === 'audio' && ['declined', 'replaced', 'withdrawn'].includes(t.status));
        conflict(t.version === d.version);
        const active = (await tx.get(db.collection('bookAudio').doc(t.card.id))).data();
        conflict(active?.id !== t.id);
        if (!t.removedAt) {
          tx.update(ref, { removedAt: Date.now(), deletePending: true });
          log(
            tx,
            current,
            'Удаление аудио по требованию правообладателя',
            t.card.word + ' · ' + t.id.slice(0, 8),
          );
        }
        return 'bookAudio/' + t.card.id + '/' + t.id;
      });
      await file(path).delete({ ignoreNotFound: true });
      await ref.update({ deletePending: false });
      return true;
    }
    const creating = d.action === 'create';
    const op =
      d.action === 'read'
        ? null
        : db.collection('cardReviewOps').doc(hash(p.id + '|' + uuid(d.requestId)));
    const inputs = d.files ?? [];
    check(Array.isArray(inputs) && inputs.length <= 5);
    const fingerprint = hash(
      JSON.stringify({ ...d, files: inputs.map((f) => [f.name, f.sha256 || f.id]) }),
    );
    const replay = (receipt) => {
      if (receipt.fingerprint !== fingerprint)
        throw new HttpsError(
          'failed-precondition',
          'Предыдущее изменение уже сохранено. Откройте обращение заново, чтобы внести правки.',
        );
      return receipt.id;
    };
    const previous = op && (await op.get()).data();
    if (previous) return replay(previous);
    const ref = creating ? tickets.doc(randomUUID()) : tickets.doc(uuid(d.id));
    const existing = creating ? null : (await ref.get()).data();
    if (!creating) authorize(p, existing);
    if (d.action === 'read') {
      await db.runTransaction(async (tx) => {
        const current = await actor(tx, req);
        requireRole(current);
        const t = (await tx.get(ref)).data();
        allow(t && t.author === current.id);
        if (t.version === d.version) tx.update(ref, { unread: false });
      });
      return ref.id;
    }
    check(creating || d.action === 'change');
    const text = d.text ? field(d.text, 3000) : '';
    const suggestion = d.suggestion ? field(d.suggestion, 1200) : '';
    const context = d.context ? field(d.context, 6000) : '';
    const proposal = creating && d.category === 'Озвучка';
    let source;
    let card;
    if (creating) {
      card =
        !proposal && typeof d.card?.id === 'string' && d.card.id.startsWith('exercise-')
          ? exerciseSnapshot(d.card.id, context)
          : snapshot(d.card, field);
      if (proposal) {
        check(
          d.consent === true && Array.isArray(inputs) && inputs.length === (d.source ? 0 : 1),
          'Подтвердите право на публикацию одной записи.',
        );
        if (d.source)
          source = await db.runTransaction((tx) => audio.groupSource(tx, p, card.id, d.source));
      } else {
        check(categories.includes(d.category) && text);
        check(d.allowDirectClose === undefined || typeof d.allowDirectClose === 'boolean');
      }
    } else {
      allow(p.admin || (existing.kind === 'remark' && authorActions.includes(d.status)));
      check(!inputs.length || (existing.kind === 'remark' && d.status === 'new'));
    }
    const files = await prepare(
      source ? [{ name: 'Запись преподавателя' }] : inputs,
      p.id,
      ref.id,
      proposal ? card.id : null,
      source,
    );
    const result = await db.runTransaction(async (tx) => {
      const current = await actor(tx, req);
      requireRole(current);
      allow(current.id === p.id);
      const receipt = (await tx.get(op)).data();
      if (receipt) return replay(receipt);
      const at = Date.now();
      const event = {
        at,
        text,
        files,
        by: current.name,
        status: creating ? (proposal ? 'pending' : 'new') : d.status,
      };
      if (creating) {
        const extra = proposal ? {} : { allowDirectClose: d.allowDirectClose !== false, context };
        if (proposal) {
          if (source) {
            await audio.groupSource(tx, current, card.id, d.source);
            extra.sourceId = d.source.id;
          }
          const lookup = db
            .collection('reviewDuplicates')
            .doc(hash(JSON.stringify([current.id, card.id, files[0].sha256])));
          const prior = (await tx.get(lookup)).data();
          if (prior) {
            const item = (await tx.get(tickets.doc(prior.id))).data();
            if (item?.status === 'pending' || item?.status === 'published') {
              tx.create(op, { id: item.id, at, fingerprint });
              return item.id;
            }
          }
          tx.set(lookup, { id: ref.id });
          extra.consentAt = at;
        } else if (d.category === 'Произношение') {
          const live = (await tx.get(db.collection('bookAudio').doc(card.id))).data();
          conflict((live?.id || '') === (d.audioId || ''));
          extra.audioId = live?.id || '';
        }
        tx.create(ref, {
          id: ref.id,
          kind: proposal ? 'audio' : 'remark',
          ...extra,
          author: p.id,
          name: current.name,
          category: d.category,
          card,
          suggestion,
          status: event.status,
          history: [event],
          mediaIds: files.map((f) => f.id),
          updated: at,
          version: 1,
          unread: false,
        });
      } else {
        const t = (await tx.get(ref)).data();
        authorize(current, t);
        conflict(t.version === d.version);
        if (t.kind === 'audio') {
          await audio.moderate(tx, current, t, d, event);
          tx.create(op, { id: ref.id, at, fingerprint });
          return ref.id;
        }
        const reply = authorActions.includes(d.status);
        allow(reply ? t.author === current.id : current.admin);
        decideRemark(t, d, event);
        tx.update(ref, {
          status: event.status,
          updated: at,
          unread: !reply,
          version: t.version + 1,
          history: [...t.history, event],
          mediaIds: [...t.mediaIds, ...files.map((f) => f.id)],
        });
        if (d.status !== 'new')
          log(
            tx,
            current,
            'Обращение · ' + decisions[d.status],
            t.card.word + ' · ' + ref.id.slice(0, 8),
          );
      }
      tx.create(op, { id: ref.id, at, fingerprint });
      return ref.id;
    });
    if (proposal && result !== ref.id)
      await file('bookAudio/' + card.id + '/' + ref.id)
        .delete()
        .catch(() => {});
    await Promise.allSettled(inputs.map((f) => file('reviewInbox/' + p.id + '/' + f.id).delete()));
    return result;
  });
};
