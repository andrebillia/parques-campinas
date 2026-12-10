const portal = 'https://portal-adm.campinas.sp.gov.br';
const noticias = 'https://campinas.sp.gov.br/noticias';

async function json(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(11000) });
  if (!response.ok) throw new Error('A fonte não respondeu');
  return response.json();
}

export const fontes = [{
  nome: 'Prefeitura de Campinas',
  url: noticias,
  async buscar() {
    const consultas = ['parques', 'bosques', 'chuvas'];
    const respostas = await Promise.all(consultas.map(termo =>
      json(`${portal}/api/busca-noticias?q=${termo}&limit=35`)));
    if (respostas.some(dados => !Array.isArray(dados.results))) {
      throw new Error('Formato inesperado da busca municipal');
    }
    return [...new Map(respostas.flatMap(dados => dados.results).map(item => [item.id, item])).values()]
      .map(item => {
        const data = item.criado?.match(/^(\d{2})\/(\d{2})\/(\d{4}) - (\d{2}:\d{2})$/);
        if (!data || !/^\d+$/.test(item.id) || typeof item.titulo !== 'string') return null;
        const slug = item.titulo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
          .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        return {
          titulo: item.titulo.trim(),
          resumo: item.subtitulo ?? '',
          data: `${data[3]}-${data[2]}-${data[1]}T${data[4]}:00-03:00`,
          url: `${noticias}/${slug}-${item.id}`,
          async ler() {
            const [artigo] = await json(`${portal}/api/v1/noticias-integra/${item.id}`);
            if (typeof artigo?.not_texto !== 'string') throw new Error('Boletim indisponível');
            return artigo.not_texto;
          },
        };
      }).filter(Boolean);
  },
}];
