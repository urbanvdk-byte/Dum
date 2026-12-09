const paths = {
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 13 13M8 16 21 3"/>',
  home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-6h6v6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-13 5h2m4 0h2m-8 3h2"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m1-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  message: '<path d="M20 15a3 3 0 0 1-3 3H8l-5 3V7a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3zM7 9h9m-9 4h6"/>',
  send: '<path d="M21 3 3 10l7 3 3 8 8-18ZM10 13l6-6"/>',
  wallet: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M21 10h-6a2 2 0 0 0 0 4h6"/>',
  chart: '<path d="M3 3v18h18M8 16v-4m5 4V8m5 8v-6"/>',
  gift: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M3 10h18V7H3v3Zm9-3v14m0-14c-6 0-7-5-3-4 2 .5 3 4 3 4Zm0 0c6 0 7-5 3-4-2 .5-3 4-3 4Z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m10 3-.8 2.7-2 .9-2.5-.9-2 3.5 2 1.8v2l-2 1.8 2 3.5 2.5-.9 2 .9.8 2.7h4l.8-2.7 2-.9 2.5.9 2-3.5-2-1.8v-2l2-1.8-2-3.5-2.5.9-2-.9L14 3z"/>',
  external: '<path d="M13 5h6v6m0-6-9 9m7-1v6H5V7h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5m-4-1a7 7 0 0 1 12-4l3 5m-16 0 3 5a7 7 0 0 0 12-4"/>',
  spark: '<path d="M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>'
};
export const icon = (name, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
export const esc = value => String(value ?? '').replace(/[&<>"']/g, item => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[item]));
export const btn = (label, action, options = {}) => `<button type="button" class="btn ${options.kind || ''}" data-action="${esc(action)}"${options.id ? ` data-id="${esc(options.id)}"` : ''} ${options.disabled ? 'disabled' : ''}>${options.icon ? icon(options.icon, 17) : ''}${esc(label)}</button>`;
export const link = (label, route, glyph = 'arrow') => `<a class="text-link" href="#${route}">${esc(label)}${icon(glyph, 16)}</a>`;
export const heading = (title, subtitle, actions = '') => `<div class="page-heading"><div><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div><div class="actions">${actions}</div></div>`;
export const card = (title, content, action = '', className = '') => `<section class="panel ${className}"><div class="panel-head"><h2>${esc(title)}</h2>${action}</div>${content}</section>`;
export const empty = text => `<p class="empty">${esc(text)}</p>`;
export const pill = (text, tone = 'neutral') => `<span class="pill ${esc(tone)}">${esc(text)}</span>`;
export const person = (name, color = 'peach') => `<span class="avatar ${esc(color)}">${esc(String(name || '?').split(' ').slice(0, 2).map(x => x[0]).join('').toUpperCase())}</span>`;
export const row = (title, subtitle, tail = '', front = '') => `<div class="list-row">${front}<div class="row-main"><strong>${esc(title)}</strong>${subtitle ? `<small>${esc(subtitle)}</small>` : ''}</div>${tail}</div>`;
export const label = (title, field, extra = '') => `<label class="field ${extra}"><span>${esc(title)}</span>${field}</label>`;
export const input = (name, value = '', options = '') => `<input name="${esc(name)}" value="${esc(value)}" ${options}>`;
export const area = (name, value = '', options = '') => `<textarea name="${esc(name)}" rows="3" ${options}>${esc(value)}</textarea>`;
export const select = (name, list, selected, options = '') => `<select name="${esc(name)}" ${options}>${list.map(([value, name]) =>
  `<option value="${esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select>`;
export const check = (name, text, checked) => `<label class="check"><input name="${esc(name)}" type="checkbox"${checked ? ' checked' : ''}>${esc(text)}</label>`;
export const grid = content => `<div class="form-grid">${content}</div>`;
export const field = (title, name, value, options, extra) => label(title, input(name, value, options), extra);
export const table = (heads, rows, message = 'Пока нет данных.') => rows.length ? `<div class="table-wrap"><table><thead><tr>${heads.map(x => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : empty(message);
export const brand = (route='home') => `<a class="brand" href="#${esc(route)}"><span class="brand-mark">${icon('scissors', 23)}</span><span>Dumas <b>Garage</b></span></a>`;
