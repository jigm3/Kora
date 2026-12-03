// All visitor-facing text lives here so it can be reviewed in one place.
// Only details from the project brief are used. Placeholders are marked TODO.

export const MANTRA_TIBETAN =
  'ཨོཾ་མ་ཎི་པདྨེ་ཧཱུྃ'; // ཨོཾ་མ་ཎི་པདྨེ་ཧཱུྃ

export interface Panel {
  title: string;
  kicker?: string;
  body: string[];
  links?: { label: string; href: string }[];
  embed?: { label: string; src: string };
}

export const BIO: Panel = {
  kicker: 'Welcome',
  title: 'Jigme Thupten',
  body: [
    "Columbia College '28, BA in Mathematics, Computer Science and East Asian Studies.",
    'A first-generation college student from the Philadelphia area. Tibetan, fluent in Tibetan, and preparing for medical school with the goal of becoming a surgeon.',
    'You are walking as Jigme through a small monastery. Walk the kora clockwise, spin the prayer wheels, and light the butter lamps in the hall to the south to see his projects.',
  ],
};

export const PROJECTS: Panel[] = [
  {
    kicker: 'Project',
    title: 'Anatomy Type',
    body: [
      'A 3D anatomy typing game. Learners type the names of real 3D models of bones, nerves and brain, organs, muscles and blood vessels, with lessons, clinical questions and spaced review.',
    ],
    links: [
      { label: 'Play Anatomy Type', href: 'https://jigm3.github.io/Anatomy-Type/' },
      { label: 'Source on GitHub', href: 'https://github.com/jigm3/Anatomy-Type' },
    ],
    embed: { label: 'Play it here', src: 'https://jigm3.github.io/Anatomy-Type/' },
  },
  {
    kicker: 'Project · AI engineering',
    title: 'COVE at IEX Exchange',
    body: [
      'An LLM pipeline that writes, scores and revises its own software tests: the model drafts tests, the pipeline measures how good they are, and the model revises them until they hold up.',
    ],
  },
  {
    kicker: 'Project · Volunteer software developer',
    title: 'Clinic World',
    body: [
      'An open-world version of the Blood Work hematology teaching game, built as a volunteer software developer for the AI in Cancer program in Columbia hematology/oncology (since November 2026).',
    ],
  },
  {
    kicker: 'Project · Language',
    title: 'Medical Tibetan terminology review',
    body: [
      'Reviewing how Monlam AI translation models handle medical Tibetan terminology, bringing fluency in Tibetan together with premedical training.',
    ],
  },
];

// Short explanations for sacred objects. Keep them plain and accurate.
export const SACRED: Record<string, Panel> = {
  prayerWheel: {
    kicker: 'Sacred object',
    title: 'Prayer wheel (mani khorlo)',
    body: [
      `A prayer wheel is a cylinder holding tightly rolled paper printed many times with the mantra Om Mani Padme Hum (${MANTRA_TIBETAN}), the mantra of Chenrezig (Avalokiteshvara), the bodhisattva of compassion.`,
      'Turning the wheel is said to carry the same blessing as reciting every mantra inside it. Wheels are always turned clockwise, the direction the mantra is written and the direction of the kora.',
      'Here a wheel only turns clockwise. Pushing the other way slows it down; it never reverses.',
    ],
  },
  maniStone: {
    kicker: 'Sacred object',
    title: 'Mani stones',
    body: [
      `Mani stones are stones carved, and often painted, with Om Mani Padme Hum (${MANTRA_TIBETAN}). They are offered by pilgrims and piled into long mani walls beside paths and monasteries.`,
      'People walk past them keeping them on the right side, which is the same as walking clockwise.',
    ],
  },
  kora: {
    kicker: 'Practice',
    title: 'Kora',
    body: [
      'Kora means circumambulation: walking around a temple, stupa or sacred mountain as a form of devotion, while reciting prayers or turning prayer wheels.',
      'The kora is always walked clockwise, keeping the sacred place on your right.',
    ],
  },
  butterLamp: {
    kicker: 'Offering',
    title: 'Butter lamps (chöme)',
    body: [
      'Butter lamps are offering lamps, traditionally burning clarified yak butter. Their light stands for wisdom clearing away the darkness of ignorance.',
      'Lamps are one of the traditional offerings placed before the shrine, and pilgrims often add butter to them or light new ones.',
    ],
  },
  prayerFlags: {
    kicker: 'Sacred object',
    title: 'Prayer flags',
    body: [
      'Prayer flags are printed with mantras and prayers, and often with the wind horse (lungta). As the wind moves them, it is said to carry the blessings out across the land.',
      'They are hung in a fixed order of colors: blue, white, red, green and yellow, for sky, wind, fire, water and earth.',
    ],
  },
};

export const SIMPLE_SITE_HREF = './simple/';
