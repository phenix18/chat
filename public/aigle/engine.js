"use strict";
/* ============================================================================
   AIGLE — engine.js : moteur de calcul (qualité, pivot, réseau, anomalies…)
   ========================================================================== */
Object.assign(A,{

  /* ---------- import fichiers ---------- */
  handleCdrFile(e){
    const file=e.target.files[0]; if(!file) return;
    const reader=new FileReader();
    reader.onload=ev=>{
      const rows=this.parseCSV(ev.target.result).map(r=>this.mapRow(r,this.cdrAliases,'cdr'));
      this.state.cdrRows=rows; this.state.cdrFileName=file.name; this.render();
    };
    reader.readAsText(file,'utf-8');
  },
  handleOmFile(e){
    const file=e.target.files[0]; if(!file) return;
    const reader=new FileReader();
    reader.onload=ev=>{
      const rows=this.parseCSV(ev.target.result).map(r=>this.mapRow(r,this.omAliases,'om'));
      this.state.omRows=rows; this.state.omFileName=file.name; this.render();
    };
    reader.readAsText(file,'utf-8');
  },
  handleReset(){
    if(!confirm('Réinitialiser les fichiers importés ? Les dossiers créés sont conservés.')) return;
    Object.assign(this.state,{cdrRows:[],omRows:[],cdrFileName:'',omFileName:'',pivotNumber:'',pivotProtagonist:null,activeTab:'import'});
    this.render();
  },

  /* ---------- dossiers / protagonistes ---------- */
  createCase(){
    const nom=(this.state.newCaseNom||'').trim(); if(!nom) return;
    this.state.cases.push({id:this.uid(),nom,description:(this.state.newCaseDesc||'').trim(),protagonists:[]});
    this.state.newCaseNom=''; this.state.newCaseDesc=''; this.render();
  },
  deleteCase(id){ if(!confirm('Supprimer ce dossier ?'))return; this.state.cases=this.state.cases.filter(c=>c.id!==id); this.render(); },
  addProtagonist(caseId){
    const d=this.state.protagonistDrafts[caseId]||{}; const nom=(d.nom||'').trim(); if(!nom) return;
    const c=this.state.cases.find(x=>x.id===caseId); if(!c) return;
    c.protagonists.push({id:this.uid(),nom,role:(d.role||'').trim()||'Non précisé',numeros:[]});
    this.state.protagonistDrafts[caseId]={nom:'',role:''}; this.render();
  },
  deleteProtagonist(caseId,prId){
    const c=this.state.cases.find(x=>x.id===caseId); if(!c) return;
    c.protagonists=c.protagonists.filter(p=>p.id!==prId); this.render();
  },
  addNumero(caseId,prId){
    const val=(this.state.numeroDrafts[prId]||'').trim(); if(!val) return;
    const norm=this.normNum(val)||val;
    const c=this.state.cases.find(x=>x.id===caseId); const p=c&&c.protagonists.find(y=>y.id===prId); if(!p) return;
    if(!p.numeros.includes(norm)) p.numeros.push(norm);
    this.state.numeroDrafts[prId]=''; this.render();
  },
  removeNumero(caseId,prId,num){
    const c=this.state.cases.find(x=>x.id===caseId); const p=c&&c.protagonists.find(y=>y.id===prId); if(!p) return;
    p.numeros=p.numeros.filter(n=>n!==num); this.render();
  },
  setPivotProtagonist(caseId,prId,label){
    this.state.pivotProtagonist={caseId,prId,label}; this.state.pivotNumber=''; this.state.activeTab='pivot'; this.render();
  },

  /* ---------- qualité des données ---------- */
  computeCdrQuality(){
    const rows=this.state.cdrRows,total=rows.length; if(!total) return null;
    const missingDate=rows.filter(r=>!this.parseDateTime(r.date,r.heure)).length;
    const missingAppelant=rows.filter(r=>!r.appelant).length;
    const missingAppele=rows.filter(r=>!r.appele).length;
    const negDur=rows.filter(r=>parseFloat(r.duree)<0).length;
    const withImei=rows.filter(r=>r.imei).length;
    const withGeo=rows.filter(r=>r.lat&&r.lon).length;
    const seen=new Set();let duplicates=0;
    rows.forEach(r=>{const k=[r.date,r.heure,r.appelant,r.appele,r.duree].join('|');if(seen.has(k))duplicates++;else seen.add(k);});
    const dts=rows.map(r=>this.parseDateTime(r.date,r.heure)).filter(Boolean).sort((a,b)=>a-b);
    return {total,missingDate,missingAppelant,missingAppele,negDur,withImei,withImeiPct:this.pct(withImei,total),
      withGeo,withGeoPct:this.pct(withGeo,total),duplicates,
      dateRangeLabel:dts.length?`${this.fmtDate(dts[0])} → ${this.fmtDate(dts[dts.length-1])}`:'—'};
  },
  computeOmQuality(){
    const rows=this.state.omRows,total=rows.length; if(!total) return null;
    const missingDate=rows.filter(r=>!this.parseDateTime(r.date,r.heure)).length;
    const missingExp=rows.filter(r=>!r.expediteur).length;
    const missingDest=rows.filter(r=>!r.destinataire).length;
    const missingMontant=rows.filter(r=>!r.montant||isNaN(parseFloat(r.montant))||parseFloat(r.montant)===0).length;
    const seen=new Set();let duplicates=0;
    rows.forEach(r=>{const k=[r.date,r.heure,r.expediteur,r.destinataire,r.montant].join('|');if(seen.has(k))duplicates++;else seen.add(k);});
    const dts=rows.map(r=>this.parseDateTime(r.date,r.heure)).filter(Boolean).sort((a,b)=>a-b);
    return {total,missingDate,missingExp,missingDest,missingMontant,duplicates,
      dateRangeLabel:dts.length?`${this.fmtDate(dts[0])} → ${this.fmtDate(dts[dts.length-1])}`:'—'};
  },
  // table de correspondance des types de transactions observés (OM §4)
  computeTxTypes(){
    const map=new Map();
    this.state.omRows.forEach(r=>{const t=(r.type||'—').toString().trim().toUpperCase()||'—';const e=map.get(t)||{code:t,count:0,montant:0};e.count++;e.montant+=parseFloat(r.montant)||0;map.set(t,e);});
    return Array.from(map.values()).sort((a,b)=>b.count-a.count);
  },

  /* ---------- liste des numéros (normalisés) ---------- */
  computeNumbersList(){
    const map=new Map();
    const bump=n=>{if(!n)return;map.set(n,(map.get(n)||0)+1);};
    this.state.cdrRows.forEach(r=>{bump(r.appelant);bump(r.appele);});
    this.state.omRows.forEach(r=>{bump(r.expediteur);bump(r.destinataire);});
    return Array.from(map.entries()).map(([number,count])=>({number,count})).sort((a,b)=>b.count-a.count);
  },

  /* ---------- statistiques pivot (avec réciprocité) ---------- */
  computeStatsForNumbers(numbers){
    if(!numbers||!numbers.length) return null;
    const inSet=n=>!!n&&numbers.includes(n);
    const cdr=this.state.cdrRows.filter(r=>inSet(r.appelant)||inSet(r.appele));
    const om=this.state.omRows.filter(r=>inSet(r.expediteur)||inSet(r.destinataire));
    let totalDuree=0,emis=0,recus=0;
    const contactMap=new Map(); const activeDays=new Set();
    cdr.forEach(r=>{
      const dur=parseFloat(r.duree)||0; totalDuree+=dur;
      const dt=this.parseDateTime(r.date,r.heure); if(dt)activeDays.add(this.fmtDay(dt));
      const aIn=inSet(r.appelant),bIn=inSet(r.appele);
      if(aIn)emis++; if(bIn)recus++;
      let other=null,dir='';
      if(aIn&&!bIn){other=r.appele;dir='out';} else if(bIn&&!aIn){other=r.appelant;dir='in';}
      if(other){const c=contactMap.get(other)||{number:other,count:0,duree:0,in:0,out:0,first:dt,last:dt};c.count++;c.duree+=dur;c[dir]++;if(dt){if(!c.first||dt<c.first)c.first=dt;if(!c.last||dt>c.last)c.last=dt;}contactMap.set(other,c);}
    });
    // force de relation & réciprocité (CDR §9-10)
    const maxCount=Math.max(1,...Array.from(contactMap.values()).map(c=>c.count));
    const contacts=Array.from(contactMap.values()).map(c=>{
      const recip=c.in&&c.out?Math.min(c.in,c.out)/Math.max(c.in,c.out):0;
      const strength=Math.round((0.6*(c.count/maxCount)+0.4*recip)*100);
      const sens=c.in&&c.out?'Bidirectionnelle':c.out?'Pivot → Corresp.':'Corresp. → Pivot';
      return {...c,dureeFmt:this.fmtDuree(c.duree),recip:Math.round(recip*100),strength,sens};
    }).sort((a,b)=>b.count-a.count);
    const topContacts=contacts.slice(0,10);
    // flux Orange Money
    const fluxMap=new Map(); let totalEnvoye=0,totalRecu=0;
    om.forEach(r=>{
      const montant=parseFloat(r.montant)||0;
      const aIn=inSet(r.expediteur),bIn=inSet(r.destinataire);
      if(aIn)totalEnvoye+=montant; if(bIn)totalRecu+=montant;
      let other=null;
      if(aIn&&!bIn)other=r.destinataire; else if(bIn&&!aIn)other=r.expediteur;
      if(other){const f=fluxMap.get(other)||{number:other,envoye:0,recu:0,count:0};f.count++;if(aIn)f.envoye+=montant;else f.recu+=montant;fluxMap.set(other,f);}
    });
    const topFlux=Array.from(fluxMap.values()).sort((a,b)=>(b.envoye+b.recu)-(a.envoye+a.recu)).slice(0,10).map(f=>({...f,envoyeFmt:this.fmtMoney(f.envoye),recuFmt:this.fmtMoney(f.recu)}));
    const dts=[...cdr,...om].map(r=>this.parseDateTime(r.date,r.heure)).filter(Boolean).sort((a,b)=>a-b);
    return {
      totalAppels:cdr.length,totalDuree,totalDureeFmt:this.fmtDuree(totalDuree),dureeMoyenne:cdr.length?Math.round(totalDuree/cdr.length):0,
      emis,recus,contactsUniques:contactMap.size,joursActifs:activeDays.size,
      reciprociteRatio:emis+recus?Math.round(Math.min(emis,recus)/Math.max(1,Math.max(emis,recus))*100):0,
      totalEnvoye,totalRecu,totalEnvoyeFmt:this.fmtMoney(totalEnvoye),totalRecuFmt:this.fmtMoney(totalRecu),nbTx:om.length,
      contacts,topContacts,topFlux,
      periodeDebut:dts[0]?this.fmtDate(dts[0]):'—',periodeFin:dts.length?this.fmtDate(dts[dts.length-1]):'—'
    };
  },

  /* ---------- chronologie ---------- */
  computeTimeline(numbers){
    const scoped=numbers&&numbers.length;
    const cdr=this.state.cdrRows.filter(r=>!scoped||numbers.includes(r.appelant)||numbers.includes(r.appele));
    const om=this.state.omRows.filter(r=>!scoped||numbers.includes(r.expediteur)||numbers.includes(r.destinataire));
    const events=[];
    cdr.forEach(r=>{const dt=this.parseDateTime(r.date,r.heure);events.push({ts:dt?dt.getTime():0,dateLabel:dt?this.fmtDate(dt):'Date inconnue',kind:(r.type||'').toLowerCase().includes('sms')?'SMS':'Appel',label:`${r.appelant||'?'} → ${r.appele||'?'}`,detail:r.duree?`${r.duree}s`:'',tagClass:'tag-accent'});});
    om.forEach(r=>{const dt=this.parseDateTime(r.date,r.heure);events.push({ts:dt?dt.getTime():0,dateLabel:dt?this.fmtDate(dt):'Date inconnue',kind:'Transaction OM',label:`${r.expediteur||'?'} → ${r.destinataire||'?'}`,detail:r.montant?this.fmtMoney(parseFloat(r.montant)||0):'',tagClass:'tag-accent-2'});});
    events.sort((a,b)=>b.ts-a.ts);
    return events;
  },

  /* ---------- graphe relationnel ---------- */
  computeNetwork(numbers,label){
    if(!numbers||!numbers.length) return {nodes:[],edges:[],hasData:false};
    const weightMap=new Map();
    const inSet=n=>!!n&&numbers.includes(n);
    this.state.cdrRows.forEach(r=>{if(inSet(r.appelant)||inSet(r.appele)){const other=inSet(r.appelant)?r.appele:r.appelant;if(other&&!inSet(other))weightMap.set(other,(weightMap.get(other)||0)+1);}});
    this.state.omRows.forEach(r=>{if(inSet(r.expediteur)||inSet(r.destinataire)){const other=inSet(r.expediteur)?r.destinataire:r.expediteur;if(other&&!inSet(other))weightMap.set(other,(weightMap.get(other)||0)+1);}});
    const top=Array.from(weightMap.entries()).sort((a,b)=>b[1]-a[1]).slice(0,10);
    if(!top.length) return {nodes:[],edges:[],hasData:false};
    const cx=300,cy=220,R=165,maxW=top[0][1];
    const nodes=[{cx,cy,r:26,ty:cy+42,label:(label||'Pivot').slice(0,14),fill:'var(--color-accent-2-500)'}];
    const edges=[];
    top.forEach(([num,w],i)=>{
      const angle=(i/top.length)*Math.PI*2-Math.PI/2;
      const nx=cx+R*Math.cos(angle),ny=cy+R*Math.sin(angle);
      const radius=10+(w/maxW)*14;
      nodes.push({cx:nx,cy:ny,r:radius,ty:ny+radius+14,label:num,weight:w,fill:'var(--color-accent-500)'});
      edges.push({x1:cx,y1:cy,x2:nx,y2:ny,strokeWidth:1+(w/maxW)*5,label:w});
    });
    return {nodes,edges,hasData:true};
  },

  /* ---------- géolocalisation ---------- */
  computeGeo(numbers){
    const scoped=numbers&&numbers.length;
    const rows=this.state.cdrRows.filter(r=>r.lat&&r.lon&&!isNaN(parseFloat(r.lat))&&!isNaN(parseFloat(r.lon))&&(!scoped||numbers.includes(r.appelant)||numbers.includes(r.appele)));
    if(!rows.length) return {points:[],hasData:false};
    const lats=rows.map(r=>parseFloat(r.lat)),lons=rows.map(r=>parseFloat(r.lon));
    const minLat=Math.min(...lats),maxLat=Math.max(...lats),minLon=Math.min(...lons),maxLon=Math.max(...lons);
    const spanLat=(maxLat-minLat)||0.001,spanLon=(maxLon-minLon)||0.001;
    const freq=new Map();
    rows.forEach(r=>{const key=r.localite||r.cellule||`${r.lat},${r.lon}`;freq.set(key,(freq.get(key)||0)+1);});
    const seen=new Set();const points=[];
    rows.forEach(r=>{const key=r.localite||r.cellule||`${r.lat},${r.lon}`;if(seen.has(key))return;seen.add(key);
      const x=40+((parseFloat(r.lon)-minLon)/spanLon)*520;
      const y=360-((parseFloat(r.lat)-minLat)/spanLat)*320;
      const count=freq.get(key);
      points.push({x,y,label:key,count,r:4+Math.min(count,12)});});
    return {points,hasData:true};
  },

  /* ---------- analyse temporelle (heatmap + tranches + zones) ---------- */
  computeHeatmap(numbers){
    const scoped=numbers&&numbers.length;
    const cdr=this.state.cdrRows.filter(r=>!scoped||numbers.includes(r.appelant)||numbers.includes(r.appele));
    const om=this.state.omRows.filter(r=>!scoped||numbers.includes(r.expediteur)||numbers.includes(r.destinataire));
    const grid=Array.from({length:7},()=>Array(24).fill(0));
    const slices=[0,0,0,0,0,0]; // 00-04,04-08,08-12,12-16,16-20,20-24
    const dayGeo={}; const nightGeo={};
    const addEvt=(r,isCdr)=>{const dt=this.parseDateTime(r.date,r.heure);if(!dt)return;const day=(dt.getDay()+6)%7,h=dt.getHours();grid[day][h]++;slices[Math.floor(h/4)]++;
      if(isCdr&&r.localite){const zone=r.localite;const wd=dt.getDay();
        if(h>=0&&h<4) nightGeo[zone]=(nightGeo[zone]||0)+1;
        if(wd>=1&&wd<=5&&h>=9&&h<12) dayGeo[zone]=(dayGeo[zone]||0)+1;}
    };
    cdr.forEach(r=>addEvt(r,true)); om.forEach(r=>addEvt(r,false));
    let max=0;grid.forEach(row=>row.forEach(v=>{if(v>max)max=v;}));
    const days=['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
    const rows=grid.map((row,d)=>({dayLabel:days[d],cells:row.map((v,h)=>({title:`${days[d]} ${h}h : ${v}`,v,ratio:max?v/max:0}))}));
    const topZone=o=>{const e=Object.entries(o).sort((a,b)=>b[1]-a[1])[0];return e?`${e[0]} (${e[1]} évt)`:'—';};
    return {rows,max,hasData:max>0,slices,zoneNuit:topZone(nightGeo),zoneJour:topZone(dayGeo)};
  },

  /* ---------- terminaux IMEI/IMSI ---------- */
  computeDevices(){
    const map=new Map();
    this.state.cdrRows.forEach(r=>{if(!r.appelant)return;const e=map.get(r.appelant)||{number:r.appelant,imeis:new Set(),imsis:new Set(),cells:new Set()};if(r.imei)e.imeis.add(r.imei);if(r.imsi)e.imsis.add(r.imsi);if(r.cellule)e.cells.add(r.cellule);map.set(r.appelant,e);});
    // IMEI partagés par plusieurs MSISDN
    const imeiOwners=new Map();
    this.state.cdrRows.forEach(r=>{if(r.imei&&r.appelant){const s=imeiOwners.get(r.imei)||new Set();s.add(r.appelant);imeiOwners.set(r.imei,s);}});
    return Array.from(map.values()).filter(e=>e.imeis.size||e.imsis.size).map(e=>{
      const shared=Array.from(e.imeis).some(im=>(imeiOwners.get(im)||new Set()).size>1);
      const flag=e.imeis.size>1?'Changement de terminal':shared?'IMEI partagé':'Stable';
      return {number:e.number,imeiCount:e.imeis.size,imsiCount:e.imsis.size,cellCount:e.cells.size,
        imeis:Array.from(e.imeis).join(', '),imsis:Array.from(e.imsis).join(', '),
        flagClass:e.imeis.size>1?'tag-accent-2':shared?'tag-warn':'tag-neutral',flagLabel:flag};
    }).sort((a,b)=>b.imeiCount-a.imeiCount);
  },

  /* ---------- flux Orange Money (avec réciprocité + relais) ---------- */
  computeMoneyFlow(){
    const map=new Map();
    this.state.omRows.forEach(r=>{const montant=parseFloat(r.montant)||0;const dt=this.parseDateTime(r.date,r.heure);
      if(r.expediteur){const e=map.get(r.expediteur)||this._omAcc(r.expediteur);e.envoye+=montant;e.count++;e.nbDest.add(r.destinataire);e.sends.push({t:dt?dt.getTime():0,m:montant});map.set(r.expediteur,e);}
      if(r.destinataire){const e=map.get(r.destinataire)||this._omAcc(r.destinataire);e.recu+=montant;e.count++;e.nbSrc.add(r.expediteur);e.recvs.push({t:dt?dt.getTime():0,m:montant});map.set(r.destinataire,e);}
    });
    return Array.from(map.values()).map(e=>{
      const net=e.recu-e.envoye;
      // profil relais (OM §9-10) : reçoit puis renvoie rapidement, nombreux correspondants
      let rapid=0; e.recvs.forEach(rc=>{if(e.sends.some(sd=>sd.t>rc.t&&sd.t-rc.t<3600e3))rapid++;});
      const turnover=e.recu?Math.min(e.envoye,e.recu)/Math.max(e.envoye,e.recu):0;
      const relay=e.recu>0&&e.envoye>0&&rapid>=2&&(e.nbDest.size+e.nbSrc.size)>=4&&turnover>0.4;
      return {number:e.number,envoye:e.envoye,recu:e.recu,count:e.count,net,rapid,
        nbDest:e.nbDest.size-([...e.nbDest].includes('')?1:0),nbSrc:e.nbSrc.size-([...e.nbSrc].includes('')?1:0),
        envoyeFmt:this.fmtMoney(e.envoye),recuFmt:this.fmtMoney(e.recu),
        netClass:net>0?'tag-ok':net<0?'tag-accent-2':'tag-neutral',netLabel:net>0?'Entrant net':net<0?'Sortant net':'Équilibré',
        relay};
    }).sort((a,b)=>(b.envoye+b.recu)-(a.envoye+a.recu));
  },
  _omAcc(n){return {number:n,envoye:0,recu:0,count:0,nbDest:new Set(),nbSrc:new Set(),sends:[],recvs:[]}},

  /* ---------- anomalies + score analytique ---------- */
  computeAnomalies(){
    const list=[];
    // appels nocturnes concentrés (CDR §12)
    const nightMap=new Map();
    this.state.cdrRows.forEach(r=>{const dt=this.parseDateTime(r.date,r.heure);if(!dt)return;const h=dt.getHours();if((h>=0&&h<4)&&r.appelant)nightMap.set(r.appelant,(nightMap.get(r.appelant)||0)+1);});
    nightMap.forEach((count,number)=>{if(count>=3)list.push({id:`night-${number}`,type:'Temporel',title:"Concentration d'appels nocturnes (00h–04h)",number,detail:`${count} appel(s) émis sur ce créneau`,severityClass:'tag-accent-2',severityLabel:'À vérifier',pts:5});});
    // montants ronds répétés
    let roundCount=0;
    this.state.omRows.forEach(r=>{const m=parseFloat(r.montant)||0;if(m>=50000&&m%10000===0)roundCount++;});
    if(roundCount>0)list.push({id:'round-amounts',type:'Financier',title:'Montants ronds répétés',number:'—',detail:`${roundCount} transaction(s) ≥ 50 000 F, multiples de 10 000`,severityClass:'tag-neutral',severityLabel:'Informatif',pts:0});
    // transactions rapprochées / retransfert rapide (OM §10)
    const byNumber=new Map();
    this.state.omRows.forEach(r=>{const dt=this.parseDateTime(r.date,r.heure);if(!dt)return;[r.expediteur,r.destinataire].filter(Boolean).forEach(n=>{const arr=byNumber.get(n)||[];arr.push(dt);byNumber.set(n,arr);});});
    byNumber.forEach((dts,number)=>{dts.sort((a,b)=>a-b);let rapid=0;for(let i=1;i<dts.length;i++){if((dts[i]-dts[i-1])/1000<120)rapid++;}if(rapid>=2)list.push({id:`rapid-${number}`,type:'Financier',title:'Transactions rapprochées',number,detail:`${rapid} enchaînement(s) à moins de 2 min`,severityClass:'tag-accent-2',severityLabel:'À vérifier',pts:20});});
    // comptes relais
    this.computeMoneyFlow().filter(m=>m.relay).forEach(m=>list.push({id:`relay-${m.number}`,type:'Financier',title:'Profil transactionnel compatible avec un compte relais',number:m.number,detail:`Reçu ${m.recuFmt}, renvoyé ${m.envoyeFmt}, ${m.rapid} retransfert(s) < 1h — vérification requise`,severityClass:'tag-warn',severityLabel:'À approfondir',pts:20}));
    // changement de terminal (CDR §13)
    this.computeDevices().filter(d=>d.imeiCount>1).forEach(d=>list.push({id:`device-${d.number}`,type:'Terminal',title:'Changement de terminal (IMEI multiples)',number:d.number,detail:`${d.imeiCount} IMEI distincts associés`,severityClass:'tag-accent-2',severityLabel:'À vérifier',pts:10}));
    // activité concentrée courte période
    const spanMap=new Map();
    this.state.cdrRows.forEach(r=>{const dt=this.parseDateTime(r.date,r.heure);if(!dt||!r.appelant)return;const s=spanMap.get(r.appelant)||{min:dt,max:dt,count:0};if(dt<s.min)s.min=dt;if(dt>s.max)s.max=dt;s.count++;spanMap.set(r.appelant,s);});
    spanMap.forEach((s,number)=>{const hours=(s.max-s.min)/36e5;if(s.count>=10&&hours<24)list.push({id:`burner-${number}`,type:'Temporel',title:'Activité concentrée sur une courte période',number,detail:`${s.count} appels en moins de 24h (${hours.toFixed(1)}h)`,severityClass:'tag-neutral',severityLabel:'Informatif',pts:5});});
    return list;
  },

  // Score analytique de priorité par numéro (OM §23) — indicateur de priorisation, pas une preuve.
  computeScores(){
    const anomalies=this.computeAnomalies();
    const scoreMap=new Map();
    anomalies.forEach(a=>{if(a.number&&a.number!=='—'){const s=scoreMap.get(a.number)||{number:a.number,score:0,reasons:[]};s.score+=a.pts;if(a.pts)s.reasons.push(a.title);scoreMap.set(a.number,s);}});
    // nombreux correspondants (OM §6)
    this.computeMoneyFlow().forEach(m=>{if(m.nbDest+m.nbSrc>=8){const s=scoreMap.get(m.number)||{number:m.number,score:0,reasons:[]};s.score+=10;s.reasons.push('Nombreux correspondants');scoreMap.set(m.number,s);}});
    const band=v=>v<=20?{l:'Faible',c:'tag-neutral'}:v<=40?{l:'À surveiller',c:'tag-accent'}:v<=60?{l:'Atypique',c:'tag-warn'}:v<=80?{l:'Fortement atypique',c:'tag-accent-2'}:{l:'Priorité',c:'tag-accent-2'};
    return Array.from(scoreMap.values()).map(s=>{const v=Math.min(100,s.score);const b=band(v);return {...s,score:v,bandLabel:b.l,bandClass:b.c,reasons:[...new Set(s.reasons)].join(' · ')};}).filter(s=>s.score>0).sort((a,b)=>b.score-a.score);
  },

  /* ---------- corrélations entre dossiers ---------- */
  computeCorrelations(){
    const s=this.state; const owners=new Map();
    s.cases.forEach(c=>c.protagonists.forEach(p=>p.numeros.forEach(n=>{const arr=owners.get(n)||[];arr.push({caseId:c.id,caseNom:c.nom,prId:p.id,prNom:p.nom});owners.set(n,arr);})));
    const results=[];
    owners.forEach((arr,num)=>{const distinct=new Set(arr.map(a=>a.prId));if(distinct.size>1){const label=arr.map(a=>`${a.prNom} (${a.caseNom})`).join(' ↔ ');results.push({id:`shared-${num}`,title:'Numéro partagé entre protagonistes',detail:`${num} associé à : ${label}`,severityClass:'tag-accent-2',severityLabel:'À vérifier'});}});
    const contactSets=new Map();
    s.cases.forEach(c=>c.protagonists.forEach(p=>{const contacts=new Set();p.numeros.forEach(n=>{this.state.cdrRows.forEach(r=>{if(r.appelant===n&&r.appele)contacts.add(r.appele);if(r.appele===n&&r.appelant)contacts.add(r.appelant);});this.state.omRows.forEach(r=>{if(r.expediteur===n&&r.destinataire)contacts.add(r.destinataire);if(r.destinataire===n&&r.expediteur)contacts.add(r.expediteur);});});contactSets.set(p.id,{caseId:c.id,caseNom:c.nom,prNom:p.nom,contacts});}));
    const seen=new Set();
    contactSets.forEach((info,prId)=>{info.contacts.forEach(num=>{const arr=owners.get(num);if(!arr)return;arr.forEach(o=>{if(o.prId===prId||o.caseId===info.caseId)return;const key=[prId,o.prId].sort().join('|')+'|'+num;if(seen.has(key))return;seen.add(key);results.push({id:`cross-${key}`,title:'Contact commun entre dossiers',detail:`${info.prNom} (${info.caseNom}) est en relation avec ${num}, associé à ${o.prNom} (${o.caseNom})`,severityClass:'tag-warn',severityLabel:'À vérifier'});});});});
    return results;
  },

  /* ---------- recherche ---------- */
  computeSearchResults(query){
    const q=(query||'').trim().toLowerCase(); if(!q) return [];
    const qn=this.normNum(q);
    const results=[];
    this.computeNumbersList().filter(n=>n.number.toLowerCase().includes(q)||(qn&&n.number.includes(qn))).slice(0,12).forEach(n=>{
      results.push({type:'Numéro',label:n.number,detail:`${n.count} occurrence(s)`,actionLabel:'Analyser',act:()=>{this.state.pivotNumber=n.number;this.state.pivotProtagonist=null;this.state.activeTab='pivot';this.render();}});
    });
    this.state.cases.forEach(c=>{
      if(c.nom.toLowerCase().includes(q)||(c.description||'').toLowerCase().includes(q))
        results.push({type:'Dossier',label:c.nom,detail:`${c.protagonists.length} protagoniste(s)`,actionLabel:'Ouvrir',act:()=>{this.state.activeTab='cases';this.render();}});
      c.protagonists.forEach(p=>{if(p.nom.toLowerCase().includes(q))results.push({type:'Protagoniste',label:`${p.nom} (${c.nom})`,detail:`${p.numeros.length} numéro(s)`,actionLabel:'Analyser',act:()=>this.setPivotProtagonist(c.id,p.id,p.nom)});});
    });
    return results.slice(0,40);
  },

  /* ---------- exports CSV / JSON ---------- */
  download(name,content,mime){
    const blob=new Blob([content],{type:mime||'text/plain;charset=utf-8'});
    const url=URL.createObjectURL(blob); const a=document.createElement('a');
    a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  },
  toCSV(rows,cols){
    const esc=v=>{v=v==null?'':String(v);return /[";\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
    const head=cols.map(c=>c.h).join(';');
    const body=rows.map(r=>cols.map(c=>esc(typeof c.f==='function'?c.f(r):r[c.f])).join(';')).join('\n');
    return head+'\n'+body;
  },
  exportNormalisedCdr(){
    const cols=[{h:'date',f:'date'},{h:'heure',f:'heure'},{h:'appelant_original',f:'appelant_o'},{h:'appelant_normalise',f:'appelant'},{h:'appele_original',f:'appele_o'},{h:'appele_normalise',f:'appele'},{h:'duree',f:'duree'},{h:'type',f:'type'},{h:'imei',f:'imei'},{h:'imsi',f:'imsi'},{h:'cellule',f:'cellule'},{h:'mat',f:'mat'},{h:'localite',f:'localite'},{h:'lat',f:'lat'},{h:'lon',f:'lon'}];
    this.download('aigle_cdr_normalise.csv',this.toCSV(this.state.cdrRows,cols),'text/csv');
  },
  exportMoneyFlow(){
    const cols=[{h:'numero',f:'number'},{h:'total_envoye',f:'envoye'},{h:'total_recu',f:'recu'},{h:'solde_net',f:'net'},{h:'nb_transactions',f:'count'},{h:'nb_destinataires',f:'nbDest'},{h:'nb_emetteurs',f:'nbSrc'},{h:'retransferts_rapides',f:'rapid'},{h:'profil_relais',f:r=>r.relay?'OUI':''}];
    this.download('aigle_flux_om.csv',this.toCSV(this.computeMoneyFlow(),cols),'text/csv');
  },
  exportScores(){
    const cols=[{h:'numero',f:'number'},{h:'score',f:'score'},{h:'bande',f:'bandLabel'},{h:'motifs',f:'reasons'}];
    this.download('aigle_scores.csv',this.toCSV(this.computeScores(),cols),'text/csv');
  },
  exportJson(){
    const {numbers,label}=this.pivotContext();
    const stats=numbers.length?this.computeStatsForNumbers(numbers):null;
    const net=numbers.length?this.computeNetwork(numbers,label):{nodes:[],edges:[]};
    const payload={
      outil:'Aigle',genere_le:new Date().toISOString(),
      pivot:{label,numeros:numbers,statistiques:stats},
      nodes:net.nodes.map(n=>({id:n.label,label:n.label,type:n.weight?'contact':'pivot',weight:n.weight||null})),
      edges:net.edges.map(e=>({label:e.label})),
      qualite:{cdr:this.computeCdrQuality(),om:this.computeOmQuality()},
      anomalies:this.computeAnomalies(),scores:this.computeScores(),
      corrélations:this.computeCorrelations()
    };
    this.download('aigle_export.json',JSON.stringify(payload,null,2),'application/json');
  },

  /* ---------- contexte pivot ---------- */
  pivotContext(){
    const s=this.state;
    if(s.pivotProtagonist){
      const c=s.cases.find(cc=>cc.id===s.pivotProtagonist.caseId);
      const p=c&&c.protagonists.find(pp=>pp.id===s.pivotProtagonist.prId);
      if(p) return {numbers:p.numeros.slice(),label:`${p.nom} (${c.nom})`};
    }
    if(s.pivotNumber) return {numbers:[s.pivotNumber],label:s.pivotNumber};
    return {numbers:[],label:''};
  }
});
