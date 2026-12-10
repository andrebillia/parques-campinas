export const regioes = ['Centro/Leste', 'Norte', 'Noroeste', 'Sul', 'Sudoeste'];

const catalogo = [
  ['Bosque Chico Mendes', 0],
  ['Bosque da Paz', 0, 'Yitzhak Rabin', 'Yihtzak Rabin'],
  ['Bosque dos Jequitibás', 0],
  ['Lago do Café', 0],
  ['Parque Portugal', 0, 'Lagoa do Taquaral', 'Taquaral'],
  ['Bosque dos Alemães', 1],
  ['Bosque dos Italianos', 1],
  ['Bosque Parque da Mata', 1],
  ['Bosque Silvia Brandão Bertazzoli Bellucci', 1],
  ['Parque Ecológico Hermógenes de Freitas Leitão Filho', 1],
  ['Pedreira do Chapadão', 1, 'Pedreira Chapadão', 'Praça Ulisses Guimarães'],
  ['Bosque Valença', 2, 'Bosque Ferdinando Tilli', 'Centro de Lazer Ferdinando Tilli'],
  ['Bosque dos Artistas', 3],
  ['Bosque dos Guarantãs', 3],
  ['Bosque São José', 3],
  ['Lagoa do Jambeiro', 3, 'Parque Jambeiro', 'Praça José Ferreira de Toledo'],
  ['Parque das Águas', 3],
  ['Parque Ecológico Benevenuto Tilli', 3],
  ['Parque Ecológico Monsenhor Emílio José Salim', 3],
  ['Bosque Augusto Ruschi', 4],
  ['Bosque dos Cambarás', 4],
  ['Parque Ecológico Dom Bosco', 4],
  ['Parque Linear Capivari', 4, 'Lagoa do Mingone', 'Parque José Mingone'],
  ['Parque Municipal Luciano do Valle', 4],
  ['Praça da Juventude Alessandro Monare', 4],
  ['Mata de Santa Genebra', 1],
  ['Parque Bassoli', 2],
];

export function normalizar(texto) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export const parques = catalogo.map(([nome, numero, ...apelidos], id) => ({
  id, nome, regiao: regioes[numero], apelidos, municipal: id < 25,
}));

const nomesRegioes = /\b(centro\s*[/–-]\s*leste|noroeste|sudoeste|norte|sul|leste)\b/g;
const fechado = /\b(fech(?:a|am|ou|aram|ad[oa]s?)|suspend(?:e|em|eu|eram|id[oa]s?))\b/;
const aberto = /\b((?:re)?ab(?:re|rem|riu|riram|ert[oa]s?)|liber(?:a|am|ou|ad[oa]s?))\b/;
const areas = /\b(parques?|bosques?|areas verdes|areas de lazer|espacos)\b/;
const gerais = /\b(tod[oa]s? (?:os |as )?|todas as regioes)\b/;
const dataCampinas = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' });
const regioesDetectadas = texto => [...new Set([...texto.matchAll(nomesRegioes)].map(([nome]) =>
  nome.includes('leste') ? 'Centro/Leste' : regioes.find(regiao => normalizar(regiao) === nome)))];

function estado(texto) {
  const abre = aberto.test(texto);
  const fecha = fechado.test(texto);
  if (abre === fecha || /\b(nao|poderao?|previst[oa]s?|devera[o]?|caso)\b/.test(texto)) return null;
  return abre ? 'aberto' : 'fechado';
}

function nomesDoParque(parque) {
  return [parque.nome, ...parque.apelidos].map(normalizar);
}

function iniciaComNome(linha, parque) {
  return nomesDoParque(parque).some(nome => linha === nome
    || [' ', '(', '-', '–', ':'].some(separador => linha.startsWith(nome + separador)));
}

export function ehBoletim(titulo) {
  const texto = normalizar(titulo);
  if (/\b(emdec|faixa reversivel|bloqueios?|entorno|rua|avenida|transito|inscricoes|quadras?|estacionamentos?|portoes?|pistas?)\b/.test(texto)) return false;
  return (aberto.test(texto) || fechado.test(texto))
    && (areas.test(texto) || parques.some(parque => nomesDoParque(parque).some(nome => texto.includes(nome))));
}

export function interpretar(titulo, resumo, linhas) {
  const resultado = new Map();
  const regiaoEstado = new Map();
  const citados = new Map();
  const aberturaGeral = normalizar(titulo);
  const corpo = linhas.map(normalizar).filter(Boolean);
  const frases = [titulo, resumo, ...linhas.slice(0, 8)]
    .flatMap(texto => normalizar(texto).split(/[.!;]|\b(?:ja os|ja as|enquanto)\b/))
    .filter(Boolean);

  for (const frase of frases) {
    const situacao = estado(frase);
    if (!situacao || /\b(decreto|quando|desde|visita guiada|atividades especiais)\b/.test(frase)) continue;
    const regioesNaFrase = regioesDetectadas(frase);
    const espacoEspecifico = parques.filter(parque => nomesDoParque(parque)
      .some(nome => nome !== 'taquaral' && frase.includes(nome)));
    for (const parque of espacoEspecifico) {
      if (!citados.has(parque.id)) citados.set(parque.id, situacao);
    }
    if (!areas.test(frase) || espacoEspecifico.length || !/\bregio(?:es|ao)\b/.test(frase)) continue;
    for (const regiao of regioesNaFrase) {
      if (!regiaoEstado.has(regiao)) regiaoEstado.set(regiao, situacao);
    }
  }

  const geral = areas.test(aberturaGeral) && gerais.test(aberturaGeral)
    && !/\b(exceto|menos|apenas|somente)\b/.test(aberturaGeral)
    && (!regioesDetectadas(aberturaGeral).length);
  const estadoGeral = geral ? estado(aberturaGeral) : null;

  let secao = null;
  let regiao = null;
  const listas = new Map();
  for (const linhaBruta of corpo) {
    const linha = linhaBruta.replace(/^[-*•\s]+|[*\s]+$/g, '');
    if (/^(servico\b|bloqueios?\b|ate o momento\b)/.test(linha)) break;
    if (/^(parques|bosques|areas de lazer|todos os parques)\b/.test(linha) && linha.length < 95
      && !regioesDetectadas(linha).length && !parques.some(parque => iniciaComNome(linha, parque))) {
      const situacao = estado(linha);
      if (situacao) {
        secao = situacao;
        regiao = null;
        continue;
      }
    }
    const cabecalho = linha.match(/^(?:regiao )?(centro\s*[/–-]\s*leste|noroeste|sudoeste|norte|sul|leste)\b/);
    if (cabecalho && linha.length < 105) {
      regiao = regioesDetectadas(cabecalho[1])[0];
      const situacao = estado(linha);
      if (situacao) {
        secao = situacao;
        regiaoEstado.set(regiao, situacao);
      }
      continue;
    }
    const parque = parques.find(item => iniciaComNome(linha, item));
    if (parque && regiao === parque.regiao && (secao || regiaoEstado.has(regiao) || estadoGeral)) {
      if (!listas.has(regiao)) listas.set(regiao, new Map());
      listas.get(regiao).set(parque.id, estado(linha) === 'fechado' ? 'fechado' :
        secao ?? regiaoEstado.get(regiao) ?? estadoGeral);
    }
  }

  for (const parque of parques) {
    const lista = listas.get(parque.regiao);
    const regional = !lista && parque.municipal ? regiaoEstado.get(parque.regiao) : null;
    const situacao = lista?.get(parque.id) ?? citados.get(parque.id) ?? regional
      ?? (parque.municipal ? estadoGeral : null);
    if (situacao) resultado.set(parque.id, situacao);
  }
  return resultado;
}

const detalheVisita = /\b(?:vistori\w*|manutencao|obras?|alagament\w*|inundac\w*|quedas?|poda|reparos?|exce\w*|(?:ate|as) \d{1,2}(?:h|:\d{2})|(?:ate|as) (?:segundas?|tercas?|quartas?|quintas?|sextas?|sabados?|domingos?|\d{1,2} de))\b/;
const acesso = /\b(?:acessos?|entradas?|port(?:oes|ao)|pistas?|ruas?|avenidas?|estacionamentos?|areas?|trilhas?|circulacao|visitas?|visitacao)\b/;
const alteracaoAcesso = /\b(?:interdi\w*|bloquei\w*|fecha\w*|suspens\w*|suspende\w*|libera\w*|restri\w*|desvi\w*|horarios?|temporari\w*|reversiv\w*)\b/;

export function extrairDetalhes(linhas, situacoes) {
  const detalhes = new Map();
  for (const linha of linhas) {
    const frases = linha.trim().replace(/^[-*•\s]+/, '')
      .split(/(?<!\b(?:Dr|Dra|Av|Sr|Sra|Prof|Profa)\.)(?<=[.!?])\s+|;\s+/i);
    for (const frase of frases) {
      const texto = normalizar(frase);
      if (!detalheVisita.test(texto) && !(acesso.test(texto) && alteracaoAcesso.test(texto))) continue;
      const palavrasNormalizadas = ` ${texto.replace(/[^a-z0-9]+/g, ' ')} `;
      const citados = parques.filter(parque => nomesDoParque(parque)
        .some(nome => palavrasNormalizadas.includes(` ${nome} `)));
      if (citados.length !== 1) continue;
      const [parque] = citados;
      if (!situacoes.has(parque.id) || detalhes.has(parque.id)) continue;
      const parenteses = frase.match(/^[^(]+\(([^()]+)\)\.?$/);
      if (parenteses && nomesDoParque(parque).includes(normalizar(frase.split('(')[0]))) {
        if (!detalheVisita.test(normalizar(parenteses[1]))) continue;
      }
      const palavras = frase.split(/\s+/);
      detalhes.set(parque.id, palavras.length > 25 ? `${palavras.slice(0, 25).join(' ')}…` : frase);
    }
  }
  return detalhes;
}

export function consolidar(boletins, agora = new Date()) {
  const ordenados = boletins.filter(item => new Date(item.data) <= agora).sort((a, b) => new Date(b.data) - new Date(a.data));
  const hoje = dataCampinas.format(agora);
  return parques.map(parque => {
    const boletim = ordenados.find(item => item.situacoes.has(parque.id));
    const publicado = boletim && new Date(boletim.data);
    const vigente = publicado && dataCampinas.format(publicado) === hoje;
    return {
      ...parque, boletim,
      estado: vigente ? boletim.situacoes.get(parque.id) : 'incerto',
      detalhe: vigente ? boletim.detalhes?.get(parque.id) : undefined,
    };
  });
}
