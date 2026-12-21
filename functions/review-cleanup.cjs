const { bucket } = require('./review-media.cjs');
const { FieldPath } = require('firebase-admin/firestore');
const day = 86400000;
const closedRemarks = ['fixed', 'closed', 'declined'];
const retiredAudio = ['declined', 'replaced', 'withdrawn'];
const terminal = [...new Set([...closedRemarks, ...retiredAudio])];

function deleteAfter(item) {
  const statuses =
    item.kind === 'remark' ? closedRemarks : item.kind === 'audio' ? retiredAudio : [];
  return statuses.includes(item.status) && Number.isFinite(item.updated)
    ? item.updated + 30 * day
    : null;
}

// Page through terminal states, including decisions recorded before retention was introduced.
// Re-read in a transaction so a concurrent reopening always protects the attachments.
async function expireReviews(db, store, now) {
  const tickets = db.collection('cardReviews');
  const state = db.doc('cardReviewMaintenance/expiry');
  const cursor = (await state.get()).data()?.after;
  const page = tickets.where('status', 'in', terminal).orderBy(FieldPath.documentId()).limit(50);
  const batch = await (cursor ? page.startAfter(cursor) : page).get();
  const expired = batch.docs.filter((doc) => (deleteAfter(doc.data()) ?? Infinity) <= now);
  for (const doc of expired) {
    const paths = await db.runTransaction(async (tx) => {
      const item = (await tx.get(doc.ref)).data();
      if (!item || (deleteAfter(item) ?? Infinity) > now) return [];
      if (item.kind === 'audio') {
        const live = await tx.get(db.collection('bookAudio').doc(item.card.id));
        if (live.get('id') === doc.id) return [];
        const linked = await tx.get(tickets.where('audioId', '==', doc.id));
        if (linked.docs.some((link) => !closedRemarks.includes(link.get('status')))) return [];
      }
      tx.delete(doc.ref);
      return item.kind === 'audio'
        ? ['bookAudio/' + item.card.id + '/' + doc.id]
        : item.mediaIds.map((id) => 'reviewMedia/' + doc.id + '/' + id);
    });
    // Once the ticket is gone, Storage rules deny access. The orphan sweep retries failed deletes.
    await Promise.all(paths.map((path) => store.file(path).delete({ ignoreNotFound: true })));
  }
  await state.set({ after: batch.size === 50 ? batch.docs.at(-1).id : '' });
}

function canDelete(kind, created, item, id, now) {
  if (!Number.isFinite(created) || now - created < day) return false;
  if (kind === 'reviewInbox' || !item) return true;
  if (kind === 'reviewMedia') return !item.mediaIds.includes(id);
  return (
    kind === 'bookAudio' && retiredAudio.includes(item.status) && now - item.updated >= 30 * day
  );
}

// Run daily even without administrator visits. Visits can run one additional batch per hour.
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
  await expireReviews(db, store, now);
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
        if (linked.docs.some((doc) => !closedRemarks.includes(doc.data().status))) continue;
      }
      await object.delete({ ignoreNotFound: true, ifGenerationMatch: object.metadata.generation });
      if (kind === 'bookAudio' && item) await tickets.doc(ticket).update({ removedAt: now });
    }
    await state.set({ [kind]: next?.pageToken ?? '' }, { merge: true });
  }
}
module.exports = { canDelete, sweep, expireReviews, deleteAfter, closedRemarks };
