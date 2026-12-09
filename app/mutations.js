import { activeServices, amountPaid, cents, channels, createClient, fullName, lookup, min, needsReturn, nextVisit,
  plus, slots, today, totals, uid, wallInstant } from './model.js';
import { adjustPoints, enqueue, mergeClients, reconcilePoints, saveAppointment, saveCampaign, simulateMessages } from './workflows.js';

const settingTexts = ['brand','bio','contact','zone','currency','quietFrom','quietTo'];
const settingNumbers = ['step','horizon','lead','deadline','repeat','old','loyalVisits','loyalRate','loyalExpiry','firstReminder','nextReminder','attempts','frequency'];
const settingFlags = ['auto','move','cancel','autoWaitlist','autoMarketing','google','failGoogle','failSync','conflict'];

export function upsert(s, col, item) {
  const idx=s[col].findIndex(x=>x.id===item.id);
  if(idx<0) s[col].push(item);
  else s[col][idx]=item;
}
const range = (from,to,label='Конец диапазона должен быть после начала.') => {
  if(!from || !to || from>to) throw new Error(label);
};
const clockRange = (start,end) => {
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(end) || min(start)>=min(end)) {
    throw new Error('Время окончания должно быть позже начала.');
  }
};
export function appointmentSelection(s,f,existing) {
  const selected=new Set([...f.keys()].filter(k=>k.startsWith('service-')).map(k=>k.slice(8)));
  const items = new Map(activeServices(s).map(x=>[x.id,x]));
  for(const item of existing?.items||[]) items.set(item.id,item);
  const list=[...items.values()].filter(x=>selected.has(x.id));
  const price = totals(list).price;
  const client=lookup(s,'clients',String(f.get('clientId')));
  const date=String(f.get('date'));
  const promo = Math.max(0,...s.promotions.filter(x=>x.active && x.start<=date && x.end>=date).map(x=>x.discount));
  const discount=Math.max(client?.discount||0,promo);
  return {list,discount,price:Math.round(price*(100-discount)/100)};
}
export function saveForm(s,kind,id,f,creationRef) {
  const get=k=>String(f.get(k)||'').trim();
  const num=k=>Number(get(k));
  const flag=k=>f.has(k);
  const part=(...keys)=>Object.fromEntries(keys.map(k=>[k,get(k)]));
  const ref=id||creationRef||uid();
  const parseDay=prefix=>{
    const start=get(prefix+'-start'),end=get(prefix+'-end');
    clockRange(start,end);
    const pauses=get(prefix+'-pauses').split(',').map(x=>x.trim()).filter(Boolean).map(x=>{
      const match=x.match(/^(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})$/);
      if(!match) throw new Error('Укажите перерывы в формате 13:00-14:00.');
      const [_,a,b]=match;
      clockRange(a,b);
      if(a<start||b>end) throw new Error('Перерыв должен быть внутри рабочего времени.');
      return {start:a,end:b};
    });
    return {start,end,pauses,open:flag(prefix+'-open')};
  };
  switch (kind) {
    case 'client': {
      const current=lookup(s,'clients',id);
      if(current?.mergedInto) throw new Error('Карточка уже объединена.');
      const birthday=get('birthday');
      if(birthday){
        if(!/^(?:\d{4}-)?\d{2}-\d{2}$/.test(birthday)) throw new Error('Укажите день рождения как ГГГГ-ММ-ДД или ММ-ДД.');
        const ymd=birthday.length===5?'2000-'+birthday:birthday;
        const parsed=new Date(ymd+'T00:00:00Z');
        if(!Number.isFinite(+parsed) || parsed.toISOString().slice(0,10)!==ymd) throw new Error('Проверьте дату рождения.');
      }
      const c=createClient({...current,...part('name','surname','phone','birthday','notes','preferences','formula'),id:ref,
        tags:[...new Set(get('tags').split(',').map(x=>x.trim()).filter(Boolean))],discount:num('discount'),repeat:num('repeat'),
        consent:flag('consent'),marketing:flag('marketing'),primary:get('Основной канал'),
        fallback:get('fallback').split(',').map(x=>x.trim()).filter(x=>channels.includes(x)).join(','),
        contacts:Object.fromEntries(channels.map(x=>[x,get('contact-'+x)])),
        consentAt:current?.consent===flag('consent')?current.consentAt:new Date().toISOString(),
        marketingAt:current?.marketing===flag('marketing')?current.marketingAt:new Date().toISOString()});
      upsert(s,'clients',c);
      return c.phone && s.clients.some(x=>x.id!==c.id && !x.archived && x.phone===c.phone) ? 'Клиент сохранён. Найден такой же телефон. Проверьте карточки.' : '';
    }
    case 'merge': mergeClients(s,get('keep'),get('drop')); break;
    case 'service': {
      const price=cents(get('price')),maxPrice=cents(get('maxPrice'));
      if(maxPrice && maxPrice<price) throw new Error('Верхняя граница цены должна быть выше начальной.');
      if(!get('title')) throw new Error('Укажите название.');
      upsert(s,'services',{id:ref,...part('title','category','description','color'),price,maxPrice,duration:num('duration'),
        buffer:num('buffer'),order:num('order'),repeat:num('repeat'),online:flag('online'),archived:flag('archived')});
      break;
    }
    case 'appointment': {
      if(s.conflicts.some(x=>x.ref===id)) throw new Error('Сначала разрешите конфликт записи в настройках.');
      const existing=lookup(s,'appointments',id);
      if(f.has('revision') && Number(f.get('revision')) !== (existing?.revision||0)) throw new Error('Запись изменилась в другой вкладке. Откройте её заново.');
      const selected=appointmentSelection(s,f,existing);
      const detail=totals(selected.list);
      const use=(key,value)=>get(key)===''?value:num(key);
      const item={...existing,id:ref,...part('date','time','clientId','status','note'),items:selected.list.map(x=>({...x})),
        source:existing?.source||'Кабинет',duration:use('duration',detail.duration),buffer:use('buffer',detail.buffer),
        price:get('price')===''?selected.price:cents(get('price')),discount:selected.discount};
      saveAppointment(s,item);
      break;
    }
    case 'week': s.week=s.week.map((_,i)=>parseDay('w'+i)); break;
    case 'exception': {
      if(s.exceptions.some(x=>x.id!==id&&x.date===get('date'))) throw new Error('Исключение на эту дату уже есть.');
      upsert(s,'exceptions',{id:ref,date:get('date'),...parseDay('day')});
      break;
    }
    case 'block':
    case 'waitlist': {
      range(get('from'),get('to'));
      clockRange(get('start'),get('end'));
      const group=kind==='block'?'blocks':'waitlist';
      upsert(s,group,{id:ref,...part('from','to','start','end',...(kind==='block'?['title']:['clientId','serviceId','status']))});
      break;
    }
    case 'payment':
    case 'payment-correct': {
      const old=lookup(s,'payments',id);
      const appointmentId=kind==='payment'?get('appointmentId'):old?.appointmentId;
      const a=lookup(s,'appointments',appointmentId), amount=cents(get('amount'));
      if(!a || !amount) throw new Error('Укажите запись и ненулевую сумму.');
      const remains=amountPaid(s,appointmentId)+amount;
      if(remains<0) throw new Error('Корректировка сделает сумму оплат отрицательной.');
      s.payments.push({id:uid(),appointmentId,amount,...part('date','method','note'),correction:kind==='payment-correct'?id:undefined});
      reconcilePoints(s,a);
      break;
    }
    case 'expense':
    case 'expense-correct': {
      const amount=cents(get('amount'));
      if(!amount||!get('category')) throw new Error('Укажите категорию и ненулевую сумму.');
      const origin=kind==='expense-correct'?lookup(s,'expenses',id):null;
      const root=origin&&(origin.correction||origin.id);
      if(root&&s.expenses.filter(x=>x.id===root||x.correction===root).reduce((n,x)=>n+x.amount,0)+amount<0) {
        throw new Error('Корректировка сделает расход отрицательным.');
      }
      s.expenses.push({id:uid(),amount,...part('date','category','note'),correction:root});
      break;
    }
    case 'points': adjustPoints(s,get('clientId'),num('points'),get('note'),get('expires')); break;
    case 'promotion':
      range(get('start'),get('end'));
      if(!get('title')) throw new Error('Укажите название акции.');
      upsert(s,'promotions',{id:ref,...part('title','start','end'),discount:num('discount'),active:flag('active')});
      break;
    case 'template':
      if(!get('text')) throw new Error('Введите текст шаблона.');
      s.templates[id]={text:get('text'),version:s.templates[id].version+1};
      break;
    case 'test-message': enqueue(s,get('event'),null,null,{test:true,channel:get('channel'),key:uid()}); break;
    case 'run-messages':
      simulateMessages(s,get('failed'),Date.now()+num('minutes')*60000);
      if(flag('delivery')){
        for(const j of s.jobs.filter(x=>x.status==='sent')) { j.status='delivered'; j.delivered=Date.now()+num('minutes')*60000; }
      }
      break;
    case 'campaign':
      if(!flag('confirm')) throw new Error('Подтвердите создание кампании.');
      if(!get('title')||!get('text')) throw new Error('Заполните название и сообщение.');
      saveCampaign(s,{...part('title','segment','serviceId','text'),when:wallInstant(get('date'),get('time'),s.settings.zone)});
      break;
    case 'settings-edit': {
      try { new Intl.DateTimeFormat('ru-RU',{timeZone:get('zone')}); } catch { throw new Error('Укажите часовой пояс IANA, например Asia/Vladivostok.'); }
      const values={...part(...settingTexts),...Object.fromEntries(settingNumbers.map(k=>[k,num(k)])),
        ...Object.fromEntries(settingFlags.map(k=>[k,flag(k)]))};
      if(!flag('confirmCurrency') && s.settings.currency!==values.currency && (s.appointments.length||s.payments.length||s.expenses.length||s.services.length)) {
        throw new Error('Для существующих сумм валюта меняется как формат отображения. Подтвердите это отдельным переключателем.');
      }
      Object.assign(s.settings,values);
      break;
    }
    case 'conflict': {
      const conflict=lookup(s,'conflicts',id);
      if(!conflict) throw new Error('Этот конфликт уже разрешён.');
      const choice=get('choice');
      const current=lookup(s,'appointments',conflict.ref);
      const a=choice==='remote'?conflict.remote:{...current,...(choice==='move'?part('date','time'):{}),...(choice==='cancel'?{status:'cancelled'}:{})};
      saveAppointment(s,a);
      s.conflicts=s.conflicts.filter(x=>x.id!==id);
      break;
    }
    default: throw new Error('Действие недоступно.');
  }
}
export function invite(s,id) {
  const c=lookup(s,'clients',id);
  if(!c||!needsReturn(s,c)) throw new Error('Клиенту пока не нужно повторное приглашение.');
  const at=today(s.settings.zone);
  const recent=s.jobs.some(j=>j.clientId===id && ['return','birthday','offer','campaign'].includes(j.event) &&
    ['queued','sent','delivered'].includes(j.status) && Math.abs(j.due-Date.now())<s.settings.frequency*86400000);
  if(recent) throw new Error('Для клиента ещё действует ограничение частоты рассылок.');
  const added=enqueue(s,'return',c,null,{key:['return',id,nextVisit(s,c).last.id,at].join('|')});
  if(!added) throw new Error('Приглашение уже в истории или у клиента нет подключённого канала.');
}
export function inviteWaiting(s,id) {
  const w=lookup(s,'waitlist',id);
  const service=w&&lookup(s,'services',w.serviceId);
  const date=today(s.settings.zone);
  if(!service||service.archived) throw new Error('Услуга недоступна.');
  for(let d=w.from>date?w.from:date;d<=w.to&&d<=plus(date,180);d=plus(d,1)){
    const time=slots(s,d,service.duration,service.buffer,{public:true}).find(x=>x>=w.start && min(x)+service.duration<=min(w.end));
    if(!time) continue;
    const c=lookup(s,'clients',w.clientId);
    if(!enqueue(s,'waitlist',c,{date:d,time,items:[service],price:service.price},{key:'waitlist|'+id+'|'+d+'|'+time})) {
      throw new Error('Приглашение уже было или у клиента нет согласия и канала.');
    }
    w.status='Приглашён';
    return;
  }
  throw new Error('В подходящие даты нет свободного окна.');
}
export function eraseClient(s,id) {
  const c=lookup(s,'clients',id);
  if(!c) return;
  for(const a of s.appointments.filter(x=>x.clientId===id)){
    if(['new','pending','confirmed'].includes(a.status)) saveAppointment(s,{...a,status:'cancelled'});
    a.note='';
    delete a.manage;
  }
  for(const [key,token] of Object.entries(s.receipts)) if(!s.appointments.some(x=>x.manage===token)) delete s.receipts[key];
  const clean={id,name:'Данные удалены',surname:'',phone:'',tags:[],contacts:{},archived:true,created:c.created,erased:true};
  upsert(s,'clients',clean);
  s.attachments=s.attachments.filter(x=>x.clientId!==id);
  s.jobs=s.jobs.filter(x=>x.clientId!==id);
  s.waitlist=s.waitlist.filter(x=>x.clientId!==id);
  s.conflicts=s.conflicts.filter(x=>x.local.clientId!==id&&x.remote.clientId!==id);
}
