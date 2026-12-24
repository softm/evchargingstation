import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => '&#'+c.charCodeAt(0)+';');
export function link(href,label) {
  if (!/^(?:https:\/\/[^/]|\/(?!\/))/.test(href) || /[\\\s]/.test(href)) throw Error('Invalid link');
  return '<a href="'+esc(href)+'">'+esc(label)+'</a>';
}
export function schema(data) {
  const json = JSON.stringify({'@context':'https://schema.org',...data}).replaceAll('<','\\u003c');
  return '<script type="application/ld+json">'+json+'</script>';
}

// Routes are relative to a service root. Normalize both Korean and percent-encoded input.
function routeKey(route) {
  if (!route) return '';
  const parts = route.replace(/\/$/,'').split('/');
  const encoded = parts.map(part=>{
    const value = decodeURIComponent(part).normalize('NFC');
    if (!value || value==='.' || value==='..' || /[\\/%?#:\x00-\x1f]/.test(value)) throw Error('Invalid route');
    return encodeURIComponent(value).replaceAll("'",'%27');
  });
  return encoded.join('/')+(route.endsWith('/')?'/':'');
}

export function groupRegions(rows, getKey, minimum=1) {
  const groups = new Map();
  for(const row of rows) {
    const key=getKey(row);
    if(!key) continue;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups].filter(([,items])=>items.length>=minimum);
}

export function createSite({out,base,name,icon='icon-192.png',existing=[''],footer='',language='ko'}) {
  const origin=new URL(base);
  if(origin.protocol!=='https:' || origin.username || origin.password || origin.search || origin.hash ||
     origin.href!==base || !base.endsWith('/') || !name) throw Error('Invalid HTTPS service root');
  const urls=new Set();
  const register=route=>{
    const key=routeKey(route);
    if(urls.has(key)) throw Error('Duplicate URL '+key);
    if((base+key).length>=2048) throw Error('URL too long');
    urls.add(key);
    return key;
  };
  existing.forEach(register);
  const urlFor=route=>base+routeKey(route);
  const list=rows=>'<ul>'+rows.map(([p,n])=>'<li>'+link(urlFor(p),n)+'</li>').join('')+'</ul>';
  // body and footer are trusted template HTML. Escape data at the service boundary.
  async function page(route,title,desc,body,parents=[],extra=[]) {
    if(!route.endsWith('/') || !title || !desc) throw Error('Page needs a directory, title and description');
    const key=register(route);
    const url=base+key;
    const trail=[['',name],...parents,[key,title]];
    const crumb={'@type':'BreadcrumbList',itemListElement:trail.map(([p,label],i)=>({
      '@type':'ListItem',position:i+1,name:label,item:urlFor(p)
    }))};
  const html=`<!doctype html><html lang="${esc(language)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | ${esc(name)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)} | ${esc(name)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${esc(urlFor(icon))}"><meta property="og:description" content="${esc(desc)}">
${[crumb,...extra].map(schema).join('\n')}
<style>body{max-width:780px;margin:auto;padding:28px 20px 64px;font:17px/1.7 system-ui,sans-serif;color:#152e2a;word-break:keep-all;overflow-wrap:anywhere}a{color:#006652;text-underline-offset:4px}nav,footer,small{font-size:15px;color:#475f5a}h1{font-size:clamp(26px,5vw,38px);line-height:1.3}h2{font-size:21px;margin:32px 0 8px}ul{padding:0;list-style:none}li,footer{border-top:1px solid #d9e6e1;padding:13px 0}li a{font-weight:650}.cta a{display:inline-block;padding:12px 18px;border-radius:10px;background:#006652;color:white;text-decoration:none}footer{margin-top:36px}</style></head>
<body><nav>${trail.slice(0,-1).map(([p,n])=>link(urlFor(p),n)).join(' › ')}</nav><main><h1>${esc(title)}</h1><p>${esc(desc)}</p>${body}</main>
<footer>${footer}</footer></body></html>`;
    const dir=path.join(out,decodeURIComponent(key));
    await mkdir(dir,{recursive:true});
    await writeFile(path.join(dir,'index.html'),html);
  }

  async function faqPage({route,title,description,entries,intro='',parents=[]}){
    if(!entries.length || entries.some(([q,a])=>!q?.trim()||!a?.trim())) throw Error('Empty FAQ');
    const body=entries.map(([q,a])=>'<h2>'+esc(q)+'</h2><p>'+esc(a)+'</p>').join('');
    const mainEntity=entries.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}));
    await page(route,title,description,intro+body,parents,[{'@type':'FAQPage',mainEntity}]);
  }

  async function finish({summary,links=[],note='',robots='User-agent: *\nAllow: /',chunkSize=20000}={}) {
    if(!urls.size || !Number.isInteger(chunkSize) || chunkSize<1 || chunkSize>20000) throw Error('Invalid sitemap size');
    await mkdir(out,{recursive:true});
    const xml=(tag,items)=>'<?xml version="1.0" encoding="UTF-8"?>\n<'+tag+
      ' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+items.join('\n')+'\n</'+tag+'>\n';
    const rows=[...urls].sort().map(key=>'<url><loc>'+base+key+'</loc></url>');
    if(rows.length>chunkSize*50000) throw Error('Too many sitemap shards');
    const shards=[];
    for(let i=0;i<rows.length;i+=chunkSize){
      const file=rows.length<=chunkSize?'sitemap.xml':'sitemap-'+(shards.length+1)+'.xml';
      await writeFile(path.join(out,file),xml('urlset',rows.slice(i,i+chunkSize)));
      shards.push('<sitemap><loc>'+base+file+'</loc></sitemap>');
    }
    if(shards.length>1) await writeFile(path.join(out,'sitemap.xml'),xml('sitemapindex',shards));
    if(robots!==false && origin.pathname==='/') {
      await writeFile(path.join(out,'robots.txt'),robots.trim()+'\n\nSitemap: '+base+'sitemap.xml\n');
    }
    if(summary){
      const refs=links.map(([route,label])=>{
        const url=route.startsWith('https://')?new URL(route).href:urlFor(route);
        return '- ['+label+']('+url+')';
      });
      await writeFile(path.join(out,'llms.txt'),['# '+name,'','> '+summary,'',...refs,'',note,''].join('\n'));
    }
    return {count:urls.size,shards:shards.length};
  }
  return {page,faqPage,list,urlFor,finish};
}
