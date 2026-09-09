// Dados no localStorage
const LS_FAM = 'nutrir_families';
const LS_ATT = 'nutrir_attendances';
const LOGIN_USER = 'admin';
const LOGIN_PASS = '1234';
const REGULAR_THRESHOLD = 2; // presenças no mês para considerar 'regular'

const storageApi = window.NutrirStorage;

function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,8); }

function parseLocalDate(value){
  if(!value) return null;
  const parts = value.toString().split('-').map(Number);
  if(parts.length !== 3 || parts.some(isNaN)) return null;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isNaN(date.getTime()) ? null : date;
}

function openReportInNewTab(html){
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if(!win){
    URL.revokeObjectURL(url);
    return null;
  }
  win.addEventListener('load', ()=>{
    try{ win.print(); } catch (err){ console.warn('Falha ao iniciar impressão automática:', err); }
  });
  setTimeout(()=> URL.revokeObjectURL(url), 15000);
  return win;
}

function loadFamilies(){
  const fromStorage = storageApi?.loadJson?.(LS_FAM, []);
  if (Array.isArray(fromStorage)) return fromStorage;
  return [];
}

function saveFamilies(f){
  const ok = storageApi?.saveJson?.(LS_FAM, f) !== false;
  if (!ok) {
    try { localStorage.setItem(LS_FAM, JSON.stringify(f)); } catch (error) { console.warn('Falha ao salvar famílias:', error); }
  }
  return ok;
}

function loadAtt(){
  const fromStorage = storageApi?.loadJson?.(LS_ATT, []);
  if (Array.isArray(fromStorage)) return fromStorage;
  return [];
}

function saveAtt(a){
  const ok = storageApi?.saveJson?.(LS_ATT, a) !== false;
  if (!ok) {
    try { localStorage.setItem(LS_ATT, JSON.stringify(a)); } catch (error) { console.warn('Falha ao salvar presenças:', error); }
  }
  return ok;
}

function ensureStoredData(){
  const existingFamilies = loadFamilies();
  const existingAtt = loadAtt();
  const logged = storageApi?.loadJson?.('nutrir_logged', 'false');

  if (existingFamilies.length || existingAtt.length || logged === 'true') {
    return;
  }

  try {
    const legacyFamilies = JSON.parse(localStorage.getItem(LS_FAM) || '[]');
    const legacyAtt = JSON.parse(localStorage.getItem(LS_ATT) || '[]');
    if (Array.isArray(legacyFamilies) && legacyFamilies.length) saveFamilies(legacyFamilies);
    if (Array.isArray(legacyAtt) && legacyAtt.length) saveAtt(legacyAtt);
  } catch (error) {
    console.warn('Falha ao restaurar dados legados:', error);
  }
}

function exportData(){
  const now = new Date();
  const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  
  const payload = {
    exportedAt: now.toISOString(),
    families: loadFamilies(),
    attendances: loadAtt()
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `nutrir-backup-${localDate}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showMessage('Backup exportado com sucesso.');
}

function importData(file){
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (Array.isArray(parsed.families)) saveFamilies(parsed.families);
      if (Array.isArray(parsed.attendances)) saveAtt(parsed.attendances);
      renderFamilies();
      renderAttendanceRecords();
      showMessage('Backup importado com sucesso.');
    } catch (error) {
      console.error('Erro ao importar backup:', error);
      showMessage('Arquivo de backup inválido.', 'error');
    }
  };
  reader.readAsText(file);
}

function logout(){
  try { localStorage.removeItem('nutrir_logged'); } catch (error) { console.warn('Falha ao limpar sessão:', error); }
  storageApi?.removeValue?.('nutrir_logged');
  showMessage('Sessão encerrada.');
  showScreen('screenLogin');
  if(document.getElementById('loginUser')) document.getElementById('loginUser').value = '';
  if(document.getElementById('loginPass')) document.getElementById('loginPass').value = '';
}

async function initializeAppStorage(){
  try {
    if (storageApi?.initializeDatabase) {
      await storageApi.initializeDatabase();
    }
  } catch (error) {
    console.warn('Falha ao inicializar o banco local:', error);
  }
}

function showMessage(text, type = 'success'){
  const status = document.getElementById('statusMessage');
  if(!status) return;
  status.textContent = text;
  status.className = `status ${type}`;
  status.style.display = 'block';
  clearTimeout(showMessage.timeoutId);
  showMessage.timeoutId = setTimeout(()=>{ status.style.display = 'none'; }, 5000);
}

function showScreen(screenId){
  document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('active', s.id===screenId));
  document.querySelectorAll('.nav button').forEach(btn=>btn.classList.toggle('active', btn.dataset.screen===screenId));
  const nav = document.querySelector('.nav');
  if(nav) nav.style.display = screenId === 'screenLogin' ? 'none' : 'flex';
}

function login(){
  const user = document.getElementById('loginUser')?.value.trim();
  const pass = document.getElementById('loginPass')?.value.trim();
  if(user === LOGIN_USER && pass === LOGIN_PASS){
    try { localStorage.setItem('nutrir_logged', 'true'); } catch (error) { console.warn('Falha ao salvar sessão:', error); }
    storageApi?.saveJson?.('nutrir_logged', 'true');
    showMessage('Login realizado com sucesso.');
    showScreen('screenCreateFamily');
    renderFamilies();
    const today = new Date().toISOString().slice(0,10);
    if(document.getElementById('attendanceDate')) document.getElementById('attendanceDate').value = today;
    if(document.getElementById('viewAttendanceDate')) document.getElementById('viewAttendanceDate').value = today;
  } else {
    showMessage('Usuário ou senha incorretos.', 'error');
  }
}

function isLogged(){
  const logged = storageApi?.loadJson?.('nutrir_logged', 'false');
  if (logged === 'true') return true;
  try {
    return localStorage.getItem('nutrir_logged') === 'true';
  } catch (error) {
    return false;
  }
}

function getFamilyCount(family){
  return 1 + ((family.members && family.members.length) ? family.members.length : 0);
}

function renderFamilies(){
  const families = loadFamilies();
  const container = document.getElementById('familiesDataList');
  const searchInput = document.getElementById('familySearch');
  if(!container) return;

  const query = (searchInput?.value||'').trim().toLowerCase();
  const filteredFamilies = families.filter(f=>{
    if(!query) return true;
    const haystack = [f.respName, f.respCpf, f.address, ...(f.members||[]).map(m=>`${m.name||''} ${m.cpf||''}`)].join(' ').toLowerCase();
    return haystack.includes(query);
  });

  if(!filteredFamilies.length){
    const emptyMessage = query ? `<p class="small">Nenhuma família encontrada para "${query}".</p>` : '<p class="small">Nenhuma família cadastrada.</p>';
    container.innerHTML = emptyMessage;
    return;
  }

  const sortFamilies = (list)=>[...list].sort((a,b)=>(a.respName||'').localeCompare(b.respName||'', 'pt-BR', {sensitivity:'base'}));
  const cityFamilies = sortFamilies(filteredFamilies.filter(f=>String(f.location||'').toLowerCase().includes('usina')===false));
  const usinaFamilies = sortFamilies(filteredFamilies.filter(f=>String(f.location||'').toLowerCase().includes('usina')));

  const renderSection = (title, list)=>{
    if(!list.length) return '';
    let html = `<h4>${title}</h4><table><tr><th>#</th><th>Responsável</th><th>Local</th><th>Endereço</th><th>Membros</th><th>Ações</th></tr>`;
    list.forEach((f,index)=>{
      const members = getFamilyCount(f);
      html += `<tr><td>${index + 1}</td><td>${f.respName || ''}<br><span class="small">CPF: ${f.respCpf||''} NIS:${f.respNis||''}<br>Tel: ${f.respPhone||''}</span></td><td>${f.location || 'Cidade'}</td><td>${f.address||''}</td><td>${members}</td><td><button onclick="editFamily('${f.id}')">Editar</button> <button class='danger' onclick="deleteFamily('${f.id}')">Excluir</button></td></tr>`;
    });
    html += '</table>';
    return html;
  };

  const sections = [renderSection('Cidade', cityFamilies), renderSection('Usina Peixe', usinaFamilies)].filter(Boolean).join('');
  container.innerHTML = sections || '<p class="small">Nenhuma família cadastrada.</p>';
}

function getFamilyPeople(family){
  const people = [];
  people.push({id: family.id, name: family.respName, cpf: family.respCpf, nis: family.respNis, relation: 'Responsável'});
  (family.members||[]).forEach(m => people.push({...m, relation: m.relation || 'Membro'}));
  return people;
}

function sortByName(list){
  return [...list].sort((a, b) => (a.respName || a.name || '').localeCompare(b.respName || b.name || '', 'pt-BR', {sensitivity: 'base'}));
}

function getMemberInfo(memberId){
  const families = loadFamilies();
  for(const family of families){
    if(family.id === memberId) {
      return { member: { id: family.id, name: family.respName, cpf: family.respCpf, nis: family.respNis, relation: 'Responsável' }, family };
    }
    const member = (family.members || []).find(m => m.id === memberId);
    if(member) return { member, family };
  }
  return null;
}

function normalizeLocation(location){
  const value = (location||'').toString().trim().toLowerCase();
  return value.includes('usina') ? 'Usina Peixe' : 'Cidade';
}

function isSaturday(date){
  const d = new Date(date);
  return !Number.isNaN(d.getTime()) && d.getDay() === 6;
}

function getSaturdayLocation(date){
  const d = new Date(date);
  if(!isSaturday(d)) return '';
  const reference = nextSaturdayFrom(new Date());
  const diffDays = Math.round((d - reference) / (1000 * 60 * 60 * 24));
  const weeks = Math.round(diffDays / 7);
  return Math.abs(weeks) % 2 === 0 ? 'Cidade' : 'Usina Peixe';
}

function syncAttendanceLocation(date){
  const locationSelect = document.getElementById('attendanceLocation');
  if(!locationSelect || !date) return;
  const d = new Date(date);
  if(isSaturday(d)){
    locationSelect.value = getSaturdayLocation(d);
  }
}

function getAttendanceByLocation(records){
  const grouped = {Cidade:[], 'Usina Peixe':[]};
  records.forEach(record=>{
    const location = normalizeLocation(record.location);
    if (grouped[location]) {
      grouped[location].push(record);
    }
  });
  return grouped;
}

function addAttendanceRecord(date, location, memberId){
  const info = getMemberInfo(memberId);
  if(!info?.family) return;
  const att = loadAtt();
  const exists = att.some(a => a.memberId === memberId && a.date === date && normalizeLocation(a.location) === normalizeLocation(location));
  if(exists) return;
  att.push({id: uid(), familyId: info.family.id, memberId, date, location});
  saveAtt(att);
  renderAttendanceRecords();
  if(document.getElementById('viewAttendanceDate')?.value === date) renderAttendanceByDate(date);
  showMessage('Presença salva automaticamente.');
}

function removeAttendanceRecord(date, location, memberId){
  const att = loadAtt().filter(a => !(a.memberId === memberId && a.date === date && normalizeLocation(a.location) === normalizeLocation(location)));
  saveAtt(att);
  renderAttendanceRecords();
  if(document.getElementById('viewAttendanceDate')?.value === date) renderAttendanceByDate(date);
  showMessage('Presença removida automaticamente.');
}

function renderAttendanceRecords(){
  const att = loadAtt();
  const container = document.getElementById('attendanceRecordList');
  if(!container) return;
  const grouped = getAttendanceByLocation(att);
  const locations = ['Cidade', 'Usina Peixe'];
  const hasRecords = locations.some(location => grouped[location].length);
  if(!hasRecords){ container.innerHTML = '<p class="small">Nenhuma presença registrada ainda.</p>'; return; }
  
  let html = '<h3>Presenças registradas</h3>';
  locations.forEach(location=>{
    const locationRecords = grouped[location].slice(-20).reverse();
    if(!locationRecords.length) return;
    html += `<h4>${location}</h4><table><tr><th>Data</th><th>Local</th><th>Nome Responsável</th><th>CPF</th></tr>`;
    locationRecords.forEach(record=>{
      const info = getMemberInfo(record.memberId);
      const name = info?.family?.respName || info?.member?.name || 'Desconhecido';
      const cpf = info?.family?.respCpf || info?.member?.cpf || '';
      html += `<tr><td>${record.date}</td><td>${record.location}</td><td>${name}</td><td>${cpf}</td></tr>`;
    });
    html += '</table>';
  });
  container.innerHTML = html;
}

function createFamily(){
  const respName = document.getElementById('respName')?.value.trim();
  if(!respName){ showMessage('Informe o nome do responsável.', 'error'); return; }
  
  const locationSelect = document.getElementById('respLocation')?.value || 'Cidade';

  const f = {
    id: uid(),
    respName,
    respCpf: document.getElementById('respCpf')?.value.trim() || '',
    respNis: document.getElementById('respNis')?.value.trim() || '',
    respPhone: document.getElementById('respPhone')?.value.trim() || '',
    address: document.getElementById('respAddress')?.value.trim() || '',
    location: locationSelect,
    members: []
  };

  const membersInput = document.getElementById('membersInput')?.value.trim();
  if(membersInput){
    const members = membersInput.split('\n').map(line=>line.trim()).filter(Boolean);
    f.members = members.map(line=>{
      const parts = line.split('|').map(part=>part.trim());
      return {
        id: uid(),
        name: parts[0] || '',
        cpf: parts[1] || '',
        nis: parts[2] || '',
        phone: parts[3] || '',
        relation: parts[4] || ''
      };
    });
  }
  
  const families = loadFamilies(); 
  families.push(f); 
  saveFamilies(families);
  
  if(document.getElementById('respName')) document.getElementById('respName').value = '';
  if(document.getElementById('respCpf')) document.getElementById('respCpf').value = '';
  if(document.getElementById('respNis')) document.getElementById('respNis').value = '';
  if(document.getElementById('respPhone')) document.getElementById('respPhone').value = '';
  if(document.getElementById('respAddress')) document.getElementById('respAddress').value = '';
  if(document.getElementById('membersInput')) document.getElementById('membersInput').value = '';
  
  renderFamilies();
  showMessage('Família cadastrada com sucesso.');
}

function editFamily(id){
  const families = loadFamilies(); 
  const f = families.find(x => x.id === id); 
  if(!f) return;
  
  const newName = prompt('Nome do responsável:', f.respName); 
  if(newName === null) return; 
  f.respName = newName.trim();
  
  f.respCpf = prompt('CPF:', f.respCpf) || ''; 
  f.respNis = prompt('NIS:', f.respNis) || ''; 
  f.respPhone = prompt('Telefone:', f.respPhone) || ''; 
  f.address = prompt('Endereço:', f.address) || '';
  
  const locInput = prompt('Localidade (Cidade ou Usina Peixe):', f.location || 'Cidade');
  if (locInput !== null) {
    f.location = normalizeLocation(locInput);
  }

  if(confirm('Deseja editar membros da família?')){
    const defaultText = f.members.map(m=>`${m.name}|${m.cpf||''}|${m.nis||''}|${m.phone||''}|${m.relation||''}`).join('\n');
    const membersText = prompt('Informe membros no formato: nome|cpf|nis|telefone|parentesco separados por linha', defaultText);
    if(membersText !== null){
      const rows = membersText.split('\n').map(r=>r.trim()).filter(Boolean);
      f.members = rows.map(r=>{
        const p = r.split('|').map(x=>x.trim()); 
        return {id: uid(), name: p[0]||'', cpf: p[1]||'', nis: p[2]||'', phone: p[3]||'', relation: p[4]||''};
      });
    }
  }
  
  saveFamilies(families); 
  renderFamilies();
  showMessage('Família atualizada com sucesso.');
}

function deleteFamily(id){
  if(!confirm('Confirmar exclusão da família?')) return;
  const families = loadFamilies().filter(f => f.id !== id);
  saveFamilies(families);
  renderFamilies();
  showMessage('Família excluída com sucesso.');
}

// 📌 TELA DE CHAMADA: RESPONSÁVEL, CPF, QUANTIDADE DE MEMBROS E CHECKBOX
document.getElementById('loadAttendanceBtn')?.addEventListener('click', ()=>{
  const date = document.getElementById('attendanceDate').value;
  if(!date){ alert('Escolha uma data'); return; }
  const location = document.getElementById('attendanceLocation').value;
  const families = loadFamilies();
  const area = document.getElementById('attendanceArea');
  if(!area) return;

  const filteredFamilies = sortByName(families.filter(f => normalizeLocation(f.location) === normalizeLocation(location)));

  if(!filteredFamilies.length){
    area.innerHTML = '<p class="small">Nenhuma família cadastrada para esta localidade.</p>';
    showMessage('Não há famílias para esta localidade.', 'error');
    return;
  }

  const existingAtt = loadAtt().filter(a => a.date === date && normalizeLocation(a.location) === normalizeLocation(location));
  const existingIds = new Set(existingAtt.map(a => a.memberId));

  let html = '<div class="small">Marque para salvar a presença do Responsável.</div><table><tr><th>Responsável</th><th>CPF</th><th>Dependentes</th><th>Presente</th></tr>';
  
  filteredFamilies.forEach(f => {
    const checked = existingIds.has(f.id) ? 'checked' : '';
    const qtdMembros = f.members ? f.members.length : 0;
    html += `<tr><td>${f.respName || 'Família sem nome'}</td><td>${f.respCpf || 'N/A'}</td><td>${qtdMembros}</td><td><input type="checkbox" data-member-id="${f.id}" ${checked}></td></tr>`;
  });

  html += '</table>';
  area.innerHTML = html;
  showMessage('Lista carregada. Marque as presenças.');

  area.querySelectorAll('input[type="checkbox"][data-member-id]').forEach(input => {
    input.addEventListener('change', e => {
      const memberId = e.target.dataset.memberId;
      if(e.target.checked){
        addAttendanceRecord(date, location, memberId);
      } else {
        removeAttendanceRecord(date, location, memberId);
      }
    });
  });
});

document.getElementById('viewAttendanceBtn')?.addEventListener('click', ()=>{
  const date = document.getElementById('viewAttendanceDate').value;
  if(!date){ showMessage('Escolha uma data para ver as presenças.', 'error'); return; }
  renderAttendanceByDate(date);
});

const printAttendanceBtn = document.getElementById('printAttendanceBtn');
if(printAttendanceBtn){
  printAttendanceBtn.addEventListener('click', printAttendanceList);
}

function renderAttendanceByDate(date){
  const records = loadAtt().filter(a => a.date === date);
  const container = document.getElementById('attendanceDateList');
  if(!container) return;
  const grouped = getAttendanceByLocation(records);
  const locations = ['Cidade', 'Usina Peixe'];

  if(!locations.some(location => grouped[location].length)){
    container.innerHTML = '<p class="small">Nenhuma presença encontrada para essa data.</p>';
    return;
  }

  let html = `<h3>Presenças em ${date}</h3>`;
  locations.forEach(location => {
    const locationRecords = [...grouped[location]].sort((a, b) => {
      const nameA = getMemberInfo(a.memberId)?.family?.respName || getMemberInfo(a.memberId)?.member?.name || '';
      const nameB = getMemberInfo(b.memberId)?.family?.respName || getMemberInfo(b.memberId)?.member?.name || '';
      return nameA.localeCompare(nameB, 'pt-BR', {sensitivity: 'base'});
    });
    if(!locationRecords.length) return;
    html += `<h4>${location}</h4><table><tr><th>Responsável</th><th>CPF</th><th>Dependentes</th><th>Local</th></tr>`;
    
    locationRecords.forEach(record => {
      const info = getMemberInfo(record.memberId);
      const name = info?.family?.respName || info?.member?.name || 'Desconhecido';
      const cpf = info?.family?.respCpf || info?.member?.cpf || 'N/A';
      const qtdMembros = info?.family?.members ? info.family.members.length : 0;
      html += `<tr><td>${name}</td><td>${cpf}</td><td>${qtdMembros}</td><td>${record.location}</td></tr>`;
    });
    
    html += '</table>';
  });
  container.innerHTML = html;
}

// 📌 IMPRESSÃO DA LISTA DE PRESENÇA COM QTD DE DEPENDENTES
function buildAttendancePrintableHtml(date, location){
  if(!date) return null;

  const families = sortByName(loadFamilies().filter(f => normalizeLocation(f.location) === normalizeLocation(location)));
  if(!families.length) return null;

  const rows = [];
  families.forEach(family => {
    const qtdMembros = family.members ? family.members.length : 0;
    rows.push(`<tr><td>${family.respName || 'Sem nome'}</td><td>${family.respCpf || 'N/A'}</td><td>${qtdMembros}</td><td><span style="display:inline-block;width:34px;border:1px solid #888;padding:2px;text-align:center">&nbsp;</span></td></tr>`);
  });

  const logoUrl = new URL('LOGO PROJETO NUTRIR COM AMOR_page-0001.jpg.jpeg', window.location.href).toString();
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8" /><title>Lista de Presença ${date}</title><style>
    body{font-family:Arial,sans-serif;padding:24px;color:#222;background:#fff}
    .sheet{max-width:900px;margin:0 auto;border:2px solid #b88c45;padding:28px;background:#fffdf8}
    h1{margin:0 0 12px;color:#2c3e50;text-align:center;font-size:26px}
    .header{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;border-bottom:2px solid #d8b37a;padding-bottom:12px}
    .brand{display:flex;align-items:center;gap:14px}
    .brand img{width:74px;height:74px;object-fit:cover;border-radius:8px}
    .small{font-size:12px;color:#666;margin:2px 0}
    .meta{font-weight:600;color:#3f2a1d}
    table{width:100%;border-collapse:collapse;margin:12px 0 20px}
    th,td{border:1px solid #bfae8b;padding:7px;text-align:left}
    th{background:#efe4cd;color:#453020;font-size:12px}
    td{font-size:12px}
    @media print{body{background:#fff}.sheet{border:none;max-width:none;padding:0}.no-print{display:none}}
  </style></head><body><div class="sheet"><div class="header"><div class="brand"><img src="${logoUrl}" alt="Logo" /><div><h1>Lista de Presença</h1><p class="small meta">Projeto Nutrir com Amor</p><p class="small">Data: ${date}</p><p class="small">Local: ${location}</p></div></div></div><table><thead><tr><th>Responsável</th><th>CPF</th><th>Dependentes</th><th>Presente</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></body></html>`;
}

function printAttendanceList(){
  const date = document.getElementById('attendanceDate')?.value || document.getElementById('viewAttendanceDate')?.value;
  const location = document.getElementById('attendanceLocation')?.value || 'Cidade';
  if(!date){
    showMessage('Escolha uma data para imprimir a lista.', 'error');
    return;
  }

  const html = buildAttendancePrintableHtml(date, location);
  if(!html){
    showMessage('Não há famílias cadastradas nesta localidade para gerar a lista.', 'error');
    return;
  }

  const reportWindow = openReportInNewTab(html);
  if(!reportWindow){
    showMessage('O seu navegador bloqueou a janela de impressão. Permita pop-ups no navegador.', 'error');
    return;
  }

  showMessage('Lista de presença preparada para impressão.');
}

// 📌 GERAÇÃO E IMPRESSÃO DO RELATÓRIO MENSAL (PDF)
function generateMonthlyReport(){
  const monthValue = document.getElementById('reportMonth')?.value;
  const yearValue = document.getElementById('reportYear')?.value;
  
  if(!monthValue || !yearValue){
    showMessage('Escolha mês e ano para gerar o relatório.', 'error'); 
    return;
  }

  const year = Number(yearValue);
  const month = Number(monthValue);
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59);

  const att = loadAtt(); 
  const families = loadFamilies();

  const monthAtt = att.filter(a => {
    const d = parseLocalDate(a.date);
    return d && d >= start && d <= end;
  });

  if(monthAtt.length === 0){
    const reportPreview = document.getElementById('reportPreview');
    if(reportPreview){
      reportPreview.innerHTML = '<p class="small" style="color:red">Nenhuma presença registrada para o mês selecionado.</p>';
    }
    showMessage('Nenhuma presença encontrada para este mês.', 'error');
    return;
  }

  const familiesMap = {};
  let totalPessoasCadastradas = 0;

  families.forEach(f => {
    const totalMembrosFamilia = getFamilyCount(f);
    totalPessoasCadastradas += totalMembrosFamilia;

    familiesMap[f.id] = {
      family: f,
      stats: {
        Cidade: { attCount: 0, dates: [] },
        'Usina Peixe': { attCount: 0, dates: [] }
      }
    };
  });

  const attendedFamilies = new Set();
  const uniqueByLocation = { Cidade: new Set(), 'Usina Peixe': new Set() };

  monthAtt.forEach(a => {
    const info = getMemberInfo(a.memberId);
    const familyId = info?.family?.id || a.familyId || a.memberId;
    const entry = familiesMap[familyId];

    if(entry) {
      const location = normalizeLocation(a.location);
      entry.stats[location].attCount++;
      if(!entry.stats[location].dates.includes(a.date)){
        entry.stats[location].dates.push(a.date);
      }
      uniqueByLocation[location].add(familyId);
      attendedFamilies.add(familyId);
    }
  });

  const totalFamilies = families.length;
  const attendedCount = attendedFamilies.size;
  const absentList = Object.values(familiesMap).filter(x => !attendedFamilies.has(x.family.id));

  const reportSections = ['Cidade', 'Usina Peixe'].map(location => {
    const rows = [['Responsável', 'CPF', 'Endereço', 'Qtd. Membros', 'Presenças no Mês', 'Regular', 'Datas']];
    
    Object.values(familiesMap).forEach(x => {
      const stat = x.stats[location];
      if(!stat || !stat.attCount) return;
      
      rows.push([
        x.family.respName || 'Sem Nome',
        x.family.respCpf || 'N/A',
        x.family.address || 'N/A',
        getFamilyCount(x.family),
        stat.attCount,
        (stat.attCount >= REGULAR_THRESHOLD ? 'SIM' : 'NÃO'),
        stat.dates.join('; ')
      ]);
    });
    return { location, rows };
  }).filter(section => section.rows.length > 1);

  const reportHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Relatório de Presenças - ${String(month).padStart(2,'0')}/${year}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 24px; color: #222; }
    h1, h2 { color: #2c3e50; margin-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0 20px; }
    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
    th { background: #f2f2f2; font-weight: bold; }
    .subtitle { color: #666; margin-bottom: 12px; font-size: 14px; }
    .summary { margin: 16px 0; padding: 12px; background: #f7f7f7; border: 1px solid #ddd; border-radius: 6px; }
    .summary p { margin: 4px 0; font-size: 13px; }
    .page-break { page-break-after: always; }
  </style>
</head>
<body>
  <h1>Relatório Mensal de Frequência</h1>
  <p class="subtitle">Projeto Nutrir com Amor — Período: ${String(month).padStart(2,'0')}/${year}</p>
  
  <div class="summary">
    <p><strong>Total de famílias cadastradas:</strong> ${totalFamilies}</p>
    <p><strong>Total de pessoas no cadastro (com dependentes):</strong> ${totalPessoasCadastradas}</p>
    <p><strong>Famílias atendidas no mês:</strong> ${attendedCount}</p>
    <p><strong>Famílias ausentes no mês:</strong> ${absentList.length}</p>
    <p><strong>Total de presenças registradas:</strong> ${monthAtt.length}</p>
    <p><strong>Atendimentos por Local:</strong> Cidade (${uniqueByLocation.Cidade.size} famílias) | Usina Peixe (${uniqueByLocation['Usina Peixe'].size} famílias)</p>
  </div>

  ${reportSections.map((section, index) => `
    <div class="${index < reportSections.length - 1 ? 'page-break' : ''}">
      <h2>Localidade: ${section.location}</h2>
      <table>
        ${section.rows.map((row, rowIndex) => `
          <tr>
            ${row.map(cell => `<${rowIndex === 0 ? 'th' : 'td'}>${cell}</${rowIndex === 0 ? 'th' : 'td'}>`).join('')}
          </tr>
        `).join('')}
      </table>
    </div>
  `).join('')}

  ${absentList.length ? `
    <div style="margin-top:20px;">
      <h2>Famílias sem Registro de Presença no Mês</h2>
      <table>
        <thead>
          <tr>
            <th>Responsável</th>
            <th>CPF</th>
            <th>Endereço</th>
            <th>Localidade</th>
            <th>Total de Membros</th>
          </tr>
        </thead>
        <tbody>
          ${absentList.map(x => `
            <tr>
              <td>${x.family.respName || 'Sem Nome'}</td>
              <td>${x.family.respCpf || 'N/A'}</td>
              <td>${x.family.address || 'N/A'}</td>
              <td>${x.family.location || 'Cidade'}</td>
              <td>${getFamilyCount(x.family)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  ` : '<div><h2>Todas as famílias cadastradas tiveram registro no mês.</h2></div>'}
</body>
</html>`;

  try {
    const reportPreview = document.getElementById('reportPreview');
    if(reportPreview){
      reportPreview.innerHTML = `
        <div class="summary">
          <p><strong>Relatório gerado com sucesso!</strong></p>
          <p>Famílias Atendidas: ${attendedCount} | Ausentes: ${absentList.length}</p>
        </div>
      `;
    }

    const reportWindow = openReportInNewTab(reportHtml);
    if(!reportWindow){
      showMessage('O seu navegador bloqueou a janela de impressão. Permita pop-ups no navegador.', 'error');
      return;
    }
    showMessage('Relatório preparado e enviado para impressão.');
  } catch (error) {
    console.error('Erro ao gerar relatório:', error);
    showMessage('Erro ao preparar o relatório.', 'error');
  }
}

function populateReportDateSelectors(){
  const monthSelect = document.getElementById('reportMonth');
  const yearSelect = document.getElementById('reportYear');
  if(!monthSelect || !yearSelect) return;
  const months = ['01','02','03','04','05','06','07','08','09','10','11','12'];
  monthSelect.innerHTML = months.map((m,i)=>`<option value="${i+1}">${m}</option>`).join('');
  const currentYear = new Date().getFullYear();
  const years = [];
  for(let y = currentYear - 2; y <= currentYear + 1; y++){ years.push(`<option value="${y}">${y}</option>`); }
  yearSelect.innerHTML = years.join('');
  yearSelect.value = currentYear;
  monthSelect.value = new Date().getMonth() + 1;
}

function nextSaturdayFrom(date){ const d = new Date(date); const diff = (6 - d.getDay() + 7) % 7; d.setDate(d.getDate() + diff); return d; }

// Inicialização da aplicação
(function init(){
  ensureStoredData();

  if(storageApi?.requestPersistentStorage){
    storageApi.requestPersistentStorage();
  }

  initializeAppStorage().then(()=>{
    if(isLogged()){
      showScreen('screenCreateFamily');
      renderFamilies();
      renderAttendanceRecords();
    } else {
      showScreen('screenLogin');
    }
  });

  document.querySelectorAll('.nav button').forEach(btn=>btn.addEventListener('click', ()=> {
    showScreen(btn.dataset.screen);
    if(btn.dataset.screen === 'screenAttendance') renderAttendanceRecords();
  }));

  document.getElementById('createFamilyBtn')?.addEventListener('click', createFamily);
  document.getElementById('loginBtn')?.addEventListener('click', login);
  
  // Evento do Relatório Mensal
  document.getElementById('genReportBtn')?.addEventListener('click', generateMonthlyReport);

  const exportDataBtn = document.getElementById('exportDataBtn');
  if (exportDataBtn) exportDataBtn.addEventListener('click', exportData);

  const importDataBtn = document.getElementById('importDataBtn');
  const importFileInput = document.getElementById('importFileInput');
  if (importDataBtn && importFileInput) {
    importDataBtn.addEventListener('click', () => importFileInput.click());
    importFileInput.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) {
        importData(file);
        event.target.value = '';
      }
    });
  }

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);

  const togglePassBtn = document.getElementById('togglePassBtn');
  if(togglePassBtn){
    togglePassBtn.addEventListener('click', ()=>{
      const passInput = document.getElementById('loginPass');
      if(!passInput) return;
      if(passInput.type === 'password'){
        passInput.type = 'text';
        togglePassBtn.textContent = 'Ocultar';
      } else {
        passInput.type = 'password';
        togglePassBtn.textContent = 'Ver';
      }
    });
  }

  const familySearch = document.getElementById('familySearch');
  if(familySearch) familySearch.addEventListener('input', renderFamilies);

  populateReportDateSelectors();

  const today = new Date();
  const dateStr = today.toISOString().slice(0,10);
  if(document.getElementById('attendanceDate')) document.getElementById('attendanceDate').value = dateStr;
  syncAttendanceLocation(dateStr);
  if(document.getElementById('viewAttendanceDate')) document.getElementById('viewAttendanceDate').value = dateStr;

  const attendanceDateInput = document.getElementById('attendanceDate');
  if(attendanceDateInput){
    attendanceDateInput.addEventListener('change', ()=> syncAttendanceLocation(attendanceDateInput.value));
  }
})();