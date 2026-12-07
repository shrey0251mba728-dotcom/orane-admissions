import { courses, stages, finalStages } from './catalog.js';

const byId = id => document.getElementById(id);
const editor = byId('editor');
const form = byId('enquiry-form');
const search = byId('search');
const filter = byId('filter');
let records = [];
let editingId;
let busy = false;

for (const course of courses) form.elements.course.add(new Option(course));
for (const stage of stages) {
  form.elements.stage.add(new Option(stage));
  filter.add(new Option(stage));
}

async function request(method = 'GET', id, data) {
  const url = '/api/enquiries' + (id ? '?id=' + encodeURIComponent(id) : '');
  const response = await fetch(url, {
    method,
    headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result;
}

function render() {
  const local = new Date();
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
  const today = local.toISOString().slice(0, 10);
  byId('total').textContent = records.length;
  byId('new').textContent = records.filter(r => r.stage === 'New').length;
  byId('due').textContent = records.filter(r => r.followup && r.followup <= today &&
    !finalStages.has(r.stage)).length;
  byId('admitted').textContent = records.filter(r => r.stage === 'Admitted').length;
  const term = search.value.trim().toLowerCase();
  const matches = records.filter(record =>
    (!filter.value || record.stage === filter.value) &&
    (record.name + ' ' + record.course).toLowerCase().includes(term)
  );
  const rows = matches.map(record => {
    const row = document.createElement('tr');
    row.insertCell().textContent = record.name;
    row.insertCell().textContent = record.course;
    const status = document.createElement('span');
    status.className = 'pill';
    status.dataset.stage = record.stage;
    status.textContent = record.stage;
    row.insertCell().append(status);
    row.insertCell().textContent = record.followup || '—';
    const edit = document.createElement('button');
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', 'Edit ' + record.name);
    edit.addEventListener('click', () => openEditor(record));
    row.insertCell().append(edit);
    return row;
  });
  byId('rows').replaceChildren(...rows);
  byId('message').textContent = matches.length ? '' :
    records.length ? 'No enquiries match these filters.' : 'No enquiries yet. Add one to begin.';
}

function openEditor(record) {
  editingId = record?.id;
  form.reset();
  byId('editor-title').textContent = record ? 'Edit enquiry' : 'New enquiry';
  byId('remove').hidden = !record;
  byId('error').textContent = '';
  if (record) {
    for (const field of ['name', 'course', 'stage', 'followup', 'notes']) {
      form.elements[field].value = record[field];
    }
  }
  editor.showModal();
}

async function save(method, data) {
  if (busy) return;
  busy = true;
  for (const button of form.querySelectorAll('button')) button.disabled = true;
  byId('error').textContent = '';
  try {
    const result = await request(method, editingId, data);
    if (method === 'DELETE') records = records.filter(record => record.id !== editingId);
    if (method === 'PUT') records = records.map(record =>
      record.id === editingId ? { ...record, ...data } : record
    );
    if (method === 'POST') records.unshift({ ...data, id: result.id });
    editor.close();
    render();
  } catch (error) {
    byId('error').textContent = error.message;
  } finally {
    busy = false;
    for (const button of form.querySelectorAll('button')) button.disabled = false;
  }
}
byId('add').addEventListener('click', () => openEditor());
byId('cancel').addEventListener('click', () => editor.close());
editor.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
byId('remove').addEventListener('click', () => {
  if (window.confirm('Delete this enquiry?')) save('DELETE');
});
form.addEventListener('submit', event => {
  event.preventDefault();
  save(editingId ? 'PUT' : 'POST', Object.fromEntries(new FormData(form)));
});
byId('add').disabled = true;
try {
  records = await request();
  byId('add').disabled = false;
  search.addEventListener('input', render);
  filter.addEventListener('change', render);
  render();
} catch (error) {
  byId('message').textContent = error.message;
}
