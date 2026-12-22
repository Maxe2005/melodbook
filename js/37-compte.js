/* ---------- compte : lien de connexion par e-mail, synchronisation perso facultative (specs 5.0, § 9.2 à 9.4 ; CP1) ----------
   - Connexion par Google, ou par un lien envoyé par e-mail (Firebase Email Link, sans mot de passe). L'adresse
     saisie est gardée dans localStorage (mbLinkMail) pour finir la connexion au retour du lien ; ouvert sur un
     autre appareil, le lien redemande l'adresse.
   - Se connecter et synchroniser sa bibliothèque perso sont deux choses distinctes. Réglage par compte et par
     appareil : CL.meta.ps[uid] = true | false (absent : la question n'a pas encore été posée). Désactivée, la
     bibliothèque « me » n'est ni lue ni écrite en ligne (ni la couche perso, ni les réglages du compte, ni le
     profil) ; groupes, catalogue et boîte de réception marchent. Activée : comportement 4.07, plus le profil
     users/{uid} = { name, email, sync, u }.
   - La question est posée à la première connexion acceptée de chaque compte sur l'appareil, désactivée par
     défaut. Un compte que cet appareil synchronisait déjà avant la 5.02 la garde sans question (décision de
     Max), ainsi qu'un appareil en mode « en ligne seulement » (sa bibliothèque n'existe qu'en ligne).
   - Désactiver propose « Effacer aussi ma copie en ligne » : songs (et leur h), lists, packs, prefs par lots de
     500, puis le profil ; la boîte de réception reste. Travail gardé dans meta › pswipe, repris au démarrage. */
const PS = { asked: '', wipe: null };
const psOn = () => !!(CL.user && CL.meta.ps && CL.meta.ps[CL.user.uid] === true);
const psKnown = () => !!(CL.user && CL.meta.ps && typeof CL.meta.ps[CL.user.uid] === 'boolean');
function psSet(v) {
  if (!CL.user) return;
  CL.meta.ps = { ...(CL.meta.ps || {}), [CL.user.uid]: !!v };
  clSaveMeta();
}
/* compte accepté (appelé par clAccStart) : lance la synchro perso, ou décide s'il faut poser la question */
function psCheck() {
  if (!CL.user) return;
  if (psOn()) return psStart(true);
  if (psKnown()) return;
  const b = CL.meta.b && CL.meta.b.me;
  // déjà synchronisé par cet appareil (bases connues), ou en ligne seulement : on garde la synchro
  if (DB.online || (CL.meta.uid === CL.user.uid && b && (Object.keys(b.s || {}).length || Object.keys(b.l || {}).length))) {
    psSet(true);
    return psStart(true);
  }
  psAsk(true);
}
/* lance les écoutes perso (bibliothèque « me » et réglages du compte) et écrit le profil */
function psStart(quiet) {
  if (!CL.user || CL.acc !== 'ok' || !CL.accOn) return;
  clListen('me');
  acctListen();
  const pf = CL.meta.pf || {};
  if (!quiet || !pf[CL.user.uid]) psProfile(true);
}
/* arrête les écoutes perso (la copie en ligne connue reste sur l'appareil) */
function psStop() {
  clStop('me');
  if (CL.unsub.acct) CL.unsub.acct();
  CL.unsub.acct = null;
  CL.acctR = null;
}
function psProfile(sync) {
  if (!CL.user || !CL.fs || CL.acc !== 'ok') return Promise.resolve();
  const u = CL.user,
    uid = u.uid;
  clCount(0, 1);
  return CL.fs
    .collection('users')
    .doc(uid)
    .set({
      name: String(u.displayName || myName() || '').slice(0, 100),
      email: String(u.email || '').toLowerCase().slice(0, 200),
      sync: !!sync,
      u: Date.now()
    })
    .then(() => {
      CL.meta.pf = { ...(CL.meta.pf || {}), [uid]: 1 };
      clSaveMeta();
    })
    .catch(e => console.warn('profil', e && e.code));
}
/* la question (première connexion acceptée), ou l'activation depuis le réglage : consentement en clair */
async function psAsk(first) {
  if (!CL.user) return;
  if (first && PS.asked === CL.user.uid) return;
  PS.asked = CL.user.uid;
  // une copie en ligne existe déjà (compte synchronisé ailleurs, avant la 5.02 ou sur un autre appareil)
  let n = -1;
  try {
    const q = await CL.fs.collection('users').doc(CL.user.uid).collection('songs').limit(1).get();
    clCount(1, 0);
    n = q.size;
  } catch (e) {}
  if (!CL.user || (first && psKnown())) return;
  const loc = [...S.songs.values()].filter(s => !s._demo && spaceOf(s) === 'me').length,
    show = () =>
      modal(
        `<h2>Sauvegarder tes chansons en ligne ?</h2><p class="sm">${
          first ? 'Ton compte est accepté : tes groupes arrivent. ' : ''
        }Tes chansons perso, tes listes perso, tes réglages et ta couche perso (favoris, transpositions, annotations…) peuvent être gardés en ligne pour les retrouver sur tes autres appareils.</p>${
          n > 0 ? '<p class="sm" style="margin-top:6px"><b>Ce compte a déjà une bibliothèque en ligne.</b> Elle sera fusionnée avec celle de cet appareil.</p>' : ''
        }<ul class="pscons"><li>L’administrateur de Mélod’Book peut <b>lire</b> ta bibliothèque sauvegardée en ligne et son historique des versions.</li><li>Si une de tes versions est reprise au catalogue officiel, tu en es prévenu et crédité.</li><li>${loc ? (loc > 1 ? `Les ${loc} chansons perso de cet appareil partiront dans ce compte.` : 'La chanson perso de cet appareil partira dans ce compte.') : 'Les chansons perso que tu créeras ici partiront dans ce compte.'}</li></ul><p class="sm">Sans synchro, ta bibliothèque perso reste seulement sur cet appareil : exporte une sauvegarde de temps en temps. Tu peux changer d’avis dans Plus › Compte et groupes.</p><div class="g2" style="margin-top:12px"><button class="big" data-a="psno">${first ? 'Pas maintenant' : 'Annuler'}</button><button class="big acc" data-a="psyes">Synchroniser</button></div>`
      );
  if ($('#modal').hidden) show();
  else {
    const t = setInterval(() => {
      if (!CL.user || psKnown()) return clearInterval(t);
      if ($('#modal').hidden) {
        clearInterval(t);
        show();
      }
    }, 1500);
  }
}
/* désactiver : arrête d'écrire, propose d'effacer la copie en ligne */
function psOffAsk() {
  if (DB.online)
    return toast('En mode en ligne seulement, ta bibliothèque n’existe qu’en ligne : repasse d’abord en mode « Tout sur l’appareil »');
  modal(
    `<h2>Arrêter la sauvegarde en ligne ?</h2><p class="sm">Ta bibliothèque perso reste sur cet appareil, mais ne partira plus en ligne. Tes groupes et le catalogue restent synchronisés.</p><p class="sm" style="margin-top:6px">Tu peux aussi effacer la copie en ligne (chansons, listes, réglages, historique). Pense à le faire sur tes autres appareils aussi : un appareil qui synchronise encore la renverrait.</p><div class="row stomb"><button class="btn" data-a="mclose">Annuler</button><button class="btn" data-a="psoff">Arrêter</button><button class="btn dan" data-a="psoffwipe">Arrêter et effacer la copie en ligne</button></div>`
  );
}
async function psTurnOff(wipe) {
  psSet(false);
  psStop();
  if (wipe) {
    PS.wipe = { uid: CL.user.uid, n: 0 };
    await saveMeta('pswipe', { uid: CL.user.uid });
    psWipeRun();
  } else psProfile(false);
  clRefresh();
  clAllReadyNow();
}
/* plus d'écoute perso : le démarrage n'attend plus la bibliothèque « me » */
function clAllReadyNow() {
  clOpenDone();
  if (CL.st === 'sync' && !CL.fly.size) clState(navigator.onLine ? 'ok' : 'offline');
}
/* efface la copie en ligne par lots de 500, profil en dernier ; repris au démarrage (meta › pswipe) */
async function psWipeRun() {
  const W = PS.wipe;
  if (!W || W.run || !CL.user || CL.user.uid !== W.uid || !CL.fs || CL.acc !== 'ok' || !navigator.onLine) return;
  W.run = true;
  const root = CL.fs.collection('users').doc(W.uid),
    gone = async refs => {
      for (let i = 0; i < refs.length; i += 500) {
        const b = CL.fs.batch();
        for (const r of refs.slice(i, i + 500)) b.delete(r);
        await b.commit();
        const k = Math.min(500, refs.length - i);
        clCount(0, k);
        W.n += k;
        psWipeShow();
      }
    };
  psWipeShow();
  try {
    for (const col of ['songs', 'lists', 'packs', 'prefs']) {
      for (;;) {
        const q = await root.collection(col).limit(500).get();
        clCount(Math.max(1, q.size), 0);
        if (q.empty) break;
        const refs = [];
        if (col === 'songs')
          for (const d of q.docs) {
            const h = await d.ref.collection('h').get();
            clCount(Math.max(1, h.size), 0);
            refs.push(...h.docs.map(x => x.ref));
          }
        await gone([...refs, ...q.docs.map(d => d.ref)]);
      }
    }
    await root.delete();
    clCount(0, 1);
    // plus rien en ligne : la copie connue est oubliée (une prochaine activation repartira d'une lecture complète)
    const M = CL.meta;
    M.b.me = { s: {}, l: {} };
    M.su.me = { s: null, l: null };
    for (const k of ['s', 'l']) {
      for (const [id, o] of Object.entries((M.rx.me && M.rx.me[k]) || {})) if (o && o.x) DB.del('meta', crKey('me', k, id)).catch(() => {});
      CL.R.me[k] = new Map();
    }
    M.rx.me = { s: {}, l: {} };
    M.pk.me = 0;
    stoOcDrop(x => x === 'me');
    M.acct = null;
    if (M.pf) delete M.pf[W.uid];
    clSaveMeta();
    await DB.del('meta', 'pswipe').catch(() => {});
    PS.wipe = null;
    psWipeShow();
    toast('Ta copie en ligne est effacée');
  } catch (e) {
    console.warn('effacement de la copie en ligne', e && e.code);
    W.run = false;
    psWipeShow();
    toast('Effacement interrompu : il reprendra à la prochaine ouverture en ligne');
  }
}
function psWipeShow() {
  const e = $('#pswipe');
  if (e) e.outerHTML = psWipeHTML();
}
function psWipeHTML() {
  const W = PS.wipe;
  if (!W) return '<p id="pswipe" hidden></p>';
  return `<p class="sm" id="pswipe" role="status"><b>Effacement de la copie en ligne</b> : ${W.run ? `${plural(W.n, 'document')} effacé${W.n > 1 ? 's' : ''}…` : 'reprendra dès que l’app sera en ligne.'}</p>`;
}
/* au démarrage : effacement interrompu (appelé par cloudBoot) */
async function psBoot() {
  try {
    const w = await DB.get('meta', 'pswipe');
    if (w && typeof w.uid === 'string') PS.wipe = { uid: w.uid, n: 0 };
  } catch (e) {}
}
/* ligne du réglage dans la carte Synchronisation (compte accepté) */
function psCardHTML() {
  const on = psOn();
  return `<div class="psrow"><p class="pst">Sauvegarder mes chansons en ligne<small>pour les retrouver sur un autre appareil</small></p><div class="segm" role="group" aria-label="Sauvegarder mes chansons en ligne"><button data-a="${on ? 'pstog' : ''}" class="${on ? '' : 'on'}" aria-pressed="${!on}">Non</button><button data-a="${on ? '' : 'pstog'}" class="${on ? 'on' : ''}" aria-pressed="${on}">Oui</button></div><p class="sm">${
    on
      ? 'Tes chansons et listes perso, tes réglages et ta couche perso sont gardés en ligne. L’administrateur de Mélod’Book peut les lire.'
      : `Ta bibliothèque perso reste seulement sur ${DEVICE}. Tes groupes sont synchronisés. Si tu perds ${DEVICE}, tes chansons perso sont perdues : <button class="lnk" data-a="pssave">exporte une sauvegarde</button> de temps en temps.`
  }</p>${psWipeHTML()}</div>`;
}

/* ---------- lien de connexion par e-mail (§ 9.2, D14) ---------- */
const LINK_KEY = 'mbLinkMail';
const linkUrl = () => location.origin + location.pathname;
function linkAsk() {
  modal(
    `<h2>Utiliser une adresse e-mail</h2><p class="sm">Saisis ton adresse e-mail : tu recevras un lien. Touche-le sur cet appareil pour te connecter, sans mot de passe.</p><input type="email" id="lkmail" maxlength="120" placeholder="adresse@exemple.fr" autocomplete="email" aria-label="Adresse e-mail" style="width:100%;margin:10px 0" value="${esc(localStorage.getItem(LINK_KEY) || '')}"><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="lksend">Envoyer le lien</button></div>`
  );
  setTimeout(() => $('#lkmail') && $('#lkmail').focus(), 50);
}
async function linkSend() {
  const em = gpMail(($('#lkmail') || {}).value);
  if (!em) return toast('Saisis une adresse e-mail valide');
  if (!navigator.onLine) return toast('Pas de réseau : réessaie une fois connecté');
  if (!CL.auth) await cloudInit();
  if (!CL.auth) return;
  try {
    await CL.auth.sendSignInLinkToEmail(em, { url: linkUrl(), handleCodeInApp: true });
    localStorage.setItem(LINK_KEY, em);
    modal(
      `<h2>Lien envoyé</h2><p class="mq">Un lien de connexion est parti vers <b>${esc(em)}</b>.</p><p class="sm">Ouvre ta messagerie sur cet appareil et touche le lien. Regarde dans les indésirables si rien n’arrive.</p><button class="big w acc" style="margin-top:12px" data-a="mclose">OK</button>`
    );
  } catch (e) {
    const c = (e && e.code) || '';
    toast(
      {
        'auth/invalid-email': 'Adresse e-mail invalide',
        'auth/operation-not-allowed': 'La connexion par lien n’est pas activée dans Firebase',
        'auth/unauthorized-continue-uri': 'Cette adresse n’est pas autorisée dans Firebase (domaines autorisés)',
        'auth/network-request-failed': 'Pas de réseau : réessaie une fois connecté'
      }[c] || 'Envoi impossible' + (c ? ' (' + c + ')' : '')
    );
  }
}
/* l'URL porte-t-elle un lien de connexion ? (avant le chargement du SDK) */
const linkInUrl = () => /[?&]oobCode=/.test(location.search) && /[?&]mode=signIn/.test(location.search);
/* au retour du lien : connexion, puis l'adresse disparaît de la barre (appelé par cloudInit) */
async function linkFinish(em) {
  if (!CL.auth || !CL.auth.isSignInWithEmailLink(location.href)) return;
  em = em || localStorage.getItem(LINK_KEY);
  if (!em) {
    // ouvert sur un autre appareil (ou une autre appli) : on redemande l'adresse
    modal(
      `<h2>Finir la connexion</h2><p class="sm">Pour terminer, saisis l’adresse e-mail qui a reçu le lien.</p><input type="email" id="lkmail2" maxlength="120" placeholder="adresse@exemple.fr" autocomplete="email" aria-label="Adresse e-mail" style="width:100%;margin:10px 0"><div class="g2"><button class="big" data-a="lkcancel">Annuler</button><button class="big acc" data-a="lkfinish">Me connecter</button></div>`
    );
    return;
  }
  try {
    await CL.auth.signInWithEmailLink(em, location.href);
    localStorage.removeItem(LINK_KEY);
    toast('Connecté avec ' + em);
  } catch (e) {
    const c = (e && e.code) || '';
    toast(
      {
        'auth/invalid-action-code': 'Ce lien a déjà servi ou a expiré : demande-en un nouveau',
        'auth/expired-action-code': 'Ce lien a expiré : demande-en un nouveau',
        'auth/invalid-email': 'Ce n’est pas l’adresse qui a reçu le lien'
      }[c] || 'Connexion impossible' + (c ? ' (' + c + ')' : '')
    );
  }
  linkClean();
}
function linkClean() {
  history.replaceState(history.state, '', linkUrl() + location.hash);
}

Object.assign(A, {
  pstog: () => (psOn() ? psOffAsk() : psAsk(false)),
  psyes: () => {
    closeModal();
    psSet(true);
    psStart(false);
    clRefresh();
    toast('Sauvegarde en ligne de tes chansons en cours');
  },
  psno: () => {
    closeModal();
    if (!psKnown()) psSet(false);
    clRefresh();
  },
  psoff: () => {
    closeModal();
    psTurnOff(false);
    toast('Tes chansons perso ne sont plus sauvegardées en ligne');
  },
  psoffwipe: () => {
    closeModal();
    if (!navigator.onLine) return toast('Pas de réseau : l’effacement demande une connexion');
    psTurnOff(true);
  },
  pssave: () => {
    S.moreSec = 'sauve';
    show('mset');
  },
  lkask: () => linkAsk(),
  lksend: () => linkSend(),
  lkfinish: () => {
    const em = gpMail(($('#lkmail2') || {}).value);
    if (!em) return toast('Saisis une adresse e-mail valide');
    closeModal();
    linkFinish(em);
  },
  lkcancel: () => {
    closeModal();
    linkClean();
  }
});

/* ---------- panneaux rétractables de Compte et groupes et de la page d'un groupe ----------
   Une carte marquée data-fold="clé" devient repliable en touchant son titre. L'état (ouvert ou replié) est retenu sur
   l'appareil ; data-need="texte" met une pastille sur le titre quand le panneau est replié (demande d'accès, problème,
   propositions à traiter…), pour qu'une action attendue ne se cache pas. Les cartes sont souvent redessinées (outerHTML) :
   un observateur les rééquipe au vol. */
const FOLD_KEY = 'mb.fold',
  FOLD_SHUT = { 'g-del': 1 }; // fermés par défaut : zone dangereuse
function foldGet() {
  try {
    return JSON.parse(localStorage.getItem(FOLD_KEY) || '{}') || {};
  } catch (e) {
    return {};
  }
}
function foldOpen(k) {
  const o = foldGet();
  return k in o ? !!o[k] : !FOLD_SHUT[k];
}
function foldApply(c, open) {
  c.classList.toggle('shut', !open);
  const h = c.querySelector('.fch');
  if (h) h.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function foldEquip(root) {
  for (const c of (root || document).querySelectorAll('.card2[data-fold]:not(.fc)')) {
    const h = c.querySelector(':scope > h2, :scope > .pset:first-child > .pst');
    if (!h) continue;
    c.classList.add('fc');
    h.classList.add('fch');
    h.setAttribute('role', 'button');
    h.setAttribute('tabindex', '0');
    h.dataset.a = 'fctog';
    h.dataset.k = c.dataset.fold;
    const need = c.dataset.need;
    h.insertAdjacentHTML('beforeend', `${need ? `<span class="fcn" role="status">${esc(need)}</span>` : ''}<span class="fcc">${ic('down')}</span>`);
    foldApply(c, foldOpen(c.dataset.fold));
  }
}
Object.assign(A, {
  fctog: b => {
    const k = b.dataset.k,
      o = foldGet(),
      open = !foldOpen(k);
    o[k] = open ? 1 : 0;
    try {
      localStorage.setItem(FOLD_KEY, JSON.stringify(o));
    } catch (e) {}
    for (const c of document.querySelectorAll('.card2[data-fold="' + k + '"]')) foldApply(c, open);
  }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('fch')) {
    e.preventDefault();
    A.fctog(e.target);
  }
});
{
  const v = document.getElementById('v-mset');
  if (v) new MutationObserver(() => foldEquip(v)).observe(v, { childList: true, subtree: true });
}
