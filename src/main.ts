import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
appConfig()
  .then((c) => bootstrapApplication(App, c))
  .catch((error) => {
    console.error(error);
    document.body.textContent =
      'Не удалось запустить приложение. Проверьте конфигурацию и доступ к сети.';
  });
