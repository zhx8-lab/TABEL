(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'tabel_workspace_v2';
  const THEME_KEY = 'tabel_theme_v2';
  const defaultState = { people: [], attendance: {}, notes: '', settings: { percent: 4, hours: 12 } };
  let state = structuredClone(defaultState);
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved) state = { ...defaultState, ...saved, settings: { ...defaultState.settings, ...(saved.settings || {}) } };
  } catch (error) { console.warn('Не удалось загрузить данные табеля', error); }

  let homeMonth = monthStart(new Date());
  let calendarMonth = new Date(2027, 0, 1);
  let payMonth = monthStart(new Date());
  let reportMonth = monthStart(new Date());
  let scheduleMonth = new Date(2027, 0, 1);
  let selectedDate = new Date(2027, 0, 1);
  let selectedPerson = '';
  let toastTimer;

  function monthStart(date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
  function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
  function monthPrefix(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-`; }
  function money(value) { return `${Math.round(value).toLocaleString('ru-RU')} ₸`; }
  function safe(value) { return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
  function monthName(date) { return date.toLocaleDateString('ru-RU', { month:'long', year:'numeric' }); }
  function rotaDay(date) {
    const start = new Date(2027, 0, 1);
    const current = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const dayNumber = Math.round((current - start) / 86400000);
    if (dayNumber < 0) return null;
    return dayNumber % 3 === 2 ? 'off' : 'work';
  }
  function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  function notify(message) {
    const toast = $('toast'); toast.textContent = message; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
  }
  function shifts(person, date) {
    return Object.entries(state.attendance).filter(([key, ids]) => key.startsWith(monthPrefix(date)) && ids.includes(person.id)).length;
  }
  function personTotals(person, date) {
    const count = shifts(person, date), gross = count * Number(person.rate || 0);
    const deduction = gross * Number(state.settings.percent || 0) / 100;
    return { count, hours: count * Number(state.settings.hours || 12), gross, deduction, net: gross - deduction };
  }
  function totals(date) {
    return state.people.reduce((sum, person) => {
      const item = personTotals(person, date);
      sum.shifts += item.count; sum.hours += item.hours; sum.gross += item.gross; sum.deduction += item.deduction; sum.net += item.net;
      return sum;
    }, { shifts:0, hours:0, gross:0, deduction:0, net:0 });
  }
  function avatar(name) { return `<span class="avatar">${safe(name.trim().charAt(0).toUpperCase() || '?')}</span>`; }

  function renderHome() {
    const total = totals(homeMonth);
    $('kPeople').textContent = state.people.length;
    $('kShifts').textContent = total.shifts;
    $('kHours').textContent = `${total.hours} ч`;
    $('kPay').textContent = money(total.net);
    $('homeEmployeeRows').innerHTML = state.people.map(person => {
      const item = personTotals(person, homeMonth);
      return `<tr><td><div class="employee-name">${avatar(person.name)}<span>${safe(person.name)}</span></div></td>
        <td><strong>${item.count}</strong></td><td>${item.hours} ч</td><td>${money(person.rate)}</td>
        <td>${money(item.gross)}</td><td class="negative">−${money(item.deduction)}</td><td class="positive"><strong>${money(item.net)}</strong></td></tr>`;
    }).join('');
    $('homeEmpty').classList.toggle('hidden', state.people.length > 0);
    const select = $('salaryPerson');
    select.innerHTML = state.people.map(person => `<option value="${person.id}">${safe(person.name)}</option>`).join('') || '<option value="">Нет сотрудников</option>';
    if (state.people.some(person => person.id === selectedPerson)) select.value = selectedPerson;
    else selectedPerson = select.value;
    updateSalaryCard();
    $('adminNotes').value = state.notes;
  }
  function updateSalaryCard() {
    const person = state.people.find(item => item.id === $('salaryPerson').value);
    if (!person) { $('gross').textContent='0 ₸'; $('deduct').textContent='−0 ₸'; $('net').textContent='0 ₸'; return; }
    selectedPerson = person.id;
    const item = personTotals(person, homeMonth);
    $('gross').textContent = money(item.gross);
    $('deduct').textContent = `−${money(item.deduction)}`;
    $('net').textContent = money(item.net);
  }

  function renderCalendar() {
    $('calMonthLabel').textContent = monthName(calendarMonth);
    const offset = (new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay() + 6) % 7;
    const days = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth()+1, 0).getDate();
    let html = '';
    for (let i=0; i<offset; i++) html += '<div class="calendar-day empty"></div>';
    for (let day=1; day<=days; day++) {
      const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day);
      const key = dateKey(date), count = (state.attendance[key] || []).length;
      const rota = rotaDay(date);
      html += `<button class="calendar-day ${rota==='work'?'rota-work':''} ${rota==='off'?'rota-off':''} ${dateKey(selectedDate)===key?'selected':''} ${dateKey(new Date())===key?'today':''}" data-date="${key}"><span>${day}</span><small class="rota-day-label">${rota==='work'?'Работа':rota==='off'?'Выходной':''}</small>${count ? '<i class="day-dot"></i>' : ''}</button>`;
    }
    $('fullCalendar').innerHTML = html;
    $('fullCalendar').querySelectorAll('[data-date]').forEach(button => button.addEventListener('click', () => {
      selectedDate = new Date(`${button.dataset.date}T12:00:00`); renderCalendar(); renderCalendarDay();
    }));
    renderCalendarDay();
  }
  function scheduleStatus(date) {
    const start = new Date(2027, 0, 1);
    const current = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const dayNumber = Math.floor((current - start) / 86400000);
    if (dayNumber < 0) return 'before';
    return dayNumber % 3 === 2 ? 'off' : 'work';
  }
  function renderSchedule() {
    $('scheduleMonthLabel').textContent = monthName(scheduleMonth);
    const offset = (new Date(scheduleMonth.getFullYear(), scheduleMonth.getMonth(), 1).getDay() + 6) % 7;
    const days = new Date(scheduleMonth.getFullYear(), scheduleMonth.getMonth() + 1, 0).getDate();
    let html = '';
    for (let i = 0; i < offset; i++) html += '<div class="calendar-day empty"></div>';
    for (let day = 1; day <= days; day++) {
      const date = new Date(scheduleMonth.getFullYear(), scheduleMonth.getMonth(), day);
      const status = scheduleStatus(date);
      const label = status === 'work' ? 'Работа' : status === 'off' ? 'Выходной' : '—';
      html += `<div class="calendar-day schedule-day ${status}" aria-label="${day}: ${label}"><span>${day}</span><small>${label}</small></div>`;
    }
    $('scheduleCalendar').innerHTML = html;
  }

  function renderCalendarDay() {
    const key = dateKey(selectedDate), marked = state.attendance[key] || [];
    $('calendarDayTitle').textContent = selectedDate.toLocaleDateString('ru-RU', { weekday:'long', day:'numeric', month:'long' });
    const rota = rotaDay(selectedDate);
    $('calendarDaySub').textContent = `${rota==='work'?'По общему графику — рабочий день':rota==='off'?'По общему графику — выходной':'График 2/1 ещё не начался'}. Отметки сотрудников пока ведутся отдельно.`;
    $('dayTotal').textContent = `${marked.length} ${plural(marked.length, 'сотрудник', 'сотрудника', 'сотрудников')}`;
    $('calendarDayList').innerHTML = state.people.map(person => `<label class="day-person">${avatar(person.name)}<span class="person-label">${safe(person.name)}</span><input type="checkbox" data-day-person="${person.id}" ${marked.includes(person.id)?'checked':''}></label>`).join('') || '<p class="small-note">Сначала добавьте сотрудников в соответствующем разделе.</p>';
    $('calendarDayList').querySelectorAll('[data-day-person]').forEach(input => input.addEventListener('change', () => {
      const current = state.attendance[key] || [];
      state.attendance[key] = input.checked ? [...current, input.dataset.dayPerson] : current.filter(id => id !== input.dataset.dayPerson);
      if (!state.attendance[key].length) delete state.attendance[key];
      save(); renderCalendar(); renderHome(); renderPay(); renderReports();
    }));
  }
  function plural(number, one, few, many) {
    const n = Math.abs(number) % 100, last = n % 10;
    if (n > 10 && n < 20) return many;
    if (last > 1 && last < 5) return few;
    if (last === 1) return one;
    return many;
  }

  function renderStaff() {
    const query = $('searchStaff').value.trim().toLowerCase();
    const people = state.people.filter(person => person.name.toLowerCase().includes(query));
    $('staffList').innerHTML = people.map(person => {
      const item = personTotals(person, homeMonth);
      return `<div class="employee-row"><div><b>${safe(person.name)}</b><div class="subtle">${item.count} смен · ${item.hours} ч за ${monthName(homeMonth)}</div></div>
        <input aria-label="Ставка за смену" type="number" min="0" value="${Number(person.rate)}" data-rate="${person.id}">
        <button class="button button-secondary" data-delete="${person.id}">Удалить</button></div>`;
    }).join('') || '<p class="small-note">Сотрудники не найдены.</p>';
    $('staffList').querySelectorAll('[data-rate]').forEach(input => input.addEventListener('change', () => {
      const person = state.people.find(item => item.id === input.dataset.rate);
      person.rate = Math.max(0, Number(input.value) || 0); save(); renderAll(); notify('Ставка обновлена');
    }));
    $('staffList').querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', () => {
      if (!confirm('Удалить сотрудника и его отметки в календаре?')) return;
      const id = button.dataset.delete;
      state.people = state.people.filter(person => person.id !== id);
      Object.keys(state.attendance).forEach(key => { state.attendance[key] = state.attendance[key].filter(item => item !== id); if (!state.attendance[key].length) delete state.attendance[key]; });
      save(); renderAll(); notify('Сотрудник удалён');
    }));
  }

  function renderPay() {
    $('payMonthLabel').textContent = monthName(payMonth);
    const rows = state.people.map(person => {
      const item = personTotals(person, payMonth);
      return `<tr><td>${safe(person.name)}</td><td>${money(person.rate)}</td><td>${item.count}</td><td>${item.hours} ч</td><td>${money(item.gross)}</td><td class="negative">−${money(item.deduction)}</td><td class="positive"><strong>${money(item.net)}</strong></td></tr>`;
    }).join('') || '<tr><td colspan="7" class="small-note">Нет сотрудников для расчёта.</td></tr>';
    $('fullPayTable').innerHTML = rows;
    const total = totals(payMonth);
    $('payTotals').innerHTML = `<span>Начислено <b>${money(total.gross)}</b></span><span>Удержание <b class="negative">−${money(total.deduction)}</b></span><span>К выплате <b class="positive">${money(total.net)}</b></span>`;
  }
  function renderReports() {
    $('reportMonthLabel').textContent = monthName(reportMonth);
    const total = totals(reportMonth);
    $('rShifts').textContent = total.shifts; $('rHours').textContent = total.hours;
    $('rGross').textContent = money(total.gross); $('rDeduct').textContent = money(total.deduction); $('rNet').textContent = money(total.net);
    $('individualReportRows').innerHTML = state.people.map(person => {
      const item = personTotals(person, reportMonth);
      return `<tr><td><div class="employee-name">${avatar(person.name)}<span>${safe(person.name)}</span></div></td><td>${item.count}</td><td>${item.hours} ч</td><td>${money(item.gross)}</td><td class="negative">−${money(item.deduction)}</td><td class="positive"><strong>${money(item.net)}</strong></td></tr>`;
    }).join('');
    $('reportEmpty').classList.toggle('hidden', state.people.length > 0);
  }
  function renderAll() { renderHome(); renderCalendar(); renderSchedule(); renderStaff(); renderPay(); renderReports(); }

  function showPage(pageId) {
    document.querySelectorAll('.page').forEach(page => page.classList.toggle('active', page.id === pageId));
    document.querySelectorAll('.nav-link').forEach(button => button.classList.toggle('active', button.dataset.page === pageId));
    const titles = {home:['ОБЗОР','Главная'],calendarPage:['РАСПИСАНИЕ','Календарь смен'],schedulePage:['ОБЩЕЕ РАСПИСАНИЕ','График 2/1'],staffPage:['КОМАНДА','Сотрудники'],payPage:['НАЧИСЛЕНИЯ','Зарплата'],reportsPage:['АНАЛИТИКА','Отчёты'],settingsPage:['ПАРАМЕТРЫ','Настройки']};
    $('topEyebrow').textContent = titles[pageId][0]; $('pageTitle').textContent = titles[pageId][1];
    history.replaceState(null, '', `#${pageId}`);
  }
  document.querySelectorAll('.nav-link').forEach(button => button.addEventListener('click', () => showPage(button.dataset.page)));
  document.querySelectorAll('[data-goto]').forEach(button => button.addEventListener('click', () => showPage(button.dataset.goto)));

  function changeMonth(which, amount) {
    const map = {home:homeMonth, calendar:calendarMonth, pay:payMonth, report:reportMonth};
    const next = new Date(map[which].getFullYear(), map[which].getMonth()+amount, 1);
    if (which==='home') homeMonth=next;
    if (which==='calendar') calendarMonth=next;
    if (which==='pay') payMonth=next;
    if (which==='report') reportMonth=next;
    renderAll();
  }
  $('calPrev').onclick=()=>changeMonth('calendar',-1); $('calNext').onclick=()=>changeMonth('calendar',1);
  $('schedulePrev').onclick=()=>{ scheduleMonth = new Date(scheduleMonth.getFullYear(), scheduleMonth.getMonth()-1, 1); renderSchedule(); };
  $('scheduleNext').onclick=()=>{ scheduleMonth = new Date(scheduleMonth.getFullYear(), scheduleMonth.getMonth()+1, 1); renderSchedule(); };
  $('payPrev').onclick=()=>changeMonth('pay',-1); $('payNext').onclick=()=>changeMonth('pay',1);
  $('reportPrev').onclick=()=>changeMonth('report',-1); $('reportNext').onclick=()=>changeMonth('report',1);
  $('salaryPerson').addEventListener('change', updateSalaryCard);

  $('addStaff').addEventListener('click', () => {
    const name=$('newName').value.trim(), rate=Number($('newRate').value);
    if(!name){notify('Введите имя сотрудника');$('newName').focus();return;}
    if(!Number.isFinite(rate)||rate<0){notify('Проверьте ставку за смену');return;}
    state.people.push({id:`p${Date.now()}${Math.random().toString(16).slice(2,6)}`,name,rate});
    $('newName').value=''; save(); renderAll(); notify('Сотрудник добавлен');
  });
  $('searchStaff').addEventListener('input', renderStaff);
  $('saveNotes').addEventListener('click',()=>{state.notes=$('adminNotes').value;save();$('notesStatus').textContent='Сохранено';notify('Заметка сохранена');});
  $('saveSettings').addEventListener('click',()=>{
    const percent=Number($('ratePercent').value),hours=Number($('shiftHours').value);
    if(percent<0||percent>100||hours<1||hours>24){notify('Проверьте значения настроек');return;}
    state.settings={percent,hours};save();renderAll();notify('Настройки сохранены');
  });
  function download(filename,content,type){const link=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  $('backupBtn').addEventListener('click',()=>download('tabel-backup.json',JSON.stringify(state,null,2),'application/json'));
  $('restoreBtn').addEventListener('click',()=>$('restoreFile').click());
  $('restoreFile').addEventListener('change',event=>{
    const file=event.target.files[0];if(!file)return;
    const reader=new FileReader();reader.onload=()=>{
      try{const imported=JSON.parse(reader.result);if(!Array.isArray(imported.people)||!imported.attendance)throw new Error('invalid');state={...defaultState,...imported,settings:{...defaultState.settings,...(imported.settings||{})}};save();renderAll();notify('Данные восстановлены');}
      catch(error){notify('Не удалось прочитать файл');}
    };reader.readAsText(file);event.target.value='';
  });
  $('csvBtn').addEventListener('click',()=>{
    const lines=[['Сотрудник','Ставка','Смены','Часы','Начислено','Удержание 4%','К выплате'],...state.people.map(person=>{const item=personTotals(person,payMonth);return[person.name,person.rate,item.count,item.hours,item.gross,item.deduction,item.net];})];
    download('tabel-zarplata.csv','\ufeff'+lines.map(row=>row.map(value=>`"${String(value).replace(/"/g,'""')}"`).join(';')).join('\n'),'text/csv;charset=utf-8');
  });

  function setTheme(theme) {
    document.body.classList.toggle('dark',theme==='dark');
    $('themeIcon').textContent=theme==='dark'?'☀':'☾';
    localStorage.setItem(THEME_KEY,theme);
  }
  $('themeToggle').addEventListener('click',()=>{
    const next=document.body.classList.contains('dark')?'light':'dark';setTheme(next);notify(next==='dark'?'Тёмная тема включена':'Светлая тема включена');
  });
  const savedTheme=localStorage.getItem(THEME_KEY);setTheme(savedTheme||'light');
  $('todayLabel').textContent=new Date().toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
  const initialPage=location.hash.slice(1);
  renderAll();
  if(['home','calendarPage','schedulePage','staffPage','payPage','reportsPage','settingsPage'].includes(initialPage))showPage(initialPage);
})();
