import { activeServices, age, amountPaid, balance, channels, clientVisits, dateText, days, events, fullName,
  lookup, money, nextVisit, statuses, today, visits } from './model.js';
import { formatTemplate, recipients, segments } from './workflows.js';
import { area, btn, card, check, empty, esc, field, grid, label, pill, row, select, table } from './ui.js';
import { stamp, tone } from './views.js';

export const options = (list, title) => list.map(x => [x.id, title(x)]);
export const clientsOptions = (s, id) => options(s.clients.filter(c => !c.archived || c.id === id), fullName);
const currency = (s, n) => money(n,s.settings.currency);
const number = (min=0,max=1000000,step=1) => `type="number" min="${min}" max="${max}" step="${step}" required`;
const date = 'type="date" required';
const time = 'type="time" required';
const textRequired = 'required maxlength="120"';
const dollar = cents => (cents || 0)/100;
const connector = (name, value) => label(name,select(name,[['','Не выбран'],...channels.map(x=>[x,x])],value));

export function entityForm(s, kind, id, context = {}) {
  const d = today(s.settings.zone);
  const title = (subject, body, extra = '') => ({ title:subject, type:kind, body:grid(body), extra });
  const col = {
    client:'clients', service:'services', appointment:'appointments', exception:'exceptions', block:'blocks',
    waitlist:'waitlist', promotion:'promotions', 'payment-correct':'payments', 'expense-correct':'expenses'
  }[kind];
  const x = (col && lookup(s,col,id)) || {};
  const actions = (action, label, ref = id) => btn(label,action,{id:ref,kind:'danger'});
  switch (kind) {
    case 'client': return title(id?'Изменить клиента':'Новый клиент',
      field('Имя','name',x.name,textRequired)+field('Фамилия','surname',x.surname,'maxlength="100"')+
      field('Телефон','phone',x.phone,'type="tel" placeholder="+7…"')+field('День рождения','birthday',x.birthday,'placeholder="ГГГГ-ММ-ДД или ММ-ДД"')+
      field('Теги через запятую','tags',x.tags?.join(', '),'maxlength="160"')+
      field('Скидка, %','discount',x.discount||0,number(0,100))+
      field('Повторный визит, дней (0 — по услуге)','repeat',x.repeat||0,number(0,730))+
      connector('Основной канал',x.primary)+
      label('Резервные каналы по порядку',`<input name="fallback" value="${esc(x.fallback)}" placeholder="Push, MAX">`)+
      channels.map(ch=>field(ch,'contact-'+ch,x.contacts?.[ch],'maxlength="120"')).join('')+
      label('Заметки мастера',area('notes',x.notes,'maxlength="1200"'),'wide')+
      label('Предпочтения и уход',area('preferences',x.preferences,'maxlength="1200"'),'wide')+
      label('Формула окрашивания',area('formula',x.formula,'maxlength="1200"'),'wide')+
      check('consent','Согласие на обработку данных',x.consent)+check('marketing','Согласие на рассылки',x.marketing));
    case 'service': return title(id?'Изменить услугу':'Новая услуга',
      field('Название','title',x.title,textRequired)+field('Категория','category',x.category,'maxlength="120"')+
      label('Описание',area('description',x.description,'maxlength="600"'),'wide')+
      field('Цена','price',dollar(x.price),number(0,10000000,.01))+field('Верхняя граница цены (0 — фиксированная)','maxPrice',dollar(x.maxPrice),number(0,10000000,.01))+
      field('Длительность, мин','duration',x.duration||45,number(5,720))+field('Буфер, мин','buffer',x.buffer||0,number(0,360))+
      field('Повторный визит, дней (0 — общий срок)','repeat',x.repeat||0,number(0,730))+field('Порядок','order',x.order??s.services.length,number(0,1000))+
      label('Цвет',select('color',[['peach','Терракотовый'],['sage','Шалфейный'],['sand','Песочный'],['lilac','Сиреневый']],x.color))+
      check('online','Доступна онлайн',x.online??true)+check('archived','В архиве',x.archived));
    case 'appointment': {
      const current = new Map((x.items||[]).map(i=>[i.id,i]));
      const items = new Map(activeServices(s).map(i=>[i.id,i]));
      for(const entry of current) items.set(...entry);
      const payments = s.payments.filter(p=>p.appointmentId===id);
      return title(id?'Запись в журнале':'Новая запись',
        (id?field('Ревизия','revision',x.revision||0,'type="hidden"','hidden-field'):'')+
        label('Клиент',select('clientId',[['','Выберите клиента'],...clientsOptions(s,x.clientId)],x.clientId||context.clientId,'required'))+
        label('Статус',select('status',Object.entries(statuses),x.status||'new'))+
        field('Дата','date',x.date||context.date||d,date)+field('Время','time',x.time||context.time||'10:00',time)+
        `<fieldset class="wide"><legend>Услуги</legend>${[...items.values()].map(i=>check('service-'+i.id,`${i.title} · ${i.duration} мин · ${currency(s,i.price)}`,current.has(i.id))).join('')||empty('Сначала добавьте услугу.')}</fieldset>`+
        `<p class="muted wide" data-summary="appointment"></p>`+
        field('Длительность вручную, мин','duration',x.duration??'','type="number" min="5" max="1440" placeholder="По услугам"')+
        field('Буфер вручную, мин','buffer',x.buffer??'','type="number" min="0" max="720" placeholder="По услугам"')+
        field('Итоговая стоимость вручную','price',x.price===undefined?'':dollar(x.price),'type="number" min="0" max="10000000" step=".01" placeholder="По услугам"')+
        `<p class="muted wide">Источник: ${esc(x.source||'Кабинет')}</p>`+
        label('Комментарий',area('note',x.note,'maxlength="1200"'),'wide')+
        (id?`<div class="wide detail-group">${row('Оплата',`Получено ${currency(s,amountPaid(s,id))} из ${currency(s,x.price)}`,btn('Добавить оплату','payment',{id,kind:'subtle'}))}
          ${payments.map(p=>row(p.method,stamp(s,p.date+'T12:00:00Z')+' · '+currency(s,p.amount))).join('')}
          <details><summary>История изменений</summary>${(x.history||[]).map(h=>row(statuses[h.status],dateText(h.date)+' · '+h.time)).join('')||empty('История изменений пуста.')}</details></div>`:''));
    }
    case 'week': return {title:'Рабочая неделя',type:kind,body:s.week.map((w,i)=>
      `<fieldset class="week-form"><legend>${days[i]}</legend>${grid(dayFields(w,'w'+i))}</fieldset>`).join('')};
    case 'exception': return title(id?'Изменить исключение':'Исключение по дате',
      field('Дата','date',x.date||d,date)+dayFields(x,'day'),id?actions('remove-exception','Удалить'):'');
    case 'block': return title(id?'Изменить блокировку':'Заблокировать время',
      field('Причина','title',x.title,textRequired,'wide')+field('С даты','from',x.from||d,date)+field('По дату','to',x.to||d,date)+
      field('Начало','start',x.start||'00:00',time)+field('Конец','end',x.end||'23:59',time),id?actions('remove-block','Удалить'):'');
    case 'waitlist': return title(id?'Изменить ожидание':'Клиент в лист ожидания',
      label('Клиент',select('clientId',clientsOptions(s,x.clientId),x.clientId,'required'))+
      label('Услуга',select('serviceId',options(s.services,v=>v.title),x.serviceId,'required'))+
      field('С даты','from',x.from||d,date)+field('По дату','to',x.to||d,date)+
      field('После','start',x.start||'09:00',time)+field('До','end',x.end||'19:00',time)+
      label('Статус',select('status',['Ожидает','Приглашён','Записан','Закрыт'].map(v=>[v,v]),x.status)),
      id?btn('Пригласить в окно','waitlist-invite',{id,kind:'subtle'}):'');
    case 'merge': return title('Объединить карточки',
      `<p class="muted wide">Визиты, оплаты и история сохранятся в основной карточке. Дублирующая карточка будет архивирована.</p>`+
      label('Оставить карточку',select('keep',[['','Выберите клиента'],...clientsOptions(s)],'','required'))+
      label('Присоединить карточку',select('drop',[['','Выберите дубль'],...clientsOptions(s)],'','required')));
    case 'payment':
    case 'payment-correct': return title(kind==='payment'?'Добавить оплату':'Корректировка оплаты',
      (kind==='payment' ? label('Запись',select('appointmentId',s.appointments.map(a=>[a.id,`${dateText(a.date)} · ${a.time} · ${fullName(lookup(s,'clients',a.clientId))}`]),id,'required')) :
        `<p class="muted wide">Исходная операция: ${esc(currency(s,x.amount))}</p>`)+
      field(kind==='payment'?'Сумма':'Изменение суммы (можно со знаком минус)','amount','',number(kind==='payment'?.01:-10000000,10000000,.01))+
      field('Дата','date',d,date)+label('Способ',select('method',['Наличные','Перевод','Иной'].map(v=>[v,v]),x.method))+
      label('Комментарий',area('note','','maxlength="600"'),'wide'));
    case 'expense':
    case 'expense-correct': return title(kind==='expense'?'Добавить расход':'Корректировка расхода',
      field('Категория','category',x.category,textRequired)+field('Дата','date',d,date)+
      field(kind==='expense'?'Сумма':'Изменение суммы (можно со знаком минус)','amount','',number(kind==='expense'?.01:-10000000,10000000,.01))+
      label('Комментарий',area('note','','maxlength="600"'),'wide'));
    case 'points': return title('Бонусная операция',
      label('Клиент',select('clientId',clientsOptions(s),id,'required'))+
      field('Баллы (со знаком минус для списания)','points','',number(-1000000))+
      field('Действуют до','expires','','type="date"')+label('Комментарий',area('note','','maxlength="600"'),'wide'));
    case 'promotion': return title(id?'Изменить акцию':'Новая акция',
      field('Название','title',x.title,textRequired)+field('Скидка, %','discount',x.discount||0,number(0,100))+
      field('Начало','start',x.start||d,date)+field('Конец','end',x.end||d,date)+check('active','Активна',x.active??true));
    case 'template': return title('Шаблон · '+events[id],
      `<p class="muted wide">Переменные: {имя}, {услуга}, {дата}, {время}, {стоимость}, {ссылка}, {контакт}</p>`+
      label('Текст',area('text',s.templates[id].text,'required maxlength="2000"'),'wide')+
      `<p class="preview wide" data-summary="template">${esc(formatTemplate(s,id,s.clients[0],s.appointments[0]))}</p>`);
    case 'test-message': return title('Тестовое сообщение',
      label('Шаблон',select('event',Object.entries(events),'new'))+label('Канал',select('channel',channels.map(v=>[v,v]),'Telegram'))+
      `<p class="muted wide">Сообщение попадёт в очередь имитатора для вымышленного адресата.</p>`);
    case 'run-messages': return title('Запуск имитатора',
      label('Временный отказ',select('failed',[['','Без отказа'],...channels.map(v=>[v,v])],''))+
      field('Сдвиг времени, минут','minutes',0,number(0,1440))+
      check('delivery','Смоделировать подтверждение доставки',false)+
      `<p class="muted wide">В обработку попадут сообщения, срок которых наступил.</p>`);
    case 'campaign': return title('Новая рассылка',field('Название','title','',textRequired,'wide')+
      label('Сегмент',select('segment',Object.entries(segments),'all'))+
      label('Услуга',select('serviceId',options(s.services,x=>x.title),'', 'aria-label="Услуга для сегмента"'))+
      field('Дата отправки','date',d,date)+field('Время отправки','time','12:00',time)+
      label('Шаблон',select('event',[['campaign','Рассылка'],['return','Повторный визит'],['offer','Акция'],['birthday','День рождения']],'campaign'))+
      label('Текст сообщения',area('text',s.templates.campaign.text,'required maxlength="2000"'),'wide')+
      `<div class="wide preview" data-summary="campaign">${recipientPreview(s,'all','',d)}</div>`+
      check('confirm','Подтверждаю создание демонстрационной кампании',false));
    case 'settings-edit': return title('Параметры кабинета', settingsFields(s));
    case 'backup':
    case 'restore': return title(kind==='backup'?'Зашифрованная копия':'Восстановление копии',
      (kind==='restore'?`<p class="muted wide">Восстановление заменит локальное состояние кабинета.</p>`+
        field('Файл копии','file','','type="file" accept=".json,application/json" required','wide'):'')+
      field('Пароль копии','password','','type="password" minlength="8" required autocomplete="new-password"','wide'));
    case 'attachment': return title('Добавить фотографию',
      label('Тип',select('type',[['До','До'],['После','После']],'До'))+
      field('Фотография','file','','type="file" accept="image/jpeg,image/png,image/webp" required','wide')+
      `<p class="muted wide">Выберите тестовое изображение до 5 МБ. Файл останется в этом браузере.</p>`);
    case 'conflict': {
      const [local,remote]=[s.conflicts.find(c=>c.id===id)?.local,s.conflicts.find(c=>c.id===id)?.remote];
      if(!local) return null;
      return title('Разрешение конфликта',`<div class="wide">${row('Локальная версия',dateText(local.date)+' · '+local.time)}${row('Версия имитатора',dateText(remote.date)+' · '+remote.time)}</div>`+
        label('Решение',select('choice',[['local','Оставить локальную'],['remote','Принять версию имитатора'],['move','Перенести'],['cancel','Отменить локальную']],'local'),'wide')+
        field('Новая дата','date',local.date,date)+field('Новое время','time',local.time,time));
    }
    default: return null;
  }
}
function dayFields(w,prefix) {
  return check(prefix+'-open','Рабочий день',w.open??true)+field('Начало',prefix+'-start',w.start||'10:00',time)+
    field('Конец',prefix+'-end',w.end||'19:00',time)+
    field('Перерывы через запятую',prefix+'-pauses',w.pauses?.map(p=>p.start+'-'+p.end).join(', '),'placeholder="13:00-14:00"');
}
function settingsFields(s) {
  const x=s.settings;
  const texts = [['Название на странице записи','brand'],['О мастере','bio'],['Контакт мастера','contact'],['Часовой пояс IANA','zone']];
  const nums = [
    ['Шаг записи, мин','step',5,60],['Глубина записи, дней','horizon',1,180],['До онлайн-записи, часов','lead',0,168],
    ['До отмены/переноса, часов','deadline',0,168],['Общий повторный визит, дней','repeat',1,730],['Давно не были, дней','old',1,730],
    ['Для постоянного, визитов','loyalVisits',1,100],['Бонусы от оплаты, %','loyalRate',0,100],['Срок бонусов, дней (0 — без срока)','loyalExpiry',0,730],
    ['Первое напоминание, ч (0 — выкл.)','firstReminder',0,168],['Второе напоминание, ч (0 — выкл.)','nextReminder',0,168],
    ['Попыток на канал','attempts',1,10],['Интервал рекламы, дней','frequency',0,90]
  ];
  return texts.map(([t,k])=>field(t,k,x[k],k==='brand'||k==='zone'?textRequired:'maxlength="160"')).join('')+
    label('Валюта',select('currency',[['RUB','RUB · рубль'],['KZT','KZT · тенге'],['BYN','BYN · белорусский рубль'],['USD','USD · доллар'],['EUR','EUR · евро']],x.currency))+
    check('confirmCurrency','Подтверждаю смену отображения валюты без пересчёта сумм',false)+
    nums.map(([t,k,min,max])=>field(t,k,x[k],number(min,max))).join('')+
    field('Тихое время с','quietFrom',x.quietFrom,time)+field('Тихое время до','quietTo',x.quietTo,time)+
    [['Автоподтверждение записи','auto'],['Перенос клиентом','move'],['Отмена клиентом','cancel'],['Предложения листу ожидания','autoWaitlist'],
      ['Автоприглашения и дни рождения','autoMarketing'],['Имитатор Google Calendar','google'],['Имитировать ошибку Google Calendar','failGoogle'],
      ['Имитировать недоступность API','failSync'],['Смоделировать конфликт следующей записи','conflict']].map(([t,k])=>check(k,t,x[k])).join('');
}
export function recipientPreview(s,segment,service,date) {
  const list=recipients(s,segment,service,date);
  return `<strong>Получатели с согласием: ${list.length}</strong><p>${esc(list.map(fullName).join(', ') || 'Нет подходящих клиентов.')}</p>`;
}
export function clientCard(s,c) {
  const all=clientVisits(s,c.id);
  const done=visits(s,c.id);
  const invite=nextVisit(s,c);
  return `<div class="actions">${btn('Изменить','client',{id:c.id})}${c.archived?'':btn('Новая запись','appointment-client',{id:c.id,kind:'primary'})}
    ${btn(c.archived?'Вернуть из архива':'В архив','archive-client',{id:c.id})}${btn('Удалить личные данные','erase-client',{id:c.id,kind:'danger'})}</div>
    ${card('Профиль',row(c.phone||'Телефон не указан',[c.birthday,c.tags.join(', '),c.archived?'В архиве':''].filter(Boolean).join(' · '))+
      row('Согласия',`Обработка: ${c.consent?'да':'нет'} · рассылки: ${c.marketing?'да':'нет'}`)+
      row('Каналы',Object.entries(c.contacts).filter(([,v])=>v).map(([k,v])=>k+': '+v).join(' · ')||'—')+
      row('Заметки',c.notes||'—')+row('Предпочтения',c.preferences||'—')+row('Формула',c.formula||'—'))}
    ${card('Визиты',row('Завершено: '+done.length,`Последний: ${dateText(done.at(-1)?.date)} · приглашение: ${dateText(invite?.date)} · средний интервал: ${age(s,c)||'—'} дн.`)+
      table(['Дата','Услуги','Статус','Оплачено'],[...all].reverse().map(a=>[
        btn(dateText(a.date)+' · '+a.time,'appointment',{id:a.id,kind:'subtle'}),
        esc(a.items.map(i=>i.title).join(', ')),pill(statuses[a.status],tone[a.status]),esc(currency(s,amountPaid(s,a.id)))
      ]),'Визитов пока нет.'))}
    ${card('История сообщений',s.jobs.filter(j=>j.clientId===c.id).map(j=>row(events[j.event],j.channel+' · '+stamp(s,j.due),btn('Открыть','job',{id:j.id,kind:'subtle'}))).join('')||empty('Сообщений пока нет.'))}
    ${card('Бонусы · '+balance(s,c.id),s.loyalty.filter(x=>x.clientId===c.id).map(x=>row(x.kind,dateText(x.date),pill(x.points))).join('')||empty('Операций пока нет.'))}
    ${card('Фото до и после',s.attachments.filter(x=>x.clientId===c.id).map(x=>row(x.type,x.name,btn('Открыть','attachment-view',{id:x.id,kind:'subtle'}))).join('')||empty('Фото пока нет.'),btn('Добавить','attachment',{id:c.id,kind:'subtle'}))}`;
}
