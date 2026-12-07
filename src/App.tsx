import { useState, useEffect } from 'react';
import { Download } from 'lucide-react';
import type { ActiveTab } from './types/auction';
import { useAuctionStore } from './hooks/useAuctionStore';
import { LiveAuctionView } from './components/LiveAuctionView';
import { TeamsView } from './components/TeamsView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { PublicPortalView } from './components/PublicPortalView';
import { BroadcastOverlayView } from './components/BroadcastOverlayView';

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'live', label: 'Live Auction' },
  { id: 'teams', label: 'Teams' },
  { id: 'admin', label: 'Admin' },
  { id: 'public', label: 'Public Site' },
  { id: 'broadcast', label: 'Broadcast' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('view') === 'overlay' ? 'broadcast' : 'live';
  });

  const store = useAuctionStore();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'overlay') {
      setActiveTab('broadcast');
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Rehan Cricket Live
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                    isActive
                      ? 'text-slate-900 border-[#0D6E4F]'
                      : 'text-slate-500 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={store.exportResultsCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D6E4F] rounded-lg hover:bg-[#09563D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>

        {/* Mobile navigation strip */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium"
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === item.id ? 'text-[#0D6E4F] font-semibold' : 'text-slate-500'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'live' && (
          <LiveAuctionView
            state={store.state}
            activePlayer={store.activePlayer}
            leadingTeam={store.leadingTeam}
            activeBids={store.activeBids}
            teamStatsMap={store.teamStatsMap}
            onPlaceBid={store.placeBid}
            onUndoBid={store.undoLastBid}
            onMarkSold={store.markSold}
            onMarkUnsold={store.markUnsold}
            onBringToBlock={store.bringPlayerToBlock}
            onRequeueUnsold={store.requeueUnsoldPlayers}
            onDismissDecision={store.dismissDecision}
            onOpenBroadcast={() => setActiveTab('broadcast')}
          />
        )}

        {activeTab === 'teams' && (
          <TeamsView state={store.state} teamStatsMap={store.teamStatsMap} />
        )}

        {activeTab === 'admin' && (
          <AdminDashboardView
            state={store.state}
            onAddPlayer={store.addPlayer}
            onDeletePlayer={store.deletePlayer}
            onBringToBlock={store.bringPlayerToBlock}
            onRequeueUnsold={store.requeueUnsoldPlayers}
            onAddTeam={store.addTeam}
            onUpdateTeamPurse={store.updateTeamPurse}
            onUpdateSettings={store.updateSettings}
            onResetAllBids={store.resetAllBids}
            onResetToSeed={store.resetAuctionToSeed}
            onGoToLive={() => setActiveTab('live')}
          />
        )}

        {activeTab === 'public' && (
          <PublicPortalView
            state={store.state}
            activePlayer={store.activePlayer}
            leadingTeam={store.leadingTeam}
            teamStatsMap={store.teamStatsMap}
          />
        )}

        {activeTab === 'broadcast' && (
          <BroadcastOverlayView
            state={store.state}
            activePlayer={store.activePlayer}
            leadingTeam={store.leadingTeam}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Rehan Cricket Live · {store.state.settings.tournamentName}</span>
          <span>Local browser storage active</span>
        </div>
      </footer>
    </div>
  );
}
