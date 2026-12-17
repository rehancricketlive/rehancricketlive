import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Database,
  Download,
  FileSpreadsheet,
  Gavel,
  History,
  LayoutDashboard,
  LogOut,
  Plus,
  Printer,
  Radio,
  Search,
  Settings,
  Shield,
  Tag,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { usePlatformStyle } from '../context/PlatformStyleContext';
import { useAuth } from '../context/AuthContext';
import { useTournamentData } from '../hooks/useTournamentData';
import {
  assignUserRole,
  bulkImportPlayers,
  createTournament,
  deleteCategory,
  deletePlayer,
  deleteSponsor,
  deleteTeam,
  deleteTournament,
  fetchTournamentBackup,
  pushNotification,
  saveCategory,
  savePlayer,
  saveSponsor,
  saveTeam,
  subscribeAuditLogs,
  subscribeRolesList,
  updateAppSettings,
  updateTournament,
  uploadImageAsset,
} from '../services/auctionService';
import {
  exportBidsCsv,
  exportExcelWorkbook,
  exportJsonBackup,
  exportPlayersCsv,
  triggerPrintPdfReport,
} from '../services/exportService';
import {
  formatCurrency,
  type AuditLogEntry,
  type CurrencyCode,
  type Player,
  type PlayerRegistrationStatus,
  type PlayingRole,
  type TournamentStatus,
  type UserRole,
} from '../types/auction';
import { AdminAuctionOps } from './AdminAuctionOps';
import { SafeImage } from './SafeImage';

type AdminModule =
  | 'overview'
  | 'tournaments'
  | 'operations'
  | 'players'
  | 'teams'
  | 'categories'
  | 'bids'
  | 'purses'
  | 'sponsors'
  | 'notifications'
  | 'reports'
  | 'admins'
  | 'audit'
  | 'settings'
  | 'backup';

export function AdminDashboardView() {
  const { uiMode } = usePlatformStyle();
  const isApk = uiMode === 'apk';
  const { profile, isSuperAdmin, isAuctionAdmin, isTeamManager, signOut } = useAuth();
  const data = useTournamentData();
  const [module, setModule] = useState<AdminModule>('overview');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Super Admin lists
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [rolesList, setRolesList] = useState<
    Array<{
      uid: string;
      role: UserRole;
      email?: string;
      displayName?: string;
      status: string;
      assignedTeamId?: string | null;
      assignedTournamentId?: string | null;
    }>
  >([]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    const u1 = subscribeAuditLogs(setAuditLogs);
    const u2 = subscribeRolesList(setRolesList);
    return () => {
      u1();
      u2();
    };
  }, [isSuperAdmin]);

  // Forms state
  const [tForm, setTForm] = useState({
    name: '',
    season: '2026',
    description: '',
    venue: '',
    startDate: '',
    endDate: '',
    currency: 'PKR' as CurrencyCode,
    currencyUnitLabel: 'L',
    defaultTeamPurse: 500,
    maxSquadSize: 16,
    defaultBidIncrement: 5,
    countdownSeconds: 30,
  });

  const [pSearch, setPSearch] = useState('');
  const [pCatFilter, setPCatFilter] = useState('all');
  const [pPage, setPPage] = useState(1);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [pForm, setPForm] = useState({
    playerCode: '',
    fullName: '',
    nickname: '',
    photoUrl: '',
    age: '',
    city: '',
    role: 'Batsman' as PlayingRole,
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'None',
    previousTeam: '',
    categoryId: '',
    basePrice: 20,
    registrationStatus: 'eligible' as PlayerRegistrationStatus,
    inAuctionPool: true,
    lotOrder: 1,
    matches: 0,
    runs: 0,
    wickets: 0,
    highestScore: '0',
    bestBowling: '0/0',
    battingAverage: 0,
    strikeRate: 0,
    economy: 0,
  });

  const [teamForm, setTeamForm] = useState({
    name: '',
    shortCode: '',
    logoUrl: '',
    ownerName: '',
    managerName: '',
    managerUid: '',
    color: '#1D4ED8',
    initialPurse: 500,
    maxSquadSize: 16,
  });

  const [catForm, setCatForm] = useState({
    name: '',
    defaultBasePrice: 20,
    minBidIncrement: 5,
    maxPerTeam: 4,
    sortOrder: 1,
    color: '#1D4ED8',
  });

  const [sponsorForm, setSponsorForm] = useState({
    name: '',
    tierLabel: 'Title Sponsor',
    bannerUrl: '',
    websiteUrl: '',
    active: true,
    sortOrder: 1,
  });

  const [notifForm, setNotifForm] = useState({
    title: '',
    message: '',
  });

  const [roleForm, setRoleForm] = useState({
    targetUid: '',
    email: '',
    displayName: '',
    role: 'auction_admin' as UserRole,
    status: 'active' as 'active' | 'suspended',
    assignedTeamId: '',
  });

  const [bidSearch, setBidSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const t = data.activeTournament;
  const currency = t?.rules.currency ?? 'PKR';
  const unit = t?.rules.currencyUnitLabel ?? 'L';
  const teamMap = useMemo(() => new Map(data.teams.map((tm) => [tm.id, tm])), [data.teams]);

  const notify = (type: 'ok' | 'err', text: string) => {
    setMessage({ type, text });
    window.setTimeout(() => setMessage(null), 4000);
  };

  if (!profile) return null;

  const soldPlayers = data.players.filter((p) => p.auctionStatus === 'sold');
  const unsoldPlayers = data.players.filter((p) => p.auctionStatus === 'unsold');
  const totalSpent = soldPlayers.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);
  const avgPrice = soldPlayers.length > 0 ? totalSpent / soldPlayers.length : 0;
  const highestBuy = soldPlayers.reduce<Player | null>(
    (best, p) => (!best || (p.soldPrice ?? 0) > (best.soldPrice ?? 0) ? p : best),
    null
  );
  const totalRemainingPurse = data.teams.reduce((sum, tm) => sum + tm.remainingPurse, 0);

  const navItems: Array<{
    id: AdminModule;
    label: string;
    icon: typeof LayoutDashboard;
    allowed: boolean;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, allowed: true },
    { id: 'tournaments', label: 'Tournaments', icon: Trophy, allowed: isSuperAdmin },
    { id: 'operations', label: 'Live Auction', icon: Gavel, allowed: isAuctionAdmin },
    { id: 'players', label: 'Players', icon: Users, allowed: isAuctionAdmin },
    { id: 'teams', label: 'Teams', icon: UserCheck, allowed: isAuctionAdmin || isTeamManager },
    { id: 'categories', label: 'Categories', icon: Tag, allowed: isSuperAdmin },
    { id: 'bids', label: 'Bid History', icon: History, allowed: true },
    { id: 'purses', label: 'Purse & Squads', icon: Wallet, allowed: true },
    { id: 'sponsors', label: 'Sponsors', icon: Trophy, allowed: isAuctionAdmin },
    { id: 'notifications', label: 'Notifications', icon: Bell, allowed: isAuctionAdmin },
    { id: 'reports', label: 'Reports', icon: BarChart3, allowed: true },
    { id: 'admins', label: 'Administrators', icon: Shield, allowed: isSuperAdmin },
    { id: 'audit', label: 'Audit Logs', icon: History, allowed: isSuperAdmin },
    { id: 'settings', label: 'Settings', icon: Settings, allowed: isSuperAdmin },
    { id: 'backup', label: 'Backup', icon: Database, allowed: isSuperAdmin },
  ];

  const handleCreateTournament = async (e: FormEvent) => {
    e.preventDefault();
    if (!tForm.name.trim()) return;
    setBusy(true);
    try {
      const id = await createTournament(profile, {
        name: tForm.name,
        season: tForm.season,
        description: tForm.description,
        venue: tForm.venue,
        startDate: tForm.startDate,
        endDate: tForm.endDate,
        rules: {
          currency: tForm.currency,
          currencyUnitLabel: tForm.currencyUnitLabel,
          defaultTeamPurse: Number(tForm.defaultTeamPurse) || 500,
          maxSquadSize: Number(tForm.maxSquadSize) || 16,
          defaultBidIncrement: Number(tForm.defaultBidIncrement) || 5,
          countdownSeconds: Number(tForm.countdownSeconds) || 30,
        },
      });
      data.setSelectedTournamentId(id);
      setTForm((prev) => ({ ...prev, name: '', description: '' }));
      notify('ok', 'Tournament created with isolated auction node & default categories.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to create tournament.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlayer = async (e: FormEvent) => {
    e.preventDefault();
    if (!t || !pForm.fullName.trim()) return;
    setBusy(true);
    try {
      const cat = data.categories.find((c) => c.id === pForm.categoryId) ?? data.categories[0];
      await savePlayer(
        profile,
        t.id,
        {
          playerCode: pForm.playerCode || `RCL-${String(data.players.length + 1).padStart(3, '0')}`,
          fullName: pForm.fullName,
          nickname: pForm.nickname,
          photoUrl: pForm.photoUrl,
          age: pForm.age ? Number(pForm.age) : null,
          city: pForm.city,
          role: pForm.role,
          battingStyle: pForm.battingStyle,
          bowlingStyle: pForm.bowlingStyle,
          previousTeam: pForm.previousTeam,
          categoryId: cat?.id ?? '',
          categoryName: cat?.name ?? 'Open',
          basePrice: Number(pForm.basePrice) || 0,
          registrationStatus: pForm.registrationStatus,
          inAuctionPool: pForm.inAuctionPool,
          lotOrder: Number(pForm.lotOrder) || data.players.length + 1,
          stats: {
            matches: Number(pForm.matches) || 0,
            runs: Number(pForm.runs) || 0,
            wickets: Number(pForm.wickets) || 0,
            highestScore: pForm.highestScore || '0',
            bestBowling: pForm.bestBowling || '0/0',
            battingAverage: Number(pForm.battingAverage) || 0,
            strikeRate: Number(pForm.strikeRate) || 0,
            economy: Number(pForm.economy) || 0,
          },
        },
        editingPlayer ?? undefined
      );
      setEditingPlayer(null);
      setPForm((prev) => ({
        ...prev,
        playerCode: '',
        fullName: '',
        nickname: '',
        photoUrl: '',
        age: '',
        city: '',
        previousTeam: '',
        lotOrder: data.players.length + 2,
      }));
      notify('ok', editingPlayer ? 'Player updated.' : 'Player registered.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save player.');
    } finally {
      setBusy(false);
    }
  };

  const handleCsvImport = async (file: File) => {
    if (!t) return;
    setBusy(true);
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        throw new Error('CSV must include a header row and at least one player row.');
      }
      const rows = lines.slice(1).map((line, idx) => {
        const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        const [fullName, roleRaw, city, basePriceRaw, categoryNameRaw, matchesRaw, runsRaw, wicketsRaw] =
          cols;
        const validRoles: PlayingRole[] = ['Batsman', 'Bowler', 'All-rounder', 'Wicketkeeper'];
        const role = validRoles.find((r) => r.toLowerCase() === (roleRaw ?? '').toLowerCase()) ?? 'Batsman';
        const matchedCat =
          data.categories.find(
            (c) => c.name.toLowerCase() === (categoryNameRaw ?? '').toLowerCase()
          ) ?? data.categories[0];

        return {
          playerCode: `RCL-${String(data.players.length + idx + 1).padStart(3, '0')}`,
          fullName: fullName || `Player ${idx + 1}`,
          nickname: '',
          photoUrl: '',
          age: null,
          city: city || '',
          role,
          battingStyle: 'Right-hand bat',
          bowlingStyle: 'None',
          previousTeam: '',
          categoryId: matchedCat?.id ?? '',
          categoryName: matchedCat?.name ?? (categoryNameRaw || 'Open'),
          basePrice: Number(basePriceRaw) || matchedCat?.defaultBasePrice || 10,
          registrationStatus: 'eligible' as const,
          inAuctionPool: true,
          lotOrder: data.players.length + idx + 1,
          stats: {
            matches: Number(matchesRaw) || 0,
            runs: Number(runsRaw) || 0,
            wickets: Number(wicketsRaw) || 0,
            highestScore: '0',
            bestBowling: '0/0',
            battingAverage: 0,
            strikeRate: 0,
            economy: 0,
          },
        };
      });
      const count = await bulkImportPlayers(profile, t.id, rows);
      notify('ok', `Imported ${count} players into ${t.name}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setBusy(false);
    }
  };

  const filteredPlayers = data.players.filter((p) => {
    const matchCat = pCatFilter === 'all' || p.categoryId === pCatFilter;
    const q = pSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      p.fullName.toLowerCase().includes(q) ||
      p.playerCode.toLowerCase().includes(q) ||
      p.city.toLowerCase().includes(q) ||
      p.role.toLowerCase().includes(q);
    return matchCat && matchQ;
  });
  const pageSize = 12;
  const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / pageSize));
  const pagedPlayers = filteredPlayers.slice((pPage - 1) * pageSize, pPage * pageSize);

  const filteredBids = data.bids.filter((b) => {
    const q = bidSearch.trim().toLowerCase();
    return (
      !q ||
      b.playerName.toLowerCase().includes(q) ||
      b.teamName.toLowerCase().includes(q) ||
      b.teamShortCode.toLowerCase().includes(q)
    );
  });

  const visibleTeams =
    isTeamManager && profile.assignedTeamId
      ? data.teams.filter((tm) => tm.id === profile.assignedTeamId)
      : data.teams;

  return (
    <div className={isApk ? 'grid grid-cols-1 gap-4 items-start' : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'}>
      {/* Apple APK Horizontal Strip vs macOS Finder Sidebar Rail */}
      <aside
        className={`${
          isApk
            ? 'rounded-[22px] bg-white dark:bg-[#1C1C1E] p-3.5'
            : 'lg:col-span-3 xl:col-span-2 rounded-2xl bg-[#ECEEF2]/80 dark:bg-[#14171F]/90 backdrop-blur-md p-3.5 apple-web-window'
        } border border-black/[0.06] dark:border-white/[0.08] space-y-3 no-print`}
      >
        <div className={`px-2 py-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between ${isApk ? '' : 'lg:block'}`}>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
              {profile.displayName}
            </p>
            <p className="text-[11px] font-mono text-[#007AFF] dark:text-[#0A84FF] uppercase">
              {profile.role.replace('_', ' ')}
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className={`${isApk ? '' : 'lg:hidden'} min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 cursor-pointer`}
          >
            Sign Out
          </button>
        </div>

        {data.tournaments.length > 0 && (
          <div className="px-1">
            <label className="block text-[11px] font-medium text-[#8E8E93] mb-1">
              Active Tournament
            </label>
            <select
              value={data.activeTournamentId}
              onChange={(e) => data.setSelectedTournamentId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-xs font-medium bg-[#F2F2F7] dark:bg-[#2C2C2E] border border-black/[0.06] dark:border-white/[0.1] rounded-xl"
            >
              {data.tournaments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className={`flex gap-1.5 overflow-x-auto no-scrollbar pb-1 ${isApk ? '' : 'lg:flex-col lg:pb-0'}`}>
          {navItems
            .filter((item) => item.allowed)
            .map((item) => {
              const Icon = item.icon;
              const active = module === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setModule(item.id)}
                  className={`min-h-[42px] flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer ${
                    active
                      ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold'
                      : `${isApk ? 'bg-[#F2F2F7] dark:bg-[#2C2C2E]' : 'bg-white/70 lg:bg-transparent dark:bg-[#2C2C2E] lg:dark:bg-transparent'} text-slate-700 dark:text-slate-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]`
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

          {isAuctionAdmin && (
            <Link
              to="/broadcast"
              className="min-h-[42px] flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 bg-[#F2F2F7] lg:bg-transparent dark:bg-[#2C2C2E] lg:dark:bg-transparent text-slate-700 dark:text-slate-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            >
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span>Broadcast Studio</span>
            </Link>
          )}
        </nav>

        {!isApk && (
          <div className="hidden lg:block pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            <button
              type="button"
              onClick={signOut}
              className="w-full min-h-[42px] flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Panel */}
      <div className={isApk ? 'space-y-4 min-w-0' : 'lg:col-span-9 xl:col-span-10 space-y-5 sm:space-y-6 min-w-0'}>
        {message && (
          <div
            className={`px-4 py-3 rounded-2xl border text-xs font-medium ${
              message.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-200'
            }`}
          >
            {message.text}
          </div>
        )}

        {/* OVERVIEW */}
        {module === 'overview' && (
          <div className="space-y-5 sm:space-y-6">
            <div>
              <h1 className="text-[28px] sm:text-[32px] leading-tight font-display font-bold tracking-tight text-[#0B1F3A] dark:text-white">
                Dashboard Overview
              </h1>
              <p className="text-xs text-[#8E8E93] mt-0.5">
                {t ? `${t.name} · ${t.season} · Status: ${t.status.toUpperCase()}` : 'No active tournament selected'}
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[22px] divide-y lg:divide-y-0 lg:divide-x divide-black/[0.06] dark:divide-white/[0.08] overflow-hidden">
              <div className="p-4 sm:p-5 border-r lg:border-r-0 border-black/[0.06] dark:border-white/[0.08]">
                <p className="text-xs text-[#8E8E93]">Total Tournaments</p>
                <p className="mt-1 text-2xl font-mono font-bold tabular-nums">{data.tournaments.length}</p>
                <p className="text-[11px] text-[#8E8E93]">
                  {data.tournaments.filter((x) => x.status === 'live').length} active live
                </p>
              </div>
              <div className="p-4 sm:p-5">
                <p className="text-xs text-[#8E8E93]">Registered Players</p>
                <p className="mt-1 text-2xl font-mono font-bold tabular-nums">{data.players.length}</p>
                <p className="text-[11px] text-[#8E8E93]">
                  {soldPlayers.length} sold · {unsoldPlayers.length} unsold
                </p>
              </div>
              <div className="p-4 sm:p-5 border-r lg:border-r-0 border-black/[0.06] dark:border-white/[0.08]">
                <p className="text-xs text-[#8E8E93]">Registered Teams</p>
                <p className="mt-1 text-2xl font-mono font-bold tabular-nums">{data.teams.length}</p>
                <p className="text-[11px] text-[#8E8E93]">
                  {formatCurrency(totalRemainingPurse, currency, unit)} purse left
                </p>
              </div>
              <div className="p-4 sm:p-5">
                <p className="text-xs text-[#8E8E93]">Total Auction Spending</p>
                <p className="mt-1 text-2xl font-mono font-bold tabular-nums text-[#007AFF] dark:text-[#0A84FF]">
                  {formatCurrency(totalSpent, currency, unit)}
                </p>
                <p className="text-[11px] text-[#8E8E93] truncate">
                  {highestBuy
                    ? `Top: ${highestBuy.fullName} (${formatCurrency(highestBuy.soldPrice ?? 0, currency, unit)})`
                    : 'No purchases yet'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
              <section className="bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[22px] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08]">
                  <h2 className="text-sm font-semibold">Remaining Team Budgets</h2>
                </div>
                {data.teams.length === 0 ? (
                  <p className="p-6 text-xs text-[#8E8E93] text-center">No teams yet.</p>
                ) : (
                  <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08] text-xs">
                    {data.teams.map((tm) => (
                      <li key={tm.id} className="px-5 py-3.5 flex items-center justify-between">
                        <span className="font-medium">
                          {tm.name} ({tm.totalPlayers}/{tm.maxSquadSize})
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#007AFF] dark:text-[#0A84FF]">
                          {formatCurrency(tm.remainingPurse, currency, unit)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] rounded-[22px] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08]">
                  <h2 className="text-sm font-semibold">Recent Auction History</h2>
                </div>
                {data.history.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500 text-center">No finalized lots yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {data.history.slice(0, 8).map((h) => (
                      <li key={h.id} className="px-5 py-3 flex items-center justify-between gap-2">
                        <span className="truncate">
                          <strong>{h.playerName}</strong> · {h.outcome.toUpperCase()}
                          {h.teamName ? ` → ${h.teamName}` : ''}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {h.finalPrice !== null
                            ? formatCurrency(h.finalPrice, currency, unit)
                            : '—'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}

        {/* TOURNAMENTS */}
        {module === 'tournaments' && isSuperAdmin && (
          <div className="space-y-6">
            <h1 className="text-2xl font-display font-bold">Tournament Management</h1>
            <form
              onSubmit={handleCreateTournament}
              className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-sm font-semibold">Create New Tournament</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span>Tournament Name</span>
                  <input
                    required
                    value={tForm.name}
                    onChange={(e) => setTForm({ ...tForm, name: e.target.value })}
                    placeholder="Rehan Premier League"
                    className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span>Season</span>
                  <input
                    required
                    value={tForm.season}
                    onChange={(e) => setTForm({ ...tForm, season: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span>Venue</span>
                  <input
                    value={tForm.venue}
                    onChange={(e) => setTForm({ ...tForm, venue: e.target.value })}
                    placeholder="Lahore"
                    className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span>Currency</span>
                  <select
                    value={tForm.currency}
                    onChange={(e) => setTForm({ ...tForm, currency: e.target.value as CurrencyCode })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="PKR">PKR (Rs)</option>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="PTS">Auction Points</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span>Start Date</span>
                  <input
                    type="date"
                    value={tForm.startDate}
                    onChange={(e) => setTForm({ ...tForm, startDate: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span>End Date</span>
                  <input
                    type="date"
                    value={tForm.endDate}
                    onChange={(e) => setTForm({ ...tForm, endDate: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span>Default Team Purse</span>
                  <input
                    type="number"
                    min={10}
                    value={tForm.defaultTeamPurse}
                    onChange={(e) => setTForm({ ...tForm, defaultTeamPurse: Number(e.target.value) })}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span>Countdown (sec)</span>
                  <input
                    type="number"
                    min={10}
                    value={tForm.countdownSeconds}
                    onChange={(e) => setTForm({ ...tForm, countdownSeconds: Number(e.target.value) })}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Tournament
              </button>
            </form>

            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {data.tournaments.map((item) => (
                <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {item.season} · {item.venue || 'No venue'} · {item.rules.currency}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={item.status}
                      onChange={(e) =>
                        updateTournament(profile, item.id, {
                          status: e.target.value as TournamentStatus,
                        }).then(() => notify('ok', 'Tournament status updated.'))
                      }
                      className="px-2.5 py-1 text-xs bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-md"
                    >
                      <option value="draft">Draft</option>
                      <option value="scheduled">Scheduled</option>
                      <option value="live">Live</option>
                      <option value="paused">Paused</option>
                      <option value="completed">Completed</option>
                    </select>
                    {confirmDeleteId === item.id ? (
                      <button
                        type="button"
                        onClick={() =>
                          deleteTournament(profile, item.id, item.name).then(() => {
                            setConfirmDeleteId(null);
                            notify('ok', `Deleted ${item.name}.`);
                          })
                        }
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 rounded-md cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* LIVE OPERATIONS */}
        {module === 'operations' && isAuctionAdmin && (
          t ? (
            <AdminAuctionOps
              actor={profile}
              tournament={t}
              liveAuction={data.liveAuction}
              currentPlayer={data.currentPlayer}
              highestBidderTeam={data.highestBidderTeam}
              players={data.players}
              teams={data.teams}
              bids={data.bids}
              serverOffsetMs={data.serverOffsetMs}
            />
          ) : (
            <p className="text-sm text-slate-500">Create a tournament first.</p>
          )
        )}

        {/* PLAYERS */}
        {module === 'players' && isAuctionAdmin && t && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-display font-bold">Player Management</h1>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Bulk Import CSV</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleCsvImport(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => exportPlayersCsv(t, data.players, data.teams)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSavePlayer}
              className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  {editingPlayer ? `Edit Player: ${editingPlayer.fullName}` : 'Register Player'}
                </h2>
                {editingPlayer && (
                  <button
                    type="button"
                    onClick={() => setEditingPlayer(null)}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <input
                  required
                  placeholder="Full Name *"
                  value={pForm.fullName}
                  onChange={(e) => setPForm({ ...pForm, fullName: e.target.value })}
                  className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  placeholder="Player ID (auto)"
                  value={pForm.playerCode}
                  onChange={(e) => setPForm({ ...pForm, playerCode: e.target.value })}
                  className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <select
                  value={pForm.role}
                  onChange={(e) => setPForm({ ...pForm, role: e.target.value as PlayingRole })}
                  className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Batsman">Batsman</option>
                  <option value="Bowler">Bowler</option>
                  <option value="All-rounder">All-rounder</option>
                  <option value="Wicketkeeper">Wicketkeeper</option>
                </select>
                <select
                  value={pForm.categoryId}
                  onChange={(e) => {
                    const cat = data.categories.find((c) => c.id === e.target.value);
                    setPForm({
                      ...pForm,
                      categoryId: e.target.value,
                      basePrice: cat?.defaultBasePrice ?? pForm.basePrice,
                    });
                  }}
                  className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {data.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="City"
                  value={pForm.city}
                  onChange={(e) => setPForm({ ...pForm, city: e.target.value })}
                  className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  placeholder="Base Price"
                  value={pForm.basePrice}
                  onChange={(e) => setPForm({ ...pForm, basePrice: Number(e.target.value) })}
                  className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  placeholder="Matches"
                  value={pForm.matches}
                  onChange={(e) => setPForm({ ...pForm, matches: Number(e.target.value) })}
                  className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  placeholder="Runs"
                  value={pForm.runs}
                  onChange={(e) => setPForm({ ...pForm, runs: Number(e.target.value) })}
                  className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  placeholder="Wickets"
                  value={pForm.wickets}
                  onChange={(e) => setPForm({ ...pForm, wickets: Number(e.target.value) })}
                  className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Strike Rate"
                  value={pForm.strikeRate}
                  onChange={(e) => setPForm({ ...pForm, strikeRate: Number(e.target.value) })}
                  className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <select
                  value={pForm.registrationStatus}
                  onChange={(e) =>
                    setPForm({
                      ...pForm,
                      registrationStatus: e.target.value as PlayerRegistrationStatus,
                    })
                  }
                  className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="eligible">Eligible</option>
                  <option value="pending">Pending</option>
                  <option value="ineligible">Ineligible</option>
                </select>
                <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{pForm.photoUrl ? 'Photo Ready' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const url = await uploadImageAsset('players', t.id, f);
                        setPForm((prev) => ({ ...prev, photoUrl: url }));
                        notify('ok', 'Player photograph uploaded to Firebase Storage.');
                      } catch (err) {
                        notify('err', err instanceof Error ? err.message : 'Upload failed.');
                      }
                    }}
                  />
                </label>
              </div>
              <div className="flex items-center justify-between pt-1">
                <p className="text-[11px] text-slate-400">
                  CSV format: Full Name, Role, City, Base Price, Category, Matches, Runs, Wickets
                </p>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                >
                  {editingPlayer ? 'Update Player' : 'Save Player'}
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={pSearch}
                  onChange={(e) => {
                    setPSearch(e.target.value);
                    setPPage(1);
                  }}
                  placeholder="Search players..."
                  className="pl-9 pr-3 py-2 text-xs bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg w-60"
                />
              </div>
              <select
                value={pCatFilter}
                onChange={(e) => {
                  setPCatFilter(e.target.value);
                  setPPage(1);
                }}
                className="px-3 py-2 text-xs bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">All Categories</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#081222] text-slate-500">
                      <th className="py-2.5 px-4">Player</th>
                      <th className="py-2.5 px-3">Role · Category</th>
                      <th className="py-2.5 px-3">Eligibility</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Base</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pagedPlayers.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <SafeImage
                              src={p.photoUrl}
                              alt={p.fullName}
                              fallbackText={p.fullName}
                              className="w-7 h-7 rounded-md"
                            />
                            <div>
                              <p className="font-semibold">{p.fullName}</p>
                              <p className="text-[11px] text-slate-500">{p.playerCode}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          {p.role} · {p.categoryName}
                        </td>
                        <td className="py-2.5 px-3 capitalize">{p.registrationStatus}</td>
                        <td className="py-2.5 px-3 capitalize">{p.auctionStatus}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatCurrency(p.basePrice, currency, unit)}
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPlayer(p);
                              setPForm({
                                playerCode: p.playerCode,
                                fullName: p.fullName,
                                nickname: p.nickname,
                                photoUrl: p.photoUrl,
                                age: p.age ? String(p.age) : '',
                                city: p.city,
                                role: p.role,
                                battingStyle: p.battingStyle,
                                bowlingStyle: p.bowlingStyle,
                                previousTeam: p.previousTeam,
                                categoryId: p.categoryId,
                                basePrice: p.basePrice,
                                registrationStatus: p.registrationStatus,
                                inAuctionPool: p.inAuctionPool,
                                lotOrder: p.lotOrder,
                                matches: p.stats.matches,
                                runs: p.stats.runs,
                                wickets: p.stats.wickets,
                                highestScore: p.stats.highestScore,
                                bestBowling: p.stats.bestBowling,
                                battingAverage: p.stats.battingAverage,
                                strikeRate: p.stats.strikeRate,
                                economy: p.stats.economy,
                              });
                            }}
                            className="text-[#1D4ED8] dark:text-[#E5B84B] hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              deletePlayer(profile, t.id, p)
                                .then(() => notify('ok', `Deleted ${p.fullName}.`))
                                .catch((err) =>
                                  notify('err', err instanceof Error ? err.message : 'Delete failed.')
                                )
                            }
                            className="text-red-600 hover:underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span>
                    Page {pPage} of {totalPages}
                  </span>
                  <div className="space-x-2">
                    <button
                      type="button"
                      disabled={pPage <= 1}
                      onClick={() => setPPage((n) => n - 1)}
                      className="px-2.5 py-1 border rounded disabled:opacity-40 cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={pPage >= totalPages}
                      onClick={() => setPPage((n) => n + 1)}
                      className="px-2.5 py-1 border rounded disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TEAMS */}
        {module === 'teams' && t && (
          <div className="space-y-5">
            <h1 className="text-2xl font-display font-bold">Team Management</h1>
            {isAuctionAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!teamForm.name.trim() || !teamForm.shortCode.trim()) return;
                  setBusy(true);
                  try {
                    await saveTeam(profile, t.id, {
                      ...teamForm,
                      managerUid: teamForm.managerUid || null,
                    });
                    setTeamForm({
                      name: '',
                      shortCode: '',
                      logoUrl: '',
                      ownerName: '',
                      managerName: '',
                      managerUid: '',
                      color: '#1D4ED8',
                      initialPurse: t.rules.defaultTeamPurse,
                      maxSquadSize: t.rules.maxSquadSize,
                    });
                    notify('ok', 'Team registered.');
                  } catch (err) {
                    notify('err', err instanceof Error ? err.message : 'Could not save team.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
              >
                <h2 className="text-sm font-semibold">Add Franchise</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <input
                    required
                    placeholder="Team Name *"
                    value={teamForm.name}
                    onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                    className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    required
                    maxLength={4}
                    placeholder="Code (e.g. LHS) *"
                    value={teamForm.shortCode}
                    onChange={(e) =>
                      setTeamForm({ ...teamForm, shortCode: e.target.value.toUpperCase() })
                    }
                    className="px-3 py-2 font-mono uppercase bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    placeholder="Owner Name"
                    value={teamForm.ownerName}
                    onChange={(e) => setTeamForm({ ...teamForm, ownerName: e.target.value })}
                    className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    placeholder="Manager Name"
                    value={teamForm.managerName}
                    onChange={(e) => setTeamForm({ ...teamForm, managerName: e.target.value })}
                    className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    type="number"
                    min={10}
                    placeholder="Initial Purse"
                    value={teamForm.initialPurse}
                    onChange={(e) =>
                      setTeamForm({ ...teamForm, initialPurse: Number(e.target.value) })
                    }
                    className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    type="number"
                    min={5}
                    placeholder="Max Squad"
                    value={teamForm.maxSquadSize}
                    onChange={(e) =>
                      setTeamForm({ ...teamForm, maxSquadSize: Number(e.target.value) })
                    }
                    className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    type="color"
                    value={teamForm.color}
                    onChange={(e) => setTeamForm({ ...teamForm, color: e.target.value })}
                    className="h-[34px] w-full p-1 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{teamForm.logoUrl ? 'Logo Ready' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const url = await uploadImageAsset('teams', t.id, f);
                          setTeamForm((prev) => ({ ...prev, logoUrl: url }));
                          notify('ok', 'Team logo uploaded.');
                        } catch (err) {
                          notify('err', err instanceof Error ? err.message : 'Upload failed.');
                        }
                      }}
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                >
                  Save Franchise
                </button>
              </form>
            )}

            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {visibleTeams.map((tm) => (
                <div key={tm.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <SafeImage
                      src={tm.logoUrl}
                      alt={tm.name}
                      fallbackText={tm.shortCode}
                      accentColor={tm.color}
                      className="w-9 h-9 rounded-lg"
                    />
                    <div>
                      <p className="text-sm font-semibold">
                        {tm.name} ({tm.shortCode})
                      </p>
                      <p className="text-slate-500">
                        Owner: {tm.ownerName || '—'} · Manager: {tm.managerName || '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 font-mono tabular-nums">
                    <span>
                      Squad {tm.totalPlayers}/{tm.maxSquadSize}
                    </span>
                    <span className="font-semibold text-[#1D4ED8] dark:text-[#E5B84B]">
                      Left {formatCurrency(tm.remainingPurse, currency, unit)}
                    </span>
                    {isAuctionAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          deleteTeam(profile, t.id, tm)
                            .then(() => notify('ok', `Deleted ${tm.name}.`))
                            .catch((err) =>
                              notify('err', err instanceof Error ? err.message : 'Delete failed.')
                            )
                        }
                        className="text-red-600 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CATEGORIES */}
        {module === 'categories' && isSuperAdmin && t && (
          <div className="space-y-5">
            <h1 className="text-2xl font-display font-bold">Player Categories</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!catForm.name.trim()) return;
                await saveCategory(profile, t.id, catForm);
                setCatForm((prev) => ({ ...prev, name: '', sortOrder: data.categories.length + 2 }));
                notify('ok', 'Category saved.');
              }}
              className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs items-end"
            >
              <input
                required
                placeholder="Category Name *"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                placeholder="Default Base"
                value={catForm.defaultBasePrice}
                onChange={(e) => setCatForm({ ...catForm, defaultBasePrice: Number(e.target.value) })}
                className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                placeholder="Min Increment"
                value={catForm.minBidIncrement}
                onChange={(e) => setCatForm({ ...catForm, minBidIncrement: Number(e.target.value) })}
                className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                placeholder="Max Per Team"
                value={catForm.maxPerTeam}
                onChange={(e) => setCatForm({ ...catForm, maxPerTeam: Number(e.target.value) })}
                className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
              >
                Add Category
              </button>
            </form>
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.categories.map((c) => (
                <div key={c.id} className="px-5 py-3 flex items-center justify-between">
                  <div>
                    <strong className="text-sm">{c.name}</strong>
                    <span className="text-slate-500 ml-2 font-mono">
                      Base {formatCurrency(c.defaultBasePrice, currency, unit)} · Inc +{c.minBidIncrement} · Max {c.maxPerTeam}/team
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteCategory(profile, t.id, c.id, c.name)}
                    className="text-red-600 hover:underline cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BID HISTORY */}
        {module === 'bids' && t && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-display font-bold">Bid History</h1>
              <button
                type="button"
                onClick={() => exportBidsCsv(t, data.bids)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Bids CSV
              </button>
            </div>
            <input
              value={bidSearch}
              onChange={(e) => setBidSearch(e.target.value)}
              placeholder="Filter by player or team..."
              className="px-3 py-2 text-xs bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg w-64"
            />
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#081222] text-slate-500">
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-3">Player</th>
                    <th className="py-2.5 px-3">Team</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredBids.slice(0, 100).map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 px-4 font-mono text-slate-500">
                        {new Date(b.placedAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-medium">{b.playerName}</td>
                      <td className="py-2.5 px-3">
                        {b.teamName} ({b.teamShortCode})
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        {formatCurrency(b.amount, currency, unit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PURSE & SQUADS */}
        {module === 'purses' && t && (
          <div className="space-y-4">
            <h1 className="text-2xl font-display font-bold">Team Purse &amp; Squad Ledger</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleTeams.map((tm) => {
                const roster = data.players.filter(
                  (p) => p.auctionStatus === 'sold' && p.soldToTeamId === tm.id
                );
                return (
                  <div
                    key={tm.id}
                    className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-base">{tm.name}</span>
                      <span className="font-mono text-xs text-[#1D4ED8] dark:text-[#E5B84B] font-semibold">
                        {formatCurrency(tm.remainingPurse, currency, unit)} left
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono">
                      Spent {formatCurrency(tm.totalSpent, currency, unit)} /{' '}
                      {formatCurrency(tm.initialPurse, currency, unit)} · {tm.totalPlayers}/
                      {tm.maxSquadSize} players
                    </p>
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {roster.length === 0 ? (
                        <li className="py-2 text-slate-400">No players purchased yet.</li>
                      ) : (
                        roster.map((p) => (
                          <li key={p.id} className="py-1.5 flex justify-between">
                            <span>
                              {p.fullName} · {p.role}
                            </span>
                            <span className="font-mono">
                              {formatCurrency(p.soldPrice ?? 0, currency, unit)}
                            </span>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SPONSORS */}
        {module === 'sponsors' && isAuctionAdmin && t && (
          <div className="space-y-5">
            <h1 className="text-2xl font-display font-bold">Sponsor Management</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!sponsorForm.name.trim()) return;
                await saveSponsor(profile, t.id, sponsorForm);
                setSponsorForm({
                  name: '',
                  tierLabel: 'Partner',
                  bannerUrl: '',
                  websiteUrl: '',
                  active: true,
                  sortOrder: data.sponsors.length + 2,
                });
                notify('ok', 'Sponsor added.');
              }}
              className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
            >
              <input
                required
                placeholder="Sponsor Name *"
                value={sponsorForm.name}
                onChange={(e) => setSponsorForm({ ...sponsorForm, name: e.target.value })}
                className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                placeholder="Tier Label"
                value={sponsorForm.tierLabel}
                onChange={(e) => setSponsorForm({ ...sponsorForm, tierLabel: e.target.value })}
                className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{sponsorForm.bannerUrl ? 'Banner Ready' : 'Upload Banner'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await uploadImageAsset('sponsors', t.id, f);
                    setSponsorForm((prev) => ({ ...prev, bannerUrl: url }));
                  }}
                />
              </label>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
              >
                Add Sponsor
              </button>
            </form>
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.sponsors.map((s) => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between">
                  <span>
                    <strong>{s.name}</strong> · {s.tierLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteSponsor(profile, t.id, s.id, s.name)}
                    className="text-red-600 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* NOTIFICATIONS */}
        {module === 'notifications' && isAuctionAdmin && (
          <div className="space-y-5">
            <h1 className="text-2xl font-display font-bold">Notifications &amp; Announcements</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!notifForm.title.trim() || !notifForm.message.trim()) return;
                await pushNotification(profile, {
                  tournamentId: t?.id ?? null,
                  type: 'announcement',
                  title: notifForm.title.trim(),
                  message: notifForm.message.trim(),
                });
                setNotifForm({ title: '', message: '' });
                notify('ok', 'Announcement broadcast to in-app notification center.');
              }}
              className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
            >
              <input
                required
                placeholder="Announcement Title"
                value={notifForm.title}
                onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })}
                className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <textarea
                required
                rows={2}
                placeholder="Message to publish to live viewers and teams..."
                value={notifForm.message}
                onChange={(e) => setNotifForm({ ...notifForm, message: e.target.value })}
                className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  Browser push notifications require configuring FCM &amp; <code className="font-mono">VITE_FIREBASE_VAPID_KEY</code>.
                </span>
                <button
                  type="submit"
                  className="px-4 py-2 font-semibold text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
                >
                  Publish Notification
                </button>
              </div>
            </form>
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.notifications.map((n) => (
                <div key={n.id} className="px-5 py-3">
                  <p className="font-semibold">{n.title}</p>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                  <p className="text-[10px] font-mono text-slate-400 mt-1">
                    {n.type} · {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* REPORTS & ANALYTICS */}
        {module === 'reports' && t && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <h1 className="text-2xl font-display font-bold">Analytics &amp; Reports</h1>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => exportPlayersCsv(t, data.players, data.teams)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => exportExcelWorkbook(t, data.players, data.teams)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Excel (.xls)
                </button>
                <button
                  type="button"
                  onClick={triggerPrintPdfReport}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Export PDF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl divide-x divide-slate-200 dark:divide-slate-800">
              <div className="p-4">
                <p className="text-xs text-slate-500">Sold / Unsold</p>
                <p className="text-lg font-mono font-bold tabular-nums">
                  {soldPlayers.length} / {unsoldPlayers.length}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-slate-500">Total Spend</p>
                <p className="text-lg font-mono font-bold tabular-nums">
                  {formatCurrency(totalSpent, currency, unit)}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-slate-500">Average Price</p>
                <p className="text-lg font-mono font-bold tabular-nums">
                  {formatCurrency(avgPrice, currency, unit)}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-slate-500">Total Bids Logged</p>
                <p className="text-lg font-mono font-bold tabular-nums">{data.bids.length}</p>
              </div>
            </div>

            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
                Highest Purchases
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#081222] text-slate-500">
                    <th className="py-2.5 px-4">Player</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Team</th>
                    <th className="py-2.5 px-4 text-right">Final Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[...soldPlayers]
                    .sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0))
                    .slice(0, 15)
                    .map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-medium">{p.fullName}</td>
                        <td className="py-2.5 px-3">{p.categoryName}</td>
                        <td className="py-2.5 px-3">
                          {p.soldToTeamId ? teamMap.get(p.soldToTeamId)?.name ?? '—' : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatCurrency(p.soldPrice ?? 0, currency, unit)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ADMINISTRATORS */}
        {module === 'admins' && isSuperAdmin && (
          <div className="space-y-5">
            <h1 className="text-2xl font-display font-bold">Administrator &amp; Role Management</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!roleForm.targetUid.trim()) return;
                await assignUserRole(profile, {
                  targetUid: roleForm.targetUid,
                  email: roleForm.email,
                  displayName: roleForm.displayName,
                  role: roleForm.role,
                  status: roleForm.status,
                  assignedTeamId: roleForm.assignedTeamId || null,
                  assignedTournamentId: t?.id ?? null,
                });
                setRoleForm({
                  targetUid: '',
                  email: '',
                  displayName: '',
                  role: 'auction_admin',
                  status: 'active',
                  assignedTeamId: '',
                });
                notify('ok', 'Role saved to /roles.');
              }}
              className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
            >
              <input
                required
                placeholder="Firebase User UID *"
                value={roleForm.targetUid}
                onChange={(e) => setRoleForm({ ...roleForm, targetUid: e.target.value })}
                className="px-3 py-2 font-mono bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                placeholder="Email"
                value={roleForm.email}
                onChange={(e) => setRoleForm({ ...roleForm, email: e.target.value })}
                className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                placeholder="Display Name"
                value={roleForm.displayName}
                onChange={(e) => setRoleForm({ ...roleForm, displayName: e.target.value })}
                className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                value={roleForm.role}
                onChange={(e) => setRoleForm({ ...roleForm, role: e.target.value as UserRole })}
                className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="super_admin">SUPER ADMIN</option>
                <option value="auction_admin">AUCTION ADMIN</option>
                <option value="team_manager">TEAM MANAGER</option>
                <option value="viewer">VIEWER</option>
              </select>
              <select
                value={roleForm.status}
                onChange={(e) =>
                  setRoleForm({ ...roleForm, status: e.target.value as 'active' | 'suspended' })
                }
                className="px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
              >
                Assign Role
              </button>
            </form>

            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {rolesList.map((r) => (
                <div key={r.uid} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{r.displayName || r.email || r.uid}</p>
                    <p className="font-mono text-[11px] text-slate-500">{r.uid}</p>
                  </div>
                  <span className="font-mono uppercase font-semibold text-[#1D4ED8] dark:text-[#E5B84B]">
                    {r.role} · {r.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AUDIT LOGS */}
        {module === 'audit' && isSuperAdmin && (
          <div className="space-y-4">
            <h1 className="text-2xl font-display font-bold">Audit Logs</h1>
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-[#081222] text-slate-500">
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-4">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">{log.actorEmail}</td>
                      <td className="py-2.5 px-3 font-mono">{log.action}</td>
                      <td className="py-2.5 px-4">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {module === 'settings' && isSuperAdmin && (
          <div className="space-y-4">
            <h1 className="text-2xl font-display font-bold">Application Settings</h1>
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-xs max-w-xl">
              <label className="block space-y-1">
                <span>Default Public Active Tournament</span>
                <select
                  value={data.appSettings?.activeTournamentId ?? ''}
                  onChange={(e) =>
                    updateAppSettings(profile, {
                      activeTournamentId: e.target.value || null,
                    }).then(() => notify('ok', 'Default active tournament updated.'))
                  }
                  className="w-full px-3 py-2 bg-white dark:bg-[#081222] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Auto-detect live tournament</option>
                  {data.tournaments.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.season})
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-slate-500 leading-relaxed">
                Active Firebase Project: <code className="font-mono">gen-lang-client-0037135202</code> ·
                Cloud Firestore (<code className="font-mono">asia-southeast1</code>). Security rules
                are deployed via <code className="font-mono">firestore.rules</code>.
              </p>
            </div>
          </div>
        )}

        {/* BACKUP */}
        {module === 'backup' && isSuperAdmin && t && (
          <div className="space-y-4">
            <h1 className="text-2xl font-display font-bold">Backup &amp; Recovery</h1>
            <div className="bg-white dark:bg-[#0F1D33] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-sm max-w-2xl">
              <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                Download a complete, timestamped JSON snapshot of <strong>{t.name}</strong>{' '}
                (tournament rules, categories, teams, players, bids, history, sponsors, and
                broadcast config). Existing production records are never deleted automatically.
              </p>
              <button
                type="button"
                onClick={async () => {
                  const snapshot = await fetchTournamentBackup(t.id);
                  exportJsonBackup(`rcl-backup-${t.id}-${Date.now()}.json`, snapshot);
                  notify('ok', 'JSON backup downloaded.');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Tournament JSON Backup
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
