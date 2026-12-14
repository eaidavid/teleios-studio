import { load } from 'cheerio';
import { safeFetch, robotsAllows } from './network.js';
import { evidence, socialProfile, validEmail, urlKind, webUrl } from '../../../web/src/data/intelligence.js';

export function inspectHtml(html, url) {
  const $ = load(html), checks = {};
  const add = (key, label, passed, detail, recommendation, priority = 'media') => { checks[key] = { label, passed, evidence: detail, recommendation, priority, method: 'html-http' }; };
  const absolute = (v) => { try { return new URL(v, url).href; } catch { return ''; } };
  const links = $('a[href]').toArray().slice(0, 1500).map((a) => ({ href: absolute($(a).attr('href')), text: $(a).text().trim().slice(0, 80) }));
  const socials = [...new Map(links.map((a) => socialProfile(a.href)).filter(Boolean).map((s) => [s.url, s])).values()];
  const emails = [...new Set((html.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).filter(validEmail))].slice(0, 8);
  const phones = [...new Set($('a[href^="tel:"]').toArray().map((a) => $(a).attr('href').slice(4)))].slice(0, 8);
  const whatsapp = links.filter((l) => urlKind(l.href) === 'whatsapp').map((l) => l.href).slice(0, 5);
  const title = $('title').first().text().trim().slice(0, 250), description = $('meta[name="description"]').attr('content') || '';
  const imgCount = $('img').length, missingAlt = $('img:not([alt])').length;
  const h1 = $('h1').length, viewport = $('meta[name="viewport"]').attr('content') || '';
  const scriptText = $('script').toArray().map((s) => `${$(s).attr('src') || ''} ${$(s).html() || ''}`).join(' ');
  add('https', 'Conexão HTTPS', url.startsWith('https:'), url.startsWith('https:') ? 'Página obtida com validação TLS do cliente HTTP.' : 'Página final usa HTTP.', 'Habilitar HTTPS e redirecionar as páginas HTTP.', 'alta');
  add('title', 'Título da página', !!title, title || 'Título não localizado no HTML consultado.', 'Definir um título específico para a página.');
  add('description', 'Descrição para mecanismos de busca', !!description.trim(), description.slice(0, 300) || 'Meta description não localizada.', 'Descrever de forma objetiva os serviços da página.');
  add('heading', 'Título principal no conteúdo', h1 === 1, `${h1} elemento(s) h1 no HTML.`, 'Organizar o título principal e a hierarquia do conteúdo.');
  add('viewport', 'Configuração básica para celular', /width\s*=\s*device-width/i.test(viewport), viewport || 'Meta viewport não localizada; layout visual não foi testado.', 'Configurar viewport e testar o layout em celular.');
  add('images-alt', 'Alternativas de texto em imagens', imgCount ? missingAlt === 0 : null, `${missingAlt} de ${imgCount} imagens sem atributo alt. Atributo vazio pode ser correto para imagem decorativa.`, 'Revisar o propósito das imagens e os textos alternativos.');
  add('contact', 'Caminho de contato', !!(phones.length || whatsapp.length || emails.length || $('form').length), `${phones.length} telefone(s), ${whatsapp.length} link(s) WhatsApp, ${emails.length} e-mail(s), ${$('form').length} formulário(s).`, 'Facilitar o contato com um canal comercial adequado.');
  add('structured-data', 'Dados estruturados', $('script[type="application/ld+json"]').length > 0, `${$('script[type="application/ld+json"]').length} bloco(s) JSON-LD encontrados; conteúdo não certificado.`, 'Avaliar dados estruturados compatíveis com a empresa.');
  const technologies = [];
  for (const [name, pattern] of [['WordPress', /wp-content|wp-includes/i], ['Shopify', /cdn\.shopify\.com/i], ['Wix', /wixstatic\.com/i], ['Next.js', /__NEXT_DATA__|\/_next\//i], ['Google Analytics', /googletagmanager|google-analytics/i], ['Meta Pixel', /connect\.facebook\.net|fbq\(/i]]) if (pattern.test(html)) technologies.push({ name, status: 'inferred', evidence: 'Assinatura no HTML, não comprova uso ativo ou campanha.' });
  const contactPages = links.filter((l) => { try { return new URL(l.href).origin === new URL(url).origin && /contato|contact|sobre|servic/i.test(`${l.text} ${new URL(l.href).pathname}`); } catch { return false; } }).map((l) => l.href);
  $('script,style,noscript').remove();
  return { title, description: description.slice(0, 500), checks, socials, emails, phones, whatsapp, technologies, contactPages: [...new Set(contactPages)].slice(0, 2), text: $('body').text().replace(/\s+/g, ' ').trim().slice(0, 1200), scriptDependent: !title || ($('body').text().trim().length < 150 && scriptText.length > 100) };
}
export async function auditWebsite(lead, { fetcher = safeFetch, signal } = {}) {
  const raw = lead.websiteUrl || lead.website, url = webUrl(raw), checkedAt = Date.now();
  if (!url || urlKind(url) !== 'website') return { status: 'inconclusive', url: url || '', checkedAt, checks: {}, limitation: 'Endereço de site próprio não confirmado. Redes sociais e agregadores não são auditados como site próprio.' };
  const started = Date.now();
  try {
    const robot = await fetcher(new URL('/robots.txt', url).href, { maxBytes: 64000, signal });
    if ((robot.status >= 500 || robot.status === 429 || [401, 403].includes(robot.status)) || (robot.status === 200 && !robotsAllows(robot.text, new URL(url).pathname))) return { status: 'inconclusive', url, checkedAt, checks: {}, limitation: 'Leitura não realizada: robots.txt restringe o acesso ou não pôde ser verificado.' };
    const res = await fetcher(url, { signal });
    const responseMs = Date.now() - started;
    if (res.status < 200 || res.status >= 300 || !/html/i.test(String(res.headers['content-type']))) return { status: 'inconclusive', url: res.url, checkedAt, httpStatus: res.status, responseMs, checks: {}, limitation: 'A resposta não permite auditar o conteúdo. Indisponibilidade nesta coleta não comprova problema permanente.' };
    const result = inspectHtml(res.text, res.url);
    const fields = { website: evidence(res.url, { source: 'website', sourceUrl: res.url }) };
    for (const social of result.socials) fields[social.kind] = evidence(social.url, { source: 'website', sourceUrl: res.url, confidence: .95 });
    if (result.emails[0]) fields.email = evidence(result.emails[0], { source: 'website', sourceUrl: res.url });
    const contacts = [];
    for (const contactUrl of result.contactPages) {
      if (!robotsAllows(robot.status === 200 ? robot.text : '', new URL(contactUrl).pathname)) continue;
      try { const page = await fetcher(contactUrl, { signal }); if (page.status === 200 && /html/i.test(String(page.headers['content-type']))) {
        const found = inspectHtml(page.text, page.url); contacts.push({ url: page.url, emails: found.emails, phones: found.phones, socials: found.socials });
        if (!fields.email && found.emails[0]) fields.email = evidence(found.emails[0], { source: 'website', sourceUrl: page.url });
        for (const social of found.socials) if (!fields[social.kind]) fields[social.kind] = evidence(social.url, { source: 'website', sourceUrl: page.url, confidence: .95 });
      } } catch { contacts.push({ url: contactUrl, status: 'inconclusive' }); }
    }
    const sitemap = await fetcher(new URL('/sitemap.xml', res.url).href, { maxBytes: 64000, signal }).catch(() => null);
    result.checks.sitemap = { label: 'Sitemap acessível', passed: sitemap?.status === 200 && /<urlset|<sitemapindex/i.test(sitemap.text) ? true : null, evidence: sitemap?.status === 200 ? 'Resposta consultada; verificar formato e URLs.' : 'Sitemap padrão não confirmado; pode existir em outro endereço.', recommendation: 'Conferir a disponibilidade e o envio do sitemap.', method: 'http' };
    return { status: 'done', ...result, fields, contacts, url: res.url, checkedAt, httpStatus: res.status, responseMs, redirects: res.redirects,
      limitation: 'Auditoria básica HTTP/HTML. Tempo inclui robots.txt e rede desta coleta; não é métrica de usuários. Layout visual, funcionamento de formulários, links internos, acessibilidade completa e desempenho Lighthouse exigem auditoria aprofundada.' };
  } catch (error) { return { status: 'inconclusive', url, checkedAt, checks: {}, error: String(error.message).slice(0, 200), limitation: 'Falha nesta leitura; nenhum defeito permanente foi presumido.' }; }
}
