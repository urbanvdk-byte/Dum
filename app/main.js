import { amountPaid, dateText, events, fullName, lookup, min, money, plus, today, totals, uid, version } from './model.js';
import { changes, modify } from './storage.js';
import { analytics, formatTemplate, saveAppointment, simulateSync } from './workflows.js';
import { campaigns, calendar, clients, finance, home, loyalty, messages, nav, scheduleView, services, settings, stamp, stats } from './views.js';
import { clientCard, entityForm, recipientPreview } from './forms.js';
import { appointmentSelection, eraseClient, invite, inviteWaiting, saveForm } from './mutations.js';
import { calendarFile, clientsRows, csv, decryptBackup, encryptedBackup, picture, pictureUrl, previewImport, readTable, xlsx } from './files.js';
import { booking, bookingView, manageableNow, manageToken, publicSave } from './book.js';
import { brand, btn, empty, esc, field, grid, icon, label, pill, row, select, table } from './ui.js';

const app=document.querySelector('#app');
const dialog=document.querySelector('#dialog');
const notice=document.querySelector('#notice');
let state, view, dialogInfo, installPrompt, noticeTimer, syncTimer, importRows, objectUrl, syncing=false;
let dirty=false, busy=false, menu=false;
const screens={home,calendar,clients,services,schedule:scheduleView,messages,campaigns,finance,stats,loyalty,settings};
const sections=[['Работа',nav.slice(0,5)],['Клиенты и рост',nav.slice(5,10)],['',nav.slice(10)]];
const route = () => {
  const name=location.hash.slice(1).split(/[/?]/)[0];
  return name==='booking'||name==='manage'||screens[name]?name:'home';
};
const publicRoute=()=>['booking','manage'].includes(route());
const actionNames={
  client:'Сохранение клиента',service:'Сохранение услуги',appointment:'Сохранение записи',week:'Изменение графика',
  exception:'Сохранение исключения',block:'Сохранение блокировки',waitlist:'Изменение листа ожидания',merge:'Объединение клиентов',
  payment:'Добавление оплаты','payment-correct':'Корректировка оплаты',expense:'Добавление расхода','expense-correct':'Корректировка расхода',
  points:'Бонусная операция',promotion:'Сохранение акции',template:'Обновление шаблона','test-message':'Постановка тестового сообщения',
  campaign:'Создание кампании','settings-edit':'Изменение настроек',attachment:'Добавление фотографии',conflict:'Разрешение конфликта'
};
const entities={client:'clients',service:'services',appointment:'appointments',waitlist:'waitlist',promotion:'promotions',conflict:'appointments'};
const todayHere=()=>today(state.settings.zone);
const dateView=()=>({date:todayHere(),mode:'day',from:todayHere(),to:todayHere(),clients:{q:'',archived:'active',tag:'',service:'',activity:'',from:'',to:'',due:false}});
function render() {
  const name=route();
  if (publicRoute()) { app.innerHTML=bookingView(state); return; }
  const link=([key,title,glyph],small=false)=>`<a href="#${key}" ${key===name?'aria-current="page"':''}>${icon(glyph,small?21:18)}<span>${esc(title)}</span></a>`;
  const online=navigator.onLine;
  app.innerHTML=`
    <a class="skip" href="#content" data-action="skip">К содержимому</a>
    <aside class="sidebar ${menu?'is-open':''}">
      ${brand()}
      <nav aria-label="Разделы кабинета">${sections.map(([title,list])=>`<div class="nav-group">${title?`<p>${title}</p>`:''}${list.map(item=>link(item)).join('')}</div>`).join('')}</nav>
      <a class="booking-link" href="#booking">${icon('external',18)}<span>Онлайн-запись</span>${icon('right',16)}</a>
      <div class="workspace-label"><span class="workspace-mark">DG</span><span><strong>Dumas Garage</strong><small>Кабинет мастера</small></span></div>
    </aside>
    ${menu?'<button class="nav-overlay" type="button" data-action="menu" aria-label="Закрыть меню"></button>':''}
    <div class="workspace">
      <header class="topbar"><div class="top-left">
        <button class="menu-button" data-action="menu" type="button" aria-label="Меню" aria-expanded="${menu}">${icon('menu')}</button>
        <span class="breadcrumb">${icon('home',17)}<span>Кабинет мастера</span></span></div>
        <div class="top-right"><a class="connection ${state.syncError?'bad':online?'':'off'}" href="#settings" title="Открыть настройки синхронизации">
        <i></i>${!online?'Офлайн':syncing?'Синхронизация':state.syncError?'Ошибка':'Онлайн'}${state.queue.length?` · ${state.queue.length}`:''}</a><span class="version">v${version}</span></div></header>
      <main id="content" class="page" tabindex="-1">${screens[name](state,view)}
        <footer class="workspace-footer"><span>Тестовая версия · данные хранятся в этом браузере</span></footer>
      </main>
    </div>
    <nav class="bottom-nav" aria-label="Быстрая навигация">${nav.slice(0,3).map(item=>link(item,true)).join('')}
      <button data-action="menu" aria-expanded="${menu}" type="button">${icon('menu',21)}<span>Ещё</span></button></nav>`;
}
function toast(text, error=false) {
  clearTimeout(noticeTimer);
  notice.innerHTML=`<div class="toast ${error?'toast-error':''}">${icon(error?'info':'check',19)}<span>${esc(text)}</span></div>`;
  noticeTimer=setTimeout(()=>notice.replaceChildren(),4200);
}
function openDialog(spec, id='', context={}) {
  if(!spec) return;
  if(objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl=''; }
  dialogInfo={...spec,id,context};
  const footer=spec.type?`<footer class="dialog-foot"><div>${spec.extra||''}</div><div class="actions">
    ${btn('Отмена','close-dialog')}<button class="btn primary" type="submit">${esc(spec.submit||'Сохранить')}</button></div></footer>`:'';
  const inner=`<header class="dialog-head"><h2 id="dialog-title">${esc(spec.title)}</h2><button class="icon-btn" type="button" data-action="close-dialog" aria-label="Закрыть">${icon('close')}</button></header>
    <div class="dialog-body">${spec.body}${spec.type?'<p class="form-error" aria-live="polite"></p>':''}</div>${footer}`;
  dialog.innerHTML=spec.type?`<form data-form="dialog">${inner}</form>`:inner;
  if(!dialog.open) dialog.showModal();
  dialog.querySelector('.dialog-body').scrollTop=0;
  dirty=false;
  updateSummary();
}
function dismiss(force=false) {
  if(!dialog.open) return true;
  if(busy&&!force) return false;
  if(dirty&&!force&&!confirm('Закрыть форму без сохранения изменений?')) return false;
  dirty=false;
  dialog.close();
  if(objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl=''; }
  return true;
}
function edit(kind,id,ctx={}) {
  if(dirty && !confirm('Закрыть текущую форму без сохранения изменений?')) return;
  openDialog(entityForm(state,kind,id,ctx),id,ctx);
}
function updateSummary() {
  const form=dialog.querySelector('form');
  const box=form?.querySelector('[data-summary]');
  if(!box) return;
  const f=new FormData(form);
  if(box.dataset.summary==='appointment'){
    const selected=appointmentSelection(state,f,lookup(state,'appointments',dialogInfo.id));
    const total=totals(selected.list);
    const duration=f.get('duration')||total.duration;
    const buffer=f.get('buffer')||total.buffer;
    const start=f.get('time');
    const end=start ? min(start)+Number(duration) : 0;
    box.textContent=`Длительность ${duration} мин · буфер ${buffer} мин · ${money(f.get('price')===''?selected.price:Number(f.get('price'))*100,state.settings.currency)}`+
      (start&&Number(duration)>0&&end<1440?` · до ${String(Math.floor(end/60)).padStart(2,'0')}:${String(end%60).padStart(2,'0')}`:'')+
      (selected.discount?` · скидка ${selected.discount}%`:'');
  } else if(box.dataset.summary==='template'){
    box.textContent=formatTemplate(state,dialogInfo.id,state.clients[0],state.appointments[0],String(f.get('text')));
  } else if(box.dataset.summary==='campaign'){
    box.innerHTML=recipientPreview(state,f.get('segment'),f.get('serviceId'),f.get('date'));
  }
}
function scheduleSync(delay=6500) {
  clearTimeout(syncTimer);
  if(navigator.onLine&&!publicRoute()&&(state.queue.length||!state.lastSync)) syncTimer=setTimeout(()=>sync(),delay);
}
async function refresh(force=false) {
  state=(await modify()).state;
  if(force || (!dirty && !document.activeElement?.matches('input,textarea,select'))) render();
}
async function sync(manual=false) {
  if(!navigator.onLine){ if(manual) toast('Сейчас офлайн. Изменения сохранены в очереди.',true);return; }
  if(syncing)return;
  syncing=true;
  if(manual) render();
  try {
    state=(await modify(null,s=>simulateSync(s))).state;
    if(manual) toast(state.syncError||state.googleError||'Демонстрационная синхронизация завершена.',Boolean(state.syncError||state.googleError));
  } catch(e) { if(manual) toast(e.message,true); }
  finally {
    syncing=false;
    if(!dirty&&!document.activeElement?.matches('input,textarea,select')) render();
    if(state.syncError && !state.conflicts.length) scheduleSync(30000);
  }
}
async function commit(action,operation, message='Сохранено в этом браузере.') {
  const outcome=await modify(action,operation);
  state=outcome.state;
  if (message) toast(typeof outcome.result==='string' && outcome.result && !publicRoute()?outcome.result:message);
  scheduleSync();
  return outcome.result;
}
const fileForm = (kind,title,body,submit) => openDialog({type:kind,title,body,submit});
function mapping(f) {
  return Object.fromEntries(['name','surname','phone','tags','notes'].map(key=>[key,String(f.get(key)||'')]));
}
function importMapping() {
  const matrix=importRows;
  const list=[['','Не импортировать'],...matrix[0].map((x,i)=>[i,x||'Столбец '+(i+1)])];
  const fields={name:['Имя','name'],surname:['Фамилия','surname'],phone:['Телефон','phone'],tags:['Теги','tags'],notes:['Заметки','notes']};
  fileForm('import-map','Сопоставление колонок',grid(Object.entries(fields).map(([key,[title,en]])=>{
    const index=matrix[0].findIndex(x=>String(x).trim().toLowerCase()===title.toLowerCase()||x===en);
    return label(title,select(key,list,index<0?'':index,key==='name'?'required':''));
  }).join('')),'Предпросмотр');
}
function importPreview(match) {
  const list=previewImport(state,importRows,match);
  const total=list.filter(x=>x.client).length;
  openDialog({title:'Предпросмотр импорта',type:'import-confirm',submit:'Импортировать',body:
    `<p class="muted">Готово к импорту: ${total}. Пропущено: ${list.length-total}.</p>`+
    table(['Строка','Имя','Телефон','Результат'],list.slice(0,100).map(x=>[x.row,esc(x.data.name),esc(x.data.phone),esc(x.error||'Готово')]))+
    (list.length>100?'<p class="muted">Показаны первые 100 строк отчёта.</p>':'')},'',match);
}
function jobDetails(id) {
  const j=lookup(state,'jobs',id);
  if(!j)return;
  openDialog({title:events[j.event],body:
    `<p class="muted">${esc(j.label)} · ${esc(j.channel)} · шаблон ${j.version}</p><p class="preview">${esc(j.text)}</p>`+
    row('Запланировано',stamp(state,j.due))+row('Принято имитатором',stamp(state,j.sent))+row('Подтверждение доставки',stamp(state,j.delivered))+
    table(['Попытка','Канал','Результат'],j.attempts.map(x=>[esc(stamp(state,x.at)),esc(x.channel),esc(x.result)]))+
    (j.status==='error'?btn('Вернуть в очередь','retry-job',{id,kind:'primary'}):'')});
}
function campaignReport(id) {
  const c=lookup(state,'campaigns',id);
  if(!c) return;
  const jobs=state.jobs.filter(j=>j.campaignId===id);
  const appointments=state.appointments.filter(a=>a.campaignId===id);
  const url=new URL('./#booking?campaign='+id,location.href);
  openDialog({title:c.title,body:`<p class="muted">Получатели: ${c.recipients.length} · исключено: ${c.excluded} · доставлено имитатором: ${jobs.filter(x=>x.status==='delivered').length}</p><p>Записей по ссылке: ${appointments.length} · завершено: ${appointments.filter(x=>x.status==='done').length}</p>
    <p><a class="text-link" href="${esc(url.href)}">Открыть ссылку кампании</a></p>`+
    table(['Получатель','Канал','Статус'],jobs.map(x=>[esc(x.label),esc(x.channel),esc(({queued:'В очереди',sent:'Принято имитатором',delivered:'Доставлено (демо)',error:'Ошибка',cancelled:'Отменено'})[x.status])]))});
}
const storeAction = (kind,id) => ({label:actionNames[kind],entity:entities[kind]||kind,ref:id||uid()});
async function submitDialog(f) {
  const {type,id,context}=dialogInfo;
  switch(type) {
    case 'import-file': importRows=await readTable(f.get('file')); importMapping(); return false;
    case 'import-map': importPreview(mapping(f)); return false;
    case 'import-confirm':
      await commit('Импорт клиентской базы',s=>{
        const ready=previewImport(s,importRows,context).filter(x=>x.client);
        if(!ready.length) throw new Error('В таблице нет новых корректных строк.');
        s.clients.push(...ready.map(x=>x.client));
        return 'Импортировано: '+ready.length;
      });
      importRows=null;
      break;
    case 'export-clients': {
      const format=f.get('format');
      if(format==='csv') csv('dumas-clients.csv',clientsRows(state));
      else await xlsx('dumas-clients.xlsx',clientsRows(state));
      break;
    }
    case 'backup': await encryptedBackup((await modify()).state,String(f.get('password'))); break;
    case 'restore': {
      if(!confirm('Заменить текущие локальные данные содержимым копии?')) return false;
      const snapshot=await decryptBackup(f.get('file'),String(f.get('password')));
      await commit(null,s=>{for(const key of Object.keys(s))delete s[key];Object.assign(s,snapshot);},'Копия восстановлена.');
      view=dateView();
      break;
    }
    case 'attachment': {
      const file=await picture(f.get('file'));
      await commit(storeAction(type,id),s=>{
        if(!lookup(s,'clients',id))throw new Error('Клиент не найден.');
        s.attachments.push({...file,clientId:id,type:String(f.get('type'))});
      });
      break;
    }
    default: {
      if(type==='merge'&&!confirm('Объединить выбранные карточки?')) return false;
      const creating=['client','service','appointment','waitlist','promotion'].includes(type);
      const ref=id||(creating?uid():'');
      const action=type==='run-messages'?null:storeAction(type,ref);
      if(type==='conflict') action.ref=lookup(state,'conflicts',id)?.ref||id;
      await commit(action,s=>saveForm(s,type,id,f,ref),
        type==='run-messages'?'Имитатор обработал очередь.':'Сохранено в этом браузере.');
    }
  }
  return true;
}
function captureBooking() {
  const form=app.querySelector('form');
  if(!form) return;
  const f=new FormData(form);
  if(f.has('booking-date'))booking.date=String(f.get('booking-date'));
  if(f.has('booking-time'))booking.time=String(f.get('booking-time'));
  if(form.dataset.form==='booking-create'){
    booking.ids=f.getAll('booking-service');
    booking.name=String(f.get('booking-name'));
    booking.phone=String(f.get('booking-phone'));
    booking.consent=f.has('booking-consent');
  }
}
function changeMonth(date,step) {
  const d=new Date(date+'T12:00:00Z');
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth()+step);
  return d.toISOString().slice(0,10);
}
const refreshScreen = () => { if(!dialog.open || !dirty) render(); };
document.addEventListener('click',async e=>{
  const target=e.target.closest('[data-action]');
  if(!target){ if(e.target.closest('.sidebar a,.bottom-nav a'))menu=false; return; }
  const {action,id}=target.dataset;
  if (busy) return;
  if (action==='skip') { e.preventDefault();document.querySelector('#content').focus();return; }
  try{
    switch(action){
      case 'menu': menu=!menu;render();break;
      case 'close-dialog': dismiss();break;
      case 'calendar-mode': view.mode=id;render();break;
      case 'calendar-day': view.date=id;view.mode='day';render();break;
      case 'calendar-today': view.date=todayHere();render();break;
      case 'calendar-next':
      case 'calendar-prev': {
        const step=action==='calendar-next'?1:-1;
        view.date=view.mode==='month'?changeMonth(view.date,step):plus(view.date,step*(view.mode==='week'?7:1));render();break;
      }
      case 'range-day':
      case 'range-week':
      case 'range-month': {
        view.to=todayHere();
        view.from=action==='range-day'?view.to:action==='range-week'?plus(view.to,-6):view.to.slice(0,7)+'-01';
        render();break;
      }
      case 'client-card': {
        const c=lookup(state,'clients',id);
        if(c)openDialog({title:fullName(c),body:clientCard(state,c)});
        break;
      }
      case 'appointment-client': edit('appointment','',{clientId:id,date:view.date});break;
      case 'appointment-slot': {
        const [date,time]=id.split('T');edit('appointment','',{date,time});break;
      }
      case 'appointment': edit(action,id,{date:view.date});break;
      case 'archive-client': {
        const c=lookup(state,'clients',id);
        if(c.erased||c.mergedInto)throw new Error('Эту карточку нельзя вернуть из архива.');
        if(!confirm(c.archived?'Вернуть карточку из архива?':'Переместить карточку в архив?'))break;
        await commit({label:'Изменение архива клиентов',entity:'clients',ref:id},s=>{lookup(s,'clients',id).archived=!lookup(s,'clients',id).archived;});
        dismiss(true);render();break;
      }
      case 'erase-client':
        if(confirm('Удалить личные данные и закрыть будущие визиты? Финансовая история останется в журнале.')){
          await commit({label:'Удаление личных данных',entity:'clients',ref:id},s=>eraseClient(s,id));
          dismiss(true);render();
        }
        break;
      case 'remove-exception':
      case 'remove-block':
        if(confirm('Удалить правило графика?')){
          const key=action==='remove-block'?'blocks':'exceptions';
          await commit({label:'Удаление правила графика',entity:key,ref:id},s=>{s[key]=s[key].filter(x=>x.id!==id);});
          dismiss(true);render();
        }
        break;
      case 'sync': await sync(true);break;
      case 'export-ics': calendarFile(state); break;
      case 'install': {
        if(installPrompt){await installPrompt.prompt();installPrompt=null;}
        else toast('Добавьте приложение на главный экран через меню браузера, если установка поддерживается.');
        break;
      }
      case 'invite':
        await commit('Повторное приглашение',s=>invite(s,id),'Приглашение добавлено в очередь.');render();break;
      case 'waitlist-invite':
        await commit('Приглашение в свободное окно',s=>inviteWaiting(s,id),'Приглашение добавлено в очередь.');dismiss(true);render();break;
      case 'job': jobDetails(id);break;
      case 'retry-job': {
        await commit('Повтор сообщения',s=>{
          const j=lookup(s,'jobs',id);
          if(j.status!=='error')return;
          j.status='queued';j.route=0;j.channel=j.routes[0];j.due=Date.now();
          j.attempts=j.attempts.map(x=>({...x,result:x.result+' · до ручного повтора'}));j.retryAt=Date.now();
        });
        dismiss(true);render();break;
      }
      case 'campaign-report': campaignReport(id);break;
      case 'import': fileForm('import-file','Импорт клиентов',field('Файл CSV или XLSX','file','','type="file" accept=".csv,.xlsx" required'),'Продолжить');break;
      case 'export-clients': fileForm(action,'Экспорт клиентов',label('Формат',select('format',[['csv','CSV'],['xlsx','XLSX']],'csv')),'Скачать');break;
      case 'export-finance': {
        const a=analytics(state,view.from,view.to);
        csv('dumas-finance.csv',[['Тип','Дата','Категория или способ','Сумма','Комментарий'],
          ...a.payments.map(x=>['Оплата',x.date,x.method,x.amount/100,x.note]),
          ...a.expenses.map(x=>['Расход',x.date,x.category,x.amount/100,x.note]),
          ['Выручка',null,state.settings.currency,a.revenue/100],['Расходы',null,state.settings.currency,a.spending/100],
          ['Разница',null,state.settings.currency,(a.revenue-a.spending)/100]]);
        break;
      }
      case 'attachment-view': {
        const file=lookup(state,'attachments',id);
        if(!file) return;
        openDialog({title:file.type+' · '+file.name,body:'<img class="client-photo" alt="" data-photo>'});
        objectUrl=pictureUrl(file);
        dialog.querySelector('[data-photo]').src=objectUrl;
        break;
      }
      case 'booking-cancel': {
        if(!navigator.onLine || !confirm('Отменить тестовую запись?'))break;
        const token=manageToken();
        await commit('Отмена онлайн-записи',s=>{
          const a=s.appointments.find(x=>x.manage===token);
          if(!s.settings.cancel||!manageableNow(s,a))throw new Error('Срок отмены истёк или отмена выключена.');
          saveAppointment(s,{...a,status:'cancelled'});
        },'Запись отменена.');render();break;
      }
      default: edit(action,id);
    }
  } catch(error){toast(error.message,true);}
});
document.addEventListener('submit',async e=>{
  const form=e.target;
  const type=form.dataset.form;
  if(!type)return;
  e.preventDefault();
  if(busy)return;
  const f=new FormData(form);
  if(type==='client-filter'){
    view.clients=Object.fromEntries([...Object.keys(view.clients)].map(key=>[key,key==='due'?f.has(key):String(f.get(key)||'')]));
    render();return;
  }
  if(type==='period'){
    const from=String(f.get('from')),to=String(f.get('to'));
    if(!from||to<from||to>plus(from,365)){toast('Укажите период до 366 дней.',true);return;}
    Object.assign(view,{from,to});render();return;
  }
  busy=true;
  const submit=form.querySelector('button[type="submit"],button:not([type])');
  if(submit)submit.disabled=true;
  const error=form.querySelector('.form-error');
  if(error)error.textContent='';
  try{
    if(type==='dialog'){
      if(await submitDialog(f)){dismiss(true);render();}
    }else if(type.startsWith('booking-')){
      captureBooking();
      const token=manageToken();
      const newToken=await commit(token?'Перенос онлайн-записи':'Тестовая онлайн-запись',s=>publicSave(s,booking.key,{
        ids:booking.ids,date:booking.date,time:booking.time,name:booking.name,phone:booking.phone,consent:booking.consent,campaign:f.get('campaign')
      },token),token?'Запись перенесена.':'Тестовая запись сохранена.');
      booking.key=uid();
      if(token)render();
      else location.hash='manage/'+newToken;
    }
  }catch(err){
    if(type.startsWith('booking-') && err.message.startsWith('Окно уже недоступно')){
      booking.time='';
      await refresh(true);
      const message=app.querySelector('.form-error');
      if(message)message.textContent=err.message;
    }else if(error)error.textContent=err.message;
    else toast(err.message,true);
  }finally{busy=false;if(submit&&submit.isConnected)submit.disabled=false;}
});
document.addEventListener('input',e=>{
  if(dialog.contains(e.target)){
    dirty=true;
    updateSummary();
  }
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.matches('[data-control="calendar-date"]')&&t.value){view.date=t.value;render();return;}
  if(dialog.contains(t)){
    const {type}=dialogInfo;
    const form=dialog.querySelector('form');
    if(type==='campaign'&&t.name==='event')form.elements.text.value=state.templates[t.value].text;
    if(type==='appointment'&&t.name.startsWith('service-')){
      for(const field of ['duration','buffer','price'])form.elements[field].value='';
    }
    updateSummary();
  }
  if(publicRoute()&&['booking-service','booking-date','booking-time'].includes(t.name)){
    captureBooking();
    if(t.name!=='booking-time'){booking.time='';render();document.querySelector(`[name="${t.name}"][value="${CSS.escape(t.value)}"]`)?.focus();}
  }
});
dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
window.addEventListener('hashchange',()=>{menu=false;dismiss(true);window.scrollTo(0,0);refresh(true).then(()=>scheduleSync());});
window.addEventListener('online',()=>{refreshScreen();scheduleSync(500);});
window.addEventListener('offline',()=>{if(publicRoute())captureBooking();refreshScreen();});
changes.onmessage=()=>{if(!publicRoute())refresh().catch(e=>toast(e.message,true));};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!publicRoute())refresh().then(()=>scheduleSync());});

try {
  state=(await modify()).state;
  view=dateView();
  render();
  scheduleSync();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('PWA',e.message));
} catch(e) {
  app.innerHTML=`<main class="page"><h1>Не удалось открыть кабинет</h1><p>${esc(e.message)}</p><p>Проверьте доступ браузера к локальному хранилищу.</p></main>`;
}
