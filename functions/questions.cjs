const { HttpsError } = require('firebase-functions/v2/https');
const { randomUUID } = require('node:crypto');

// A private conversation belongs to one enrolment and one teacher appointment.
// Old group documents predate the appointment counter and start at zero.
const epoch = (g) => g.teacherEpoch ?? 0;
const teaches = (p, g) => (p.admin || p.teacher) && p.id === g.teacher;
const member = (g, id) => g.members.find((m) => m.id === id);
const target = (g, m, visibility) => ({
  group: g.id,
  teacher: g.teacher,
  teacherEpoch: epoch(g),
  joinedAt: m.joinedAt ?? 0,
  visibility,
});

function view(p, g, q) {
  const author = member(g, q.author);
  const enrolled = author && (author.joinedAt ?? 0) === q.joinedAt;
  const shared = q.visibility === 'group';
  const current = enrolled && (shared || (q.teacher === g.teacher && q.teacherEpoch === epoch(g)));
  let role;
  if (teaches(p, g) && (current || shared)) role = 'teacher';
  else if (p.id === q.author && current) role = 'student';
  else if (!shared && p.id === q.author) role = 'archive';
  else if (shared && member(g, p.id)) role = 'reader';
  else return null;

  // Return an allowlist. Even the question and message IDs must not identify the student.
  const teacher = role === 'teacher';
  const archived = role === 'archive';
  const unread = teacher
    ? q.last === 'student' && (q.readEpoch !== epoch(g) || q.teacherRead < q.seq)
    : role === 'student' && q.last === 'teacher' && q.studentRead < q.seq;
  return {
    id: q.id,
    group: q.group,
    title: g.title,
    page: q.page,
    visibility: q.visibility,
    role,
    unread: !!current && unread,
    seq: q.seq,
    last: q.last,
    updatedAt: q.updatedAt,
    preview: q.preview,
    teacherName: archived ? q.teacherName : g.teacherName,
    ...(teacher && enrolled && { studentName: author.name }),
    ...((teacher || role === 'student') && current && { target: target(g, author, q.visibility) }),
  };
}

module.exports = ({ db, transaction, requireAccess, field, key, byId, hash }) => {
  const threads = db.collection('questions');
  const groups = db.collection('groups');

  async function list(tx, p) {
    const [active, own] = await Promise.all([
      tx.get(groups.where('access', 'array-contains', p.id)),
      tx.get(threads.where('author', '==', p.id)),
    ]);
    const visible = new Map();
    const known = new Map(active.docs.map((d) => [d.id, d.data()]));
    for (const g of known.values()) {
      if (!teaches(p, g) && !member(g, p.id)) continue;
      const source = teaches(p, g) ? 'group' : 'sharedGroup';
      const rows = await tx.get(threads.where(source, '==', g.id));
      for (const row of rows.docs) visible.set(row.id, row.data());
    }
    for (const row of own.docs) {
      const q = row.data();
      if (!known.has(q.group)) known.set(q.group, (await tx.get(groups.doc(q.group))).data());
      visible.set(row.id, q);
    }
    return [...visible.values()]
      .flatMap((q) => {
        const g = known.get(q.group);
        const item = g && view(p, g, q);
        return item ? [item] : [];
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async function send(tx, p, d) {
    const { owner, target: t, page } = d;
    requireAccess(owner === p.id && t && ['private', 'group'].includes(t.visibility));
    const text = field(d.text, 4000);
    if (!Number.isInteger(page) || page < 0 || page > 328)
      throw new HttpsError('invalid-argument', 'Проверьте страницу');
    const group = key(t.group);
    const previous = d.thread === undefined ? null : key(d.thread);
    const receipt = db.collection('questionDeliveries').doc(hash(p.id + ':' + key(d.id)));
    const fingerprint = hash(
      JSON.stringify([
        previous,
        group,
        t.teacher,
        t.teacherEpoch,
        t.joinedAt,
        t.visibility,
        page,
        text,
      ]),
    );
    const delivered = (await tx.get(receipt)).data();
    if (delivered) {
      requireAccess(delivered.fingerprint === fingerprint);
      return delivered.thread;
    }
    const g = (await tx.get(groups.doc(group))).data();
    requireAccess(g && t.teacher === g.teacher && t.teacherEpoch === epoch(g));
    const ref = threads.doc(previous ?? randomUUID());
    const old = previous ? (await tx.get(ref)).data() : null;
    const author = member(g, previous ? old?.author : p.id);
    requireAccess(author && (author.joinedAt ?? 0) === t.joinedAt && g.teacher !== author.id);
    const role = teaches(p, g) ? 'teacher' : 'student';
    if (previous) {
      const access = old && view(p, g, old);
      requireAccess(
        access?.target &&
          access.role === role &&
          old.group === group &&
          old.visibility === t.visibility &&
          old.page === page,
      );
    } else {
      requireAccess(role === 'student');
    }
    const recipient = (await byId(tx, role === 'teacher' ? author.id : g.teacher)).data();
    requireAccess(recipient.status === 'active' && (role === 'teacher' || teaches(recipient, g)));
    const at = Date.now(),
      seq = (old?.seq ?? 0) + 1;
    const update = { last: role, updatedAt: at, seq };
    if (old) tx.update(ref, update);
    else
      tx.create(ref, {
        id: ref.id,
        ...target(g, author, t.visibility),
        author: p.id,
        teacherName: g.teacherName,
        sharedGroup: t.visibility === 'group' ? group : null,
        page,
        preview: text.slice(0, 160),
        teacherRead: 0,
        studentRead: 0,
        readEpoch: epoch(g),
        ...update,
      });
    tx.create(ref.collection('messages').doc(), {
      seq,
      role,
      text,
      at,
      ...(role === 'teacher' && { teacherName: p.name, teacherEpoch: epoch(g) }),
    });
    tx.create(receipt, { fingerprint, thread: ref.id });
    return ref.id;
  }

  return transaction(async (tx, p, d) => {
    if (d.action === 'list') return list(tx, p);
    if (d.action === 'send') return send(tx, p, d);
    const ref = threads.doc(key(d.id));
    const q = (await tx.get(ref)).data();
    requireAccess(q);
    const g = (await tx.get(groups.doc(q.group))).data();
    const item = g && view(p, g, q);
    requireAccess(item);
    if (d.action === 'open') {
      const rows = await tx.get(ref.collection('messages').orderBy('seq'));
      return { thread: item, messages: rows.docs.map((row) => row.data()) };
    }
    if (d.action === 'hide') {
      requireAccess(item.role === 'teacher' && q.visibility === 'group');
      tx.update(ref, {
        visibility: 'private',
        sharedGroup: null,
        teacher: g.teacher,
        teacherEpoch: epoch(g),
        teacherName: g.teacherName,
      });
      return null;
    }
    requireAccess(
      d.action === 'read' && item.target && Number.isInteger(d.seq) && d.seq > 0 && d.seq <= q.seq,
    );
    // Opening an older snapshot cannot consume messages that arrived in the meantime.
    if (item.unread && d.seq === q.seq)
      tx.update(
        ref,
        item.role === 'teacher'
          ? { teacherRead: d.seq, readEpoch: epoch(g) }
          : { studentRead: d.seq },
      );
    return null;
  });
};
