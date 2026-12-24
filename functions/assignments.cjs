const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue } = require('firebase-admin/firestore');

function valid(condition) {
  if (!condition) throw new HttpsError('invalid-argument', 'Проверьте состав задания и срок.');
}
function checkDate(value) {
  valid(
    typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
  );
  return value;
}
function content(a) {
  const list = (values, test) =>
    Array.isArray(values) && new Set(values).size === values.length && values.every(test);
  const text = (s) => typeof s === 'string' && !!s.trim();
  const key = (s) => text(s) && /^[a-zA-Z0-9_-]{1,100}$/.test(s);
  const lessons = a.lessons ?? [a.lesson],
    materialIds = a.materialIds ?? [];
  valid(
    text(a.title) &&
      a.title.length <= 160 &&
      list(lessons, (n) => Number.isInteger(n) && n >= 1 && n <= 25) &&
      lessons[0] === a.lesson &&
      list(a.words, key) &&
      ['k', 'r', 'both'].includes(a.direction) &&
      Array.isArray(a.tasks) &&
      a.tasks.every(text) &&
      list(a.taskIds, key) &&
      a.taskIds.length === a.tasks.length &&
      (a.words.length || a.tasks.length) &&
      list(materialIds, key),
  );
  let sections;
  if (a.sections != null) {
    valid(
      Array.isArray(a.sections) &&
        a.sections.length &&
        a.tasks.length <= 60 &&
        a.tasks.every((t) => t.length <= 4000) &&
        list(
          a.sections.map((s) => s?.id),
          key,
        ),
    );
    const answers = [];
    let index = 0,
      recordings = 0;
    sections = a.sections.map(({ id, title, blocks }) => {
      valid(text(title) && title.length <= 4000 && Array.isArray(blocks) && blocks.length);
      return {
        id,
        title: title.trim(),
        blocks: blocks.map((b) => {
          valid(
            b &&
              b.id === a.taskIds[index++] &&
              key(b.id) &&
              ['check', 'written', 'audio'].includes(b.kind),
          );
          if (b.kind !== 'check') answers.push(b.id);
          if (b.kind === 'audio') recordings++;
          return { id: b.id, kind: b.kind };
        }),
      };
    });
    valid(
      index === a.tasks.length &&
        recordings <= 8 &&
        isDeepStrictEqual(answers, a.written?.taskIds ?? []),
    );
  }
  let written;
  if (a.written != null) {
    const { instruction, taskIds } = a.written;
    valid(
      (sections ? instruction === '' : text(instruction)) &&
        instruction.length <= 4000 &&
        list(
          taskIds,
          (id) =>
            key(id) && a.taskIds.includes(id) && a.tasks[a.taskIds.indexOf(id)].length <= 4000,
        ) &&
        taskIds.length > 0 &&
        taskIds.length <= 40,
    );
    written = { instruction: instruction.trim(), taskIds };
  }
  return {
    ...(sections && { sections }),
    ...(written && { written }),
    title: a.title.trim(),
    lesson: a.lesson,
    lessons,
    materialIds,
    direction: a.direction,
    words: a.words,
    tasks: a.tasks,
    taskIds: a.taskIds,
    deadline: checkDate(a.deadline),
  };
}
// Clients may report checkboxes only. The server owns credit for submitted work.
function creditedTasks(a, requested, written) {
  if (!a.written) return requested;
  const checked = new Set(requested);
  const ids = new Set(a.written.taskIds);
  return a.taskIds.flatMap((id, i) => ((ids.has(id) ? written : checked.has(i)) ? [i] : []));
}
function done(a, s, g) {
  if (a.written) {
    const member = g.members.find((m) => m.id === s.student);
    if (!member || s.written?.joinedAt !== (member.joinedAt ?? 0)) return false;
  }
  return s && !s.pending && s.count === a.words.length && s.tasks.length === a.tasks.length;
}
function remap(old, a, s) {
  const checked = new Set(s.tasks.map((i) => old.taskIds?.[i] ?? String(i)));
  const tasks = a.taskIds.flatMap((id, i) => (checked.has(id) ? [i] : []));
  // Reports deliberately contain only an aggregate. Never infer which subset a pupil knew.
  const sameDirection = old.direction === a.direction;
  const remaining = old.words.filter((w) => a.words.includes(w)).length;
  const exact = sameDirection && (remaining === old.words.length || s.count === old.words.length);
  const pending = !!(a.words.length && (s.pending || (!exact && s.count)));
  return {
    ...s,
    tasks,
    count: pending ? 0 : Math.min(s.count, remaining),
    pending,
    revision: a.revision,
  };
}
function writtenPrompts(a) {
  if (!a.written) return null;
  const contexts = new Map(
    a.sections?.flatMap((s) => s.blocks.map((b) => [b.id, [s.id, s.title, b.kind]])),
  );
  return new Map(
    a.written.taskIds.map((id) => [
      id,
      [
        ...(contexts.get(id) ?? ['legacy', a.written.instruction, 'written']),
        a.tasks[a.taskIds.indexOf(id)],
      ],
    ]),
  );
}
function draftContent(a) {
  return {
    ...(a.sections && {
      sections: a.sections.map((s) => ({ title: s.title, kinds: s.blocks.map((b) => b.kind) })),
    }),
    ...(a.written && {
      written: {
        instruction: a.written.instruction,
        // Compare positions, since a kept draft has different IDs.
        taskIds: a.taskIds.flatMap((id, i) => (a.written.taskIds.includes(id) ? [i] : [])),
      },
    }),
    title: a.title.trim(),
    lesson: a.lesson,
    lessons: a.lessons ?? [a.lesson],
    words: a.words,
    tasks: a.tasks,
    direction: a.direction,
    materialIds: a.materialIds ?? [],
  };
}

async function saveRecalledDraft(tx, group, owner, work, at, candidate) {
  const events = group.firestore.collection('users').doc(owner).collection('events');
  const data = draftContent(work);
  // A kept draft can have changed on another device. Only reuse the latest identical version.
  if (candidate) {
    const history = await tx.get(events.where('key', '==', 'draft:' + candidate));
    const last = history.docs
      .map((d) => d.data())
      .filter((e) => e.type === 'put')
      .sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))[0];
    if (last?.value) {
      try {
        const draft = JSON.parse(last.value);
        if (
          draft.id === candidate &&
          !draft.deletedAt &&
          (!data.materialIds.length || draft.group === group.id) &&
          isDeepStrictEqual(data, draftContent(draft))
        )
          return;
      } catch {
        // A malformed personal entry must not prevent recovery of the group assignment.
      }
    }
  }
  const draft = {
    ...data,
    id: randomUUID(),
    group: group.id,
    deadline: '',
    taskIds: data.tasks.map(() => randomUUID()),
    createdAt: at,
  };
  if (data.written) draft.written.taskIds = data.written.taskIds.map((i) => draft.taskIds[i]);
  if (data.sections) {
    let index = 0;
    draft.sections = data.sections.map((s) => ({
      id: randomUUID(),
      title: s.title,
      blocks: s.kinds.map((kind) => ({ id: draft.taskIds[index++], kind })),
    }));
  }
  const event = events.doc();
  tx.create(event, {
    id: event.id,
    type: 'put',
    key: 'draft:' + draft.id,
    value: JSON.stringify(draft),
    at,
    receivedAt: FieldValue.serverTimestamp(),
  });
}

async function change(tx, snap, items, action, key, teacher, message, draftId) {
  const g = snap.data(),
    group = snap.ref,
    at = Date.now();
  valid(['publish', 'edit', 'reopen', 'archive', 'delete', 'restore', 'recall'].includes(action));
  valid(
    Array.isArray(items) &&
      items.length > 0 &&
      items.length <= 100 &&
      new Set(items.map((a) => a.id)).size === items.length,
  );
  if (['edit', 'reopen', 'publish', 'recall'].includes(action)) valid(items.length === 1);
  const ops = [];
  for (const a of items) {
    const id = key(a.id);
    valid(a.group === group.id);
    const work = group.collection('work').doc(id);
    const trash = group.collection('workTrash').doc(id);
    const source = action === 'restore' ? trash : work;
    const old = (await tx.get(source)).data();
    if (action === 'publish') {
      if (old || (await tx.get(trash)).exists)
        throw new HttpsError('already-exists', 'Задание уже создано. Обновите список.');
    } else if (!old || (old.revision ?? 0) !== (a.revision ?? 0)) {
      throw new HttpsError('aborted', 'Задание изменилось. Обновите список и повторите попытку.');
    }
    const revision = (old?.revision ?? 0) + 1;
    if (action === 'delete' || action === 'recall') {
      if (action === 'recall')
        await saveRecalledDraft(tx, group, g.teacher, old, at, draftId && key(draftId));
      ops.push(() => {
        tx.create(trash, { ...old, revision, deletedAt: at });
        tx.delete(work);
      });
    } else if (action === 'restore') {
      if (!old.deletedAt || at - old.deletedAt >= 30 * 86400000)
        throw new HttpsError('failed-precondition', 'Срок восстановления истёк.');
      const restored = { ...old, revision };
      delete restored.deletedAt;
      ops.push(() => {
        tx.create(work, restored);
        tx.delete(trash);
      });
    } else if (action === 'archive') {
      ops.push(() => tx.update(work, { archivedAt: at, revision }));
    } else if (action === 'reopen') {
      const deadline = checkDate(a.deadline);
      ops.push(() =>
        tx.update(work, {
          deadline,
          archivedAt: FieldValue.delete(),
          completedAt: FieldValue.delete(),
          revision,
        }),
      );
    } else {
      const data = content(a);
      if (old && !isDeepStrictEqual(writtenPrompts(old), writtenPrompts(data)))
        throw new HttpsError(
          'failed-precondition',
          'Измените вопросы с ответами в отдельном черновике.',
        );
      for (const file of data.materialIds) {
        const material = (await tx.get(group.collection('materials').doc(file))).data();
        valid(material?.group === group.id && data.lessons.includes(material.lesson));
      }
      const next = {
        ...old,
        ...data,
        group: group.id,
        id,
        revision,
        createdAt: old?.createdAt ?? at,
      };
      if (!data.sections) delete next.sections;
      if (message) {
        valid(
          typeof message.comment === 'string' &&
            message.comment.length <= 600 &&
            Array.isArray(message.changes) &&
            message.changes.length <= 10 &&
            message.changes.every((line) => typeof line === 'string' && line.length <= 180),
        );
        // A silent correction leaves the existing notice and its read marker untouched.
        next.notice = {
          id: String(revision),
          at,
          teacher: teacher || 'Преподаватель',
          kind: old ? 'edit' : 'new',
          changes: message.changes,
          comment: message.comment.trim(),
        };
      }
      if (old) {
        const scores = await tx.get(group.collection('scores').where('assignment', '==', id));
        const complete = new Set();
        for (const entry of scores.docs) {
          const updated = remap(old, next, entry.data());
          if (done(next, updated, g)) complete.add(updated.student);
          ops.push(() => tx.set(entry.ref, updated));
        }
        if (g.members.length && g.members.every((m) => complete.has(m.id)))
          next.completedAt = old.completedAt ?? at;
        else delete next.completedAt;
      }
      ops.push(() => tx.set(work, next));
    }
  }
  for (const op of ops) op();
}

async function completion(tx, group, g, a, score) {
  const work = group.collection('work').doc(score.assignment);
  if (!done(a, score, g)) {
    if (a.completedAt) tx.update(work, { completedAt: FieldValue.delete() });
    return;
  }
  if (a.completedAt) return;
  const reports = await tx.get(
    group.collection('scores').where('assignment', '==', score.assignment),
  );
  const complete = new Set(
    reports.docs
      .map((d) => d.data())
      .filter((s) => done(a, s, g))
      .map((s) => s.student),
  );
  complete.add(score.student);
  if (g.members.every((m) => complete.has(m.id))) tx.update(work, { completedAt: Date.now() });
}
module.exports = { change, completion, creditedTasks };
