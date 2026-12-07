import { useState } from 'react';
import { Maximize2, Minimize2, Copy, Check } from 'lucide-react';
import {
  formatMoney,
  getTeamInitials,
  type AuctionState,
  type Player,
  type Team,
} from '../types/auction';

interface BroadcastOverlayViewProps {
  state: AuctionState;
  activePlayer: Player | null;
  leadingTeam: Team | null;
}

type OverlayLayout = 'lower-third' | 'full-card' | 'ticker';
type BackdropMode = 'stadium-dark' | 'chroma-green' | 'transparent-grid';

export function BroadcastOverlayView({
  state,
  activePlayer,
  leadingTeam,
}: BroadcastOverlayViewProps) {
  const [layout, setLayout] = useState<OverlayLayout>('lower-third');
  const [backdrop, setBackdrop] = useState<BackdropMode>('stadium-dark');
  const [cleanMode, setCleanMode] = useState(false);
  const [copied, setCopied] = useState(false);

  const soldPlayers = state.players.filter((p) => p.status === 'sold');
  const teamById = new Map(state.teams.map((t) => [t.id, t]));

  const backdropClass =
    backdrop === 'chroma-green'
      ? 'bg-[#00B140]'
      : backdrop === 'transparent-grid'
        ? 'bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] bg-slate-100'
        : 'bg-gradient-to-br from-[#0A0F1A] via-[#111827] to-[#0B2920]';

  const handleCopyUrl = () => {
    const url = `${window.location.origin}${window.location.pathname}?view=overlay`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const overlayStage = (
    <div
      className={`relative w-full ${
        cleanMode ? 'min-h-screen' : 'aspect-video rounded-xl border border-slate-200'
      } overflow-hidden flex flex-col justify-between p-6 sm:p-10 ${backdropClass}`}
    >
      {/* Top Left Broadcast Bug */}
      <div className="flex items-start justify-between gap-4">
        <div className="bg-[#0F172A]/95 text-white px-4 py-2 rounded-lg border border-white/10">
          <p className="text-xs font-display font-semibold tracking-wide">
            {state.settings.tournamentName}
          </p>
          <p className="text-[11px] text-slate-300">{state.settings.seasonLabel}</p>
        </div>

        {cleanMode && (
          <button
            type="button"
            onClick={() => setCleanMode(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-black/60 text-white rounded-lg hover:bg-black/80 transition-colors cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Exit Clean View
          </button>
        )}
      </div>

      {/* Main Graphic Area */}
      {layout === 'full-card' && (
        <div className="my-auto max-w-3xl w-full mx-auto bg-[#0F172A]/95 text-white rounded-2xl border border-white/15 overflow-hidden shadow-2xl">
          {activePlayer ? (
            <>
              <div className="px-8 py-6 border-b border-white/10 flex items-center justify-between gap-6">
                <div>
                  <p className="text-xs text-emerald-400 font-medium">
                    Lot #{activePlayer.lotNumber} · {activePlayer.tier} · {activePlayer.role}
                  </p>
                  <h2 className="mt-1 text-3xl sm:text-4xl font-display font-bold tracking-tight">
                    {activePlayer.name}
                  </h2>
                  <p className="mt-1 text-sm text-slate-300">
                    {activePlayer.battingStyle} · {activePlayer.bowlingStyle} · {activePlayer.city}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-slate-400">
                    {leadingTeam ? 'Current Bid' : 'Base Price'}
                  </p>
                  <p className="mt-1 text-3xl sm:text-4xl font-mono font-semibold text-white tabular-nums">
                    {formatMoney(state.currentBid, state.settings.currency)}
                  </p>
                </div>
              </div>

              <div className="px-8 py-5 grid grid-cols-5 gap-4 border-b border-white/10 text-center">
                <div>
                  <p className="text-[11px] text-slate-400">Matches</p>
                  <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums">
                    {activePlayer.stats.matches}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Runs</p>
                  <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums">
                    {activePlayer.stats.runs}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Wickets</p>
                  <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums">
                    {activePlayer.stats.wickets}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Strike Rate</p>
                  <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums">
                    {activePlayer.stats.strikeRate.toFixed(1)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Average</p>
                  <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums">
                    {activePlayer.stats.average.toFixed(1)}
                  </p>
                </div>
              </div>

              <div className="px-8 py-4 bg-white/5 flex items-center justify-between">
                <span className="text-xs text-slate-300">Leading Franchise</span>
                {leadingTeam ? (
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-7 h-7 rounded-md flex items-center justify-center text-[10px] font-mono font-semibold text-white"
                      style={{ backgroundColor: leadingTeam.color }}
                    >
                      {getTeamInitials(leadingTeam.shortCode)}
                    </span>
                    <span className="text-base font-display font-semibold">{leadingTeam.name}</span>
                  </div>
                ) : (
                  <span className="text-sm text-slate-400">Awaiting Opening Bid</span>
                )}
              </div>
            </>
          ) : (
            <div className="px-8 py-12 text-center">
              <p className="text-xl font-display font-semibold">Auction Session Break</p>
              <p className="mt-1 text-sm text-slate-400">{soldPlayers.length} players sold so far</p>
            </div>
          )}
        </div>
      )}

      {layout === 'lower-third' && (
        <div className="mt-auto">
          <div className="bg-[#0F172A]/95 text-white rounded-xl border border-white/15 overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch shadow-2xl">
            <div className="md:col-span-6 px-6 py-4 flex flex-col justify-center">
              {activePlayer ? (
                <>
                  <p className="text-[11px] text-emerald-400 font-medium">
                    Lot #{activePlayer.lotNumber} · {activePlayer.tier} · {activePlayer.role}
                  </p>
                  <p className="text-2xl font-display font-bold tracking-tight truncate">
                    {activePlayer.name}
                  </p>
                  <p className="text-xs text-slate-300 truncate">
                    {activePlayer.stats.matches}M · {activePlayer.stats.runs}R ·{' '}
                    {activePlayer.stats.wickets}W · SR {activePlayer.stats.strikeRate.toFixed(1)}
                  </p>
                </>
              ) : (
                <p className="text-lg font-display font-semibold">Between Lots</p>
              )}
            </div>

            <div
              className="md:col-span-3 px-5 py-4 flex flex-col justify-center border-t md:border-t-0 md:border-l border-white/10"
              style={{
                backgroundColor: leadingTeam ? `${leadingTeam.color}33` : 'rgba(255,255,255,0.03)',
              }}
            >
              <p className="text-[11px] text-slate-300">Leading Team</p>
              <p className="text-base font-display font-semibold truncate">
                {leadingTeam ? leadingTeam.name : 'No Bid Yet'}
              </p>
            </div>

            <div className="md:col-span-3 px-6 py-4 bg-[#0D6E4F] flex flex-col justify-center text-right">
              <p className="text-[11px] text-emerald-100">
                {leadingTeam ? 'Current Bid' : 'Base Price'}
              </p>
              <p className="text-2xl font-mono font-semibold text-white tabular-nums">
                {activePlayer ? formatMoney(state.currentBid, state.settings.currency) : '—'}
              </p>
            </div>
          </div>
        </div>
      )}

      {layout === 'ticker' && (
        <div className="mt-auto bg-[#0F172A]/95 text-white rounded-xl border border-white/15 px-6 py-4 shadow-2xl">
          <div className="flex items-center justify-between gap-6 overflow-x-auto">
            <span className="text-xs font-display font-semibold text-emerald-400 whitespace-nowrap shrink-0">
              Recent Sales
            </span>
            <div className="flex items-center gap-6 text-xs whitespace-nowrap">
              {soldPlayers.length === 0 ? (
                <span className="text-slate-400">No completed sales yet</span>
              ) : (
                soldPlayers.slice(-5).map((p) => {
                  const buyer = p.soldToTeamId ? teamById.get(p.soldToTeamId) : undefined;
                  return (
                    <span key={p.id} className="text-slate-200">
                      <strong className="font-semibold text-white">{p.name}</strong> →{' '}
                      {buyer?.shortCode ?? '—'}{' '}
                      <span className="font-mono text-emerald-300 tabular-nums">
                        {formatMoney(p.soldPrice ?? 0, state.settings.currency)}
                      </span>
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (cleanMode) {
    return <div className="fixed inset-0 z-50">{overlayStage}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Broadcast Overlay</h1>
          <p className="mt-1 text-sm text-slate-500">
            OBS Studio & live-stream graphic source synced automatically with the Live Auction
            console across browser tabs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#0D6E4F]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Source URL Copied' : 'Copy Browser Source URL'}
          </button>
          <button
            type="button"
            onClick={() => setCleanMode(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D6E4F] rounded-lg hover:bg-[#09563D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Launch Fullscreen
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Layout</span>
          <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
            {(
              [
                ['lower-third', 'Lower Third'],
                ['full-card', 'Spotlight Card'],
                ['ticker', 'Sales Ticker'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLayout(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  layout === id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Backdrop</span>
          <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
            {(
              [
                ['stadium-dark', 'Dark Studio'],
                ['chroma-green', 'Chroma Green'],
                ['transparent-grid', 'Alpha Grid'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setBackdrop(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  backdrop === id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 16:9 Preview Canvas */}
      {overlayStage}
    </div>
  );
}
