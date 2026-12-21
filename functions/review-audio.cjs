const { check, uuid } = require('./review-media.cjs');

module.exports = ({ db, allow, key, log, conflict }) => {
  const catalog = db.collection('bookAudio');
  const reviews = db.collection('cardReviews');
  // Re-check both before reading any bytes and in the transaction accepting the copy.
  async function groupSource(tx, p, word, source) {
    const group = db.collection('groups').doc(key(source.group));
    const classroom = (await tx.get(group)).data();
    allow(classroom && !classroom.archivedAt && classroom.teacher === p.id);
    const current = (await tx.get(group.collection('wordAudio').doc(word))).data();
    allow(current?.author === p.id);
    conflict(current.id === uuid(source.id));
    return ['wordAudio', group.id, word, p.id, current.id].join('/');
  }
  async function moderate(tx, p, t, d, event) {
    allow(p.admin);
    const { status } = d;
    check(
      (t.status === 'pending' && ['published', 'declined'].includes(status)) ||
        (t.status === 'published' && status === 'withdrawn'),
    );
    if (status !== 'published') check(event.text, 'Укажите причину решения.');
    const ref = catalog.doc(t.card.id);
    const live = (await tx.get(ref)).data();
    if (status !== 'declined') conflict((live?.id || '') === d.expectedAudio);
    if (status === 'published') {
      if (live) {
        const old = reviews.doc(live.id);
        const prior = (await tx.get(old)).data();
        conflict(prior?.status === 'published');
        tx.update(old, {
          status: 'replaced',
          version: prior.version + 1,
          updated: event.at,
          unread: true,
          history: [
            ...prior.history,
            { ...event, status: 'replaced', text: 'Утверждена другая запись учебника.' },
          ],
        });
      }
      tx.set(ref, { id: t.id, publishedAt: event.at });
    } else if (status === 'withdrawn') {
      conflict(live?.id === t.id);
      tx.delete(ref);
    }
    tx.update(reviews.doc(t.id), {
      status,
      version: t.version + 1,
      updated: event.at,
      unread: true,
      history: [...t.history, event],
    });
    log(
      tx,
      p,
      {
        published: 'Утверждена озвучка',
        withdrawn: 'Снята озвучка',
        declined: 'Отклонена озвучка',
      }[status],
      t.card.word + ' · ' + t.id.slice(0, 8),
    );
  }
  return { groupSource, moderate };
};
