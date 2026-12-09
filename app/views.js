import { activeServices, age, amountPaid, balance, byTime, channels, clientVisits, dateText, days, events, fullName,
  lookup, min, money, needsReturn, nextVisit, normalizePhone, plus, schedule, slots, statuses, today, visits, weekday, clock } from './model.js';
import { analytics, segments } from './workflows.js';
import { area, btn, card, check, empty, esc, field, grid, heading, icon, label, link, person, pill, row, select, table } from './ui.js';

export const nav = [
  ['home', 'Главная', 'home'], ['calendar', 'Календарь', 'calendar'], ['clients', 'Клиенты', 'users'],
  ['services', 'Услуги', 'scissors'], ['schedule', 'График', 'clock'], ['messages', 'Сообщения', 'message'],
  ['campaigns', 'Рассылки', 'send'], ['finance', 'Финансы', 'wallet'], ['stats', 'Статистика', 'chart'],
  ['loyalty', 'Лояльность', 'gift'], ['settings', 'Настройки', 'settings']
];
export const tone = { new: 'sand', pending: 'sand', confirmed: 'sage', done: 'sage', cancelled: 'neutral', missed: 'peach' };
const status = a => pill(statuses[a.status], tone[a.status]);
const labelVisit = a => a.items.map(x => x.title).join(', ');
const nameFor = (s, id) => fullName(lookup(s, 'clients', id)) || 'Карточка удалена';
const cash = (s, value) => money(value, s.settings.currency);
const serviceList = s => [['', 'Все услуги'], ...s.services.map(x => [x.id, x.title])];
const personButton = (s, a) => `<button class="plain" data-action="appointment" data-id="${esc(a.id)}">${esc(nameFor(s, a.clientId))}</button>`;
const dateRange = (v, title) => `<form data-form="period" class="filter period" aria-label="${title}">
  ${btn('Сегодня', 'range-day')}${btn('Неделя', 'range-week')}${btn('Месяц', 'range-month')}
  ${field('С', 'from', v.from, 'type="date" required')}${field('По', 'to', v.to, 'type="date" required')}
  <button class="btn" type="submit">Показать</button></form>`;
const stat = (title, value, foot, glyph, palette) => `<div class="stat"><div class="stat-top"><span class="stat-icon ${palette}">${icon(glyph, 20)}</span><span>${esc(title)}</span></div>
  <div class="stat-number">${esc(value)}</div><small>${esc(foot)}</small></div>`;
function appointmentsTable(s, list, options = {}) {
  const view = list.map(a => [`<span class="time-label">${options.date ? esc(dateText(a.date)) + ' · ' : ''}${esc(a.time)}</span>`,
    `<span class="table-person">${person(nameFor(s, a.clientId), a.items[0]?.color)}<span>${personButton(s, a)}${options.condensed ? `<small>${esc(labelVisit(a))}</small>` : `<small class="visit-service">${esc(labelVisit(a))}</small>`}</span></span>`,
    ...(!options.condensed ? [esc(labelVisit(a))] : []), status(a),
    ...(options.amount ? [esc(cash(s, a.price))] : [])]);
  return table(['Время', 'Клиент', ...(!options.condensed ? ['Услуга'] : []), 'Статус', ...(options.amount ? ['Стоимость'] : [])], view, 'Записей пока нет.');
}
function garageHeading(date, total) {
  const count = String(total).padStart(2, '0');
  return `<header class="garage-hero" aria-label="Главная">
    <div class="garage-hero-copy">
      <h1>Главная</h1>
      <p>${esc(dateText(date, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
      <div class="actions">
        ${btn('Новая запись', 'appointment', { icon: 'plus', kind: 'primary' })}
        ${btn('Новый клиент', 'client', { icon: 'users' })}
      </div>
    </div>
    <div class="workshop-ticket" aria-hidden="true">
      <span class="sheet-clip"></span><div class="service-ticket"><b>НАРЯД</b><span>${date.slice(8)} / ${date.slice(5, 7)}</span><strong>${count}</strong><small>ЗАПИСЕЙ НА СЕГОДНЯ</small><span class="ticket-stamp">DG</span></div>
    </div>
  </header>`;
}
export function home(s) {
  const date = today(s.settings.zone);
  const a = analytics(s, date, date);
  const list = a.appointments.filter(x => x.status !== 'cancelled');
  const next = s.appointments.filter(x => x.date > date && ['new','pending','confirmed'].includes(x.status)).sort(byTime).slice(0, 3);
  const available = slots(s, date, 30, 0, { public: true });
  const returns = s.clients.filter(c => needsReturn(s, c)).slice(0, 4);
  const errors = s.jobs.filter(j => j.status === 'error').length;
  return `${garageHeading(date, list.length)}
    <div class="stats">
      ${stat('Записи сегодня', list.length, `Выполнено: ${a.done.length}`, 'calendar', 'peach')}
      ${stat('Выручка за день', cash(s, a.revenue), 'Фактически получено', 'wallet', 'sage')}
      ${stat('Свободное время', available.length ? available[0] : '—', available.length ? `Вариантов на 30 мин: ${available.length}` : 'Сегодня окон нет', 'clock', 'sand')}
      ${stat('Пора пригласить', s.clients.filter(c => needsReturn(s, c)).length, 'Клиенты к повторному визиту', 'users', 'lilac')}
    </div>
    ${errors || s.syncError || s.googleError ? `<div class="banner warning">${icon('info')}${esc([s.syncError, s.googleError, errors ? `Ошибки сообщений: ${errors}` : ''].filter(Boolean).join(' · '))} ${link('Проверить', errors ? 'messages' : 'settings')}</div>` : ''}
    <div class="dashboard">
      ${card('Записи на сегодня', appointmentsTable(s, list, { amount: true }), link('Календарь', 'calendar'), 'appointments-panel')}
      ${card('Свободные окна', `<div class="panel-body"><p class="muted">Сегодня · на 30 минут</p><div class="slot-list">${available.slice(0, 8).map(x => btn(x, 'appointment-slot', { id: date + 'T' + x })).join('') || empty('Сегодня свободных окон нет.')}</div></div>`, '', 'slots-panel')}
      ${card('Ближайшие визиты', next.length ? next.map(x => row(nameFor(s, x.clientId), `${dateText(x.date)} · ${x.time} · ${labelVisit(x)}`, btn('Открыть', 'appointment', { id:x.id, kind:'subtle' }), person(nameFor(s, x.clientId), x.items[0].color))).join('') : empty('Предстоящих записей нет.'), link('Все записи', 'calendar'))}
      ${card('Пора пригласить', returns.length ? returns.map(c => row(fullName(c), `С ${dateText(nextVisit(s, c).date)}`, btn('Пригласить', 'invite', { id:c.id, kind:'subtle' }), person(fullName(c), 'lilac'))).join('') : empty('Повторные приглашения пока не нужны.'), link('Рассылки', 'campaigns'))}
    </div>`;
}
function weekDates(date) {
  const monday = plus(date, -weekday(date));
  return Array.from({ length: 7 }, (_, i) => plus(monday, i));
}
export function calendar(s, v) {
  const { date, mode } = v;
  const list = s.appointments.filter(a => a.date === date).sort(byTime);
  const day = schedule(s, date);
  const cell = (d, month = false) => {
    const list = s.appointments.filter(a => a.date === d).sort(byTime);
    return `<div class="cal-cell ${d === date ? 'selected' : ''} ${month && d.slice(0, 7) !== date.slice(0, 7) ? 'outside' : ''}">
      <button class="cal-day" data-action="calendar-day" data-id="${d}">${month ? Number(d.slice(-2)) : dateText(d, { weekday: 'short', day:'numeric', month:'short' })}</button>
      ${list.slice(0, month ? 2 : 20).map(a => `<button class="cal-event ${tone[a.status]}" title="${esc(statuses[a.status])}" data-action="appointment" data-id="${esc(a.id)}">${esc(a.time)} · ${esc(nameFor(s, a.clientId))}</button>`).join('')}
      ${month && list.length > 2 ? `<small>Ещё ${list.length - 2}</small>` : ''}</div>`;
  };
  let display;
  if (mode === 'day') {
    display = card('Журнал за день', appointmentsTable(s,list,{amount:true}) +
      `<div class="panel-body"><p class="muted">${day ? `Рабочее время ${clock(day.start)}–${clock(day.end)}` : 'Выходной'}${day?.pauses.length ? ' · Перерывы: ' + day.pauses.map(x => x.start + '–' + x.end).join(', ') : ''}</p>
      <div class="slot-list">${slots(s,date,30).map(t => btn(t, 'appointment-slot', { id:date+'T'+t })).join('') || empty('Свободных окон на 30 минут нет.')}</div></div>`);
  } else {
    const first = plus(date.slice(0, 7) + '-01', -weekday(date.slice(0, 7) + '-01'));
    const range = mode === 'week' ? weekDates(date) : Array.from({length:42},(_,i) => plus(first,i));
    display = `<div class="cal-wrap"><div class="cal-grid ${mode}">${mode === 'month' ? days.map(x => `<span class="cal-label">${x.slice(0, 2)}</span>`).join('') : ''}${range.map(d => cell(d, mode === 'month')).join('')}</div></div>`;
  }
  return heading('Календарь', 'Журнал записей и свободное время', btn('Новая запись', 'appointment-slot', { id:date+'T', kind:'primary',icon:'plus' })) +
    `<div class="filter calendar-controls"><div class="segmented">${[['day','День'],['week','Неделя'],['month','Месяц']].map(([key,title]) => btn(title,'calendar-mode',{id:key,kind:mode===key?'current':''})).join('')}</div>
    ${btn('Назад','calendar-prev')}${btn('Сегодня','calendar-today')}${btn('Вперёд','calendar-next')}
    <input type="date" aria-label="Перейти к дате" data-control="calendar-date" value="${date}"></div>${display}` +
    card('Лист ожидания', s.waitlist.length ? s.waitlist.map(x => row(nameFor(s,x.clientId), `${lookup(s,'services',x.serviceId)?.title || 'Услуга'} · ${dateText(x.from)} — ${dateText(x.to)} · ${x.start}–${x.end}`,
      `<div class="row-actions">${pill(x.status)}${btn('Открыть','waitlist',{id:x.id,kind:'subtle'})}</div>`)).join('') : empty('В листе ожидания пока никого нет.'),btn('Добавить','waitlist',{icon:'plus',kind:'subtle'}));
}
export function clients(s, v) {
  const f = v.clients;
  const q = f.q.toLowerCase().trim();
  const phone = normalizePhone(q);
  const list = s.clients.filter(c => {
    const history = visits(s,c.id);
    return (f.archived === 'all' || c.archived === (f.archived === 'archive')) &&
      (!q || [fullName(c), ...c.tags].some(x => x.toLowerCase().includes(q)) || (phone && c.phone.includes(phone.slice(1)))) &&
      (!f.tag || c.tags.includes(f.tag)) && (!f.service || history.some(a => a.items.some(i => i.id === f.service))) &&
      (!f.from || history.some(a => a.date >= f.from && (!f.to || a.date <= f.to))) && (!f.to || history.some(a => a.date <= f.to && (!f.from || a.date >= f.from))) &&
      (!f.due || needsReturn(s,c)) && (!f.activity || (f.activity === 'visited') === Boolean(history.length));
  }).sort((a,b) => fullName(a).localeCompare(fullName(b),'ru'));
  const tags = [...new Set(s.clients.flatMap(c => c.tags))].sort();
  return heading('Клиенты', 'База клиентов, история и предпочтения',
    btn('Импорт','import') + btn('Экспорт','export-clients') + btn('Новый клиент','client',{kind:'primary',icon:'plus'})) +
    `<form data-form="client-filter" class="filter client-filter">
      ${field('Поиск','q',f.q,'placeholder="Имя, телефон, тег"')}
      ${label('Состояние',select('archived',[['active','Активные'],['archive','Архив'],['all','Все']],f.archived))}
      ${label('Тег',select('tag',[['','Все теги'],...tags.map(t=>[t,t])],f.tag))}
      ${label('Услуга',select('service',serviceList(s),f.service))}
      ${label('Визиты',select('activity',[['','Все'],['visited','Были'],['new','Без визитов']],f.activity))}
      ${field('Визит с','from',f.from,'type="date"')}${field('Визит по','to',f.to,'type="date"')}
      ${check('due','Пора пригласить',f.due)}<button class="btn">Найти</button></form>` +
    card('Клиентская база', table(['Имя','Телефон','Теги','Последний визит',''],list.map(c => [
      `<span class="table-person">${person(fullName(c),c.tags.includes('VIP')?'lilac':'peach')}<button class="plain" data-action="client-card" data-id="${esc(c.id)}">${esc(fullName(c))}</button></span>`,
      esc(c.phone || '—'), c.tags.map(t=>pill(t,'sand')).join(' '), esc(dateText(visits(s,c.id).at(-1)?.date)),
      btn('Карточка','client-card',{id:c.id,kind:'subtle'})
    ]),'По этим условиям клиентов нет.'), btn('Объединить дубли','merge',{kind:'subtle'}));
}
export function services(s) {
  const list = [...activeServices(s),...s.services.filter(x=>x.archived)];
  return heading('Услуги','Каталог, цены и длительность',btn('Добавить услугу','service',{kind:'primary',icon:'plus'})) +
    `<div class="catalog">${list.map(x => `<section class="panel service-card"><div class="service-icon ${esc(x.color)}">${icon('scissors')}</div>
      <small>${esc(x.category || 'Услуга')}</small><h2>${esc(x.title)}</h2><p>${esc(x.description || '')}</p>
      <strong>${esc(cash(s,x.price))}${x.maxPrice > x.price ? ' — '+esc(cash(s,x.maxPrice)) : ''}</strong>
      <p class="muted">${x.duration} мин · буфер ${x.buffer} мин</p>
      <div class="row-actions">${pill(x.archived ? 'В архиве' : x.online ? 'Доступна онлайн' : 'Только у мастера',x.online&&!x.archived?'sage':'neutral')}${btn('Изменить','service',{id:x.id,kind:'subtle'})}</div></section>`).join('') || empty('Добавьте первую услугу.')}</div>`;
}
export function scheduleView(s) {
  return heading('График','Рабочая неделя, исключения и личное время',btn('Изменить неделю','week',{kind:'primary',icon:'calendar'})) +
    `<div class="two-col">${card('Обычная неделя',s.week.map((w,i)=>row(days[i],w.open ? w.start+'–'+w.end : 'Выходной',
      w.open && w.pauses.length ? pill(w.pauses.map(x=>x.start+'–'+x.end).join(', '),'sand') : '')).join(''))}
    <div>${card('Исключения',s.exceptions.map(w=>row(dateText(w.date),w.open ? w.start+'–'+w.end : 'Выходной',btn('Изменить','exception',{id:w.id,kind:'subtle'}))).join('') || empty('Исключений пока нет.'),btn('Добавить','exception',{kind:'subtle',icon:'plus'}))}
    ${card('Отпуск и личное время',s.blocks.map(w=>row(w.title,dateText(w.from)+' — '+dateText(w.to)+' · '+w.start+'–'+w.end,btn('Изменить','block',{id:w.id,kind:'subtle'}))).join('') || empty('Блокировок пока нет.'),btn('Добавить','block',{kind:'subtle',icon:'plus'}))}</div></div>`;
}
const jobStates = { queued:'В очереди', sent:'Принято имитатором', delivered:'Доставлено (демо)', error:'Ошибка', cancelled:'Отменено' };
export function messages(s) {
  return heading('Сообщения','Шаблоны, очередь и история демонстрационных каналов',
    btn('Тестовое сообщение','test-message',{icon:'send'}) + btn('Запустить имитатор','run-messages',{kind:'primary',icon:'refresh'})) +
    `<div class="banner">${icon('info')} Telegram, WhatsApp, MAX и Push моделируются локально.</div>
    <div class="two-col messages-grid">
    ${card('История сообщений',table(['Получатель','Канал','Статус',''],s.jobs.map(j=>[
      `<strong>${esc(j.label)}</strong><small>${esc(events[j.event])} · ${esc(stamp(s,j.due))}</small>`,esc(j.channel),
      pill(jobStates[j.status],j.status==='error'?'peach':j.status==='sent'?'sage':'sand'),btn('Подробности','job',{id:j.id,kind:'subtle'})
    ]),'Очередь сообщений пуста.'))}
    ${card('Шаблоны',Object.entries(events).map(([k,t])=>row(t,'Версия '+s.templates[k].version,btn('Настроить','template',{id:k,kind:'subtle'}))).join(''))}</div>`;
}
export function stamp(s, at) {
  if (!at) return '—';
  return new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:s.settings.zone}).format(new Date(at));
}
export function campaigns(s) {
  const count = key => s.clients.filter(c => key === 'due' ? needsReturn(s,c) : c.marketing && !c.archived).length;
  return heading('Рассылки','Сегменты, кампании и повторные приглашения',btn('Новая рассылка','campaign',{kind:'primary',icon:'plus'})) +
    `<div class="stats campaign-stats">${stat('Согласия',count('all'),'Разрешили маркетинг','send','sage')}${stat('Пора пригласить',count('due'),'Без подходящей будущей записи','clock','sand')}${stat('Кампании',s.campaigns.length,'История имитации','chart','peach')}</div>` +
    card('Кампании',table(['Название','Сегмент','Итоги',''],s.campaigns.map(c=>{
      const jobs=s.jobs.filter(j=>j.campaignId===c.id);
      return [`<strong>${esc(c.title)}</strong><small>${esc(stamp(s,c.when))}</small>`,esc(segments[c.segment]),
        esc(`Очередь: ${jobs.filter(x=>x.status==='queued').length} · принято: ${jobs.filter(x=>['sent','delivered'].includes(x.status)).length} · ошибок: ${jobs.filter(x=>x.status==='error').length}`),
        btn('Отчёт','campaign-report',{id:c.id,kind:'subtle'})];
    }),'Кампаний пока нет.')) +
    card('Повторные приглашения',s.clients.filter(c=>needsReturn(s,c)).map(c=>row(fullName(c),dateText(nextVisit(s,c).date),
      btn('Пригласить','invite',{id:c.id,kind:'subtle'}))).join('') || empty('Клиентов к повторному приглашению нет.'));
}
export function finance(s,v) {
  const f=analytics(s,v.from,v.to);
  return heading('Финансы','Фактические суммы, расходы и корректировки',
    btn('Экспорт отчёта','export-finance')+btn('Добавить расход','expense',{kind:'primary',icon:'plus'})) +
    dateRange(v,'Период финансов') +
    `<div class="stats">
      ${stat('Выручка',cash(s,f.revenue),'Фактически получено','wallet','sage')}
      ${stat('Расходы',cash(s,f.spending),'С учётом корректировок','chart','peach')}
      ${stat('Разница',cash(s,f.revenue-f.spending),'Выручка за вычетом расходов','spark','lilac')}
      ${stat('Стоимость визитов',cash(s,f.expected),'По журналу за период','calendar','sand')}</div>` +
    card('Оплаты',table(['Дата','Визит','Способ','Сумма',''],[...f.payments].reverse().map(x=>{
      const a=lookup(s,'appointments',x.appointmentId);
      return [esc(dateText(x.date)),a ? personButton(s,a) : '—',esc(x.method),esc(cash(s,x.amount)),btn('Корректировка','payment-correct',{id:x.id,kind:'subtle'})];
    }),'Оплат за период нет.'),btn('Добавить оплату','payment',{kind:'subtle',icon:'plus'})) +
    card('Расходы',table(['Дата','Категория','Комментарий','Сумма',''],[...f.expenses].reverse().map(x=>[
      esc(dateText(x.date)),esc(x.category),esc(x.note),esc(cash(s,x.amount)),btn('Корректировка','expense-correct',{id:x.id,kind:'subtle'})
    ]),'Расходов за период нет.'));
}
export function stats(s,v) {
  const f=analytics(s,v.from,v.to);
  let usable=0, busy=0;
  const series=[];
  for(let d=v.from;d<=v.to;d=plus(d,1)){
    const plan=schedule(s,d);
    if(plan){
      const available=new Set();
      for(let m=plan.start;m<plan.end;m++){
        if(!plan.pauses.some(p=>m>=min(p.start)&&m<min(p.end))) available.add(m);
      }
      usable+=available.size;
      for(const a of f.appointments.filter(x=>x.date===d&&x.status!=='cancelled')){
        for(let m=min(a.time);m<min(a.time)+a.duration+a.buffer;m++) if(available.delete(m)) busy++;
      }
    }
    series.push([d,f.payments.filter(x=>x.date===d).reduce((n,x)=>n+x.amount,0), f.expenses.filter(x=>x.date===d).reduce((n,x)=>n+x.amount,0)]);
  }
  const max=Math.max(1,...series.flatMap(x=>x.slice(1).map(Math.abs)));
  const loading=usable ? Math.round(busy*100/usable)+'%' : '—';
  const intervals = f.visitsInterval.length ? Math.round(f.visitsInterval.reduce((n,x)=>n+x,0)/f.visitsInterval.length)+' дн.' : '—';
  return heading('Статистика','Посещения, клиенты и загрузка') + dateRange(v,'Период статистики') +
    `<div class="stats">
      ${stat('Все записи',f.appointments.length,`Выполнено: ${f.done.length}`,'calendar','peach')}
      ${stat('Средний чек',cash(s,f.average),'Оплаты завершённых визитов','wallet','sage')}
      ${stat('Загрузка',loading,'Занятое рабочее время','clock','sand')}
      ${stat('Новые клиенты',f.newcomers,`Вернулись: ${f.returning}`,'users','lilac')}
    </div><div class="two-col">${card('Выручка и расходы по дням',`<div class="chart-lines">${series.map(([d,income,cost])=>`<div class="chart-line"><span>${esc(dateText(d,{day:'numeric',month:'short'}))}</span><div><meter min="0" max="${max}" value="${Math.abs(income)}" title="Выручка"></meter><small>${esc(cash(s,income))}</small></div><div><meter class="cost" min="0" max="${max}" value="${Math.abs(cost)}" title="Расходы"></meter><small>${esc(cash(s,cost))}</small></div></div>`).join('')}</div>`)}
    <div>${card('Итоги визитов',row('Отмены','',pill(f.appointments.filter(x=>x.status==='cancelled').length))+row('Неявки','',pill(f.appointments.filter(x=>x.status==='missed').length))+row('Средний интервал между визитами','',pill(intervals)))}
    ${card('Популярные услуги',Object.entries(f.popular).sort((a,b)=>b[1]-a[1]).map(([t,n])=>row(t,'',pill(n,'sage'))).join('')||empty('Завершённых услуг за период нет.'))}</div></div>`;
}
export function loyalty(s) {
  return heading('Лояльность','Скидки, акции и бонусные операции',btn('Новая акция','promotion')+btn('Операция с бонусами','points',{kind:'primary',icon:'plus'}))+
    `<div class="two-col">${card('Балансы',s.clients.filter(x=>!x.archived).map(c=>row(fullName(c),`Скидка ${c.discount||0}%`,pill(balance(s,c.id)+' бонусов','sage'),person(fullName(c),'lilac'))).join('')||empty('Клиентов пока нет.'),link('Правила','settings'))}
    <div>${card('Акции',s.promotions.map(x=>row(x.title,`${x.discount}% · ${dateText(x.start)} — ${dateText(x.end)}`,btn('Изменить','promotion',{id:x.id,kind:'subtle'}))).join('')||empty('Акций пока нет.'))}
    ${card('История бонусов',table(['Дата','Клиент','Операция','Баллы'],s.loyalty.map(x=>[esc(dateText(x.date)),esc(nameFor(s,x.clientId)),esc(x.kind + (x.expires?' · до '+dateText(x.expires):'')),esc(x.points>0?'+'+x.points:x.points)]),'Бонусных операций пока нет.'))}</div></div>`;
}
export function settings(s) {
  return heading('Настройки','Параметры кабинета, запись и демонстрационные интеграции',btn('Параметры','settings-edit',{kind:'primary',icon:'settings'})) +
    `<div class="two-col"><div>
    ${card('Кабинет',row('Часовой пояс',s.settings.zone)+row('Валюта и сетка',s.settings.currency+' · '+s.settings.step+' мин')+
      row('Публичная запись',s.settings.horizon+' дней вперёд · от '+s.settings.lead+' ч до визита',link('Открыть','booking','external'))+
      row('Приложение','После первого запуска доступно офлайн',btn('Установить','install',{kind:'subtle'})))}
    ${card('Синхронизация',row('Очередь изменений',`${s.queue.length} операций · последняя проверка ${stamp(s,s.lastSync)}`)+
      (s.syncError ? `<div class="panel-body"><p class="error">${esc(s.syncError)}</p></div>` : '')+
      s.conflicts.map(x=>row('Конфликт времени',`В кабинете: ${dateText(x.local.date)} ${x.local.time} · в имитаторе: ${dateText(x.remote.date)} ${x.remote.time}`,
      btn('Разрешить','conflict',{id:x.id,kind:'subtle'}))).join('')+
      s.queue.slice(-8).reverse().map(x=>row(x.label,stamp(s,x.time),pill(x.status==='pending'?'Ожидает':'Конфликт','sand'))).join(''),
      btn('Синхронизировать','sync',{kind:'subtle',icon:'refresh'}))}
    ${card('Журнал изменений',s.audit.slice(0,20).map(x=>row(x.label,stamp(s,x.time))).join('')||empty('Изменений пока нет.'))}
    </div><div>
    ${card('Google Calendar · имитация',row(s.settings.google?'Имитатор включён':'Имитатор отключён',`Последнее обновление: ${stamp(s,s.lastGoogle)}`)+
      (s.googleError?`<p class="error panel-body">${esc(s.googleError)}</p>`:'')+
      s.calendar.slice(0,12).map(x=>row(x.title,dateText(x.date)+' · '+x.time+' · '+x.duration+' мин')).join('')+
      `<div class="panel-body actions">${btn('Повторить','sync',{kind:'subtle'})}${btn('Скачать .ics','export-ics',{kind:'subtle'})}</div>`)}
    ${card('Резервная копия',`<div class="panel-body"><p class="muted">Очистка данных браузера удалит локальные изменения. Сохраните зашифрованную копию для восстановления на этом устройстве.</p><div class="actions">${btn('Сохранить копию','backup')}${btn('Восстановить','restore')}</div></div>`)}
    </div></div>`;
}
