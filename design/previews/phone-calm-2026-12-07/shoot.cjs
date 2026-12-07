const {chromium}=require('C:/Users/A Fee/Desktop/Workspace/toeic-progress/node_modules/@playwright/test');
const path=require('path'),fs=require('fs');
(async()=>{
 const src=fs.readFileSync(path.join(__dirname,'../dot3-2026-12-06/mockup-dot3.html'),'utf8');
 const soc=src.match(/<svg viewBox="0 0 240 260"[\s\S]*?<\/svg>/)[0];
 const html=fs.readFileSync(path.join(__dirname,'tpl.html'),'utf8').split('{{SOC}}').join(soc);
 const out=path.join(__dirname,'mockup.html');fs.writeFileSync(out,html);
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1300,height:1000},deviceScaleFactor:1});
 await p.goto('file:///'+out.split(path.sep).join('/'));await p.waitForTimeout(1500);
 for(const id of ['detail','list','practice','badges']){
  await p.evaluate(id=>{document.querySelectorAll('.page').forEach(e=>e.classList.toggle('on',e.id===id))},id);
  await p.waitForTimeout(200);
  await p.locator('#'+id).screenshot({path:path.join(__dirname,`mockup-${id}.png`)});
 }
 await b.close();
})();
