import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {replaceNavigation} from './shared-navigation.mjs';
import {salesPromotion} from './homepage-sales.mjs';
const require=createRequire(import.meta.url),sharp=require('sharp');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'dist');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const json=name=>JSON.parse(read(name));
const dataFiles=['hastar','hastar-alla','nyheter','startkommentarer','hastar-till-salu','personal','public-content'];
const publicData=Object.fromEntries(dataFiles.map(name=>[name,json('data/'+name+'.json')]));
const pages=['index.html','hastar.html','hastprofil.html','hastar-till-salu.html','nyheter.html','startkommentarer.html','personal.html','anlaggning.html','om-tranaren.html','kontakt.html','integritetspolicy.html'];
const htmlFiles=new Map(pages.map(name=>[name,read(name)]));
htmlFiles.set('index.html',htmlFiles.get('index.html').replace('<!-- SALE_PROMOTION -->',salesPromotion(publicData['hastar-till-salu'].hastar)));
const hasSales=publicData['hastar-till-salu'].hastar.some(s=>s.status==='available'||s.status==='reserved');
const salesLink=hasSales?'<aside class="horse-sales-note"><p>Intresserad av en häst eller andel?</p><a href="/hastar-till-salu">Se aktuella annonser →</a></aside>':'';
htmlFiles.set('hastar.html',htmlFiles.get('hastar.html').replace('<!-- HORSE_SALES_LINK -->',salesLink));
for(const news of publicData.nyheter.nyheter){const name='nyheter/'+news.slug+'/index.html';htmlFiles.set(name,read(name));}
// Build from an allowlist into a clean directory. Never copy the repository root.
fs.rmSync(output,{recursive:true,force:true});fs.mkdirSync(output,{recursive:true});
const write=(name,value)=>{const target=path.join(output,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,value);};
const copy=name=>write(name,fs.readFileSync(path.join(root,name)));
const assets=new Set();
function addAsset(value){
 if(typeof value!=='string')return;
 let name=value;
 if(/^https?:/.test(name)){const u=new URL(name);if(!u.hostname.endsWith('stallzebjonasson.se')&&!u.hostname.endsWith('netlify.app'))return;name=u.pathname;}
 try{name=decodeURIComponent(name).replace(/^\//,'');}catch{return;}
 if(!/\.(?:jpe?g|png|webp|gif|svg|ico)$/i.test(name)||name.includes('..'))return;
 const file=path.resolve(root,name);if(!file.startsWith(root+path.sep))return;
 if(fs.existsSync(file)&&fs.statSync(file).isFile())assets.add(name);
}
function collect(value){if(typeof value==='string')addAsset(value);else if(Array.isArray(value))value.forEach(collect);else if(value&&typeof value==='object')Object.values(value).forEach(collect);}
Object.values(publicData).forEach(collect);
for(const text of [...htmlFiles.values(),read('style.css')]){
 for(const match of text.matchAll(/(?:https?:\/\/[^\s"'<>`{}()]+|\/?[\w/%+.-]+)\.(?:jpe?g|png|webp|gif|svg|ico)\b/gi))addAsset(match[0]);
}
for(const name of ['favicon.ico','apple-touch-icon.png'])addAsset(name);
const manifest={};let originalBytes=0,optimizedBytes=0;
for(const name of assets){
 copy(name);
 // Keep logos and icons byte-for-byte; preserve photographs' full framing.
 if(!/\.(?:jpe?g|png|webp)$/i.test(name)||/logo|logga|icon/i.test(name))continue;
 const bytes=fs.readFileSync(path.join(root,name));
 const image=sharp(bytes).rotate();const meta=await image.metadata();
 if(meta.pages>1)continue;
 const width=meta.autoOrient?.width||([5,6,7,8].includes(meta.orientation)?meta.height:meta.width);
 const hash=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);
 const widths=[...new Set([480,960,1600].map(w=>Math.min(w,width)))].sort((a,b)=>a-b);
 const variants=[];
 for(const w of widths){const file='media/'+hash+'-'+w+'.webp';const result=await sharp(bytes).rotate().resize({width:w,withoutEnlargement:true}).webp({quality:84,alphaQuality:100}).toBuffer();write(file,result);variants.push({url:'/'+file,width:w,bytes:result.length});}
 const fallback=variants.find(v=>v.width>=960)||variants.at(-1);
 manifest['/'+name]={fallback:fallback.url,srcset:variants.map(v=>v.url+' '+v.width+'w').join(', ')};
 originalBytes+=bytes.length;optimizedBytes+=fallback.bytes;
}
const siteOrigin=process.env.CONTEXT==='production'
 ? 'https://stallzebjonasson.se'
 : new URL(process.env.DEPLOY_PRIME_URL||'https://codex-admin-v2--stallzebjonasson.netlify.app').origin;
const escapeMeta=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const horseRoutes=[];
for(const horse of publicData['hastar-alla'].hastar){
 const route='/hastar/'+horse.slug;
 const url=siteOrigin+route;
 const title=horse.namn+' – Stall Zeb Jonasson';
 const description=[horse.alder,horse.kon,horse.far&&'efter '+horse.far].filter(Boolean).join(' · ')||'Hästprofil hos Stall Zeb Jonasson';
 let source;
 try{source=decodeURIComponent(horse.bild||'').replace(/^\//,'');}catch{source='';}
 if(!assets.has(source))source='hero2.jpg';
 const bytes=fs.readFileSync(path.join(root,source));
 const version=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);
 const imageFile='media/horse-share-'+version+'.jpg';
 if(!fs.existsSync(path.join(output,imageFile))){
  write(imageFile,await sharp(bytes).rotate().resize(1200,630,{fit:'contain',background:'#0d141d'}).flatten({background:'#0d141d'}).jpeg({quality:88}).toBuffer());
 }
 const image=siteOrigin+'/'+imageFile;
 const properties={'og:type':'website','og:site_name':'Stall Zeb Jonasson','og:title':title,'og:description':description,'og:url':url,'og:image':image,'og:image:width':'1200','og:image:height':'630','og:image:alt':source==='hero2.jpg'?'Stall Zeb Jonasson':horse.namn};
 const metadata=Object.entries(properties).map(([key,value])=>'<meta property="'+key+'" content="'+escapeMeta(value)+'">').join('')
  +'<meta name="description" content="'+escapeMeta(description)+'"><link rel="canonical" href="'+escapeMeta(url)+'"><meta name="twitter:card" content="summary_large_image">';
 const file=route.slice(1)+'/index.html';
 htmlFiles.set(file,htmlFiles.get('hastprofil.html').replace(/<title>[^<]*<\/title>/,()=>'<title>'+escapeMeta(title)+'</title>'+metadata));
 horseRoutes.push(route+' /'+file+' 200!',route+'/ /'+file+' 200!');
 for(const alias of horse.aliases||[])horseRoutes.push('/hastar/'+alias+' '+route+' 301!','/hastar/'+alias+'/ '+route+' 301!');
}
function transformImage(tag){
 const match=tag.match(/\bsrc=["']([^"']+)["']/i);if(!match||match[1].includes('${'))return tag;
 const key='/'+match[1].replace(/^\//,'');const image=manifest[key];
 if(image)tag=tag.replace(match[0],`src="${image.fallback}" srcset="${image.srcset}" sizes="(max-width: 800px) 100vw, 50vw"`);
 if(!/\bdecoding=/.test(tag))tag=tag.replace(/>$/,' decoding="async">');
 if(!/\bloading=/.test(tag))tag=tag.replace(/>$/,/logo|hero2|hero\.png/.test(key)?' loading="eager">':' loading="lazy">');
 if(key==='/hero2.jpg')tag=tag.replace(/>$/,' fetchpriority="high">');
 return tag;
}
const sharedFooter = "<footer class=\"site-footer\" aria-label=\"Sidfot\"><div class=\"footer-logo\">Stall Zeb Jonasson</div><div class=\"footer-social\"><a href=\"https://www.facebook.com/profile.php?id=61587063060922&locale=sv_SE\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"Facebook\"><svg viewBox=\"0 0 24 24\" xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.885v2.27h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z\"/></svg></a><a href=\"https://www.instagram.com/stallzebjonasson/\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"Instagram\"><svg viewBox=\"0 0 24 24\" xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z\"/></svg></a></div><div class=\"footer-copy\">© 2026 Stall Zeb Jonasson. Alla rättigheter förbehållna. · <a href=\"/integritetspolicy\" style=\"color:var(--white-dim);text-decoration:none\">Integritetspolicy</a></div></footer>";
function ensureSocialLinks(html) {
 const footer = /<footer\b[^>]*>[\s\S]*?<\/footer>/i;
 if (footer.test(html)) return html.replace(footer, () => sharedFooter);
 return html.replace(/<\/body>/i, () => sharedFooter + '</body>');
}
for(const [name,original] of htmlFiles){
 const page=name==='hastprofil.html'||name.startsWith('hastar/')?'horse-profile':name.replace(/\.html$/,'');
 const html=ensureSocialLinks(replaceNavigation(original,name)).replace(/<body\b/, '<body data-page="'+page+'"').replace(/<img\b[^>]*>/gi,transformImage).replace('</head>','<script src="/image-manifest.js"></script><script src="/public-images.js"></script><script src="/gallery.js"></script><link rel="stylesheet" href="/public-layout.css"><link rel="stylesheet" href="/navigation.css"><script src="/navigation.js" defer></script></head>');
 write(name,html);
}
for(const [name,value] of Object.entries(publicData))write('data/'+name+'.json',JSON.stringify(value)+'\n');
for(const file of ['style.css','content-data.js','public-images.js','gallery.js','public-layout.css','navigation.js','navigation.css','sitemap.xml','robots.txt'])copy(file);
for(const file of ['index.html','admin.css','bootstrap.mjs','environment.mjs','gateway.mjs','projection.mjs','validation.mjs','local-drafts.mjs','ui.js','media.js','config.yml'])copy('admin/'+file);
write('_redirects',horseRoutes.join('\n')+'\n'+read('_redirects'));
write('image-manifest.js','window.publicImageManifest='+JSON.stringify(manifest)+';\n');
write('404.html',ensureSocialLinks('<!doctype html><html lang="sv"><meta charset="utf-8"><title>Sidan finns inte</title><link rel="stylesheet" href="/navigation.css"><body><h1>Sidan finns inte</h1><a href="/">Till startsidan</a></body></html>'));
write('_headers','/media/*\n  Cache-Control: public, max-age=31536000, immutable\n/data/*\n  Cache-Control: public, max-age=0, must-revalidate\n');
console.log(`Packaged ${htmlFiles.size} public pages, ${dataFiles.length} public data files and ${Object.keys(manifest).length} responsive images.`);
console.log(`Image fallbacks: ${(originalBytes/1048576).toFixed(1)} MB → ${(optimizedBytes/1048576).toFixed(1)} MB. Admin source data excluded.`);
