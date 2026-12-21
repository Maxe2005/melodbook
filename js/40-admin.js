/* ---------- Plus › Administration (specs 5.0, § 9.1 et 10.3) ----------
   Chargé à la demande par adminOpen() (js/13-plus-creer.js), hors de FILES (sw.js) et de index.html. Visible
   seulement pour le super admin : la protection est dans les règles Firestore (isSuper()), le bouton n'est qu'un
   confort. En ligne seulement : tout est lu en direct, rien n'est gardé sur l'appareil.

   Première section (ES2) : Utilisateurs › Demandes d'accès. Chaque nouveau compte écrit requests/{uid} à sa
   première connexion ; le super admin accepte ou refuse (access/{uid} = { ok, email, u }, la demande est
   effacée), et peut retirer l'accès plus tard (ok: false) ou le rendre. Une demande dit aussi dans quels groupes
   l'adresse est déjà invitée (« invité dans Groupe A »), pour aider à décider. Les autres sections (Catalogue,
   Groupes et secours, Journal) arrivent avec CO2. */
const ADM = { st: 'load', req: [], acc: [], inv: new Map(), err: '', busy: new Set() };

async function admLoad() {
  ADM.st = 'load';
  ADM.err = '';
  try {
    const [rq, ac] = await Promise.all([
      CL.fs.collection('requests').orderBy('u', 'desc').limit(200).get(),
      CL.fs.collection('access').limit(500).get()
    ]);
    clCount(Math.max(1, rq.size) + Math.max(1, ac.size), 0);
    ADM.req = rq.docs.map(d => ({ uid: d.id, ...(d.data() || {}) }));
    ADM.acc = ac.docs
      .map(d => ({ uid: d.id, ...(d.data() || {}) }))
      .sort((a, b) => String(a.email || '').localeCompare(String(b.email || '')));
    // invitations en attente : les groupes où l'adresse figure déjà
    ADM.inv = new Map();
    await Promise.all(
      ADM.req
        .filter(r => typeof r.email === 'string' && r.email)
        .slice(0, 30)
        .map(async r => {
          try {
            const q = await CL.fs
              .collection('groups')
              .where('emails', 'array-contains', r.email)
              .limit(10)
              .get();
            clCount(Math.max(1, q.size), 0);
            ADM.inv.set(
              r.uid,
              q.docs
                .filter(d => !(d.data() || {}).del)
                .map(d => {
                  const x = d.data() || {};
                  return { name: x.name || d.id, owner: x.owner || '' };
                })
            );
          } catch (e) {}
        })
    );
    // une demande déjà tranchée (accès écrit, demande pas effacée) n'est plus en attente
    const done = new Set(ADM.acc.map(a => a.uid));
    ADM.req = ADM.req.filter(r => !done.has(r.uid));
    CL.reqN = ADM.req.length;
    reqBadge();
    ADM.st = 'ok';
  } catch (e) {
    console.warn('administration', e && e.code);
    ADM.st = 'err';
    ADM.err =
      e && e.code === 'permission-denied'
        ? 'accès refusé par la base : les règles Firestore 5.0 sont-elles publiées ?'
        : (e && e.code) || 'erreur inconnue';
  }
}

const admWho = x =>
  `<span class="t1">${esc(x.name || (x.email || '').split('@')[0] || 'Sans nom')}</span><span class="a1">${esc(x.email || x.uid)}</span>`;
function admReqHTML(r) {
  const inv = ADM.inv.get(r.uid) || [],
    busy = ADM.busy.has(r.uid) ? ' disabled' : '';
  return `<li class="admr"><div class="admw">${admWho(r)}<span class="a1">${esc(r.prov === 'google.com' ? 'Google' : r.prov || '')}${r.u ? ' · ' + esc(ago(r.u)) : ''}</span>${inv
    .map(
      g =>
        `<span class="adminv">invité dans ${esc(g.name)}${g.owner ? ' par ' + esc(g.owner.split('@')[0]) : ''}</span>`
    )
    .join(
      ''
    )}</div><div class="row"><button class="btn acc" data-a="admok" data-uid="${esc(r.uid)}"${busy}>${ic('check')}Accepter</button><button class="btn dan" data-a="admno" data-uid="${esc(r.uid)}"${busy}>${ic('x')}Refuser</button></div></li>`;
}
function admAccHTML(a) {
  const busy = ADM.busy.has(a.uid) ? ' disabled' : '';
  return `<li class="admr"><div class="admw">${admWho(a)}${a.u ? `<span class="a1">${a.ok ? 'accepté' : 'refusé'} ${esc(ago(a.u))}</span>` : ''}</div><div class="row">${
    a.ok
      ? `<button class="btn dan" data-a="admrm" data-uid="${esc(a.uid)}"${busy}>Retirer l’accès</button>`
      : `<button class="btn" data-a="admok" data-uid="${esc(a.uid)}"${busy}>${ic('check')}Accepter</button>`
  }</div></li>`;
}
function rAdmin() {
  const v = $('#v-mset');
  if (!v || S.view !== 'mset' || S.moreSec !== 'admin') return;
  const head = `<button class="btn back" data-a="goback">${ic('back')}Plus</button><h1>Administration</h1>`;
  if (!isSuperUser()) {
    v.innerHTML =
      head + '<div class="card2"><p class="sm">Réservé à l’administrateur de Mélod’Book.</p></div>';
    return;
  }
  if (!navigator.onLine || !CL.fs) {
    v.innerHTML =
      head +
      `<div class="card2 adm"><p class="sm" role="status">Administration disponible en ligne seulement</p><button class="btn" style="margin-top:10px" data-a="admre">${ic('refresh')}Réessayer</button></div>`;
    return;
  }
  if (ADM.st === 'load' && !ADM.loading) {
    ADM.loading = admLoad().then(() => {
      ADM.loading = null;
      rAdmin();
    });
  }
  let body;
  if (ADM.st === 'load') body = '<p class="sm" role="status">Chargement…</p>';
  else if (ADM.st === 'err')
    body = `<p class="err">Problème : ${esc(ADM.err)}</p><button class="btn" style="margin-top:10px" data-a="admre">${ic('refresh')}Réessayer</button>`;
  else {
    const ok = ADM.acc.filter(a => a.ok === true),
      no = ADM.acc.filter(a => a.ok !== true);
    body = `<h3 class="admh">Demandes d’accès${ADM.req.length ? ` <span class="pbadge">Demandes · ${ADM.req.length}</span>` : ''}</h3>${
      ADM.req.length
        ? `<ul class="hl adml">${ADM.req.map(admReqHTML).join('')}</ul>`
        : '<p class="sm">Aucune demande en attente.</p>'
    }<h3 class="admh">Comptes acceptés (${ok.length})</h3>${
      ok.length
        ? `<ul class="hl adml">${ok.map(admAccHTML).join('')}</ul>`
        : '<p class="sm">Aucun pour l’instant.</p>'
    }${no.length ? `<h3 class="admh">Comptes refusés ou retirés (${no.length})</h3><ul class="hl adml">${no.map(admAccHTML).join('')}</ul>` : ''}<button class="btn" style="margin-top:12px" data-a="admre">${ic('refresh')}Actualiser</button>`;
  }
  v.innerHTML =
    head +
    `<div class="card2 adm"><h2>Utilisateurs</h2><p class="sm">Chaque nouveau compte demande l’accès à sa première connexion. Accepté, il retrouve la synchro, ses groupes et le catalogue ; refusé, l’app reste locale sur ses appareils. Le super admin, toi, est toujours accepté.</p>${body}</div>`;
}

/* accepte, refuse ou retire : access/{uid} écrit, la demande effacée (une seule écriture groupée) */
async function admDecide(uid, ok) {
  if (ADM.busy.has(uid)) return;
  const r = ADM.req.find(x => x.uid === uid),
    a = ADM.acc.find(x => x.uid === uid),
    email = String((r && r.email) || (a && a.email) || '').slice(0, 200);
  ADM.busy.add(uid);
  rAdmin();
  try {
    const b = CL.fs.batch();
    b.set(CL.fs.collection('access').doc(uid), { ok: !!ok, email, u: Date.now() });
    if (r) b.delete(CL.fs.collection('requests').doc(uid));
    await b.commit();
    clCount(0, r ? 2 : 1);
    ADM.req = ADM.req.filter(x => x.uid !== uid);
    const n = { uid, ok: !!ok, email, name: (r && r.name) || (a && a.name) || '', u: Date.now() };
    ADM.acc = [...ADM.acc.filter(x => x.uid !== uid), n].sort((x, y) =>
      String(x.email || '').localeCompare(String(y.email || ''))
    );
    CL.reqN = ADM.req.length;
    reqBadge();
    toast(ok ? 'Accès accordé à ' + (email || 'ce compte') : 'Accès refusé à ' + (email || 'ce compte'));
  } catch (e) {
    console.warn('administration', e && e.code);
    toast('Impossible d’enregistrer la décision' + (e && e.code ? ' (' + e.code + ')' : ''));
  }
  ADM.busy.delete(uid);
  rAdmin();
}
Object.assign(A, {
  admok: b => admDecide(b.dataset.uid, true),
  admno: b => {
    const r = ADM.req.find(x => x.uid === b.dataset.uid);
    ask(
      `Refuser l’accès à ${(r && r.email) || 'ce compte'} ? L’app restera locale sur ses appareils. Tu pourras l’accepter plus tard.`,
      'Refuser',
      () => admDecide(b.dataset.uid, false)
    );
  },
  admrm: b => {
    const a = ADM.acc.find(x => x.uid === b.dataset.uid);
    ask(
      `Retirer l’accès à ${(a && a.email) || 'ce compte'} ? Ses appareils arrêtent la synchro et ne lisent plus ses groupes ; ses chansons restent sur ses appareils.`,
      'Retirer',
      () => admDecide(b.dataset.uid, false)
    );
  },
  admre: () => {
    ADM.st = 'load';
    rAdmin();
  }
});
