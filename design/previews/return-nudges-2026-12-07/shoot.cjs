const {chromium}=require('C:/Users/A Fee/Desktop/Workspace/toeic-progress/node_modules/@playwright/test');
const path=require('path'),fs=require('fs');
(async()=>{
 const src=fs.readFileSync(path.join(__dirname,'../dot3-2026-12-06/mockup-dot3.html'),'utf8');
 const soc=src.match(/<svg viewBox="0 0 240 260"[\s\S]*?<\/svg>/)[0];
 const icon='data:image/svg+xml;base64,'+fs.readFileSync(path.join(__dirname,'../../../frontend/public/icon.svg')).toString('base64');
 let html=fs.readFileSync(path.join(__dirname,'tpl.html'),'utf8');
 const part=n=>html.match(new RegExp('<!--'+n+'-->([^]*?)<!--/'+n+'-->'))[1];
 html=html.split('{{TODAY}}').join(part('TODAY')).split('{{SHOT}}').join(part('SHOT')).split('{{SOC}}').join(soc).split('{{ICON}}').join(icon);
 fs.writeFileSync(path.join(__dirname,'mockup-return.html'),html);
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1400,height:900},deviceScaleFactor:1});
 await p.goto('file:///'+path.join(__dirname,'mockup-return.html').split(path.sep).join('/'));
 await p.waitForTimeout(1500);
 await p.screenshot({path:path.join(__dirname,'mockup-return.png'),fullPage:true});
 await b.close();
})();
