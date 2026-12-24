const {_electron}=require('playwright-core'),{execSync}=require('child_process'),fs=require('fs');
const sh=(c)=>execSync(c).toString(), wait=(n)=>new Promise(r=>setTimeout(r,n));
(async()=>{
 fs.rmSync('/tmp/nd',{recursive:true,force:true});
 sh('xsetroot -solid "#7d8fa3" 2>/dev/null || true');
 const a=await _electron.launch({executablePath:require('electron'),args:['.','--no-sandbox','--user-data-dir=/tmp/nd']});
 const p=await a.firstWindow();p.on('pageerror',e=>console.log('ERR',e));p.on('console',m=>console.log('LOG',m.text()));
 await p.evaluate(()=>{document.body.style.background='#8fa0b3'});await wait(1200);
 const shot=(n)=>p.screenshot({path:`shots/${n}.png`});
 const B=()=>a.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].getBounds());
 console.log('start',await B());await shot('1-empty');
 let b=await B(); const click=(x,y)=>sh(`xdotool mousemove ${x} ${y} sleep 0.3 click 1`);
 click(b.x+220,b.y+34);await wait(900);await shot('2-panel-empty');
 for(const t of ['Remind me to send the Golvia screens tomorrow at 9','drink water every 2 hours','call mum at 11pm','Buy a new laptop charger'])
  {await p.fill('#input',t);await wait(100);if(t[0]=='d')await shot('3-typing');await p.keyboard.press('Enter');await wait(150)}
 await wait(1600);await shot('4-panel');
 await p.keyboard.press('Escape');await wait(700);await shot('5-pill');
 // make two due
 const f=()=>JSON.parse(fs.readFileSync('/tmp/nd/reminders.json'));
 await p.evaluate(()=>{nudge.send('add',{title:'Stretch and rest your eyes',text:'x',due:Date.now()+1500,repeat:null});nudge.send('add',{title:'Send Tobi the updated portfolio link before the call',text:'y',due:Date.now()+1500,repeat:null})});
 await wait(3000);await shot('6-alert-ring');await wait(3000);await shot('7-alert');
 b=await B();let r=await p.evaluate(()=>{const q=document.getElementById('done').getBoundingClientRect();return[q.x+q.width/2,q.y+20]});
 click(b.x+r[0],b.y+r[1]);await wait(700);await shot('8-after-done');
 r=await p.evaluate(()=>{const q=document.querySelector('[data-snooze="10"]').getBoundingClientRect();return[q.x+q.width/2,q.y+q.height/2]});
 click(b.x+r[0],b.y+r[1]);await wait(900);await shot('9-pill');
 console.log(f().tasks.map(t=>[t.title,t.ringing,t.due&&new Date(t.due).toString().slice(0,21),t.snooze&&new Date(t.snooze).toString().slice(0,21)].join(' | ')).join('\n'));
 // drag to bottom right
 b=await B();sh(`xdotool mousemove ${b.x+220} ${b.y+34} sleep 0.3 mousedown 1 sleep 0.05 mousemove_relative 60 60 sleep 0.1 mousemove 1270 790 sleep 0.3 mouseup 1`);await wait(600);
 console.log('dragged',await B(),f().settings.pos);b=await B();
 click(b.x+220,b.y+34);await wait(1200);console.log('open near corner',await B(),await p.evaluate(()=>document.getElementById('panel').offsetHeight));
 await p.keyboard.press('Escape');await wait(900);console.log('closed',await B());
 b=await B();sh(`xdotool mousemove ${b.x+220} ${b.y+34} sleep 0.3 mousedown 1 sleep 0.05 mousemove_relative -- -20 -20 sleep 0.1 mousemove 655 25 sleep 0.3 mouseup 1`);await wait(900);console.log('snapped',await B(),f().settings.pos);
 await p.evaluate(()=>{nudge.send('open')});
 // tick + undo
 await p.evaluate(()=>document.getElementById('pill').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'})));await wait(500);const n=f().tasks.length;
 await p.click('.check');await wait(700);await shot('10-undo');const m=f().tasks.length;await p.click('#undoBtn');await wait(300);console.log('undo',n,m,f().tasks.length);
 await a.evaluate(({app})=>app.exit());
})().catch(e=>{console.log(e);process.exit(1)});
