const forms = new Intl.PluralRules('ru');
export function quantity(n: number, one: string, few: string, many: string) {
  const form = forms.select(n);
  return n + ' ' + (form === 'one' ? one : form === 'few' ? few : many);
}

export function assignmentCount(n: number) {
  return quantity(n, 'задание', 'задания', 'заданий');
}

const day = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' });
export function deadlineDate(iso: string, now: number) {
  const date = new Date(iso + 'T00:00:00');
  const year = date.getFullYear();
  return day.format(date) + (year === new Date(now).getFullYear() ? '' : ' ' + year);
}
