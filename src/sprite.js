// Michael in pixels: 46 x 50 cells, soles on row 43. The head comes from his own artwork; body, arms and legs are posed for any of 8 directions.
export const HEADS={"S": [["........KKKK........", "......KKDHHDK.......", "...KK.KHHHHHKKK.....", "...KHKKDHHKDKDK.....", "....KDKKDKKKKKKK....", "...KKKKKKHHHHHHKK...", "..KDKDHDHHHHHHHHK...", "..KKDHHHHHHHHHDHHK..", "..KKHHHHKDHKKHHKHK..", "..KDHHHDDKKKKKHHDDK.", ".KDDDDKSSSSSTKDHKDKK", ".KKKKKTSSSSSSTKHKKKK", "...KKKTSSSSSSTKHKKK.", "...KTOSKKSSSSKKDKTK.", "...KSOSKKSSSSKKDKTK.", "...KKOSKKSSSSKKDKKK.", ".....KSSSSSSSKKDK...", "......KTSSSSTKKKK..."], 10], "SE": [[".......KKKK........", "......KKHHDK.......", "...KK.KHHHHKKK.....", "...KHKKDHHDKDK.....", "...KDHDKDKKKKKKK...", "...KKDDKKDHHHHHK...", ".KKHKKHHHHHHHHHHKK.", ".KDDKHHHHHDHHHHHHK.", "..KKHHHHHHDKHKDHHK.", "..KDHHHHHDDKDKKKHDK", ".KKDHKKDKKSSSSTKDHK", ".KKKDDKKKSSSSSSTKHK", "..KKKKKKKSSSSSSTKHK", "..KKKDSDKSKKSSSKKHK", "...KKSOOKSKKSSSKKDK", "....KKOOSSKKSSSKKDK", ".....KKTSSSSSSSSKK.", ".......KTSSSSTKKK.."], 10], "E": [["........KKK..........", ".......KDHHK.........", "...KK.KHHHHHKKK......", "...KK.KHHHDDKHK......", "...KHKKKDDKKKKKKK....", "...KKDDKKKDHHHHHDK...", ".KKHHDKKHHHHHHHHHHK..", ".KDDDKKHHHHHDDHHHHK..", "..KKKKHHHHHHHKKHKDDK.", "...KKHHHHHDDDDDKKKDK.", "..KDKDHDDDDDKSSSSTKK.", "..KKKKDDKKKKDSSSSSKK.", "...KKKKKKKKKBSSSSSKK.", "...KKKKKKSSKTSKKSSKK.", ".....KKKKSOKTSKKSSKK.", "......KKKTOSSSKKSSKK.", ".......KKKKTSSSSSSK..", ".......HHHHKKTSSSK..."], 9], "NW": [["........KKK.........", ".......KDHDK........", "....KKKHHHHHK.KK....", "....KHKDHHHDKKHK....", "....KKKKKDKKHHKK....", "..KKKKDDKKKHHHDK....", "..KKHHHHKHHHHHHDKK..", "..KDHHHHHHHKDKKKKK..", "..KHKHHHHHHHHKHHKK..", ".KHHKHHHHHHHHHHHDK..", ".KHHKDDDDHHHKHHDDKK.", ".KDHKDDKDDDDDKDDKKK.", "..KDDKKKKKKKKKKKKDK.", "..KDKKOSKKKKKKKKKK..", "..KKKKOOSKKKKKKK....", "...KKBOOSKKKKKK.....", "...KBSSSKKKKKKK....."], 11], "N": [[".........KKKK........", ".......KKHHHDK.......", "....KK.KHHHHHK.KK....", "....KHKKHHHHHKKHK....", ".....KDKKHHHDKDKK....", "....KKDDKDDDKKKKK....", "...KKHHHKKKKKHHHKKK..", "...KDHHHHHHHHKKHHKK..", "..KKHHHHHHHHHHHHHHK..", "..KKHHHHHHHHHHHHHHK..", ".KKDKHHDKDHHHKHHKDDK.", ".KKKDDDDKDDDDDDDKKKK.", "..KKKKKKKKKKKKKKKKK..", "...KDKKKKKKKKKKKDKK..", "...KTKKKKKKKKKKKTK...", "...KOKKKKKKKKKKKSK...", "....KBKKKKKKKKKBK...."], 10]};const PAL={K:[8,8,10],D:[42,41,46],H:[66,64,69],L:[92,90,96],S:[249,190,128],T:[214,146,96],B:[140,92,64],W:[250,248,240],G:[190,187,184],O:[255,172,20],o:[196,122,10],k:[24,23,27]};
const CW=46,CH=50,CX=22.5,DIRS=['S','SE','E','NE','N','NW','W','SW'];
const FX=[0,.72,1,.72,0,-.72,-1,-.72],FY=[1,.62,0,-.62,-1,-.62,0,.62]; // where he faces: x right, y towards you
const LX=[1,.8,0,-.8,-1,-.8,0,.8]; // how far apart his two sides look
const NUM=['111 111','001 001','111 111','100 001','111 111'];
class Cel{constructor(){this.a=new Array(CW*CH).fill('')}
 put(x,y,c){x|=0;y|=0;if(x>=0&&y>=0&&x<CW&&y<CH)this.a[y*CW+x]=c}get(x,y){return x>=0&&y>=0&&x<CW&&y<CH?this.a[y*CW+x]:''}
 line(){const o=new Cel();for(let y=0;y<CH;y++)for(let x=0;x<CW;x++){const c=this.get(x,y);if(c)o.put(x,y,c);else if(this.get(x-1,y)||this.get(x+1,y)||this.get(x,y-1)||this.get(x,y+1))o.put(x,y,'K')}return o}
 over(c){for(let i=0;i<c.a.length;i++)if(c.a[i])this.a[i]=c.a[i]}}
const rd=Math.round;
function leg(d,side,q,hipY,P){ // side -1 his right, 1 his left; q: {f forward, l lift}
 const c=new Cel(),fx=FX[d],fy=FY[d],px=CX+3*side*LX[d],kf=q.f*.5+(q.l?1.8:.3),far=side===(fx>.1?1:-1)&&Math.abs(fx)>.5;
 const ax=px+q.f*fx,ay=42+rd(q.f*fy*.3)-q.l-(far?1:0),knx=px+kf*fx,kny=(hipY+ay)/2;
 for(let y=hipY;y<ay;y++){const u=(y-hipY)/Math.max(1,ay-hipY),X=u<.5?px+(knx-px)*u*2:knx+(ax-knx)*(u-.5)*2,x0=rd(X-2);for(let i=0;i<4;i++)c.put(x0+i,y,P.far?'k':'D');
  if(!P.far&&y>hipY){const sx=Math.abs(fx)>.9?x0+1+(fx<0?1:0):(side*LX[d]>0?x0+3:x0);if(Math.abs(fx)<.5||P.near)c.put(sx,y,y===hipY+1?'G':'W')}}
 const w=Math.abs(fx)>.9?6:Math.abs(fx)>.5?5:4,s0=rd(ax-2)-(fx<-.5?w-4:0);for(let i=0;i<w;i++){c.put(s0+i,ay,P.far?'G':'W');c.put(s0+i,ay+1,P.far?'o':'O');}
 if(q.l<2)for(let i=0;i<4;i++)if(i>0||fx>=0)c.put(rd(ax-2)+(i),ay-1,P.far?'k':(i===0||i===3)&&Math.abs(fx)<.5?'W':c.get(rd(ax-2)+i,ay-1)||'D');
 return c.line()}
const HERO={ // the hero landing, facing you: palm on the ground, one arm thrown back, one knee down, the other foot planted wide
 back:[[27,28,4,4,'H'],[30,28,3,4,'D'],[32,30,2,3,'D'],[33,30,2,4,'S'],[34,33,1,1,'T']],
 kneel:[[14,37,4,2,'D'],[13,38,5,4,'D'],[14,37,1,1,'W'],[13,38,1,3,'W'],[12,41,1,1,'W'],[12,42,5,1,'G'],[12,43,5,1,'O']],
 body:[[18,31,11,7,'H'],[18,37,11,2,'D']],
 leg:[[30,34,3,6,'D'],[29,35,5,5,'D'],[33,37,1,4,'D'],[31,34,1,1,'W'],[32,35,1,1,'W'],[33,36,1,3,'W'],[31,40,3,1,'D'],[32,41,3,1,'W'],[31,42,5,1,'W'],[31,43,6,1,'O']],
 arm:[[17,32,4,3,'H'],[17,35,4,2,'D'],[17,37,4,2,'H'],[17,39,4,1,'D'],[17,40,4,1,'S'],[17,41,5,1,'S'],[16,42,7,1,'S'],[16,43,1,1,'S'],[18,43,1,1,'S'],[20,43,1,1,'S'],[22,43,1,1,'S'],[21,41,1,1,'T']]};
const block=(l)=>{const c=new Cel();for(const[x,y,w,h,v]of l)for(let j=0;j<h;j++)for(let i=0;i<w;i++)c.put(x+i,y+j,v);return c.line()};
function arm(d,side,q,top,P){const c=new Cel(),fx=FX[d],fy=FY[d],sx=CX+side*(Math.abs(fx)>.5?7.2:6.2)*LX[d],out=q.o||0,dirOut=Math.abs(fy)>.1?side*Math.sign(fy):side;q={f:0,...q};
 const hx=sx+q.f*fx+dirOut*out,hy=top+6-(q.u||0)+rd(q.f*fy*.35),ex=(sx+hx)/2+(q.u>6?dirOut*1.5:-.6*fx),ey=(top+1+hy)/2+(q.u>6?1.5:0),N=14;
 for(let i=0;i<=N;i++){const u=i/N,X=u<.5?sx+(ex-sx)*2*u:ex+(hx-ex)*(2*u-1),Y=u<.5?top+1+(ey-top-1)*2*u:ey+(hy-ey)*(2*u-1);const x0=rd(X-1.5),y0=rd(Y-.5);for(let a=0;a<3;a++)for(let b=0;b<2;b++)c.put(x0+a,y0+b,P.far?'k':a===(fx<0?0:2)||u>.72?'D':'H')}
 const x0=rd(hx-1.5),y0=rd(hy)+((q.u||0)>6?-1:1);for(let a=0;a<3;a++){c.put(x0+a,y0,P.far?'T':a===2?'T':'S');if((q.u||0)>6)c.put(x0+a,y0-1,'S')}return c.line()}
function torso(d,dy){const c=new Cel(),n=DIRS[d],y0=29+dy,m=d>4,X=(x)=>m?45-x:x;const W={S:[18,27],N:[18,27],SE:[18,26],SW:[18,26],NE:[18,26],NW:[18,26],E:[19,25],W:[19,25]}[n];
 for(let y=y0;y<=y0+7;y++)for(let x=W[0]+(y===y0);x<=W[1]-(y===y0);x++)c.put(X(x),y,y>=y0+6||x===W[1]||(y===y0&&d!==4)?'D':'H');
 if(n==='S')c.put(17,y0+7,'D'),c.put(17,y0+8,'D'),c.put(18,y0+8,'D');
 const num=(x,gap)=>NUM.forEach((r,j)=>[...r].forEach((b,i)=>b==='1'&&c.put(x+i+(i>3?gap:0),y0+2+j,'W')));
 if(n==='S')num(19,0);if(n==='SE')num(20,0);if(n==='SW')num(19,0);if(n==='E'||n==='W'){[3,4].forEach(j=>c.put(X(25),y0+j,'W'))}
 return c.line()}
function hood(d,dy){const c=new Cel(),n=DIRS[d],m=d>4,sp={S:[[28,18,27]],SE:[[27,15,21],[28,14,21],[29,15,20]],E:[[27,15,21],[28,14,22],[29,14,21],[30,15,19]],NE:[[27,16,26],[28,15,26],[29,15,25],[30,16,24],[31,18,22]],N:[[27,17,28],[28,17,28],[29,17,28],[30,18,27],[31,20,25]]}[m?DIRS[8-d]:n];for(const[y,a,b]of sp)for(let x=a;x<=b;x++)c.put(m?45-x:x,y+dy,x===b||x===a||y===sp[sp.length-1][0]?'D':'H');return c.line()}
function head(d,dx,dy,shut){const c=new Cel(),n=DIRS[d],k=HEADS[n]?n:{NE:'NW',W:'E',SW:'SE'}[n],m=k!==n,[rows,sh]=HEADS[k];rows.forEach((r,j)=>[...r].forEach((q,i)=>{if(q==='.')return;const x=i+sh+2;let v=q;c.put((m?45-x:x)+dx,j+11+dy,v)}));
 if(shut){const E={S:[7,13],SE:[10,13],E:[14,13]}[k];if(E)for(let j=0;j<3;j++)for(let i=0;i<2;i++){const x=E[0]+i+sh+2;c.put((m?45-x:x)+dx,E[1]+j+11+dy,j===1?'K':'S')}}return c}
/* pose: d direction 0-7, L/R legs {f,l}, l/r arms {f,u,o}, dy body down, hx,hy head offset, shut */
function sprite(p){const c=new Cel(),d=p.d,fx=FX[d],fy=FY[d],side=Math.abs(fx)>.9,dy=p.dy||0,back=fy<-.1;
 const far=fx>.1?1:-1; // facing right, his left side is the far one
 const legs=[[-1,p.R],[1,p.L]].sort((a,b)=>(a[0]===far?0:1)-(b[0]===far?0:1)),arms=[[-1,p.r],[1,p.l]].sort((a,b)=>(a[0]===far?0:1)-(b[0]===far?0:1)),diag=Math.abs(fx)>.5;
 const A=(i)=>arm(d,arms[i][0],arms[i][1],30+dy,{far:diag&&i===0&&side}),up=(i)=>(arms[i][1].u||0)>6;
 if(p.hero){const o=new Cel(),n=p.hy-3;o.over(block(HERO.back));o.over(block(HERO.kneel));const T=new Cel();for(const[x,y,w,h,v]of HERO.body)for(let j=0;j<h;j++)for(let i=0;i<w;i++)T.put(x+i,y+j,v);NUM.forEach((r,j)=>[...r].forEach((b,i)=>b==='1'&&T.put(22+i,33+j,'W')));o.over(T.line());o.over(block(HERO.leg));o.over(block(HERO.arm));o.over(head(0,p.hx||0,p.hy,p.shut));
  if(!p.shut)for(const[x,y]of[[18,24],[19,24],[20,25],[21,25]])o.put(x+(p.hx||0),y+n+1,'K');return o}
 if(diag)c.over(A(0));else if(back){for(const i of[0,1])if(!up(i))c.over(A(i))}
 for(const i of[0,1])c.over(leg(d,legs[i][0],legs[i][1],37+Math.min(2,dy),{far:side&&i===0,near:i===1}));
 const T=torso(d,dy),h=head(d,p.hx||0,(p.hy??dy),p.shut);
 if(back){c.over(T);c.over(h);c.over(hood(d,dy));if(diag)c.over(A(1));else for(const i of[0,1])if(up(i))c.over(A(i))}
 else{c.over(hood(d,dy));c.over(T);if(diag){c.over(h);c.over(A(1))}else{for(const i of[0,1])c.over(A(i));c.over(h);for(const i of[0,1])if(up(i))c.over(A(i))}}
 return c}
const STEP=[[4.6,0],[1.6,0],[-1.4,0],[-4.4,0],[-5,1],[-2.5,2],[1.5,2],[4.6,1]]; // foot along the ground, then lifted through
const walk=(d,i)=>{const a=STEP[i%8],b=STEP[(i+4)%8],k=i%4,s=Math.sin((i+.5)/8*2*Math.PI),dy=[1,0,0,0][k],pv=0;return{d,L:{f:a[0],l:a[1]},R:{f:b[0],l:b[1]},l:{f:-a[0]*.8},r:{f:-b[0]*.8},dy,hy:pv}};
const stand=(d,o={})=>({d,L:{f:0,l:0},R:{f:0,l:0},l:{f:0},r:{f:0},dy:0,...o});
/* asleep on his side, from his own artwork. side 1: head on the left, -1: head on the right (the number is never mirrored). up: he breathes in. z: how many Zs are floating */
const NAP=["..........KKKK........................", ".........KDHHDKK......................", ".......K.KDHHHDK......................", "......KKKDHDDDDDK.....................", "......KKKDDDDDKDK.....................", "........KKKDDDKKK.KK..................", ".......KKKKKKKKKKKK...................", "...KKKKDDDKKDDDDKK....................", "..KKKKKDDKHDDDDDDKK...................", "..K...KKKDDDDDDDDDDK..................", ".....KDDDDDDKKDDDDDDK.................", "....KDDDDDKKHHHKDDDDK.................", "..KKDDDDDDKHHHHHKDDDDK................", ".KKKDDDDDKDDKHHHKDKDDK................", ".K.KDDDDDDKKKKHHKKSKKKKKKK............", "...KDDKKKKKSTKDHKSSSKKDDDDK...........", "...KDKDDKKSSSSDDKSOSKDDDDDDK..........", "..KKKDDKSSSSSSKDKSOKDDKKKKKK..........", "KKK.KDKTSSSSSKKDKTKKKKDDDDDDKK........", "..K.KDKTSSSKKSKDKTDKDDDDDDDDDKK.......", "....KKDTSKSSSSKDKKDDDDDDDDDDDDKK......", "...KKKDKKSSSSSKDKDKDDDDDDDDDDDKKK.....", "...K.KKKKSSSSSKDKKKDDDDDDDDDDKKDK.....", "......KKKKSSSKKDDDDKDDDDDKKKDDDKK.....", ".....KSSSKKKDDKKDDDKKDKDDDWWDDDKDK....", ".....KSSSKDKDDDDDDDDKKDDDWDDDDDKKKKK..", ".....KKSKDDKDDDDDDDKKDDDWDKKKKKKKWWOK.", "......KKKKKKDDDDDDDKDDDDWWDDKWWOKKWWK.", ".........KKKDDDDDKKKDDDDDWWWWKWWOKWWK.", "............KKKKKKKKDDDDDDDDKWWWOKGGK.", "...................KKDDDDDDKKWGGOKGOK.", ".....................KKKKKKKKOOOKKKK..", "............................KKKK......"];
const TWO=['111','001','111','100','111'],THREE=['111','001','011','001','111'],ZED={3:['110','010','011'],4:['1111','0010','0100','1111'],5:['11111','00010','00100','01000','11111']};
function nap(side,up,z){const c=new Cel(),X=(x)=>side<0?41-x:x+4,at=(j,i)=>(NAP[j]||'')[i]||'.';
 NAP.forEach((r,j)=>[...r].forEach((_,i)=>{const v=i>20&&up&&j<23&&j>12?at(j+1,i):at(j,i);if(v!=='.')c.put(X(i),j+12,v)}));
 const lift=up?1:0,L=side>0?[[TWO,21,19],[THREE,25,18]]:[[TWO,27,18],[THREE,23,19]];for(const[g,x,y]of L)g.forEach((r,j)=>[...r].forEach((b,i)=>{if(b==='1')c.put((side>0?x+4+i:41-x+i),y+12+j-lift,'W')}));
 [[3,22,8],[4,26,3],[5,31,-5]].slice(0,z).forEach(([n,x,y])=>{const q=new Cel();ZED[n].forEach((r,j)=>[...r].forEach((b,i)=>{if(b==='1')q.put((side>0?x+4+i:41-x-n+1+i),y+12+j,'K')}));const o=q.line();for(let n2=0;n2<o.a.length;n2++)if(o.a[n2])c.a[n2]=q.a[n2]?'K':'W'});return c}
const cache=new Map();
export function image(p){const k=JSON.stringify(p);let D=cache.get(k);if(!D){const c=p.nap?nap(p.nap,p.up,p.z):sprite(p);D=new ImageData(CW,CH);c.a.forEach((v,n)=>{if(v){const q=PAL[v];D.data.set([q[0],q[1],q[2],255],n*4)}});if(cache.size>600)cache.clear();cache.set(k,D)}return D}
export{CW,CH,FX,walk,stand,sprite};
