const {chromium}=require('C:/Users/A Fee/Desktop/Workspace/toeic-progress/node_modules/@playwright/test');
const path=require('path'),fs=require('fs');
(async()=>{
 const src=fs.readFileSync(path.join(__dirname,'../dot3-2026-12-06/mockup-dot3.html'),'utf8');
 const soc=src.match(/<svg viewBox="0 0 240 260"[\s\S]*?<\/svg>/)[0];
 let html=fs.readFileSync(path.join(__dirname,'tpl.html'),'utf8');
 const part=n=>html.match(new RegExp('<!--'+n+'-->([^]*?)<!--/'+n+'-->'))[1];
 const flame=part('FLAME');
 const stones=(tpl,o)=>tpl.replace(/\{\{s(\d)\}\}/g,(_,k)=>o[k]);
 const S=part('STONES');
 const dots=(n,t)=>['T2','T3','T4','T5','T6','T7','CN'].map((d,i)=>{const f=[1,1,0,1,1,1,1][i]&&(n===6||i<5);return `<span class="${f?'f':''}"><i>${f?'✓':''}</i>${d}</span>`}).join('');
 const mini=()=>[1,1,0,1,1,1,1].map(f=>`<i class="${f?'f':''}">${f?'✓':''}</i>`).join('');
 html=html.replace('{{STONES1}}',stones(S,{0:256,1:262,2:244,3:230}))
  .split('{{STONES2}}').join(stones(S,{0:288,1:294,2:262,3:238}))
  .replace('{{STONES3}}',stones(S,{0:340,1:346,2:314,3:290}))
  .replace('{{DOTS6}}',dots(6)).replace('{{DOTS7}}',mini());
 for(const k of ['HERO','HEROB','NAV'])html=html.split('{{'+k+'}}').join(part(k));
 html=html.split('{{FLAME}}').join(flame).split('{{SOC}}').join(soc);
 html=html.replace(/<div hidden>[^]*?<\/div>\n\n<div class="row">/,'<div class="row">');
 fs.writeFileSync(path.join(__dirname,'mockup-today-calm.html'),html);
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1860,height:1000},deviceScaleFactor:1});
 await p.goto('file:///'+path.join(__dirname,'mockup-today-calm.html').split(path.sep).join('/'));
 await p.waitForTimeout(1500);
 await p.screenshot({path:path.join(__dirname,'mockup-today-calm.png'),fullPage:true});
 await b.close();
})();
