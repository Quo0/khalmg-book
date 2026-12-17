// Presentation only. Delivery is intentionally separate from creating a personal link.
const site = 'https://khalmg-book.web.app';
const clean = (value) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim();
const escape = (value) =>
  clean(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

function renderInvitationEmail(invite, link) {
  const url = new URL(link);
  if (
    url.origin !== site ||
    url.username ||
    url.password ||
    url.pathname !== '/group' ||
    url.search ||
    !/^#invite=(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|preview)$/.test(url.hash)
  )
    throw new Error('Некорректная ссылка приглашения');
  const teacher = invite.role === 'teacher';
  const name = clean(invite.name),
    by = clean(invite.invitedBy.name),
    title = clean(invite.title);
  if (!name || !by || (!teacher && (invite.role !== 'student' || !title)))
    throw new Error('Не хватает данных приглашения');
  const subject = teacher
    ? 'Вас приглашают преподавать в Хальмг book'
    : 'Вас приглашают в группу «' + title + '» · Хальмг book';
  const headline = teacher ? 'Преподавайте в Хальмг book' : 'Вас приглашают в группу';
  const group = teacher ? 'Кабинет преподавателя' : title;
  const intro = teacher
    ? by +
      ' приглашает вас преподавать калмыцкий язык. Вы сможете создавать группы, добавлять материалы и давать задания.'
    : by +
      ' приглашает вас изучать калмыцкий язык вместе. В группе вас ждут задания, слова для тренировки и материалы к занятиям.';
  const action = teacher ? 'Принять приглашение' : 'Вступить в группу';
  const help =
    'Если вы уже занимаетесь в Хальмг book, войдите в свой аккаунт. Все группы и прогресс сохранятся. Впервые здесь? Мы поможем создать аккаунт по ссылке.';
  const until =
    'Ссылка действует до ' +
    new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Moscow',
    }).format(new Date(invite.expires)) +
    ' мск.';
  const footer =
    'Ссылка предназначена только для вас. Если вы не ждали приглашения, просто пропустите это письмо.';
  const text = [
    'Хальмг book',
    headline,
    group,
    'Здравствуйте, ' + name + '!',
    intro,
    action + ' → ' + url.href,
    help,
    until,
    footer,
  ].join('\n\n');
  const html = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(subject)}</title></head>
<body style="margin:0;background:#f8f7f2;color:#233831;font-family:Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${escape(by)} приглашает вас · ${escape(group)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8f7f2"><tr><td align="center" style="padding:24px 12px 36px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fffefa;border:1px solid #e4e3db;border-radius:22px;overflow:hidden">
<tr><td style="padding:24px 6%;font:bold 26px Georgia,serif"><img width="38" height="38" src="${site}/192.png" alt="" style="border:0;vertical-align:middle;border-radius:10px">&nbsp; Хальмг <em style="font-weight:normal;color:#a13d2a">book</em></td></tr>
<tr><td style="background:#1e5046;padding:28px 6% 32px;color:#fffcf0">
<p style="margin:0 0 12px;font-size:13px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase;color:#ffd192">${headline}</p>
<h1 style="font:bold 32px/1.16 Georgia,serif;margin:0;overflow-wrap:anywhere">${escape(group)}</h1></td></tr>
<tr><td style="padding:26px 6% 28px;font-size:16px;line-height:1.55;overflow-wrap:anywhere">
<p style="font:bold 23px/1.3 Georgia,serif;margin:0 0 12px">Здравствуйте, ${escape(name)}!</p>
<p style="margin:0 0 24px">${escape(intro)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td align="center" bgcolor="#a13d2a" style="border-radius:13px">
<a href="${escape(url.href)}" style="display:block;color:white;text-decoration:none;padding:15px 8px;font:bold 16px Arial,sans-serif">${action} &nbsp;→</a>
</td></tr></table>
<p style="font-size:13px;color:#596b63;text-align:center;margin:10px 0 24px">${escape(until)}</p>
<p style="font-size:14px;color:#425951;line-height:1.55;margin:0;padding:16px;background:#eff4ee;border-radius:12px">${help}</p>
<p style="font-size:13px;line-height:1.55;color:#66746d;margin:22px 0 0">${footer}</p>
</td></tr></table>
</td></tr></table></body></html>`;
  return { subject, html, text };
}
module.exports = { renderInvitationEmail };
