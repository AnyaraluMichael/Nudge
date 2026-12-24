// A stand-in for the Claude API so the app's side can be tested without a real key.
const http=require('http');const pad=n=>String(n).padStart(2,'0');exports.seen=[];
exports.start=(port)=>http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{const j=JSON.parse(b);exports.seen.push({headers:q.headers,body:j});const send=(c,o)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(o))};
 if(q.headers['x-api-key'].includes('wrong'))return send(401,{error:{message:'invalid x-api-key'}});
 const t=j.messages.at(-1).content;if(t==='Say ok')return send(200,{content:[{type:'text',text:'ok'}]});if(/overload/.test(t))return send(529,{error:{message:'Overloaded'}});
 const list=JSON.parse(j.system.match(/\(JSON\):\n(\[.*\])/)[1]);const d=new Date(Date.now()+864e5),T=`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;const add=(title,due,o={})=>({action:'add',id:'',title,due,repeat:'none',every:1,days:[],...o});let o;
 if(/first/.test(t))o={reply:'Start with the assignment. It’s due at noon and it’s the only thing with a hard deadline. Call your mum after, while you take a break.',changes:[]};
 else if(/steps/.test(t))o={reply:'I split it into three so you’re not doing it all the night before.',changes:[add('Outline the assignment',T+'T09:00'),add('Write the first draft',T+'T14:00'),add('Proofread and submit',T+'T18:30')]};
 else if(/move/.test(t))o={reply:'',changes:[{action:'update',id:list[0].id,title:'',due:T+'T18:00',repeat:'',every:1,days:[]},{action:'done',id:'made-up',title:'',due:'',repeat:'',every:1,days:[]}]};
 else o={reply:'',changes:[add('Submit my assignment',T+'T12:00')]};
 send(200,{content:[{type:'thinking',thinking:'hm'},{type:'text',text:JSON.stringify(o)}]})})}).listen(port);
