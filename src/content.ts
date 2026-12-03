// All visitor-facing text lives here so it can be reviewed in one place.
// From Jigme's resume and the project brief only. Never: phone number, GPA, transcript,
// pending applications, unpitched research ideas, research data or results, IEX code.

export const MANTRA_TIBETAN =
  'ཨོཾ་མ་ཎི་པདྨེ་ཧཱུྃ'; // ཨོཾ་མ་ཎི་པདྨེ་ཧཱུྃ

export interface Panel {
  title: string;
  kicker?: string;
  body: string[];
  links?: { label: string; href: string }[];
  embed?: { label: string; src: string };
}

export const LINKS = {
  linkedin: { label: 'LinkedIn', href: 'https://www.linkedin.com/in/jigme-thupten' },
  github: { label: 'GitHub', href: 'https://github.com/jigm3' },
  email: { label: 'Email jtt2130@columbia.edu', href: 'mailto:jtt2130@columbia.edu' },
  cv: { label: 'CV (web page)', href: './simple/cv.html' },
};

export const BIO: Panel = {
  kicker: 'Welcome',
  title: 'Jigme Thupten',
  body: [
    "Columbia College '28: BA in Computer Science, Mathematics and East Asian Studies.",
    'A first-generation college student from the Philadelphia area. Tibetan, fluent in Tibetan, and raised in a Buddhist family with monks and nuns among its members. Preparing for medical school, with the goal of becoming a surgeon.',
    'His work sits where medicine meets AI: research on cancer disparities at Memorial Sloan Kettering and on high-altitude adaptation at Penn, and AI engineering in industry.',
    'You walk as Jigme. Walk the kora clockwise and spin the prayer wheels to reveal his timeline, light the butter lamps in the hall to the south to see his projects, and visit the courtyards. The mala at the top left fills as you discover things.',
  ],
};

/** What the elder at the east gate says. */
export const GREETING: Panel = { ...BIO, kicker: 'Tashi delek · welcome' };

/** In date order. Revealed one at a time as you spin the gallery wheels. */
export const TIMELINE: { when: string; title: string; short: string; body: string }[] = [
  {
    when: '2024',
    title: 'Columbia College',
    short: 'Begins Columbia',
    body: 'Starts at Columbia College, studying computer science, mathematics and East Asian studies, with coursework in AI and neuroscience alongside the premedical track.',
  },
  {
    when: 'Summer 2025',
    title: 'Manglovo Health, product engineer intern',
    short: 'Manglovo Health',
    body: 'Builds a voice-enabled health platform at Manglovo Health (now Tessering Biosciences): a FastAPI backend with speech-to-text and natural language processing.',
  },
  {
    when: '2025 – 2026',
    title: 'AI Tibetan language learning assistant',
    short: 'AI Tibetan tutor',
    body: 'Builds a Tibetan language learning chatbot with Whisper speech recognition, transliteration, and Tibetan-language datasets.',
  },
  {
    when: 'Summer 2026',
    title: 'IEX Exchange, software engineer intern',
    short: 'IEX · COVE',
    body: 'Builds COVE, an AI-assisted pipeline that turns written specifications into traceable requirements and test plans, using LangGraph agents that draft, score and revise tests and help find bugs automatically.',
  },
  {
    when: 'Aug – Oct 2026',
    title: 'Morgan Stanley, financial analyst intern',
    short: 'Morgan Stanley',
    body: 'Lama Wealth Management Group, Beverly Hills: builds agentic automation tools in Python and helps prepare pitch books and client materials.',
  },
  {
    when: 'Since Sep 2026',
    title: 'Tishkoff Lab, University of Pennsylvania',
    short: 'Tishkoff Lab · Penn',
    body: 'Undergraduate research assistant studying high-altitude adaptation: proteomics, protein levels and statistical genetics.',
  },
  {
    when: 'Since Oct 2026',
    title: 'Memorial Sloan Kettering Cancer Center',
    short: 'Memorial Sloan Kettering',
    body: 'Undergraduate research assistant in global oncology, using machine learning to study cancer disparities, with interpretable models.',
  },
  {
    when: 'Since Oct 2026',
    title: 'The Tibet Fund, technical volunteer',
    short: 'The Tibet Fund',
    body: 'Volunteers technical help for The Tibet Fund, which supports Tibetan communities in exile.',
  },
  {
    when: 'Since Nov 2026',
    title: 'AI in Cancer, Columbia hematology/oncology',
    short: 'AI in Cancer · Clinic World',
    body: 'Volunteer software developer for the AI in Cancer program, building Clinic World, an open-world version of the Blood Work hematology teaching game.',
  },
];

/** One butter lamp per project, in the hall to the south. */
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
      'An LLM pipeline that writes, scores and revises its own software tests. It turns written specifications into traceable requirements and test plans: agents draft the tests, the pipeline measures how good they are, and the agents revise them until they hold up.',
      'Built with LangGraph subgraphs, with automated bug discovery along the way.',
    ],
  },
  {
    kicker: 'Project · Medical education',
    title: 'Clinic World',
    body: [
      'An open-world version of the Blood Work hematology teaching game, built as a volunteer software developer for the AI in Cancer program in Columbia hematology/oncology (since November 2026).',
    ],
  },
  {
    kicker: 'Project · AI and language',
    title: 'AI Tibetan language learning assistant',
    body: [
      'A chatbot for learning Tibetan: speak or type, and it answers, with Whisper speech recognition, transliteration between Tibetan script and Latin letters, and Tibetan-language datasets (2025–2026).',
    ],
  },
  {
    kicker: 'Project · Health tech',
    title: 'Voice health platform at Manglovo Health',
    body: [
      'A voice-enabled health platform built as a product engineer intern at Manglovo Health (now Tessering Biosciences): a FastAPI backend with speech-to-text and natural language processing (summer 2025).',
    ],
  },
  {
    kicker: 'Project · Language and medicine',
    title: 'Medical Tibetan terminology review',
    body: [
      'Reviewing how Monlam AI translation models handle medical Tibetan terminology, bringing fluency in Tibetan together with premedical training.',
    ],
  },
];

/** The four big chapel wheels on the kora, in the order you reach them walking clockwise. */
export const CHAPTERS: Panel[] = [
  {
    kicker: 'Chapter one',
    title: 'Roots',
    body: [
      'Jigme is Tibetan, grew up in the Philadelphia area, and is the first in his family to go to college. He grew up in a Buddhist family with monks and nuns among its members, and speaks Tibetan fluently.',
      'This monastery is his way of sharing that culture: the kora, the prayer wheels, the butter lamps and the sand mandala inside the temple.',
    ],
  },
  {
    kicker: 'Chapter two',
    title: 'Code',
    body: [
      'Computer science and mathematics at Columbia, with coursework in AI. He builds AI systems: agent pipelines that write and check software tests (COVE at IEX), agentic automation tools (Morgan Stanley), a voice health platform (Manglovo Health) and an AI tutor for Tibetan.',
      'Languages: Python, Java, C++, C, JavaScript and TypeScript, SQL. Tools: FastAPI, React, Docker, scikit-learn, TensorFlow, LangGraph, Google Cloud and AWS.',
    ],
  },
  {
    kicker: 'Chapter three',
    title: 'Medicine',
    body: [
      'Premed, with the goal of becoming a surgeon. Research on cancer disparities at Memorial Sloan Kettering and on high-altitude adaptation in the Tishkoff Lab at Penn.',
      'He builds tools for learning medicine, too: Anatomy Type, and Clinic World for the AI in Cancer program at Columbia. The medicine hall to the north tells more.',
    ],
  },
  {
    kicker: 'Chapter four',
    title: 'Community',
    body: [
      'Technical volunteer for The Tibet Fund, past board member and Head of Mentorship at Rokpa, a mentor on the Columbia Neuroscience Society Neuromentorship Team, and part of the SEO program.',
      'The classroom and the debate courtyard on the way to the temple tell more.',
    ],
  },
];

export const PLACES: Record<string, Panel> = {
  classroom: {
    kicker: 'The classroom · mentoring',
    title: 'Teaching and mentoring',
    body: [
      'Young monks learn to read and memorize texts from a teacher, the way Jigme has been helped and has helped others along.',
      'Rokpa: board member and Head of Mentorship (until September 2026). Columbia Neuroscience Society: the Neuromentorship Team, bringing neuroscience to students in Harlem. The SEO program. Tutoring.',
    ],
  },
  debate: {
    kicker: 'The debate courtyard · community',
    title: 'Community',
    body: [
      'In monastic debate, one monk sits and defends a position while another stands and questions him. Each point is pressed with a clap: the right hand comes down onto the left palm, often explained as joining compassion and wisdom.',
      'Technical volunteer for The Tibet Fund (since October 2026), which supports Tibetan communities in exile, and years of organizing in the Tibetan community.',
    ],
  },
  contact: {
    kicker: 'The bell · contact',
    title: 'Get in touch',
    body: ['Thank you for visiting. The best ways to reach Jigme are below.'],
    links: [LINKS.email, LINKS.linkedin, LINKS.github, LINKS.cv],
  },
  medicine: {
    kicker: 'The medicine hall · north',
    title: 'Medicine',
    body: [
      'Premed at Columbia, on the way to surgery.',
      'Research: Memorial Sloan Kettering (global oncology; machine learning on cancer disparities) and the Tishkoff Lab at Penn (high-altitude adaptation; proteomics). Clinical shadowing: details to come.',
      'Teaching tools: Anatomy Type and Clinic World.',
    ],
  },
  library: {
    kicker: 'The library · west',
    title: 'AI and engineering',
    body: [
      'COVE at IEX Exchange: LangGraph agents that turn specifications into requirements and test plans and revise their own tests. Agentic automation in Python at Morgan Stanley. A voice health platform at Manglovo Health. An AI tutor for Tibetan built on Whisper. A review of medical Tibetan in Monlam AI translation models.',
    ],
  },
  skip: {
    kicker: 'Prefer reading?',
    title: 'The simple site',
    body: ['Everything here is also on a plain, fast page.'],
    links: [{ label: 'Open the simple site', href: './simple/' }],
  },
};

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
  wheelOfLife: {
    kicker: 'Sacred painting',
    title: 'The Wheel of Life (sipa khorlo)',
    body: [
      'Painted at the entrance of monasteries, the Wheel of Life shows how beings cycle through existence. It is held by Yama, the lord of death.',
      'At the hub, a pig, a snake and a rooster stand for ignorance, aversion and attachment. Around them are the realms of rebirth, and on the rim the twelve links of dependent origination. Outside the wheel, the Buddha points the way out.',
      'Here it hangs covered by its curtain until the painting (a public-domain historical work) is added.',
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

// ---------------------------------------------------------------- Inside the halls

/** Mala keys for things found indoors (registered up front so the bead count is stable). */
export const INDOOR_KEYS = [
  'temple', 'shakyamuni', 'mandala', 'sweep', 'medicineBuddha', 'blueBeryl', 'family', 'bodhgaya',
  'medhall', 'premed', 'shadowing', 'msk', 'tishkoff', 'surgery',
  'libhall', 'scroll-cove', 'scroll-ms', 'scroll-manglovo', 'scroll-tibetan', 'scroll-monlam', 'scriptorium',
];

export const TEMPLE: Record<string, Panel> = {
  enter: {
    kicker: 'The temple',
    title: 'Roots',
    body: [
      'Larger inside than it looks. Ahead, the main shrine of the Buddha Shakyamuni. On the left, monks are making a sand mandala; on the right is the chapel of the Medicine Buddha. Between them the assembly is chanting.',
    ],
  },
  shakyamuni: {
    kicker: 'Main shrine',
    title: 'The Buddha Shakyamuni',
    body: [
      'Shakyamuni is the historical Buddha, who taught in India some 2,500 years ago. The main hall of a Tibetan monastery usually centers on him, flanked by other buddhas and bodhisattvas.',
      'Rows of butter lamps burn before the shrine as offerings of light.',
    ],
  },
  mandala: {
    kicker: 'Sacred art',
    title: 'The sand mandala (dul tson kyil khor)',
    body: [
      'Over days or weeks, monks lay colored sand grain by grain from metal funnels (chakpur), working from the center outward. The mandala is the palace of a deity seen from above: four gates, each side in the color of its direction, inside circles of fire, vajras and lotus petals.',
      'When it is finished it is ceremonially swept away, a teaching on impermanence. The sand is gathered and poured into flowing water to carry its blessing out into the world.',
    ],
  },
  mandalaWorking: {
    kicker: 'Sacred art',
    title: 'The monks are still at work',
    body: ['The mandala is not finished yet. Watch the monks for a while; when the last ring is laid you may sweep it away.'],
  },
  medicineBuddha: {
    kicker: 'Chapel',
    title: 'The Medicine Buddha (Sangye Menla)',
    body: [
      'The Medicine Buddha is deep blue, the color of lapis lazuli. His left hand holds a bowl of medicine, and his right hand rests on his knee holding the stem of the myrobalan (arura), the "king of medicines".',
      'Practitioners of Tibetan medicine, Sowa Rigpa, pray to him for healing of body and mind.',
    ],
  },
  blueBeryl: {
    kicker: 'Medical paintings',
    title: 'The Blue Beryl paintings',
    body: [
      'In the late 1600s the regent Desi Sangye Gyatso had a set of 79 medical paintings made to illustrate his commentary on the Four Medical Tantras, called the Blue Beryl. They show anatomy, diagnosis, medicines and treatment, and the trees of Sowa Rigpa that map the whole of medicine as roots, trunks, branches and leaves.',
      'They hang here behind curtains until the public-domain images are added.',
    ],
  },
  family: {
    kicker: 'Roots',
    title: 'Family',
    body: [
      'Jigme grew up in a Buddhist family with monks and nuns among its members. Photographs of family and of the monasteries they belong to will hang here.',
    ],
  },
  bodhgaya: {
    kicker: 'Roots',
    title: 'Bodh Gaya',
    body: ['Bodh Gaya, in India, is where the Buddha attained enlightenment under the Bodhi tree. The story of Jigme\'s pilgrimage there is coming soon.'],
  },
  end: {
    kicker: 'Impermanence',
    title: 'Thank you for visiting',
    body: [
      'The mandala is swept from the edges to the center and the colors run together into one small pile of sand. Nothing made lasts; the care that went into making it does.',
    ],
    links: [LINKS.email, LINKS.linkedin, LINKS.cv, { label: 'The simple site', href: './simple/' }],
  },
};

export const MEDHALL: Record<string, Panel> = {
  enter: {
    kicker: 'The medicine hall',
    title: 'From premed toward surgery',
    body: ['Walk the hall from the door to the far end: the path so far, and where it leads.'],
  },
  premed: {
    kicker: 'Station one',
    title: 'Premed at Columbia',
    body: [
      "Columbia College '28, on the premedical track alongside computer science, mathematics and East Asian studies, with coursework in neuroscience.",
      'Through the Columbia Neuroscience Society Neuromentorship Team he helps bring neuroscience to students in Harlem.',
    ],
  },
  shadowing: {
    kicker: 'Station two',
    title: 'Clinical shadowing',
    body: ['Time spent shadowing physicians, and what it showed him about medicine and surgery. Details to come.'],
  },
  msk: {
    kicker: 'Research',
    title: 'Memorial Sloan Kettering Cancer Center',
    body: [
      'Undergraduate research assistant in global oncology (since October 2026): machine learning to study cancer disparities, with interpretable models so the findings can be explained.',
    ],
  },
  tishkoff: {
    kicker: 'Research',
    title: 'Tishkoff Lab, University of Pennsylvania',
    body: [
      'Undergraduate research assistant (since September 2026) studying how human populations adapt to high altitude, with proteomics and statistical genetics. A question close to home for Tibetans.',
    ],
  },
  surgery: {
    kicker: 'Where the path leads',
    title: 'Surgery',
    body: ['The goal: medical school, and then surgery, with the tools of computing and the care learned at home.'],
  },
};

export const LIBRARY: Record<string, Panel> = {
  enter: {
    kicker: 'The library',
    title: 'AI and engineering',
    body: [
      'Monastic libraries keep texts as long unbound pages wrapped in cloth (pecha). Each scroll here holds one of Jigme\'s AI and engineering projects. At the back, the scribes copy a scroll down the line, the way COVE turns a specification into checked tests.',
    ],
  },
  scriptorium: {
    kicker: 'How COVE works',
    title: 'The scribes',
    body: [
      'The first scribe reads the specification. The second writes it out as requirements, each traced back to its source. The third drafts the tests. The fourth checks them, and sends weak ones back up the line to be revised, until every test holds up.',
      'That is the shape of COVE, the AI pipeline Jigme built at IEX Exchange with LangGraph agents.',
    ],
  },
};
