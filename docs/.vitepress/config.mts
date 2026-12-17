import { defineConfig } from 'vitepress';
export default defineConfig({
  lang: 'ru-RU',
  title: 'Хальмг book',
  description: 'Практический курс калмыцкого языка',
  themeConfig: {
    nav: [
      { text: 'Фазы', link: '/tasks/' },
      { text: 'Проверки', link: '/testing/' },
    ],
    sidebar: [
      {
        text: 'Приложение',
        items: [
          { text: 'Начало', link: '/' },
          { text: 'План', link: '/tasks/' },
          { text: 'Архитектура', link: '/architecture/' },
          { text: 'Firebase', link: '/architecture/firebase' },
          { text: 'Учебник', link: '/content/' },
          { text: 'FSRS', link: '/decisions/fsrs' },
          { text: 'HSK и скиллы', link: '/decisions/reuse' },
          { text: 'Проверки', link: '/testing/' },
          { text: 'GitHub Actions', link: '/testing/github-actions' },
        ],
      },
    ],
    search: { provider: 'local' },
  },
});
