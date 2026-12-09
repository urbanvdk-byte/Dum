import { createClient, demo, normalizePhone, today, uid, wallInstant } from './model.js';

export function download(name, data, type) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv(name, rows) {
  const escape = value => {
    let v = String(value ?? '');
    if (typeof value !== 'number' && /^[\s]*[=+@-]/.test(v)) v = "'" + v;
    return '"' + v.replaceAll('"','""') + '"';
  };
  download(name,'\ufeff'+rows.map(row=>row.map(escape).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
let library;
const sheet = () => library ||= new Promise((resolve,reject) => {
  const script=document.createElement('script');
  script.src=new URL('../vendor/xlsx.full.min.js',import.meta.url);
  script.onload=()=>resolve(globalThis.XLSX);
  script.onerror=()=>{ library=null; reject(new Error('Не удалось открыть обработчик таблиц.')); };
  document.head.append(script);
});
export async function xlsx(name, rows) {
  const X=await sheet();
  const workbook=X.utils.book_new();
  X.utils.book_append_sheet(workbook,X.utils.aoa_to_sheet(rows),'Dumas Garage');
  download(name,X.write(workbook,{bookType:'xlsx',type:'array'}),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
export async function readTable(file) {
  if(file.size > 5_000_000) throw new Error('Файл должен быть меньше 5 МБ.');
  const X=await sheet();
  const isCsv=/\.csv$/i.test(file.name);
  const workbook=X.read(isCsv ? await file.text() : await file.arrayBuffer(),isCsv ? {type:'string',raw:true} : {type:'array'});
  const data=X.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]],{header:1,defval:'',blankrows:false,raw:false});
  if(data.length < 2) throw new Error('В таблице нужны строка заголовков и хотя бы одна строка данных.');
  if(data.length > 2001 || data[0].length > 100) throw new Error('Максимум 2000 строк и 100 столбцов за один импорт.');
  return data;
}
export function previewImport(s, rows, mapping) {
  const found = new Set(s.clients.map(x=>x.phone).filter(Boolean));
  return rows.slice(1).map((cells,i) => {
    const row=i+2;
    const data=Object.fromEntries(Object.entries(mapping).map(([field,column])=>[
      field,String(cells[column]||'').trim().replace(/^'(?=[=+@-])/,'')
    ]));
    try {
      const c=createClient({...data,tags:data.tags.split(',').map(x=>x.trim()).filter(Boolean),consent:false,marketing:false});
      if(c.phone && found.has(c.phone)) return { row, data, error:'Совпадение телефона' };
      if(c.phone) found.add(c.phone);
      return {row,data,client:c};
    } catch (e) { return {row,data,error:e.message}; }
  });
}
export function clientsRows(s) {
  return [['Имя','Фамилия','Телефон','Теги','Заметки','Архив'],...s.clients.map(c=>[c.name,c.surname,c.phone,c.tags.join(', '),c.notes,c.archived?'Да':'Нет'])];
}
const keyFor = async (password,salt) => {
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:310000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
};
const b64 = bytes => {
  const columns=[];
  for(let i=0;i<bytes.length;i+=16000) columns.push(String.fromCharCode(...bytes.subarray(i,i+16000)));
  return btoa(columns.join(''));
};
const unb64 = value => Uint8Array.from(atob(value),v=>v.charCodeAt(0));
export async function encryptedBackup(s,password) {
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=new TextEncoder().encode(JSON.stringify(s));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await keyFor(password,salt),bytes);
  download('dumas-backup-'+today(s.settings.zone)+'.json',JSON.stringify({format:'dumas-aes-1',salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(encrypted))}),'application/json');
}
export async function decryptBackup(file,password) {
  try {
    if(file.size > 80_000_000) throw Error();
    const wrap=JSON.parse(await file.text());
    if(wrap.format!=='dumas-aes-1') throw Error();
    const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(wrap.iv)},await keyFor(password,unb64(wrap.salt)),unb64(wrap.data));
    const s=JSON.parse(new TextDecoder().decode(bytes));
    const initial=demo();
    if(s.schema!==initial.schema || Object.keys(initial).some(k=>!(k in s) || (Array.isArray(initial[k])&&!Array.isArray(s[k])))) throw Error();
    return s;
  } catch { throw new Error('Проверьте пароль и файл копии Dumas Garage.'); }
}
export function calendarFile(s) {
  const raw = n => new Date(n).toISOString().replaceAll(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const safe = t => String(t).replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Dumas Garage//RU','CALSCALE:GREGORIAN'];
  for(const a of s.appointments.filter(x=>x.status!=='cancelled')){
    const start=wallInstant(a.date,a.time,s.settings.zone);
    lines.push('BEGIN:VEVENT','UID:'+a.id+'@dumas-garage','DTSTAMP:'+raw(Date.now()),'DTSTART:'+raw(start),'DTEND:'+raw(start+a.duration*60000),
      'SUMMARY:'+safe(a.items.map(x=>x.title).join(', ')),'END:VEVENT');
  }
  lines.push('END:VCALENDAR','');
  const folded = lines.map(line => {
    const pieces = [];
    let part = '', size = 0;
    const encoder = new TextEncoder();
    for (const char of line) {
      const bytes = encoder.encode(char).length;
      if (size + bytes > 75) { pieces.push(part); part = ' '; size = 1; }
      part += char;
      size += bytes;
    }
    return [...pieces, part].join('\r\n');
  });
  download('dumas-garage.ics',folded.join('\r\n'),'text/calendar;charset=utf-8');
}
export async function picture(file) {
  if(file.size > 5_000_000 || !['image/png','image/jpeg','image/webp'].includes(file.type)) throw new Error('Нужен JPG, PNG или WebP до 5 МБ.');
  return {id:uid(),name:file.name,mime:file.type,data:b64(new Uint8Array(await file.arrayBuffer()))};
}
export function pictureUrl(file) {
  return URL.createObjectURL(new Blob([unb64(file.data)],{type:file.mime}));
}
