import test from 'node:test';
import assert from 'node:assert/strict';
import { renderInvitationEmail } from '../functions/invitation-email.cjs';
const link = 'https://khalmg-book.web.app/group#invite=preview';
const invitation = {
  name: 'Маша <img src=x>',
  title: 'Калмыцкий & русский\r\nТест',
  role: 'student',
  invitedBy: { name: 'Анна <b>' },
  expires: Date.UTC(2030, 11, 18, 16, 30),
};
test('Student invitation is escaped and includes the group and sender in both versions', () => {
  const { subject, html, text } = renderInvitationEmail(invitation, link);
  assert.doesNotMatch(subject, /[\r\n]/);
  assert.match(html, /Калмыцкий &amp; русский/);
  assert.match(html, /Анна &lt;b&gt;/);
  assert.doesNotMatch(html, /<img src=x>/);
  assert.match(text, /Калмыцкий & русский/);
  for (const body of [html, text]) {
    assert.ok(body.includes(link));
    assert.match(body, /19:30 мск/);
    assert.match(body, /Вступить в группу/);
  }
});
test('Teacher invitation describes the teacher role and rejects other destinations', () => {
  const { html, text } = renderInvitationEmail({ ...invitation, role: 'teacher' }, link);
  for (const body of [html, text]) assert.match(body, /Кабинет преподавателя/);
  assert.throws(() =>
    renderInvitationEmail(invitation, link.replace('khalmg-book.web.app', 'other.invalid')),
  );
  assert.throws(() => renderInvitationEmail(invitation, link.replace('#invite', '#other')));
});
