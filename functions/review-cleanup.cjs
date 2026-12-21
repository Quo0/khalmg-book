const { bucket } = require('./review-media.cjs');
const day = 86400000;
function canDelete(kind, created, item, id, now) {
  if (!Number.isFinite(created) || now - created < day) return false;
  if (kind === 'reviewInbox' || !item) return true;
  if (kind === 'reviewMedia') return !item.mediaIds.includes(id);
  return (
    kind === 'bookAudio' &&
    ['declined', 'withdrawn', 'replaced'].includes(item.status) &&
    now - item.updated >= 30 * day
  );
}

// Bounded maintenance on administrator visits. Never scan the groups or the book library.
async function sweep(db, now = Date.now()) {
  const state = db.doc('cardReviewMaintenance/cleanup');
  const cursor = await db.runTransaction(async (tx) => {
    const data = (await tx.get(state)).data() || {};
    if (data.next > now) return null;
    tx.set(state, { next: now + 3600000 }, { merge: true });
    return data;
  });
  if (!cursor) return;
  const expired = await db
    .collection('cardReviewGrants')
    .where('expires', '<=', now)
    .limit(40)
    .get();
  await Promise.all(expired.docs.map((doc) => doc.ref.delete()));
  const store = bucket();
  const retry = await db
    .collection('cardReviews')
    .where('deletePending', '==', true)
    .limit(10)
    .get();
  for (const doc of retry.docs) {
    const data = doc.data();
    if (
      data.removedAt &&
      data.kind === 'audio' &&
      ['declined', 'replaced', 'withdrawn'].includes(data.status)
    ) {
      await store.file('bookAudio/' + data.card.id + '/' + doc.id).delete({ ignoreNotFound: true });
      await doc.ref.update({ deletePending: false });
    }
  }
  const tickets = db.collection('cardReviews');
  for (const kind of ['reviewInbox', 'reviewMedia', 'bookAudio']) {
    const [objects, next] = await store.getFiles({
      prefix: kind + '/',
      maxResults: 20,
      autoPaginate: false,
      ...(cursor[kind] ? { pageToken: cursor[kind] } : {}),
    });
    for (const object of objects) {
      const [, first, id] = object.name.split('/');
      const created = Date.parse(object.metadata.timeCreated);
      if (!id || now - created < day) continue;
      const ticket = kind === 'bookAudio' ? id : first;
      const item = kind === 'reviewInbox' ? null : (await tickets.doc(ticket).get()).data();
      if (!canDelete(kind, created, item, id, now)) continue;
      if (kind === 'bookAudio') {
        const live = (await db.collection('bookAudio').doc(first).get()).data();
        if (live?.id === ticket) continue;
        const linked = await tickets.where('audioId', '==', ticket).get();
        if (linked.docs.some((doc) => !['declined', 'fixed'].includes(doc.data().status))) continue;
      }
      await object.delete({ ignoreNotFound: true, ifGenerationMatch: object.metadata.generation });
      if (kind === 'bookAudio' && item) await tickets.doc(ticket).update({ removedAt: now });
    }
    await state.set({ [kind]: next?.pageToken ?? '' }, { merge: true });
  }
}
module.exports = { canDelete, sweep };
