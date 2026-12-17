# GitHub Actions и Firebase Hosting

[Открыть запуски на GitHub](https://github.com/Quo0/khalmg-book/actions/workflows/ci.yml) · [Исходный workflow](https://github.com/Quo0/khalmg-book/blob/main/.github/workflows/ci.yml)

## Что проверяется

При push в ветку и при pull request в `main` задание `verify` устанавливает зависимости и запускает `npm run verify`. В него входят проверка колод, ESLint, модульные тесты, сборка Angular, Playwright и документация. Затем GitHub Actions собирает PWA с тестовым файлом `tools/firebase-web.demo.json`, открывает её без сети и проверяет работу группы на эмуляторах Firebase. Для Functions используется Node.js 22, для приложения Node.js 24.

Ключи для этого задания не нужны. В GitHub нет исходного PDF, локальных разделов и личных данных ученика. Тесты с PDF явно пропускаются. Перед пилотом выполните [локальные проверки](./) с подготовленной книгой.

## Как выпустить сайт

1. Сначала подготовьте [рабочий проект](../architecture/firebase). Публикация Hosting не обновляет функции, правила Firestore и Storage или CORS. Проверьте появление профиля после входа и чтение файла с разрешённого адреса.
2. Откройте Actions → «Проверка и публикация» → Run workflow. Выберите `main` и оставьте флажок публикации снятым. После общих проверок задание `hosting` соберёт рабочую версию, проверит её в браузере и запросит список сайтов через Firebase CLI. В этом режиме работающий сайт не изменяется.
3. Для первого выпуска повторите запуск с флажком «Опубликовать проверенную сборку на Firebase Hosting». Проверьте адрес из итогов запуска на телефоне. Если в `main` уже есть более свежий коммит, старый запуск пропустит публикацию.
4. Для автоматических выпусков после успешных проверок задайте переменную **репозитория** `AUTO_DEPLOY_HOSTING` равной `true` в Settings → Secrets and variables → Actions → Variables. Удалите её или установите `false`, чтобы вернуться к ручному режиму. Запуск вручную без флажка всегда выполняет только проверку.

Для возврата на предыдущую версию используйте историю выпусков в консоли Firebase Hosting. При включённой автоматизации сначала отключите её и отмените незавершённые выпуски. После восстановления исправьте `main` через обычный коммит или revert.

## Настройки доступа

Задание `hosting` работает с окружением GitHub `firebase-hosting` и веткой `main`. Для подключения используются [GitHub OIDC](https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/configuring-openid-connect-in-google-cloud-platform) и [Workload Identity Federation](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines). Постоянный ключ сервисного аккаунта в GitHub не требуется.

| Параметр окружения | Назначение |
|---|---|
| Секрет `FIREBASE_WEB_CONFIG` | Однострочный JSON конфигурации веб-приложения из `.local/firebase-web.json`. Эти поля войдут в браузерную сборку. |
| Переменная `FIREBASE_WIF_PROVIDER` | Полное имя провайдера вида `projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER` |
| Переменная `FIREBASE_HOSTING_SA` | Адрес отдельного сервисного аккаунта для Hosting |

В проекте используется пул `khalmg-actions` с провайдером `github-main`. Доверие ограничено числовыми идентификаторами репозитория и владельца, веткой `refs/heads/main`, файлом `.github/workflows/ci.yml`, окружением `firebase-hosting` и событиями `push` и `workflow_dispatch`. Роль `roles/iam.workloadIdentityUser` выдана через атрибут `repository_id` только на аккаунте `github-hosting`. Изменения workflow проверяйте до слияния в `main`.

Для публикации используется пользовательская роль проекта `KhalmgHostingDeploy`. Она позволяет получить сведения о проекте и доступности API, посмотреть список сайтов и обновить Hosting. У неё нет разрешений на удаление сайтов, изменение базы, правил или функций. При восстановлении окружения сохраните ограничение на ветку `main` в Settings → Environments → firebase-hosting.
