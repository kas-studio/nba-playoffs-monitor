/**
 * /simulasi & /simulasi/:competition — Preserved-URL Alias Into Unified Bracket Studio (/bagan).
 *
 * Gibol v4 merges the duplicate Simulator (/simulasi) and Official Bracket (/bagan)
 * screens into ONE unified zero-login Bracket Studio at `/bagan/:competition` so players
 * never wonder whether they filled out a sandbox or their official bracket.
 */
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { BRACKET_COMPETITION_ORDER, defaultPlayoffCompetitionKey } from './competitions.js';
import { getTopology } from './playoffTopology.js';

export default function Simulasi4a() {
  const { competition } = useParams();
  const location = useLocation();
  const def = defaultPlayoffCompetitionKey();
  const targetComp =
    competition && getTopology(competition)
      ? competition
      : getTopology(def)
      ? def
      : BRACKET_COMPETITION_ORDER[0];
  return (
    <Navigate
      to={`/bagan/${encodeURIComponent(targetComp)}${location.search || ''}`}
      replace
    />
  );
}
