import { activeServices, createClient, dateText, plus, slots, statuses, today, totals, uid, validPhone, normalizePhone, wallInstant, money } from './model.js';
import { saveAppointment } from './workflows.js';
import { brand, btn, check, empty, esc, field, grid, icon, label, pill, select } from './ui.js';

export const booking = { ids: [], date: '', time: '', name: '', phone: '', consent: false, key: uid() };
export const manageToken = () => location.hash.startsWith('#manage/') ? location.hash.slice(8) : '';
const manageable = a => a && ['new','pending','confirmed'].includes(a.status);
export function manageableNow(s, a) {
  return manageable(a) && wallInstant(a.date,a.time,s.settings.zone) - Date.now() >= s.settings.deadline*3600000;
}
export function bookingView(s) {
  const token=manageToken();
  const a=token && s.appointments.find(x=>x.manage===token);
  const min=today(s.settings.zone), max=plus(min,s.settings.horizon);
  if(!booking.date || booking.date<min || booking.date>max) booking.date=min;
  const list=activeServices(s).filter(x=>x.online);
  const details=totals(list.filter(x=>booking.ids.includes(x.id)));
  const selectedDate=booking.date;
  const choices=(a || details.duration) ? slots(s,selectedDate,a?.duration||details.duration,a?.buffer||details.buffer,{public:true,ignore:a?.id}) : [];
  const controls = label('Дата',`<input name="booking-date" aria-label="Дата" type="date" min="${min}" max="${max}" value="${selectedDate}" required>`)+
    label('Свободное время',select('booking-time',[['','Выберите время'],...choices.map(x=>[x,x])],booking.time,'required'));
  const campaign = new URLSearchParams(location.hash.split('?')[1] || '').get('campaign');
  return `<header class="public-top">${brand('booking')}<span class="version">Демонстрационная запись</span></header>
  <main class="public-main">
    <div class="public-intro"><span class="brand-mark">${icon('scissors',28)}</span><h1>${esc(token?'Управление записью':s.settings.brand)}</h1>
    <p>${esc(token?'Перенос или отмена тестового визита':s.settings.bio)}</p>${s.settings.contact?`<p>${esc(s.settings.contact)}</p>`:''}</div>
    <div class="banner">${icon('info')} Используйте вымышленные контакты. Запись видна только в этом профиле браузера.</div>
    ${!navigator.onLine ? '<p class="banner warning">Для онлайн-записи нужно подключение к интернету.</p>' : ''}
    ${token ? (a ? `<section class="panel public-panel"><h2>${esc(a.items.map(x=>x.title).join(', '))}</h2>
      <p>${esc(dateText(a.date))} · ${esc(a.time)} · ${esc(money(a.price,s.settings.currency))}</p>${pill(statuses[a.status],'sage')}
      ${manageableNow(s,a) ? `<form data-form="booking-move" class="public-form">${s.settings.move ? grid(controls) : ''}
        <div class="actions">${s.settings.move?`<button class="btn primary" ${navigator.onLine?'':'disabled'}>Перенести запись</button>`:''}
        ${s.settings.cancel?btn('Отменить запись','booking-cancel',{kind:'danger',disabled:!navigator.onLine}):''}</div>
        <p class="form-error" aria-live="polite"></p></form>` : '<p class="muted">Управление визитом сейчас недоступно.</p>'}</section>` :
       `<section class="panel public-panel">${empty('Запись по этой ссылке в браузере не найдена.')}</section>`) :
      `<form data-form="booking-create" class="panel public-panel">
        <h2>Выберите услуги</h2><div class="booking-services">${list.map(i=>`<label class="booking-service">
          <input type="checkbox" name="booking-service" value="${esc(i.id)}"${booking.ids.includes(i.id)?' checked':''}>
          <span><strong>${esc(i.title)}</strong><small>${i.duration} мин${i.description?' · '+esc(i.description):''}</small></span><b>${esc(money(i.price,s.settings.currency))}</b></label>`).join('') || empty('Онлайн-услуг пока нет.')}</div>
        <p class="muted">Итого: ${details.duration} мин · ${esc(money(details.price,s.settings.currency))}</p>
        <h2>Выберите дату и время</h2>${grid(controls)}${details.duration&&!choices.length?empty('На эту дату нет подходящих окон.'):''}
        <h2>Контакт для записи</h2>${grid(field('Имя','booking-name',booking.name,'required maxlength="100"')+
          field('Тестовый телефон','booking-phone',booking.phone,'type="tel" placeholder="+7 000 000-00-00" required maxlength="20"'))}
        ${check('booking-consent','Согласен на обработку данных тестовой записи',booking.consent)}
        <input type="hidden" name="campaign" value="${esc(campaign)}">
        <p class="form-error" aria-live="polite"></p>
        <button class="btn primary booking-submit" ${navigator.onLine&&list.length?'':'disabled'}>Записаться ${icon('arrow',18)}</button>
      </form>`}
    <footer><a class="text-link" href="#booking">Страница записи</a></footer>
  </main>`;
}
export function publicSave(s,key,info,token = '') {
  if (!navigator.onLine) throw new Error('Нет интернета. Подключитесь и повторите.');
  if (!token && Object.hasOwn(s.receipts,key)) return s.receipts[key];
  const a=token ? s.appointments.find(x=>x.manage===token) : null;
  if (token && (!s.settings.move || !manageableNow(s,a))) throw new Error('Срок переноса истёк или перенос выключен.');
  const list=activeServices(s).filter(x=>x.online && info.ids.includes(x.id));
  const date=today(s.settings.zone);
  const items=a?.items || list;
  const detail=a || totals(items);
  if (!items.length || info.date < date || info.date > plus(date,s.settings.horizon) ||
    !slots(s,info.date,detail.duration,detail.buffer,{public:true,ignore:a?.id}).includes(info.time)) {
    throw new Error('Окно уже недоступно. Выберите другое время.');
  }
  if (a) {
    saveAppointment(s,{...a,date:info.date,time:info.time});
    return token;
  }
  if (!info.consent || !validPhone(normalizePhone(info.phone))) throw new Error('Укажите тестовый телефон и подтвердите согласие.');
  const c=createClient({name:info.name,phone:info.phone,consent:true,marketing:false});
  s.clients.push(c);
  const campaign=s.campaigns.some(x=>x.id===info.campaign) ? info.campaign : undefined;
  const appointment=saveAppointment(s,{id:uid(),clientId:c.id,items:items.map(x=>({...x})),...detail,
    date:info.date,time:info.time,status:s.settings.auto?'confirmed':'pending',source:'Онлайн',note:'',manage:uid(),campaignId:campaign});
  s.receipts[key]=appointment.manage;
  return appointment.manage;
}
