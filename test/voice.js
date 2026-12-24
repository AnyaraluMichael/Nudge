const {_electron}=require('playwright-core'),{execSync}=require('child_process'),fs=require('fs');const wait=(n)=>new Promise(r=>setTimeout(r,n));
const sh=(c)=>execSync(c).toString();
(async()=>{for(const [k,wav] of [[1,'/tmp/v1.wav'],[2,'/tmp/v2.wav']]){
 if(k===1)fs.rmSync('/tmp/nd3',{recursive:true,force:true});
 const a=await _electron.launch({executablePath:require('electron'),args:['.','--no-sandbox','--user-data-dir=/tmp/nd3','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',`--use-file-for-fake-audio-capture=${wav}%noloop`]});
 a.process().stderr.on('data',d=>{if(/speech|Error/i.test(d)&&!/dbus|NODE_OPTION|gpu/i.test(d))console.log('ERR',String(d).slice(0,300))});
 const p=await a.firstWindow();p.on('pageerror',e=>console.log('PAGE',e));await wait(1500);await p.evaluate(()=>{document.body.style.background='#8fa0b3'});
 const M=()=>p.evaluate(()=>document.getElementById('island').dataset.mode);
 if(k===1)await p.screenshot({path:'shots/v0.png'});
 const t=Date.now();sh('xdotool key ctrl+alt+space');await wait(2600);await p.screenshot({path:`shots/v${k}-listen.png`});
 let seen=0;while(!['heard','pill'].includes(await M())&&Date.now()-t<30000){if(!seen&&await p.evaluate(()=>document.getElementById('voice').classList.contains('thinking'))){seen=Date.now();await wait(120);await p.screenshot({path:`shots/v${k}-think.png`})}await wait(60)}
 console.log(k,await M(),'after',Date.now()-t,'ms; writing took',Date.now()-seen,'|',await p.evaluate(()=>document.getElementById('heard').innerText.replace(/\n+/g,' / ')));await wait(700);await p.screenshot({path:`shots/v${k}-heard.png`});
 await wait(9500);console.log('then',await M());
 if(k===2){
  await p.evaluate(()=>nudge.send('sort','mine'));sh('xdotool key ctrl+alt+n');await wait(600);await p.screenshot({path:'shots/v3-mine.png'});
  const T=()=>p.evaluate(()=>[...document.querySelectorAll('#list strong')].map(x=>x.textContent));console.log('before',await T());
  const h=await p.evaluate(()=>[...document.querySelectorAll('.handle')].map(x=>{const r=x.getBoundingClientRect();return[r.x+12,r.y+18]}));
  await p.mouse.move(...h[3]);await p.mouse.down();await p.mouse.move(h[3][0],h[3][1]-40);await p.mouse.move(h[0][0],h[0][1]+4);await wait(300);await p.screenshot({path:'shots/v4-drag.png'});await p.mouse.up();await wait(300);console.log('after ',await T(),JSON.parse(fs.readFileSync('/tmp/nd3/reminders.json')).tasks.map(t=>t.title));
  await p.evaluate(()=>nudge.send('sort','time'));await wait(200);console.log('time  ',await T());
  await p.keyboard.press('Escape');await p.evaluate(()=>nudge.send('add',{title:'Submit my assignment',text:'x',due:Date.now()+800,repeat:null}));await wait(3500);await p.screenshot({path:'shots/v5-alert.png'});
  await a.evaluate(({Menu})=>0);
 }
 await a.evaluate(({app})=>app.exit());}
})().catch(e=>{console.log(e);process.exit(1)});
