'use strict';
const $=id=>document.getElementById(id),canvas=$('game'),ctx=canvas.getContext('2d'),W=384,H=216;
ctx.imageSmoothingEnabled=false;
const GAMES=[
 {name:'STAR SALVAGE',short:'Star Salvage',icon:'✦',art:'· ✧ ◀ ✦ ·',color:'#c6ff7c',desc:'Collect crystals and blast through a meteor field.',hint:'D-pad to move · A to fire · B to boost',a:'FIRE',b:'BOOST'},
 {name:'NEON RALLY',short:'Neon Rally',icon:'▰',art:'║ ▰ ║',color:'#75dcff',desc:'Race the neon highway, collecting energy and dodging hazards.',hint:'D-pad to steer · A to accelerate · B to brake',a:'TURBO',b:'BRAKE'},
 {name:'CRYSTAL RUN',short:'Crystal Run',icon:'◆',art:'◆ ▪ ◈ ▪ ◆',color:'#efb2ff',desc:'Find the crystals, outsmart the patrol bots and escape.',hint:'D-pad to move · A to pulse · B to dash',a:'PULSE',b:'DASH'},
 {name:'MOON HOP',short:'Moon Hop',icon:'☾',art:'✧ ▰ ☾ ▰ ✧',color:'#ffc17a',desc:'Leap across lunar platforms before the moonquake catches up.',hint:'Left/right to move · A to jump · B to dash',a:'JUMP',b:'DASH'},
 {name:'BATTLESHIPS',short:'Battleships',icon:'⚓',art:'≈ ▰ ⚓ ▰ ≈',color:'#82d7ff',desc:'Find and sink the computer’s hidden fleet before it sinks yours.',hint:'D-pad to aim · A to fire · B for sonar',a:'FIRE',b:'SONAR'}
];
const storage={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
let best=storage.get('pocket-arcade-best-v1',{}),sound=storage.get('pocket-arcade-sound',true),flat=storage.get('pocket-arcade-flat',false),chosen=0,mode='menu',state=null,last=performance.now(),input=new Set(),edges=new Set(),pointerContacts=new Map(),touchContacts=new Map(),contacts=new Set(),keyboardKeys=new Map(),audio;
const rnd=(a,b)=>a+Math.random()*(b-a),clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),hit=(a,b,r)=>Math.hypot(a.x-b.x,a.y-b.y)<r;
const stars=Array.from({length:75},()=>({x:rnd(0,W),y:rnd(0,H),s:rnd(0.5,2.5)}));
function tone(f=440,t=.065,shape='square',volume=.028){if(!sound)return;try{audio??=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.type=shape;o.frequency.setValueAtTime(f,audio.currentTime);g.gain.setValueAtTime(volume,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+t);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+t)}catch{}}
function text(s,x,y,color='#d5f9de',size=10,align='left'){ctx.font='bold '+size+'px monospace';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(s,x,y)}
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function circle(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
function poly(points,c){ctx.fillStyle=c;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()}
function gem(x,y,r=5,c='#c6ff7c'){poly([[x,y-r],[x+r,y],[x,y+r],[x-r,y]],c);poly([[x,y-r],[x+1,y],[x,y+r],[x-r,y]],'#ffffff60')}
function ship(x,y,c='#9beaf4'){poly([[x,y-10],[x-8,y+8],[x,y+4],[x+8,y+8]],c);rect(x-2,y-1,4,5,'#f3fcdd');rect(x-3,y+8,6,4,'#ffc579')}
function background(t=0){rect(0,0,W,H,'#081521');for(const s of stars)rect((s.x+t*s.s*.2)%W,(s.y+t*s.s*.35)%H,s.s>2?2:1,s.s>2?2:1,s.s>1?'#506477':'#263b4d')}
function hud(s,extra=''){rect(0,0,W,19,'#07101ce6');text('SCORE '+String(Math.floor(s.score)).padStart(4,'0'),8,5,'#d7ffb0',10);text(extra,192,5,'#eef1fc',10,'center');text('♥ '.repeat(Math.max(0,s.hp??1)).trim(),W-8,5,'#ffad84',10,'right')}
function flash(s,x,y,color){s.particles??=[];for(let i=0;i<12;i++)s.particles.push({x,y,vx:rnd(-45,45),vy:rnd(-45,45),life:rnd(.18,.45),color})}
function particles(s,dt){s.particles??=[];for(const p of s.particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;rect(p.x,p.y,2,2,p.color)}s.particles=s.particles.filter(p=>p.life>0)}
function damage(s,x,y){if(s.inv>0)return;s.hp--;s.inv=1.35;flash(s,x,y,'#ff9674');tone(115,.18,'sawtooth');if(s.hp<=0)endGame()}
function points(s,n,x,y){s.score+=n;flash(s,x,y,'#b8ff89');tone(760,.06,'triangle')}
function move(p,dt,speed=105){let x=Number(input.has('right'))-Number(input.has('left')),y=Number(input.has('down'))-Number(input.has('up'));if(x&&y){x*=.707;y*=.707}p.x=clamp(p.x+x*dt*speed,10,W-10);p.y=clamp(p.y+y*dt*speed,28,H-10)}
function base(){return {time:0,hp:3,score:0,inv:0,particles:[],cool:0,boost:0}}
function newState(i){
 if(i===0)return {...base(),p:{x:W/2,y:H-28},rocks:[],gems:[],bullets:[],spawn:.2,gemSpawn:1};
 if(i===1)return {...base(),p:{x:192,y:174},items:[],spawn:.35,distance:0,fuel:100};
 if(i===2)return {...base(),p:{x:26,y:184},gems:[],bots:[{x:150,y:64,vx:54,vy:0},{x:320,y:154,vx:-42,vy:29},{x:180,y:130,vx:25,vy:34}],level:1,pulse:0,dash:0,walls:[{x:64,y:55,w:10,h:96},{x:120,y:142,w:100,h:10},{x:166,y:42,w:10,h:62},{x:236,y:74,w:10,h:93},{x:290,y:28,w:10,h:87},{x:280,y:168,w:76,h:10}]};
 if(i===4)return navalState();
 return {...base(),p:{x:42,y:150,vy:0,ground:false},platforms:[{x:8,y:190,w:96},{x:124,y:168,w:60},{x:210,y:143,w:70},{x:306,y:177,w:78}],camera:0,lastX:384,gems:[],jumpBuffer:0,dash:0};
}
function setCrystalGems(s){s.gems=[];let tries=0;while(s.gems.length<7&&tries++<300){let p={x:rnd(26,W-26),y:rnd(36,H-22)};if(!s.walls.some(w=>p.x>w.x-12&&p.x<w.x+w.w+12&&p.y>w.y-12&&p.y<w.y+w.h+12)&&!s.gems.some(g=>hit(g,p,22))&&!hit(p,s.p,34))s.gems.push(p)}}
function star(s,dt){
 background(s.time*12);move(s.p,dt,input.has('b')?175:100);s.spawn-=dt;s.gemSpawn-=dt;s.cool-=dt;
 if(s.spawn<=0){s.spawn=Math.max(.24,.8-s.time*.009);s.rocks.push({x:rnd(15,W-15),y:23,r:rnd(8,15),v:rnd(32,66)+s.time*.7})}
 if(s.gemSpawn<=0){s.gemSpawn=rnd(1.1,2.1);s.gems.push({x:rnd(12,W-12),y:25})}
 if(input.has('a')&&s.cool<=0){s.cool=.19;s.bullets.push({x:s.p.x,y:s.p.y-9});tone(350,.035)}
 for(const b of s.bullets){b.y-=220*dt;rect(b.x-1,b.y,2,6,'#aefaff')}
 for(const r of s.rocks){r.y+=r.v*dt;poly([[r.x-r.r,r.y-3],[r.x-r.r*.45,r.y-r.r],[r.x+r.r*.55,r.y-r.r*.85],[r.x+r.r,r.y+2],[r.x+r.r*.4,r.y+r.r],[r.x-r.r*.6,r.y+r.r*.7]],'#8f786f');circle(r.x+2,r.y-2,3,'#524b5a');circle(r.x-4,r.y+3,2,'#473e4a');
  for(const b of s.bullets)if(!r.dead&&!b.dead&&hit(r,b,r.r+3)){b.dead=r.dead=true;points(s,10,r.x,r.y)}
  if(!r.dead&&hit(r,s.p,r.r+6)){r.dead=true;damage(s,s.p.x,s.p.y)}
 }
 for(const g of s.gems){g.y+=42*dt;gem(g.x,g.y,6);if(hit(g,s.p,13)){g.dead=true;points(s,25,g.x,g.y)}}
 s.bullets=s.bullets.filter(b=>!b.dead&&b.y>19);s.rocks=s.rocks.filter(r=>!r.dead&&r.y<H+16);s.gems=s.gems.filter(g=>!g.dead&&g.y<H+8);
 if(s.inv<=0||Math.floor(s.inv*12)%2===0)ship(s.p.x,s.p.y);
 particles(s,dt);hud(s,'SALVAGE');
}
function rally(s,dt){
 let speed=input.has('a')?150:input.has('b')?48:98;s.distance+=speed*dt;s.score+=speed*dt*.09;s.fuel-=dt*(input.has('a')?5.5:2.0);
 if(s.fuel<=0){endGame();return}let p=s.p;
 p.x=clamp(p.x+(Number(input.has('right'))-Number(input.has('left')))*dt*133,80,304);
 p.y=clamp(p.y+(Number(input.has('down'))-Number(input.has('up')))*dt*95,40,H-16);
 rect(0,0,W,H,'#101f2b');rect(56,19,272,H-19,'#263141');rect(61,19,262,H-19,'#18232f');
 for(let y=19-(s.distance%26);y<H;y+=26){rect(56,y,5,13,'#ff9b6a');rect(323,y,5,13,'#ff9b6a')}
 for(let x=128;x<=256;x+=64)for(let y=19-(s.distance%34);y<H;y+=34)rect(x,y,2,16,'#587082');
 for(let y=19-(s.distance%42);y<H;y+=42){rect(20,y,12,20,'#3a6271');rect(352,y+10,12,20,'#37596a')}
 s.spawn-=dt;if(s.spawn<=0){s.spawn=rnd(.45,.92);s.items.push({x:96+64*Math.floor(rnd(0,4)),y:19,type:Math.random()<.29?'fuel':'hazard'})}
 for(const it of s.items){it.y+=speed*dt;
  if(it.type==='fuel'){rect(it.x-7,it.y-8,14,16,'#92f39b');rect(it.x-3,it.y-12,7,4,'#b9ffb9');text('+',it.x,it.y-6,'#183b27',11,'center')}
  else{rect(it.x-13,it.y-6,26,13,'#d6755d');rect(it.x-11,it.y-10,22,5,'#ffab74');rect(it.x-11,it.y+6,22,3,'#efbb8f')}
  if(Math.abs(it.x-p.x)<19&&Math.abs(it.y-p.y)<17){it.dead=true;if(it.type==='fuel'){s.fuel=Math.min(100,s.fuel+34);points(s,30,it.x,it.y)}else damage(s,p.x,p.y)}
 }s.items=s.items.filter(i=>!i.dead&&i.y<H+18);
 if(s.inv<=0||Math.floor(s.inv*12)%2===0){rect(p.x-11,p.y-12,22,26,'#68d9ff');rect(p.x-7,p.y-7,14,7,'#223a58');rect(p.x-7,p.y+4,14,6,'#a9efff');rect(p.x-13,p.y-8,4,6,'#060c13');rect(p.x+9,p.y-8,4,6,'#060c13');rect(p.x-13,p.y+6,4,7,'#060c13');rect(p.x+9,p.y+6,4,7,'#060c13');rect(p.x-8,p.y+13,5,3,'#ffb171');rect(p.x+3,p.y+13,5,3,'#ffb171')}
 particles(s,dt);hud(s,'ENERGY '+Math.ceil(s.fuel)+'%');
}
function inside(p,w){return p.x>w.x-7&&p.x<w.x+w.w+7&&p.y>w.y-7&&p.y<w.y+w.h+7}
function crystal(s,dt){
 rect(0,0,W,H,'#131b30');for(let x=0;x<W;x+=16)for(let y=24;y<H;y+=16)rect(x,y,1,1,'#33445c');
 if(s.gems.length===0&&!s.exit){if(s.time<dt*2)setCrystalGems(s);else s.exit=true}
 s.cool-=dt;s.dash-=dt;s.pulse=Math.max(0,s.pulse-dt);
 if(edges.has('a')&&s.cool<=0){s.cool=2.5;s.pulse=.55;tone(300,.12,'triangle')}
 if(edges.has('b')&&s.dash<=0){s.dash=.4;tone(180,.09)}
 let old={...s.p};move(s.p,dt,s.dash>0?205:88);
 if(s.walls.some(w=>inside(s.p,w))){s.p.x=old.x;if(s.walls.some(w=>inside(s.p,w)))s.p.y=old.y}
 for(const w of s.walls){rect(w.x,w.y,w.w,w.h,'#45556e');rect(w.x,w.y,w.w,2,'#9aafc5');rect(w.x,w.y,2,w.h,'#7b8eab')}
 for(const g of s.gems){gem(g.x,g.y,6,'#eab6ff');if(hit(g,s.p,12)){g.dead=true;points(s,50,g.x,g.y)}}
 s.gems=s.gems.filter(g=>!g.dead);
 for(const b of s.bots){let prev={...b};b.x+=b.vx*dt*(1+s.level*.08);b.y+=b.vy*dt*(1+s.level*.08);
 if(b.x<10||b.x>W-10||s.walls.some(w=>inside(b,w))){b.x=prev.x;b.vx*=-1}
 if(b.y<30||b.y>H-10||s.walls.some(w=>inside(b,w))){b.y=prev.y;b.vy*=-1}
 if(s.pulse>0&&hit(b,s.p,58)){b.x=clamp(b.x+(b.x-s.p.x)*dt*4,10,W-10);b.y=clamp(b.y+(b.y-s.p.y)*dt*4,30,H-10)}
 if(s.pulse<=0&&hit(b,s.p,13))damage(s,s.p.x,s.p.y);
 rect(b.x-7,b.y-6,14,12,'#f28e91');rect(b.x-4,b.y-3,3,3,'#2c243b');rect(b.x+1,b.y-3,3,3,'#2c243b');rect(b.x-5,b.y+6,3,3,'#b46481');rect(b.x+2,b.y+6,3,3,'#b46481')
 }
 if(s.exit){rect(W-32,26,20,24,'#6fda96');rect(W-28,30,12,16,'#213b38');text('⇥',W-22,30,'#d7ffb0',12,'center');if(hit(s.p,{x:W-22,y:38},15)){s.level++;s.score+=100;s.exit=false;s.p={x:26,y:184};setCrystalGems(s);tone(890,.14)}}
 if(s.pulse>0){ctx.strokeStyle='#cfa7ff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(s.p.x,s.p.y,8+(1-s.pulse/.55)*50,0,Math.PI*2);ctx.stroke()}
 if(s.inv<=0||Math.floor(s.inv*12)%2===0){rect(s.p.x-6,s.p.y-7,12,14,'#8eeacc');rect(s.p.x-3,s.p.y-4,6,4,'#212f4a');rect(s.p.x-4,s.p.y+7,3,3,'#e1f9e3');rect(s.p.x+1,s.p.y+7,3,3,'#e1f9e3')}
 particles(s,dt);hud(s,s.exit?'FIND EXIT':'CRYSTALS '+s.gems.length);
}
function moon(s,dt){
 background(s.time*2);circle(310,63,39,'#344260');circle(319,56,30,'#3d4f6c');circle(300,71,5,'#2b3853');
 let p=s.p;s.dash=Math.max(0,s.dash-dt);s.jumpBuffer=Math.max(0,s.jumpBuffer-dt);
 if(edges.has('a'))s.jumpBuffer=.15;if(s.jumpBuffer>0&&p.ground){p.vy=-228;p.ground=false;s.jumpBuffer=0;tone(450,.08,'triangle')}
 if(edges.has('b')&&s.dash<=0){s.dash=.25;tone(170,.07)}
 let speed=s.dash>0?180:105;p.x+=(Number(input.has('right'))-Number(input.has('left')))*dt*speed;p.x=Math.max(7,p.x);
 let oldY=p.y;p.vy+=480*dt;p.y+=p.vy*dt;p.ground=false;
 s.camera=Math.max(s.camera,p.x-110, s.camera+dt*(s.time>6?19+Math.min(14,s.time*.2):0));
 while(s.lastX<s.camera+W+130){let prev=s.platforms[s.platforms.length-1];let x=prev.x+prev.w+rnd(25,55),y=clamp(prev.y+rnd(-34,40),94,188),w=rnd(45,95);s.platforms.push({x,y,w});if(Math.random()<.8)s.gems.push({x:x+w/2,y:y-21});s.lastX=x+w}
 for(const q of s.platforms){if(p.vy>=0&&oldY+9<=q.y+2&&p.y+9>=q.y&&p.x+6>q.x&&p.x-6<q.x+q.w){p.y=q.y-9;p.vy=0;p.ground=true}
  rect(q.x-s.camera,q.y,q.w,9,'#a39bc1');rect(q.x-s.camera,q.y+9,q.w,7,'#534a70');rect(q.x-s.camera,q.y,q.w,2,'#e5d9ef');for(let i=9;i<q.w;i+=15)rect(q.x-s.camera+i,q.y+5,4,2,'#746a9c')
 }
 for(const g of s.gems){gem(g.x-s.camera,g.y,5,'#ffc47f');if(hit(g,p,13)){g.dead=true;s.score+=40;tone(750,.08)}}
 s.gems=s.gems.filter(g=>!g.dead&&g.x>s.camera-30);s.platforms=s.platforms.filter(q=>q.x+q.w>s.camera-60);
 if(p.y>H+20||p.x<s.camera-3){endGame();return}
 let x=p.x-s.camera;rect(x-6,p.y-9,12,15,'#f2d9b2');rect(x-5,p.y-7,10,6,'#7598bb');rect(x-7,p.y+5,5,4,'#eeb483');rect(x+2,p.y+5,5,4,'#eeb483');rect(x-8,p.y-2,3,5,'#b6a0ba');s.score=Math.max(s.score,Math.floor(p.x/3));
 hud({...s,hp:1},'DIST '+Math.floor(p.x)+'m');
}
// Original naval strategy challenge: two 8x8 grids, four vessels and limited sonar.
const GRID=8, FLEET=[4,3,3,2], cellIndex=(x,y)=>y*GRID+x;
function buildFleet(){
  for(let reset=0;reset<80;reset++){
    const grid=Array(GRID*GRID).fill(-1),ships=[];let ok=true;
    for(const length of FLEET){
      let placed=false;
      for(let attempt=0;attempt<150&&!placed;attempt++){
        const horizontal=Math.random()<.5,x=Math.floor(rnd(0,GRID-(horizontal?length:1)+1)),y=Math.floor(rnd(0,GRID-(horizontal?1:length)+1));
        const cells=Array.from({length},(_,i)=>cellIndex(x+(horizontal?i:0),y+(horizontal?0:i)));
        if(cells.every(i=>grid[i]===-1)){
          cells.forEach(i=>grid[i]=ships.length);ships.push({cells,sunk:false});placed=true;
        }
      }
      if(!placed){ok=false;break;}
    }
    if(ok)return {grid,ships,shots:Array(GRID*GRID).fill(0)};
  }
  const grid=Array(GRID*GRID).fill(-1),ships=FLEET.map((n,j)=>({cells:Array.from({length:n},(_,i)=>cellIndex(i,j*2)),sunk:false}));
  ships.forEach((s,j)=>s.cells.forEach(i=>grid[i]=j));return {grid,ships,shots:Array(GRID*GRID).fill(0)};
}
function navalState(){return {...base(),player:buildFleet(),enemy:buildFleet(),cursor:{x:0,y:0},turn:'you',wait:0,navRepeat:0,sonar:3,scan:null,msg:'YOUR TURN — AIM & FIRE',lastAI:null};}
function remaining(fleet){return fleet.ships.filter(s=>!s.sunk).length}
function shoot(fleet,i){
  if(fleet.shots[i])return 'already';
  const ship=fleet.grid[i];if(ship<0){fleet.shots[i]=1;return 'miss';}
  fleet.shots[i]=2;const s=fleet.ships[ship];
  if(s.cells.every(c=>fleet.shots[c]===2)){s.sunk=true;return 'sunk';}
  return 'hit';
}
function aiTarget(fleet){
  const targets=new Set();
  for(let i=0;i<64;i++){
    if(fleet.shots[i]!==2||fleet.ships[fleet.grid[i]]?.sunk)continue;
    const x=i%GRID,y=Math.floor(i/GRID);
    for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]])if(nx>=0&&nx<GRID&&ny>=0&&ny<GRID&&!fleet.shots[cellIndex(nx,ny)])targets.add(cellIndex(nx,ny));
  }
  const open=Array.from({length:64},(_,i)=>i).filter(i=>!fleet.shots[i]);
  const smart=open.filter(i=>((i%GRID)+Math.floor(i/GRID))%2===0);
  const choices=targets.size?[...targets]:smart.length?smart:open;
  return choices[Math.floor(Math.random()*choices.length)];
}
function drawFleet(fleet,x,y,own,cursor=null,scan=null){
  const side=17;
  for(let c=0;c<8;c++)text('ABCDEFGH'[c],x+c*side+side/2,y-10,'#77a6b7',9,'center');
  for(let r=0;r<8;r++){
    text(String(r+1),x-7,y+r*side+4,'#77a6b7',9,'right');
    for(let c=0;c<8;c++){
      const i=cellIndex(c,r),px=x+c*side,py=y+r*side,shot=fleet.shots[i],ship=fleet.grid[i],sunk=ship>=0&&fleet.ships[ship].sunk;
      rect(px,py,side-1,side-1,(c+r)%2?'#153240':'#1b3d4b');
      if(own&&ship>=0)rect(px+2,py+2,side-5,side-5,'#6b9da9');
      if(shot===1){rect(px+7,py+7,3,3,'#92c4d1');}
      if(shot===2){rect(px+2,py+2,side-5,side-5,sunk?'#f19a76':'#e9ca78');rect(px+7,py+4,2,9,'#421f20');rect(px+4,py+7,9,2,'#421f20');}
      if(scan&&Math.abs(c-scan.x)<=1&&Math.abs(r-scan.y)<=1){ctx.strokeStyle='#70c6d2';ctx.lineWidth=1;ctx.strokeRect(px+.5,py+.5,side-2,side-2);}
      if(cursor&&cursor.x===c&&cursor.y===r){ctx.strokeStyle='#d7ff91';ctx.lineWidth=2;ctx.strokeRect(px+1,py+1,side-3,side-3);}
    }
  }
}
function naval(s,dt){
  s.navRepeat=Math.max(0,s.navRepeat-dt);
  if(s.turn==='you'){
    const pressed=k=>input.has(k)||edges.has(k),dx=Number(pressed('right'))-Number(pressed('left')),dy=Number(pressed('down'))-Number(pressed('up'));
    if((dx||dy)&&(!s.navRepeat||['left','right','up','down'].some(k=>edges.has(k)))){
      s.cursor.x=clamp(s.cursor.x+dx,0,7);s.cursor.y=clamp(s.cursor.y+dy,0,7);s.navRepeat=.18;
    }
    if(edges.has('b')){
      if(!s.sonar)s.msg='NO SONAR CHARGES LEFT';
      else {
        s.sonar--;s.scan={...s.cursor};
        let count=0;
        for(let r=Math.max(0,s.cursor.y-1);r<=Math.min(7,s.cursor.y+1);r++)for(let c=Math.max(0,s.cursor.x-1);c<=Math.min(7,s.cursor.x+1);c++){const i=cellIndex(c,r);if(s.enemy.grid[i]>=0&&!s.enemy.shots[i])count++;}
        s.msg='SONAR: '+count+' HIDDEN SHIP CELLS';tone(500,.12,'triangle');
      }
    }
    if(edges.has('a')){
      const i=cellIndex(s.cursor.x,s.cursor.y),result=shoot(s.enemy,i);
      if(result==='already'){s.msg='ALREADY TARGETED — CHOOSE AGAIN';tone(130,.06);}
      else{
        s.scan=null;s.score+=result==='miss'?0:result==='sunk'?100:25;
        s.msg=result==='sunk'?'ENEMY SHIP SUNK!':result==='hit'?'DIRECT HIT!':'SHOT MISSED';
        tone(result==='miss'?180:660,.1,'triangle');
        if(remaining(s.enemy)===0){s.score+=500;endGame('VICTORY!');return;}
        s.turn='computer';s.wait=.9;
      }
    }
  }else{
    s.wait-=dt;
    if(s.wait<=0){
      const i=aiTarget(s.player),result=shoot(s.player,i);s.lastAI=i;
      if(remaining(s.player)===0){endGame('FLEET LOST');return;}
      s.msg=result==='sunk'?'YOUR SHIP WAS SUNK — YOUR TURN':result==='hit'?'ENEMY HIT — YOUR TURN':'ENEMY MISSED — YOUR TURN';
      tone(result==='miss'?240:140,.09,'triangle');s.turn='you';s.navRepeat=0;
    }
  }
  rect(0,0,W,H,'#0b202e');
  for(let x=0;x<W;x+=24)rect(x,0,1,H,'#132936');
  rect(0,0,W,19,'#07131e');text('SCORE '+String(s.score).padStart(4,'0'),8,5,'#c6ff7c',10);text(s.turn==='you'?'YOUR TURN':'ENEMY TURN',W/2,5,'#d8ecee',10,'center');text('SONAR '+s.sonar,W-8,5,'#7ed4f3',10,'right');
  text('YOUR FLEET · '+remaining(s.player),95,23,'#a0dfed',10,'center');text('ENEMY FLEET · '+remaining(s.enemy),288,23,'#a0dfed',10,'center');
  drawFleet(s.player,28,47,true);drawFleet(s.enemy,220,47,false,s.cursor,s.scan);
  rect(0,190,W,26,'#071722');text(s.msg,W/2,196,s.turn==='you'?'#c6ff7c':'#ffcb8e',9,'center');
}

function show(msg){$('overlay').classList.remove('playing');$('menuPanel').hidden=msg;$('messagePanel').hidden=!msg}
function updateSelection(){let g=GAMES[chosen];$('gameTitle').textContent=g.name;$('gameDesc').textContent=g.desc;$('heroArt').textContent=g.art;$('menuHint').textContent=g.hint;$('aLabel').textContent=g.a;$('bLabel').textContent=g.b;$('record').textContent='BEST '+String(best[chosen]??0).padStart(4,'0');Array.from($('cartridges').children).forEach((b,i)=>{b.classList.toggle('active',i===chosen);b.setAttribute('aria-pressed',i===chosen)})}
function menu(i=chosen){chosen=(i+GAMES.length)%GAMES.length;mode='menu';state=null;clearInput();updateSelection();$('screenLabel').textContent='GAME LIBRARY';$('footerStatus').textContent='READY';show(false)}
function startGame(){state=newState(chosen);if(chosen===2)setCrystalGems(state);mode='play';clearInput();$('overlay').classList.add('playing');$('screenLabel').textContent=GAMES[chosen].name;$('footerStatus').textContent='PLAYING';tone(520,.09,'triangle')}
function pause(){if(mode!=='play')return;mode='paused';clearInput();$('footerStatus').textContent='PAUSED';$('messageTag').textContent='GAME PAUSED';$('messageTitle').textContent='TAKE A BREAK';$('messageText').textContent='Score: '+Math.floor(state.score);$('resume').textContent='▶ RESUME';show(true)}
function resume(){if(mode==='paused'){mode='play';clearInput();$('overlay').classList.add('playing');$('footerStatus').textContent='PLAYING'}else startGame()}
function endGame(resultLabel=null){if(mode!=='play')return;mode='over';let score=Math.floor(state.score),record=score>(best[chosen]??0);if(record){best[chosen]=score;storage.set('pocket-arcade-best-v1',best);updateSelection()}clearInput();$('footerStatus').textContent='GAME OVER';$('messageTag').textContent=record?'NEW HIGH SCORE!':'GAME OVER';$('messageTitle').textContent=resultLabel||String(score).padStart(4,'0');$('messageText').textContent=(resultLabel?'Score: '+score+' · ':'')+'Best score: '+(best[chosen]??0);$('resume').textContent='▶ PLAY AGAIN';show(true);tone(110,.22,'triangle')}
function toggleStart(){if(mode==='play')pause();else if(mode==='paused')resume();else startGame()}
function keyDown(key){if(input.has(key))return;input.add(key);edges.add(key);document.querySelectorAll('[data-key="'+key+'"]').forEach(x=>x.classList.add('is-pressed'));if(mode==='menu'){if(key==='left'||key==='up')menu(chosen-1);if(key==='right'||key==='down')menu(chosen+1);if(key==='a')startGame()}else if(mode==='over'&&key==='a')startGame();else if(mode==='paused'&&key==='a')resume()}
function keyUp(key){input.delete(key);document.querySelectorAll('[data-key="'+key+'"]').forEach(x=>x.classList.remove('is-pressed'))}
// Physical contacts can be reported by both Touch Events and Pointer Events.
// Pair the two streams, so either release/cancellation clears the same button.
const isDirection=k=>['up','down','left','right'].includes(k);
const heldByAny=k=>[...contacts].some(c=>c.key===k)||[...keyboardKeys.values()].includes(k);
function clearInput(){
  input.clear();edges.clear();keyboardKeys.clear();
  for(const c of contacts){c.key=null;c.suppressed=true;}
  document.querySelectorAll('.is-pressed').forEach(x=>x.classList.remove('is-pressed'));
}
function dropContacts(){
  clearInput();contacts.clear();pointerContacts.clear();touchContacts.clear();
}
GAMES.forEach((g,i)=>{let b=document.createElement('button');b.className='cart';b.style.setProperty('--game-color',g.color);b.innerHTML='<span class="cart-icon">'+g.icon+'</span><span class="cart-label">'+g.short+'</span>';b.onclick=()=>{if(chosen===i&&mode==='menu')startGame();else menu(i)};$('cartridges').append(b)});
const consoleEl=$('console');
const controlAtTarget=target=>target?.closest?.('[data-key]')?.dataset.key??null;
const controlAtPoint=(x,y)=>controlAtTarget(document.elementFromPoint(x,y));
const cancelDefault=e=>{if(e.cancelable)e.preventDefault()};
const opts={capture:true,passive:false};
function clearSelection(){try{const sel=window.getSelection?.();if(sel&&!sel.isCollapsed)sel.removeAllRanges()}catch{}}
function changeContact(c,key){
  if(!c||c.suppressed)return;
  const old=c.key;
  if(old===key)return;
  // A D-pad touch selects one direction at a time. New direction presses
  // cannot inherit an old, stuck opposite direction.
  if(isDirection(key)){
    for(const other of contacts)if(other!==c&&isDirection(other.key)){
      const previous=other.key;other.key=null;other.suppressed=true;
      if(!heldByAny(previous))keyUp(previous);
    }
  }
  c.key=key;
  if(old&&!heldByAny(old))keyUp(old);
  if(key&&!input.has(key))keyDown(key);
}
function releaseContact(c){
  if(!c||!contacts.has(c))return;
  const key=c.key;c.key=null;contacts.delete(c);
  if(c.pointerId!=null&&pointerContacts.get(c.pointerId)===c)pointerContacts.delete(c.pointerId);
  if(c.touchId!=null&&touchContacts.get(c.touchId)===c)touchContacts.delete(c.touchId);
  if(key&&!heldByAny(key))keyUp(key);
}
function beginContact(channel,id,kind,key,x,y){
  const map=channel==='pointer'?pointerContacts:touchContacts;
  // Reused IDs never inherit a stale state.
  if(map.has(id))releaseContact(map.get(id));
  let c;
  if(kind==='touch'){
    let nearest=46;
    for(const candidate of contacts){
      if(candidate.kind!=='touch'||candidate[channel+'Id']!=null||candidate.startKey!==key)continue;
      const distance=Math.hypot(x-candidate.x,y-candidate.y);
      if(distance<nearest){nearest=distance;c=candidate;}
    }
  }
  if(c){c[channel+'Id']=id;map.set(id,c);c.x=x;c.y=y;return c;}
  c={kind,key:null,startKey:key,x,y,suppressed:false,pointerId:null,touchId:null};c[channel+'Id']=id;contacts.add(c);map.set(id,c);changeContact(c,key);return c;
}
function moveContact(c,x,y){
  if(!c)return;c.x=x;c.y=y;changeContact(c,controlAtPoint(x,y));
}
function reconcileNative(e){
  const list=Array.from(e.touches||[]),ids=new Set(list.map(t=>t.identifier));
  for(const [id,c] of [...touchContacts])if(!ids.has(id))releaseContact(c);
  // Native touch lists are authoritative: discard orphaned touch pointers
  // that no longer match any finger still on the display.
  for(const c of [...contacts])if(c.kind==='touch'&&c.touchId==null&&!list.some(t=>Math.hypot(t.clientX-c.x,t.clientY-c.y)<55))releaseContact(c);
}
window.addEventListener('touchstart',e=>{
  // On iOS this second event can still arrive when pointer capture was lost.
  let handled=false;
  for(const t of Array.from(e.changedTouches||[])){
    const key=controlAtTarget(t.target)||controlAtPoint(t.clientX,t.clientY);
    if(!key)continue;handled=true;beginContact('touch',t.identifier,'touch',key,t.clientX,t.clientY);
  }
  if(handled||touchContacts.size){cancelDefault(e);clearSelection();}
  reconcileNative(e);
},opts);
window.addEventListener('touchmove',e=>{
  let handled=false;
  for(const t of Array.from(e.changedTouches||[])){const c=touchContacts.get(t.identifier);if(c){handled=true;moveContact(c,t.clientX,t.clientY);}}
  if(handled||touchContacts.size)cancelDefault(e);reconcileNative(e);
},opts);
for(const type of ['touchend','touchcancel'])window.addEventListener(type,e=>{
  if(touchContacts.size||[...contacts].some(c=>c.kind==='touch'))cancelDefault(e);
  for(const t of Array.from(e.changedTouches||[]))releaseContact(touchContacts.get(t.identifier));
  reconcileNative(e);
  if(!e.touches?.length)for(const c of [...contacts])if(c.kind==='touch')releaseContact(c);
},opts);
// Observe pointer releases at window level, including releases over the
// screen, hinge or outside the original button. No touch capture is needed.
document.querySelectorAll('[data-key]').forEach(btn=>{
  btn.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    cancelDefault(e);clearSelection();
    if(e.pointerType!=='touch')try{btn.setPointerCapture?.(e.pointerId)}catch{}
    beginContact('pointer',e.pointerId,e.pointerType||'mouse',btn.dataset.key,e.clientX,e.clientY);
  },{passive:false});
  btn.addEventListener('click',e=>{
    // Only keyboard or screen-reader activation; physical touch is already handled.
    if(e.detail!==0||input.has(btn.dataset.key)||[...contacts].some(c=>c.startKey===btn.dataset.key))return;
    keyDown(btn.dataset.key);if(!heldByAny(btn.dataset.key))keyUp(btn.dataset.key);
  });
});
window.addEventListener('pointermove',e=>{
  const c=pointerContacts.get(e.pointerId);if(!c)return;
  if(e.pointerType==='mouse'&&e.buttons===0){releaseContact(c);return;}
  cancelDefault(e);moveContact(c,e.clientX,e.clientY);
},opts);
for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,e=>{
  const c=pointerContacts.get(e.pointerId);if(!c)return;
  cancelDefault(e);releaseContact(c);
},opts);
// Legacy mouseup is an independent release fallback.
window.addEventListener('mouseup',()=>{for(const c of [...contacts])if(c.kind==='mouse')releaseContact(c)},true);
for(const type of ['selectstart','contextmenu','dragstart','gesturestart','gesturechange','gestureend']){
  consoleEl.addEventListener(type,e=>{cancelDefault(e);clearSelection();if(type==='contextmenu'||type==='gesturestart')dropContacts();},opts);
}
document.addEventListener('selectionchange',()=>{if(mode==='play')clearSelection()});
const keyMap={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',z:'a',x:'b',' ':'a'};
const mappedKey=e=>keyMap[e.key]||keyMap[e.key?.toLowerCase()];
window.addEventListener('keydown',e=>{
  const k=mappedKey(e);if(k){e.preventDefault();const id=e.code||e.key;if(!keyboardKeys.has(id)){keyboardKeys.set(id,k);if(!input.has(k))keyDown(k)}}
  else if(e.key==='Enter'&&!e.repeat){e.preventDefault();toggleStart()}
  else if(e.key==='Escape'&&!e.repeat){e.preventDefault();mode==='play'?pause():menu()}
});
window.addEventListener('keyup',e=>{const id=e.code||e.key,k=keyboardKeys.get(id);keyboardKeys.delete(id);if(k&&!heldByAny(k))keyUp(k)});
function resetInterruptedInput(){if(mode==='play')pause();dropContacts()}
window.addEventListener('blur',resetInterruptedInput);
window.addEventListener('pagehide',resetInterruptedInput);
window.addEventListener('orientationchange',dropContacts);
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInterruptedInput()});
$('play').onclick=startGame;$('start').onclick=toggleStart;$('select').onclick=()=>menu();$('resume').onclick=resume;$('backMenu').onclick=()=>menu();
function refreshSound(){$('sound').innerHTML='♪ <span>SOUND '+(sound?'ON':'OFF')+'</span>';$('sound').setAttribute('aria-pressed',sound)}
$('sound').onclick=()=>{sound=!sound;storage.set('pocket-arcade-sound',sound);refreshSound();if(sound)tone(540,.09,'triangle')};
function refreshLayout(){$('console').classList.toggle('flat',flat);$('layout').innerHTML='▤ <span>'+(flat?'FLAT MODE':'FOLD MODE')+'</span>';$('layout').setAttribute('aria-pressed',!flat)}
$('layout').onclick=()=>{flat=!flat;storage.set('pocket-arcade-flat',flat);refreshLayout()};
let wakeLock;async function keepAwake(){try{if('wakeLock'in navigator&&document.visibilityState==='visible')wakeLock=await navigator.wakeLock.request('screen')}catch{}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)keepAwake()});document.addEventListener('pointerdown',()=>{if(!wakeLock||wakeLock.released)keepAwake()},{passive:true});
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else{flat=false;refreshLayout();window.scrollTo(0,0)}}catch{flat=false;refreshLayout()}};
function loop(now){let dt=Math.min(.045,Math.max(0,(now-last)/1000));last=now;if(mode==='play'&&state){state.time+=dt;state.inv=Math.max(0,state.inv-dt);[star,rally,crystal,moon,naval][chosen](state,dt)}edges.clear();requestAnimationFrame(loop)}
refreshSound();refreshLayout();menu();requestAnimationFrame(loop);
if('serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(reg=>{
      if(reg.scope===new URL('./',location.href).href){
        document.getElementById('offlineStatus').textContent='OFFLINE READY';
      }
    }).catch(()=>{});
  });
}
