import { mkdirSync, writeFileSync } from 'node:fs';
import { renderInvitationEmail } from '../functions/invitation-email.cjs';
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

mkdirSync('.local/mail', { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 740 } });
  await page.route('https://khalmg-book.web.app/192.png', (r) =>
    r.fulfill({ path: 'public/192.png', contentType: 'image/png' }),
  );
  for (const role of ['student', 'teacher']) {
    const { html, text, subject } = renderInvitationEmail(
      {
        role,
        name: 'Алексей',
        title: 'Калмыцкий для начинающих',
        invitedBy: { name: 'Анна' },
        expires: Date.UTC(2030, 11, 18, 16, 30),
      },
      'https://khalmg-book.web.app/group#invite=preview',
    );
    const file = resolve('.local/mail/' + role);
    writeFileSync(file + '.html', html);
    writeFileSync(file + '.txt', subject + '\n\n' + text);
    await page.goto(pathToFileURL(file + '.html').href);
    await page.screenshot({ path: file + '.png', fullPage: true });
    await page.setViewportSize({ width: 360, height: 720 });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      throw Error('Письмо не помещается на экране');
    await page.screenshot({ path: file + '-mobile.png', fullPage: true });
    await page.setViewportSize({ width: 640, height: 740 });
    console.log(file + '.html');
  }
} finally {
  await browser.close();
}
