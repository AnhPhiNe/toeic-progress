const {chromium}=require('C:/Users/A Fee/Desktop/Workspace/toeic-progress/node_modules/@playwright/test');
const path=require('path');
(async()=>{
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1340,height:1000}});
 await p.goto('file:///'+path.join(__dirname,'tpl.html').split(path.sep).join('/'));await p.waitForTimeout(1500);
 for(const id of ['phone','desk']){
  await p.evaluate(id=>document.querySelectorAll('.page').forEach(e=>e.classList.toggle('on',e.id===id)),id);
  await p.waitForTimeout(200);
  await p.locator('#'+id).screenshot({path:path.join(__dirname,`mockup-${id}.png`)});
 }
 await b.close();
})();
