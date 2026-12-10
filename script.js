// ===== Definisi DFA =====
// Setiap state mengingat jenis karakter apa saja yang SUDAH muncul (L=huruf, D=angka, S=simbol).
// Urutan bebas; password valid kalau ketiganya sudah muncul (q7). Karakter ilegal -> dead state qd.
const BIT = {L:1, D:2, S:4};
const STATES = {
  q0:{mask:0,sub:'kosong',pos:[58,270]},
  q1:{mask:1,sub:'L',   pos:[215,130]},
  q2:{mask:2,sub:'D',   pos:[215,270]},
  q3:{mask:4,sub:'S',   pos:[215,410]},
  q4:{mask:3,sub:'L+D', pos:[395,130]},
  q5:{mask:5,sub:'L+S', pos:[395,270]},
  q6:{mask:6,sub:'D+S', pos:[395,410]},
  q7:{mask:7,sub:'L+D+S',pos:[565,270],accept:true},
  qd:{sub:'dead',pos:[655,430],dead:true}
};
const CLASSES = ['L','D','S','X'];
const byMask = m => Object.keys(STATES).find(k => STATES[k].mask === m);
const DELTA = {};
for (const s in STATES) {
  DELTA[s] = {};
  for (const c of CLASSES) {
    DELTA[s][c] = (s==='qd' || c==='X') ? 'qd' : byMask(STATES[s].mask | BIT[c]);
  }
}
const START='q0', R=35;
const classify = c => /[A-Za-z]/.test(c)?'L' : /[0-9]/.test(c)?'D' : /[!@#$%^&*]/.test(c)?'S' : 'X';

// ===== Elemen =====
const $ = id => document.getElementById(id);
const pw=$('pw'), tape=$('tape'), result=$('result'), log=$('log'), svg=$('svg'), tbl=$('tbl');
const btnRun=$('btnRun'), btnStep=$('btnStep'), lockEl=$('lock'), lockInfo=$('lockInfo');
let idx=0, cur=START, timer=null, finished=false;

// ===== Gambar diagram =====
const NS='http://www.w3.org/2000/svg';
const mk=(tag,attrs,parent)=>{const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);(parent||svg).appendChild(e);return e;};
function lineBetween(a,b){
  const [x1,y1]=STATES[a].pos,[x2,y2]=STATES[b].pos;
  const d=Math.hypot(x2-x1,y2-y1),ux=(x2-x1)/d,uy=(y2-y1)/d;
  return {p:`M${x1+ux*R} ${y1+uy*R}L${x2-ux*(R+5)} ${y2-uy*(R+5)}`, lx:x1+(x2-x1)*.38, ly:y1+(y2-y1)*.38};
}
function buildDiagram(){
  svg.innerHTML='';
  const defs=mk('defs',{});
  const m=mk('marker',{id:'ar',viewBox:'0 0 10 10',refX:8,refY:5,markerWidth:6,markerHeight:6,orient:'auto-start-reverse'},defs);
  mk('path',{d:'M0 0L10 5L0 10z',fill:'context-stroke'},m);
  const label=(x,y,t)=>{const e=mk('text',{x,y,class:'elabel'});e.textContent=t;};
  mk('path',{d:'M6 270H22',class:'edge','marker-end':'url(#ar)'});
  for(const s in STATES){
    if(s==='qd') continue;
    const loops=[];
    for(const c of ['L','D','S']){
      const n=DELTA[s][c];
      if(n===s){loops.push(c);continue;}
      const e=lineBetween(s,n);
      mk('path',{id:`e-${s}-${n}`,d:e.p,class:'edge','marker-end':'url(#ar)'});
      label(e.lx,e.ly-6,c);
    }
    if(loops.length){
      const [x,y]=STATES[s].pos;
      const o=Math.round(Math.sqrt(R*R-400));
      mk('path',{id:`e-${s}-${s}`,class:'edge','marker-end':'url(#ar)',
        d:`M${x-20} ${y-o}C${x-42} ${y-95} ${x+42} ${y-95} ${x+20} ${y-o}`});
      label(x,y-R-40,loops.join(','));
    }
  }
  // dead state: loop sendiri + legenda
  const [dx,dy]=STATES.qd.pos;
  mk('path',{id:'e-qd-qd',class:'edge dead','marker-end':'url(#ar)',
    d:`M${dx-18} ${dy-23}C${dx-38} ${dy-82} ${dx+38} ${dy-82} ${dx+18} ${dy-23}`});
  label(dx,dy-74,'semua');
  for(const [k,s] of Object.entries(STATES)){
    const g=mk('g',{class:'node'+(s.dead?' dead':''),id:'n-'+k});
    mk('circle',{cx:s.pos[0],cy:s.pos[1],r:s.dead?29:R,class:'main'},g);
    if(s.accept) mk('circle',{cx:s.pos[0],cy:s.pos[1],r:R-6,class:'ring'},g);
    const t=mk('text',{x:s.pos[0],y:s.pos[1]-4},g); t.textContent=k;
    const u=mk('text',{x:s.pos[0],y:s.pos[1]+12,class:'sub'},g); u.textContent=s.sub;
  }
  const note=mk('text',{x:360,y:500,class:'elabel'});
  note.textContent='Karakter di luar huruf/angka/simbol (mis. spasi) → qd';
  note.setAttribute('style','font-size:13px;fill:#4a5a86');
}
function buildTable(){
  let h='<tr><th>state</th>'+CLASSES.map(c=>`<th>${c==='X'?'lain':c}</th>`).join('')+'</tr>';
  for(const s in DELTA){
    h+=`<tr><td class="rowh${STATES[s].accept?' acc':''}" id="r-${s}">${STATES[s].accept?'*':''}${s}</td>`+
      CLASSES.map(c=>`<td id="c-${s}-${c}">${DELTA[s][c]}</td>`).join('')+'</tr>';
  }
  tbl.innerHTML=h;
}

// ===== Tampilan =====
function clearMarks(){
  document.querySelectorAll('.on').forEach(e=>e.classList.remove('on'));
  document.querySelectorAll('.node.active').forEach(e=>e.classList.remove('active'));
  const d=$('e-dyn'); if(d) d.remove();
}
function mark(from,cls,to){
  clearMarks();
  let e=$(`e-${from}-${to}`);
  if(!e && to==='qd'){ // jalur ke dead state digambar sementara
    const l=lineBetween(from,'qd');
    e=mk('path',{id:'e-dyn',d:l.p,class:'edge dead','marker-end':'url(#ar)'});
  }
  if(e) e.classList.add('on');
  $('r-'+from).classList.add('on');
  $(`c-${from}-${cls}`).classList.add('on');
  $('n-'+to).classList.add('active');
}
function renderTape(){
  const s=pw.value;
  tape.innerHTML='';
  [...s].forEach((ch,i)=>{
    const d=document.createElement('div');
    d.className='tok'+(i<idx?(tape.dataset.dead&&i>=+tape.dataset.dead?' dead':' done'):'')+(i===idx&&!finished?' cur':'');
    d.textContent=ch===' '?'␣':ch;
    const sm=document.createElement('small'); sm.textContent=classify(ch); d.appendChild(sm);
    tape.appendChild(d);
  });
}
function setResult(type,text){result.className='result '+type;result.textContent=text;}
function addLog(text,bad){
  if(log.querySelector('.muted')) log.innerHTML='';
  const li=document.createElement('li'); li.textContent=text; if(bad) li.className='bad';
  log.appendChild(li); log.scrollTop=log.scrollHeight;
}
function missing(state){
  const m=STATES[state].mask;
  const names={L:'huruf',D:'angka',S:'simbol'};
  return ['L','D','S'].filter(c=>!(m&BIT[c])).map(c=>names[c]).join(', ');
}

function updateLock(){
  const st=STATES[cur], dead=!!st.dead, ok=!!st.accept;
  lockEl.setAttribute('class','lock'+(ok?' open':'')+(dead?' dead':''));
  for(const c of ['L','D','S']) $('need-'+c).classList.toggle('lit',!dead&&(st.mask&BIT[c])>0);
  const msg = dead ? 'Gembok macet. Ada karakter ilegal dan tidak bisa kembali ke jalur benar.'
    : ok ? 'Gembok terbuka! Huruf, angka, dan simbol sudah lengkap.'
    : !st.mask ? 'Gembok terkunci. Belum ada karakter yang dibaca.'
    : 'Gembok masih terkunci. Kurang: '+missing(cur)+'.';
  lockInfo.innerHTML=`<b>State ${cur} (${st.sub}):</b> ${msg}`;
}

// ===== Logika simulasi =====
function reset(){
  stop(); idx=0; cur=START; finished=false; delete tape.dataset.dead;
  clearMarks(); $('n-'+START).classList.add('active'); updateLock();
  log.innerHTML='<li class="muted">Belum ada langkah.</li>';
  setResult('idle', pw.value?'Siap dijalankan':'Menunggu input');
  btnRun.disabled=btnStep.disabled=false; btnRun.textContent='Jalankan';
  renderTape();
}
function step(){
  const s=pw.value;
  if(!s){setResult('bad','Isi password dulu'); return false;}
  if(finished) return false;
  const ch=s[idx], cls=classify(ch), next=DELTA[cur][cls];
  mark(cur,cls,next);
  if(next==='qd' && tape.dataset.dead===undefined) tape.dataset.dead=idx;
  addLog(`δ(${cur}, '${ch}'→${cls}) = ${next}`, next==='qd');
  cur=next; idx++; updateLock();
  setResult('run',`Memproses… di ${cur}`);
  if(idx>=s.length){
    finished=true; stop(); btnRun.disabled=btnStep.disabled=true;
    const ok=STATES[cur].accept;
    setResult(ok?'ok':'bad', ok?'Diterima ✓ format valid'
      : cur==='qd' ? 'Ditolak ✗ ada karakter ilegal' : 'Ditolak ✗ kurang: '+missing(cur));
    addLog(ok?`Selesai di ${cur} (accept) → DITERIMA`:`Selesai di ${cur} (bukan accept) → DITOLAK`, !ok);
  }
  renderTape();
  return !finished;
}
function stop(){clearInterval(timer);timer=null;}
btnRun.onclick=()=>{
  if(timer){stop();btnRun.textContent='Lanjut';return;}
  if(!pw.value){setResult('bad','Isi password dulu');return;}
  btnRun.textContent='Jeda';
  if(!step()){btnRun.textContent='Jalankan';return;}
  timer=setInterval(()=>{ if(!step()){stop();} },800);
};
btnStep.onclick=()=>{ stop(); btnRun.textContent='Lanjut'; step(); };
$('btnReset').onclick=reset;
pw.addEventListener('input',reset);

buildDiagram(); buildTable(); reset();
