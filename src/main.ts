import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { prepareStartup } from './app/infrastructure/updates';
import { BrowserInstallation } from './app/infrastructure/browser-installation';

if (prepareStartup()) {
  appConfig(new BrowserInstallation())
    .then((c) => bootstrapApplication(App, c))
    .catch((error) => {
      console.error(error);
      document.body.textContent = 'Не удалось запустить приложение. Проверьте подключение к сети. ';
      const recovery = document.createElement('a');
      recovery.href = '/update.html?ngsw-bypass=1';
      recovery.textContent = 'Обновить приложение';
      document.body.append(recovery);
    });
}
