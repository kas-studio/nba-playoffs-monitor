/**
 * Store listings for Apple App Store & Google Play Console (`store-listing/listing.json`),
 * field character-limit validators, markdown renderer (`store-listing/LISTINGS.md`),
 * and structured `v3.0.0` "Floodlight Arena" player-first update highlights shared
 * with the in-app `WhatsNewModal4a` continuity card.
 */

export const LISTING_LIMITS = Object.freeze({
  apple: Object.freeze({
    name: 30,
    subtitle: 30,
    promotionalText: 170,
    whatsNew: 4000,
    keywords: 100,
    description: 4000,
  }),
  google: Object.freeze({
    title: 30,
    shortDescription: 80,
    whatsNew: 499,
    fullDescription: 4000,
  }),
});

export const paragraphs = (lines = []) => lines.join('\n\n');
export const linesBlock = (lines = []) => lines.join('\n');

export function listingFields(listing) {
  return ['id', 'en'].flatMap((lang) => {
    const { apple, google } = listing[lang];
    const a = LISTING_LIMITS.apple;
    const g = LISTING_LIMITS.google;
    return [
      { where: `${lang} apple name`, text: apple.name, limit: a.name },
      { where: `${lang} apple subtitle`, text: apple.subtitle, limit: a.subtitle },
      { where: `${lang} apple promotional text`, text: apple.promotionalText, limit: a.promotionalText },
      { where: `${lang} apple what's new`, text: paragraphs(apple.whatsNew), limit: a.whatsNew },
      { where: `${lang} apple keywords`, text: apple.keywords, limit: a.keywords },
      { where: `${lang} apple description`, text: paragraphs(apple.description), limit: a.description },
      { where: `${lang} google title`, text: google.title, limit: g.title },
      { where: `${lang} google short description`, text: google.shortDescription, limit: g.shortDescription },
      { where: `${lang} google what's new`, text: linesBlock(google.whatsNew), limit: g.whatsNew },
      { where: `${lang} google full description`, text: paragraphs(google.fullDescription), limit: g.fullDescription },
    ];
  });
}

const block = (label, text, limit) =>
  `**${label}** (${[...text].length} of ${limit} characters)\n\n\`\`\`text\n${text}\n\`\`\`\n`;

export function renderListings(listing) {
  const out = [
    '# Gibol Store Listings (v4.0.0 Floodlight Arena)',
    '',
    `Generated from \`store-listing/listing.json\` via \`npm run store-listing\`; edit \`listing.json\` rather than this file directly. ${listing.status} Build: \`${listing.build}\`.`,
    '',
  ];
  const a = LISTING_LIMITS.apple;
  const g = LISTING_LIMITS.google;
  for (const [lang, title] of [
    ['id', 'Bahasa Indonesia (Primary Locale)'],
    ['en', 'English (`en-US`)'],
  ]) {
    const { apple, google } = listing[lang];
    out.push(`## ${title}`, '', '### Apple App Store', '');
    out.push(block('Name', apple.name, a.name));
    out.push(block('Subtitle', apple.subtitle, a.subtitle));
    out.push(block('Promotional text', apple.promotionalText, a.promotionalText));
    out.push(block("What's New (Release Notes)", paragraphs(apple.whatsNew), a.whatsNew));
    out.push(block('Keywords', apple.keywords, a.keywords));
    out.push(block('Description', paragraphs(apple.description), a.description));
    out.push('### Google Play', '');
    out.push(block('Title', google.title, g.title));
    out.push(block('Short description', google.shortDescription, g.shortDescription));
    out.push(block("What's New (Release Notes)", linesBlock(google.whatsNew), g.whatsNew));
    out.push(block('Full description', paragraphs(google.fullDescription), g.fullDescription));
  }
  return `${out.join('\n').trimEnd()}\n`;
}

/**
 * In-app "What's New in v3.0 Floodlight Arena" continuity data.
 * Auto-surfaces once ONLY for returning players upgrading from < 3.0.0,
 * and can be reopened anytime from Profile.
 */
export const WHATS_NEW_V3 = Object.freeze({
  version: '4.0.0',
  badge: {
    id: 'BARU · v4.0 KLUB SUPORTER & STREAK',
    en: 'NEW · v4.0 CLANS & STREAK SHIELDS',
  },
  title: {
    id: 'Trio Hari Ini, Klub Suporter & Perisai Streak!',
    en: 'Daily Trio, Supporter Clans & Streak Shields!',
  },
  hook: {
    id: 'Kunci Trio Hari Ini dan Gibol 6 lengkap dengan performa 5 laga terakhir, bela 12 Klub Suporter di papan nasional, amankan Perisai Streak 5 hari, dan pamerkan Kartu Cerita 9:16 ke grup WhatsApp.',
    en: 'Lock Trio Hari Ini and Gibol 6 with inline 5-match form, rally behind 12 Supporter Clans, earn 5-day Streak Shields, and drop 9:16 Story Cards into your WhatsApp grup.',
  },
  missions: Object.freeze([
    {
      key: 'rapid',
      title: {
        id: 'Trio Hari Ini, Gibol 6 & Bonus +2',
        en: 'Trio Hari Ini, Gibol 6 & +2 Bonus Calls',
      },
      desc: {
        id: 'Kunci 3 laga harian atau 6 laga pekan lengkap dengan info performa, H2H, dan bintang Jagoan x2.',
        en: 'Lock 3 daily matches or the 6-match slate with inline form, H2H, and your Jagoan x2 star.',
      },
      cta: { id: 'Main Hari Ini', en: 'Play Today' },
      to: '/',
    },
    {
      key: 'bracket',
      title: {
        id: 'Studio Bagan Terpadu: Coba 2 Kejutan!',
        en: 'Unified Bracket Studio: Try 2 Upsets!',
      },
      desc: {
        id: 'Tantangan malam ini: isi otomatis M8 Knockout dengan 2 Kejutan lalu unduh Kartu Cerita 9:16.',
        en: 'Tonight’s dare: quick-fill M8 Knockout with 2 Upsets and export your 9:16 Story Card.',
      },
      cta: { id: 'Buka Bagan M8', en: 'Try M8 Bracket' },
      to: '/bagan/M8-KO-2027',
    },
    {
      key: 'standings',
      title: {
        id: '12 Klub Suporter & 6 Kasta Karier',
        en: '12 Supporter Clans & 6 Career Tiers',
      },
      desc: {
        id: 'Bela klub kebanggaanmu dalam satu ketukan dan daki kasta dari Tarkam hingga Legenda.',
        en: 'Back your club in one tap and climb the career ladder from Street Pitch to Gibol Legend.',
      },
      cta: { id: 'Pilih Klub', en: 'Join a Clan' },
      to: '/papan?board=clans',
    },
    {
      key: 'grup',
      title: {
        id: 'Grup WhatsApp, Sorakan & Nobar Live',
        en: 'WhatsApp Grup, Banter & Live Nobar',
      },
      desc: {
        id: 'Kirim Sorakan Cepat di Markas Grup dan pantau lonjakan peringkat virtual saat gol tercipta.',
        en: 'Send Quick Banter chips in Grup Hub and watch live virtual rank swings as scores change.',
      },
      cta: { id: 'Buka Markas Grup', en: 'Open Grup Hub' },
      to: '/grup',
    },
  ]),
});
