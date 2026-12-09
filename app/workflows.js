import { age, amountPaid, balance, byTime, channels, clientVisits, dateText, distance, events, fullName, lookup,
  min, money, needsReturn, plus, slotProblem, slots, today, uid, visits, wallInstant } from './model.js';

const marketingEvents = ['return', 'birthday', 'offer', 'campaign'];
const current = (s, a) => wallInstant(a.date, a.time, s.settings.zone);
const actionable = a => ['new', 'pending', 'confirmed'].includes(a.status);
export function formatTemplate(s, key, c, a, template = s.templates[key].text) {
  const values = {
    имя: fullName(c) || 'гость', услуга: a?.items.map(x => x.title).join(', ') || 'услуги Dumas Garage',
    дата: a ? dateText(a.date) : 'по записи', время: a?.time ?? 'по записи',
    стоимость: a ? money(a.price, s.settings.currency) : 'по прайсу',
    ссылка: new URL('./#booking', location.href).href, контакт: s.settings.contact || s.settings.brand
  };
  return template.replace(/\{([^}]+)\}/g, (original, key) => values[key] || original);
}
export function enqueue(s, key, c, a, options = {}) {
  const allowed = marketingEvents.includes(key) ? c?.marketing : c?.consent;
  const routes = options.channel ? [options.channel] : [c?.primary, ...(c?.fallback || '').split(',')]
    .filter((channel, index, list) => channels.includes(channel) && c?.contacts?.[channel] && list.indexOf(channel) === index);
  if (!options.test && (!allowed || !routes.length)) return false;
  const fingerprint = options.key || [key, a?.id, a?.revision, c?.id, options.when, options.campaignId].join('|');
  if (s.jobs.some(x => x.key === fingerprint && x.status !== 'cancelled')) return false;
  s.jobs.unshift({ id: uid(), key: fingerprint, event: key, clientId: c?.id, appointmentId: a?.id,
    label: options.test ? 'Демонстрационный адресат' : fullName(c), channel: routes[0], routes, route: 0,
    text: formatTemplate(s, key, c, a, options.text).replace(/#booking(?=\s|$)/g, options.campaignId ? '#booking?campaign=' + options.campaignId : '#booking'), version: s.templates[key].version, campaignId: options.campaignId,
    due: options.when ?? Date.now(), status: 'queued', attempts: [], test: Boolean(options.test) });
  return true;
}
export function reconcilePoints(s, a) {
  const related = s.loyalty.filter(x => x.appointmentId === a.id);
  const desired = a.status === 'done' ? Math.floor(amountPaid(s, a.id) * s.settings.loyalRate / 10000) : 0;
  const delta = desired - related.reduce((sum, line) => sum + line.points, 0);
  if (!delta) return;
  const date = today(s.settings.zone);
  s.loyalty.unshift({ id: uid(), appointmentId: a.id, clientId: a.clientId, date, points: delta,
    kind: related.length ? 'Корректировка визита' : 'За визит',
    expires: related[0]?.expires || (s.settings.loyalExpiry ? plus(date, s.settings.loyalExpiry) : '') });
}
export function saveAppointment(s, a) {
  const previous = lookup(s, 'appointments', a.id);
  const moved = previous && (previous.date !== a.date || previous.time !== a.time ||
    previous.duration !== a.duration || previous.buffer !== a.buffer);
  if (!a.items.length || !lookup(s, 'clients', a.clientId)) throw new Error('Выберите клиента и услуги.');
  if (a.status !== 'cancelled' && (!previous || moved || previous.status === 'cancelled')) {
    const error = slotProblem(s, a.date, a.time, a.duration, a.buffer, a.id);
    if (error) throw new Error(error);
    current(s, a);
  }
  if (previous?.clientId !== a.clientId && previous && (amountPaid(s, a.id) || s.loyalty.some(x => x.appointmentId === a.id))) {
    throw new Error('У записи есть оплаты или бонусы. Клиента можно изменить через объединение карточек.');
  }
  a.revision = (previous?.revision || 0) + 1;
  a.updated = new Date().toISOString();
  a.history = [...(previous?.history || []), { at: a.updated, date: a.date, time: a.time, status: a.status }];
  if (previous) s.appointments[s.appointments.indexOf(previous)] = a;
  else s.appointments.push(a);
  for (const job of s.jobs) {
    if (job.appointmentId === a.id && job.status === 'queued') job.status = 'cancelled';
  }
  const client = lookup(s, 'clients', a.clientId);
  let key = !previous ? 'new' : moved ? 'moved' : '';
  if (previous?.status !== a.status && ['confirmed', 'cancelled', 'missed'].includes(a.status)) key = a.status;
  if (key) enqueue(s, key, client, a, key === 'missed' ? { when: Date.now() + 86400000 } : {});
  if (key) enqueue(s, 'master', client, a, { channel: 'Push', test: true });
  if (actionable(a)) {
    const remind = [s.settings.firstReminder, s.settings.nextReminder].filter((hours, i, all) => hours && all.indexOf(hours) === i);
    for (const hours of remind) {
      const when = current(s, a) - hours * 3600000;
      if (when > Date.now()) enqueue(s, 'reminder', client, a, { when });
    }
    if (a.status === 'pending') enqueue(s, 'request', client, a);
  }
  reconcilePoints(s, a);
  if (previous && (a.status === 'cancelled' || moved) && s.settings.autoWaitlist) {
    for (const entry of s.waitlist.filter(x => x.status === 'Ожидает' && x.from <= previous.date && x.to >= previous.date)) {
      const service = lookup(s, 'services', entry.serviceId);
      const time = service && slots(s, previous.date, service.duration, service.buffer, { public: true })
        .find(time => time >= entry.start && min(time) + service.duration <= min(entry.end) && time >= previous.time);
      if (time && enqueue(s, 'waitlist', lookup(s, 'clients', entry.clientId),
        { ...previous, time, items: [service] }, { key: 'waitlist|' + entry.id + '|' + a.revision })) entry.status = 'Приглашён';
    }
  }
  return a;
}
export const segments = {
  all: 'Все с согласием', new: 'Новые', returning: 'Постоянные', vip: 'VIP', absent: 'Давно не были',
  service: 'По услуге', birthday: 'Именинники', waiting: 'Лист ожидания', due: 'Пора пригласить'
};
export function recipients(s, segment, serviceId, date = today(s.settings.zone)) {
  return s.clients.filter(c => {
    if (c.archived || !c.marketing) return false;
    const history = visits(s, c.id);
    switch (segment) {
      case 'new': return history.length === 0;
      case 'returning': return history.length >= s.settings.loyalVisits;
      case 'vip': return c.tags.some(x => x.toLowerCase() === 'vip');
      case 'absent': return history.length && distance(history.at(-1).date, date) >= s.settings.old;
      case 'service': return history.some(a => a.items.some(i => i.id === serviceId));
      case 'birthday': return c.birthday && c.birthday.endsWith(date.slice(5));
      case 'waiting': return s.waitlist.some(x => x.clientId === c.id && x.status === 'Ожидает');
      case 'due': return needsReturn(s, c, date);
      default: return true;
    }
  });
}
export function saveCampaign(s, data) {
  const list = recipients(s, data.segment, data.serviceId, today(s.settings.zone, new Date(data.when)));
  if (!list.length) throw new Error('В выбранном сегменте нет получателей.');
  const campaign = { ...data, id: uid(), recipients: list.map(x => x.id), excluded: 0 };
  for (const c of list) {
    const recent = s.jobs.some(j => j.clientId === c.id && marketingEvents.includes(j.event) && j.status !== 'cancelled' &&
      j.status !== 'error' && Math.abs(j.due - data.when) < s.settings.frequency * 86400000);
    if (recent || !enqueue(s, 'campaign', c, null, { campaignId: campaign.id, when: data.when, text: data.text })) campaign.excluded++;
  }
  s.campaigns.unshift(campaign);
}
function quietUntil(s, now) {
  const { zone, quietFrom, quietTo } = s.settings;
  if (quietFrom === quietTo) return 0;
  const day = today(zone, new Date(now));
  const start = wallInstant(day, quietFrom, zone);
  const end = wallInstant(day, quietTo, zone);
  if (start < end) return now >= start && now < end ? end : 0;
  return now < end ? end : now >= start ? wallInstant(plus(day, 1), quietTo, zone) : 0;
}
export function simulateMessages(s, failed, now = Date.now()) {
  const date = today(s.settings.zone, new Date(now));
  if (s.settings.autoMarketing) {
    for (const [segment, event, stamp] of [['birthday', 'birthday', date], ['due', 'return', 'last']]) {
      for (const c of recipients(s, segment, null, date)) {
        const last = visits(s, c.id).at(-1);
        const recent = s.jobs.some(j => j.clientId === c.id && marketingEvents.includes(j.event) &&
          ['queued', 'sent', 'delivered'].includes(j.status) && Math.abs(j.due - now) < s.settings.frequency * 86400000);
        if (!recent) enqueue(s, event, c, null, { key: [event, c.id, stamp === 'last' ? last?.id : stamp].join('|') });
      }
    }
  }
  for (const j of s.jobs) {
    if (j.status !== 'queued' || j.due > now) continue;
    const c = lookup(s, 'clients', j.clientId);
    const a = lookup(s, 'appointments', j.appointmentId);
    if (s.conflicts.some(x => x.ref === j.appointmentId) && ['new','confirmed','request','moved','reminder'].includes(j.event)) continue;
    if (!j.test && (c?.archived || (marketingEvents.includes(j.event) ? !c?.marketing : !c?.consent))) {
      j.status = 'cancelled';
      continue;
    }
    if (j.event === 'reminder' && (!a || !actionable(a) || current(s, a) <= now)) {
      j.status = 'cancelled';
      continue;
    }
    const quiet = j.test ? 0 : quietUntil(s, now);
    if (quiet) {
      j.due = quiet;
      continue;
    }
    j.attempts.push({ at: now, channel: j.channel, result: j.channel === failed ? 'Имитация временного отказа' : 'Принято имитатором' });
    if (j.channel !== failed) {
      j.status = 'sent';
      j.sent = now;
      continue;
    }
    const count = j.attempts.filter(x => x.channel === j.channel && (!j.retryAt || x.at >= j.retryAt)).length;
    if (count < s.settings.attempts) j.due = now + count * 60000;
    else if (j.routes[j.route + 1]) {
      j.route++;
      j.channel = j.routes[j.route];
      j.due = now + 60000;
    } else j.status = 'error';
  }
}
export function simulateSync(s) {
  if (s.settings.failSync) {
    s.syncError = 'Имитатор API временно недоступен. Очередь сохранена.';
    return;
  }
  if (s.settings.conflict && !s.conflicts.length) {
    const op = s.queue.find(x => x.entity === 'appointments' && lookup(s, 'appointments', x.ref));
    if (op) {
      const local = lookup(s, 'appointments', op.ref);
      const remote = { ...structuredClone(local), date: plus(local.date, 1), status: 'confirmed' };
      s.conflicts.push({ id: uid(), ref: op.ref, local: structuredClone(local), remote });
    }
  }
  s.settings.conflict = false;
  const waiting = new Set(s.conflicts.map(x => x.ref));
  const accepted = s.queue.filter(x => !waiting.has(x.ref));
  s.syncHistory.unshift(...accepted.map(x => ({ ...x, status: 'simulated' })));
  s.queue = s.queue.filter(x => waiting.has(x.ref));
  s.lastSync = new Date().toISOString();
  s.syncError = s.conflicts.length ? 'Есть конфликт записи. Выберите версию в настройках.' : '';
  if (!s.settings.google) return;
  if (s.settings.failGoogle) {
    s.googleError = 'Имитатор Google Calendar недоступен. Повторите синхронизацию.';
    return;
  }
  const list = s.appointments.filter(a => a.status !== 'cancelled' && !waiting.has(a.id)).map(a => ({
    id: 'demo-' + a.id, appointmentId: a.id, date: a.date, time: a.time, duration: a.duration, title: a.items.map(x => x.title).join(', ')
  }));
  s.calendar = [...list, ...s.calendar.filter(x => waiting.has(x.appointmentId))];
  s.googleError = '';
  s.lastGoogle = s.lastSync;
}
export function mergeClients(s, keep, drop) {
  const a = lookup(s, 'clients', keep), b = lookup(s, 'clients', drop);
  if (!a || !b || a.id === b.id || a.archived || b.archived) throw new Error('Выберите две активные карточки.');
  if (s.conflicts.some(x => x.local.clientId === drop || x.remote.clientId === drop)) throw new Error('Сначала разрешите конфликт записи.');
  a.tags = [...new Set([...a.tags, ...b.tags])];
  a.contacts = { ...b.contacts, ...Object.fromEntries(Object.entries(a.contacts).filter(([, value]) => value)) };
  // Preserve withdrawals and require positively recorded consent for both records.
  a.consent &&= b.consent;
  a.marketing &&= b.marketing;
  for (const field of ['notes', 'preferences', 'formula']) {
    a[field] = [...new Set([a[field], b[field]].filter(Boolean))].join('\n');
  }
  a.birthday ||= b.birthday;
  a.repeat ||= b.repeat;
  a.discount = Math.max(a.discount || 0, b.discount || 0);
  a.primary ||= b.primary;
  a.fallback = [...new Set([...(a.fallback || '').split(','), ...(b.fallback || '').split(',')].filter(Boolean))].join(',');
  for (const name of ['appointments', 'jobs', 'waitlist', 'loyalty', 'attachments']) {
    for (const item of s[name]) if (item.clientId === drop) item.clientId = keep;
  }
  for (const campaign of s.campaigns) campaign.recipients = [...new Set(campaign.recipients.map(id => id === drop ? keep : id))];
  Object.assign(b, { archived: true, mergedInto: keep, phone: '', contacts: {}, notes: '', marketing: false });
}
export function analytics(s, from, to) {
  const between = date => date >= from && date <= to;
  const appointments = s.appointments.filter(a => between(a.date)).sort(byTime);
  const payments = s.payments.filter(x => between(x.date));
  const expenses = s.expenses.filter(x => between(x.date));
  const done = appointments.filter(a => a.status === 'done');
  const popular = {};
  for (const a of done) for (const item of a.items) popular[item.title] = (popular[item.title] || 0) + 1;
  const ids = [...new Set(done.map(a => a.clientId))];
  const newcomers = ids.filter(id => between(visits(s, id)[0].date)).length;
  return { appointments, payments, expenses, done, popular, newcomers, returning: ids.length - newcomers,
    visitsInterval: ids.map(id => age(s, lookup(s, 'clients', id))).filter(Boolean),
    expected: appointments.filter(a => a.status !== 'cancelled' && a.status !== 'missed').reduce((n, a) => n + a.price, 0),
    revenue: payments.reduce((n, x) => n + x.amount, 0), spending: expenses.reduce((n, x) => n + x.amount, 0),
    average: done.length ? Math.round(done.reduce((n, a) => n + amountPaid(s, a.id), 0) / done.length) : 0 };
}
export function adjustPoints(s, clientId, points, note, expiry) {
  if (!Number.isInteger(points) || !points || balance(s, clientId) + points < 0) throw new Error('Проверьте количество бонусов и доступный остаток.');
  s.loyalty.unshift({ id: uid(), clientId, points, note, expires: expiry, kind: points > 0 ? 'Начисление' : 'Списание', date: today(s.settings.zone) });
}
