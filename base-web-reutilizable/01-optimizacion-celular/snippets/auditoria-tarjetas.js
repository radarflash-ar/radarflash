()=>{
 const R=e=>e.getBoundingClientRect();
 const s=document.querySelector('#viewHome:not([hidden]) #hcSort, #viewList:not([hidden]) #sort'), f=document.querySelector('#viewHome:not([hidden]) #hcFiltros, #viewList:not([hidden]) #btnFiltros');
 const barra=s&&f?{sel:[Math.round(R(s).height),Math.round(R(s).top)],btn:[Math.round(R(f).height),Math.round(R(f).top)]}:null;
 const cards=[...document.querySelectorAll('#homeGrid .card, #grid .card')].filter(c=>c.offsetParent);
 let cortados=[];
 for(const c of cards){const cr=R(c);
   for(const sel of ['.cmp-link','.btn-ir','.price-row > *','.cuotas-g','.minis .mini-b:first-child','.name']){
     for(const e of c.querySelectorAll(sel)){const r=R(e);if(r.width===0)continue;
       const clip=e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow!=='visible'&&sel!=='.name'&&sel!=='.cuotas-g';
       if(r.right>cr.right+1||clip)cortados.push(sel+': '+e.innerText.trim().slice(0,28))}}}
 const rows={};cards.forEach(c=>{const t=Math.round(R(c).top);(rows[t]=rows[t]||[]).push(c)});
 let desal=0;for(const t in rows){const cs=rows[t];if(cs.length<2)continue;
   for(const sel of [null,'.price-row','.minis','.senal-slot','.cmp-link','.card-foot','.btn-ir']){
     const v=cs.map(c=>sel?Math.round(R(c.querySelector(sel)).top-R(c).top):Math.round(R(c).height));if(new Set(v).size>1)desal++}}
 return {barra,tarjetas:cards.length,cortados:[...new Set(cortados)].slice(0,6),filasDesalineadas:desal,ejemplo:cards[0]&&[cards[0].querySelector('.cmp-link').innerText,cards[0].querySelector('.btn-ir')?.innerText],sw:document.documentElement.scrollWidth>innerWidth}}
