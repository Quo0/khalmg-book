const { randomBytes } = require('node:crypto');
const { onCall } = require('firebase-functions/v2/https');
const { check, file } = require('./review-media.cjs');

const { closedRemarks } = require('./review-cleanup.cjs');

// Explicit allow-list. Never return the discussion, profile, original filenames or a Storage URL.
function issueItem(t, draft) {
  check(
    t?.kind === 'remark' &&
      !closedRemarks.includes(t.status) &&
      t.id === draft.id &&
      t.version === draft.version,
    'Замечание изменилось. Обновите список.',
  );
  check(
    typeof draft.text === 'string' && draft.text.trim() && draft.text.length <= 8000,
    'Проверьте текст для передачи.',
  );
  const available = t.history.flatMap((h) => h.files);
  check(
    Array.isArray(draft.files) &&
      draft.files.length <= 25 &&
      new Set(draft.files).size === draft.files.length,
  );
  const files = draft.files.map((id) => {
    const found = available.find((f) => f.id === id);
    check(found);
    return { id, size: found.size, type: found.type, sha256: found.sha256 };
  });
  return {
    schema: 1,
    id: t.id,
    version: t.version,
    category: t.category,
    card: t.card,
    text: draft.text.trim(),
    files,
  };
}
function create({ db, actor, log, hash, requireAccess: allow, active }) {
  const grants = db.collection('cardReviewGrants');
  const summary = (id, data) => ({
    id,
    expires: data.expires,
    items: data.items.map((t) => t.id.slice(0, 8)),
  });
  async function manage(req) {
    const d = req.data;
    return db.runTransaction(async (tx) => {
      const p = await actor(tx, req);
      allow(p.admin);
      if (d.action === 'grants') {
        const rows = await tx.get(grants.where('uid', '==', req.auth.uid));
        return rows.docs
          .filter((r) => r.data().expires > Date.now())
          .map((r) => summary(r.id, r.data()));
      }
      if (d.action === 'revoke') {
        check(typeof d.id === 'string' && /^[a-f0-9]{64}$/.test(d.id));
        const ref = grants.doc(d.id);
        allow((await tx.get(ref)).data()?.uid === req.auth.uid);
        tx.delete(ref);
        log(tx, p, 'Отозван доступ к замечаниям', d.id.slice(0, 8));
        return true;
      }
      allow(d.action === 'grant');
      check(Array.isArray(d.items) && d.items.length > 0 && d.items.length <= 20);
      const items = [];
      for (const draft of d.items) {
        check(typeof draft.id === 'string' && /^[a-f0-9-]{36}$/.test(draft.id));
        const t = (await tx.get(db.collection('cardReviews').doc(draft.id))).data();
        items.push(issueItem(t, draft));
      }
      const secret = randomBytes(32).toString('hex');
      const ref = grants.doc(hash(secret));
      const data = {
        uid: req.auth.uid,
        owner: p.id,
        authTime: req.auth.token.auth_time,
        expires: Date.now() + 3600000,
        items,
      };
      tx.create(ref, data);
      log(tx, p, 'Доступ на час к замечаниям', items.map((t) => t.id.slice(0, 8)).join(', '));
      return { ...summary(ref.id, data), token: process.env.GCLOUD_PROJECT + '.' + secret };
    });
  }
  const pull = onCall(async (req) => {
    const d = req.data || {};
    allow(typeof d.token === 'string' && /^[a-f0-9]{64}$/.test(d.token));
    const data = (await grants.doc(hash(d.token)).get()).data();
    allow(data && data.expires > Date.now());
    const p = (await db.collection('profiles').doc(data.uid).get()).data();
    active(p, { auth_time: data.authTime });
    allow(p.admin && p.id === data.owner);
    if (d.action === 'list')
      return data.items.map((t) => ({
        id: t.id,
        version: t.version,
        word: t.card.word,
        category: t.category,
      }));
    const t = data.items.find((item) => item.id === d.id);
    allow(t);
    if (d.action === 'show') return t;
    allow(d.action === 'file');
    const f = t.files.find((item) => item.id === d.file);
    allow(f);
    const start = d.offset;
    check(Number.isSafeInteger(start) && start >= 0 && start < f.size);
    const [chunk] = await file('reviewMedia/' + t.id + '/' + f.id).download({
      start,
      end: Math.min(f.size, start + 1024 * 1024) - 1,
      validation: false,
    });
    return chunk.toString('base64');
  });
  return { manage, pull };
}
module.exports = { issueItem, create };
