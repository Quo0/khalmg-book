const { HttpsError } = require('firebase-functions/v2/https');
const { isDeepStrictEqual } = require('node:util');
const { completion, creditedTasks } = require('./assignments.cjs');

function validateLines(lines, ids, submit) {
  const allowed = new Set(ids);
  if (
    !Array.isArray(lines) ||
    !lines.length ||
    (submit && lines.length !== ids.length) ||
    !lines.every(
      (l) =>
        l &&
        allowed.delete(l.taskId) &&
        typeof l.text === 'string' &&
        l.text.trim() &&
        l.text.length <= 4000,
    )
  )
    throw new HttpsError('invalid-argument', 'Проверьте номера пунктов и текст ответов.');
  return lines.map(({ taskId, text }) => ({ taskId, text: text.trim() }));
}
function view(row) {
  if (!row) return null;
  const {
    group,
    assignment,
    student,
    joinedAt,
    teacher,
    teacherEpoch,
    revision,
    answers,
    submittedAt,
    comments,
    commentedAt,
  } = row;
  return {
    group,
    assignment,
    student,
    joinedAt,
    teacher,
    teacherEpoch,
    revision,
    answers,
    submittedAt,
    comments,
    ...(commentedAt && { commentedAt }),
  };
}

module.exports = ({ db, transaction, requireAccess, key, hash, byId }) =>
  transaction(async (tx, p, d) => {
    const group = db.collection('groups').doc(key(d.group));
    const g = (await tx.get(group)).data();
    const student = key(d.student);
    const member = g?.members.find((m) => m.id === student);
    const teacher = p.id === g?.teacher && (p.teacher || p.admin);
    requireAccess(member && (member.joinedAt ?? 0) === d.joinedAt && (teacher || p.id === student));
    const assignment = key(d.assignment);
    const a = (await tx.get(group.collection('work').doc(assignment))).data();
    requireAccess(a?.written);
    const ref = db
      .collection('writtenWork')
      .doc(hash(JSON.stringify([group.id, assignment, student, d.joinedAt])));
    const old = (await tx.get(ref)).data();
    const epoch = g.teacherEpoch ?? 0;
    if (teacher && old) requireAccess(old.teacher === p.id && old.teacherEpoch === epoch);
    if (d.action === 'get') {
      const result = view(old);
      // A learner can retire the exact local draft after losing the submit response.
      if (result && !teacher) result.submitId = old.submitId;
      return result;
    }

    const submit = d.action === 'submit';
    requireAccess(!g.archivedAt && (submit ? !teacher : d.action === 'comment' && teacher));
    requireAccess(d.teacher === g.teacher && d.teacherEpoch === epoch);
    if (d.revision !== a.revision)
      throw new HttpsError('aborted', 'Задание изменилось. Обновите его.');
    if (!submit && !old) throw new HttpsError('failed-precondition', 'Работа ещё не отправлена.');
    const recipient = (await byId(tx, submit ? g.teacher : student)).data();
    requireAccess(
      recipient.status === 'active' && (!submit || recipient.teacher || recipient.admin),
    );
    const requestId = key(d.requestId);
    const lines = validateLines(d.lines, a.written.taskIds, submit);
    if (submit ? old : old.commentedAt) {
      const same = submit
        ? old.submitId === requestId && isDeepStrictEqual(old.answers, lines)
        : old.commentId === requestId && isDeepStrictEqual(old.comments, lines);
      if (same) return view(old);
      throw new HttpsError('already-exists', 'Уже отправлено. Откройте сохранённую работу.');
    }
    const scoreRef = group.collection('scores').doc(assignment + '_' + student);
    const score = (await tx.get(scoreRef)).data();
    const at = Date.now();
    if (!submit) {
      const feedback = { comments: lines, commentedAt: at, commentId: requestId };
      tx.update(ref, feedback);
      tx.update(scoreRef, { 'written.commentedAt': at });
      return view({ ...old, ...feedback });
    }
    const row = {
      group: group.id,
      assignment,
      student,
      joinedAt: d.joinedAt,
      teacher: g.teacher,
      teacherEpoch: epoch,
      revision: a.revision,
      answers: lines,
      submittedAt: at,
      submitId: requestId,
      comments: [],
    };
    const written = { joinedAt: d.joinedAt, submittedAt: at };
    const updated = {
      count: 0,
      ...score,
      assignment,
      student,
      revision: a.revision,
      written,
      tasks: creditedTasks(a, score?.tasks ?? [], written),
      updatedAt: at,
    };
    await completion(tx, group, g, a, updated);
    tx.create(ref, row);
    tx.set(scoreRef, updated);
    return view(row);
  });
