const {parse,parseMany}=require('../src/parse');const at=(h,m)=>new Date(2026,11,24,h,m).getTime(),now=at(7,45);
const f=(t)=>t?new Date(t).toString().slice(0,21).replace(' 2026',''):'-';let bad=0;
const T=(t,title,due,n=now)=>{const p=parse(t,n),ok=p.title===title&&f(p.due)===due;if(!ok){bad++;console.log('✗',t,'→',p.title,'|',f(p.due),'  want',title,'|',due)}};
T('Remind me about this by 12.','This','Thu Dec 24 12:00');T('Remind me to submit the assignment by 12','Submit the assignment','Thu Dec 24 12:00');
T('Remind me to sleep by 12','Sleep','Fri Dec 25 00:00',at(21,0));T('Remind me by twelve to eat','Eat','Thu Dec 24 12:00');
T('Remind me to call Ada at five thirty','Call Ada','Thu Dec 24 17:30');T('Remind me at half past two to pray','Pray','Thu Dec 24 14:30');
T('Send the report at quarter to four.','Send the report','Thu Dec 24 15:45');T('Remind me in twenty minutes to check the rice.','Check the rice','Thu Dec 24 08:05');
T('Remind me to buy bread at 5.30 p.m.','Buy bread','Thu Dec 24 17:30');T("remind me by 5 o'clock to leave",'Leave','Thu Dec 24 17:00');
T('Remind me tomorrow by 10 to call the bank','Call the bank','Fri Dec 25 10:00');T('Remind me to pray at midnight','Pray','Fri Dec 25 00:00');
T('remind me in an hour and a half to stretch','Stretch','Thu Dec 24 09:15');T('Remind me on the twenty eighth to pay rent','Pay rent','Mon Dec 28 09:00');
T('Meeting with John at 3.','Meeting with John','Thu Dec 24 15:00');T('Okay so I need to finish my assignment by Friday','Finish my assignment','Fri Dec 25 09:00');
T('I have to call my mum by six in the evening','Call my mum','Thu Dec 24 18:00');T('um, can you please remind me to take my drugs at 8 a.m. tomorrow','Take my drugs','Fri Dec 25 08:00');
T('Buy two bags of rice','Buy two bags of rice','-');T('Read by candlelight','Read by candlelight','-');T('Invite five people','Invite five people','-');
T('Email Tobi at nine thirty a.m.','Email Tobi','Thu Dec 24 09:30');T('Stand up at 10 past 9','Stand up','Thu Dec 24 09:10');T('Set a reminder to charge my phone tonight','Charge my phone','Thu Dec 24 20:00');
T('call mum at 5pm','Call mum','Thu Dec 24 17:00');T('gym at 17:30','Gym','Thu Dec 24 17:30');T('Finish chapter two by nine','Finish chapter two','Thu Dec 24 09:00');
T('Remind me to send the invoice next week Tuesday by 2','Send the invoice','Tue Dec 29 14:00');T('Remind me at 12 noon to send the file','Send the file','Thu Dec 24 12:00');
T('Take vitamins every day by 8','Take vitamins','Thu Dec 24 08:00');T('Submit it in two hours','Submit it','Thu Dec 24 09:45');T('Remind me to join the call at twelve fifteen','Join the call','Thu Dec 24 12:15');
for(const [t,n] of [['Remind me to call mum at 5, and submit the assignment by 12. Also buy milk.',3],['Call mum at 5 p.m. Submit the assignment by 12.',2],['Remind me about this by 12. It\'s about the Golvia assignment.',1],['Buy rice, beans and eggs',1],['I need to send the invoice by 10 and call Ada by 11 and gym at 6',3],['Remind me to send the logo and the icons to Tobi by 4',1],['Thank you.',0],['Remind me to wash the car and also remind me to fuel it tomorrow',2]])
{const r=parseMany(t,now);if(r.length!==n)bad++;console.log(r.length===n?'✓':'✗',t,'→',r.map(p=>p.title+' ['+f(p.due)+']').join(' + '))}
console.log(bad?bad+' wrong':'all right');
