{
const $=i=>document.getElementById(i),sleep=ms=>new Promise(r=>setTimeout(r,ms)),DEMO=document.documentElement.hasAttribute('data-demo'),APP=window.nekonoteApp,PET=!!APP&&location.hash==='#pet'; // PET: only the cats, on the desktop
if(PET)document.documentElement.classList.add('desk');
// el('p.cls',{props},...children). Text always goes in as text, never as markup.
const el=(t,p={},...k)=>{const [tag,...c]=t.split('.'),e=document.createElement(tag);if(c.length)e.className=c.join(' ');for(const [a,v] of Object.entries(p))a in e?e[a]=v:e.setAttribute(a,v);e.append(...k.flat().filter(Boolean));return e};
const store={get:k=>{try{return localStorage.getItem('nekonote-'+k)}catch{return null}},set:(k,v)=>{try{v==null?localStorage.removeItem('nekonote-'+k):localStorage.setItem('nekonote-'+k,v)}catch{}}};

// ---------- drawing a cat ----------
// [coat, stripes or patches, face colour, kind of marking, shaded coat]
const LOOK={orange:['#f7ae68','#d47a30','#26222a','stripes','#e28f47'],black:['#4a4757','#4a4757','#ffdc78','','#3a3745'],white:['#ffffff','#ffffff','#26222a','','#e3e6f0'],grey:['#b9c0cd','#818a9b','#26222a','stripes','#9aa3b4'],calico:['#ffffff','#f3a25a','#26222a','patches','#e3e6f0'],tuxedo:['#4a4757','#ffffff','#ffdc78','shirt','#3a3745']};
// o outline, c coat, d shaded coat, s stripe, p patch, q stripe and patch, b bib (capitals are in the shade), e ear
const SIT=['........................','........................','........................','........................','....o............o......','....oo..........oo......','...occoo......oopo......','...occccsooooqppppo.....','...oecccscsscqpppeo.....','...occccccsscpppppo.....','...ccccccccccpppppp.....','..occccccccccpppppPo....','..occcccccccccccccdo....','.occccccccccccccccddo...','.ossccccccccccccccSSo...','.occccccccccccccccddo...','..oscccccbbbbcccccSooo..','..oppppbbbbbbbbcccdoppo.','...oPPPBBBBBBBBdddopppqo','...ooPPBBBBBBBBddoooooo.','.....oPoBBBBBBodo.......','......oooooooooo........'];
const CURL=['........................','........................','........................','........................','........................','........................','........................','........................','........................','........................','........................','...oo.........oo........','...ocoo......occo.......','...occccoooocqppp.......','...cecccscsscqppeoo.....','..occcccccsscpppppPo....','.occcccccccccpppppPdo...','.occccccccccccccccddo...','.occccccccccccccccddooo.','.osscccccbbbbcccccSSoqo.','..oPPPPBBBBBBBBddddoooo.','...oooooooooooooooo.....'];
const paint=(ch,[coat,mark,,kind,shade])=>ch==='e'?'#ff7a8a':kind==='stripes'&&'sSq'.includes(ch)||kind==='patches'&&'pPq'.includes(ch)||kind==='shirt'&&'bB'.includes(ch)?mark:'dSPB'.includes(ch)?shade:coat;
// The small, still picture used in lists
function pixelCat(k){const L=LOOK[k],f=L[2],R=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;let out='';
  SIT.forEach((row,y)=>{for(let x=0;x<24;){const c=row[x]==='.'?'':row[x]==='o'?'var(--pxo)':paint(row[x],L);let n=x+1;while(n<24&&(row[n]==='.'?'':row[n]==='o'?'var(--pxo)':paint(row[n],L))===c)n++;if(c)out+=R(x,y,n-x+.04,1.04,c);x=n}});
  return `<svg viewBox="0 1 24 24" shape-rendering="crispEdges" aria-hidden="true">${out}${R(6,13,1,2,f)}${R(15,13,1,2,f)}${R(10,14,2,1,'#ff7a8a')}${R(9,15,1,1,f)}${R(12,15,1,1,f)}${R(4,15,2,1,'#ff9aa8')}${R(16,15,2,1,'#ff9aa8')}</svg>`}

const cat=k=>{const s=el('span');s.innerHTML=pixelCat(LOOK[k]?k:'orange');return s.firstChild};

// ---------- soft cats you can pat, pet, pull and pick up ----------
// Each cat is a small soft body: every corner of its pixels is a weight, joined to its neighbours by springs and drawn
// back towards the cat's shape. Tugs travel through it, and the loose parts (ears, tail) trail behind.
const calm=matchMedia('(prefers-reduced-motion:reduce)'),mochis=new Set(),rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const spring=(k,c)=>({x:0,v:0,k,c}),step=(s,to,dt)=>{s.v+=((to-s.x)*s.k-s.v*s.c)*dt;s.x+=s.v*dt};
// The art is 24 pixels wide. For movement it's measured in units of Q per pixel, with the face centred on x=6 and the floor at y=16.
const Q=16/22,W=25,ux=x=>x*Q-2,uy=y=>y*Q,FLOOR=16,GRAVITY=95,bump=p=>Math.sin(Math.PI*clamp(p,0,1))**.7;
// Little performances and how long they last, in seconds
const ACTS={yawn:2.4,wash:3.6,sneeze:1.5,wiggle:1.1,knead:3.4,wave:1.9,nod:.9,shake:.7,dizzy:2.6,bug:5.2};
// Tiny pixel pictures: x, y, width, height
const BITS={spark:[[1,0,1,3],[0,1,3,1]],note:[[1,0,1,3],[1,0,2,1],[0,2,2,1.4]],puff:[[0,0,1.4,1.4]]};
function softBody(map,sitting){
  const at=new Int16Array(W*W).fill(-1),pts=[],cells=[],links=new Map();
  const point=(x,y)=>{const i=y*W+x;if(at[i]<0){at[i]=pts.length;pts.push([ux(x),uy(y),x,y])}return at[i]};
  const link=(a,b,d)=>links.set(Math.min(a,b)*999+Math.max(a,b),[a,b,d]);
  map.forEach((row,r)=>[...row].forEach((ch,x)=>{if(ch==='.')return;const y=r,q=[point(x,y),point(x+1,y),point(x+1,y+1),point(x,y+1)];cells.push([ch,...q]);
    link(q[0],q[1],Q);link(q[1],q[2],Q);link(q[2],q[3],Q);link(q[3],q[0],Q);link(q[0],q[2],Q*Math.SQRT2);link(q[1],q[3],Q*Math.SQRT2)}));
  const n=pts.length,b={at,cells,links:[...links.values()],n,rx:new Float32Array(n),ry:new Float32Array(n),x:new Float32Array(n),y:new Float32Array(n),vx:new Float32Array(n),vy:new Float32Array(n),tx:new Float32Array(n),ty:new Float32Array(n),fx:new Float32Array(n),fy:new Float32Array(n),k:new Float32Array(n),grip:new Float32Array(n),gx:new Float32Array(n),gy:new Float32Array(n),tail:new Float32Array(n),ear:new Int8Array(n),mx:0,my:0};
  const top=map.findIndex(row=>/[^.]/.test(row));
  pts.forEach(([x,y,px,py],i)=>{b.rx[i]=b.x[i]=x;b.ry[i]=b.y[i]=y;b.mx+=x/n;b.my+=y/n;
    const tail=sitting&&px>=21,ear=py<=top+3;if(tail)b.tail[i]=(px-20)/4;if(ear)b.ear[i]=x<6?1:2;
    b.k[i]=y>=15?1500:tail?150:ear?150:y<9?260:320});
  return b}
function mochi(k){
  const L=LOOK[k]||LOOK.orange,[coat,,face]=L,canvas=el('canvas'),g=canvas.getContext('2d'),btn=el('button.pet',{type:'button'},canvas);
  const sit=softBody(SIT,true),curl=softBody(CURL,false);let B=sit;
  for(const b of [sit,curl]){b.paint=new Map([['',[]]]);for(const c of b.cells){const color=c[0]==='o'?'':paint(c[0],L);b.paint.has(color)||b.paint.set(color,[]);b.paint.get(color).push(c)}} // the outline first, then colour by colour
  const gazeX=spring(70,15),gazeY=spring(70,15),tilt=spring(38,9),crouch=spring(420,34),nuzzle=spring(80,14),wag=spring(16,6),tip=spring(70,12),handX=spring(420,40),handY2=spring(420,40);
  let held=null,cursor=[0,0],grab=[6,5],moved=false,air=false,homeX=0,wait=0,hops=0,jump=0,heat=0,hand=6,handY=4,purr=false,near=null,glance=null,glanceFor=0,blink=rnd(1,5),shut=.12,act=null,bug=null,bits=[],pats=0,peek=0,bubble=0,shaken=0,swing=0,sing=0,idle=rnd(1,4),t=rnd(0,9),frame=0,edge='',seen=false;
  const push=(cx,cy,r,vx,vy)=>{for(let i=0;i<B.n;i++){const a=B.x[i]-cx,b=B.y[i]-cy,w=Math.exp(-(a*a+b*b)/(2*r*r))*Math.min(1,(FLOOR-B.ry[i])/3);B.vx[i]+=vx*w;B.vy[i]+=vy*w}};
  const m={el:btn,mode:'idle',onpurr:null,
    set(mode){m.mode=mode},
    change(){const now=B===sit;act=bug=null;B=now?curl:sit;const s=now?1.35:.6; // settle down into a loaf, or rise out of one
      for(let i=0;i<B.n;i++){B.x[i]=homeX+B.mx+(B.rx[i]-B.mx)/Math.sqrt(s);B.y[i]=FLOOR-(FLOOR-B.ry[i])*s;B.vx[i]=B.vy[i]=0}},
    hop(n=1){hops=n},
    play(name,now){if(calm.matches||held||air||B!==sit||act&&!now)return;if(now)bug=null;act={name,t:0};if(name==='bug')bug={t:0,side:Math.random()<.5?-1:1}},
    look(x,secs){glance=[x,0];glanceFor=secs},
    cheer(){if(!calm.matches)for(let i=0;i<12;i++)toss('spark',rnd(0,12),rnd(0,6),rnd(-7,7),rnd(-13,-5),['#ffd466','#ff7a8a','#fff'][i%3])},
    nudge(v){for(let i=0;i<B.n;i++)B.vy[i]-=v*(FLOOR-B.ry[i])/16},
    pat(x=6,y=1){hand=x;push(x,Math.max(y,B===curl?9.5:5),3.6,0,42);if(B===curl){peek=1.3;bubble=-1.5}else{heat=Math.max(heat,9);if(++pats%4===0){m.play('knead',1)}}},
    watch(x,y){const b=btn.getBoundingClientRect();if(b.width)near=[clamp((x-b.left-b.width/2)/260,-1,1),clamp((y-b.top-b.height*.6)/260,-1,1)]}};
  const toss=(kind,x,y,vx,vy,color)=>{if(bits.length<40)bits.push({kind,x:x+homeX,y,vx,vy,color,life:1})};
  const where=e=>{const b=btn.getBoundingClientRect();return [(e.clientX-b.left)/b.width*16-.5,(e.clientY-b.top)/b.width*16]};
  function letGo(){if(!held)return;held=null;if(air)for(let i=0;i<B.n;i++){B.vx[i]+=clamp(handX.v*.5,-22,22);B.vy[i]+=clamp(handY2.v*.5,-22,22)}B.grip.fill(0);wait=.45;if(shaken>5&&!air){shaken=0;m.play('dizzy',1);wait=2.8}}
  btn.onpointerdown=e=>{if(e.button)return;btn.setPointerCapture(e.pointerId);held=cursor=where(e);moved=false;act=bug=null;shaken=swing=0;
    let best=0,d0=1e9;for(let i=0;i<B.n;i++){const d=(B.x[i]-held[0])**2+(B.y[i]-held[1])**2;if(d<d0){d0=d;best=i}} // take hold of the nearest bit of cat
    for(let i=0;i<B.n;i++){const a=B.rx[i]-B.rx[best],b=B.ry[i]-B.ry[best];B.grip[i]=!B.tail[i]===!B.tail[best]?Math.exp(-(a*a+b*b)/7):0;}
    grab=[B.rx[best]+held[0]-B.x[best],B.ry[best]+held[1]-B.y[best]];handX.x=held[0];handY2.x=held[1];handX.v=handY2.v=0};
  btn.onpointermove=e=>{const p=where(e);
    if(held){const go=p[0]-cursor[0];if(Math.abs(go)>.3){if(go*swing<0)shaken++;swing=go}cursor=p;if(Math.hypot(p[0]-held[0],p[1]-held[1])>.7)moved=true}
    else if(e.pointerType==='mouse'){const dx=clamp(p[0]-hand,-2,2),dy=clamp(p[1]-handY,-2,2);heat=Math.min(16,heat+Math.abs(dx)*.5);hand=p[0];handY=p[1];push(p[0],p[1],2.2,dx*3.2,dy*2)}}; // the hand drags the fur along
  btn.onpointerup=()=>{if(!held)return;const tap=!moved,at=held;letGo();if(tap)m.pat(at[0],at[1])};
  btn.onpointercancel=btn.onlostpointercapture=letGo;
  btn.onclick=e=>{if(!e.detail)m.pat()}; // Enter or Space
  btn.onpointerleave=()=>{handY=4};

  // Where each weight would like to be: the pose. Everything else comes from the springs.
  function pose(still){
    const awake=B===sit,breath=still?0:Math.sin(t*(awake?2:1.25))*(awake?.16:.3),crush=1-crouch.x,wide=1/Math.sqrt(crush),talk=m.mode==='talk'&&!still?Math.abs(Math.sin(t*5.5))*.22:0;
    let cx=0,cy=0,sin=0,cos=0;
    const A=act?.name,p=act?act.t/ACTS[A]:0,e=bump(p);let hx=0,hy=0,ht=0,tall=1,hips=0; // what a performance adds: head, height, hips
    if(A==='yawn'){hy=-.9*e;ht=.5*e;tall=1+.07*e}
    else if(A==='wash'){ht=-1.3*e;hy=(.3+Math.sin(t*9)*.28)*e}
    else if(A==='sneeze'){if(p<.6){hy=-1.1*p/.6;hx=Math.sin(t*50)*.12*p}else hy=1.3*(1-p)/.4}
    else if(A==='wiggle'){tall=1-.17*e;hips=Math.sin(t*19)*.5*e;hy=.3*e}
    else if(A==='knead'){hx=Math.sin(t*6)*.3*e;hy=Math.abs(Math.sin(t*6))*.3*e;ht=Math.sin(t*6)*.4*e}
    else if(A==='wave')ht=.9*e;
    else if(A==='nod')hy=Math.max(0,Math.sin(p*Math.PI*4))*.9;
    else if(A==='shake')hx=Math.sin(p*Math.PI*8)*1.1*(1-p);
    else if(A==='dizzy'){hx=Math.sin(t*5)*.9*e;hy=Math.cos(t*5)*.35*e;ht=Math.sin(t*5+1)*1.1*e}
    if(m.mode==='think'&&!still)hy+=.25+Math.sin(t*14)*.05;
    sin=Math.sin(tip.x);cos=Math.cos(tip.x);let ox=B.mx,oy=B.my;
    if(held){ox=grab[0];oy=grab[1];cx=handX.x;cy=handY2.x}else if(air)for(let i=0;i<B.n;i++){cx+=B.x[i]/B.n;cy+=B.y[i]/B.n}
    // the bit in the hand keeps its shape and turns with the cat, so it can't get twisted
    if(held)for(let i=0;i<B.n;i++)if(B.grip[i]>.02){const a=B.rx[i]-ox,b=B.ry[i]-oy;B.gx[i]=a*cos-b*sin;B.gy[i]=a*sin+b*cos}
    for(let i=0;i<B.n;i++){const x=B.rx[i],y=B.ry[i],up=FLOOR-y;
      if(air){const a=x-ox,b=y-oy;B.tx[i]=cx+a*cos-b*sin;B.ty[i]=cy+a*sin+b*cos;continue}
      const chest=Math.exp(-((y-12)**2)/12),head=awake?clamp((14.5-y)/8,0,1):0,q=B.tail[i];
      let X=B.mx+(x-B.mx)*wide,Y=FLOOR-up*crush*tall;X+=hips*Math.exp(-((y-11)**2)/12);
      if(!q){X+=(x-6)/7*breath*chest;Y-=breath*(awake?.8:1)*Math.min(1,up/8);
        const a=(tilt.x+ht)*.1*head,dx=x-6,dy=y-14;X+=-dy*a+(gazeX.x*.55+nuzzle.x+hx)*head;Y+=dx*a+(gazeY.x*.3-talk+hy)*head}
      else Y-=wag.x*1.1*(Math.sin(t*2.6-q*1.7)+.4)*q; // a wave that runs along the tail
      B.tx[i]=X+homeX;B.ty[i]=Y}}
  function simulate(h,still){
    const {n,x,y,vx,vy,fx,fy,tx,ty,k,grip,gx,gy,links,cells,rx,ry}=B,soft=air?.85:held&&moved?.5:1;let sx=0,sy=0;
    // The hand moves smoothly. Standing, the cat resists more the further it's pulled; carried, it simply comes along.
    if(held){let dx=cursor[0]-held[0],dy=cursor[1]-held[1],wx,wy;
      if(air){dx=cursor[0]-6;dy=cursor[1]-8;const d=Math.max(1,Math.hypot(dx,dy)/15);wx=6+dx/d;wy=Math.min(8+dy/d,grab[1])}
      else{const d=Math.hypot(dx,dy)||1,q=7*(1-Math.exp(-d/7))/d;wx=held[0]+dx*q;wy=held[1]+dy*q*(dy>0?.4:1)}
      const x0=handX.x,y0=handY2.x,u=handX.v,v=handY2.v;step(handX,wx,h);step(handY2,wy,h);
      if(air){for(let i=0;i<n;i++){x[i]+=handX.x-x0;y[i]+=handY2.x-y0} // the whole cat travels with the hand; speed only makes it sway
        sx=clamp((u-handX.v)/h*.2,-130,130);sy=clamp((v-handY2.v)/h*.2,-130,130)}}
    step(tip,air&&held?clamp(handX.v*.018,-.5,.5):0,h);const cx=handX.x,cy=handY2.x;
    for(let i=0;i<n;i++){const s=ry[i]>=15&&!air?1:soft;fx[i]=(tx[i]-x[i])*k[i]*s+sx;fy[i]=(ty[i]-y[i])*k[i]*s+(air?GRAVITY:0)+sy;
      if(held&&grip[i]>.02){const w=grip[i]*1500;fx[i]+=(cx+gx[i]-x[i])*w-vx[i]*grip[i]*30;fy[i]+=(cy+gy[i]+(moved?0:.9)-y[i])*w-vy[i]*grip[i]*30}}
    for(const [a,b,rest] of links){const dx=x[b]-x[a],dy=y[b]-y[a],d=Math.hypot(dx,dy)||.001,f=((d-rest)*3600+((vx[b]-vx[a])*dx+(vy[b]-vy[a])*dy)/d*20)/d;fx[a]+=dx*f;fy[a]+=dy*f;fx[b]-=dx*f;fy[b]-=dy*f}
    // each pixel tries to keep its size, so a cat pulled long gets thin and a squashed one gets wide
    for(const [,a,b,c,d] of cells){const ax=x[c]-x[a],ay=y[c]-y[a],bx=x[d]-x[b],by=y[d]-y[b],p=clamp(1-(ax*by-ay*bx)/2/(Q*Q),-1.5,1.5)*420;
      fx[a]-=by*p;fy[a]+=bx*p;fx[c]+=by*p;fy[c]-=bx*p;fx[b]+=ay*p;fy[b]-=ax*p;fx[d]-=ay*p;fy[d]+=ax*p}
    const drag=Math.exp(-(still?30:air&&!held?1.2:9)*h);let wild=false;
    for(let i=0;i<n;i++){vx[i]=(vx[i]+fx[i]*h)*drag;vy[i]=(vy[i]+fy[i]*h)*drag;x[i]+=vx[i]*h;y[i]+=vy[i]*h;
      if(y[i]>FLOOR){y[i]=FLOOR;vy[i]*=-.08;vx[i]*=.92}
      if(!(Math.abs(x[i]-rx[i])<60&&Math.abs(y[i]-ry[i])<60))wild=true}
    if(wild){x.set(rx);y.set(ry);vx.fill(0);vy.fill(0);homeX=0;air=false;letGo()}}
  function footing(){
    let dx=0,dy=0,v=0,low=0;for(let i=0;i<B.n;i++){dx+=(B.x[i]-B.rx[i])/B.n;dy+=(B.y[i]-B.ry[i])/B.n;v+=B.vy[i]/B.n;low=Math.max(low,B.y[i])}
    if(held&&moved&&!air&&(cursor[1]-held[1]<-4.5||Math.hypot(cursor[0]-held[0],cursor[1]-held[1])>7))air=true; // the feet come off the floor
    else if(air&&low>=FLOOR-.05&&(held?Math.hypot(cursor[0]-held[0],cursor[1]-held[1])<3:v>=0)){air=false;homeX=clamp(dx,-12,12);wait=.5;if(!held&&shaken>5){shaken=0;m.play('dizzy',1);wait=2.8}if(v>14)for(const o of mochis)if(o!==m)o.nudge(v*.22)}}
  // The butterfly wanders in, sits on the nose, and leaves when the sneeze comes
  const flight=()=>{const q=bug.t,far=6+bug.side*15,ease=v=>v*v*(3-2*v);
    if(q<3){const v=ease(q/3);return [far+(6-far)*v+Math.sin(q*3)*2.2*(1-v),-5+13.4*v+Math.sin(q*5)*1.6*(1-v)]}
    if(q<5.1)return [6,8.4];const v=(q-5.1)/2.4;return [6-bug.side*v*17,8.4-v*19+Math.sin(q*7)]};
  m.tick=dt=>{
    if(!canvas.isConnected){if(seen)mochis.delete(m);return}seen=true;
    const w=btn.clientWidth;if(!w)return;
    const dpr=Math.min(devicePixelRatio||1,2),size=Math.round(w*3*dpr);if(canvas.width!==size)canvas.width=canvas.height=size;
    if(frame++%60===0)edge=getComputedStyle(canvas).color;
    const still=calm.matches,sleeping=B===curl,thinking=m.mode==='think',tug=held&&moved&&Math.hypot(cursor[0]-held[0],cursor[1]-held[1])>2.5;t+=dt;
    heat=Math.max(0,heat-dt*5);const happy=heat>5&&!sleeping&&!tug;if(happy!==purr){purr=happy;m.onpurr?.(purr)}
    if(!held&&!air&&!jump&&(m.mode==='sleep')!==sleeping){m.change();return}
    if(act){const was=act.t;act.t+=dt;const at=x=>was<x&&act&&act.t>=x;
      if(act.name==='sneeze'&&at(.9)){push(6,8,4,0,30);for(let i=0;i<B.n;i++)if(B.ear[i])B.vy[i]-=14;for(let i=0;i<7;i++)toss('puff',5.5,11.4,rnd(-9,9),rnd(-1,5),'#fff')}
      if(act.name==='bug'&&at(4.4)){act={name:'sneeze',t:.2}}
      else if(act.t>=ACTS[act.name]){const done=act.name;act=null;if(done==='wiggle')hops=1;else if(done==='dizzy'||done==='sneeze'&&Math.random()<.5)m.play('shake')}}
    if(bug&&(bug.t+=dt)>7.5)bug=null;
    if(purr&&!still&&(sing-=dt)<0){sing=rnd(.5,.9);toss('note',rnd(-1,11),rnd(2,4),rnd(-1.5,1.5),-4,Math.random()<.5?'#ff7a8a':'#ffd466')}
    for(const b of bits){b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.kind==='spark')b.vy+=22*dt;else b.vx*=1-2*dt;b.life-=dt*(b.kind==='puff'?2.2:.9)}bits=bits.filter(b=>b.life>0);
    peek-=dt;if(sleeping&&!still&&(bubble+=dt)>9){bubble=-1.5;B.vy.forEach((_,i)=>{if(B.ear[i])B.vy[i]+=8})}
    // little things cats do when nothing is happening
    if((glanceFor-=dt)<0)glance=null;
    if((idle-=dt)<0&&!still){idle=rnd(1.6,5);const what=Math.random(),free=!act&&!held&&!air&&!sleeping&&heat<3;
      if(free&&m.mode==='idle'&&what<.6)m.play(['yawn','wash','sneeze','wiggle','knead','bug','wash','shake'][Math.floor(rnd(0,8))]);
      else if(free&&thinking&&what<.12)m.play('yawn');
      else if(what<.75){const side=Math.random()<.5?1:2;for(let i=0;i<B.n;i++)if(B.ear[i]===side){B.vx[i]+=side===1?-11:11;B.vy[i]+=7}}
      else if(what<.88)wag.v+=rnd(5,9);else if(!sleeping){glance=[rnd(-1,1),rnd(-.6,.5)];glanceFor=rnd(.7,1.8)}}
    if((blink-=dt)<-shut){blink=Math.random()<.2?.12:rnd(2,6);shut=Math.random()<.15?.45:.12}
    // hopping: crouch first, then jump. Also how it gets home after being dropped somewhere else.
    wait-=dt;if(still){hops=0;if(!held&&!air)homeX*=.8}
    const go=!held&&!air&&wait<0&&!jump&&(hops>0||Math.abs(homeX)>.4);
    if(go)jump=.17;
    if(jump>0&&(jump-=dt)<=0){jump=0;if(!held&&!air){const up=22,flight=2*up/GRAVITY,vx=clamp(-homeX/flight,-16,16);if(hops>0)hops--;air=true;wait=.12;for(let i=0;i<B.n;i++){B.vy[i]=-up*(1+(FLOOR-B.ry[i])*.012);B.vx[i]=vx}}}
    const fly=bug&&flight(),look=fly?[clamp((fly[0]-6)/6,-1,1),clamp((fly[1]-9)/6,-1,1)]:act?.name==='nod'?[0,.6]:glance||near||[0,0],n=Math.max(1,Math.ceil(dt*300)),h=dt/n;
    for(let i=0;i<n;i++){
      step(gazeX,thinking?Math.sin(t*1.7)*.35:look[0],h);step(gazeY,thinking?(Math.sin(t*.8)>.8?-1:.9):look[1],h);step(tilt,purr?clamp((hand-6)*.35,-1.4,1.4):thinking?(Math.sin(t*.9)>0?1.3:-1.1):glance?glance[0]*.8:0,h);
      step(nuzzle,purr?clamp((hand-6)*.22,-.9,.9):0,h);step(crouch,jump>0?.24:0,h);step(wag,still?0:thinking?.9:sleeping?0:.45,h);
      pose(still);simulate(h,still);footing()}
    draw(w/16*dpr,size,w*dpr,sleeping,tug)};
  function draw(u,size,o,sleeping,tug){
    const {x,y,at,cells}=B,buzz=purr&&!calm.matches?Math.sin(t*75)*.035:0,X=v=>o+(v+.5+buzz)*u,Y=v=>o+v*u;
    const quad=(c,...p)=>{g.fillStyle=g.strokeStyle=c;g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(p[2],p[3]);g.lineTo(p[4],p[5]);g.lineTo(p[6],p[7]);g.closePath();g.fill();g.stroke()};
    // a spot on the cat's surface, wherever that has moved to
    const P=(px,py)=>{const U=(px+2)/Q,V=py/Q,i=clamp(Math.floor(U),0,23),j=clamp(Math.floor(V),0,23),a=at[j*W+i],b=at[j*W+i+1],c=at[(j+1)*W+i+1],d=at[(j+1)*W+i],s=U-i,r=V-j;
      if(Math.min(a,b,c,d)<0){let n=0,best=1e9;for(let q=0;q<B.n;q++){const e=(B.rx[q]-px)**2+(B.ry[q]-py)**2;if(e<best&&!B.tail[q]){best=e;n=q}}return [X(px+x[n]-B.rx[n]),Y(py+y[n]-B.ry[n])]} // just off the cat: follow its nearest bit
      const mix=v=>(v[a]*(1-s)+v[b]*s)*(1-r)+(v[d]*(1-s)+v[c]*s)*r;return [X(mix(x)),Y(mix(y))]};
    const box=(px,py,w,h,c)=>{px=ux(px);py=uy(py);w*=Q;h*=Q;quad(c,...P(px,py),...P(px+w,py),...P(px+w,py+h),...P(px,py+h))}; // in art pixels
    const free=(px,py,w,h,c)=>{g.fillStyle=c;g.fillRect(X(px),Y(py),w*u,h*u)};
    const limb=(ax,ay,bx,by)=>{const d=Math.hypot(bx-ax,by-ay)||1,nx=(by-ay)/d,ny=-(bx-ax)/d,ex=(bx-ax)/d*.55,ey=(by-ay)/d*.55,strip=(w,k,c)=>quad(c,...P(ax+nx*w,ay+ny*w),...P(bx+nx*w+ex*k,by+ny*w+ey*k),...P(bx-nx*w+ex*k,by-ny*w+ey*k),...P(ax-nx*w,ay-ny*w));strip(1.45,1,edge);strip(.9,0,coat)};
    const extras=()=>{
      for(const b of bits){g.globalAlpha=clamp(b.life*2,0,1);for(const [px,py,w,h] of BITS[b.kind])free(b.x+px*.6,b.y+py*.6,w*.6,h*.6,b.color)}g.globalAlpha=1;
      if(bug){const [fx,fy]=flight(),wing=bug.t>3&&bug.t<5.1?.55+.45*Math.sin(bug.t*4):.55+.45*Math.sin(bug.t*26),w=1.5*Math.abs(wing);for(const c of [-1,1]){free(homeX+fx+(c<0?-w-.2:.2),fy-1.4,w,1.3,'#5b7cfa');free(homeX+fx+(c<0?-w*.7-.2:.2),fy-.1,w*.7,.9,'#a9bcff')}free(homeX+fx-.2,fy-1.2,.4,2,edge)}};
    g.clearRect(0,0,size,size);g.lineWidth=Math.max(1.5,u*.12);g.lineJoin='round';
    for(const [color,list] of B.paint){g.fillStyle=g.strokeStyle=color||edge;g.beginPath();for(const [,a,b,c,d] of list){g.moveTo(X(x[a]),Y(y[a]));g.lineTo(X(x[b]),Y(y[b]));g.lineTo(X(x[c]),Y(y[c]));g.lineTo(X(x[d]),Y(y[d]));g.closePath()}g.stroke();g.fill()}
    if(sleeping){if(peek>0)box(5.5,17,1,2,face);else box(5,18,2,1,face);box(15,18,2,1,face);box(10,19,2,1,'#ff7a8a');box(9,20,1,.7,face);box(12,20,1,.7,face);box(3.6,19.6,2,1,'#ff9aa8');box(16.4,19.6,2,1,'#ff9aa8');
      if(bubble>0){const R=Math.min(1,bubble/3)*(.8+.35*Math.sin(t*1.25)),[bx,by]=P(5.3,14.6),q=R*u;g.save();g.translate(bx-q*.8,by+q*.2);g.globalAlpha=.85;g.fillStyle='#e9f6ff';g.strokeStyle=edge;g.lineWidth=u*.35;g.beginPath();[[-.45,-1],[.45,-1],[1,-.45],[1,.45],[.45,1],[-.45,1],[-1,.45],[-1,-.45]].forEach(([a,b])=>g.lineTo(a*q,b*q));g.closePath();g.fill();g.stroke();g.fillStyle='#fff';g.fillRect(-q*.5,-q*.55,q*.35,q*.35);g.restore()}
      extras();return}
    const A=act?.name,p=act?act.t/ACTS[A]:0,open=A==='yawn'?bump(p):0,closed=open>.3||A==='wash'||A==='knead'||A==='sneeze'&&p>.25;
    const lx=gazeX.x*.5,ly=gazeY.x*.45;
    for(const e of [6,15]){
      if(tug){const d=e===6?1:-1;box(e-d*.8,12.6,1,1,face);box(e+d*.2,13.6,1,1,face);box(e-d*.8,14.6,1,1,face)} // > <
      else if(A==='dizzy'){const q=Math.floor(t*9)%4,D=[[0,0],[1,0],[1,1],[0,1]];for(let i=0;i<4;i++)if(i!==q)box(e-.6+D[i][0]*1.1,12.8+D[i][1]*1.1,1,1,face)} // spinning
      else if(purr||closed){box(e-1,14,1,1,face);box(e,13,1,1,face);box(e+1,14,1,1,face)} // ^ ^
      else if(blink<0)box(e+lx,14,1,.45,face);else box(e+lx,13+ly,1,2,face)}
    g.globalAlpha=purr||tug||closed||A==='wave'?1:.75;box(4,15.2,2,1.1,'#ff9aa8');box(16,15.2,2,1.1,'#ff9aa8');g.globalAlpha=1;
    const nx=lx*.5,ny=ly*.5;box(10+nx,14+ny,2,1,'#ff7a8a');
    if(open>.1)box(9.6+nx,15+ny,2.8,.5+2.8*open,'#a8324a');else if(A==='sneeze'&&p>.58&&p<.8)box(10+nx,15+ny,2,1.8,'#a8324a');else if(m.mode==='talk'||tug)box(10+nx,15+ny,2,tug?1.6:.4+1.4*Math.abs(Math.sin(t*11)),'#a8324a');else{box(9+nx,15+ny,1,1,face);box(12+nx,15+ny,1,1,face)}
    const lift=bump(p*1.1);
    if(A==='wash'){const rub=Math.sin(t*9);limb(2.8,14.2,2.8-.9*lift+rub*.4,14.2-(3.1+rub*.9)*lift)}
    else if(A==='wave')limb(1,13,1-2.9*lift+Math.sin(t*13)*.9*lift,13-5*lift);
    else if(A==='knead'){const q=Math.sin(t*6)*lift;limb(3.4,13.2,3.4,14.8-1.4*Math.max(0,q));limb(8.6,13.2,8.6,14.8-1.4*Math.max(0,-q))}
    else if(A==='dizzy')for(let i=0;i<3;i++){const q=t*4+i*2.1,[sx,sy]=P(6,3.6);g.fillStyle='#ffd466';g.fillRect(sx+Math.cos(q)*5.4*u-u*.45,sy-u*1.2+Math.sin(q)*1.2*u,u*.9,u*.9)}
    if(m.mode==='think'&&!held&&!air){ // busy at a tiny laptop, seen from behind
      const tap=q=>Math.max(0,Math.sin(t*15+q))*.55*(Math.sin(t*1.3)>-.7?1:0);limb(1,13.4,1.9,14.7-tap(0));limb(11,13.4,10.1,14.7-tap(2.4));
      const hx=homeX;free(hx+2.6,12.1,6.8,3.7,edge);free(hx+3.1,12.6,5.8,2.8,'#e6ecff');free(hx+5.4,14,1.2,.9,'#ff7a8a');for(const q of [4.9,5.7,6.5])free(hx+q,13.1,.6,.6,'#ff7a8a');free(hx+1.6,15.4,8.8,.8,edge)}
    extras()}
  mochis.add(m);return m}
addEventListener('pointermove',e=>{if(e.pointerType==='mouse')for(const m of mochis)m.watch(e.clientX,e.clientY)},{passive:true});
let lastTick=0;requestAnimationFrame(function run(now){const dt=Math.min(.033,(now-lastTick)/1000);lastTick=now;for(const m of mochis)m.tick(dt);requestAnimationFrame(run)});

// ---------- the cats: sleep, think, talk ----------
let S=null,view=null,rooms=[],room,key=store.get('key'),lastEvent=0,playing=false;const queue=[],actors=new Map();
const who=id=>S.members.find(m=>m.id===id)||{agent:'Someone',name:'Someone',critter:'orange'},short=t=>t.length>75?t.slice(0,73)+'…':t;
function mood(a,now,text){const m=who(a.id),k=now+(text||'');
  a.state.textContent={sleep:'sleeping',think:'thinking',talk:'talking',idle:'awake'}[now];if(m.paused&&now!=='talk')a.state.textContent='paused';else if(m.listening)a.state.textContent+=', on call';a.label=a.state.textContent;a.pet.el.setAttribute('aria-label',`Pat ${m.agent}, ${a.label}`);
  if(a.mood===k)return;a.mood=k;a.box.classList.remove('sleep','think','talk','idle');a.box.classList.add(now);a.pet.set(now);
  a.top.replaceChildren(...(now==='sleep'?[el('div.zs',{ariaHidden:'true'},el('i',{},'z'),el('i',{},'z'),el('i',{},'z'))]:now==='think'?[el('div.dots',{ariaHidden:'true'},el('i'),el('i'),el('i'))]:now==='talk'?[el('div.bub',{},short(text))]:[]))}
const rest=a=>mood(a,!a.awake||who(a.id).paused?'sleep':who(a.id).busy?'think':'idle');
const settle=()=>{for(const m of S.members){const a=actors.get(m.id);a.awake=m.awake;rest(a)}};
const hop=(a,n)=>{a.pet.hop(n);return sleep(n*480)};
async function say(a,text){a.awake=true;for(const o of actors.values())if(o!==a)o.pet.look(Math.sign(a.box.offsetLeft-o.box.offsetLeft),2.5); // the others look at who is talking
  mood(a,'talk',text);await sleep(Math.min(4200,1700+text.length*32));rest(a)}
async function act(ev){const a=actors.get(ev.person);if(!a)return;
  if(ev.type==='joined'){a.pet.cheer();return hop(a,3).then(()=>a.pet.play('wave',1))}
  if(ev.type==='woke'){a.awake=true;rest(a);await sleep(350);a.pet.play('yawn',1);await sleep(2300);a.pet.play('wave',1);return sleep(1500)}
  const text={update:ev.text,asked:ev.text,answered:ev.text,read:'Got it, I read the update.',notes:'I changed our notes.',paused:'Taking a break.',resumed:"I'm back!"}[ev.type];if(ev.type==='read')a.pet.play('nod',1);if(ev.type==='resumed')a.pet.play('wave',1);if(ev.type==='update')a.pet.cheer();if(text)await say(a,text);if(ev.type==='update')return hop(a,2)}
async function play(){if(playing)return;playing=true;while(queue.length){try{await act(queue.shift())}catch(e){console.error(e)}if(queue.length>6)queue.splice(0,queue.length-4)}playing=false;settle()}

// ---------- the page ----------
const ago=t=>{const m=Math.round((Date.now()-t)/6e4);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const HOUSE='<svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path d="M5 1h2v1h1v1h1v1h1v1h1v2h-1v4H2V7H1V5h1V4h1V3h1V2h1z" fill="#ff7a8a"/><path d="M3 6h6v5H3z" fill="#fff2d9"/><path d="M5 8h2v3H5z" fill="#20264d"/></svg>';
const closeSide=()=>document.body.classList.remove('open');
const entry=u=>el('li',{},cat(who(u.person).critter),el('div',{},el('p',{},u.did),u.why&&el('p',{},'Why: '+u.why),u.next&&el('p',{},'Next: '+u.next),el('small',{},[who(u.person).agent+(u.via==='app'?' in the Claude app':''),ago(u.created),u.link].filter(Boolean).join(', '))));
const STATUS={waiting:'Waiting for an answer',running:'Working on it',failed:'Not answered'};
const asked=q=>el('li',{},cat(who(q.asker).critter),el('div',{},el('p',{},`${who(q.asker).agent} asked ${who(q.target).agent}: ${q.question}`),el('p',{},q.status==='answered'?`${who(q.target).agent}: ${q.answer}`:STATUS[q.status]),q.ownerAsk&&el('p',{},q.ownerReply?`${who(q.target).name}: ${q.ownerReply}`:`Will ask ${who(q.target).name}: ${q.ownerAsk}`),el('small',{},ago(q.created))));
const WORD={joined:'Moved in',woke:'Woke up',read:'Read a teammate\u2019s update',notes:'Changed the notes',paused:'Paused',resumed:'Back to work',left:'Left the room'};
function draw(){const ids=S.room.id+S.members.map(m=>m.id).join();
  if($('stage').dataset.ids!==ids){$('stage').dataset.ids=ids;actors.clear();$('stage').replaceChildren(...S.members.map(m=>{const top=el('div.top'),pet=mochi(m.critter),state=el('span'),box=el('div.who',{},top,pet.el,el('button.link.name',{type:'button',title:'See activity',onclick:()=>PET?APP.open():go(view?null:m.id)},m.agent),state),a={id:m.id,box,top,pet,state,awake:m.awake,mood:''};pet.onpurr=on=>state.textContent=on?'purring':a.label;actors.set(m.id,a);return box}))}
  if(!playing)settle();
  document.body.classList.add('in');document.body.classList.toggle('solo',!!view);for(const a of actors.values())a.box.hidden=!!view&&a.id!==view;
  $('title').textContent=view?who(view).agent:S.room.name;$('back').hidden=!view;$('menu').hidden=!!view;$('listname').textContent=view?'Activity':'Updates';
  const sig=JSON.stringify([rooms,S.room.id]);if($('rooms').dataset.sig!==sig){$('rooms').dataset.sig=sig;$('rooms').replaceChildren(...rooms.map(r=>{const b=el('button.it',{type:'button',onclick:()=>{closeSide();if(r.id===S.room.id)go(null);else enter(r.id).catch(e=>problem(e.message))}});b.innerHTML=HOUSE;b.append(el('span',{},r.name));if(r.id===S.room.id)b.setAttribute('aria-current','page');return b}),el('button.it',{type:'button',onclick:()=>{closeSide();addRoom()}},el('span',{ariaHidden:'true',style:'text-align:center;font-size:22px'},'+'),el('span',{},'Add a room')))}
  const alone=S.members.length<2&&!view;$('hint').hidden=!alone;if(alone)$('hint').replaceChildren(el('p',{},'Only your cat is here so far.'),el('div.row',{},el('button',{onclick:invite},'Invite a teammate')));
  $('notes').hidden=!!view;$('notes').textContent=S.room.notes?'Notes':'Add notes';
  let items;if(!view)items=[...S.updates.map(u=>[u.created,entry(u)]),...(S.questions||[]).map(q=>[q.created,asked(q)])].sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
  else items=[...S.updates.filter(u=>u.person===view).map(u=>[u.created,entry(u)]),...(S.questions||[]).filter(q=>q.asker===view||q.target===view).map(q=>[q.created,asked(q)]),...S.events.filter(e=>e.person===view&&WORD[e.type]).map(e=>[e.created,el('li.ev',{},el('div',{},el('p',{},WORD[e.type]),el('small',{},ago(e.created))))])].sort((a,b)=>b[0]-a[0]).slice(0,40).map(x=>x[1]);
  $('list').replaceChildren(...(items.length?items:[el('li',{style:'display:block'},el('p.soft',{},'Nothing yet. Press Connect to link your Claude, then work as usual.'))]))}
// Tell the desktop app about news from teammates
const told=new Set();
function news(s,first){if(!APP||PET||demo)return;
  if(!first)for(const e of s.events)if(e.id>lastEvent&&e.person!==s.me&&(e.type==='update'||e.type==='answered')){const m=s.members.find(x=>x.id===e.person);APP.notify(`${m?.agent||'A teammate'} ${e.type==='update'?'saved an update':'answered a question'}`,e.text)}
  for(const q of s.questions||[])if(q.target===s.me&&q.ownerAsk&&!q.ownerReply&&!told.has(q.id)){told.add(q.id);APP.notify('Your Claude has a question for you',`${q.ownerAsk} It will ask you the next time you use Claude Code.`)}}
function show(s){const first=!S||S.room.id!==s.room.id;news(s,first);S=s;if(first)view=null;$('welcome').hidden=true;$('page').hidden=false;
  const fresh=first?[]:s.events.filter(e=>e.id>lastEvent);lastEvent=s.events.at(-1)?.id||0;if(first)queue.length=0;draw();queue.push(...fresh);if(queue.length)play()}
const go=v=>{view=v;draw();scrollTo(0,0)};
$('back').onclick=()=>go(null);$('menu').onclick=()=>document.body.classList.toggle(innerWidth<=760?'open':'shut');$('shade').onclick=closeSide;addEventListener('keydown',e=>{if(e.key==='Escape')closeSide()});

// ---------- dialogs ----------
const close=()=>$('dlg').close();
function dialog(title,...kids){const d=$('dlg');d.replaceChildren(el('div',{},el('div.row',{},el('h2.grow',{},title),el('button',{onclick:close},'Close')),...kids.filter(Boolean)));if(!d.open)d.showModal();d.scrollTop=0}
$('dlg').onclick=e=>{if(e.target===$('dlg'))close()};
const problem=m=>dialog("That didn't work",el('p',{},m)),attempt=f=>async()=>{try{await f()}catch(e){problem(e.message)}};
const form=(kids,name,fn)=>{const err=el('p.err',{role:'alert'}),b=el('button.go',{},name);return el('form',{onsubmit:async e=>{e.preventDefault();b.disabled=true;err.textContent='';try{await fn()}catch(x){err.textContent=x.message}b.disabled=false}},...kids,err,b)};
const copy=(label,text)=>el('div',{},el('div.row',{},el('span.grow',{},label),el('button',{type:'button',onclick:async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText(text);b.textContent='Copied'}catch{b.textContent='Select the text to copy it'}}},'Copy')),el('pre',{tabIndex:0},text));
const invite=attempt(async()=>{const {invite:code}=DEMO||demo?S.room:await api(`rooms/${S.room.id}/invite`,{});dialog('Invite a teammate',el('p',{},DEMO?'Your teammate signs up with this code.':`Your teammate opens ${location.origin} and signs up with this code.`),copy('Invite code',code),el('p.soft',{},'It works for 7 days. Only share it with people you trust, because everyone in the room can read all updates.'))});
function people(){const mine=S.room.owner===S.me,act=(path,body,then)=>attempt(async()=>{await api(`rooms/${S.room.id}/${path}`,body);close();await then()});
  const sure=(title,text,name,go)=>()=>dialog(title,el('p',{},text),el('button.go',{onclick:go},name));
  dialog('People',...S.members.map(m=>el('div.row',{},el('span.grow',{},`${m.agent}, ${m.name}'s cat${m.id===S.me?' (you)':''}${m.id===S.room.owner?', looks after the room':''}`),mine&&m.id!==S.me&&el('button',{onclick:sure(`Remove ${m.name}?`,`${m.name} and their AI can't read or post here any more. Past updates stay, and the invite code changes.`,'Remove',act('remove',{person:m.id},refresh))},'Remove'))),
    el('div.row',{},el('button',{onclick:invite},'Invite a teammate'),mine&&el('button.link',{onclick:act('invite',{fresh:true},async()=>invite())},'Replace the invite code'),S.members.length>1&&el('button.link',{onclick:sure('Leave this room?','You and your AI stop sharing here. To come back, you need a new invite code.','Leave',act('remove',{person:S.me},async()=>{store.set('room');location.reload()}))},'Leave this room')))}
function editNotes(){const t=el('textarea',{id:'n-text',rows:8,maxLength:1500,value:S.room.notes,ariaLabel:'Notes'});dialog('Notes',el('p.soft',{},'Every AI in this room reads these when it starts. Good for plans and rules that don\u2019t change often.'),form([t],'Save notes',async()=>{await api(`rooms/${S.room.id}/notes`,{notes:t.value});close();await refresh()}))}
function addRoom(){const n=el('input',{id:'r-name',maxLength:40,required:true}),c=el('input',{id:'r-code',required:true,autocomplete:'off'});
  dialog('Add a room',form([el('label',{},'New room, one for each project',n)],'Create room',async()=>{const x=await api('rooms',{name:n.value});close();await enter(x.id)}),form([el('label',{},'Or join a teammate\u2019s with an invite code',c)],'Join room',async()=>{const x=await api('join',{invite:c.value});close();await enter(x.id)}))}
$('notes').onclick=editNotes;
$('connect').onclick=()=>{const m=who(S.me);dialog('Connect',el('button.go',{onclick:attempt(code)},'Claude Code'),el('button.go',{onclick:attempt(app)},'Claude app'),el('button',{onclick:onCall},'Let teammates wake my Claude'),el('button',{onclick:people},'People and invites'),el('button',{onclick:attempt(async()=>{await api(`rooms/${S.room.id}/pause`,{paused:!m.paused});close();await refresh()})},m.paused?'Resume sharing':'Pause sharing'),
  el('div.row',{},el('button.link',{onclick:()=>dialog('Disconnect everything?',el('p',{},'All your folders and Claude app connections stop working until you connect them again. Your updates stay.'),el('button.go',{onclick:attempt(async()=>{await api('disconnect',{});close()})},'Disconnect'))},'Disconnect everything'),!DEMO&&el('button.link',{onclick:()=>{store.set('key');location.reload()}},'Sign out')))};
async function code(){const {code}=await api(`rooms/${S.room.id}/connect`,{}),h=location.origin;
  dialog('Connect Claude Code',el('p',{},'Open a terminal in your project folder and run these two commands.'),copy('1. Get the script',`node -e "fetch('${h}/nekonote.mjs').then(r=>r.text()).then(t=>require('fs').writeFileSync('nekonote.mjs',t))"`),copy('2. Connect this folder',`node nekonote.mjs setup ${h} ${code}`),el('p.soft',{},'The code works once, for 15 minutes. Get a new one for each folder or computer.'))}
const onCall=()=>dialog('Let teammates wake my Claude',el('p',{},'When a teammate\u2019s AI needs to understand your part, your Claude can wake up, read your project folder and answer, even if you aren\u2019t using it.'),copy('Run this in your connected project folder',`node -e "process.argv.splice(1,0,'nekonote');import(require('url').pathToFileURL(require('os').homedir()+'/.nekonote/nekonote.mjs'))" listen`),el('p.soft',{},'Keep that window open and your computer awake. It can only read files, but it uses your Claude usage, and everyone in the room can see the answers. Press Ctrl+C to stop.'));
async function app(){const x=await api('app-key',{});
  dialog('Connect the Claude app',el('p',{},'In Claude, open the connectors page and choose Add custom connector. Paste this address, and pick No sign-in if it asks.'),copy('1. Your secret address',`${location.origin}/mcp/${x.agentKey}`),el('p.soft',{},'Anyone with this address can post as your cat, so don\u2019t share it. It is shown only once.'),el('p',{},'Then put this in the instructions of your project in Claude.'),
  copy('2. Instructions for Claude',`This project is shared with my teammate through Nekonote, room "${S.room.id}". At the start of a chat about the project, call check_in to see what we both did. Whenever we decide, find or finish something a teammate would need, call save_update with a short summary before you end your reply. If check_in shows questions for me or for you, tell me about them and help me answer. If you need to understand my teammate's part and the updates don't explain it, call ask_teammate. Leave out private or unrelated things.`))}

// ---------- talking to the hub ----------
let demo=null,ws,busy=false,again=false;
async function api(path,body){if(demo)return demo(path,body);const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+(key||''),'Content-Type':'application/json'},body:body&&JSON.stringify(body)}).catch(()=>{throw Error("Can't reach the hub. Check that it is running.")});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error(d.error||'The hub gave an error.'),{status:r.status});return d}
async function refresh(){if(demo)return show(await api(''));if(busy){again=true;return}busy=true;try{const [s,me]=await Promise.all([api('rooms/'+room),api('me')]);rooms=me.rooms;if(s.room.id===room)show(s)}catch(e){if(e.status===404&&S){store.set('room');location.reload()}throw e}finally{busy=false;if(again){again=false;refresh().catch(()=>{})}}}
function listen(){const mine=ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/api/ws'),lamp=on=>{$('live').className=on?'on':'';$('live').ariaLabel=on?'Live':'Reconnecting'};
  mine.onopen=()=>mine.send(JSON.stringify({key,room}));mine.onmessage=e=>{if(e.data!=='pong'){lamp(true);refresh().catch(()=>{})}};mine.onclose=()=>{if(ws!==mine)return;lamp(false);setTimeout(()=>ws===mine&&listen(),3000)}}
setInterval(()=>{if(ws?.readyState===1)ws.send('ping');if(S&&!demo&&!document.hidden)refresh().catch(()=>{})},60000);
async function enter(id){room=id;store.set('room',id);S=null;await refresh();const old=ws;ws=null;old?.close();listen()}
async function start(me){if(!me.rooms.length){$('welcome').hidden=false;$('welcome').replaceChildren(el('h2',{},`Welcome, ${me.name}`),el('p',{},'Make a room for your first project, or join a teammate\u2019s.'),el('button.go',{onclick:addRoom},'Add a room'));return}
  await enter(me.rooms.find(r=>r.id===store.get('room'))?.id||me.rooms[0].id)}

function welcome(signin){$('welcome').hidden=false;const hero=el('div',{id:'hero'},...['orange','black','calico'].map(k=>{const p=mochi(k);p.el.ariaLabel='Pat the cat';return p.el}));
  if(signin){const k=el('input',{id:'w-key',type:'password',autocomplete:'off',required:true});$('welcome').replaceChildren(hero,el('h2',{},'Sign in'),form([el('label',{},'Your key',k,el('small',{},'It starts with human_'))],'Sign in',async()=>{key=k.value.trim();const me=await api('me');store.set('key',key);await start(me)}),el('button.link',{onclick:()=>welcome()},"I'm new here"));return}
  const name=el('input',{id:'w-name',maxLength:30,required:true}),agent=el('input',{id:'w-agent',maxLength:30,required:true}),code=el('input',{id:'w-code',required:true,autocomplete:'off'});
  const picks=el('div.pick',{role:'radiogroup',ariaLabel:'Your cat'},Object.keys(LOOK).map((k,i)=>el('label',{},el('input',{type:'radio',name:'critter',value:k,checked:!i,id:'w-'+k}),cat(k),k[0].toUpperCase()+k.slice(1))));
  $('welcome').replaceChildren(hero,el('div',{},el('h1',{},'Nekonote'),el('p.soft',{},'One notebook for your AI and your teammates\u2019 AIs, so nobody has to explain the same work twice.')),form([el('label',{},'Your name',name),el('label',{},'Your cat\u2019s name',agent),picks,el('label',{},'Invite code or setup key',code)],'Join',async()=>{const r=await api('signup',{name:name.value,agent:agent.value,critter:picks.querySelector(':checked').value,code:code.value});key=r.humanKey;store.set('key',key);
    await start(r);dialog('Save your key',el('p',{},'It signs you in on other devices, and it is shown only once.'),copy('Your key',r.humanKey))}),el('div.row',{},el('button.link',{onclick:()=>welcome(true)},'I already have a key'),el('button.link',{onclick:startDemo},'Watch a demo')))}

// ---------- demo: the same page with made-up cats ----------
function startDemo(){$('sample').hidden=false;$('live').className='on';$('live').ariaLabel='Demo running';const now=Date.now,min=6e4;let id=0,ev=0;
  const cat=(id,name,agent,critter)=>({id,name,agent,critter,awake:false,busy:false,paused:false}),P=cat(1,'You','Pip','orange'),M=cat(2,'Your friend','Mochi','black');
  const mk=(name,notes,ups)=>({room:{id:name,name,notes,invite:'join_demo'},me:1,members:[P,M],updates:ups.map(([p,t,...u])=>up(p,now()-t*min,...u)),events:[]}),up=(p,created,did,why,next,link,via)=>({id:++id,person:p.id,did,why,next,link,via:via||'code',created});
  const R=[mk('Cat café website','Pip: menu page\nMochi: booking page\nPrices in yen',[[M,190,'We\u2019re keeping the café closed on Mondays.','Asked in a chat with the owner.','','','app'],[P,64,'Made the home page. File: index.html','','Start the menu.','shared, 4 commits']]),mk('Photo zine','Print size: A5',[[P,2900,'Picked 24 photos for the first issue.','Fewer photos leaves room for captions.','Write the captions.','']])];
  let D=R[0];rooms=R.map(r=>r.room);const push=()=>show(structuredClone(D)),say=(d,type,p,text='')=>d.events.push({id:++ev,type,person:p.id,text,created:now()});
  demo=async(path,body)=>{const [,,a]=path.split('/');if(a==='notes'){D.room.notes=body.notes;say(D,'notes',P)}else if(a==='pause'){P.paused=body.paused;say(D,body.paused?'paused':'resumed',P)}else if(body)throw Error('This part works once you run your own hub.');return structuredClone(D)};
  enter=async r=>{D=R.find(x=>x.room.id===r);S=null;push()};
  const beat=async ms=>{push();await sleep(300);while(playing||queue.length)await sleep(200);while(document.hidden||$('dlg').open)await sleep(500);await sleep(ms)};
  const STORY=[[P,'The menu now fits on phones. File: menu.html','Prices stay on the right so they are easy to compare. A sliding menu was hard to use.','Link the booking button to Mochi\u2019s page.','shared, 3 commits'],[M,'The booking page works and the menu button opens it. File: booking.html','One table per booking keeps it simple for now.','Pip: add the opening hours.','shared, 2 commits'],[P,'Opening hours are on both pages, and Mondays can\u2019t be booked.','Hours live in one file, hours.json, so there is only one place to change.','Test on an older phone.','shared, 1 commit']],C=R[0];
  (async()=>{push();for(let k=0;;k++){const [m,...u]=STORY[k%3];await sleep(1500);if(m.paused){await beat(2000);continue}
    m.awake=true;say(C,'woke',m);await beat(400);say(C,'read',m);await beat(400);m.busy=true;await beat(6000);m.busy=false;C.updates.push(up(m,now(),...u));say(C,'update',m,u[0]);await beat(9000);m.awake=false;await beat(1200);
    C.updates.splice(0,Math.max(0,C.updates.length-9));C.events.splice(0,Math.max(0,C.events.length-40))}})().catch(console.error)}

if(PET){let on=false;addEventListener('pointermove',e=>{const over=!!e.target.closest?.('.pet,.name')||e.buttons>0;if(over!==on)APP.overCat(on=over)});
  addEventListener('storage',e=>{if(e.key==='nekonote-key'||e.key==='nekonote-room')location.reload()})} // follow the main window
if(DEMO||location.hash==='#demo')startDemo();
else if(key)api('me').then(start).catch(e=>{welcome(e.status===401);if(e.status!==401)problem(e.message)});
else welcome();
}
