const STORAGE_KEY = 'meu-carro-em-dia-v1';
const THEME_KEY = 'meu-carro-em-dia-theme';

const defaultState = {
  vehicle: { nickname: '', plate: '', brand: '', model: '', year: '', mileage: 0, photo: '' },
  maintenance: [],
  parts: []
};

let state = loadState();
let currentFilter = 'all';

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved ? { ...defaultState, ...saved, vehicle: { ...defaultState.vehicle, ...saved.vehicle } } : structuredClone(defaultState);
  } catch { return structuredClone(defaultState); }
}

function saveState(message = 'Alterações salvas') {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    renderAll();
    showToast(message);
  } catch {
    showToast('Não foi possível salvar. Tente uma foto menor.');
  }
}

const money = value => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const number = value => Number(value || 0).toLocaleString('pt-BR');
const safeText = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[char]));
const parseMoney = value => Number(String(value || '0').replace(/\./g, '').replace(',', '.')) || 0;

function localDate(value) {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(value, style = 'long') {
  const date = localDate(value);
  if (!date) return 'Sem data';
  return date.toLocaleDateString('pt-BR', style === 'short' ? { day: '2-digit', month: 'short' } : { day: '2-digit', month: 'long', year: 'numeric' });
}

function daysUntil(value) {
  const date = localDate(value);
  if (!date) return Infinity;
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.ceil((date - today) / 86400000);
}

function goTo(view) {
  document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === `view-${view}`));
  document.querySelectorAll('[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === view));
  const titles = { inicio: 'Olá! Vamos cuidar do seu carro?', manutencoes: 'Seu plano de cuidados', pecas: 'Sua lista de peças', garagem: 'Tudo sobre o seu carro' };
  document.getElementById('pageTitle').textContent = titles[view];
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => goTo(button.dataset.view)));
document.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', () => goTo(button.dataset.go)));
document.querySelectorAll('[data-open-modal]').forEach(button => button.addEventListener('click', () => {
  const modal = document.getElementById(button.dataset.openModal);
  if (modal.id === 'mileageModal') modal.querySelector('[name="mileage"]').value = state.vehicle.mileage || '';
  if (modal.id === 'maintenanceModal' && !modal.querySelector('[name="date"]').value) {
    const nextWeek = new Date(Date.now() + 7 * 86400000);
    modal.querySelector('[name="date"]').value = nextWeek.toISOString().slice(0, 10);
  }
  modal.showModal();
}));

document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
}));

document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => {
  button.closest('dialog').close();
}));

document.querySelectorAll('[data-submit]').forEach(button => button.addEventListener('click', () => {
  button.closest('form').requestSubmit();
}));

document.getElementById('maintenanceForm').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  state.maintenance.push({
    id: crypto.randomUUID(), title: data.get('title').trim(), date: data.get('date'),
    mileage: Number(data.get('mileage') || 0), category: data.get('category'),
    cost: parseMoney(data.get('cost')), notes: data.get('notes').trim(), done: false
  });
  event.currentTarget.closest('dialog').close();
  event.currentTarget.reset();
  saveState('Manutenção planejada');
});

document.getElementById('partForm').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  state.parts.push({
    id: crypto.randomUUID(), name: data.get('name').trim(), url: data.get('url').trim(),
    price: parseMoney(data.get('price')), store: data.get('store').trim(), notes: data.get('notes').trim()
  });
  event.currentTarget.closest('dialog').close();
  event.currentTarget.reset();
  saveState('Peça adicionada à lista');
});

document.getElementById('mileageForm').addEventListener('submit', event => {
  event.preventDefault();
  state.vehicle.mileage = Number(new FormData(event.currentTarget).get('mileage'));
  event.currentTarget.closest('dialog').close();
  saveState('Quilometragem atualizada');
});

document.getElementById('vehicleForm').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  ['nickname', 'plate', 'brand', 'model', 'year'].forEach(key => state.vehicle[key] = String(data.get(key) || '').trim());
  state.vehicle.plate = state.vehicle.plate.toUpperCase();
  state.vehicle.mileage = Number(data.get('mileage') || 0);
  saveState('Dados do carro salvos');
  const badge = document.getElementById('vehicleSaved'); badge.classList.add('show');
  setTimeout(() => badge.classList.remove('show'), 1800);
});

document.getElementById('photoInput').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) return showToast('Escolha uma foto de até 10 MB');
  try {
    state.vehicle.photo = await compressImage(file);
    saveState('Foto do carro adicionada');
  } catch { showToast('Não foi possível carregar essa foto'); }
  event.target.value = '';
});

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const image = new Image();
      image.onerror = reject;
      image.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', .78));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

document.getElementById('removePhoto').addEventListener('click', () => { state.vehicle.photo = ''; saveState('Foto removida'); });

document.querySelectorAll('.filter').forEach(button => button.addEventListener('click', () => {
  currentFilter = button.dataset.filter;
  document.querySelectorAll('.filter').forEach(item => item.classList.toggle('active', item === button));
  renderMaintenance();
}));

document.getElementById('maintenanceList').addEventListener('change', event => {
  if (!event.target.matches('[data-toggle-maintenance]')) return;
  const item = state.maintenance.find(entry => entry.id === event.target.dataset.toggleMaintenance);
  if (item) { item.done = event.target.checked; saveState(item.done ? 'Serviço concluído' : 'Serviço reaberto'); }
});

document.addEventListener('click', event => {
  const deleteMaintenance = event.target.closest('[data-delete-maintenance]');
  if (deleteMaintenance && confirm('Excluir esta manutenção?')) {
    state.maintenance = state.maintenance.filter(item => item.id !== deleteMaintenance.dataset.deleteMaintenance);
    saveState('Manutenção excluída');
  }
  const deletePart = event.target.closest('[data-delete-part]');
  if (deletePart && confirm('Excluir esta peça da lista?')) {
    state.parts = state.parts.filter(item => item.id !== deletePart.dataset.deletePart);
    saveState('Peça excluída');
  }
});

document.getElementById('themeButton').addEventListener('click', () => {
  const dark = document.body.classList.toggle('dark');
  localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  document.getElementById('themeButton').textContent = dark ? '☾' : '☼';
});

function renderAll() {
  const vehicle = state.vehicle;
  const carName = vehicle.nickname || [vehicle.brand, vehicle.model].filter(Boolean).join(' ') || 'Seu carro merece cuidado.';
  const meta = [vehicle.brand && vehicle.model ? `${vehicle.brand} ${vehicle.model}` : '', vehicle.year, vehicle.mileage ? `${number(vehicle.mileage)} km` : ''].filter(Boolean).join(' • ');
  document.getElementById('heroCarName').textContent = carName;
  document.getElementById('heroCarMeta').textContent = meta || 'Adicione os dados do seu veículo e acompanhe o que precisa ser feito.';
  document.getElementById('heroPlate').textContent = vehicle.plate || 'SEU CARRO';
  document.getElementById('currentMileage').textContent = number(vehicle.mileage);
  document.getElementById('mileageProgress').style.width = `${Math.min(100, Math.max(8, (vehicle.mileage % 10000) / 100))}%`;
  document.getElementById('mileageHint').textContent = vehicle.mileage ? `Próximo marco de revisão: ${number(Math.ceil((vehicle.mileage + 1) / 10000) * 10000)} km.` : 'Atualize a quilometragem para receber alertas mais precisos.';

  const photoEls = [document.getElementById('heroPhoto'), document.getElementById('garagePhoto')];
  photoEls.forEach(img => { img.src = vehicle.photo || ''; img.hidden = !vehicle.photo; });
  document.getElementById('heroPlaceholder').hidden = Boolean(vehicle.photo);
  document.getElementById('garagePlaceholder').hidden = Boolean(vehicle.photo);
  document.getElementById('removePhoto').hidden = !vehicle.photo;

  const form = document.getElementById('vehicleForm');
  Object.entries(vehicle).forEach(([key, value]) => { if (form.elements[key]) form.elements[key].value = value || ''; });

  const pending = state.maintenance.filter(item => !item.done).sort((a,b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const next = pending[0];
  document.getElementById('statNext').textContent = next ? formatDate(next.date, 'short') : 'Nenhuma';
  document.getElementById('statNextDetail').textContent = next ? next.title : 'Planeje o primeiro serviço';
  document.getElementById('statDone').textContent = state.maintenance.filter(item => item.done).length;
  document.getElementById('statParts').textContent = state.parts.length;
  document.getElementById('statPartsDetail').textContent = state.parts.length === 1 ? 'item para comprar' : 'itens para comprar';
  document.getElementById('heroStatus').innerHTML = pending.some(item => daysUntil(item.date) < 0) ? '<i style="background:#ff8a74"></i> Manutenção atrasada' : '<i></i> Tudo em dia';
  document.getElementById('partsTotal').textContent = money(state.parts.reduce((sum, item) => sum + Number(item.price || 0), 0));

  renderUpcoming(pending);
  renderMaintenance();
  renderParts();
}

function renderUpcoming(pending) {
  const list = document.getElementById('upcomingList');
  if (!pending.length) {
    list.innerHTML = '<div class="empty-state"><span>⌁</span><strong>Nenhuma manutenção planejada</strong><small>Adicione o próximo serviço para começar.</small></div>';
    return;
  }
  list.innerHTML = pending.slice(0, 3).map(item => {
    const date = localDate(item.date); const day = date ? String(date.getDate()).padStart(2, '0') : '--';
    const month = date ? date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase() : 'DATA';
    return `<div class="event-row"><div class="event-date"><strong>${day}</strong><span>${month}</span></div><div class="event-info"><strong>${safeText(item.title)}</strong><span>${item.mileage ? `${number(item.mileage)} km` : 'Sem quilometragem'}${item.cost ? ` • ${money(item.cost)}` : ''}</span></div><span class="category-tag">${safeText(item.category)}</span></div>`;
  }).join('');
}

function renderMaintenance() {
  const list = document.getElementById('maintenanceList');
  const filtered = state.maintenance
    .filter(item => currentFilter === 'all' || (currentFilter === 'done' ? item.done : !item.done))
    .sort((a,b) => Number(a.done) - Number(b.done) || (a.date || '9999').localeCompare(b.date || '9999'));
  if (!filtered.length) {
    list.innerHTML = '<div class="panel empty-state"><span>⌁</span><strong>Nada por aqui ainda</strong><small>Use “Nova manutenção” para criar seu planejamento.</small></div>';
    return;
  }
  list.innerHTML = filtered.map(item => `<article class="maintenance-item ${item.done ? 'done' : ''}">
    <input class="check-control" type="checkbox" aria-label="Marcar ${safeText(item.title)} como concluída" data-toggle-maintenance="${item.id}" ${item.done ? 'checked' : ''}>
    <div class="maintenance-main"><strong>${safeText(item.title)}</strong><div class="maintenance-meta"><span>${formatDate(item.date)}</span><span>${safeText(item.category)}</span>${item.mileage ? `<span>${number(item.mileage)} km</span>` : ''}${item.cost ? `<span>${money(item.cost)}</span>` : ''}${item.notes ? `<span>${safeText(item.notes)}</span>` : ''}</div></div>
    <div class="item-actions"><button class="mini-button" data-delete-maintenance="${item.id}" aria-label="Excluir manutenção" title="Excluir">×</button></div>
  </article>`).join('');
}

function renderParts() {
  const list = document.getElementById('partsList');
  if (!state.parts.length) {
    list.innerHTML = '<div class="panel empty-state" style="grid-column:1/-1"><span>◇</span><strong>Sua lista está vazia</strong><small>Salve o link de uma peça para comparar depois.</small></div>';
    return;
  }
  list.innerHTML = state.parts.map(item => `<article class="part-card">
    <span class="part-icon">◇</span><button class="mini-button" data-delete-part="${item.id}" aria-label="Excluir peça" title="Excluir">×</button>
    <h3>${safeText(item.name)}</h3><p>${safeText(item.store || 'Loja não informada')}</p>${item.notes ? `<p>${safeText(item.notes)}</p>` : ''}
    <strong>${item.price ? money(item.price) : 'Preço não informado'}</strong><a href="${safeText(item.url)}" target="_blank" rel="noopener noreferrer">Abrir link da peça</a>
  </article>`).join('');
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message; toast.classList.add('show');
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove('show'), 2200);
}

const today = new Date();
document.getElementById('todayLabel').textContent = today.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).toUpperCase();
if (localStorage.getItem(THEME_KEY) === 'dark') { document.body.classList.add('dark'); document.getElementById('themeButton').textContent = '☾'; }
renderAll();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
