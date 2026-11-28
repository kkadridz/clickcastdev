/**
 * Données de démonstration.
 *
 * Lancé automatiquement par "npm run dev" : ne fait rien si la base
 * contient déjà des utilisateurs (vos données ne sont jamais écrasées).
 * Pour repartir de zéro : "npm run db:reset" (efface TOUT puis recrée la démo).
 *
 * Les dates sont calculées par rapport au jour du lancement, pour que les
 * annonces de démonstration soient toujours visibles.
 */
import bcrypt from 'bcryptjs';
import { prisma } from '../src/db';
import { ensureSystemRoles } from '../src/modules/access/access';
import { PROVERB_LIBRARY } from '../src/modules/inspiration/library';

const DAY = 24 * 3600 * 1000;

/** Date relative à aujourd'hui, à une heure donnée (heure de l'usine). */
function day(offsetDays: number, hour = 0, minute = 0): Date {
  const d = new Date(Date.now() + offsetDays * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function main() {
  if ((await prisma.user.count()) > 0) {
    console.log('[démo] La base contient déjà des données : rien à faire.');
    return;
  }
  // En production (cloud), pas de mot de passe connu de tous : SEED_PASSWORD est obligatoire.
  if (process.env.NODE_ENV === 'production' && !process.env.SEED_PASSWORD) {
    console.error('❌ [démo] Base vide en production : définissez SEED_PASSWORD (mot de passe des comptes créés).');
    process.exit(1);
  }
  console.log('[démo] Création des données de démonstration…');

  // --- Entités et rôles système ------------------------------------------
  const dz = await prisma.organization.upsert({
    where: { code: 'DZ' },
    update: {},
    create: { code: 'DZ', name: 'Baladna El Djazair', country: 'DZ', timezone: 'Africa/Algiers' },
  });
  const qa = await prisma.organization.upsert({
    where: { code: 'QA' },
    update: {},
    create: { code: 'QA', name: 'Baladna Qatar', country: 'QA', timezone: 'Asia/Qatar' },
  });
  await ensureSystemRoles();
  const roleId = async (key: string) => (await prisma.role.findUniqueOrThrow({ where: { key } })).id;

  // --- Lieux : Entité → Area → Zone → Emplacement exact -----------------
  const place = async (orgId: string, areaName: string, areaDescription: string, zones: Array<[string, string, string[]]>) => {
    const area = await prisma.area.create({ data: { organizationId: orgId, name: areaName, description: areaDescription } });
    const created: Record<string, string> = {};
    for (const [name, description, locations] of zones) {
      const zone = await prisma.zone.create({
        data: { organizationId: orgId, areaId: area.id, name, description, locations: { create: locations.map((l) => ({ name: l })) } },
      });
      created[name] = zone.id;
    }
    return created;
  };
  await place(dz.id, 'Usine', 'Bâtiments de production', [
    ['Production', 'Ateliers et lignes de production', ['Ligne 1 – Lait', 'Ligne 2 – Yaourts', 'Conditionnement']],
    ['Entrée', 'Hall d’accueil et pointeuse', ['Hall – pointeuse']],
  ]);
  await place(dz.id, 'Administration', 'Bâtiment administratif et services', [
    ['Bureaux', 'Bâtiment administratif', ['Accueil', 'Open space RH']],
    ['Cantine', 'Réfectoire', ['Salle principale']],
  ]);
  const qaZones = await place(qa.id, 'Usine', 'Production (Qatar)', [['Production', 'Lignes de production (Qatar)', ['Ligne A']]]);
  await place(qa.id, 'Siège', 'Siège (Qatar)', [['Bureaux', 'Siège (Qatar)', ['Accueil']]]);
  const qaProduction = { id: qaZones['Production']! };

  // --- Comptes ---------------------------------------------------------
  const password = process.env.SEED_PASSWORD || 'Baladna@2026';
  const passwordHash = await bcrypt.hash(password, 12);
  const account = (email: string, name: string, assignments: Array<{ roleId: string; organizationId: string | null; zoneIds?: string[] }>) =>
    prisma.user.create({
      data: {
        email,
        name,
        passwordHash,
        assignments: {
          create: assignments.map((a) => ({
            roleId: a.roleId,
            organizationId: a.organizationId,
            allZones: !a.zoneIds,
            zones: { create: (a.zoneIds ?? []).map((zoneId) => ({ zoneId })) },
          })),
        },
      },
    });
  const admin = await account('admin@demo.local', 'Administrateur', [{ roleId: await roleId('SUPER_ADMIN'), organizationId: null }]);
  await account('rh@demo.local', 'Éditeur RH', [{ roleId: await roleId('EDITOR'), organizationId: dz.id }]);
  const validator = await account('validateur@demo.local', 'Validateur', [{ roleId: await roleId('PUBLISHER'), organizationId: dz.id }]);
  await account('editeur.qatar@demo.local', 'Éditeur Qatar (Production)', [
    { roleId: await roleId('EDITOR'), organizationId: qa.id, zoneIds: [qaProduction.id] },
  ]);
  const manager = await account('manager@demo.local', 'Manager Production', [{ roleId: await roleId('MANAGER'), organizationId: dz.id }]);
  const direction = await account('direction@demo.local', 'Direction', [{ roleId: await roleId('DIRECTION'), organizationId: dz.id }]);

  // --- Annonces ----------------------------------------------------------
  // Champs communs : validées, visibles depuis hier, sans date de fin.
  const base = {
    organizationId: dz.id,
    kind: 'ANNOUNCEMENT',
    status: 'APPROVED',
    startAt: day(-1),
    createdById: admin.id,
    validatedById: validator.id,
    validatedAt: day(-1),
  };

  // 1. Bienvenue – plusieurs nouveaux arrivants regroupés
  await prisma.content.create({
    data: {
      ...base,
      type: 'NEW_JOINER',
      title: 'Bienvenue à nos nouveaux collaborateurs !',
      body: 'Toute l’équipe Baladna est heureuse de vous accueillir.',
      durationSec: 14,
      persons: {
        create: [
          {
            fullName: 'Amina Benali',
            jobTitle: 'Technicienne qualité',
            department: 'Qualité',
            arrivalDate: day(-3),
            message: 'Ravie de rejoindre l’équipe qualité !',
            sortOrder: 0,
          },
          {
            fullName: 'Yacine Merabet',
            jobTitle: 'Opérateur de production',
            department: 'Production',
            arrivalDate: day(-2),
            message: 'Content d’être parmi vous.',
            sortOrder: 1,
          },
          {
            fullName: 'Sarah Haddad',
            jobTitle: 'Chargée RH',
            department: 'Ressources humaines',
            arrivalDate: day(-1),
            message: 'Ma porte est toujours ouverte !',
            sortOrder: 2,
          },
        ],
      },
    },
  });

  // 2. Bienvenue – une personne, en anglais
  await prisma.content.create({
    data: {
      ...base,
      type: 'NEW_JOINER',
      language: 'en',
      title: 'Welcome to the team!',
      body: 'Please give a warm welcome to our new maintenance engineer.',
      durationSec: 10,
      persons: {
        create: [
          {
            fullName: 'Karim Belkacem',
            jobTitle: 'Maintenance Engineer',
            department: 'Maintenance',
            arrivalDate: day(-4),
            message: 'Happy to help keep our lines running!',
          },
        ],
      },
    },
  });

  // 3. Journée off (français)
  await prisma.content.create({
    data: {
      ...base,
      type: 'DAY_OFF',
      title: 'Journée off',
      body: 'L’usine et les bureaux seront fermés. Les équipes de permanence recevront leur planning par leur responsable.',
      offFrom: day(9),
      offTo: day(9),
      durationSec: 10,
    },
  });

  // 4. Journée off (arabe – affichage de droite à gauche)
  await prisma.content.create({
    data: {
      ...base,
      type: 'DAY_OFF',
      language: 'ar',
      title: 'يوم عطلة مدفوع الأجر',
      body: 'نُعلم جميع العمال أن هذه الأيام ستكون أيام عطلة مدفوعة الأجر. نتمنى لكم راحة طيبة!',
      offFrom: day(20),
      offTo: day(21),
      durationSec: 10,
    },
  });

  // 5. Promotion
  await prisma.content.create({
    data: {
      ...base,
      type: 'PROMOTION',
      title: 'Félicitations pour cette promotion !',
      body: 'Merci Mourad pour ton engagement et ton exemplarité. Bonne réussite dans tes nouvelles fonctions !',
      durationSec: 10,
      persons: {
        create: [
          {
            fullName: 'Mourad Saidi',
            jobTitle: 'Chef d’équipe production',
            newJobTitle: 'Responsable de production',
            department: 'Production',
          },
        ],
      },
    },
  });

  // 6. Annonce importante (haute priorité)
  await prisma.content.create({
    data: {
      ...base,
      type: 'IMPORTANT',
      title: 'Port des EPI obligatoire',
      body: 'Casque, chaussures de sécurité, gants et charlotte sont obligatoires dans toutes les zones de production. Merci de respecter les consignes.',
      priority: 10,
      durationSec: 12,
    },
  });

  // 7. Annonce importante (arabe)
  await prisma.content.create({
    data: {
      ...base,
      type: 'IMPORTANT',
      language: 'ar',
      title: 'السلامة أولاً',
      body: 'ارتداء معدات الحماية الفردية إلزامي في جميع مناطق الإنتاج. شكراً لالتزامكم.',
      priority: 5,
      durationSec: 10,
    },
  });

  // 8. Félicitations – naissance
  await prisma.content.create({
    data: {
      ...base,
      type: 'CONGRATS',
      congratsCategory: 'BIRTH',
      title: 'Félicitations Nadia !',
      body: 'Toute l’équipe félicite Nadia pour la naissance de sa petite fille Lina. Bienvenue au monde !',
      durationSec: 10,
      persons: { create: [{ fullName: 'Nadia Boudiaf', department: 'Logistique' }] },
    },
  });

  // 9. Félicitations – ancienneté
  await prisma.content.create({
    data: {
      ...base,
      type: 'CONGRATS',
      congratsCategory: 'SENIORITY',
      title: '10 ans chez Baladna',
      body: 'Merci Rachid pour 10 années d’engagement et de savoir-faire au service de nos produits.',
      durationSec: 10,
      persons: {
        create: [{ fullName: 'Rachid Hamidi', jobTitle: 'Conducteur de ligne', department: 'Production' }],
      },
    },
  });

  // 10. Événement (français)
  await prisma.content.create({
    data: {
      ...base,
      type: 'EVENT',
      title: 'Journée portes ouvertes familles',
      body: 'Venez découvrir l’usine avec vos proches : visites guidées, dégustation et animations pour les enfants.',
      eventAt: day(12, 10, 0),
      eventLocation: 'Parking principal – Entrée de l’usine',
      durationSec: 12,
    },
  });

  // 11. Événement (anglais)
  await prisma.content.create({
    data: {
      ...base,
      type: 'EVENT',
      language: 'en',
      title: 'Food Safety Training',
      body: 'Mandatory session for all quality and production team leaders.',
      eventAt: day(3, 14, 0),
      eventLocation: 'Training room – Admin building',
      durationSec: 10,
    },
  });

  // --- Autres types d'annonce (un exemple de chacun) ---------------------
  await prisma.content.create({
    data: {
      ...base,
      type: 'SAFETY',
      title: 'Zone de conditionnement : EPI obligatoires',
      body: 'Avant d’entrer, vérifiez votre équipement. Aucun accès sans protection complète.',
      eventLocation: 'Ligne de conditionnement',
      priority: 6,
      durationSec: 12,
      details: JSON.stringify({ ppe: ['HELMET', 'GLASSES', 'EARPLUGS', 'GLOVES', 'SHOES', 'HAIRNET'] }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'VISIT',
      title: 'Audit FSSC 22000',
      body: 'Merci de ranger vos postes, de compléter les enregistrements et de porter une tenue propre.',
      eventAt: day(6, 9, 0),
      eventLocation: 'Réception lait, ligne yaourt, laboratoire',
      durationSec: 12,
      details: JSON.stringify({ visitKind: 'AUDIT', visitors: 'Auditeurs Bureau Veritas' }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'TEAM_RECORD',
      title: 'Nouveau record de production !',
      body: 'Bravo à toute l’équipe pour ce travail remarquable, dans le respect de la qualité et de la sécurité.',
      durationSec: 12,
      details: JSON.stringify({ team: 'Ligne 3 – Équipe B', achievement: '52 000 pots en un poste' }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'NEW_PRODUCT',
      title: 'Bientôt dans les magasins',
      body: 'Notre nouveau yaourt à boire, préparé avec le lait de nos fermes. Fabriqué ici, par vous !',
      durationSec: 12,
      details: JSON.stringify({ productName: 'Yaourt à boire fraise 1 L', flavor: 'STRAWBERRY', date: day(15).toISOString() }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'CANTEEN_MENU',
      title: 'Menu du jour',
      body: 'Bon appétit à tous !',
      durationSec: 15,
      details: JSON.stringify({ rows: [
          { label: 'Entrée', value: 'Chorba frik\nSalade variée' },
          { label: 'Plat principal', value: 'Couscous au poulet\nou Lentilles aux légumes' },
          { label: 'Dessert', value: 'Fruit de saison\nYaourt Baladna' },
        ] }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'TRAINING',
      title: 'Formation : bonnes pratiques d’hygiène',
      body: 'Formation obligatoire pour les nouveaux opérateurs et rappel pour les chefs d’équipe.',
      eventAt: day(4, 10, 0),
      eventLocation: 'Salle de formation – bâtiment administratif',
      durationSec: 15,
      details: JSON.stringify({ trainer: 'Service qualité', audience: 'Opérateurs et chefs d’équipe production' }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'JOB_OFFER',
      title: 'Nous recrutons en interne',
      body: 'Diagnostic des pannes, maintenance préventive des lignes. Profil : technicien en électromécanique, 2 ans d’expérience.',
      durationSec: 15,
      details: JSON.stringify({ position: 'Technicien de maintenance', department: 'Maintenance', contact: 'Service RH – bureau 12', date: day(20).toISOString() }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'ADMIN_REMINDER',
      title: 'Visite médicale annuelle',
      body: 'Pensez à prendre rendez-vous auprès de l’infirmerie avant la date limite.',
      durationSec: 10,
      details: JSON.stringify({ date: day(10).toISOString() }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'COUNTDOWN',
      title: 'Journée portes ouvertes familles',
      body: 'Préparez-vous à accueillir vos proches à l’usine !',
      eventAt: day(12, 10, 0),
      endAt: day(12, 23, 59),
      durationSec: 10,
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'RETIREMENT',
      title: 'Bonne retraite Ahmed !',
      body: 'Merci pour ton engagement, ta bonne humeur et tout ce que tu as transmis aux équipes. Profite bien !',
      durationSec: 12,
      persons: { create: [
        { fullName: 'Ahmed Khelifi', jobTitle: 'Chef de quai', department: 'Logistique' },
      ] },
      details: JSON.stringify({ years: 32 }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'CONDOLENCES',
      title: 'Condoléances',
      body: 'La direction et l’ensemble du personnel présentent leurs sincères condoléances à notre collègue et à sa famille.',
      durationSec: 10,
      persons: { create: [
        { fullName: 'Samir Benaissa', department: 'Production' },
      ] },
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'OCCASION',
      language: 'ar',
      title: 'كل عام وأنتم بخير',
      body: 'تتمنى الإدارة لجميع العمال وعائلاتهم شهراً مباركاً.',
      durationSec: 12,
      details: JSON.stringify({ occasion: 'RAMADAN', rows: [
          { label: 'الإدارة', value: '08:00 – 14:00' },
          { label: 'الإنتاج', value: 'حسب المناوبة' },
        ] }),
    },
  });

  await prisma.content.create({
    data: {
      ...base,
      type: 'SOLIDARITY',
      title: 'Collecte de sang à l’usine',
      body: 'Un don peut sauver jusqu’à trois vies. Le camion du centre de transfusion sera présent toute la matinée.',
      eventAt: day(8, 8, 30),
      eventLocation: 'Parking principal',
      durationSec: 12,
      details: JSON.stringify({ solidarityKind: 'BLOOD', howTo: 'Inscription auprès du service RH ou directement sur place' }),
    },
  });

  // 12. Annonce en attente de validation : NE DOIT PAS apparaître sur les écrans
  await prisma.content.create({
    data: {
      organizationId: dz.id,
      kind: 'ANNOUNCEMENT',
      type: 'IMPORTANT',
      status: 'PENDING',
      title: 'Brouillon en attente de validation',
      body: 'Cette annonce n’est pas encore validée.',
      startAt: day(-1),
      createdById: admin.id,
    },
  });

  // --- Bandeau défilant ---------------------------------------------------
  const tickerMessages: Array<{ text: string; language?: string; active?: boolean }> = [
    { text: 'Bienvenue chez Baladna Food Industries – La qualité, c’est l’affaire de tous !' },
    { text: 'Rappel : le port des EPI est obligatoire dans les zones de production.' },
    { text: 'نتمنى لكم يوم عمل سعيد وآمن', language: 'ar' },
    { text: 'Le menu de la semaine est affiché à l’entrée de la cantine.' },
    { text: 'Safety first: report any incident to your supervisor immediately.', language: 'en' },
    { text: 'Pensez à vous hydrater régulièrement pendant votre poste.' },
    { text: 'Message désactivé : ne doit pas s’afficher.', active: false },
  ];
  for (const [i, m] of tickerMessages.entries()) {
    await prisma.tickerMessage.create({
      data: {
        organizationId: dz.id,
        text: m.text,
        language: m.language ?? 'fr',
        active: m.active ?? true,
        sortOrder: i,
        createdById: admin.id,
      },
    });
  }

  // --- Compteur sécurité ---------------------------------------------------
  await prisma.safetyCounter.create({ data: { organizationId: dz.id, lastAccidentAt: day(-128), recordDays: 210 } });
  await prisma.safetyCounter.create({ data: { organizationId: qa.id, lastAccidentAt: day(-45), recordDays: 300 } });

  // --- Qatar : bandeau + message de groupe (diffusé dans les deux entités) ---
  await prisma.tickerMessage.create({
    data: { organizationId: qa.id, text: 'Welcome to Baladna Qatar – Safety first!', language: 'en', createdById: admin.id },
  });
  await prisma.content.create({
    data: {
      ...base,
      type: 'IMPORTANT',
      title: 'Message de la Direction du groupe',
      body: 'Merci à toutes les équipes de Baladna El Djazair et Baladna Qatar pour leur engagement. Ensemble, continuons à produire avec qualité et sécurité.',
      priority: 3,
      durationSec: 12,
      targetMode: 'GROUP',
      organizations: { create: [{ organizationId: qa.id }] },
    },
  });

  // --- Proverbes et idée du jour (El Djazair) -------------------------------
  await prisma.inspirationSettings.create({ data: { organizationId: dz.id } }); // 3 proverbes puis 1 idée, toutes les 3 annonces
  for (const p of PROVERB_LIBRARY) {
    await prisma.proverb.create({ data: { organizationId: dz.id, text: p.text, author: p.author, language: p.language, source: 'LIBRARY' } });
  }
  await prisma.dailyIdea.create({
    data: {
      organizationId: dz.id,
      text: 'Installer un tableau de suggestions à la cantine pour recueillir les idées des équipes de nuit.',
      employeeName: 'Karim B.',
      department: 'Production – équipe de nuit',
      language: 'fr',
      createdById: admin.id,
    },
  });
  await prisma.dailyIdea.create({
    data: {
      organizationId: dz.id,
      text: 'وضع ملصقات بالألوان على الصمامات لتسهيل التعرف عليها أثناء التنظيف.',
      employeeName: 'سمير ع.',
      department: 'الصيانة',
      language: 'ar',
      createdById: admin.id,
    },
  });

  // --- Employé du mois (El Djazair) -----------------------------------------
  const thisMonth = new Date();
  const month = `${thisMonth.getFullYear()}-${String(thisMonth.getMonth() + 1).padStart(2, '0')}`;
  await prisma.employeeNomination.create({
    data: {
      organizationId: dz.id,
      month,
      fullName: 'Amina Belkacem',
      jobTitle: 'Opératrice de conditionnement',
      department: 'Production',
      reason: 'SAFETY',
      details: 'A repéré une fuite sur la ligne 3 et a sécurisé la zone avant l’arrivée de la maintenance. Toujours exemplaire sur le port des EPI.',
      status: 'SELECTED',
      proposedById: manager.id,
      decidedById: direction.id,
      decidedAt: day(-1),
      displayFrom: day(-1),
      displayUntil: day(30),
    },
  });
  await prisma.employeeNomination.create({
    data: {
      organizationId: dz.id,
      month,
      fullName: 'Yacine Haddad',
      jobTitle: 'Technicien qualité',
      department: 'Laboratoire',
      reason: 'INNOVATION',
      details: 'A proposé et mis en place un nouveau contrôle qui réduit de moitié le temps d’attente des analyses.',
      proposedById: manager.id,
    },
  });

  console.log('[démo] Terminé. Comptes de démonstration (mot de passe : %s) :', password);
  console.log('        admin@demo.local (Super Admin) · validateur@demo.local (Publisher, El Djazair)');
  console.log('        rh@demo.local (Editor, El Djazair) · editeur.qatar@demo.local (Editor, Qatar – zone Production)');
  console.log('        manager@demo.local (Manager, El Djazair) · direction@demo.local (Direction, El Djazair)');
}

main()
  .catch((err) => {
    console.error('[démo] Erreur :', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
