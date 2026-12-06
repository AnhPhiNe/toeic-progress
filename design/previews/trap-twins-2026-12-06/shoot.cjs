const {chromium}=require('C:/Users/A Fee/Desktop/Workspace/toeic-progress/node_modules/@playwright/test');
const path=require('path'),fs=require('fs');
(async()=>{
 const src=fs.readFileSync(path.join(__dirname,'../dot3-2026-12-06/mockup-dot3.html'),'utf8');
 const soc=src.match(/<svg viewBox="0 0 240 260"[\s\S]*?<\/svg>/)[0];
 const html=fs.readFileSync(path.join(__dirname,'tpl.html'),'utf8').split('{{SOC}}').join(soc);
 fs.writeFileSync(path.join(__dirname,'mockup-trap.html'),html);
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1400,height:900}});
 await p.goto('file:///'+path.join(__dirname,'mockup-trap.html').replace(/\\/g,'/'));
 await p.waitForTimeout(1500);
 await p.screenshot({path:path.join(__dirname,'mockup-trap.png'),fullPage:true});
 await b.close();
})();
