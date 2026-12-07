// Música Livre Khaireluna
// Busca músicas livres no Internet Archive (archive.org) — API pública, sem chave.
// NÃO baixa do YouTube. Só música livre / domínio público.
const $ = (s) => document.querySelector(s);
const resultadosEl = $('#resultados');
const statusEl = $('#statusBusca');
const contadorEl = $('#contador');
const listaEl = $('#minhaLista');
const statusPendriveEl = $('#statusPendrive');
const pendriveStatusEl = $('#pendriveStatus');

let pendriveHandle = null;
let minhaLista = [];
try { minhaLista = JSON.parse(localStorage.getItem('khaireluna-musica-lista') || '[]'); } catch(e) { minhaLista = []; }

function salvarLista() {
  localStorage.setItem('khaireluna-musica-lista', JSON.stringify(minhaLista));
  renderLista();
}
function nomeArquivoSeguro(nome) {
  return (nome || 'musica').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) + '.mp3';
}
function renderLista() {
  if (!minhaLista.length) {
    listaEl.innerHTML = '<li class="vazio">Nenhuma música salva ainda. Use “Salvar na lista” em um resultado.</li>';
    return;
  }
  listaEl.innerHTML = '';
  minhaLista.forEach((m, i) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = m.titulo + (m.autor ? ' — ' + m.autor : '');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = 'Remover';
    btn.onclick = () => { minhaLista.splice(i, 1); salvarLista(); };
    li.append(span, btn);
    listaEl.appendChild(li);
  });
}

function cardMusica(m) {
  const div = document.createElement('article');
  div.className = 'card';
  const h = document.createElement('h3'); h.textContent = m.titulo;
  const p = document.createElement('p'); p.className = 'autor';
  p.textContent = [m.autor, m.ano].filter(Boolean).join(' • ') || 'Internet Archive';
  const audio = document.createElement('audio');
  audio.controls = true; audio.preload = 'none'; audio.src = m.url;
  const acoes = document.createElement('div'); acoes.className = 'acoes';
  const baixar = document.createElement('a');
  baixar.className = 'btn-baixar'; baixar.href = m.url; baixar.download = nomeArquivoSeguro(m.titulo);
  baixar.target = '_blank'; baixar.rel = 'noopener'; baixar.textContent = 'Baixar MP3';
  const listaBtn = document.createElement('button');
  listaBtn.type = 'button'; listaBtn.className = 'btn-lista'; listaBtn.textContent = 'Salvar na lista';
  listaBtn.onclick = () => {
    if (!minhaLista.some(x => x.url === m.url)) { minhaLista.push(m); salvarLista(); listaBtn.textContent = 'Na lista'; }
  };
  const pendriveBtn = document.createElement('button');
  pendriveBtn.type = 'button'; pendriveBtn.className = 'btn-pendrive'; pendriveBtn.textContent = 'Salvar no pendrive';
  pendriveBtn.onclick = () => salvarNoPendrive(m, pendriveBtn);
  acoes.append(baixar, listaBtn, pendriveBtn);
  div.append(h, p, audio, acoes);
  return div;
}

async function buscarArchive(termo) {
  statusEl.textContent = 'Buscando "' + termo + '" no Internet Archive...';
  resultadosEl.innerHTML = '';
  contadorEl.textContent = 'Buscando...';
  const q = 'mediatype:audio AND format:MP3 AND ' + termo;
  const url = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q) +
    '&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year&rows=20&page=1&output=json';
  const resp = await fetch(url);
  if (!resp.ok) throw new Error('Archive.org respondeu ' + resp.status);
  const data = await resp.json();
  const docs = (data.response && data.response.docs) || [];
  if (!docs.length) {
    statusEl.textContent = 'Nenhum resultado para "' + termo + '". Tente outra palavra, como jazz, piano ou lofi.';
    contadorEl.textContent = '0 músicas';
    resultadosEl.innerHTML = '<p class="vazio-card">Nada por aqui. Tente também no Pixabay Music ou no Free Music Archive, abaixo.</p>';
    return;
  }
  // Buscar o arquivo MP3 de cada item (em paralelo, com limite simples)
  const musicas = [];
  for (const doc of docs) {
    try {
      const meta = await (await fetch('https://archive.org/metadata/' + encodeURIComponent(doc.identifier))).json();
      const files = (meta.files || []).filter(f => /\.mp3$/i.test(f.name || '') && !/_(djvu|text|jp2)/i.test(f.name));
      if (!files.length) continue;
      // Prefere o menor MP3 usável, não um arquivo gigante de álbum inteiro se houver outro
      files.sort((a, b) => (a.size || 0) - (b.size || 0));
      const f = files[0];
      musicas.push({
        titulo: doc.title || doc.identifier,
        autor: doc.creator || '',
        ano: doc.year || '',
        url: 'https://archive.org/download/' + encodeURIComponent(doc.identifier) + '/' + encodeURIComponent(f.name),
        arquivo: f.name
      });
      if (musicas.length >= 12) break;
    } catch(e) { /* pula item sem metadados */ }
  }
  if (!musicas.length) {
    statusEl.textContent = 'Achei itens, mas sem MP3 direto para tocar/baixar. Tente outra busca.';
    contadorEl.textContent = '0 músicas';
    return;
  }
  musicas.forEach(m => resultadosEl.appendChild(cardMusica(m)));
  contadorEl.textContent = musicas.length + (musicas.length === 1 ? ' música' : ' músicas');
  statusEl.textContent = 'Resultados do Internet Archive para "' + termo + '". Ouça a prévia antes de baixar.';
}

async function salvarNoPendrive(m, botao) {
  if (!('showDirectoryPicker' in window)) {
    statusPendriveEl.textContent = 'Este navegador não permite escolher a pasta do pendrive direto. Baixe o MP3 e copie da pasta Downloads para o pendrive.';
    if (botao) botao.textContent = 'Use Baixar MP3';
    return;
  }
  try {
    if (!pendriveHandle) {
      pendriveHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      pendriveStatusEl.textContent = 'Pendrive: ' + (pendriveHandle.name || 'pasta escolhida');
      pendriveStatusEl.classList.add('ok');
      statusPendriveEl.textContent = 'Pasta do pendrive escolhida: ' + pendriveHandle.name + '. Agora dá para salvar direto lá.';
    }
    if (botao) botao.textContent = 'Baixando...';
    const resp = await fetch(m.url);
    if (!resp.ok) throw new Error('Falha ao baixar: ' + resp.status);
    const blob = await resp.blob();
    const handle = await pendriveHandle.getFileHandle(nomeArquivoSeguro(m.titulo), { create: true });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    if (botao) botao.textContent = 'Salvo no pendrive';
    statusPendriveEl.textContent = 'Salvo no pendrive: ' + nomeArquivoSeguro(m.titulo);
  } catch(e) {
    if (e && e.name === 'AbortError') return;
    console.error(e);
    statusPendriveEl.textContent = 'Não consegui salvar direto no pendrive (' + (e.message || e) + '). Baixe o MP3 e copie manualmente.';
    if (botao) botao.textContent = 'Salvar no pendrive';
  }
}

$('#formBusca').addEventListener('submit', (e) => {
  e.preventDefault();
  const termo = $('#campoBusca').value.trim();
  if (termo) buscarArchive(termo).catch(err => {
    console.error(err);
    statusEl.textContent = 'Não consegui buscar agora. Confira a internet e tente de novo.';
    contadorEl.textContent = '0 músicas';
  });
});
document.querySelectorAll('#atalhos button').forEach(b => {
  b.addEventListener('click', () => {
    $('#campoBusca').value = b.dataset.q;
    buscarArchive(b.dataset.q).catch(err => {
      console.error(err);
      statusEl.textContent = 'Não consegui buscar agora. Confira a internet e tente de novo.';
    });
  });
});
$('#btnEscolherPendrive').addEventListener('click', async () => {
  if (!('showDirectoryPicker' in window)) {
    statusPendriveEl.textContent = 'Este navegador não permite escolher a pasta do pendrive direto. No computador, use Chrome ou Edge. No celular, baixe e copie com o app Arquivos.';
    return;
  }
  try {
    pendriveHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    pendriveStatusEl.textContent = 'Pendrive: ' + (pendriveHandle.name || 'pasta escolhida');
    pendriveStatusEl.classList.add('ok');
    statusPendriveEl.textContent = 'Pasta do pendrive escolhida: ' + pendriveHandle.name + '. Agora use “Salvar no pendrive” em cada música, ou “Salvar minha lista no pendrive”.';
  } catch(e) { if (e && e.name !== 'AbortError') statusPendriveEl.textContent = 'Não consegui abrir a escolha de pasta: ' + (e.message || e); }
});
$('#btnExportarTudo').addEventListener('click', async () => {
  if (!minhaLista.length) { statusPendriveEl.textContent = 'Sua lista está vazia. Salve alguma música na lista primeiro.'; return; }
  if (!pendriveHandle) { statusPendriveEl.textContent = 'Escolha primeiro a pasta do pendrive com o botão ao lado.'; return; }
  let ok = 0;
  for (const m of minhaLista) {
    try { await salvarNoPendrive(m, null); ok++; } catch(e) { console.error(e); }
  }
  statusPendriveEl.textContent = 'Exportadas ' + ok + ' de ' + minhaLista.length + ' músicas da lista para o pendrive.';
});
$('#btnLimparLista').addEventListener('click', () => { minhaLista = []; salvarLista(); });

renderLista();
buscarArchive('lofi').catch(err => {
  console.error(err);
  statusEl.textContent = 'Não consegui carregar as sugestões agora. Digite uma busca e tente de novo.';
});
