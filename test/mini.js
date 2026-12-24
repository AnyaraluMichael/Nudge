const {_electron}=require('playwright-core');const wait=(n)=>new Promise(r=>setTimeout(r,n));
(async()=>{const a=await _electron.launch({executablePath:'dist/linux-unpacked/nudge',args:['--no-sandbox','--user-data-dir='+require('fs').mkdtempSync('/tmp/nd-')]});// no microphone here
 const p=await a.firstWindow();p.on('pageerror',e=>console.log('PAGE',String(e)));await p.evaluate(()=>{document.body.style.background='#8fa0b3'});await wait(3000);
 const send=(t,x)=>a.evaluate(({BrowserWindow},[t,x])=>BrowserWindow.getAllWindows()[0].webContents.send('nudge',t,x),[t,x]);
 console.log('mic warning:',await p.evaluate(()=>[document.getElementById('pillMic').className,document.getElementById('pillMic').title]));await p.screenshot({path:'shots/m1.png'});
 await send('update',{v:'1.6.0'});await wait(900);await p.screenshot({path:'shots/m2.png'});console.log(await p.evaluate(()=>document.getElementById('heard').innerText.replace(/\n+/g,' / ')));await p.click('#hUndo');await wait(600);console.log('later →',await p.evaluate(()=>document.getElementById('island').dataset.mode));
 await a.evaluate(({app})=>app.exit());process.exit()})().catch(e=>{console.log(e);process.exit(1)});
