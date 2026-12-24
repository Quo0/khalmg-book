const { HttpsError } = require('firebase-functions/v2/https');
const { isDeepStrictEqual } = require('node:util');
const { completion, creditedTasks } = require('./assignments.cjs');

function validateLines(lines, ids, submit) {
  const allowed = new Set(ids);
  if (
    !Array.isArray(lines) ||
    (!submit && !lines.length) ||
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
// One bounded private document per clip. No shared group file, token or public URL.
function validateClips(clips, ids) {
  const allowed = new Set(ids);
  const invalid = () => {
    throw new HttpsError('invalid-argument', 'Проверьте формат и размер аудиоответа.');
  };
  if (!Array.isArray(clips) || clips.length !== ids.length) invalid();
  return clips.map((clip) => {
    if (
      !clip ||
      !allowed.delete(clip.taskId) ||
      typeof clip.data !== 'string' ||
      clip.data.length > 699052
    )
      invalid();
    const { taskId, type, data } = clip;
    const bytes = Buffer.from(data, 'base64');
    if (bytes.length < 12 || bytes.length > 512 * 1024 || bytes.toString('base64') !== data)
      invalid();
    const at = (pos, tag) => bytes.toString('latin1', pos, pos + tag.length) === tag;
    const known =
      (type === 'audio/webm' && bytes.readUInt32BE(0) === 0x1a45dfa3) ||
      (type === 'audio/ogg' && at(0, 'OggS')) ||
      (type === 'audio/mp4' && at(4, 'ftyp')) ||
      (type === 'audio/mpeg' && (at(0, 'ID3') || (bytes.readUInt16BE(0) & 0xffe0) === 0xffe0)) ||
      (type === 'audio/wav' && at(0, 'RIFF') && at(8, 'WAVE'));
    if (!known) invalid();
    return { taskId, type, data };
  });
}
function view(row, clips) {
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
    ...(clips.length && { clips }),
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
    const clipRef = (id) => ref.collection('clips').doc(id);
    const existing = old?.clipIds?.length
      ? (await tx.getAll(...old.clipIds.map(clipRef))).map((doc) => {
          const { type, bytes } = doc.data();
          return { taskId: doc.id, type, data: bytes.toString('base64') };
        })
      : [];
    if (d.action === 'get') {
      const result = view(old, existing);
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
    const audioIds = submit
      ? (a.sections?.flatMap((s) => s.blocks.filter((b) => b.kind === 'audio').map((b) => b.id)) ??
        [])
      : [];
    const clips = validateClips(d.clips ?? [], audioIds);
    const lines = validateLines(
      d.lines,
      a.written.taskIds.filter((id) => !audioIds.includes(id)),
      submit,
    );
    if (submit ? old : old.commentedAt) {
      const same = submit
        ? old.submitId === requestId &&
          isDeepStrictEqual(old.answers, lines) &&
          isDeepStrictEqual(existing, clips)
        : old.commentId === requestId && isDeepStrictEqual(old.comments, lines);
      if (same) return view(old, existing);
      throw new HttpsError('already-exists', 'Уже отправлено. Откройте сохранённую работу.');
    }
    const scoreRef = group.collection('scores').doc(assignment + '_' + student);
    const score = (await tx.get(scoreRef)).data();
    const at = Date.now();
    if (!submit) {
      const feedback = { comments: lines, commentedAt: at, commentId: requestId };
      tx.update(ref, feedback);
      tx.update(scoreRef, { 'written.commentedAt': at });
      return view({ ...old, ...feedback }, existing);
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
      ...(clips.length && { clipIds: clips.map((c) => c.taskId) }),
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
    for (const { taskId, type, data } of clips) {
      tx.create(clipRef(taskId), { type, bytes: Buffer.from(data, 'base64') });
    }
    tx.create(ref, row);
    tx.set(scoreRef, updated);
    return view(row, clips);
  });
