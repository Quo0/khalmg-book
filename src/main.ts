import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
// Remove the one-time network bypass so subsequent reloads also work offline.
const start = new URL(location.href);
if (start.searchParams.get('ngsw-bypass')?.startsWith('kb-')) {
  start.searchParams.delete('ngsw-bypass');
  history.replaceState(history.state, '', start);
}
appConfig()
  .then((c) => bootstrapApplication(App, c))
  .catch((error) => {
    console.error(error);
    document.body.textContent = 'Не удалось запустить приложение. Проверьте подключение к сети. ';
    const recovery = document.createElement('a');
    recovery.href = '/update.html?ngsw-bypass=1';
    recovery.textContent = 'Обновить приложение';
    document.body.append(recovery);
  });
