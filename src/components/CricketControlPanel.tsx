import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  ExternalLink,
  HelpCircle,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  applyBallDelivery,
  applyUndoBall,
  applyWicket,
  saveCricketMatch,
  subscribeCricketMatch,
  switchToSecondInnings,
} from '../services/cricketService';
import { uploadImageAsset } from '../services/auctionService';
import {
  calcEconomy,
  calcRunRate,
  calcStrikeRate,
  createDefaultCricketMatch,
  formatOvers,
  type CricketEventStinger,
  type CricketFormat,
  type CricketMatchState,
  type CricketOverlayScene,
} from '../types/cricket';
import type { BroadcastTheme, Player, Team, UserProfile } from '../types/auction';
import { CricketOverlayView } from './CricketOverlayView';

const CRICKET_SCENES: Array<{ id: CricketOverlayScene; label: string }> = [
  { id: 'score_bug', label: 'Score Strip' },
  { id: 'mini_bug', label: 'Mini Corner' },
  { id: 'match_intro', label: 'Match VS Intro' },
  { id: 'toss_card', label: 'Toss Card' },
  { id: 'playing_xi', label: 'Playing XI' },
  { id: 'batting_card', label: 'Batting Card' },
  { id: 'bowling_card', label: 'Bowling Card' },
  { id: 'partnership', label: 'Partnership' },
  { id: 'projected_score', label: 'Projected / Chase' },
  { id: 'player_profile', label: 'Player Profile' },
  { id: 'milestone', label: 'Milestone 50/100' },
  { id: 'innings_break', label: 'Innings Break' },
  { id: 'match_summary', label: 'Match Result' },
  { id: 'custom_banner', label: 'Custom Banner' },
];

const STINGERS: Array<{ id: CricketEventStinger; label: string; cls: string }> = [
  { id: 'four', label: '4 · FOUR', cls: 'bg-[#1D4ED8] text-white' },
  { id: 'six', label: '6 · SIX', cls: 'bg-[#C69320] text-[#081222]' },
  { id: 'wicket', label: 'W · WICKET', cls: 'bg-red-600 text-white' },
  { id: 'free_hit', label: 'FREE HIT', cls: 'bg-amber-500 text-[#081222]' },
  { id: 'drs', label: 'DRS REVIEW', cls: 'bg-[#0B1F3A] text-white' },
  { id: 'third_umpire', label: '3RD UMPIRE', cls: 'bg-rose-700 text-white' },
  { id: 'fifty', label: '50 FIFTY', cls: 'bg-amber-600 text-white' },
  { id: 'century', label: '100 CENTURY', cls: 'bg-yellow-500 text-[#081222]' },
  { id: 'hat_trick_ball', label: 'HAT-TRICK', cls: 'bg-red-800 text-white' },
  { id: 'powerplay', label: 'POWERPLAY', cls: 'bg-sky-600 text-white' },
  { id: 'drinks', label: 'DRINKS', cls: 'bg-emerald-700 text-white' },
  { id: 'none', label: 'CLEAR', cls: 'bg-slate-200 dark:bg-slate-700 text-[#0B1F3A] dark:text-white' },
];

const THEMES: Array<{ id: BroadcastTheme; label: string }> = [
  { id: 'royal_gold', label: 'Royal & Gold' },
  { id: 'navy_studio', label: 'Navy Studio' },
  { id: 'arctic_light', label: 'Arctic Light' },
  { id: 'emerald_pitch', label: 'Emerald Pitch' },
];

const FORMATS: Array<{ id: CricketFormat; overs: number }> = [
  { id: 'T20', overs: 20 },
  { id: 'T10', overs: 10 },
  { id: 'ODI', overs: 50 },
  { id: 'Box', overs: 8 },
  { id: 'Custom', overs: 12 },
];

type ControlTab = 'scorer' | 'players' | 'match' | 'scorecard' | 'graphics';

interface CricketControlPanelProps {
  matchId: string;
  defaultSeries: string;
  profile: UserProfile;
  auctionTeams?: Team[];
  auctionPlayers?: Player[];
}

export function CricketControlPanel({
  matchId,
  defaultSeries,
  profile,
  auctionTeams = [],
  auctionPlayers = [],
}: CricketControlPanelProps) {
  const [match, setMatch] = useState<CricketMatchState>(() =>
    createDefaultCricketMatch(matchId, defaultSeries)
  );
  const [activeTab, setActiveTab] = useState<ControlTab>('scorer');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [autoStinger, setAutoStinger] = useState(true);
  const [showObsGuide, setShowObsGuide] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);

  // Wicket modal/panel inputs
  const [showWicketBox, setShowWicketBox] = useState(false);
  const [wktDismissalType, setWktDismissalType] = useState('c & b');
  const [wktFielder, setWktFielder] = useState('');
  const [wktNewBatter, setWktNewBatter] = useState('');
  const [wktWhoOut, setWktWhoOut] = useState<'striker' | 'nonStriker'>('striker');
  const [wktBowlerCredit, setWktBowlerCredit] = useState(true);
  const [wktRuns, setWktRuns] = useState(0);

  // New bowler quick box
  const [newBowlerName, setNewBowlerName] = useState('');

  // Inline confirm states (avoid window.alert/confirm in iframe)
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmInnings, setConfirmInnings] = useState(false);

  // XI text buffers
  const [xiBatText, setXiBatText] = useState('');
  const [xiBowlText, setXiBowlText] = useState('');

  useEffect(() => {
    return subscribeCricketMatch(
      matchId,
      (incoming) => {
        setMatch(incoming);
        setXiBatText(incoming.playingXIBatting.join('\n'));
        setXiBowlText(incoming.playingXIBowling.join('\n'));
      },
      (err) => setStatusMsg(err.message),
      defaultSeries
    );
  }, [matchId, defaultSeries]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2600);
  };

  const commit = async (next: CricketMatchState, message?: string) => {
    setMatch(next);
    try {
      await saveCricketMatch(profile, next);
      if (message) flash(message);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Failed to sync cricket overlay.');
    }
  };

  const baseOverlay = `${window.location.origin}${window.location.pathname}#/overlay?mode=cricket&match=${encodeURIComponent(matchId)}`;
  const transparentOverlay = `${baseOverlay}&transparent=1`;
  const chromaOverlay = `${baseOverlay}&chroma=1`;
  const publicMatchUrl = `${window.location.origin}${window.location.pathname}#/match?match=${encodeURIComponent(matchId)}`;

  const copyLink = (key: string, url: string) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleBall = (
    type: 'normal' | 'wide' | 'no_ball' | 'bye' | 'leg_bye' | 'penalty',
    runs: number
  ) => {
    const next = applyBallDelivery(match, { type, runs, autoStinger });
    void commit(next);
  };

  const handleConfirmWicket = () => {
    let dismissal = wktDismissalType;
    if (wktDismissalType === 'Bowled') dismissal = `b ${match.bowler.name}`;
    else if (wktDismissalType === 'LBW') dismissal = `lbw b ${match.bowler.name}`;
    else if (wktDismissalType === 'Caught')
      dismissal = wktFielder.trim()
        ? `c ${wktFielder.trim()} b ${match.bowler.name}`
        : `c sub b ${match.bowler.name}`;
    else if (wktDismissalType === 'c & b') dismissal = `c & b ${match.bowler.name}`;
    else if (wktDismissalType === 'Stumped')
      dismissal = wktFielder.trim()
        ? `st ${wktFielder.trim()} b ${match.bowler.name}`
        : `st wk b ${match.bowler.name}`;
    else if (wktDismissalType === 'Run Out')
      dismissal = wktFielder.trim() ? `run out (${wktFielder.trim()})` : 'run out';
    else if (wktDismissalType === 'Hit Wicket') dismissal = `hit wicket b ${match.bowler.name}`;

    const next = applyWicket(match, {
      dismissal,
      newBatterName: wktNewBatter,
      whoOut: wktWhoOut,
      bowlerCredit: wktDismissalType === 'Run Out' ? false : wktBowlerCredit,
      runsCompleted: wktRuns,
    });
    setShowWicketBox(false);
    setWktFielder('');
    setWktNewBatter('');
    setWktRuns(0);
    void commit(next, 'Wicket recorded & synced live!');
  };

  const handleSwapStrike = () => {
    void commit(
      {
        ...match,
        striker: { ...match.nonStriker },
        nonStriker: { ...match.striker },
      },
      'Strike rotated.'
    );
  };

  const handleSwitchBowler = () => {
    const name = newBowlerName.trim();
    if (!name) return;
    const existing = match.bowlingCard.find(
      (b) => b.name.toLowerCase() === name.toLowerCase()
    );
    let balls = 0;
    if (existing) {
      const [o, rem] = String(existing.overs).split('.');
      balls = (Number(o) || 0) * 6 + (Number(rem) || 0);
    }
    setNewBowlerName('');
    void commit(
      {
        ...match,
        bowler: existing
          ? {
              name: existing.name,
              balls,
              maidens: existing.maidens,
              runs: existing.runs,
              wickets: existing.wickets,
            }
          : { name, balls: 0, maidens: 0, runs: 0, wickets: 0 },
      },
      `Bowler set to ${name}.`
    );
  };

  const handleImportAuctionTeam = (side: 'batting' | 'bowling', teamId: string) => {
    const tm = auctionTeams.find((x) => x.id === teamId);
    if (!tm) return;
    const roster = auctionPlayers
      .filter((p) => p.soldToTeamId === tm.id && p.auctionStatus === 'sold')
      .map((p) => p.fullName);

    if (side === 'batting') {
      const next: CricketMatchState = {
        ...match,
        battingTeam: {
          ...match.battingTeam,
          name: tm.name,
          shortCode: tm.shortCode,
          color: tm.color || '#1D4ED8',
          logoUrl: tm.logoUrl || '',
        },
        playingXIBatting: roster.length > 0 ? roster.slice(0, 11) : match.playingXIBatting,
      };
      setXiBatText(next.playingXIBatting.join('\n'));
      void commit(next, `Loaded ${tm.name} as Batting Team.`);
    } else {
      const next: CricketMatchState = {
        ...match,
        bowlingTeam: {
          ...match.bowlingTeam,
          name: tm.name,
          shortCode: tm.shortCode,
          color: tm.color || '#C69320',
          logoUrl: tm.logoUrl || '',
        },
        playingXIBowling: roster.length > 0 ? roster.slice(0, 11) : match.playingXIBowling,
      };
      setXiBowlText(next.playingXIBowling.join('\n'));
      void commit(next, `Loaded ${tm.name} as Bowling Team.`);
    }
  };

  const handleBgUpload = async (file: File) => {
    setUploadingBg(true);
    try {
      const url = await uploadImageAsset('broadcast', matchId, file);
      await commit({ ...match, customBgUrl: url }, 'Background uploaded & synced.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingBg(false);
    }
  };

  const crr = calcRunRate(match.battingTeam.runs, match.battingTeam.balls);

  return (
    <div className="space-y-5">
      {/* OBS Overlay Links & Public Spectator Share Row */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[22px] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs">
            <span className="font-semibold text-[#0B1F3A] dark:text-white">
              Cricket Broadcast &amp; Spectator Links
            </span>
            <span className="ml-2 text-[#8E8E93] hidden sm:inline">
              Browser Source (1920×1080) in OBS / vMix / PRISM Live
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => copyLink('public', publicMatchUrl)}
              className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold bg-[#EBF3FC] dark:bg-[#0A84FF]/15 text-[#007AFF] dark:text-[#0A84FF] rounded-xl cursor-pointer"
            >
              {copiedKey === 'public' ? <Check className="w-3 h-3 text-emerald-600" /> : <Share2 className="w-3 h-3" />}
              {copiedKey === 'public' ? 'Score Link Copied' : 'Share Live Score'}
            </button>
            <button
              type="button"
              onClick={() => copyLink('std', baseOverlay)}
              className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium bg-[#F2F2F7] dark:bg-[#2C2C2E] border border-transparent rounded-xl hover:border-[#007AFF] cursor-pointer"
            >
              {copiedKey === 'std' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              OBS Standard
            </button>
            <button
              type="button"
              onClick={() => copyLink('trans', transparentOverlay)}
              className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium bg-[#F2F2F7] dark:bg-[#2C2C2E] border border-transparent rounded-xl hover:border-[#007AFF] cursor-pointer"
            >
              {copiedKey === 'trans' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              Transparent
            </button>
            <button
              type="button"
              onClick={() => copyLink('chroma', chromaOverlay)}
              className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 rounded-xl cursor-pointer"
            >
              {copiedKey === 'chroma' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              Chroma Green
            </button>
            <button
              type="button"
              onClick={() => setShowObsGuide((v) => !v)}
              className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium bg-[#F2F2F7] dark:bg-[#2C2C2E] rounded-xl text-[#8E8E93] hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer"
            >
              <HelpCircle className="w-3 h-3" />
              OBS Guide
            </button>
            <a
              href={baseOverlay}
              target="_blank"
              rel="noreferrer"
              className="min-h-[40px] inline-flex items-center gap-1 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-[#007AFF] dark:bg-[#0A84FF] hover:opacity-90 rounded-xl"
            >
              Open Live
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {showObsGuide && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] text-xs">
            <div className="bg-[#F2F2F7] dark:bg-[#2C2C2E] rounded-xl p-3">
              <p className="font-semibold text-[#0B1F3A] dark:text-white">01. Pick Theme &amp; Scene</p>
              <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                Choose a Broadcast Theme and Score Strip below. Every ball syncs in real time.
              </p>
            </div>
            <div className="bg-[#F2F2F7] dark:bg-[#2C2C2E] rounded-xl p-3">
              <p className="font-semibold text-[#0B1F3A] dark:text-white">02. Add Browser Source</p>
              <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                In OBS / PRISM Live, add a Browser Source (1920×1080) with Transparent URL.
              </p>
            </div>
            <div className="bg-[#F2F2F7] dark:bg-[#2C2C2E] rounded-xl p-3">
              <p className="font-semibold text-[#0B1F3A] dark:text-white">03. Share Public Score</p>
              <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                Tap Share Live Score to send a no-login scorecard link to fans &amp; players.
              </p>
            </div>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-2xl bg-[#EBF3FC] dark:bg-[#0A84FF]/15 text-xs font-medium text-[#0B1F3A] dark:text-slate-100">
          {statusMsg}
        </div>
      )}

      {/* Live 16:9 Broadcast Preview */}
      <CricketOverlayView matchId={matchId} stateOverride={match} previewMode />

      {/* Instant Event Stinger Bar */}
      <section className="bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[22px] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-white">
            <Sparkles className="w-3.5 h-3.5 text-[#C69320]" />
            <span>Instant TV Event Popups (On Top of Live Score)</span>
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoStinger}
              onChange={(e) => setAutoStinger(e.target.checked)}
            />
            <span>Auto-trigger on 4 / 6 / W / 50 / 100</span>
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STINGERS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() =>
                void commit({
                  ...match,
                  activeStinger: s.id,
                  stingerSubtext:
                    s.id === 'none'
                      ? ''
                      : s.id === 'fifty' || s.id === 'century'
                        ? `${match.striker.name} · ${match.striker.runs}* (${match.striker.balls})`
                        : s.id === 'wicket'
                          ? match.lastWicket || `${match.bowler.name}`
                          : `${match.battingTeam.shortCode} ${match.battingTeam.runs}/${match.battingTeam.wickets} (${formatOvers(match.battingTeam.balls)})`,
                })
              }
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-display font-bold tracking-wide transition-transform active:scale-95 cursor-pointer ${s.cls} ${
                match.activeStinger === s.id && s.id !== 'none'
                  ? 'ring-2 ring-offset-1 ring-[#007AFF] dark:ring-[#0A84FF]'
                  : 'opacity-90 hover:opacity-100'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </section>

      {/* 14 Cricket Scene Switcher & Quick Themes */}
      <section className="bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[22px] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-[#0B1F3A] dark:text-white">
            Cricket Broadcast Scenes (14 Overlays)
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {THEMES.map((th) => (
              <button
                key={th.id}
                type="button"
                onClick={() => void commit({ ...match, theme: th.id }, `Theme: ${th.label}`)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                  match.theme === th.id
                    ? 'bg-[#0B1F3A] dark:bg-[#E5B84B] text-white dark:text-[#0B1F3A]'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#8E8E93] hover:text-[#0B1F3A] dark:hover:text-white'
                }`}
              >
                {th.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5">
          {CRICKET_SCENES.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => void commit({ ...match, scene: sc.id }, `Scene: ${sc.label}`)}
              className={`min-h-[40px] px-2.5 py-2 text-[11px] font-medium rounded-xl border transition-all active:scale-95 cursor-pointer truncate ${
                match.scene === sc.id
                  ? 'bg-[#007AFF] dark:bg-[#0A84FF] border-transparent text-white'
                  : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] border-transparent hover:border-[#007AFF]'
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>
      </section>

      {/* Sub-navigation Tabs */}
      <div className="flex overflow-x-auto no-scrollbar gap-1.5 bg-black/[0.06] dark:bg-white/[0.1] p-1 rounded-[14px]">
        {(
          [
            ['scorer', 'Live Scorer'],
            ['players', 'Batters & Bowler'],
            ['match', 'Teams & Match'],
            ['scorecard', 'Scorecard & XI'],
            ['graphics', 'Spotlight & Theme'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-[10px] transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === id
                ? 'bg-white dark:bg-[#2C2C2E] text-[#0B1F3A] dark:text-white shadow-xs'
                : 'text-[#8E8E93] hover:text-[#0B1F3A] dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: LIVE BALL-BY-BALL SCORER */}
      {activeTab === 'scorer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[22px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  {match.battingTeam.name} · {match.innings === 1 ? '1st' : '2nd'} Innings
                </p>
                <p className="text-3xl font-mono font-black tabular-nums text-[#0B1F3A] dark:text-white">
                  {match.battingTeam.runs}/{match.battingTeam.wickets}{' '}
                  <span className="text-base font-semibold text-slate-500">
                    ({formatOvers(match.battingTeam.balls)}/{match.totalOvers} ov · CRR {crr})
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSwapStrike}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Swap Strike
                </button>
                <button
                  type="button"
                  disabled={match.undoStack.length === 0}
                  onClick={() => void commit(applyUndoBall(match), 'Undid last ball.')}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Undo ({match.undoStack.length})
                </button>
              </div>
            </div>

            {/* Primary Runs Keypad */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-slate-500">Legal Ball Runs</p>
              <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
                {[0, 1, 2, 3, 4, 5, 6].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleBall('normal', r)}
                    className={`py-3.5 rounded-xl font-mono text-lg font-black transition-transform active:scale-95 cursor-pointer border ${
                      r === 4
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : r === 6
                          ? 'bg-[#C69320] text-[#081222] border-[#C69320]'
                          : 'bg-[#F4F7FB] dark:bg-[#081222] text-[#0B1F3A] dark:text-white border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]'
                    }`}
                  >
                    {r === 0 ? '0 •' : r}
                  </button>
                ))}
              </div>
            </div>

            {/* Extras & Wicket Row */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-slate-500">Extras &amp; Wicket</p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs font-mono font-bold">
                <button
                  type="button"
                  onClick={() => handleBall('wide', 0)}
                  className="py-2.5 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer"
                >
                  WD
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('wide', 1)}
                  className="py-2.5 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer"
                >
                  WD+1
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('wide', 4)}
                  className="py-2.5 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer"
                >
                  WD+4
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('no_ball', 0)}
                  className="py-2.5 rounded-lg bg-orange-100 dark:bg-orange-950/50 text-orange-900 dark:text-orange-200 border border-orange-300 dark:border-orange-800 cursor-pointer"
                >
                  NB
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('no_ball', 4)}
                  className="py-2.5 rounded-lg bg-orange-100 dark:bg-orange-950/50 text-orange-900 dark:text-orange-200 border border-orange-300 dark:border-orange-800 cursor-pointer"
                >
                  NB+4
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('no_ball', 6)}
                  className="py-2.5 rounded-lg bg-orange-100 dark:bg-orange-950/50 text-orange-900 dark:text-orange-200 border border-orange-300 dark:border-orange-800 cursor-pointer"
                >
                  NB+6
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('bye', 1)}
                  className="py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  1 B
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('bye', 4)}
                  className="py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  4 B
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('leg_bye', 1)}
                  className="py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  1 LB
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('leg_bye', 4)}
                  className="py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  4 LB
                </button>
                <button
                  type="button"
                  onClick={() => handleBall('penalty', 5)}
                  className="py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  +5 PEN
                </button>
                <button
                  type="button"
                  onClick={() => setShowWicketBox((v) => !v)}
                  className="py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-display font-extrabold tracking-wide cursor-pointer"
                >
                  WICKET!
                </button>
              </div>
            </div>

            {showWicketBox && (
              <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 space-y-3 text-xs">
                <p className="font-bold text-red-700 dark:text-red-300">Record Wicket</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <label className="space-y-1">
                    <span>Dismissal</span>
                    <select
                      value={wktDismissalType}
                      onChange={(e) => setWktDismissalType(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="Caught">Caught</option>
                      <option value="Bowled">Bowled</option>
                      <option value="LBW">LBW</option>
                      <option value="Run Out">Run Out</option>
                      <option value="Stumped">Stumped</option>
                      <option value="c & b">Caught &amp; Bowled</option>
                      <option value="Hit Wicket">Hit Wicket</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span>Who Out?</span>
                    <select
                      value={wktWhoOut}
                      onChange={(e) => setWktWhoOut(e.target.value as 'striker' | 'nonStriker')}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="striker">Striker ({match.striker.name})</option>
                      <option value="nonStriker">Non-Striker ({match.nonStriker.name})</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span>Fielder / Keeper</span>
                    <input
                      type="text"
                      value={wktFielder}
                      onChange={(e) => setWktFielder(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span>New Incoming Batter</span>
                    <input
                      type="text"
                      value={wktNewBatter}
                      onChange={(e) => setWktNewBatter(e.target.value)}
                      placeholder={`Batter ${match.battingTeam.wickets + 2}`}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Runs on ball</span>
                    <input
                      type="number"
                      min={0}
                      max={6}
                      value={wktRuns}
                      onChange={(e) => setWktRuns(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wktDismissalType === 'Run Out' ? false : wktBowlerCredit}
                      disabled={wktDismissalType === 'Run Out'}
                      onChange={(e) => setWktBowlerCredit(e.target.checked)}
                    />
                    <span>Credit wicket to bowler ({match.bowler.name})</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowWicketBox(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmWicket}
                      className="px-4 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                    >
                      Confirm Wicket
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Match Flags */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={match.powerplayActive}
                  onChange={(e) =>
                    void commit({ ...match, powerplayActive: e.target.checked })
                  }
                />
                <span>Powerplay</span>
              </label>
              <select
                value={match.powerplayLabel}
                onChange={(e) => void commit({ ...match, powerplayLabel: e.target.value })}
                className="px-2 py-1 text-[11px] bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-md"
              >
                <option value="P1">P1</option>
                <option value="P2">P2</option>
                <option value="P3">P3</option>
                <option value="PP">PP</option>
              </select>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={match.freeHit}
                  onChange={(e) => void commit({ ...match, freeHit: e.target.checked })}
                />
                <span>Free Hit Badge</span>
              </label>
            </div>
          </section>

          {/* Right Column: Quick Bowler Switch + Innings + Manual Adjust */}
          <section className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
              <p className="font-semibold text-[#0B1F3A] dark:text-white">
                On Crease &amp; Current Over
              </p>
              <div className="space-y-1.5 font-mono">
                <div className="flex justify-between">
                  <span className="font-bold">▸ {match.striker.name}*</span>
                  <span>
                    {match.striker.runs}({match.striker.balls}) · 4s:{match.striker.fours} 6s:{match.striker.sixes} · SR {calcStrikeRate(match.striker.runs, match.striker.balls)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span className="pl-3">{match.nonStriker.name}</span>
                  <span>
                    {match.nonStriker.runs}({match.nonStriker.balls}) · SR {calcStrikeRate(match.nonStriker.runs, match.nonStriker.balls)}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
                  <span className="font-bold text-[#1D4ED8] dark:text-[#E5B84B]">
                    {match.bowler.name}
                  </span>
                  <span>
                    {match.bowler.wickets}-{match.bowler.runs} ({formatOvers(match.bowler.balls)}) · Econ {calcEconomy(match.bowler.runs, match.bowler.balls)}
                  </span>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={newBowlerName}
                  onChange={(e) => setNewBowlerName(e.target.value)}
                  placeholder="Switch / next bowler name..."
                  className="flex-1 px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleSwitchBowler}
                  className="px-3 py-1.5 font-semibold text-white bg-[#0B1F3A] dark:bg-[#1D4ED8] rounded-lg cursor-pointer"
                >
                  Set Bowler
                </button>
              </div>
              {match.thisOver.length > 0 && (
                <p className="text-[11px] font-mono text-slate-500">
                  This Over: <strong className="text-[#0B1F3A] dark:text-white">{match.thisOver.join('  ')}</strong>
                </p>
              )}
            </div>

            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
              <p className="font-semibold text-[#0B1F3A] dark:text-white">
                Innings &amp; Match Actions
              </p>
              <div className="grid grid-cols-2 gap-2">
                {!confirmInnings ? (
                  <button
                    type="button"
                    onClick={() => setConfirmInnings(true)}
                    className="px-3 py-2 font-semibold bg-[#EBF3FC] dark:bg-[#132C4E] text-[#1D4ED8] dark:text-[#E5B84B] rounded-lg cursor-pointer"
                  >
                    Start 2nd Innings
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmInnings(false);
                      void commit(
                        switchToSecondInnings(match),
                        `2nd Innings started! Target ${match.battingTeam.runs + 1}.`
                      );
                    }}
                    className="px-3 py-2 font-semibold bg-[#1D4ED8] text-white rounded-lg cursor-pointer"
                  >
                    Confirm (Tgt {match.battingTeam.runs + 1})
                  </button>
                )}

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 font-semibold border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Match
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReset(false);
                      void commit(
                        createDefaultCricketMatch(matchId, defaultSeries),
                        'Match score reset to 0/0.'
                      );
                    }}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 font-semibold bg-red-600 text-white rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Confirm Reset
                  </button>
                )}
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <p className="text-[11px] text-slate-500">Quick Manual Score Adjust</p>
                <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      void commit({
                        ...match,
                        battingTeam: { ...match.battingTeam, runs: Math.max(0, match.battingTeam.runs - 1) },
                      })
                    }
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    -1 Run
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void commit({
                        ...match,
                        battingTeam: { ...match.battingTeam, runs: match.battingTeam.runs + 1 },
                      })
                    }
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    +1 Run
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void commit({
                        ...match,
                        battingTeam: { ...match.battingTeam, wickets: Math.max(0, match.battingTeam.wickets - 1) },
                      })
                    }
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    -1 Wkt
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void commit({
                        ...match,
                        battingTeam: { ...match.battingTeam, balls: Math.max(0, match.battingTeam.balls - 1) },
                      })
                    }
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    -1 Ball
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void commit({
                        ...match,
                        battingTeam: { ...match.battingTeam, balls: match.battingTeam.balls + 1 },
                      })
                    }
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    +1 Ball
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: BATTERS & BOWLER */}
      {activeTab === 'players' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Striker */}
          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Striker (*)</h3>
              <button
                type="button"
                onClick={() =>
                  void commit(
                    {
                      ...match,
                      scene: 'player_profile',
                      spotlight: {
                        name: match.striker.name,
                        team: match.battingTeam.name,
                        role: 'On Strike',
                        badge: 'BATTER SPOTLIGHT',
                        photoUrl: match.spotlight.photoUrl,
                        stats: [
                          { label: 'RUNS', value: String(match.striker.runs) },
                          { label: 'BALLS', value: String(match.striker.balls) },
                          { label: '4s / 6s', value: `${match.striker.fours} / ${match.striker.sixes}` },
                          { label: 'SR', value: calcStrikeRate(match.striker.runs, match.striker.balls) },
                        ],
                      },
                    },
                    'Striker pushed to Spotlight Card!'
                  )
                }
                className="text-[11px] text-[#1D4ED8] dark:text-[#E5B84B] hover:underline cursor-pointer"
              >
                Show Spotlight
              </button>
            </div>
            <label className="block space-y-1">
              <span>Name</span>
              <input
                type="text"
                value={match.striker.name}
                onChange={(e) =>
                  setMatch({ ...match, striker: { ...match.striker, name: e.target.value } })
                }
                className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['runs', 'balls', 'fours', 'sixes'] as const).map((field) => (
                <label key={field} className="block space-y-1 capitalize">
                  <span>{field}</span>
                  <input
                    type="number"
                    min={0}
                    value={match.striker[field]}
                    onChange={(e) =>
                      setMatch({
                        ...match,
                        striker: { ...match.striker, [field]: Math.max(0, Number(e.target.value) || 0) },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Non-Striker */}
          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="font-bold text-sm">Non-Striker</h3>
            <label className="block space-y-1">
              <span>Name</span>
              <input
                type="text"
                value={match.nonStriker.name}
                onChange={(e) =>
                  setMatch({ ...match, nonStriker: { ...match.nonStriker, name: e.target.value } })
                }
                className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['runs', 'balls', 'fours', 'sixes'] as const).map((field) => (
                <label key={field} className="block space-y-1 capitalize">
                  <span>{field}</span>
                  <input
                    type="number"
                    min={0}
                    value={match.nonStriker[field]}
                    onChange={(e) =>
                      setMatch({
                        ...match,
                        nonStriker: {
                          ...match.nonStriker,
                          [field]: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Bowler */}
          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Current Bowler</h3>
              <button
                type="button"
                onClick={() =>
                  void commit(
                    {
                      ...match,
                      scene: 'player_profile',
                      spotlight: {
                        name: match.bowler.name,
                        team: match.bowlingTeam.name,
                        role: 'Bowling',
                        badge: 'BOWLER SPOTLIGHT',
                        photoUrl: match.spotlight.photoUrl,
                        stats: [
                          { label: 'OVERS', value: formatOvers(match.bowler.balls) },
                          { label: 'WICKETS', value: String(match.bowler.wickets) },
                          { label: 'RUNS', value: String(match.bowler.runs) },
                          { label: 'ECON', value: calcEconomy(match.bowler.runs, match.bowler.balls) },
                        ],
                      },
                    },
                    'Bowler pushed to Spotlight Card!'
                  )
                }
                className="text-[11px] text-[#1D4ED8] dark:text-[#E5B84B] hover:underline cursor-pointer"
              >
                Show Spotlight
              </button>
            </div>
            <label className="block space-y-1">
              <span>Name</span>
              <input
                type="text"
                value={match.bowler.name}
                onChange={(e) =>
                  setMatch({ ...match, bowler: { ...match.bowler, name: e.target.value } })
                }
                className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['balls', 'runs', 'wickets', 'maidens'] as const).map((field) => (
                <label key={field} className="block space-y-1 capitalize">
                  <span>{field}</span>
                  <input
                    type="number"
                    min={0}
                    value={match.bowler[field]}
                    onChange={(e) =>
                      setMatch({
                        ...match,
                        bowler: { ...match.bowler, [field]: Math.max(0, Number(e.target.value) || 0) },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="md:col-span-3 flex justify-end">
            <button
              type="button"
              onClick={() => void commit(match, 'Batters & bowler saved live!')}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              Save Players Live
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: TEAMS & MATCH DETAILS */}
      {activeTab === 'match' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-bold text-sm">Match Metadata</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span>Series / Tournament Name</span>
                <input
                  type="text"
                  value={match.seriesName}
                  onChange={(e) => setMatch({ ...match, seriesName: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Match Title</span>
                <input
                  type="text"
                  value={match.matchTitle}
                  onChange={(e) => setMatch({ ...match, matchTitle: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Venue / Ground</span>
                <input
                  type="text"
                  value={match.venue}
                  onChange={(e) => setMatch({ ...match, venue: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span>Format</span>
                  <select
                    value={match.format}
                    onChange={(e) => {
                      const f = FORMATS.find((x) => x.id === e.target.value);
                      setMatch({
                        ...match,
                        format: e.target.value as CricketFormat,
                        totalOvers: f ? f.overs : match.totalOvers,
                      });
                    }}
                    className="w-full px-2.5 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {FORMATS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.id}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span>Total Overs</span>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={match.totalOvers}
                    onChange={(e) =>
                      setMatch({ ...match, totalOvers: Math.max(1, Number(e.target.value) || 20) })
                    }
                    className="w-full px-2.5 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
              </div>
              <label className="space-y-1 sm:col-span-2">
                <span>Toss Update</span>
                <input
                  type="text"
                  value={match.tossText}
                  onChange={(e) => setMatch({ ...match, tossText: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Live Status Text</span>
                <input
                  type="text"
                  value={match.statusText}
                  onChange={(e) => setMatch({ ...match, statusText: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Target (2nd Innings)</span>
                <input
                  type="number"
                  min={1}
                  value={match.target ?? ''}
                  onChange={(e) =>
                    setMatch({
                      ...match,
                      target: e.target.value ? Math.max(1, Number(e.target.value)) : null,
                    })
                  }
                  placeholder="Auto on 2nd inn"
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Final Match Result</span>
                <input
                  type="text"
                  value={match.resultText}
                  onChange={(e) => setMatch({ ...match, resultText: e.target.value })}
                  placeholder="e.g. Royal Strikers won by 18 runs"
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Player of the Match</span>
                <input
                  type="text"
                  value={match.playerOfMatch}
                  onChange={(e) => setMatch({ ...match, playerOfMatch: e.target.value })}
                  placeholder="Player name & stats"
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-bold text-sm">Batting &amp; Bowling Teams</h3>
            {(['batting', 'bowling'] as const).map((side) => {
              const tm = side === 'batting' ? match.battingTeam : match.bowlingTeam;
              const setTeam = (patch: Partial<typeof tm>) =>
                setMatch(
                  side === 'batting'
                    ? { ...match, battingTeam: { ...match.battingTeam, ...patch } }
                    : { ...match, bowlingTeam: { ...match.bowlingTeam, ...patch } }
                );
              return (
                <div
                  key={side}
                  className="p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-[#081222] border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold capitalize">{side} Team</span>
                    {auctionTeams.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) handleImportAuctionTeam(side, e.target.value);
                          e.target.value = '';
                        }}
                        className="px-2 py-1 text-[11px] bg-white dark:bg-[#0F1D33] border border-slate-300 dark:border-slate-700 rounded-md"
                      >
                        <option value="">Import from Auction Teams...</option>
                        {auctionTeams.map((at) => (
                          <option key={at.id} value={at.id}>
                            {at.name} ({at.shortCode})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={tm.name}
                      onChange={(e) => setTeam({ name: e.target.value })}
                      placeholder="Team Name"
                      className="col-span-6 px-2.5 py-1.5 bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <input
                      type="text"
                      maxLength={5}
                      value={tm.shortCode}
                      onChange={(e) => setTeam({ shortCode: e.target.value.toUpperCase() })}
                      placeholder="CODE"
                      className="col-span-3 px-2.5 py-1.5 font-mono uppercase bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <input
                      type="color"
                      value={tm.color || '#1D4ED8'}
                      onChange={(e) => setTeam({ color: e.target.value })}
                      className="col-span-3 h-8 w-full rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                    <input
                      type="url"
                      value={tm.logoUrl}
                      onChange={(e) => setTeam({ logoUrl: e.target.value })}
                      placeholder="Team logo image URL (https://...)"
                      className="col-span-12 px-2.5 py-1.5 bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>
              );
            })}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void commit(match, 'Teams & match details pushed live!')}
                className="px-5 py-2 font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                Save Match Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SCORECARD & PLAYING XI */}
      {activeTab === 'scorecard' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-bold text-sm">
              Playing XI — {match.battingTeam.name} (one player per line)
            </h3>
            <textarea
              rows={11}
              value={xiBatText}
              onChange={(e) => setXiBatText(e.target.value)}
              placeholder={'Player 1 (C)\nPlayer 2 (WK)\nPlayer 3\n...'}
              className="w-full px-3 py-2 font-mono text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-bold text-sm">
              Playing XI — {match.bowlingTeam.name} (one player per line)
            </h3>
            <textarea
              rows={11}
              value={xiBowlText}
              onChange={(e) => setXiBowlText(e.target.value)}
              placeholder={'Player 1 (C)\nPlayer 2 (WK)\nPlayer 3\n...'}
              className="w-full px-3 py-2 font-mono text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="lg:col-span-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  void commit({ ...match, battingCard: [], fallOfWickets: [] }, 'Batting scorecard cleared.')
                }
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                Clear Batting Card ({match.battingCard.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  void commit({ ...match, bowlingCard: [], recentOvers: [] }, 'Bowling card cleared.')
                }
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                Clear Bowling Card ({match.bowlingCard.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                void commit(
                  {
                    ...match,
                    playingXIBatting: xiBatText
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .slice(0, 15),
                    playingXIBowling: xiBowlText
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .slice(0, 15),
                  },
                  'Playing XI synced live!'
                )
              }
              className="px-5 py-2 font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              Save Playing XI
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: SPOTLIGHT, TICKER, SPONSOR & THEME */}
      {activeTab === 'graphics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-bold text-sm">Overlay Theme &amp; Transparency</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => void commit({ ...match, theme: th.id }, `Theme: ${th.label}`)}
                  className={`px-3 py-2 rounded-lg border font-medium cursor-pointer ${
                    match.theme === th.id
                      ? 'bg-[#0B1F3A] dark:bg-[#E5B84B] text-white dark:text-[#0B1F3A] border-transparent'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 pt-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={match.transparentBg}
                  onChange={(e) =>
                    void commit({
                      ...match,
                      transparentBg: e.target.checked,
                      chromaKeyEnabled: e.target.checked ? false : match.chromaKeyEnabled,
                    })
                  }
                />
                <span>Transparent OBS Background</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={match.chromaKeyEnabled}
                  onChange={(e) =>
                    void commit({
                      ...match,
                      chromaKeyEnabled: e.target.checked,
                      transparentBg: e.target.checked ? false : match.transparentBg,
                    })
                  }
                />
                <span>Chroma Green (#00B140)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={match.showTicker}
                  onChange={(e) => void commit({ ...match, showTicker: e.target.checked })}
                />
                <span>Show Bottom Ticker</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={match.showSponsor}
                  onChange={(e) => void commit({ ...match, showSponsor: e.target.checked })}
                />
                <span>Show Sponsor</span>
              </label>
            </div>
            <label className="block space-y-1">
              <span>Bottom Ticker Message</span>
              <input
                type="text"
                value={match.tickerText}
                onChange={(e) => setMatch({ ...match, tickerText: e.target.value })}
                className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>Sponsor Name</span>
                <input
                  type="text"
                  value={match.sponsorName}
                  onChange={(e) => setMatch({ ...match, sponsorName: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Sponsor Logo URL</span>
                <input
                  type="url"
                  value={match.sponsorLogoUrl}
                  onChange={(e) => setMatch({ ...match, sponsorLogoUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
            </div>
            <div className="space-y-1">
              <span>Custom Background URL</span>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={match.customBgUrl}
                  onChange={(e) => setMatch({ ...match, customBgUrl: e.target.value })}
                  placeholder="https://..."
                  className="flex-1 px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <label className="inline-flex items-center gap-1 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingBg ? '...' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={uploadingBg}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleBgUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-bold text-sm">Player Spotlight / Milestone &amp; Custom Banner</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>Badge Label</span>
                <input
                  type="text"
                  value={match.spotlight.badge}
                  onChange={(e) =>
                    setMatch({ ...match, spotlight: { ...match.spotlight, badge: e.target.value } })
                  }
                  placeholder="HALF CENTURY / SPOTLIGHT"
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Player Name</span>
                <input
                  type="text"
                  value={match.spotlight.name}
                  onChange={(e) =>
                    setMatch({ ...match, spotlight: { ...match.spotlight, name: e.target.value } })
                  }
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Team</span>
                <input
                  type="text"
                  value={match.spotlight.team}
                  onChange={(e) =>
                    setMatch({ ...match, spotlight: { ...match.spotlight, team: e.target.value } })
                  }
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Role</span>
                <input
                  type="text"
                  value={match.spotlight.role}
                  onChange={(e) =>
                    setMatch({ ...match, spotlight: { ...match.spotlight, role: e.target.value } })
                  }
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span>Photo URL</span>
                <input
                  type="url"
                  value={match.spotlight.photoUrl}
                  onChange={(e) =>
                    setMatch({
                      ...match,
                      spotlight: { ...match.spotlight, photoUrl: e.target.value },
                    })
                  }
                  placeholder="https://..."
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="space-y-1">
                <span>Custom Banner Title</span>
                <input
                  type="text"
                  value={match.customBannerTitle}
                  onChange={(e) => setMatch({ ...match, customBannerTitle: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span>Custom Banner Subtitle</span>
                <input
                  type="text"
                  value={match.customBannerSubtitle}
                  onChange={(e) => setMatch({ ...match, customBannerSubtitle: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </label>
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => void commit(match, 'Graphics & spotlight pushed live!')}
                className="px-5 py-2 font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                Push Graphics Live
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
