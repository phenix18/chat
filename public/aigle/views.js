"use strict";
/* ============================================================================
   AIGLE — views.js : rendu de l'interface (onglets, pivot, thème)
   ========================================================================== */
Object.assign(A,{

  init(){
    // thème
    this._theme=localStorage.getItem('aigle-theme')||'system';
    this.applyTheme();
    document.getElementById('themeBtn').addEventListener('click',()=>{
      this._theme=this._theme==='system'?'light':this._theme==='light'?'dark':'system';
      localStorage.setItem('aigle-theme',this._theme); this.applyTheme();
    });
    this.render();
  },
  applyTheme(){
    const root=document.documentElement;
    if(this._theme==='system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme',this._theme);
    document.getElementById('themeBtn').textContent='Thème : '+({system:'système',light:'clair',dark:'sombre'}[this._theme]);
  },

  render(){
    const s=this.state;
    // onglets
    document.getElementById('tabs').innerHTML=this.tabDefs.map(t=>
      `<button type="button" class="btn ${s.activeTab===t.key?'btn-primary':'btn-ghost'}" data-tab="${t.key}">${t.label}</button>`).join('');
    document.querySelectorAll('#tabs [data-tab]').forEach(b=>b.onclick=()=>{s.activeTab=b.dataset.tab;this.render();});
    // barre pivot
    this.renderPivotBar();
    // vue
    const fn=this['view_'+s.activeTab];
    document.getElementById('view').innerHTML=fn?fn.call(this):'';
    this.bindView();
    window.scrollTo({top:0,behavior:'instant'});
  },

  renderPivotBar(){
    const s=this.state; const nums=this.computeNumbersList();
    const {label}=this.pivotContext(); const hasPivot=!!this.pivotContext().numbers.length;
    const opts=['<option value="">— Sélectionner un numéro —</option>'].concat(
      nums.slice(0,400).map(n=>`<option value="${this.esc(n.number)}" ${s.pivotNumber===n.number?'selected':''}>${this.esc(n.number)} · ${n.count} occ.</option>`)).join('');
    document.getElementById('pivotbar').innerHTML=`
      <div class="field" style="min-width:280px;margin:0;">
        <label for="pivot-select">Numéro pivot (normalisé)</label>
        <select class="input" id="pivot-select">${opts}</select>
      </div>
      <p style="font-size:12px;opacity:.6;max-width:240px;margin:0;">Ou « Analyser » un protagoniste depuis l'onglet Dossiers pour agréger tous ses numéros.</p>
      ${hasPivot?`<span class="tag tag-accent-2">Pivot actif · ${this.esc(label)}</span><button type="button" class="btn btn-ghost" id="clearPivot">Effacer</button>`:''}
      <div style="flex:1"></div>
      <button type="button" class="btn btn-ghost" id="resetBtn">Réinitialiser les données</button>`;
    const sel=document.getElementById('pivot-select');
    sel.onchange=e=>{s.pivotNumber=e.target.value;s.pivotProtagonist=null;this.render();};
    const cp=document.getElementById('clearPivot'); if(cp)cp.onclick=()=>{s.pivotNumber='';s.pivotProtagonist=null;this.render();};
    document.getElementById('resetBtn').onclick=()=>this.handleReset();
  },

  // (re)lie les handlers déclarés en data-* dans chaque vue
  bindView(){
    document.querySelectorAll('[data-act]').forEach(el=>{
      const [fn,...args]=el.dataset.act.split('|');
      el.onclick=()=>{this[fn](...args);};
    });
    document.querySelectorAll('[data-file]').forEach(el=>{el.onchange=e=>this[el.dataset.file](e);});
    document.querySelectorAll('[data-model]').forEach(el=>{
      const key=el.dataset.model;
      el.oninput=e=>{this.setModel(key,e.target.value);};
      if(el.dataset.enter) el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();this[el.dataset.enter]();}};
      if(el.dataset.enteract) el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const[fn,...args]=el.dataset.enteract.split('|');this[fn](...args);}};
    });
    // recherche live
    const sb=document.getElementById('search-input'); if(sb)sb.oninput=e=>{this.state.searchQuery=e.target.value;this.renderSearchResults();};
  },
  setModel(path,val){
    // path forme "cases:draftNom" ou "state:newCaseNom" ou "protaDraft:caseId:field" etc.
    const p=path.split(':');
    if(p[0]==='state') this.state[p[1]]=val;
    else if(p[0]==='numeroDraft') this.state.numeroDrafts[p[1]]=val;
    else if(p[0]==='protaDraft'){this.state.protagonistDrafts[p[1]]=this.state.protagonistDrafts[p[1]]||{nom:'',role:''};this.state.protagonistDrafts[p[1]][p[2]]=val;}
  },

  /* helpers de rendu */
  kpi(kicker,title,body){return `<div class="card elev-sm"><div class="card-kicker">${kicker}</div><div class="card-title">${title}</div>${body?`<p class="card-body">${body}</p>`:''}</div>`;},
  empty(msg){return `<p style="opacity:.7">${msg}</p>`;},

  /* ===================== ONGLETS ===================== */

  view_cases(){
    const s=this.state;
    const casesHtml=s.cases.map(c=>{
      const numberCount=new Set(c.protagonists.flatMap(p=>p.numeros)).size;
      const prot=c.protagonists.map(p=>`
        <div style="border:1px solid var(--color-divider);border-radius:var(--radius-md);padding:var(--space-3);">
          <div class="row" style="justify-content:space-between;align-items:center;">
            <div><strong>${this.esc(p.nom)}</strong> <span style="opacity:.6;font-size:13px;">— ${this.esc(p.role)}</span></div>
            <div class="row" style="gap:var(--space-2);">
              <button type="button" class="btn btn-secondary btn-sm" data-act="setPivotProtagonist|${c.id}|${p.id}|${this.esc(p.nom)}">Analyser</button>
              <button type="button" class="btn btn-ghost btn-sm" data-act="deleteProtagonist|${c.id}|${p.id}">Retirer</button>
            </div>
          </div>
          <div class="row" style="gap:var(--space-2);margin:var(--space-2) 0;">
            ${p.numeros.map(n=>`<span class="tag tag-neutral mono" style="gap:6px;">${this.esc(n)} <button type="button" style="border:none;background:none;cursor:pointer;opacity:.6;padding:0;" data-act="removeNumero|${c.id}|${p.id}|${this.esc(n)}">×</button></span>`).join('')||'<span style="font-size:12px;opacity:.6;">Aucun numéro associé.</span>'}
          </div>
          <div class="row" style="gap:var(--space-2);align-items:center;">
            <input class="input" style="max-width:220px;" type="text" placeholder="Ajouter un numéro" value="${this.esc(s.numeroDrafts[p.id]||'')}" data-model="numeroDraft:${p.id}" data-enteract="addNumero|${c.id}|${p.id}">
            <button type="button" class="btn btn-secondary btn-sm" data-act="addNumero|${c.id}|${p.id}">Associer</button>
          </div>
        </div>`).join('');
      const d=s.protagonistDrafts[c.id]||{nom:'',role:''};
      return `<div class="card elev-sm">
        <div class="row" style="justify-content:space-between;align-items:flex-start;">
          <div>
            <div class="card-kicker">Dossier</div>
            <div class="card-title" style="font-size:18px;">${this.esc(c.nom)}</div>
            <p class="card-body">${this.esc(c.description||'Sans description')}</p>
            <p style="font-size:12px;opacity:.6;">${c.protagonists.length} protagoniste(s) · ${numberCount} numéro(s) associé(s)</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-act="deleteCase|${c.id}">Supprimer</button>
        </div>
        <div class="grid" style="margin-top:var(--space-3);">
          ${prot}
          <div class="row" style="align-items:flex-end;">
            <div class="field" style="margin:0;min-width:180px;"><label>Nom du protagoniste</label><input class="input" type="text" placeholder="Nom / alias" value="${this.esc(d.nom||'')}" data-model="protaDraft:${c.id}:nom"></div>
            <div class="field" style="margin:0;min-width:160px;"><label>Rôle</label><input class="input" type="text" placeholder="Mis en cause, victime…" value="${this.esc(d.role||'')}" data-model="protaDraft:${c.id}:role"></div>
            <button type="button" class="btn btn-primary btn-sm" data-act="addProtagonist|${c.id}">+ Ajouter un protagoniste</button>
          </div>
        </div>
      </div>`;
    }).join('');
    return `
      <div style="margin-bottom:var(--space-4);">
        <div class="card-kicker">Gestion des dossiers</div>
        <div class="card-title" style="font-size:20px;">Dossiers / Affaires</div>
        <p style="font-size:13px;opacity:.7;max-width:760px;">Un dossier regroupe un ou plusieurs protagonistes. Chaque protagoniste peut porter plusieurs numéros, utilisés à la fois pour les appels (CDR) et les transactions Orange Money.</p>
      </div>
      <div class="card elev-sm" style="margin-bottom:var(--space-5);">
        <div class="card-kicker">Nouveau dossier</div>
        <div class="row" style="align-items:flex-end;margin-top:var(--space-2);">
          <div class="field" style="min-width:220px;margin:0;"><label>Nom du dossier</label><input class="input" type="text" placeholder="Ex. Dossier 2026-014" value="${this.esc(s.newCaseNom)}" data-model="state:newCaseNom" data-enter="createCase"></div>
          <div class="field" style="min-width:280px;flex:1;margin:0;"><label>Description</label><input class="input" type="text" placeholder="Objet de l'affaire" value="${this.esc(s.newCaseDesc)}" data-model="state:newCaseDesc" data-enter="createCase"></div>
          <button type="button" class="btn btn-primary" data-act="createCase">Créer le dossier</button>
        </div>
      </div>
      ${s.cases.length?`<div class="grid" style="gap:var(--space-5);">${casesHtml}</div>`:this.empty('Aucun dossier créé pour le moment.')}`;
  },

  view_import(){
    const c=this.computeCdrQuality(), o=this.computeOmQuality();
    const qline=(l,v,warn)=>`<div style="display:flex;justify-content:space-between;gap:12px;"><span>${l}</span><strong class="${warn?'':''}" style="${warn?'color:var(--color-accent-2)':''}">${v}</strong></div>`;
    const cdrBlock=c?`<div style="display:grid;gap:5px;font-size:13px;margin-top:var(--space-3);">
        ${qline('Lignes importées',c.total)}${qline('Période couverte',c.dateRangeLabel)}
        ${qline('Dates/heures illisibles',c.missingDate,c.missingDate)}${qline('Numéro appelant manquant',c.missingAppelant,c.missingAppelant)}
        ${qline('Numéro appelé manquant',c.missingAppele,c.missingAppele)}${qline('Durées négatives',c.negDur,c.negDur)}
        ${qline('Lignes avec IMEI',`${c.withImei} (${c.withImeiPct}%)`)}${qline('Lignes géolocalisées',`${c.withGeo} (${c.withGeoPct}%)`)}
        ${qline('Doublons potentiels',c.duplicates,c.duplicates)}
        <button type="button" class="btn btn-secondary btn-sm" style="margin-top:8px;" data-act="exportNormalisedCdr">Exporter CDR normalisé (CSV)</button>
      </div>`:'';
    const omBlock=o?`<div style="display:grid;gap:5px;font-size:13px;margin-top:var(--space-3);">
        ${qline('Lignes importées',o.total)}${qline('Période couverte',o.dateRangeLabel)}
        ${qline('Dates/heures illisibles',o.missingDate,o.missingDate)}${qline('Expéditeur manquant',o.missingExp,o.missingExp)}
        ${qline('Destinataire manquant',o.missingDest,o.missingDest)}${qline('Montant manquant ou nul',o.missingMontant,o.missingMontant)}
        ${qline('Doublons potentiels',o.duplicates,o.duplicates)}
      </div>`:'';
    const types=this.computeTxTypes();
    const typesBlock=types.length?`<div class="card elev-sm" style="margin-top:var(--space-5);">
        <div class="card-kicker">Orange Money — types de transactions observés</div>
        <p style="font-size:12px;opacity:.7;margin:4px 0 8px;">Codes relevés dans les données. Signification à confirmer — Aigle ne présume aucun code officiel.</p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Code observé</th><th>Occurrences</th><th>Montant cumulé</th><th>Confiance</th></tr></thead><tbody>
        ${types.map(t=>`<tr><td class="mono">${this.esc(t.code)}</td><td>${t.count}</td><td>${this.fmtMoney(t.montant)}</td><td><span class="tag tag-neutral">à confirmer</span></td></tr>`).join('')}
        </tbody></table></div></div>`:'';
    return `<div class="grid g2">
        <div class="card elev-sm">
          <div class="card-kicker">CDR — Appels téléphoniques</div>
          <div class="card-title">Import du fichier d'appels</div>
          <p class="card-body">Colonnes reconnues (alias multiples) : date, heure, appelant, appelé, durée, type, IMEI, IMSI, cellule, MAT, localité, latitude, longitude.</p>
          <div style="margin:var(--space-2) 0;"><label class="btn btn-secondary" for="cdr-file">Charger un CSV</label><input id="cdr-file" type="file" accept=".csv,.txt,text/csv" style="display:none;" data-file="handleCdrFile"></div>
          <p style="font-size:13px;margin:4px 0;">Fichier : <strong>${this.esc(this.state.cdrFileName||'aucun fichier')}</strong></p>
          ${cdrBlock}
        </div>
        <div class="card elev-sm">
          <div class="card-kicker">Orange Money — Transactions</div>
          <div class="card-title">Import du fichier de transactions</div>
          <p class="card-body">Colonnes reconnues (alias multiples) : date, heure, expéditeur, destinataire, montant, frais, type, canal, agent, solde, référence, statut.</p>
          <div style="margin:var(--space-2) 0;"><label class="btn btn-secondary" for="om-file">Charger un CSV</label><input id="om-file" type="file" accept=".csv,.txt,text/csv" style="display:none;" data-file="handleOmFile"></div>
          <p style="font-size:13px;margin:4px 0;">Fichier : <strong>${this.esc(this.state.omFileName||'aucun fichier')}</strong></p>
          ${omBlock}
        </div>
      </div>${typesBlock}`;
  },

  view_search(){
    return `<div class="field" style="max-width:460px;margin-bottom:var(--space-5);">
        <label for="search-input">Rechercher un numéro, un protagoniste ou un dossier</label>
        <input class="input" id="search-input" type="text" value="${this.esc(this.state.searchQuery)}" placeholder="Ex. 70000000, +226 70…, Nom, Dossier 2026-014">
      </div><div id="search-results"></div>`;
  },
  renderSearchResults(){
    const box=document.getElementById('search-results'); if(!box) return;
    const q=this.state.searchQuery.trim();
    if(!q){box.innerHTML=this.empty('Saisissez un terme de recherche.');return;}
    const res=this.computeSearchResults(q);
    if(!res.length){box.innerHTML=this.empty(`Aucun résultat pour « ${this.esc(q)} ».`);return;}
    box.innerHTML=`<div class="grid" style="gap:var(--space-2);">${res.map((r,i)=>
      `<div class="card elev-sm" style="flex-direction:row;justify-content:space-between;align-items:center;gap:var(--space-3);">
        <div><span class="tag tag-neutral" style="margin-right:8px;">${r.type}</span><span class="mono">${this.esc(r.label)}</span> <span style="opacity:.6;font-size:12px;">${this.esc(r.detail)}</span></div>
        <button type="button" class="btn btn-secondary btn-sm" data-res="${i}">${r.actionLabel}</button>
      </div>`).join('')}</div>`;
    this._searchRes=res;
    box.querySelectorAll('[data-res]').forEach(b=>b.onclick=()=>this._searchRes[+b.dataset.res].act());
  },

  view_pivot(){
    const {numbers,label}=this.pivotContext();
    if(!numbers.length) return this.empty('Sélectionnez un numéro pivot, ou un protagoniste depuis l\'onglet Dossiers, pour afficher sa fiche.');
    const st=this.computeStatsForNumbers(numbers);
    const contacts=st.topContacts.map(c=>`<tr><td class="mono">${this.esc(c.number)}</td><td>${c.count}</td><td>${c.dureeFmt}</td><td>${c.in}/${c.out}</td><td><span class="tag ${c.sens==='Bidirectionnelle'?'tag-ok':'tag-neutral'}">${c.sens}</span></td><td><div class="bar"><span style="width:${c.strength}%"></span></div></td></tr>`).join('');
    const flux=st.topFlux.map(f=>`<tr><td class="mono">${this.esc(f.number)}</td><td>${f.envoyeFmt}</td><td>${f.recuFmt}</td><td>${f.count}</td></tr>`).join('');
    return `
      <p style="font-size:13px;opacity:.7;margin-bottom:var(--space-3);">Fiche : <strong>${this.esc(label)}</strong> (${numbers.length} numéro(s) inclus) — <button type="button" class="btn btn-ghost btn-sm" data-act="exportJson">Exporter JSON</button></p>
      <div class="grid g4" style="margin-bottom:var(--space-6);">
        ${this.kpi('Appels',st.totalAppels,`Émis ${st.emis} · Reçus ${st.recus}`)}
        ${this.kpi('Durée cumulée',st.totalDureeFmt,`Moy. ${st.dureeMoyenne} s/appel · ${st.joursActifs} j. actifs`)}
        ${this.kpi('Contacts distincts',st.contactsUniques,`Réciprocité globale ${st.reciprociteRatio}%`)}
        ${this.kpi('Orange Money',st.nbTx+' tx',`Env. ${st.totalEnvoyeFmt} · Reçu ${st.totalRecuFmt}`)}
      </div>
      <p style="font-size:12px;opacity:.6;margin-bottom:var(--space-4);">Période observée : ${st.periodeDebut} → ${st.periodeFin}</p>
      <div class="grid g2">
        <div>
          <div class="card-kicker" style="margin-bottom:8px;">Principaux contacts (appels) — force &amp; réciprocité</div>
          <div class="table-wrap"><table class="table"><thead><tr><th>Numéro</th><th>Appels</th><th>Durée</th><th>In/Out</th><th>Sens</th><th>Force</th></tr></thead><tbody>${contacts||'<tr><td colspan="6" class="text-muted">Aucun appel.</td></tr>'}</tbody></table></div>
        </div>
        <div>
          <div class="card-kicker" style="margin-bottom:8px;">Principaux flux (Orange Money)</div>
          <div class="table-wrap"><table class="table"><thead><tr><th>Numéro</th><th>Envoyé</th><th>Reçu</th><th>Tx</th></tr></thead><tbody>${flux||'<tr><td colspan="4" class="text-muted">Aucune transaction.</td></tr>'}</tbody></table></div>
        </div>
      </div>`;
  },

  view_correlations(){
    const co=this.computeCorrelations();
    return `<p style="font-size:13px;opacity:.7;margin-bottom:var(--space-4);max-width:820px;">Recoupements entre dossiers à partir des numéros associés aux protagonistes et de leurs contacts (appels et transactions). Éléments statistiques à vérifier avant exploitation.</p>
      ${co.length?`<div class="grid" style="gap:var(--space-3);">${co.map(x=>`<div class="card elev-sm" style="flex-direction:row;justify-content:space-between;gap:var(--space-4);align-items:center;"><div><div class="card-title" style="font-size:15px;">${this.esc(x.title)}</div><p class="card-body">${this.esc(x.detail)}</p></div><span class="tag ${x.severityClass}">${x.severityLabel}</span></div>`).join('')}</div>`:this.empty('Aucune corrélation détectée entre les dossiers existants.')}`;
  },

  view_timeline(){
    const {numbers,label}=this.pivotContext();
    if(!this.state.cdrRows.length&&!this.state.omRows.length) return this.empty('Importez un fichier CDR et/ou Orange Money pour afficher la chronologie.');
    const ev=this.computeTimeline(numbers); const shown=ev.slice(0,300);
    return `<p style="font-size:13px;opacity:.7;margin-bottom:var(--space-3);">${numbers.length?'Pivot : '+this.esc(label):'Toutes données'} · ${ev.length} événement(s), les ${Math.min(300,ev.length)} plus récents affichés.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Date / heure</th><th>Type</th><th>Détail</th><th>Info</th></tr></thead><tbody>
      ${shown.map(e=>`<tr><td class="text-muted">${e.dateLabel}</td><td><span class="tag ${e.tagClass}">${e.kind}</span></td><td class="mono">${this.esc(e.label)}</td><td class="text-muted">${this.esc(e.detail)}</td></tr>`).join('')}
      </tbody></table></div>`;
  },

  view_network(){
    const {numbers,label}=this.pivotContext();
    if(!numbers.length) return this.empty('Sélectionnez un numéro ou un protagoniste pivot pour afficher son graphe relationnel.');
    const net=this.computeNetwork(numbers,label);
    if(!net.hasData) return this.empty('Aucune interaction trouvée pour ce pivot.');
    return `<p style="font-size:13px;opacity:.7;margin-bottom:var(--space-3);">${net.nodes.length-1} contacts les plus fréquents (appels + transactions). Épaisseur des liens ∝ nombre d'interactions.</p>
      <svg viewBox="0 0 600 460" style="width:100%;max-width:660px;height:auto;background:var(--color-neutral-100);border-radius:var(--radius-md);">
      ${net.edges.map(e=>`<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="var(--color-neutral-500)" stroke-width="${e.strokeWidth}" opacity="0.6"/>`).join('')}
      ${net.nodes.map(n=>`<circle cx="${n.cx}" cy="${n.cy}" r="${n.r}" fill="${n.fill}"><title>${this.esc(n.label)}${n.weight?' · '+n.weight+' interaction(s)':''}</title></circle>`).join('')}
      ${net.nodes.map(n=>`<text x="${n.cx}" y="${n.ty}" text-anchor="middle" style="font-family:var(--font-body);font-size:11px;fill:var(--color-text);">${this.esc(n.label)}</text>`).join('')}
      </svg>`;
  },

  view_map(){
    const {numbers,label}=this.pivotContext();
    const geo=this.computeGeo(numbers);
    if(!geo.hasData) return this.empty('Aucune donnée de géolocalisation (latitude/longitude) détectée dans le fichier CDR importé.');
    return `<p style="font-size:13px;opacity:.7;margin-bottom:var(--space-3);">Positions de cellules/localités distinctes (${numbers.length?'pivot '+this.esc(label):'toutes données'}). Taille du point ∝ nombre d'appels. Une cellule indique une <em>zone de présence estimée</em>, non une position exacte.</p>
      <svg viewBox="0 0 600 400" style="width:100%;max-width:660px;height:auto;background:var(--color-neutral-100);border-radius:var(--radius-md);">
      ${geo.points.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="var(--color-accent-500)" opacity="0.72"><title>${this.esc(p.label)} · ${p.count} appel(s)</title></circle>`).join('')}
      </svg>`;
  },

  view_temporal(){
    const {numbers,label}=this.pivotContext();
    const hm=this.computeHeatmap(numbers);
    if(!hm.hasData) return this.empty('Importez des données datées pour afficher l\'analyse temporelle.');
    const hours=Array.from({length:24},(_,h)=>`<div style="font-size:9px;opacity:.6;text-align:center;">${h%3===0?h:''}</div>`).join('');
    const rows=hm.rows.map(r=>`<div style="font-size:12px;align-self:center;">${r.dayLabel}</div>${r.cells.map(c=>`<div style="width:20px;height:20px;border-radius:2px;background:${c.v?`color-mix(in oklch,var(--color-accent-500) ${Math.round(c.ratio*90+10)}%,var(--color-bg))`:'var(--color-neutral-100)'};" title="${c.title}"></div>`).join('')}`).join('');
    const sliceLabels=['00–04','04–08','08–12','12–16','16–20','20–24'];
    const slices=hm.slices.map((v,i)=>`<div class="card elev-sm" style="text-align:center;padding:10px;"><div class="card-kicker">${sliceLabels[i]}</div><div class="card-title">${v}</div></div>`).join('');
    return `<p style="font-size:13px;opacity:.7;margin-bottom:var(--space-3);">Répartition horaire des événements (${numbers.length?'Pivot : '+this.esc(label):'Toutes données'}). Maximum : ${hm.max} sur un créneau.</p>
      <div style="display:grid;grid-template-columns:50px repeat(24,20px);gap:2px;overflow-x:auto;padding-bottom:8px;"><div></div>${hours}${rows}</div>
      <div class="card-kicker" style="margin:var(--space-5) 0 var(--space-2);">Tranches horaires</div>
      <div class="grid" style="grid-template-columns:repeat(6,1fr);gap:var(--space-2);">${slices}</div>
      <div class="grid g2" style="margin-top:var(--space-5);">
        ${this.kpi('Zone de présence nocturne (00h–04h)',hm.zoneNuit,'Ne pas conclure automatiquement qu\'il s\'agit du domicile.')}
        ${this.kpi('Zone de présence diurne (lun–ven 9h–12h)',hm.zoneJour,'Ne pas conclure automatiquement qu\'il s\'agit du lieu de travail.')}
      </div>`;
  },

  view_devices(){
    if(!this.state.cdrRows.length) return this.empty('Importez un fichier CDR contenant IMEI/IMSI pour cette vue.');
    const d=this.computeDevices();
    if(!d.length) return this.empty('Aucun IMEI/IMSI détecté dans le fichier CDR.');
    return `<div class="table-wrap"><table class="table"><thead><tr><th>Numéro</th><th>IMEI</th><th>IMSI</th><th>Cellules</th><th>Détail IMEI</th><th>Détail IMSI</th><th>Statut</th></tr></thead><tbody>
      ${d.map(x=>`<tr><td class="mono">${this.esc(x.number)}</td><td>${x.imeiCount}</td><td>${x.imsiCount}</td><td>${x.cellCount}</td><td class="text-muted mono" style="max-width:220px;">${this.esc(x.imeis)}</td><td class="text-muted mono" style="max-width:180px;">${this.esc(x.imsis)}</td><td><span class="tag ${x.flagClass}">${x.flagLabel}</span></td></tr>`).join('')}
      </tbody></table></div>`;
  },

  view_money(){
    if(!this.state.omRows.length) return this.empty('Importez un fichier de transactions Orange Money pour cette vue.');
    const m=this.computeMoneyFlow();
    return `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:var(--space-3);">
        <p style="font-size:13px;opacity:.7;margin:0;max-width:640px;">Solde net = reçu − envoyé. Le profil « relais » signale un compte recevant puis retransférant rapidement vers plusieurs correspondants — <em>vérification complémentaire requise</em>, jamais une preuve.</p>
        <button type="button" class="btn btn-secondary btn-sm" data-act="exportMoneyFlow">Exporter (CSV)</button>
      </div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Numéro</th><th>Envoyé</th><th>Reçu</th><th>Tx</th><th>Dest./Émet.</th><th>Solde net</th><th>Profil</th></tr></thead><tbody>
      ${m.slice(0,80).map(x=>`<tr><td class="mono">${this.esc(x.number)}</td><td>${x.envoyeFmt}</td><td>${x.recuFmt}</td><td>${x.count}</td><td>${x.nbDest}/${x.nbSrc}</td><td><span class="tag ${x.netClass}">${x.netLabel}</span></td><td>${x.relay?'<span class="tag tag-warn">Compte relais ?</span>':'<span class="text-muted">—</span>'}</td></tr>`).join('')}
      </tbody></table></div>`;
  },

  view_anomalies(){
    const a=this.computeAnomalies(); const scores=this.computeScores();
    const scoreTable=scores.length?`
      <div class="row" style="justify-content:space-between;align-items:center;margin:var(--space-5) 0 var(--space-2);">
        <div class="card-kicker" style="margin:0;">Score analytique de priorité (indicateur — ni preuve de fraude ni d'infraction)</div>
        <button type="button" class="btn btn-secondary btn-sm" data-act="exportScores">Exporter scores (CSV)</button>
      </div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Numéro</th><th>Score /100</th><th>Bande</th><th>Motifs</th></tr></thead><tbody>
      ${scores.map(s=>`<tr><td class="mono">${this.esc(s.number)}</td><td><div class="row" style="align-items:center;gap:8px;"><div class="bar" style="width:90px;"><span style="width:${s.score}%"></span></div>${s.score}</div></td><td><span class="tag ${s.bandClass}">${s.bandLabel}</span></td><td class="text-muted">${this.esc(s.reasons)}</td></tr>`).join('')}
      </tbody></table></div>`:'';
    const anoBlock=a.length?`<div class="grid" style="gap:var(--space-3);">${a.map(x=>`<div class="card elev-sm" style="flex-direction:row;justify-content:space-between;gap:var(--space-4);align-items:center;"><div><div class="card-title" style="font-size:16px;">${this.esc(x.title)}</div><p class="card-body">Numéro : <span class="mono">${this.esc(x.number)}</span> — ${this.esc(x.detail)}</p></div><span class="tag ${x.severityClass}">${x.severityLabel}</span></div>`).join('')}</div>`:this.empty('Aucun indicateur d\'anomalie détecté sur les données importées.');
    return anoBlock+scoreTable;
  },

  view_report(){
    const {numbers,label}=this.pivotContext();
    if(!numbers.length) return this.empty('Sélectionnez un numéro ou un protagoniste pivot pour générer le rapport de synthèse.');
    const st=this.computeStatsForNumbers(numbers);
    const anos=this.computeAnomalies().filter(x=>numbers.includes(x.number));
    const contacts=st.topContacts.slice(0,8).map(c=>`<tr><td class="mono">${this.esc(c.number)}</td><td>${c.count}</td><td>${c.dureeFmt}</td><td>${c.sens}</td></tr>`).join('');
    const flux=st.topFlux.slice(0,8).map(f=>`<tr><td class="mono">${this.esc(f.number)}</td><td>${f.envoyeFmt}</td><td>${f.recuFmt}</td></tr>`).join('');
    return `
      <div class="row no-print" style="justify-content:space-between;align-items:center;margin-bottom:var(--space-5);">
        <div>
          <div class="card-kicker">Rapport de synthèse</div>
          <div class="card-title" style="font-size:22px;">${this.esc(label)}</div>
          <p style="font-size:13px;opacity:.7;">Généré le ${new Date().toLocaleString('fr-FR')} — indicateurs statistiques factuels, à corroborer.</p>
        </div>
        <div class="row"><button type="button" class="btn btn-secondary" data-act="exportJson">Exporter JSON</button><button type="button" class="btn btn-primary" data-act="printReport">Imprimer / PDF</button></div>
      </div>
      <div class="grid g4" style="margin-bottom:var(--space-6);">
        ${this.kpi('Appels',st.totalAppels,`Émis ${st.emis} · Reçus ${st.recus}`)}
        ${this.kpi('Durée cumulée',st.totalDureeFmt,`${st.joursActifs} jours actifs`)}
        ${this.kpi('Orange Money',st.nbTx+' tx',`Env. ${st.totalEnvoyeFmt} · Reçu ${st.totalRecuFmt}`)}
        ${this.kpi('Période',st.periodeDebut,'→ '+st.periodeFin)}
      </div>
      <div class="card-kicker" style="margin-bottom:8px;">Indicateurs relevés pour ce pivot</div>
      ${anos.length?`<div class="grid" style="gap:var(--space-2);margin-bottom:var(--space-6);">${anos.map(x=>`<div class="card elev-sm" style="flex-direction:row;justify-content:space-between;gap:var(--space-3);"><p class="card-body">${this.esc(x.title)} — ${this.esc(x.detail)}</p><span class="tag ${x.severityClass}">${x.severityLabel}</span></div>`).join('')}</div>`:`<p style="opacity:.7;margin-bottom:var(--space-6);">Aucun indicateur relevé pour ce pivot.</p>`}
      <div class="grid g2">
        <div><div class="card-kicker" style="margin-bottom:8px;">Principaux contacts</div><div class="table-wrap"><table class="table"><thead><tr><th>Numéro</th><th>Appels</th><th>Durée</th><th>Sens</th></tr></thead><tbody>${contacts||'<tr><td colspan="4" class="text-muted">—</td></tr>'}</tbody></table></div></div>
        <div><div class="card-kicker" style="margin-bottom:8px;">Principaux flux financiers</div><div class="table-wrap"><table class="table"><thead><tr><th>Numéro</th><th>Envoyé</th><th>Reçu</th></tr></thead><tbody>${flux||'<tr><td colspan="3" class="text-muted">—</td></tr>'}</tbody></table></div></div>
      </div>
      <p class="text-muted" style="margin-top:var(--space-6);font-size:12px;">Aigle — rapport factuel. Les scores et profils sont des indicateurs de priorisation de l'analyse humaine, non des conclusions. Ne pas confondre transaction, compte, numéro et personne.</p>`;
  },
  printReport(){window.print();}
});
