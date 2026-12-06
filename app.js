(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'tabel_workspace_v2';
  const THEME_KEY = 'tabel_theme_v2';
  const defaultState = { people: [], attendance: {}, notes: '', penalties: [], incidents: [], notices: [], settings: { percent: 4, hours: 12 } };
  let state = structuredClone(defaultState);
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved) state = { ...defaultState, ...saved, settings: { ...defaultState.settings, ...(saved.settings || {}) } };
  } catch (error) { console.warn('Не удалось загрузить данные табеля', error); }

  let homeMonth = new Date(2027, 0, 1);
  let calendarMonth = new Date(2027, 0, 1);
  let payMonth = new Date(2027, 0, 1);
  let reportMonth = new Date(2027, 0, 1);
  let selectedDate = new Date(2027, 0, 1);
  let rosterMonth = new Date(2027, 0, 1);
  let historyMonth = monthStart(new Date());
  let selectedPerson = '';
  let toastTimer;

  const demoEmployeeView = new URLSearchParams(location.search).get('view') === 'employee';
  function setupSidebar(){
    const saved=localStorage.getItem('tabel_sidebar_collapsed')==='1';
    document.body.classList.toggle('sidebar-collapsed',saved);
    $('sidebarCollapse').addEventListener('click',()=>{if(window.matchMedia('(max-width: 650px)').matches){document.body.classList.remove('mobile-nav-open');return;}const collapsed=document.body.classList.toggle('sidebar-collapsed');localStorage.setItem('tabel_sidebar_collapsed',collapsed?'1':'0');$('sidebarCollapse').textContent=collapsed?'›':'‹';});
    $('sidebarCollapse').textContent=saved?'›':'‹';
    $('mobileMenuToggle').addEventListener('click',()=>document.body.classList.toggle('mobile-nav-open'));
    document.addEventListener('click',event=>{if(document.body.classList.contains('mobile-nav-open')&&!event.target.closest('#sidebar')&&!event.target.closest('#mobileMenuToggle'))document.body.classList.remove('mobile-nav-open');});
    document.querySelectorAll('.nav-link').forEach(link=>link.addEventListener('click',()=>document.body.classList.remove('mobile-nav-open')));
  }
  function setupEmployeePreview(){
    if(!demoEmployeeView)return;
    document.body.classList.add('employee-view');
    document.querySelectorAll('.page').forEach(page=>page.classList.remove('active'));
    $('employeeHome').classList.add('active');
    document.querySelectorAll('.nav-link').forEach(link=>link.remove());
    const nav=document.querySelector('.nav');
    nav.innerHTML='<button class="nav-link active" type="button"><span>⌂</span> Главная</button><button class="nav-link" type="button"><span>▦</span> Мои смены</button><button class="nav-link" type="button"><span>◷</span> График 2/1</button><button class="nav-link" type="button"><span>₸</span> Моя зарплата</button><button class="nav-link" type="button"><span>◷</span> История зарплаты</button><button class="nav-link" type="button"><span>−</span> Штрафы</button><button class="nav-link" type="button"><span>◷</span> Опоздания и прогулы</button><button class="nav-link" type="button"><span>♧</span> Уведомления</button><button class="nav-link" type="button"><span>▤</span> Заметки</button>';
    $('topEyebrow').textContent='ЛИЧНЫЙ КАБИНЕТ';$('pageTitle').textContent='Главная';$('profileName').textContent='Сотрудник';$('profileRole').textContent='Только просмотр';$('profileMenuName').textContent='Сотрудник';$('profileMenuRole').textContent='Только просмотр';$('employeeDisplayName').textContent='сотрудник';
    $('employeeMiniCalendar').innerHTML=Array.from({length:14},(_,i)=>{const day=i+1,off=(day-1)%3===2;return `<div class="mini-day ${off?'off':'work'}"><b>${day}</b><small>${off?'ВЫХ':'СМН'}</small></div>`}).join('');
    $('employeeShifts').textContent='18';$('employeeHours').textContent='144';$('employeePay').textContent='— ₸';$('employeeLate').textContent='0';
  }

  function monthStart(date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
  function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
  function monthPrefix(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-`; }
  function money(value) { return `${Math.round(value).toLocaleString('ru-RU')} ₸`; }
  function safe(value) { return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
  function monthName(date) { return date.toLocaleDateString('ru-RU', { month:'long', year:'numeric' }); }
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
    const prefix=monthPrefix(date);
    const fine=state.penalties.filter(x=>x.personId===person.id&&String(x.date||'').startsWith(prefix)).reduce((sum,x)=>sum+Number(x.amount||0),0);
    return { count, hours: count * Number(state.settings.hours || 12), gross, deduction, fine, net: gross - deduction - fine };
  }
  function totals(date) {
    return state.people.reduce((sum, person) => {
      const item = personTotals(person, date);
      sum.shifts += item.count; sum.hours += item.hours; sum.gross += item.gross; sum.deduction += item.deduction; sum.fine += item.fine; sum.net += item.net;
      return sum;
    }, { shifts:0, hours:0, gross:0, deduction:0, fine:0, net:0 });
  }
  function avatar(name) { return `<span class="avatar">${safe(name.trim().charAt(0).toUpperCase() || '?')}</span>`; }

  function renderHome() {
    const total = totals(homeMonth);
    $('kPeople').textContent = state.people.length;
    $('kShifts').textContent = total.shifts;
    $('kPay').textContent = money(total.gross);
    const today = new Date();
    $('kToday').textContent = today.toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
    $('kTodaySub').textContent = today.toLocaleDateString('ru-RU',{weekday:'long'});
    $('homeEmployeeRows').innerHTML = state.people.map(person => {
      const item = personTotals(person, homeMonth);
      return `<tr><td><div class="employee-name">${avatar(person.name)}<span>${safe(person.name)}</span></div></td><td><strong>${item.count}</strong></td><td>${item.hours} ч</td><td>${money(person.rate)}</td><td>${money(item.gross)}</td><td class="negative">−${money(item.deduction)}</td><td class="negative">−${money(item.fine)}</td><td class="positive"><strong>${money(item.net)}</strong></td></tr>`;
    }).join('');
    $('homeEmpty').classList.toggle('hidden', state.people.length > 0);
    if($('adminNotes')) $('adminNotes').value = state.notes;
    renderHomeRoster();
    renderDashboardInsights();
  }
  function renderHomeRoster(){
    const month=rosterMonth, year=month.getFullYear(), m=month.getMonth(), days=new Date(year,m+1,0).getDate();
    $('homeRosterMonth').textContent=monthName(month);
    const labels=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
    let html='<div class="home-roster-corner">СОТРУДНИК</div>';
    for(let d=1;d<=days;d++){const dt=new Date(year,m,d);html+=`<div class="home-roster-date"><b>${d}</b><small>${labels[(dt.getDay()+6)%7]}</small></div>`;}
    const rows=Array.from({length:6},(_,i)=>state.people[i]||({id:`empty-${i}`,name:'',slot:i}));
    rows.forEach((person,index)=>{
      html+=`<div class="home-roster-name">${person.name?`${avatar(person.name)}<b>${safe(person.name)}</b>`:`<span class="slot-avatar">${index+1}</span><b>—</b>`}</div>`;
      for(let d=1;d<=days;d++){
        const dt=new Date(year,m,d),start=new Date(2027,0,1),diff=Math.floor((dt-start)/86400000),cycle=((diff+index)%3+3)%3;
        const work=diff>=0&&cycle!==2;
        html+=`<div class="home-roster-cell ${diff<0?'before':work?'work':'off'}" title="${d} ${monthName(month)} · ${work?'Рабочий день':diff<0?'До начала графика':'Выходной'}">${diff<0?'—':work?'СМН':'ВЫХ'}</div>`;
      }
    });
    $('homeRosterGrid').style.setProperty('--home-days',days);
    $('homeRosterGrid').innerHTML=html;
  }
  function renderDashboardInsights(){
    const people=state.people.length, month=rosterMonth, days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
    let planned=0,worked=0;
    state.people.forEach((person,index)=>{for(let d=1;d<=days;d++){const dt=new Date(month.getFullYear(),month.getMonth(),d),diff=Math.floor((dt-new Date(2027,0,1))/86400000);if(diff>=0&&((diff+index)%3+3)%3!==2)planned++;} });
    Object.entries(state.attendance).forEach(([key,ids])=>{if(key.startsWith(monthPrefix(month)))worked+=ids.length;});
    const percent=planned?Math.min(100,Math.round(worked/planned*100)):0;
    $('attendancePercent').textContent=`${percent}%`; $('attendanceRing').style.setProperty('--progress',`${percent*3.6}deg`);
    $('attendanceDays').textContent=`${worked} из ${planned}`; $('attendanceCaption').textContent=people?'Фактически отмечено':'Добавьте сотрудников';
    const t=totals(month);$('statHours').textContent=`${t.hours} ч`;$('statSalary').textContent=money(t.net);$('statAverage').textContent=money(people?t.net/people:0);
    const events=[];
    state.notices.forEach(x=>events.push({time:x.created,kind:'purple',title:`Уведомление: ${x.title}`,sub:x.personName||'Команда'}));
    state.penalties.forEach(x=>events.push({time:new Date(`${x.date}T12:00:00`).getTime(),kind:'red',title:`Добавлен штраф: ${money(x.amount)}`,sub:x.personName}));
    state.incidents.forEach(x=>events.push({time:new Date(`${x.date}T12:00:00`).getTime(),kind:'amber',title:`${x.type}: ${x.personName}`,sub:x.details||x.date}));
    $('homeEvents').innerHTML=events.sort((a,b)=>b.time-a.time).slice(0,4).map(x=>`<div class="event-item"><i class="event-dot ${x.kind}"></i><div><b>${safe(x.title)}</b><small>${safe(x.sub)}</small></div><time>${new Date(x.time).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})}</time></div>`).join('')||'<div class="event-empty"><span>✦</span><b>Пока тихо</b><small>Новые штрафы, отметки и уведомления появятся здесь</small></div>';
    if(!people){$('reminderTitle').textContent='Добавьте сотрудников';$('reminderText').textContent='Создайте карточки команды, чтобы вести график и зарплату';$('reminderFooter').textContent='Можно добавить до 6 сотрудников в текущем плане';}
    else{$('reminderTitle').textContent='График команды готов';$('reminderText').textContent=`В команде ${people} ${plural(people,'сотрудник','сотрудника','сотрудников')}. Проверьте отметки смен.`;$('reminderFooter').textContent=`Расписание: ${monthName(month)}`;}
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
      html += `<button class="calendar-day ${dateKey(selectedDate)===key?'selected':''} ${dateKey(new Date())===key?'today':''}" data-date="${key}"><span>${day}</span>${count ? '<i class="day-dot"></i>' : ''}</button>`;
    }
    $('fullCalendar').innerHTML = html;
    $('fullCalendar').querySelectorAll('[data-date]').forEach(button => button.addEventListener('click', () => {
      selectedDate = new Date(`${button.dataset.date}T12:00:00`); renderCalendar(); renderCalendarDay();
    }));
    renderCalendarDay();
  }
  function renderCalendarDay() {
    const key = dateKey(selectedDate), marked = state.attendance[key] || [];
    $('calendarDayTitle').textContent = selectedDate.toLocaleDateString('ru-RU', { weekday:'long', day:'numeric', month:'long' });
    $('calendarDaySub').textContent = 'Отметьте сотрудников, которые выходили на смену.';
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
      return `<tr><td>${safe(person.name)}</td><td>${money(person.rate)}</td><td>${item.count}</td><td>${item.hours} ч</td><td>${money(item.gross)}</td><td class="negative">−${money(item.deduction)}</td><td class="negative">−${money(item.fine)}</td><td class="positive"><strong>${money(item.net)}</strong></td></tr>`;
    }).join('') || '<tr><td colspan="7" class="small-note">Нет сотрудников для расчёта.</td></tr>';
    $('fullPayTable').innerHTML = rows;
    const total = totals(payMonth);
    $('payTotals').innerHTML = `<span>Начислено <b>${money(total.gross)}</b></span><span>Удержание <b class="negative">−${money(total.deduction)}</b></span><span>Штрафы <b class="negative">−${money(total.fine)}</b></span><span>К выплате <b class="positive">${money(total.net)}</b></span>`;
    const max=Math.max(1,...state.people.map(p=>personTotals(p,payMonth).gross));$('salaryBars').innerHTML=state.people.map(p=>{const v=personTotals(p,payMonth).gross;return `<div class="salary-bar-row"><span>${safe(p.name)}</span><div><i style="width:${Math.round(v/max*100)}%"></i></div><b>${money(v)}</b></div>`}).join('')||'<div class="empty-state">Добавьте сотрудников для построения диаграммы</div>';
  }
  function renderReports() {
    $('reportMonthLabel').textContent = monthName(reportMonth);
    const total = totals(reportMonth);
    $('rShifts').textContent = total.shifts; $('rHours').textContent = total.hours;
    $('rGross').textContent = money(total.gross); $('rDeduct').textContent = money(total.deduction); $('rNet').textContent = money(total.net);
    $('individualReportRows').innerHTML = state.people.map(person => {
      const item = personTotals(person, reportMonth);
      return `<tr><td><div class="employee-name">${avatar(person.name)}<span>${safe(person.name)}</span></div></td><td>${item.count}</td><td>${item.hours} ч</td><td>${money(item.gross)}</td><td class="negative">−${money(item.deduction)}</td><td class="negative">−${money(item.fine)}</td><td class="positive"><strong>${money(item.net)}</strong></td></tr>`;
    }).join('');
    $('reportEmpty').classList.toggle('hidden', state.people.length > 0);
    const max=Math.max(1,...state.people.map(p=>personTotals(p,reportMonth).count));$('attendanceBars').innerHTML=state.people.map(p=>{const v=personTotals(p,reportMonth).count;return `<div class="bar-col"><b>${v}</b><i style="height:${Math.max(4,Math.round(v/max*100))}%"></i><small>${safe(p.name.split(' ')[0])}</small></div>`}).join('')||'<div class="empty-state">Нет данных для графика</div>';
    const pct=total.gross?Math.round(total.net/total.gross*100):0;$('payDonutLabel').textContent=`${pct}%`;$('donutNet').textContent=money(total.net);$('donutDeduct').textContent=money(total.deduction+total.fine);$('payDonut').style.setProperty('--net-share',`${pct}%`);
  }

  function fillPersonSelect(id, allowAll=false) {
    const el=$(id); if(!el) return;
    const first=allowAll?'<option value="all">Вся команда</option>':'';
    el.innerHTML=first+state.people.map(person=>`<option value="${person.id}">${safe(person.name)}</option>`).join('');
    if(!state.people.length) el.innerHTML=allowAll?first:'<option value="">Сначала добавьте сотрудников</option>';
  }
  function renderRoster(){
    $('rosterMonth').textContent=monthName(rosterMonth);
    const year=rosterMonth.getFullYear(), month=rosterMonth.getMonth(), count=new Date(year,month+1,0).getDate();
    const dayNames=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
    let html='<div class="roster-corner">СОТРУДНИК</div>';
    for(let d=1;d<=count;d++){const dt=new Date(year,month,d);html+=`<div class="roster-date"><b>${d}</b><small>${dayNames[(dt.getDay()+6)%7]}</small></div>`;}
    for(let row=0;row<6;row++){
      const person=state.people[row];
      html+=`<div class="roster-name">${person?`${avatar(person.name)}<span>${safe(person.name)}<small>Сотрудник</small></span>`:`<span class="slot-avatar">${row+1}</span><span>—<small>Место свободно</small></span>`}</div>`;
      for(let d=1;d<=count;d++){
        const dt=new Date(year,month,d), start=new Date(2027,0,1), diff=Math.floor((dt-start)/86400000);
        let status=diff<0?'—':((diff+row)%3===2?'ВХД':'СМН');
        html+=`<div class="roster-cell ${status==='СМН'?'is-work':status==='ВХД'?'is-off':'is-before'}">${status}</div>`;
      }
    }
    $('rosterGrid').style.setProperty('--roster-days',count);
    $('rosterGrid').innerHTML=html;
  }
  function renderPenalties(){
    fillPersonSelect('penaltyPerson');
    const rows=[...state.penalties].sort((a,b)=>b.date.localeCompare(a.date));
    $('penaltyTotal').textContent=money(rows.reduce((s,x)=>s+Number(x.amount||0),0));
    $('penaltyList').innerHTML=rows.map(x=>`<div class="record-row"><div class="record-mark red">−</div><div class="record-main"><b>${safe(x.personName)}</b><span>${safe(x.reason)}</span><small>${safe(x.date)}</small></div><strong class="negative">−${money(x.amount)}</strong><button class="mini-delete" data-del-penalty="${x.id}" aria-label="Удалить запись">×</button></div>`).join('')||'<div class="empty-state">Штрафов пока нет.</div>';
    $('penaltyList').querySelectorAll('[data-del-penalty]').forEach(b=>b.onclick=()=>{if(!confirm('Удалить запись о штрафе?'))return;state.penalties=state.penalties.filter(x=>x.id!==b.dataset.delPenalty);save();renderPenalties();renderHistory();renderDashboardInsights();});
  }
  function renderIncidents(){
    fillPersonSelect('incidentPerson');
    const rows=[...state.incidents].sort((a,b)=>b.date.localeCompare(a.date));
    $('incidentList').innerHTML=rows.map(x=>`<div class="record-row"><div class="record-mark ${x.type==='Прогул'?'red':'amber'}">${x.type==='Прогул'?'!':'◷'}</div><div class="record-main"><b>${safe(x.personName)} · ${safe(x.type)}</b><span>${safe(x.details||'Без комментария')}</span><small>${safe(x.date)}</small></div><button class="mini-delete" data-del-incident="${x.id}" aria-label="Удалить запись">×</button></div>`).join('')||'<div class="empty-state">Опозданий и прогулов пока нет.</div>';
    $('incidentList').querySelectorAll('[data-del-incident]').forEach(b=>b.onclick=()=>{if(!confirm('Удалить отметку?'))return;state.incidents=state.incidents.filter(x=>x.id!==b.dataset.delIncident);save();renderIncidents();renderDashboardInsights();});
  }
  function renderHistory(){
    $('historyMonth').textContent=monthName(historyMonth);$('historyRows').innerHTML=state.people.map(person=>{const t=personTotals(person,historyMonth);const fine=t.fine;return `<tr><td>${safe(person.name)}</td><td>${money(t.gross)}</td><td class="negative">−${money(t.deduction)}</td><td class="negative">−${money(fine)}</td><td class="positive"><b>${money(t.net)}</b></td></tr>`;}).join('')||'<tr><td colspan="5" class="small-note">Добавьте сотрудников, чтобы появилась история начислений.</td></tr>';
  }
  function renderNotices(){
    fillPersonSelect('noticePerson',true);
    const names=new Map(state.people.map(p=>[p.id,p.name]));
    $('noticeList').innerHTML=[...state.notices].sort((a,b)=>b.created-b.created).map(x=>`<div class="record-row"><div class="record-mark blue">✦</div><div class="record-main"><b>${safe(x.title)}</b><span>${safe(x.text)}</span><small>${x.personId==='all'?'Вся команда':safe(names.get(x.personId)||x.personName)} · ${new Date(x.created).toLocaleString('ru-RU')}</small></div><button class="mini-delete" data-del-notice="${x.id}" aria-label="Удалить уведомление">×</button></div>`).join('')||'<div class="empty-state">Уведомлений пока нет.</div>';
    $('noticeList').querySelectorAll('[data-del-notice]').forEach(b=>b.onclick=()=>{state.notices=state.notices.filter(x=>x.id!==b.dataset.delNotice);save();renderNotices();renderDashboardInsights();});
  }
  function renderFeatures(){renderRoster();renderPenalties();renderIncidents();renderHistory();renderNotices();}

  function renderAll() { renderHome(); renderCalendar(); renderStaff(); renderPay(); renderReports(); renderFeatures(); }

  function showPage(pageId) {
    document.querySelectorAll('.page').forEach(page => page.classList.toggle('active', page.id === pageId));
    document.querySelectorAll('.nav-link').forEach(button => button.classList.toggle('active', button.dataset.page === pageId));
    const titles = {home:['ОБЗОР','👋 Добро пожаловать!'],calendarPage:['РАСПИСАНИЕ','Календарь смен'],schedulePage:['ГРАФИК','График 2/1'],staffPage:['КОМАНДА','Сотрудники'],payPage:['НАЧИСЛЕНИЯ','Зарплата'],penaltiesPage:['УДЕРЖАНИЯ','Штрафы'],incidentsPage:['ДИСЦИПЛИНА','Опоздания и прогулы'],historyPage:['ФИНАНСЫ','История зарплаты'],notificationsPage:['СВЯЗЬ','Уведомления'],reportsPage:['АНАЛИТИКА','Статистика сотрудников'],settingsPage:['ПАРАМЕТРЫ','Настройки']};
    $('topEyebrow').textContent = titles[pageId][0]; $('pageTitle').textContent = titles[pageId][1];
    history.replaceState(null, '', `#${pageId}`);
  }
  document.querySelectorAll('.nav-link').forEach(button => button.addEventListener('click', () => showPage(button.dataset.page)));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('mobile-nav-open');});
  document.querySelectorAll('[data-goto]').forEach(button => button.addEventListener('click', () => showPage(button.dataset.goto)));
  $('homeRosterPrev').onclick=()=>{rosterMonth=new Date(rosterMonth.getFullYear(),rosterMonth.getMonth()-1,1);renderHomeRoster();renderDashboardInsights();renderRoster();};
  $('homeRosterNext').onclick=()=>{rosterMonth=new Date(rosterMonth.getFullYear(),rosterMonth.getMonth()+1,1);renderHomeRoster();renderDashboardInsights();renderRoster();};
  $('rosterPrev').onclick=()=>{rosterMonth=new Date(rosterMonth.getFullYear(),rosterMonth.getMonth()-1,1);renderRoster();renderHomeRoster();renderDashboardInsights();};
  $('rosterNext').onclick=()=>{rosterMonth=new Date(rosterMonth.getFullYear(),rosterMonth.getMonth()+1,1);renderRoster();renderHomeRoster();renderDashboardInsights();};
  $('historyPrev').onclick=()=>{historyMonth=new Date(historyMonth.getFullYear(),historyMonth.getMonth()-1,1);renderHistory();};
  $('historyNext').onclick=()=>{historyMonth=new Date(historyMonth.getFullYear(),historyMonth.getMonth()+1,1);renderHistory();};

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
  $('payPrev').onclick=()=>changeMonth('pay',-1); $('payNext').onclick=()=>changeMonth('pay',1);
  $('reportPrev').onclick=()=>changeMonth('report',-1); $('reportNext').onclick=()=>changeMonth('report',1);

  $('addStaff').addEventListener('click', () => {
    if(state.people.length>=6){notify('В этой версии предусмотрено 6 мест для сотрудников');return;}
    const name=$('newName').value.trim(), rate=Number($('newRate').value);
    if(!name){notify('Введите имя сотрудника');$('newName').focus();return;}
    if(!Number.isFinite(rate)||rate<0){notify('Проверьте ставку за смену');return;}
    state.people.push({id:`p${Date.now()}${Math.random().toString(16).slice(2,6)}`,name,rate});
    $('newName').value=''; save(); renderAll(); notify('Сотрудник добавлен');
  });
  $('searchStaff').addEventListener('input', renderStaff);
  $('saveNotes').addEventListener('click',()=>{state.notes=$('adminNotes').value;save();$('notesStatus').textContent='Сохранено';notify('Заметка сохранена');});
  $('penaltyDate').value=dateKey(new Date()); $('incidentDate').value=dateKey(new Date());
  $('addPenalty').addEventListener('click',()=>{const id=$('penaltyPerson').value,person=state.people.find(p=>p.id===id),amount=Number($('penaltyAmount').value),reason=$('penaltyReason').value.trim(),date=$('penaltyDate').value;if(!person){notify('Сначала добавьте сотрудника');return;}if(!(amount>0)||!reason||!date){notify('Заполните сумму, дату и причину');return;}state.penalties.push({id:`f${Date.now()}`,personId:id,personName:person.name,amount,reason,date});save();$('penaltyAmount').value='';$('penaltyReason').value='';renderPenalties();renderHistory();renderDashboardInsights();notify('Штраф сохранён');});
  $('addIncident').addEventListener('click',()=>{const id=$('incidentPerson').value,person=state.people.find(p=>p.id===id),type=$('incidentType').value,date=$('incidentDate').value,details=$('incidentDetails').value.trim();if(!person){notify('Сначала добавьте сотрудника');return;}if(!date){notify('Укажите дату');return;}state.incidents.push({id:`i${Date.now()}`,personId:id,personName:person.name,type,date,details});save();$('incidentDetails').value='';renderIncidents();renderDashboardInsights();notify('Отметка сохранена');});
  $('addNotice').addEventListener('click',()=>{const personId=$('noticePerson').value,title=$('noticeTitle').value.trim(),textValue=$('noticeText').value.trim();if(!title||!textValue){notify('Заполните заголовок и текст');return;}const person=state.people.find(p=>p.id===personId);state.notices.push({id:`n${Date.now()}`,personId:personId||'all',personName:person?.name||'Вся команда',title,text:textValue,created:Date.now()});save();$('noticeTitle').value='';$('noticeText').value='';renderNotices();renderDashboardInsights();notify('Уведомление сохранено');});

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
    const lines=[['Сотрудник','Ставка','Смены','Часы','Начислено','Удержание 4%','Штрафы','К выплате'],...state.people.map(person=>{const item=personTotals(person,payMonth);return[person.name,person.rate,item.count,item.hours,item.gross,item.deduction,item.fine,item.net];})];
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
  const savedTheme=localStorage.getItem(THEME_KEY);setTheme(savedTheme||'dark');
  setupSidebar();
  $('todayLabel').textContent=new Date().toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
  const initialPage=location.hash.slice(1);
  $('ratePercent').value=state.settings.percent; $('shiftHours').value=state.settings.hours;
  renderAll();
  setupEmployeePreview();
  if(!demoEmployeeView && ['home','calendarPage','schedulePage','staffPage','payPage','penaltiesPage','incidentsPage','historyPage','notificationsPage','reportsPage','settingsPage'].includes(initialPage))showPage(initialPage);
})();
