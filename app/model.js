export const version = '0.5.0';
export const statuses = { new: 'Новая', pending: 'Ждёт подтверждения', confirmed: 'Подтверждена', done: 'Выполнена', cancelled: 'Отменена', missed: 'Неявка' };
export const channels = ['Telegram', 'WhatsApp', 'MAX', 'Push'];
export const days = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
export const events = {
  new: 'Новая запись', confirmed: 'Подтверждение', reminder: 'Напоминание', request: 'Запрос подтверждения',
  moved: 'Перенос', cancelled: 'Отмена', return: 'Повторный визит', birthday: 'День рождения',
  missed: 'После неявки', offer: 'Акция', campaign: 'Рассылка', waitlist: 'Освободилось окно', master: 'Оповещение мастеру'
};
export const uid = () => crypto.randomUUID();
export const money = (value, currency = 'RUB') => new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2
}).format((value || 0) / 100);
export const cents = value => Math.round(Number(value || 0) * 100);
export const min = time => Number(time.split(':')[0]) * 60 + Number(time.split(':')[1]);
export const clock = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
export function today(zone = 'Asia/Vladivostok', instant = new Date()) {
  const values = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(instant).map(x => [x.type, x.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
export function plus(date, count) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + count);
  return value.toISOString().slice(0, 10);
}
export const weekday = date => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
export const dateText = (date, options = { day: 'numeric', month: 'long' }) =>
  date ? new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...options }).format(new Date(`${date}T12:00:00Z`)) : '—';
export const distance = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export function wallInstant(date, time, zone) {
  const target = Date.parse(`${date}T${time}:00Z`);
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
  });
  const wall = value => {
    const p = Object.fromEntries(format.formatToParts(value).map(({ type, value }) => [type, value]));
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
  };
  let value = target;
  for (let attempt = 0; attempt < 4; attempt++) {
    const delta = target - wall(value);
    if (!delta) return value;
    value += delta;
  }
  throw new Error('В выбранном часовом поясе это время пропущено при переводе часов.');
}
export const fullName = c => c && [c.name, c.surname].filter(Boolean).join(' ');
export function normalizePhone(value) {
  let phone = String(value ?? '').replace(/\D/g, '');
  if (phone.length === 10) phone = '7' + phone;
  if (phone.length === 11 && phone[0] === '8') phone = '7' + phone.slice(1);
  return phone ? '+' + phone : '';
}
export const validPhone = phone => /^\+\d{10,15}$/.test(phone);
export const isBusy = a => a.status !== 'cancelled';
export const byTime = (a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`);
export const activeServices = s => s.services.filter(x => !x.archived).sort((a, b) => a.order - b.order);
export const lookup = (s, collection, id) => s[collection].find(x => x.id === id);
export function totals(items) {
  return items.reduce((x, item) => ({ duration: x.duration + item.duration, buffer: x.buffer + item.buffer, price: x.price + item.price }),
    { duration: 0, buffer: 0, price: 0 });
}
export function schedule(s, date) {
  const day = s.exceptions.find(x => x.date === date) || s.week[weekday(date)];
  return day.open ? { start: min(day.start), end: min(day.end), pauses: [...(day.pauses || []), ...s.blocks.filter(x => x.from <= date && x.to >= date).map(x => ({ start: x.start, end: x.end }))] } : null;
}
export function slotProblem(s, date, time, duration, buffer, ignore) {
  const day = schedule(s, date);
  const start = min(time);
  const end = start + duration + buffer;
  if (!day || !Number.isFinite(start) || duration <= 0 || start < day.start || end > day.end) return 'Время выходит за рабочий график.';
  if (day.pauses.some(x => start < min(x.end) && end > min(x.start))) return 'Время пересекается с перерывом или блокировкой.';
  if (s.appointments.some(a => a.id !== ignore && isBusy(a) && a.date === date && start < min(a.time) + a.duration + a.buffer && end > min(a.time))) {
    return 'Это время уже занято. Выберите другое окно.';
  }
  return '';
}
export function slots(s, date, duration, buffer = 0, options = {}) {
  const day = schedule(s, date);
  if (!day) return [];
  const result = [];
  for (let at = day.start; at + duration + buffer <= day.end; at += s.settings.step) {
    const time = clock(at);
    if (slotProblem(s, date, time, duration, buffer, options.ignore)) continue;
    if (options.public) {
      try {
        if (wallInstant(date, time, s.settings.zone) < Date.now() + s.settings.lead * 3600000) continue;
      } catch { continue; }
    }
    result.push(time);
  }
  return result;
}
export const amountPaid = (s, id) => s.payments.filter(x => x.appointmentId === id).reduce((n, x) => n + x.amount, 0);
export const clientVisits = (s, id) => s.appointments.filter(x => x.clientId === id).sort(byTime);
export const visits = (s, id) => clientVisits(s, id).filter(x => x.status === 'done');
export const age = (s, c) => {
  const list = visits(s, c.id);
  if (list.length < 2) return 0;
  return Math.round(distance(list[0].date, list.at(-1).date) / (list.length - 1));
};
export function nextVisit(s, c) {
  const last = visits(s, c.id).at(-1);
  if (!last) return null;
  const specific = last.items.map(x => lookup(s, 'services', x.id)?.repeat).filter(Boolean);
  return { date: plus(last.date, c.repeat || (specific.length ? Math.min(...specific) : s.settings.repeat)), last };
}
export function needsReturn(s, c, date = today(s.settings.zone)) {
  const next = nextVisit(s, c);
  return Boolean(next && c.marketing && !c.archived && next.date <= date && !clientVisits(s, c.id).some(a =>
    a.date >= date && ['new', 'pending', 'confirmed'].includes(a.status) && a.items.some(i => next.last.items.some(j => i.id === j.id))));
}
export const balance = (s, id) => s.loyalty.filter(x => x.clientId === id && (!x.expires || x.expires >= today(s.settings.zone)))
  .reduce((n, x) => n + x.points, 0);
export function createClient(input) {
  const phone = normalizePhone(input.phone);
  if (!String(input.name || '').trim() || (phone && !validPhone(phone))) throw new Error('Укажите имя и корректный телефон.');
  return { ...input, id: input.id || uid(), name: input.name.trim(), phone, tags: input.tags || [], contacts: input.contacts || {},
    created: input.created || new Date().toISOString(), archived: Boolean(input.archived) };
}
export function demo() {
  const settings = { zone: 'Asia/Vladivostok', step: 15, currency: 'RUB', lead: 2, horizon: 30, deadline: 4, cancel: true, move: true,
    auto: true, repeat: 35, old: 60, loyalVisits: 3, loyalRate: 5, loyalExpiry: 0, quietFrom: '22:00', quietTo: '09:00',
    firstReminder: 24, nextReminder: 2, attempts: 3, frequency: 7, google: true, failGoogle: false, failSync: false, conflict: false,
    autoWaitlist: false, autoMarketing: false, brand: 'Dumas Garage', bio: 'Частный парикмахер · Владивосток', contact: '' };
  const date = today(settings.zone);
  const services = [
    { id: 's1', title: 'Мужская стрижка', category: 'Стрижки', duration: 45, buffer: 15, price: 150000, repeat: 30, color: 'peach', online: true },
    { id: 's2', title: 'Женская стрижка', category: 'Стрижки', duration: 60, buffer: 15, price: 220000, repeat: 45, color: 'sage', online: true },
    { id: 's3', title: 'Окрашивание', category: 'Окрашивание', duration: 90, buffer: 15, price: 450000, repeat: 40, color: 'lilac', online: true },
    { id: 's4', title: 'Укладка', category: 'Укладки', duration: 30, buffer: 10, price: 120000, repeat: 30, color: 'sand', online: true }
  ].map((item, order) => ({ ...item, order }));
  const clients = [
    ['Алексей', 'Волков', 'Постоянный'], ['Мария', 'Орлова', 'VIP'], ['Ирина', 'Соколова', 'Окрашивание'],
    ['Анна', 'Белова', 'Новый'], ['Денис', 'Морозов', 'Постоянный'], ['Полина', 'Романова', 'Постоянный']
  ].map(([name, surname, tag], i) => createClient({ id: 'c' + (i + 1), name, surname,
    phone: '+7000000000' + (i + 1), tags: [tag], consent: true, marketing: i !== 3, primary: 'Telegram',
    fallback: 'Push', contacts: { Telegram: 'демо-' + (i + 1), Push: 'демо-устройство' } }));
  const appointment = (id, day, time, c, service, status) => {
    const item = services[service];
    return { id, date: day, time, clientId: clients[c].id, items: [{ ...item }], ...totals([item]), status, source: 'Кабинет', note: '' };
  };
  const appointments = [
    appointment('a1', date, '10:00', 0, 0, 'done'), appointment('a2', date, '11:30', 1, 1, 'confirmed'),
    appointment('a3', date, '14:00', 2, 2, 'confirmed'), appointment('a4', date, '17:00', 3, 3, 'new'),
    appointment('a5', plus(date, 1), '12:00', 0, 0, 'confirmed'), appointment('a6', plus(date, -42), '12:00', 4, 0, 'done'),
    appointment('a7', plus(date, -55), '16:00', 5, 1, 'done'), appointment('a8', plus(date, -4), '12:00', 1, 1, 'done'),
    appointment('a9', plus(date, -2), '15:00', 2, 2, 'done')
  ];
  const payments = appointments.filter(a => a.status === 'done').map(a => ({ id: 'pay-' + a.id, appointmentId: a.id, amount: a.price, date: a.date, method: 'Перевод' }));
  const loyalty = appointments.filter(a => a.status === 'done').map(a => ({ id: 'points-' + a.id, appointmentId: a.id, clientId: a.clientId, points: Math.floor(a.price * settings.loyalRate / 10000), date: a.date, kind: 'За визит' }));
  const templates = Object.fromEntries(Object.keys(events).map(key => [key, { version: 1, text: {
    reminder: 'Здравствуйте, {имя}! Напоминаем о визите: {услуга}, {дата} в {время}.',
    return: 'Здравствуйте, {имя}! Пора обновить стрижку. Подберите время: {ссылка}',
    birthday: '{имя}, поздравляем с днём рождения! Dumas Garage',
    campaign: '{имя}, приглашаем в Dumas Garage. Запись: {ссылка}'
  }[key] || '{имя}, ' + events[key].toLowerCase() + ': {услуга}, {дата} в {время}. Стоимость {стоимость}. {ссылка}' }]));
  const week = days.map((_, i) => ({ open: i !== 6, start: '10:00', end: '19:00', pauses: [{ start: '13:00', end: '14:00' }] }));
  return { schema: 1, settings, week, clients, services, appointments, payments, loyalty, templates, exceptions: [], blocks: [],
    waitlist: [], expenses: [], jobs: [], campaigns: [], promotions: [], queue: [], audit: [], calendar: [], attachments: [],
    syncHistory: [], conflicts: [], receipts: {}, lastSync: '', syncError: '' };
}
