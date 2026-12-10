import { fontes } from './fontes.mjs';
import { regioes, normalizar, interpretar, ehBoletim, consolidar, extrairDetalhes } from './boletins.mjs';

const elemento = id => document.getElementById(id);
const lista = elemento('lista');
const busca = elemento('busca');
const regiao = elemento('regiao');
const filtro = elemento('filtro');
const atualizar = elemento('atualizar');
const atualizacao = elemento('atualizacao');
const rotulos = { aberto: 'Aberto', fechado: 'Fechado', incerto: 'Sem confirmação' };
const formatar = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short',
});
let boletins = [];

function criar(tag, texto, classe) {
  const item = document.createElement(tag);
  if (texto) item.textContent = texto;
  if (classe) item.className = classe;
  return item;
}

function linhasDoArtigo(html) {
  const fragmento = document.createElement('template');
  fragmento.innerHTML = html.replace(/<br\s*\/?\s*>|<\/(?:p|div|li|h[1-6]|tr|blockquote)\s*>/gi, '$&\n');
  fragmento.content.querySelectorAll('script,style,iframe').forEach(item => item.remove());
  return fragmento.content.textContent.split(/\r?\n/).map(linha => linha.trim()).filter(Boolean);
}

async function consultar(fonte) {
  const candidatos = (await fonte.buscar())
    .filter(artigo => ehBoletim(artigo.titulo) && Number.isFinite(Date.parse(artigo.data)))
    .sort((a, b) => new Date(b.data) - new Date(a.data)).slice(0, 8);
  return Promise.allSettled(candidatos.map(async artigo => {
    const linhas = linhasDoArtigo(await artigo.ler());
    const situacoes = interpretar(artigo.titulo, artigo.resumo, linhas);
    return {
      ...artigo,
      fonte: fonte.nome,
      situacoes,
      detalhes: extrairDetalhes([artigo.resumo, ...linhas], situacoes),
    };
  }));
}

function exibir() {
  const resultados = consolidar(boletins);
  elemento('abertos').textContent = resultados.filter(item => item.estado === 'aberto').length;
  elemento('fechados').textContent = resultados.filter(item => item.estado === 'fechado').length;
  elemento('incertos').textContent = resultados.filter(item => item.estado === 'incerto').length;
  const termo = normalizar(busca.value);
  const filtrados = resultados.filter(item =>
    (!regiao.value || regiao.value === item.regiao)
    && (!filtro.value || filtro.value === item.estado)
    && normalizar([item.nome, ...item.apelidos].join(' ')).includes(termo));
  elemento('quantidade').textContent = filtrados.length === 1
    ? '1 local encontrado' : `${filtrados.length} locais encontrados`;
  lista.replaceChildren(...filtrados.map(item => {
    const li = criar('li', null, 'parque');
    const identificacao = criar('div');
    const nomePopular = item.id === 4 ? ' · Lagoa do Taquaral' : '';
    identificacao.append(criar('h3', item.nome), criar('p', item.regiao + nomePopular));
    if (item.detalhe) identificacao.append(criar('p', item.detalhe, 'detalhe'));
    li.append(identificacao, criar('span', rotulos[item.estado], `selo ${item.estado}`));
    if (item.boletim) {
      const evidencia = criar('div', null, 'evidencia');
      const link = criar('a', item.estado === 'incerto' ? 'Último boletim' : 'Ver boletim');
      link.href = item.boletim.url;
      link.title = `${item.boletim.fonte} · ${item.boletim.titulo}`;
      const data = criar('time', formatar.format(new Date(item.boletim.data)));
      data.dateTime = item.boletim.data;
      evidencia.append(link, data);
      li.append(evidencia);
    }
    return li;
  }));
  if (!filtrados.length) {
    const mensagem = filtro.value === 'fechado' && !termo && !regiao.value
      ? 'Nenhum parque com fechamento confirmado nos boletins disponíveis.'
      : 'Nenhum parque corresponde aos filtros.';
    lista.append(criar('li', mensagem, 'vazio'));
  }
}

async function recarregar() {
  if (atualizar.disabled) return;
  atualizar.disabled = true;
  lista.setAttribute('aria-busy', 'true');
  atualizacao.textContent = 'Consultando os comunicados…';
  const consultas = await Promise.allSettled(fontes.map(consultar));
  const artigos = consultas.flatMap(consulta => consulta.status === 'fulfilled' ? consulta.value : []);
  const falhas = consultas.some(item => item.status === 'rejected')
    || artigos.some(item => item.status === 'rejected');
  if (consultas.some(item => item.status === 'fulfilled')) {
    const novos = artigos.flatMap(item => item.status === 'fulfilled' ? [item.value] : []);
    boletins = [...new Map([...boletins, ...novos].map(item => [item.url, item])).values()];
  }
  exibir();
  if (falhas) {
    atualizacao.textContent = 'Consulta incompleta. O painel mostra os últimos boletins disponíveis.';
  } else {
    atualizacao.textContent = `Última consulta em ${formatar.format(new Date())}`;
  }
  lista.setAttribute('aria-busy', 'false');
  atualizar.disabled = false;
}

for (const nome of regioes) regiao.add(new Option(nome, nome));
for (const fonte of fontes) {
  const li = criar('li');
  const link = criar('a', fonte.nome);
  link.href = fonte.url;
  li.append(link);
  elemento('fontes-lista').append(li);
}
busca.addEventListener('input', exibir);
regiao.addEventListener('change', exibir);
filtro.addEventListener('change', exibir);
atualizar.addEventListener('click', recarregar);
setInterval(recarregar, 5 * 60 * 1000);
recarregar();
