// Textos que estão escritos direto nas telas do site (Home.jsx, Projects.jsx, Navbar, Footer),
// fora do content.js. Se mudar algum desses textos no site, atualize aqui também.

export const SITE = {
  nome: 'Agência Teleios',
  url: 'https://agenciateleios.com.br',
  titulo: 'Agência Teleios · Marketing para empresas que querem vender mais',
  descricao:
    'A Agência Teleios é uma agência de marketing para pequenas e médias empresas: marca, conteúdo, tráfego pago, vídeo e sites trabalhando juntos para encher sua agenda, não só o feed.',
  compartilhamento: {
    titulo: 'Agência Teleios · Marketing que enche a agenda, não só o feed',
    descricao: 'Marca, conteúdo, tráfego pago, vídeo e sites num time só, para sua empresa ser escolhida.',
    imagem: 'https://agenciateleios.com.br/og-image.png',
  },
  significado: 'Teleios vem do grego (τέλειος) e significa completo. É o que a gente entrega: o marketing inteiro, não um pedaço.',
  ctaPrincipal: 'Quero um diagnóstico (abre o WhatsApp com mensagem pronta)',
};

export const hero = {
  selo: 'Agência de marketing para pequenas e médias empresas',
  titulo: 'Marketing que enche a agenda, não só o feed.',
  subtitulo:
    'A Agência Teleios cuida da sua marca, do conteúdo, dos anúncios e do site com um time só. Tudo apontando para o mesmo lugar: mais gente chamando no seu WhatsApp.',
  botoes: ['Quero um diagnóstico', 'Ver serviços'],
  garantias: ['Primeira conversa sem compromisso', 'Você fala direto com quem faz'],
  faixa: ['Posicionamento', 'Identidade visual', 'Social media', 'Tráfego pago', 'Reels', 'Vídeo institucional', 'Landing pages', 'Sites'],
};

export const secoes = {
  dores: { rotulo: 'Talvez você conheça', titulo: 'Sua empresa é boa. O digital ainda não mostra isso.' },
  manifesto: { rotulo: 'No que a gente acredita' },
  servicos: {
    rotulo: 'O que a gente faz',
    titulo: 'Cinco frentes. Um objetivo: vender mais.',
    texto: 'Você contrata o que faz sentido agora. Cada frente conversa com as outras, então nada fica solto.',
    extraSelo: '+ Tecnologia',
  },
  processo: { rotulo: 'Como funciona', titulo: 'Do diagnóstico ao WhatsApp tocando' },
  comparacao: { rotulo: 'Por que a Teleios', titulo: 'Nem freelancer de post, nem agência que some.' },
  cases: {
    rotulo: 'Cases',
    titulo: 'Marcas que deixaram de parecer pequenas',
    texto: 'Cada case começou com um problema de negócio, não com um pedido de post.',
    paginaTitulo: 'Empresas que hoje são escolhidas',
    paginaFechamento: 'O próximo case pode ser o seu.',
  },
  publico: { rotulo: 'Para quem é', titulo: 'Feito para empresas que querem crescer', sim: 'A Teleios é para você se', nao: 'Talvez não seja se' },
  faq: { rotulo: 'Perguntas frequentes', titulo: 'Antes de você perguntar', texto: 'Não achou sua dúvida? Manda no WhatsApp que a gente responde.' },
  contato: {
    selo: 'Diagnóstico sem compromisso',
    titulo: 'Bora fazer sua empresa ser escolhida?',
    campos: ['Seu nome', 'Empresa', 'No que você quer ajuda?', 'Qual o maior desafio hoje?'],
    opcoes: ['Marca', 'Redes sociais', 'Anúncios', 'Vídeo', 'Site', 'Sistema', 'Ainda não sei'],
    dica: 'Abre o WhatsApp com sua mensagem pronta. É só apertar enviar.',
    alternativa: 'Prefere e-mail?',
  },
};

export const navegacao = {
  menu: ['Serviços', 'Como funciona', 'Cases (só quando houver cases)', 'FAQ'],
  rotas: {
    '/': 'Página principal: Hero → Dores → Manifesto → Serviços → Como funciona → Comparação → Cases → Para quem é → FAQ → Contato',
    '/cases': 'Todos os cases com filtro (só aparece quando houver cases)',
    '/projetos, /sobre, /servicos, /contato': 'Redirecionam para a página principal',
  },
  ancoras: ['#servicos', '#como-funciona', '#cases', '#faq', '#contato'],
  rodape: 'Navegação, Serviços, Contato e Redes. Assinatura: © Agência Teleios · τέλειος · completo',
};
