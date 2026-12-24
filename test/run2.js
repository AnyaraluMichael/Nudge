const {_electron}=require('playwright-core'),{execSync}=require('child_process'),fs=require('fs');
const sh=(c)=>execSync(c).toString(), wait=(n)=>new Promise(r=>setTimeout(r,n)),H=36e5,now=Date.now();
(async()=>{
 fs.rmSync('/tmp/nd2',{recursive:true,force:true});fs.mkdirSync('/tmp/nd2');
 const T=(o)=>({text:o.title,repeat:null,due:null,snooze:null,ringing:false,touched:now,...o});
 fs.writeFileSync('/tmp/nd2/reminders.json',JSON.stringify({tasks:[T({id:'a',title:'Missed while laptop was off',due:now-26*H}),T({id:'b',title:'Vitamins',due:now-26*H,repeat:{unit:'day',n:1}}),T({id:'c',title:'Loose task',touched:now-3*H})],settings:{}}));
 const a=await _electron.launch({executablePath:require('electron'),args:['.','--no-sandbox','--user-data-dir=/tmp/nd2']});
 const p=await a.firstWindow();p.on('pageerror',e=>console.log('ERR',e));await wait(1500);
 await p.evaluate(()=>{document.body.style.background='#8fa0b3'});await p.screenshot({path:'shots/11.png'});
 const f=()=>JSON.parse(fs.readFileSync('/tmp/nd2/reminders.json')).tasks;
 console.log('ringing after relaunch',f().map(t=>t.title+':'+t.ringing));
 for(let i=0;i<3;i++){await p.click('#done');await wait(300)}
 console.log('left',f().map(t=>t.title+' '+new Date(t.due)));
 await p.evaluate(()=>nudge.send('snooze',{id:'b',by:'tomorrow'}));await wait(300);console.log('snoozed to',new Date(f()[0].snooze)+'');
 // clicks below the pill reach the window underneath; clicks on the pill do not
 await a.evaluate(async({BrowserWindow})=>{const w=new BrowserWindow({x:300,y:0,width:700,height:600,frame:false});await w.loadURL('data:text/html,<body style="height:600px" onclick="document.title=1+ +document.title">');global.under=w;BrowserWindow.getAllWindows().find(x=>x!==w).moveTop()});
 await wait(500);const n=()=>a.evaluate(()=>global.under.webContents.executeJavaScript('+document.title'));
 const click=(x,y)=>sh(`xdotool mousemove ${x} ${y} sleep 0.35 click 1`);
 click(640,300);await wait(300);const c1=await n();await a.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(x=>x!==global.under).moveTop());await wait(300);click(640,28);await wait(700);console.log('through',c1,'on pill',await n(),'open:',await p.evaluate(()=>document.getElementById('island').dataset.mode));
 click(640,560);await wait(700);console.log('clicked away:',await p.evaluate(()=>document.getElementById('island').dataset.mode));
 await a.evaluate(({app})=>app.exit());
})().catch(e=>{console.log(e);process.exit(1)});
