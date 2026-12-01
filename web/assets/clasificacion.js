/* =============================================================
   RadarFlash · Clasificación automática por palabras clave
   -------------------------------------------------------------
   Cada producto relevado (Moov, Dash, Cero26, Digital Sport, Adidas,
   Nike, Puma, Mercado Libre…) se etiqueta acá según su nombre, marca,
   categoría y el título que publica cada tienda. Esas etiquetas son
   las que usan los mega-menús "Deportes" y "Moda".

   Para sumar una palabra clave: agregala a la expresión que corresponda
   (en minúsculas y sin tildes: "pádel" se escribe "padel").
   ============================================================= */
(function () {
  'use strict';

  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function rx(s) { return new RegExp('(?:^|[^a-z0-9])(?:' + s + ')(?![a-z0-9])'); }

  /* ---------- 1. DEPORTES ---------- */
  var KW = {
    botines: rx('botin|botines|botines?\\s+de\\s+futbol'),
    futbol: rx('futbol|futsal|fut5|fut 5|papi ?futbol|camiseta (titular|suplente|alternativa|local|visitante)|seleccion|afa|predator|copa (pure|mundial|gloro|sense)|x crazyfast|x speedportal|x speedflow|f50|tiempo|phantom|mercurial|superfly|future (ultimate|match|play)|ultra (ultimate|match|play)|king (top|match|pro)|morelia|canillera|arquero|pelota de futbol'),
    seleccion: rx('seleccion argentina|seleccion|afa|camiseta argentina|argentina (titular|suplente|alternativa)'),
    equipos: rx('boca juniors|boca|river plate|river|racing club|independiente|san lorenzo|velez|estudiantes|talleres|belgrano|newells|newell s|rosario central|huracan|lanus|banfield|gimnasia|real madrid|barcelona|manchester|juventus|bayern|arsenal|psg|paris saint germain|inter miami|chelsea|liverpool|milan|tottenham'),

    running: rx('running|correr|trail|maraton|pegasus|vomero|adizero|adios|evo ?sl|ultra ?boost|ultraboost|supernova|duramo|runfalcon|galaxy|response|solar ?glide|boston|nimbus|kayano|cumulus|novablast|gel-?excite|gel-?contend|glideride|deviate|velocity|magnify|liberate|electrify|fresh ?foam|1080|880|fuelcell|downshifter|revolution|winflo|structure|invincible|infinity run|zoomx|vaporfly|alphafly|clifton|bondi|speedgoat|cloudmonster|cloudrunner|cloudsurfer|cloudswift|cloudflow|cloudeclipse|forerunner|hovr|wave rider|wave inspire|kinvara|endorphin|triumph|guide \\d+|ride \\d+'),
    trail: rx('trail|speedgoat|terrex|tracefinder|wildhorse|juniper|kiger|xa pro|speedcross|sense ride|fuji ?lite|trabuco|cascadia|caldera|peregrine|gel-?sonoma|gel-?venture'),
    competicion: rx('adios pro|takumi|vaporfly|alphafly|metaspeed|endorphin (pro|elite)|fast-?r|deviate nitro elite'),

    training: rx('training|train|trainer|entrenamiento|gym|gimnasio|fitness|crossfit|metcon|dropset|amplify|legend essential|mc trainer|in-?season|pesas|levantamiento|weightlifting|powerlift|calza|top deportivo|corpino deportivo|bra deportivo|yoga|pilates|guantes de gimnasio|everlast'),
    pesas: rx('metcon|dropset|pesas|levantamiento|weightlifting|powerlift|crossfit|halterofilia|amplify|rebel'),

    basquet: rx('basquet|basket|basketball|nba|lebron|giannis|freak|harden|dame|curry|sabrina|ja \\d|luka|kd ?\\d+|g\\.?t\\.? (cut|jump|hustle)|ownthegame|own the game|trae young|zion|mb\\.?\\d+|all-?pro nitro|anthony edwards|ae 1'),
    tenis: rx('tenis|tennis|barricade|gamecourt|game court|courtjam|solution speed|gel-?resolution|gel-?dedicate|gel-?game|court ff|zoom vapor|vapor pro|vapor lite|nikecourt'),
    padel: rx('padel|paddle'),
    outdoor: rx('trekking|outdoor|hiking|senderismo|terrex|gore-?tex|camping'),
    natacion: rx('natacion|swim|antiparra|antiparras|malla|mallas|traje de bano|bikini|enteriza|short de bano|boardshort|board short'),
    surf: rx('surf|boardshort|board short|neoprene|wetsuit|lycra uv|traje de neoprene'),
    rugby: rx('rugby'),
    hockey: rx('hockey'),
    skate: rx('skate|sk8|skateboard|skateboarding|patineta')
  };
  var MARCAS_OUTDOOR = ['montagne', 'columbia', 'salomon', 'merrell', 'the north face', 'north face'];
  var MARCAS_SKATE = ['element', 'dc shoes', 'dc'];
  var MARCAS_SURF = ['billabong', 'quiksilver', 'roxy', 'o\'neill', 'oneill', 'rip curl', 'hurley', 'rusty', 'volcom'];

  /* Líneas de running que se muestran dentro de la columna Running */
  var LINEAS_RUNNING = [
    ['Adizero', rx('adizero|adios|takumi|evo ?sl')],
    ['Ultraboost', rx('ultra ?boost|ultraboost')],
    ['Supernova', rx('supernova')],
    ['Pegasus', rx('pegasus')],
    ['Vomero', rx('vomero')],
    ['Nimbus / Kayano', rx('nimbus|kayano')],
    ['Novablast', rx('novablast')],
    ['Deviate / Velocity', rx('deviate|velocity|magnify')],
    ['Fresh Foam', rx('fresh ?foam|1080|880')],
    ['Cloud (On)', rx('cloudmonster|cloudrunner|cloudsurfer|cloudswift|cloudflow|cloudeclipse')]
  ];

  /* ---------- 2. MODA ---------- */
  var KW_MODA = rx('originals|sportswear|lifestyle|urban|urbana|urbanas|urbano|casual|retro|vintage|samba|gazelle|campus|spezial|sl ?72|handball|forum|superstar|stan smith|continental|ozweego|niteball|grand court|court vision|dunk|air force|af-?1|air max|jordan|blazer|cortez|p-?6000|tech hera|killshot|waffle|v2k|vomero 5|530|9060|550|574|327|2002r|1906|990|480|suede|palermo|speedcat|carina|mayze|rebound|caven|smash|rs-?x|cali|club c|classic leather|old skool|sk8-?hi|authentic|slip-?on|knu skool|chuck|all star|run star|plataforma|platform|chunky|bota|botas|borcego|borcegos|chelsea|sandalia|sandalias|ojota|ojotas|chinela|chinelas|slide|crocs|clog|mocasin|nautico|alpargata|jean|jeans|denim');
  /* Marcas urbanas / lifestyle: todo lo que no es claramente deportivo va a Moda */
  var MARCAS_MODA = ['converse', 'vans', 'lacoste', 'levi\'s', 'levis', 'zara', 'kevingston', 'billabong', 'quiksilver', 'roxy', 'o\'neill',
    'oneill', 'volcom', 'rusty', 'hurley', 'element', 'dc shoes', 'tommy hilfiger', 'wrangler', 'crocs', 'champion', 'rip curl', 'kappa'];

  var MODA_SUB = {
    'cal:botas': rx('bota|botas|borcego|borcegos|boot|boots|chelsea|botineta'),
    'cal:sandalias': rx('sandalia|sandalias|ojota|ojotas|chinela|chinelas|slide|slides|crocs|clog|flip ?flop|gomon'),
    'cal:plataforma': rx('plataforma|platform|bold|lift'),
    'ind:remeras': rx('remera|remeras|chomba|chombas|polo|musculosa|camisa|camisas|top|tee|t-?shirt|camiseta'),
    'ind:buzos': rx('buzo|buzos|campera|camperas|hoodie|canguro|sweater|cardigan|chaleco|parka|rompeviento|polar|chaqueta|puffer|anorak'),
    'ind:pantalones': rx('pantalon|pantalones|jogger|joggers|short|shorts|bermuda|bermudas|calza|calzas|babucha|cargo|pollera'),
    'ind:jeans': rx('jean|jeans|denim'),
    'ind:conjuntos': rx('conjunto|conjuntos|set|tracksuit|jogging completo|equipo deportivo'),
    'acc:gorras': rx('gorra|gorras|gorro|piluso|pilusos|cap|visera|beanie|bucket'),
    'acc:mochilas': rx('mochila|mochilas|rinonera|rinoneras|bolso|bolsos|morral|bag|backpack|bandolera|cartera'),
    'acc:medias': rx('media|medias|soquete|soquetes|socks'),
    'acc:lentes': rx('lente|lentes|anteojo|anteojos|gafas|sunglasses'),
    'tend:retro': rx('samba|gazelle|campus|spezial|sl ?72|handball|forum|superstar|cortez|old skool|suede|speedcat|club c|classic leather|chuck|killshot|blazer|terrace|retro|vintage|palermo|tokyo|country'),
    'tend:chunky': rx('9060|1906|2002r|990|vomero 5|p-?6000|tech hera|chunky|dad|ozweego|rs-?x|mayze|v2k|monarch|spectra|lite racer'),
    'tend:basicos': rx('basic|basica|basicas|basico|basicos|essential|essentials|logo|lisa|liso|core|icon|clasica|clasico|classic')
  };

  var CAT_RUBRO = { remeras: /remera|chomba|musculosa|camisa/i, buzos: /buzo|campera|sweater/i, pantalones: /pantal|short|bermuda|calza|malla/i, jeans: /jean/i };

  function tieneMarca(lista, marca) { var m = norm(marca); return lista.indexOf(m) !== -1; }

  /* ---------- 3. CLASIFICAR UN PRODUCTO ---------- */
  function clasificar(p) {
    var texto = ' ' + norm([p.nombre, p.marca, p.categoria].concat((p.ofertas || []).map(function (o) { return o.producto_tienda || ''; })).join(' ')) + ' ';
    var cat = norm(p.categoria);
    var rub = p.rubro || (/zapatill|botin|ojota|calzado|bota/.test(cat) ? 'calzado' : '');
    var parte = rub === 'calzado' ? 'zapatillas' : rub === 'accesorios' ? 'acc' : 'ropa';
    var t = {};
    function dep(id) { t.dep = 1; t['dep:' + id] = 1; t['dep:' + id + ':' + parte] = 1; }

    // Fútbol: si dice "botines" va siempre a Fútbol (regla de respaldo)
    var esBotin = cat === 'botines' || KW.botines.test(texto);
    if (esBotin || KW.futbol.test(texto)) {
      dep('futbol');
      if (esBotin) { t['dep:futbol:botines'] = 1; delete t['dep:futbol:zapatillas']; }
      if (KW.seleccion.test(texto)) t['dep:futbol:seleccion'] = 1;
      if (KW.equipos.test(texto)) t['dep:futbol:equipos'] = 1;
    }
    if (KW.running.test(texto) || norm(p.marca) === 'on running' || norm(p.marca) === 'hoka') {
      dep('running');
      var trail = KW.trail.test(texto);
      if (trail) t['dep:running:trail'] = 1;
      if (rub === 'calzado' && !trail && !KW.competicion.test(texto)) t['dep:running:diario'] = 1;
      LINEAS_RUNNING.forEach(function (l) { if (l[1].test(texto)) t['dep:running:linea:' + l[0]] = 1; });
    }
    if (KW.training.test(texto)) { dep('training'); if (KW.pesas.test(texto)) t['dep:training:pesas'] = 1; }
    if (KW.basquet.test(texto)) dep('basquet');
    if (KW.tenis.test(texto)) dep('tenis');
    if (KW.padel.test(texto)) dep('padel');
    if (KW.outdoor.test(texto) || tieneMarca(MARCAS_OUTDOOR, p.marca)) dep('outdoor');
    if (KW.natacion.test(texto)) dep('natacion');
    if (KW.surf.test(texto) || (tieneMarca(MARCAS_SURF, p.marca) && KW.natacion.test(texto))) dep('surf');
    if (KW.rugby.test(texto)) dep('rugby');
    if (KW.hockey.test(texto)) dep('hockey');
    if (KW.skate.test(texto) || tieneMarca(MARCAS_SKATE, p.marca)) dep('skate');

    // Moda: palabras de moda ("Originals", "Sportswear", "Samba", "Dunk", "530"…), marcas urbanas,
    // y respaldo: todo lo que no tiene un deporte claro (salvo botines) también va a Moda.
    var moda = !esBotin && (KW_MODA.test(texto) || tieneMarca(MARCAS_MODA, p.marca) || !t.dep);
    if (moda) {
      t.moda = 1;
      if (rub === 'calzado') {
        t['moda:cal'] = 1;
        var esp = false;
        ['cal:botas', 'cal:sandalias', 'cal:plataforma'].forEach(function (k) { if (MODA_SUB[k].test(texto) || (k === 'cal:sandalias' && cat === 'ojotas')) { t['moda:' + k] = 1; esp = esp || k !== 'cal:plataforma'; } });
        if (!esp) t['moda:cal:clasicas'] = 1;
        if (MODA_SUB['tend:retro'].test(texto)) t['moda:tend:retro'] = 1;
        if (MODA_SUB['tend:chunky'].test(texto)) t['moda:tend:chunky'] = 1;
      } else if (rub === 'accesorios' || /accesorio|medias/.test(cat)) {
        t['moda:acc'] = 1;
        ['acc:gorras', 'acc:mochilas', 'acc:medias', 'acc:lentes'].forEach(function (k) { if (MODA_SUB[k].test(texto)) t['moda:' + k] = 1; });
      } else {
        t['moda:ind'] = 1;
        var alguna = false;
        ['ind:jeans', 'ind:conjuntos', 'ind:remeras', 'ind:buzos', 'ind:pantalones'].forEach(function (k) { if (MODA_SUB[k].test(texto)) { t['moda:' + k] = 1; alguna = true; } });
        if (!alguna) Object.keys(CAT_RUBRO).forEach(function (k) { if (CAT_RUBRO[k].test(p.categoria || '')) t['moda:ind:' + k] = 1; });
        if (MODA_SUB['tend:basicos'].test(texto)) t['moda:tend:basicos'] = 1;
      }
    }
    return t;
  }

  /* ---------- 4. ESTRUCTURA DE LOS MEGA-MENÚS ---------- */
  var MENU_DEPORTES = {
    titulo: 'Deportes', tag: 'dep', pie: 'Ver todos los productos de Deportes',
    cols: [
      { t: 'Fútbol', tag: 'dep:futbol', items: [['Botines', 'dep:futbol:botines'], ['Zapatillas', 'dep:futbol:zapatillas'], ['Ropa y camisetas', 'dep:futbol:ropa'], ['Accesorios', 'dep:futbol:acc'], ['Selección Argentina', 'dep:futbol:seleccion'], ['Equipos (Boca, River…)', 'dep:futbol:equipos']] },
      { t: 'Running', tag: 'dep:running', items: [['Zapatillas', 'dep:running:zapatillas'], ['Ropa', 'dep:running:ropa'], ['Accesorios', 'dep:running:acc'], ['Correr a diario', 'dep:running:diario'], ['Trail Running', 'dep:running:trail']],
        sub: { t: 'Líneas', items: LINEAS_RUNNING.map(function (l) { return [l[0], 'dep:running:linea:' + l[0]]; }) } },
      { t: 'Gimnasio y Training', tag: 'dep:training', items: [['Zapatillas', 'dep:training:zapatillas'], ['Ropa', 'dep:training:ropa'], ['Accesorios', 'dep:training:acc'], ['Entrenamiento / Pesas', 'dep:training:pesas']] },
      { t: 'Básquet', tag: 'dep:basquet', items: [['Calzado', 'dep:basquet:zapatillas'], ['Ropa', 'dep:basquet:ropa'], ['Accesorios', 'dep:basquet:acc']] },
      { t: 'Otros deportes', items: [['Tenis', 'dep:tenis'], ['Pádel', 'dep:padel'], ['Outdoor / Trekking', 'dep:outdoor'], ['Natación', 'dep:natacion'], ['Surf', 'dep:surf'], ['Rugby', 'dep:rugby'], ['Hockey', 'dep:hockey'], ['Skate', 'dep:skate']] }
    ]
  };
  var MENU_MODA = {
    titulo: 'Moda', tag: 'moda', pie: 'Ver toda la Moda',
    cols: [
      { t: 'Calzado urbano / Retro', tag: 'moda:cal', items: [['Zapatillas clásicas', 'moda:cal:clasicas'], ['Plataforma', 'moda:cal:plataforma'], ['Botas / Borcegos', 'moda:cal:botas'], ['Sandalias / Ojotas', 'moda:cal:sandalias']] },
      { t: 'Indumentaria', tag: 'moda:ind', items: [['Remeras y chombas', 'moda:ind:remeras'], ['Buzos y camperas', 'moda:ind:buzos'], ['Pantalones y joggers', 'moda:ind:pantalones'], ['Jeans', 'moda:ind:jeans'], ['Conjuntos', 'moda:ind:conjuntos']] },
      { t: 'Accesorios', tag: 'moda:acc', items: [['Gorras y pilusos', 'moda:acc:gorras'], ['Mochilas y riñoneras', 'moda:acc:mochilas'], ['Medias', 'moda:acc:medias'], ['Lentes', 'moda:acc:lentes']] },
      { t: 'Marcas de moda y streetwear', marcas: [['Adidas Originals', 'Adidas'], ['Nike Sportswear', 'Nike'], ['Puma', 'Puma'], ['New Balance', 'New Balance'], ['Converse', 'Converse'], ['Vans', 'Vans'], ['Fila', 'Fila'], ['Topper', 'Topper'], ['Lacoste', 'Lacoste'], ['Levi\'s', 'Levi\'s']] },
      { t: 'Colecciones / Tendencias', items: [['Retro & Terrace', 'moda:tend:retro', 'Samba, Gazelle, Campus, Spezial'], ['Chunky / Dad shoes', 'moda:tend:chunky', '9060, Vomero 5, 2002R'], ['Básicos diarios', 'moda:tend:basicos', 'Remeras, buzos y joggers lisos']] }
    ]
  };

  window.RadarClasif = { clasificar: clasificar, MENU_DEPORTES: MENU_DEPORTES, MENU_MODA: MENU_MODA, norm: norm };
})();
