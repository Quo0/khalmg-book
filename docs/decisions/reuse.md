# HSK и инструменты

Сопоставление с локальным проектом `D:\projects\hsk-audio-player`. В исходном приложении используются Vue и Pinia. В Хальмг book реализованы Angular-компоненты и сервисы.

| Исходник в HSK | Что переносится | Реализация здесь |
|---|---|---|
| src/utils/formatTime.ts, formatSize.ts | Чистые функции TypeScript можно брать целиком | Форматирование времени в AudioPanel |
| src/stores/theme.ts, ThemeSettings.vue | Три варианта темы, системный CSS, сохранение выбора | App и src/styles.scss, собственный ключ kb-theme |
| src/composables/usePinchZoom.ts, PhotoViewer.vue | Жесты, масштаб, блокировка перелистывания при увеличении | Reader и PdfRenderer |
| src/stores/downloads.ts, useTrackDownloader.ts | Статусы загрузок и раздельное хранение материалов | Downloads, Cache API, проверка SHA-256 |
| src/stores/player.ts, MiniPlayer.vue | Общий плеер, перемотка, скорость и отметки | Player и AudioPanel с A–B |
| docs/testing/features, e2e | Формат сценариев и проверки офлайна | VitePress, Vitest и Playwright |

Старые ключи кэша, права доступа, облачные идентификаторы и китайское содержимое оставлены в исходном проекте. Схема DI с подменяемыми классами ориентирована на локальный пример karate-tournament.

## Скиллы для следующих веток

Скиллы нужны только агенту разработки. Запуск приложения от них не зависит.

- [Angular Skills](https://github.com/angular/skills) для компонентов, DI и реактивного состояния. Установка через `npx skills add https://github.com/angular/skills`.
- [Firebase Agent Skills](https://github.com/firebase/agent-skills) для Auth, Firestore, Functions и правил. Установка через `npx skills add firebase/skills`.
- [Playwright CLI](https://github.com/microsoft/playwright-cli) для интерактивной диагностики мобильных сценариев. После установки CLI выполните `playwright-cli install --skills`. Для тестов проекта достаточно зависимости @playwright/test.
- [Superpowers](https://github.com/obra/superpowers) для планирования, TDD и ревью. В текущей среде уже доступен.
- Навык PDF уже доступен. Для воспроизводимой нарезки используется локальный скрипт. Для FSRS достаточно [библиотеки](https://github.com/open-spaced-repetition/ts-fsrs), тестов и [описания интеграции](./fsrs).

Перед установкой проверяйте содержимое SKILL.md и выбирайте только нужные агенту модули.
