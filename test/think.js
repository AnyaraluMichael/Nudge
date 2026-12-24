const {_electron}=require('playwright-core'),fs=require('fs'),mock=require('./mock');const wait=(n)=>new Promise(r=>setTimeout(r,n));
(async()=>{mock.start(8123);fs.rmSync('/tmp/nd4',{recursive:true,force:true});
 const a=await _electron.launch({executablePath:require('electron'),env:{...process.env,NUDGE_TEST_API:'http://127.0.0.1:8123/v1/messages'},args:['.','--no-sandbox','--password-store=basic','--user-data-dir=/tmp/nd4','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/home/claude/island/test/hey-michael.wav%noloop']});
 a.process().stderr.on('data',d=>{if(/claude|speech|TypeError|Error:/i.test(d)&&!/dbus|NODE_OPTION|gpu|atom_cache/i.test(d))console.log('ERR',String(d).slice(0,300))});
 const p=await a.firstWindow();p.on('pageerror',e=>console.log('PAGE',String(e)));await p.evaluate(()=>{document.body.style.background='#8fa0b3'});
 const M=()=>p.evaluate(()=>document.getElementById('island').dataset.mode),shot=(n)=>p.screenshot({path:`shots/t-${n}.png`});await wait(1500);await shot('0');
 const until=async(m,t=30000)=>{const s=Date.now();while(!m.includes(await M())){if(Date.now()-s>t)return'timeout in '+await M();await wait(50)}return await M()};
 console.log('woken by voice:',await until(['voice']));await wait(700);await shot('1');console.log(await until(['heard','pill']),'|',await p.evaluate(()=>document.getElementById('heard').innerText.replace(/\n+/g,' / ')));await wait(600);await shot('2');
 // connect
 await a.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.send('nudge','link'));await wait(700);await shot('3');
 await p.fill('#lKey','sk-ant-wrong-aaaaaaaaaaaaaaaaaaaaaaaa');await p.click('#lGo');await wait(700);console.log('bad key:',await p.textContent('#lMsg'),fs.existsSync('/tmp/nd4/claude.key'));
 await p.fill('#lKey','sk-ant-good-aaaaaaaaaaaaaaaaaaaaaaaaa');await p.click('#lGo');await wait(900);console.log('good key:',await M(),await p.evaluate(()=>document.getElementById('heard').innerText.replace(/\n+/g,' / ')),'stored plain?',fs.existsSync('/tmp/nd4/claude.key')?fs.readFileSync('/tmp/nd4/claude.key').includes('sk-ant'):'no file');
 // drive the thinking step as if the words had just been transcribed
 const say=async(t,n)=>{await p.evaluate(()=>document.querySelector('#hMore').click());await wait(500);await a.evaluate(({BrowserWindow},t)=>BrowserWindow.getAllWindows()[0].webContents.send('nudge','text',{text:t}),t);await wait(1500);await shot(n);console.log(t,'→',await M(),'|',await p.evaluate(()=>document.getElementById('heard').innerText.replace(/\n+/g,' / ')))};
 await say('What should I do first today?','4');await say('Break it into steps','5');await say('move mum to tomorrow at six','6');await say('overload call Ada at 5','7');await say('overload what do I have today','8');
 console.log(JSON.parse(fs.readFileSync('/tmp/nd4/reminders.json')).tasks.map(t=>t.title+' '+(t.due?new Date(t.due).toString().slice(0,21):'-')));
 console.log('history sent:',mock.seen.at(-1).body.messages.length,'headers',mock.seen.at(-1).headers['anthropic-version'],mock.seen.at(-1).body.model);
 await a.evaluate(({app})=>app.exit());process.exit()})().catch(e=>{console.log(e);process.exit(1)});
