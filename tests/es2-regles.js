/* Tests des règles Firestore 5.0 (specs 5.0, § 3.4, 4 et 14) avec l'émulateur.
   Lancer l'émulateur dans tests/emulateur (voir tests/LISEZMOI.md), puis : node tests/es2-regles.js
   (dépendances : @firebase/rules-unit-testing et firebase, depuis npm). */
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  collection,
  query,
  where,
  serverTimestamp,
  deleteField
} = require('firebase/firestore');

const SUPER = 'GeDNGiXphddxGP0eaERwTyDByKn2';
const U = {
  max: { uid: SUPER, email: 'max@test.fr' },
  ad: { uid: 'u_ad', email: 'ad@test.fr' }, // propriétaire de A
  ad2: { uid: 'u_ad2', email: 'ad2@test.fr' }, // admin de A
  ed: { uid: 'u_ed', email: 'ed@test.fr' }, // éditeur de A
  rd: { uid: 'u_rd', email: 'rd@test.fr' }, // lecteur de A
  out: { uid: 'u_out', email: 'out@test.fr' }, // accepté, pas membre
  wait: { uid: 'u_wait', email: 'wait@test.fr' }, // pas encore accepté
  no: { uid: 'u_no', email: 'no@test.fr' } // refusé
};
let pass = 0,
  fail = 0;
async function t(name, p) {
  try {
    await p;
    pass++;
  } catch (e) {
    fail++;
    console.log('✗', name, '—', (e && e.message ? e.message : String(e)).split('\n')[0].slice(0, 200));
  }
}
const item = (j, extra = {}) => ({
  j: JSON.stringify(j),
  u: Date.now(),
  d: false,
  p: 0,
  su: serverTimestamp(),
  ...extra
});

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-melod',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8')
    }
  });
  await env.clearFirestore();
  const db = k => env.authenticatedContext(U[k].uid, { email: U[k].email, email_verified: true }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const A = {
    name: 'Groupe A',
    owner: 'ad@test.fr',
    m: { 'ad@test.fr': 'a', 'ad2@test.fr': 'a', 'ed@test.fr': 'e', 'rd@test.fr': 'r' },
    emails: ['ad@test.fr', 'ad2@test.fr', 'ed@test.fr', 'rd@test.fr'],
    u: 1
  };
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of ['ad', 'ad2', 'ed', 'rd', 'out'])
      await setDoc(doc(f, 'access', U[k].uid), { ok: true, email: U[k].email, u: 1 });
    await setDoc(doc(f, 'access', U.no.uid), { ok: false, email: U.no.email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), A);
    await setDoc(doc(f, 'groups/grpa/songs/s1'), { j: '{}', u: 1, d: false, p: 0, su: new Date(0) });
    await setDoc(doc(f, 'groups/grpa/songs/lk1'), {
      j: '{}',
      u: 1,
      d: false,
      p: 0,
      lk: true,
      su: new Date(0)
    });
    await setDoc(doc(f, 'groups/grpa/songs/old'), { j: '', u: 1, d: true, p: 0, su: new Date(0) });
    await setDoc(doc(f, 'groups/grpa/lists/l1'), { j: '{}', u: 1, d: false, p: 0, su: new Date(0) });
    await setDoc(doc(f, 'groups/grpa/songs/s1/h/1'), { j: '{}', u: 1, by: 'ad@test.fr' });
    await setDoc(doc(f, 'groups/officiel/songs/o1'), { j: '{}', u: 1, d: false, p: 0, su: new Date(0) });
    await setDoc(doc(f, 'groups/officiel/songs/o1/h/1'), { j: '{}', u: 1, by: 'max@test.fr' });
    await setDoc(doc(f, 'groups/grpdel'), { ...A, name: 'Supprimé', del: true });
    await setDoc(doc(f, 'groups/grpdel/songs/s1'), { j: '{}', u: 1, d: false, p: 0, su: new Date(0) });
    await setDoc(doc(f, 'users/u_ed/songs/p1'), { j: '{}', u: 1, d: false, p: 0, su: new Date(0) });
    await setDoc(doc(f, 'users/u_ed'), { name: 'Ed', email: 'ed@test.fr', sync: true, u: 1 });
    await setDoc(doc(f, 'requests/u_x'), { email: 'x@test.fr', name: 'X', prov: 'google', u: 1 });
  });

  // ---------- comptes (§ 9.1) ----------
  await t('anonyme ne lit rien', assertFails(getDoc(doc(anon, 'groups/grpa/songs/s1'))));
  await t(
    'en attente : crée sa demande',
    assertSucceeds(
      setDoc(doc(db('wait'), 'requests', U.wait.uid), {
        email: 'wait@test.fr',
        name: 'W',
        prov: 'google',
        u: 1
      })
    )
  );
  await t('en attente : relit sa demande', assertSucceeds(getDoc(doc(db('wait'), 'requests', U.wait.uid))));
  await t(
    'demande : une seule fois (pas de modification)',
    assertFails(
      setDoc(doc(db('wait'), 'requests', U.wait.uid), {
        email: 'wait@test.fr',
        name: 'W2',
        prov: 'google',
        u: 2
      })
    )
  );
  await t(
    'demande : pas pour un autre',
    assertFails(setDoc(doc(db('wait'), 'requests', 'u_autre'), { email: 'wait@test.fr', u: 1 }))
  );
  await t(
    'demande : adresse du compte',
    assertFails(setDoc(doc(db('out'), 'requests', U.out.uid), { email: 'faux@test.fr', u: 1 }))
  );
  await t(
    'en attente : lit son access (absent)',
    assertSucceeds(getDoc(doc(db('wait'), 'access', U.wait.uid)))
  );
  await t(
    'en attente : ne lit pas l’access d’un autre',
    assertFails(getDoc(doc(db('wait'), 'access', U.ed.uid)))
  );
  await t(
    'en attente : rien en perso',
    assertFails(setDoc(doc(db('wait'), `users/${U.wait.uid}/songs/x`), item({})))
  );
  await t(
    'en attente : rien en groupe (découverte)',
    assertFails(
      getDocs(query(collection(db('wait'), 'groups'), where('emails', 'array-contains', 'wait@test.fr')))
    )
  );
  await t('en attente : pas le catalogue', assertFails(getDoc(doc(db('wait'), 'groups/officiel/songs/o1'))));
  await t('refusé : rien en perso', assertFails(getDoc(doc(db('no'), `users/${U.no.uid}/songs/x`))));
  await t(
    'accepté : écrit sa perso',
    assertSucceeds(
      setDoc(doc(db('out'), `users/${U.out.uid}/songs/x`), item({ id: 'x' }, { by: 'out@test.fr' }))
    )
  );
  // réglages du compte (5.96) : une version d'avant la 5.96 (sans av, ou av < 5096) ne peut plus les écrire
  const pf = `users/${U.out.uid}/prefs/compte`;
  await t('réglages du compte : 5.96 (av 5096) écrit', assertSucceeds(setDoc(doc(db('out'), pf), { j: '{"v":2}', u: 1, av: 5096 })));
  await t('réglages du compte : version suivante écrit', assertSucceeds(setDoc(doc(db('out'), pf), { j: '{"v":2}', u: 2, av: 5097 })));
  await t('réglages du compte : version ancienne (sans av) refusée', assertFails(setDoc(doc(db('out'), pf), { j: '{"v":2}', u: 3 })));
  await t('réglages du compte : av 5095 refusé', assertFails(setDoc(doc(db('out'), pf), { j: '{"v":2}', u: 3, av: 5095 })));
  await t('réglages du compte : av non entier refusé', assertFails(setDoc(doc(db('out'), pf), { j: '{"v":2}', u: 3, av: '5096' })));
  await t(
    'accepté : ne s’accepte pas lui-même',
    assertFails(setDoc(doc(db('wait'), 'access', U.wait.uid), { ok: true, u: 1 }))
  );
  await t('super : liste les demandes', assertSucceeds(getDocs(collection(db('max'), 'requests'))));
  await t('autre : ne liste pas les demandes', assertFails(getDocs(collection(db('ad'), 'requests'))));
  await t(
    'super : accepte',
    assertSucceeds(setDoc(doc(db('max'), 'access', 'u_x'), { ok: true, email: 'x@test.fr', u: 2 }))
  );
  await t('super : efface la demande', assertSucceeds(deleteDoc(doc(db('max'), 'requests', 'u_x'))));
  await t('super : liste les accès', assertSucceeds(getDocs(collection(db('max'), 'access'))));
  await t(
    'admin de groupe : ne décide pas',
    assertFails(setDoc(doc(db('ad'), 'access', U.wait.uid), { ok: true, u: 1 }))
  );

  // ---------- découverte et document du groupe (§ 3.3) ----------
  await t(
    'membre : découverte',
    assertSucceeds(
      getDocs(query(collection(db('rd'), 'groups'), where('emails', 'array-contains', 'rd@test.fr')))
    )
  );
  await t(
    'découverte : pas avec l’adresse d’un autre',
    assertFails(
      getDocs(query(collection(db('out'), 'groups'), where('emails', 'array-contains', 'rd@test.fr')))
    )
  );
  await t('non membre : ne lit pas le groupe', assertFails(getDoc(doc(db('out'), 'groups/grpa'))));
  await t('identifiant libre : lisible', assertSucceeds(getDoc(doc(db('out'), 'groups/libre'))));
  await t('super : lit un groupe sans en être membre', assertSucceeds(getDoc(doc(db('max'), 'groups/grpa'))));
  await t('super : liste tous les groupes', assertSucceeds(getDocs(collection(db('max'), 'groups'))));
  const mine = e => ({ name: 'B', owner: e, m: { [e]: 'a' }, emails: [e], u: 1 });
  await t(
    'création : propriétaire seul admin',
    assertSucceeds(setDoc(doc(db('out'), 'groups/grpb'), mine('out@test.fr')))
  );
  await t(
    'création : pas « officiel »',
    assertFails(setDoc(doc(db('out'), 'groups/officiel'), mine('out@test.fr')))
  );
  await t(
    'création : pas avec d’autres membres',
    assertFails(
      setDoc(doc(db('out'), 'groups/grpc'), {
        ...mine('out@test.fr'),
        m: { 'out@test.fr': 'a', 'rd@test.fr': 'e' },
        emails: ['out@test.fr', 'rd@test.fr']
      })
    )
  );
  await t(
    'création : pas au nom d’un autre',
    assertFails(setDoc(doc(db('out'), 'groups/grpd'), mine('rd@test.fr')))
  );
  await t(
    'création : pas sans accès',
    assertFails(setDoc(doc(db('wait'), 'groups/grpe'), mine('wait@test.fr')))
  );
  await t(
    'création : identifiant valide',
    assertFails(setDoc(doc(db('out'), 'groups/G!'), mine('out@test.fr')))
  );
  const inv = { ...A, m: { ...A.m, 'new@test.fr': 'r' }, emails: [...A.emails, 'new@test.fr'], u: 2 };
  await t('admin : invite', assertSucceeds(setDoc(doc(db('ad2'), 'groups/grpa'), inv)));
  await t(
    'admin : emails == clés de m',
    assertFails(setDoc(doc(db('ad2'), 'groups/grpa'), { ...inv, emails: A.emails }))
  );
  await t(
    'admin : rôle inconnu refusé',
    assertFails(setDoc(doc(db('ad2'), 'groups/grpa'), { ...inv, m: { ...inv.m, 'new@test.fr': 'x' } }))
  );
  await t(
    'admin : ne retire pas le propriétaire',
    assertFails(setDoc(doc(db('ad2'), 'groups/grpa'), { ...inv, m: { ...inv.m, 'ad@test.fr': 'e' } }))
  );
  await t(
    'admin : ne change pas le propriétaire',
    assertFails(setDoc(doc(db('ad2'), 'groups/grpa'), { ...inv, owner: 'ad2@test.fr' }))
  );
  await t('éditeur : n’invite pas', assertFails(setDoc(doc(db('ed'), 'groups/grpa'), { ...inv, u: 3 })));
  await t('lecteur : n’invite pas', assertFails(setDoc(doc(db('rd'), 'groups/grpa'), { ...inv, u: 3 })));
  await t(
    'admin : change un rôle',
    assertSucceeds(
      updateDoc(doc(db('ad2'), 'groups/grpa'), { 'm.new@test.fr': 'e', u: 3 }).catch(() =>
        setDoc(doc(db('ad2'), 'groups/grpa'), { ...inv, m: { ...inv.m, 'new@test.fr': 'e' }, u: 3 })
      )
    )
  );
  await t('admin : exclut', assertSucceeds(setDoc(doc(db('ad2'), 'groups/grpa'), { ...A, u: 4 })));
  await t(
    'propriétaire : transfère à un admin',
    assertSucceeds(setDoc(doc(db('ad'), 'groups/grpa'), { ...A, owner: 'ad2@test.fr', u: 5 }))
  );
  await t(
    'nouveau propriétaire : rend la propriété',
    assertSucceeds(setDoc(doc(db('ad2'), 'groups/grpa'), { ...A, u: 6 }))
  );
  await t(
    'propriétaire : pas à un éditeur',
    assertFails(setDoc(doc(db('ad'), 'groups/grpa'), { ...A, owner: 'ed@test.fr', u: 7 }))
  );
  const rdLeft = { ...A, m: { ...A.m }, emails: A.emails.filter(e => e !== 'rd@test.fr'), u: 8 };
  delete rdLeft.m['rd@test.fr'];
  await t('lecteur : part (sa clé seule)', assertSucceeds(setDoc(doc(db('rd'), 'groups/grpa'), rdLeft)));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'groups/grpa'), A));
  const edLeft = { ...A, m: { ...A.m }, emails: A.emails.filter(e => e !== 'ed@test.fr'), u: 8 };
  delete edLeft.m['ed@test.fr'];
  await t('lecteur : ne retire pas un autre', assertFails(setDoc(doc(db('rd'), 'groups/grpa'), edLeft)));
  const adLeft = { ...A, m: { ...A.m }, emails: A.emails.filter(e => e !== 'ad@test.fr'), u: 8 };
  delete adLeft.m['ad@test.fr'];
  await t(
    'propriétaire : ne part pas sans transférer',
    assertFails(setDoc(doc(db('ad'), 'groups/grpa'), adLeft))
  );
  await t(
    'admin : ne marque pas del',
    assertFails(updateDoc(doc(db('ad2'), 'groups/grpa'), { del: true, u: 9 }))
  );
  await t(
    'super : secours, change le propriétaire (vers un admin)',
    assertSucceeds(updateDoc(doc(db('max'), 'groups/grpa'), { owner: 'ad2@test.fr', u: 9 }))
  );
  await t(
    'super : secours, pas vers un éditeur',
    assertFails(updateDoc(doc(db('max'), 'groups/grpa'), { owner: 'ed@test.fr', u: 10 }))
  );
  await t(
    'super : n’invite pas',
    assertFails(setDoc(doc(db('max'), 'groups/grpa'), { ...inv, owner: 'ad2@test.fr', u: 10 }))
  );
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'groups/grpa'), A));

  // ---------- tableau § 4 : chansons, listes, historique, propositions ----------
  const s = k => doc(db(k), 'groups/grpa/songs/s1');
  await t('lecteur : lit les chansons', assertSucceeds(getDoc(s('rd'))));
  await t('lecteur : lit les listes', assertSucceeds(getDoc(doc(db('rd'), 'groups/grpa/lists/l1'))));
  await t(
    'lecteur : lit l’historique',
    assertSucceeds(getDocs(collection(db('rd'), 'groups/grpa/songs/s1/h')))
  );
  await t('non membre : ne lit pas les chansons', assertFails(getDoc(s('out'))));
  await t('super : lit les chansons d’un groupe', assertSucceeds(getDoc(s('max'))));
  await t(
    'super : n’écrit pas dans un groupe',
    assertFails(setDoc(s('max'), item({ id: 's1' }, { p: 1, by: 'max@test.fr' })))
  );
  await t(
    'lecteur : ne modifie pas une chanson',
    assertFails(setDoc(s('rd'), item({ id: 's1' }, { p: 1, by: 'rd@test.fr' })))
  );
  await t(
    'lecteur : n’ajoute pas de chanson',
    assertFails(setDoc(doc(db('rd'), 'groups/grpa/songs/n1'), item({ id: 'n1' }, { by: 'rd@test.fr' })))
  );
  await t(
    'lecteur : ne modifie pas une liste',
    assertFails(setDoc(doc(db('rd'), 'groups/grpa/lists/l1'), item({ id: 'l1' }, { p: 1 })))
  );
  await t(
    'éditeur : modifie une chanson',
    assertSucceeds(setDoc(s('ed'), item({ id: 's1', t: 1 }, { p: 1, by: 'ed@test.fr' })))
  );
  await t(
    'éditeur : ajoute une chanson',
    assertSucceeds(setDoc(doc(db('ed'), 'groups/grpa/songs/n2'), item({ id: 'n2' }, { by: 'ed@test.fr' })))
  );
  // chanson en deux langues (specs deux langues, § 9) : bl protège la seconde langue des anciennes versions
  {
    const b1 = doc(db('ed'), 'groups/grpa/songs/b1'),
      it = (u, p, x) => ({ j: '{"lg":{"a":"fr","b":"en"}}', u, d: false, p, su: serverTimestamp(), by: 'ed@test.fr', ...x });
    await t('deux langues : création avec bl', assertSucceeds(setDoc(b1, it(10, 0, { bl: true }))));
    await t('deux langues : bl doit être un booléen', assertFails(setDoc(b1, it(11, 10, { bl: 'oui' }))));
    await t('deux langues : ancienne version (sans bl) refusée', assertFails(setDoc(b1, it(11, 10, {}))));
    await t('deux langues : nouvelle version (bl) acceptée', assertSucceeds(setDoc(b1, it(11, 10, { bl: true }))));
    await t('deux langues : langues séparées (bl: false)', assertSucceeds(setDoc(b1, it(12, 11, { bl: false }))));
    await t('deux langues : ensuite, sans bl accepté', assertSucceeds(setDoc(b1, it(13, 12, {}))));
  }
  await t(
    'éditeur : crée une liste',
    assertSucceeds(setDoc(doc(db('ed'), 'groups/grpa/lists/l2'), item({ id: 'l2' })))
  );
  await t(
    'éditeur : garde une version dans l’historique',
    assertSucceeds(setDoc(doc(db('ed'), 'groups/grpa/songs/s1/h/2'), { j: '{}', u: 2, by: 'ed@test.fr' }))
  );
  await t(
    'lecteur : pas d’historique',
    assertFails(setDoc(doc(db('rd'), 'groups/grpa/songs/s1/h/3'), { j: '{}', u: 3, by: 'rd@test.fr' }))
  );
  const cur = async k => (await getDoc(doc(db(k), 'groups/grpa/songs/n2'))).data().u;
  await t(
    'éditeur : ne supprime pas (pierre tombale)',
    assertFails(
      cur('ed').then(u =>
        setDoc(doc(db('ed'), 'groups/grpa/songs/n2'), {
          j: '',
          u: Date.now(),
          d: true,
          p: u,
          by: 'ed@test.fr',
          su: serverTimestamp()
        })
      )
    )
  );
  await t(
    'admin : supprime (pierre tombale)',
    assertSucceeds(
      cur('ad').then(u =>
        setDoc(doc(db('ad'), 'groups/grpa/songs/n2'), {
          j: '',
          u: Date.now(),
          d: true,
          p: u,
          by: 'ad@test.fr',
          su: serverTimestamp()
        })
      )
    )
  );
  await t(
    'éditeur : ne verrouille pas',
    assertFails(
      cur('ed')
        .then(() => getDoc(s('ed')))
        .then(d => setDoc(s('ed'), item({ id: 's1' }, { p: d.data().u, by: 'ed@test.fr', lk: true })))
    )
  );
  await t(
    'admin : verrouille',
    assertSucceeds(
      getDoc(s('ad')).then(d =>
        setDoc(s('ad'), item({ id: 's1' }, { p: d.data().u, by: 'ad@test.fr', lk: true }))
      )
    )
  );
  await t(
    'éditeur : n’écrit pas une chanson verrouillée',
    assertFails(
      getDoc(doc(db('ed'), 'groups/grpa/songs/lk1')).then(d =>
        setDoc(
          doc(db('ed'), 'groups/grpa/songs/lk1'),
          item({ id: 'lk1' }, { p: d.data().u, by: 'ed@test.fr' })
        )
      )
    )
  );
  await t(
    'admin : efface une vieille pierre tombale',
    assertSucceeds(deleteDoc(doc(db('ad'), 'groups/grpa/songs/old')))
  );
  await t(
    'lecteur : propose',
    assertSucceeds(
      setDoc(doc(db('rd'), 'groups/grpa/props/p1'), { j: '{}', fam: 's1', by: 'rd@test.fr', u: 1 })
    )
  );
  await t(
    'proposition : by == son adresse',
    assertFails(setDoc(doc(db('rd'), 'groups/grpa/props/p2'), { j: '{}', by: 'ed@test.fr', u: 1 }))
  );
  await t(
    'non membre : ne propose pas',
    assertFails(setDoc(doc(db('out'), 'groups/grpa/props/p3'), { j: '{}', by: 'out@test.fr', u: 1 }))
  );
  await t('auteur : relit sa proposition', assertSucceeds(getDoc(doc(db('rd'), 'groups/grpa/props/p1'))));
  await t(
    'éditeur : lit les propositions',
    assertSucceeds(getDocs(collection(db('ed'), 'groups/grpa/props')))
  );
  await t(
    'lecteur : ne liste pas toutes les propositions',
    assertFails(getDocs(collection(db('rd'), 'groups/grpa/props')))
  );
  await t(
    'lecteur : liste les siennes',
    assertSucceeds(getDocs(query(collection(db('rd'), 'groups/grpa/props'), where('by', '==', 'rd@test.fr'))))
  );
  await t(
    'éditeur : accepte (efface la proposition)',
    assertSucceeds(deleteDoc(doc(db('ed'), 'groups/grpa/props/p1')))
  );
  await t('lecteur : paquets lus', assertSucceeds(getDocs(collection(db('rd'), 'groups/grpa/packs'))));

  // ---------- officiel ----------
  await t('accepté : lit le catalogue', assertSucceeds(getDoc(doc(db('out'), 'groups/officiel/songs/o1'))));
  await t(
    'accepté : n’écrit pas le catalogue',
    assertFails(
      getDoc(doc(db('out'), 'groups/officiel/songs/o1')).then(d =>
        setDoc(
          doc(db('out'), 'groups/officiel/songs/o1'),
          item({ id: 'o1' }, { p: d.data().u, by: 'out@test.fr' })
        )
      )
    )
  );
  await t(
    'super : écrit le catalogue',
    assertSucceeds(
      getDoc(doc(db('max'), 'groups/officiel/songs/o1')).then(d =>
        setDoc(
          doc(db('max'), 'groups/officiel/songs/o1'),
          item({ id: 'o1' }, { p: d.data().u, by: 'max@test.fr' })
        )
      )
    )
  );
  await t(
    'accepté : pas l’historique du catalogue',
    assertFails(getDocs(collection(db('out'), 'groups/officiel/songs/o1/h')))
  );
  await t(
    'super : historique du catalogue',
    assertSucceeds(getDocs(collection(db('max'), 'groups/officiel/songs/o1/h')))
  );
  await t(
    'accepté : propose au catalogue',
    assertSucceeds(setDoc(doc(db('out'), 'groups/officiel/props/q1'), { j: '{}', by: 'out@test.fr', u: 1 }))
  );

  // ---------- groupe supprimé ----------
  await t('membre : ne lit plus un groupe del', assertFails(getDoc(doc(db('ed'), 'groups/grpdel'))));
  await t('membre : ne lit plus ses chansons', assertFails(getDoc(doc(db('ed'), 'groups/grpdel/songs/s1'))));
  await t(
    'membre : la découverte le voit encore',
    assertSucceeds(
      getDocs(query(collection(db('ed'), 'groups'), where('emails', 'array-contains', 'ed@test.fr')))
    )
  );
  await t(
    'admin : n’écrit plus',
    assertFails(setDoc(doc(db('ad2'), 'groups/grpdel/songs/n'), item({ id: 'n' }, { by: 'ad2@test.fr' })))
  );
  await t(
    'propriétaire : lit pour le ménage',
    assertSucceeds(getDocs(collection(db('ad'), 'groups/grpdel/songs')))
  );
  await t(
    'propriétaire : efface les chansons',
    assertSucceeds(deleteDoc(doc(db('ad'), 'groups/grpdel/songs/s1')))
  );
  await t('propriétaire : efface le groupe', assertSucceeds(deleteDoc(doc(db('ad'), 'groups/grpdel'))));
  await t(
    'propriétaire : marque del',
    assertSucceeds(updateDoc(doc(db('out'), 'groups/grpb'), { del: true, u: 2 }))
  );
  await t(
    'admin non propriétaire : n’efface pas le groupe',
    assertFails(deleteDoc(doc(db('ad2'), 'groups/grpa')))
  );
  await t('super : secours, supprime un groupe', assertSucceeds(deleteDoc(doc(db('max'), 'groups/grpb'))));

  // ---------- exclu ----------
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'groups/grpa'), edLeft));
  await t('exclu : ne lit plus', assertFails(getDoc(s('ed'))));
  await t(
    'exclu : n’écrit plus',
    assertFails(setDoc(doc(db('ed'), 'groups/grpa/songs/n3'), item({ id: 'n3' }, { by: 'ed@test.fr' })))
  );
  await env.withSecurityRulesDisabled(c =>
    setDoc(doc(c.firestore(), 'access', U.rd.uid), { ok: false, u: 2 })
  );
  await t('accès retiré : ne lit plus le groupe', assertFails(getDoc(s('rd'))));

  // ---------- perso, boîte de réception, journal ----------
  await t('perso : un autre ne lit pas', assertFails(getDoc(doc(db('ad'), 'users/u_ed/songs/p1'))));
  await t(
    'super : lit une bibliothèque perso',
    assertSucceeds(getDoc(doc(db('max'), 'users/u_ed/songs/p1')))
  );
  await t('super : lit un profil', assertSucceeds(getDoc(doc(db('max'), 'users/u_ed'))));
  await t(
    'super : n’écrit pas en perso d’un autre',
    assertFails(setDoc(doc(db('max'), 'users/u_ed/songs/z'), item({ id: 'z' }, { by: 'max@test.fr' })))
  );
  await t(
    'inbox : un autre y dépose',
    assertSucceeds(
      setDoc(doc(db('ad'), 'users/u_ed/inbox/i1'), {
        k: 'prop',
        by: 'ad@test.fr',
        n: 'Ad',
        txt: 'coucou',
        u: 1
      })
    )
  );
  await t(
    'inbox : by == son adresse',
    assertFails(setDoc(doc(db('ad'), 'users/u_ed/inbox/i2'), { k: 'prop', by: 'x@test.fr', u: 1 }))
  );
  await t(
    'inbox : taille bornée',
    assertFails(
      setDoc(doc(db('ad'), 'users/u_ed/inbox/i3'), {
        k: 'prop',
        by: 'ad@test.fr',
        txt: 'x'.repeat(3000),
        u: 1
      })
    )
  );
  await t('inbox : l’expéditeur ne relit pas', assertFails(getDoc(doc(db('ad'), 'users/u_ed/inbox/i1'))));
  await t('inbox : le super admin ne la lit pas', assertFails(getDoc(doc(db('max'), 'users/u_ed/inbox/i1'))));
  await t('inbox : le destinataire la lit', assertSucceeds(getDoc(doc(db('ed'), 'users/u_ed/inbox/i1'))));
  await t(
    'inbox : le destinataire l’efface',
    assertSucceeds(deleteDoc(doc(db('ed'), 'users/u_ed/inbox/i1')))
  );
  await t(
    'journal : écrit',
    assertSucceeds(setDoc(doc(db('ad'), 'log/j1'), { k: 'role', g: 'ga', by: 'ad@test.fr', txt: 'x', u: 1 }))
  );
  await t(
    'journal : jamais modifié',
    assertFails(setDoc(doc(db('ad'), 'log/j1'), { k: 'role', g: 'ga', by: 'ad@test.fr', txt: 'y', u: 2 }))
  );
  await t('journal : pas lu par un autre', assertFails(getDoc(doc(db('ad'), 'log/j1'))));
  await t('journal : lu par le super admin', assertSucceeds(getDocs(collection(db('max'), 'log'))));
  await t(
    'adresse non vérifiée : pas membre',
    assertFails(
      getDoc(
        doc(
          env.authenticatedContext(U.ad2.uid, { email: U.ad2.email, email_verified: false }).firestore(),
          'groups/grpa/songs/s1'
        )
      )
    )
  );

  console.log(`${pass} réussis, ${fail} échoués`);
  await env.cleanup();
  process.exit(fail ? 1 : 0);
})();
