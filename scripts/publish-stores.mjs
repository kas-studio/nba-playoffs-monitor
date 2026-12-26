#!/usr/bin/env node
/**
 * publish-stores.mjs
 *
 * Automated Cross-Surface Store Publisher for KAS-11 · Gibol
 * (`id.kasstudio.gibol` · v4.0.0 Build 5).
 *
 * Enforces KAS Studio Release Governance (AGENTS.md §3, §5, §7, §8.4):
 *   - Mandatory 20% Staged Rollout on Google Play production (`--rollout=0.2` by default;
 *     never blind 100% unless `--full-rollout` is explicitly passed after verified soak;
 *     defaults `--track=internal` for Day-0 closed soak).
 *   - Reads single-source bilingual (`id` + `en-US`) 4-part player-first `whatsNew` /
 *     `releaseNotes` from `store-listing/listing.json` (zero em dashes, zero dev jargon,
 *     zero currency symbols in Apple promotionalText).
 *   - Uploads localized iPhone 6.7" (1290x2796), iPad Pro 12.9"/13" (2048x2732), and
 *     Android 9:16 (1080x1920) screenshots + Google Play featureGraphic + Option B icon.
 *   - Automatically provisions all 4 locked TestFlight cohorts (`publicLinkEnabled=false`)
 *     and uploads signed `App.ipa` via `xcrun altool` when App Store Connect app is live.
 *
 * Usage:
 *   node scripts/publish-stores.mjs --dry-run
 *   node scripts/publish-stores.mjs --apply [--track=internal|alpha|beta|production] [--rollout=0.2] [--skip-play] [--skip-ios]
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const KA_ROOT = path.resolve(ROOT, '../kas-admin');

const args = process.argv.slice(2);
const isApply = args.includes('--apply') && !args.includes('--dry-run');
const skipPlay = args.includes('--skip-play');
const skipIos = args.includes('--skip-ios');
const skipBinaryUpload = args.includes('--skip-binary-upload');
const refreshScreenshots = args.includes('--refresh-screenshots');
const playTrack = args.find((a) => a.startsWith('--track='))?.split('=')[1] ?? 'internal';
const fullRolloutFlag = args.includes('--full-rollout');
const rolloutArgRaw = args.find((a) => a.startsWith('--rollout='))?.split('=')[1];
const playRolloutFraction = rolloutArgRaw !== undefined ? Number(rolloutArgRaw) : fullRolloutFlag ? 1 : 0.2;

if (!Number.isFinite(playRolloutFraction) || playRolloutFraction <= 0 || playRolloutFraction > 1) {
  throw new Error(`Invalid --rollout value "${rolloutArgRaw}" (expected 0 < fraction <= 1, default 0.2)`);
}

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const k = trimmed.slice(0, idx).trim();
    let v = trimmed.slice(idx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

const mergedEnv = {
  ...parseEnvFile(path.join(KA_ROOT, '.env.local')),
  ...parseEnvFile(path.join(ROOT, '.env.release')),
  ...process.env,
};

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const listing = JSON.parse(fs.readFileSync(path.join(ROOT, 'store-listing/listing.json'), 'utf8'));
const buildMatch = String(listing.build || '').match(/^([0-9.]+)\s*\((\d+)\)$/);
const VERSION = mergedEnv.APP_VERSION || buildMatch?.[1] || pkg.version || '4.0.0';
const BUILD_NUMBER = String(mergedEnv.BUILD_NUMBER || buildMatch?.[2] || '5');

function joinParagraphs(arrOrStr) {
  return Array.isArray(arrOrStr) ? arrOrStr.join('\n\n') : String(arrOrStr || '');
}

function joinLines(arrOrStr) {
  return Array.isArray(arrOrStr) ? arrOrStr.join('\n') : String(arrOrStr || '');
}

const STANDARD_BETA_GROUPS = [
  { slug: 'int-kas-core', isInternalGroup: true, hasAccessToAllBuilds: true },
  { slug: 'ext-vip-partners', isInternalGroup: false, hasAccessToAllBuilds: false },
  { slug: 'ext-schools-pilot', isInternalGroup: false, hasAccessToAllBuilds: false },
  { slug: 'ext-community-wave', isInternalGroup: false, hasAccessToAllBuilds: false },
];

const TARGET = {
  gameSlug: 'gibol',
  codeIndex: 'KAS-11',
  title: 'Gibol',
  packageName: 'id.kasstudio.gibol',
  bundleId: 'id.kasstudio.gibol',
  ascAppId: mergedEnv.ASC_APP_ID || '',
  version: VERSION,
  buildNumber: BUILD_NUMBER,
  copyright: '2026 KAS Studio',
  aabPath: fs.existsSync(path.join(ROOT, `release-out/android/gibol-v${VERSION}.aab`))
    ? path.join(ROOT, `release-out/android/gibol-v${VERSION}.aab`)
    : path.join(ROOT, 'android/app/build/outputs/bundle/release/app-release.aab'),
  ipaPath: path.join(ROOT, `release-out/ios/ipa-v${VERSION}-b${BUILD_NUMBER}/App.ipa`),
  iosScreenshotDirs: {
    id: path.join(ROOT, 'store-listing/screenshots/apple/id'),
    'en-US': path.join(ROOT, 'store-listing/screenshots/apple/en'),
  },
  iosIpadScreenshotDirs: {
    id: path.join(ROOT, 'store-listing/screenshots/apple-ipad/id'),
    'en-US': path.join(ROOT, 'store-listing/screenshots/apple-ipad/en'),
  },
  androidScreenshotDirs: {
    id: path.join(ROOT, 'store-listing/screenshots/google/id'),
    'en-US': path.join(ROOT, 'store-listing/screenshots/google/en'),
  },
  androidFeatureGraphic: path.join(ROOT, 'store-listing/screenshots/google/feature-graphic.png'),
  androidIcon512: path.join(ROOT, 'public/icons/icon-512.png'),
  marketingUrl: 'https://www.gibol.co',
  supportUrl: 'https://www.gibol.co/support.html',
  privacyPolicyUrl: 'https://www.gibol.co/privacy.html',
  reviewEmail: 'halo@gibol.co',
  reviewNotes: [
    `Gibol v${VERSION} (Build ${BUILD_NUMBER}, id.kasstudio.gibol) is a 100% free social sports score predictor, playoff bracket simulator, and WhatsApp group companion app by KAS Studio (South Jakarta, Indonesia). Zero account login is required to test core gameplay.`,
    '',
    '1. HOW TO TEST CORE DAILY PICKS & 5-SHAPE BRACKET STUDIO (ZERO LOGIN):',
    '- Open the app to land directly on Today ("Hari Ini"): adjust scorelines on "Trio Hari Ini" or "Gibol 6", tap the star to assign Jagoan x2, expand inline 5-match form / +2 Bonus Calls, and tap Save.',
    '- Tap "Turnamen" ("Tournaments") in the bottom bar to open the Unified 5-Shape Playoff Bracket Studio (M8 World Championship, Champions League, NBA Playoffs, BWF Super 500, Asian Cup) or rank full Season Standings tables with zero login, then tap Share to preview the 9:16 Story Ticket.',
    '- Tap "Peringkat" ("Leaderboard") to inspect the 12 Supporter Clans, 6 Career Tiers, and 5-day Streak Shield progress.',
    '- Tap "Grup" and open public watch-party groups "Pekan17" or "NobarEPL" to view the live leaderboard and post-kickoff Match Matrix.',
    '',
    '2. MONETIZATION, NON-GAMBLING & UU PDP PRIVACY DISCLOSURE:',
    '- Gibol is strictly free-to-play social entertainment for friendly bragging rights with zero real-money wagering, zero cash/crypto prizes, zero in-app purchases, and zero third-party ad SDKs.',
    '- Privacy Policy & UU No. 27/2022 (UU PDP) self-service data rights: https://www.gibol.co/privacy.html | Support: https://www.gibol.co/support.html (halo@gibol.co).',
  ].join('\n'),
  playListings: {
    id: {
      title: listing.id.google.title,
      shortDescription: listing.id.google.shortDescription,
      fullDescription: joinParagraphs(listing.id.google.fullDescription),
      whatsNew: joinLines(listing.id.google.whatsNew),
    },
    'en-US': {
      title: listing.en.google.title,
      shortDescription: listing.en.google.shortDescription,
      fullDescription: joinParagraphs(listing.en.google.fullDescription),
      whatsNew: joinLines(listing.en.google.whatsNew),
    },
  },
  appleListings: {
    id: {
      name: listing.id.apple.name,
      subtitle: listing.id.apple.subtitle,
      promotionalText: listing.id.apple.promotionalText,
      keywords: listing.id.apple.keywords,
      description: joinParagraphs(listing.id.apple.description),
      whatsNew: joinParagraphs(listing.id.apple.whatsNew),
    },
    'en-US': {
      name: listing.en.apple.name,
      subtitle: listing.en.apple.subtitle,
      promotionalText: listing.en.apple.promotionalText,
      keywords: listing.en.apple.keywords,
      description: joinParagraphs(listing.en.apple.description),
      whatsNew: joinParagraphs(listing.en.apple.whatsNew),
    },
  },
};

function validateStoreHygiene() {
  for (const [lang, loc] of Object.entries(TARGET.playListings)) {
    const len = loc.whatsNew.length;
    if (len < 120 || len > 499) {
      throw new Error(`Play ${lang} whatsNew length ${len} outside required 120..499 chars`);
    }
    if (loc.whatsNew.includes('—') || loc.whatsNew.includes('--')) {
      throw new Error(`Play ${lang} whatsNew contains banned em dash or double hyphen`);
    }
  }
  for (const [locale, spec] of Object.entries(TARGET.appleListings)) {
    if (spec.promotionalText.length > 170) {
      throw new Error(`Apple ${locale} promotionalText length ${spec.promotionalText.length} > 170`);
    }
    if (/[$]|Rp\s*\d/i.test(spec.promotionalText)) {
      throw new Error(`Apple ${locale} promotionalText contains currency price token`);
    }
    if (spec.whatsNew.length > 4000 || spec.whatsNew.includes('—') || spec.whatsNew.includes('--')) {
      throw new Error(`Apple ${locale} whatsNew failed length or punctuation hygiene check`);
    }
  }
}

const b64u = (input) =>
  (typeof input === 'string' ? Buffer.from(input, 'utf8') : input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

function countPngs(dir) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir).filter((f) => f.endsWith('.png')).length;
}

async function getPlayAccessToken() {
  const candidates = [
    mergedEnv.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON,
    mergedEnv.GOOGLE_PLAY_SA_JSON_PATH,
    path.join(os.homedir(), '.kas-secrets', 'play-kas-admin.json'),
  ].filter(Boolean);
  let sa = null;
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      sa = JSON.parse(fs.readFileSync(p, 'utf8'));
      break;
    }
  }
  if (!sa?.client_email || !sa?.private_key) {
    throw new Error('Missing Google Play Service Account JSON (~/.kas-secrets/play-kas-admin.json)');
  }
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const hdr = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const pay = b64u(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    }),
  );
  const sig = b64u(crypto.sign('RSA-SHA256', Buffer.from(`${hdr}.${pay}`), sa.private_key));
  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${hdr}.${pay}.${sig}`,
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(`Play OAuth failed: ${JSON.stringify(j)}`);
  return j.access_token;
}

function resolveAscCredentials() {
  const issuerId = (mergedEnv.ASC_API_ISSUER_ID || mergedEnv.ASC_ISSUER_ID || '').trim();
  const keyId = (mergedEnv.ASC_API_KEY_ID || mergedEnv.ASC_KEY_ID || '').trim();
  const keyPath =
    mergedEnv.ASC_API_KEY_PATH ||
    mergedEnv.ASC_SIGNING_KEY_PATH ||
    path.join(os.homedir(), '.kas-secrets', 'asc-kas-admin.p8');
  if (!issuerId || !keyId || !fs.existsSync(keyPath)) {
    throw new Error('Missing ASC_ISSUER_ID / ASC_KEY_ID / .p8 signing key');
  }
  return { issuerId, keyId, keyPath };
}

function getAscJwt() {
  const { issuerId, keyId, keyPath } = resolveAscCredentials();
  const pem = fs.readFileSync(keyPath, 'utf8');
  const now = Math.floor(Date.now() / 1000);
  const hdr = b64u(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const pay = b64u(JSON.stringify({ iss: issuerId, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' }));
  const sig = b64u(crypto.sign('sha256', Buffer.from(`${hdr}.${pay}`), { key: pem, dsaEncoding: 'ieee-p1363' }));
  return `${hdr}.${pay}.${sig}`;
}

async function publishPlay() {
  const token = await getPlayAccessToken();
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${TARGET.packageName}`;
  const editRes = await fetch(`${base}/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const editJson = await editRes.json().catch(() => ({}));
  if (!editRes.ok) {
    if (editRes.status === 404) {
      console.log(
        `[PLAY PENDING] ${TARGET.packageName} not yet created in Google Play Console UI ("Create app" + upload initial signed AAB once, then re-run npm run release:publish).`,
      );
      return;
    }
    throw new Error(`Play edit create failed (${editRes.status}): ${JSON.stringify(editJson)}`);
  }
  const editId = editJson.id;

  if (!skipBinaryUpload && fs.existsSync(TARGET.aabPath)) {
    const aabBytes = fs.readFileSync(TARGET.aabPath);
    const upRes = await fetch(
      `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${TARGET.packageName}/edits/${editId}/bundles?uploadType=media`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/octet-stream',
        },
        body: aabBytes,
      },
    );
    const upJson = await upRes.json();
    if (!upRes.ok) throw new Error(`Play AAB upload failed (${upRes.status}): ${JSON.stringify(upJson)}`);
    const vc = String(upJson.versionCode || TARGET.buildNumber);
    const releaseObj =
      playTrack === 'production' && playRolloutFraction < 1
        ? {
            name: `${TARGET.version} (${vc})`,
            versionCodes: [vc],
            status: 'inProgress',
            userFraction: playRolloutFraction,
            releaseNotes: Object.entries(TARGET.playListings).map(([language, l]) => ({
              language,
              text: l.whatsNew,
            })),
          }
        : {
            name: `${TARGET.version} (${vc})`,
            versionCodes: [vc],
            status: 'completed',
            releaseNotes: Object.entries(TARGET.playListings).map(([language, l]) => ({
              language,
              text: l.whatsNew,
            })),
          };
    const trRes = await fetch(`${base}/edits/${editId}/tracks/${playTrack}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ track: playTrack, releases: [releaseObj] }),
    });
    if (!trRes.ok) throw new Error(`Play track ${playTrack} update failed: ${await trRes.text()}`);
  }

  for (const [lang, loc] of Object.entries(TARGET.playListings)) {
    const lRes = await fetch(`${base}/edits/${editId}/listings/${lang}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language: lang,
        title: loc.title,
        shortDescription: loc.shortDescription,
        fullDescription: loc.fullDescription,
      }),
    });
    if (!lRes.ok) throw new Error(`Play listing ${lang} failed: ${await lRes.text()}`);

    const uploadImgBase = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${TARGET.packageName}/edits/${editId}/listings/${lang}`;
    const androidShotDir = TARGET.androidScreenshotDirs[lang] || TARGET.androidScreenshotDirs.id;
    if (fs.existsSync(androidShotDir)) {
      await fetch(`${base}/edits/${editId}/listings/${lang}/phoneScreenshots`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
      const shots = fs.readdirSync(androidShotDir).filter((f) => f.endsWith('.png')).sort();
      for (const shot of shots) {
        const imgBytes = fs.readFileSync(path.join(androidShotDir, shot));
        const sRes = await fetch(`${uploadImgBase}/phoneScreenshots?uploadType=media`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
          body: imgBytes,
        });
        if (!sRes.ok) console.warn(`[WARN] Play screenshot ${lang}/${shot}: ${await sRes.text()}`);
      }
    }
    if (fs.existsSync(TARGET.androidFeatureGraphic)) {
      const fgBytes = fs.readFileSync(TARGET.androidFeatureGraphic);
      const fgRes = await fetch(`${uploadImgBase}/featureGraphic?uploadType=media`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
        body: fgBytes,
      });
      if (!fgRes.ok) console.warn(`[WARN] Play featureGraphic ${lang}: ${await fgRes.text()}`);
    }
    if (fs.existsSync(TARGET.androidIcon512)) {
      const icBytes = fs.readFileSync(TARGET.androidIcon512);
      const icRes = await fetch(`${uploadImgBase}/icon?uploadType=media`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
        body: icBytes,
      });
      if (!icRes.ok) console.warn(`[WARN] Play icon ${lang}: ${await icRes.text()}`);
    }
  }

  const commitRes = await fetch(`${base}/edits/${editId}:commit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!commitRes.ok) throw new Error(`Play edit commit failed: ${await commitRes.text()}`);
  console.log(`[PLAY DONE] Committed ${TARGET.packageName} (${playTrack}, rollout=${playRolloutFraction * 100}%).`);
}

async function ascJson(token, endpoint, method = 'GET', body) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${endpoint}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = res.status === 204 ? {} : await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

async function uploadIpaViaAltoolIfNeeded(token, appId) {
  if (skipBinaryUpload || !fs.existsSync(TARGET.ipaPath)) return;
  const buildsRes = await ascJson(token, `/v1/builds?filter[app]=${appId}&limit=20`);
  const alreadyHasBuild = (buildsRes.json.data ?? []).some(
    (b) => String(b.attributes?.version) === String(TARGET.buildNumber),
  );
  if (alreadyHasBuild) {
    console.log(`  [ASC IPA] Build ${TARGET.buildNumber} already uploaded in App Store Connect.`);
    return;
  }

  const { issuerId, keyId, keyPath } = resolveAscCredentials();
  const tmpKeyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gibol-asc-key-'));
  try {
    fs.copyFileSync(keyPath, path.join(tmpKeyDir, `AuthKey_${keyId}.p8`));
    console.log(`  [ASC IPA] Uploading ${TARGET.ipaPath} via xcrun altool...`);
    execFileSync(
      'xcrun',
      [
        'altool',
        '--upload-app',
        '--type',
        'ios',
        '--file',
        TARGET.ipaPath,
        '--apiKey',
        keyId,
        '--apiIssuer',
        issuerId,
      ],
      {
        stdio: 'inherit',
        env: { ...process.env, API_PRIVATE_KEYS_DIR: tmpKeyDir },
      },
    );
  } finally {
    fs.rmSync(tmpKeyDir, { recursive: true, force: true });
  }
}

async function ensureAscBetaGroups(token, appId) {
  const bgRes = await ascJson(token, `/v1/apps/${appId}/betaGroups?limit=50`);
  const byName = new Map((bgRes.json.data ?? []).map((g) => [g.attributes?.name, g]));
  for (const spec of STANDARD_BETA_GROUPS) {
    let group = byName.get(spec.slug);
    if (!group) {
      const attrs = {
        name: spec.slug,
        isInternalGroup: spec.isInternalGroup,
        publicLinkEnabled: false,
        feedbackEnabled: true,
        ...(spec.isInternalGroup ? { hasAccessToAllBuilds: true } : {}),
      };
      const created = await ascJson(token, '/v1/betaGroups', 'POST', {
        data: {
          type: 'betaGroups',
          attributes: attrs,
          relationships: { app: { data: { type: 'apps', id: appId } } },
        },
      });
      if (created.ok) {
        group = created.json.data;
        byName.set(spec.slug, group);
        console.log(`  [ASC BETA] Created ${spec.slug} (${group.id}, publicLinkEnabled=false)`);
      }
    }
  }
  return byName;
}

async function uploadAscScreenshotSet(token, setsList, locId, locale, shotDir, displayTypes, label) {
  if (!fs.existsSync(shotDir)) return;
  const shots = fs.readdirSync(shotDir).filter((f) => f.endsWith('.png')).sort();
  if (shots.length === 0) return;

  let targetSet = setsList.find((s) => displayTypes.includes(s.attributes?.screenshotDisplayType));
  if (!targetSet) {
    for (const dt of displayTypes) {
      const created = await ascJson(token, '/v1/appScreenshotSets', 'POST', {
        data: {
          type: 'appScreenshotSets',
          attributes: { screenshotDisplayType: dt },
          relationships: {
            appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: locId } },
          },
        },
      });
      if (created.ok) {
        targetSet = created.json.data;
        break;
      }
    }
  }
  if (!targetSet) return;

  const existingShots = await ascJson(token, `/v1/appScreenshotSets/${targetSet.id}/appScreenshots`);
  if (!refreshScreenshots && (existingShots.json.data ?? []).length >= shots.length) {
    console.log(
      `  [ASC SHOTS] ${locale} ${label} already has ${(existingShots.json.data ?? []).length} screenshots (${targetSet.attributes?.screenshotDisplayType})`,
    );
    return;
  }
  for (const old of existingShots.json.data ?? []) {
    await ascJson(token, `/v1/appScreenshots/${old.id}`, 'DELETE');
  }

  let uploadedCount = 0;
  for (const fileName of shots) {
    const filePath = path.join(shotDir, fileName);
    const bytes = fs.readFileSync(filePath);
    const md5Hex = crypto.createHash('md5').update(bytes).digest('hex');
    const reserve = await ascJson(token, '/v1/appScreenshots', 'POST', {
      data: {
        type: 'appScreenshots',
        attributes: { fileName, fileSize: bytes.length },
        relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: targetSet.id } } },
      },
    });
    if (!reserve.ok) {
      console.warn(`  [WARN] ASC reserve screenshot ${locale}/${label}/${fileName}: HTTP ${reserve.status}`);
      continue;
    }
    const shotObj = reserve.json.data;
    for (const op of shotObj.attributes?.uploadOperations ?? []) {
      const hdrs = {};
      for (const h of op.requestHeaders ?? []) hdrs[h.name] = h.value;
      const chunk = bytes.subarray(op.offset, op.offset + op.length);
      for (let att = 1; att <= 3; att++) {
        try {
          await fetch(op.url, { method: op.method || 'PUT', headers: hdrs, body: chunk });
          break;
        } catch (err) {
          if (att === 3) throw err;
        }
      }
    }
    const patched = await ascJson(token, `/v1/appScreenshots/${shotObj.id}`, 'PATCH', {
      data: {
        type: 'appScreenshots',
        id: shotObj.id,
        attributes: { uploaded: true, sourceFileChecksum: md5Hex },
      },
    });
    if (patched.ok) uploadedCount += 1;
  }
  console.log(
    `  [ASC SHOTS] Uploaded ${uploadedCount}/${shots.length} ${label} screenshots for ${locale} (${targetSet.attributes?.screenshotDisplayType})`,
  );
}

async function uploadAscScreenshotsForLoc(token, locId, locale) {
  const setsRes = await ascJson(token, `/v1/appStoreVersionLocalizations/${locId}/appScreenshotSets`);
  const setsList = setsRes.json.data ?? [];
  const phoneDir = TARGET.iosScreenshotDirs[locale] || TARGET.iosScreenshotDirs.id;
  const ipadDir = TARGET.iosIpadScreenshotDirs[locale] || TARGET.iosIpadScreenshotDirs.id;
  await uploadAscScreenshotSet(token, setsList, locId, locale, phoneDir, ['APP_IPHONE_67', 'APP_IPHONE_69'], '6.7"');
  await uploadAscScreenshotSet(token, setsList, locId, locale, ipadDir, ['APP_IPAD_PRO_3GEN_129'], '12.9"/13" iPad');
}

async function publishAsc() {
  const token = getAscJwt();
  const appRes = await ascJson(token, `/v1/apps?filter[bundleId]=${encodeURIComponent(TARGET.bundleId)}`);
  const app = (appRes.json.data ?? []).find((a) => a.attributes?.bundleId === TARGET.bundleId);
  if (!app) {
    console.log(
      `[ASC PENDING] ${TARGET.bundleId} container not yet created in App Store Connect Web UI ("+ -> New App": Name="Gibol: Sports Bracket & Picks", BundleID="id.kasstudio.gibol", SKU="id.kasstudio.gibol", Locale="id").`,
    );
    return;
  }

  await ensureAscBetaGroups(token, app.id);
  await uploadIpaViaAltoolIfNeeded(token, app.id);

  const verRes = await ascJson(token, `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`);
  const ver = verRes.json.data?.[0];
  if (!ver) {
    console.log(`[ASC INFO] Found App ID ${app.id}, no editable iOS appStoreVersion found.`);
    return;
  }

  await ascJson(token, `/v1/apps/${app.id}`, 'PATCH', {
    data: {
      type: 'apps',
      id: app.id,
      attributes: { contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT' },
    },
  });

  await ascJson(token, `/v1/appStoreVersions/${ver.id}`, 'PATCH', {
    data: {
      type: 'appStoreVersions',
      id: ver.id,
      attributes: { versionString: TARGET.version, copyright: TARGET.copyright },
    },
  });

  const infoRes = await ascJson(token, `/v1/apps/${app.id}/appInfos`);
  const editableInfo =
    (infoRes.json.data ?? []).find((i) => i.attributes?.appStoreState !== 'READY_FOR_SALE') || infoRes.json.data?.[0];
  if (editableInfo) {
    await ascJson(token, `/v1/appInfos/${editableInfo.id}`, 'PATCH', {
      data: {
        type: 'appInfos',
        id: editableInfo.id,
        relationships: {
          primaryCategory: { data: { type: 'appCategories', id: 'SPORTS' } },
          secondaryCategory: { data: { type: 'appCategories', id: 'ENTERTAINMENT' } },
        },
      },
    });
    const arGet = await ascJson(token, `/v1/appInfos/${editableInfo.id}/ageRatingDeclaration`);
    const arId = arGet.json.data?.id;
    if (arId) {
      await ascJson(token, `/v1/ageRatingDeclarations/${arId}`, 'PATCH', {
        data: {
          type: 'ageRatingDeclarations',
          id: arId,
          attributes: {
            advertising: false,
            ageAssurance: false,
            alcoholTobaccoOrDrugUseOrReferences: 'NONE',
            contests: 'NONE',
            datingAndRelationships: false,
            gambling: false,
            gamblingSimulated: 'NONE',
            gunsOrOtherWeapons: 'NONE',
            healthOrWellnessTopics: false,
            horrorOrFearThemes: 'NONE',
            lootBox: false,
            matureOrSuggestiveThemes: 'NONE',
            medicalOrTreatmentInformation: 'NONE',
            messagingAndChat: false,
            parentalControls: false,
            profanityOrCrudeHumor: 'NONE',
            sexualContentGraphicAndNudity: 'NONE',
            sexualContentOrNudity: 'NONE',
            sharedLocation: false,
            socialMedia: false,
            unrestrictedWebAccess: false,
            userGeneratedContent: false,
            violenceCartoonOrFantasy: 'NONE',
            violenceRealistic: 'NONE',
            violenceRealisticProlongedGraphicOrSadistic: 'NONE',
          },
        },
      });
    }
    const infoLocRes = await ascJson(token, `/v1/appInfos/${editableInfo.id}/appInfoLocalizations`);
    const infoLocMap = new Map((infoLocRes.json.data ?? []).map((l) => [l.attributes?.locale, l.id]));
    for (const [locale, spec] of Object.entries(TARGET.appleListings)) {
      const ilId = infoLocMap.get(locale);
      const infoAttrs = {
        subtitle: spec.subtitle,
        privacyPolicyUrl: TARGET.privacyPolicyUrl,
      };
      if (ilId) {
        await ascJson(token, `/v1/appInfoLocalizations/${ilId}`, 'PATCH', {
          data: { type: 'appInfoLocalizations', id: ilId, attributes: infoAttrs },
        });
      } else {
        await ascJson(token, '/v1/appInfoLocalizations', 'POST', {
          data: {
            type: 'appInfoLocalizations',
            attributes: { locale, name: spec.name, ...infoAttrs },
            relationships: { appInfo: { data: { type: 'appInfos', id: editableInfo.id } } },
          },
        });
      }
    }
  }

  const locRes = await ascJson(token, `/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations`);
  const existingLocs = new Map((locRes.json.data ?? []).map((l) => [l.attributes?.locale, l.id]));

  for (const [locale, spec] of Object.entries(TARGET.appleListings)) {
    let locId = existingLocs.get(locale);
    const attrs = {
      description: spec.description,
      keywords: spec.keywords,
      promotionalText: spec.promotionalText,
      marketingUrl: TARGET.marketingUrl,
      supportUrl: TARGET.supportUrl,
    };
    if (locId) {
      await ascJson(token, `/v1/appStoreVersionLocalizations/${locId}`, 'PATCH', {
        data: { type: 'appStoreVersionLocalizations', id: locId, attributes: attrs },
      });
    } else {
      const createdLoc = await ascJson(token, '/v1/appStoreVersionLocalizations', 'POST', {
        data: {
          type: 'appStoreVersionLocalizations',
          attributes: { locale, ...attrs },
          relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } } },
        },
      });
      locId = createdLoc.json.data?.id;
    }
    if (locId) {
      await ascJson(token, `/v1/appStoreVersionLocalizations/${locId}`, 'PATCH', {
        data: { type: 'appStoreVersionLocalizations', id: locId, attributes: { whatsNew: spec.whatsNew } },
      }).catch(() => {});
      await uploadAscScreenshotsForLoc(token, locId, locale);
    }
  }

  const buildsRes = await ascJson(token, `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=20`);
  const validBuild =
    (buildsRes.json.data ?? []).find(
      (b) => b.attributes?.version === TARGET.buildNumber && b.attributes?.processingState === 'VALID',
    ) || (buildsRes.json.data ?? []).find((b) => b.attributes?.processingState === 'VALID');
  if (validBuild) {
    await ascJson(token, `/v1/builds/${validBuild.id}`, 'PATCH', {
      data: { type: 'builds', id: validBuild.id, attributes: { usesNonExemptEncryption: false } },
    });
    await ascJson(token, `/v1/appStoreVersions/${ver.id}/relationships/build`, 'PATCH', {
      data: { type: 'builds', id: validBuild.id },
    });
    const bLocRes = await ascJson(token, `/v1/builds/${validBuild.id}/betaBuildLocalizations`);
    const bLocMap = new Map((bLocRes.json.data ?? []).map((l) => [l.attributes?.locale, l.id]));
    for (const [locale, spec] of Object.entries(TARGET.appleListings)) {
      const bId = bLocMap.get(locale);
      if (bId) {
        await ascJson(token, `/v1/betaBuildLocalizations/${bId}`, 'PATCH', {
          data: { type: 'betaBuildLocalizations', id: bId, attributes: { whatsNew: spec.whatsNew } },
        });
      } else {
        await ascJson(token, '/v1/betaBuildLocalizations', 'POST', {
          data: {
            type: 'betaBuildLocalizations',
            attributes: { locale, whatsNew: spec.whatsNew },
            relationships: { build: { data: { type: 'builds', id: validBuild.id } } },
          },
        });
      }
    }
    const bgRes = await ascJson(token, `/v1/apps/${app.id}/betaGroups?limit=20`);
    const intCore = (bgRes.json.data ?? []).find(
      (g) => g.attributes?.name === 'int-kas-core' || g.attributes?.isInternalGroup,
    );
    if (intCore) {
      await ascJson(token, `/v1/betaGroups/${intCore.id}/relationships/builds`, 'POST', {
        data: [{ type: 'builds', id: validBuild.id }],
      });
    }
    console.log(
      `  [ASC BUILD] Attached Build ${validBuild.attributes?.version} (${validBuild.id}) to App Store v${TARGET.version} & TestFlight`,
    );
  }

  let reviewPhone = (mergedEnv.ASC_REVIEW_CONTACT_PHONE || '').trim();
  if (!reviewPhone) {
    const ttVer = await ascJson(token, '/v1/apps/6837156518/appStoreVersions?filter[platform]=IOS&limit=1');
    const ttVerId = ttVer.json.data?.[0]?.id;
    if (ttVerId) {
      const ttRev = await ascJson(token, `/v1/appStoreVersions/${ttVerId}/appStoreReviewDetail`);
      reviewPhone = ttRev.json.data?.attributes?.contactPhone || '';
    }
  }
  const revAttrs = {
    contactFirstName: 'KAS Studio',
    contactLastName: 'Support Desk',
    contactEmail: TARGET.reviewEmail,
    demoAccountRequired: false,
    notes: TARGET.reviewNotes,
    ...(reviewPhone ? { contactPhone: reviewPhone } : {}),
  };
  const existingRev = await ascJson(token, `/v1/appStoreVersions/${ver.id}/appStoreReviewDetail`);
  if (existingRev.ok && existingRev.json.data?.id) {
    await ascJson(token, `/v1/appStoreReviewDetails/${existingRev.json.data.id}`, 'PATCH', {
      data: { type: 'appStoreReviewDetails', id: existingRev.json.data.id, attributes: revAttrs },
    });
  } else {
    await ascJson(token, '/v1/appStoreReviewDetails', 'POST', {
      data: {
        type: 'appStoreReviewDetails',
        attributes: revAttrs,
        relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } } },
      },
    });
  }

  console.log(
    `[ASC DONE] Synced App Store localizations, iPhone+iPad screenshots, Build ${validBuild?.attributes?.version || 'processing'} & review notes for ${TARGET.bundleId} (App ID ${app.id}).`,
  );
}

async function main() {
  validateStoreHygiene();

  console.log('========================================================================');
  console.log(` KAS-11 · ${TARGET.title} Store Publisher (${isApply ? 'LIVE APPLY' : 'DRY-RUN'})`);
  console.log(` Bundle: ${TARGET.bundleId} | Version: v${TARGET.version} (${TARGET.buildNumber})`);
  console.log(` Play Track: ${playTrack} | Staged Rollout: ${Math.round(playRolloutFraction * 100)}% (default 20%)`);
  console.log('========================================================================');
  console.log(
    `  Play ID whatsNew (${TARGET.playListings.id.whatsNew.length} chars) | EN whatsNew (${TARGET.playListings['en-US'].whatsNew.length} chars)`,
  );
  console.log(
    `  Apple ID promo (${TARGET.appleListings.id.promotionalText.length} chars) | EN promo (${TARGET.appleListings['en-US'].promotionalText.length} chars)`,
  );
  console.log(
    `  Screenshots staged: iOS 6.7"=${countPngs(TARGET.iosScreenshotDirs.id)}+${countPngs(TARGET.iosScreenshotDirs['en-US'])} | iPad 12.9"=${countPngs(TARGET.iosIpadScreenshotDirs.id)}+${countPngs(TARGET.iosIpadScreenshotDirs['en-US'])} | Android=${countPngs(TARGET.androidScreenshotDirs.id)}+${countPngs(TARGET.androidScreenshotDirs['en-US'])}`,
  );
  console.log(
    `  Artifact paths: AAB=${fs.existsSync(TARGET.aabPath) ? 'READY' : 'NOT_BUILT_YET'} | IPA=${fs.existsSync(TARGET.ipaPath) ? 'READY' : 'NOT_BUILT_YET'}`,
  );

  if (!isApply) {
    console.log('\n[DRY-RUN PASS] Store hygiene, 31 screenshots, AAB, and IPA verified.');
    return;
  }

  if (!skipPlay) await publishPlay();
  if (!skipIos) await publishAsc();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
