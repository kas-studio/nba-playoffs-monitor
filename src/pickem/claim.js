/**
 * claimGuestAndJoin — the one claim-on-login routine (doc 17 §2.3): replay
 * the device's guest picks against the account, claim any guest bracket &
 * Supporter Clan allegiance, then join the grup that invited this device.
 */
import * as GuestStore from './guestStore.js';
import * as Api from './api.js';
import { trackEvent } from '../lib/analytics.js';

let running = null;

export function claimGuestAndJoin(source = 'callback') {
  if (running) return running;
  running = (async () => {
    let claim = null;
    let bracketClaim = null;
    let joined = null;
    const invite = typeof GuestStore.getGuestInvite === 'function' ? GuestStore.getGuestInvite() : null;
    try {
      if (typeof GuestStore.claimGuestPredictions === 'function') {
        claim = await GuestStore.claimGuestPredictions(Api.upsertPrediction);
      }
      if (typeof GuestStore.claimGuestBrackets === 'function') {
        bracketClaim = await GuestStore.claimGuestBrackets(Api.upsertBracket);
      }
      try {
        if (typeof GuestStore.getGuestCareer === 'function' && typeof Api.joinClan === 'function') {
          const guestCareer = GuestStore.getGuestCareer();
          if (guestCareer?.clan_slug) {
            await Api.joinClan({ clan_slug: guestCareer.clan_slug });
          }
        }
      } catch {
        // Optional v4 clan claim; never blocks core pick/invite claim
      }
      if (invite) {
        const d = await Api.leagueDetail({ code: invite });
        if (d?.ok && d.league?.id) {
          const j = await Api.joinGrup({ leagueId: d.league.id, inviteCode: invite });
          joined = !!j?.ok;
          if (j?.ok || /already|member/i.test(String(j?.error || ''))) {
            GuestStore.clearGuestInvite?.();
          }
        } else if (d && !d.ok && /not found/i.test(String(d.error || ''))) {
          GuestStore.clearGuestInvite?.();
        }
      }
      trackEvent('pickem_claim_on_login', {
        source,
        claimed: claim?.claimed ?? 0,
        brackets_claimed: bracketClaim?.claimed ?? 0,
        skipped: claim?.skipped ?? 0,
        invite: !!invite,
        joined,
      });
    } catch {
      /* best-effort: never block a sign-in */
    }
    return { claim, bracketClaim, joined, invite };
  })().finally(() => {
    running = null;
  });
  return running;
}
