import React, { useEffect, useMemo, useRef } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Compass,
  CreditCard,
  Crown,
  Flame,
  Globe,
  Layers,
  MessageSquare,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  Trophy,
  Tv,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type {
  DifficultyTier,
  MissionAct,
  MissionDefinition,
} from '../types/game';

export interface CampaignModalProps {
  missions: MissionDefinition[];
  currentMissionId: string;
  completedMissionIds: string[];
  onSelectMission: (missionId: string) => void;
  onClose: () => void;
}

type IconComponent = React.ComponentType<{ className?: string }>;

interface ReadinessRank {
  id: 'L3' | 'L4' | 'L5' | 'L6' | 'L7';
  shortCode: string;
  label: string;
  minCompleted: number;
  nextThreshold: number | null;
  tagline: string;
  badgeClasses: string;
  gradientText: string;
  barClasses: string;
  dotClasses: string;
}

interface CompanyTheme {
  label: string;
  icon: IconComponent;
  borderGradient: string;
  hoverBorderGradient: string;
  badgeClasses: string;
  glowShadow: string;
  accentText: string;
}

interface TierStyle {
  pillClasses: string;
  dotClass: string;
}

interface ActMeta {
  act: MissionAct;
  roman: string;
  shortLabel: string;
  title: string;
  progressionBadge: string;
  levelRange: string;
  description: string;
  icon: IconComponent;
  accentPillClasses: string;
  headerAccentText: string;
  dividerGradient: string;
}

const READINESS_RANKS: readonly ReadinessRank[] = [
  {
    id: 'L3',
    shortCode: 'L3',
    label: 'L3 Junior',
    minCompleted: 0,
    nextThreshold: 3,
    tagline: 'Core HTTP request lifecycles, CDN offload & caching basics',
    badgeClasses: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
    gradientText: 'from-sky-300 to-cyan-200',
    barClasses: 'from-sky-500 to-cyan-400',
    dotClasses: 'bg-sky-400',
  },
  {
    id: 'L4',
    shortCode: 'L4',
    label: 'L4 Mid',
    minCompleted: 3,
    nextThreshold: 6,
    tagline: 'Stateless horizontal scaling, queues & read-replica topologies',
    badgeClasses: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40',
    gradientText: 'from-cyan-300 to-teal-200',
    barClasses: 'from-cyan-400 to-teal-400',
    dotClasses: 'bg-cyan-400',
  },
  {
    id: 'L5',
    shortCode: 'L5',
    label: 'L5 Senior',
    minCompleted: 6,
    nextThreshold: 10,
    tagline: 'Partitioning, write sharding, rate limiting & fault isolation',
    badgeClasses: 'bg-violet-500/15 text-violet-300 border-violet-400/40',
    gradientText: 'from-violet-300 to-indigo-200',
    barClasses: 'from-indigo-500 to-violet-400',
    dotClasses: 'bg-violet-400',
  },
  {
    id: 'L6',
    shortCode: 'L6',
    label: 'L6 Staff',
    minCompleted: 10,
    nextThreshold: 13,
    tagline: 'Planet-scale Big Tech architectures & strict SLA trade-offs',
    badgeClasses: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
    gradientText: 'from-amber-300 via-orange-200 to-yellow-200',
    barClasses: 'from-amber-400 via-orange-400 to-rose-400',
    dotClasses: 'bg-amber-400',
  },
  {
    id: 'L7',
    shortCode: 'L7',
    label: 'L7 Principal',
    minCompleted: 13,
    nextThreshold: null,
    tagline: 'Mastered FAANG-scale distributed systems & live chaos engineering',
    badgeClasses: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/45',
    gradientText: 'from-emerald-300 via-cyan-200 to-amber-200',
    barClasses: 'from-emerald-400 via-cyan-400 to-amber-300',
    dotClasses: 'bg-emerald-400',
  },
];

const TIER_STYLES: Record<DifficultyTier, TierStyle> = {
  Beginner: {
    pillClasses: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    dotClass: 'bg-emerald-400',
  },
  'Mid-Level': {
    pillClasses: 'bg-sky-500/12 text-sky-300 border-sky-500/30',
    dotClass: 'bg-sky-400',
  },
  Senior: {
    pillClasses: 'bg-violet-500/12 text-violet-300 border-violet-500/35',
    dotClass: 'bg-violet-400',
  },
  Staff: {
    pillClasses: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    dotClass: 'bg-amber-400',
  },
};

const ACT_METADATA: readonly ActMeta[] = [
  {
    act: 'foundations',
    roman: 'ACT I',
    shortLabel: 'Act I · Foundations',
    title: 'Foundations',
    progressionBadge: 'Beginner -> Mid-Level',
    levelRange: 'Levels 01–05',
    description:
      'Master the building blocks of production web systems: stateless scaling, edge caching, CDN offload, and asynchronous decoupling.',
    icon: Layers,
    accentPillClasses: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    headerAccentText: 'text-cyan-300',
    dividerGradient: 'from-cyan-500/50 via-sky-500/20 to-transparent',
  },
  {
    act: 'scale',
    roman: 'ACT II',
    shortLabel: 'Act II · Scale',
    title: 'Data-Intensive Scale',
    progressionBadge: 'Mid -> Senior',
    levelRange: 'Levels 06–09',
    description:
      'Conquer DDIA core bottlenecks: read replicas, horizontal database sharding, heavy freight chunking, and DDoS rate-limit defense.',
    icon: ShieldCheck,
    accentPillClasses: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
    headerAccentText: 'text-violet-300',
    dividerGradient: 'from-violet-500/50 via-indigo-500/20 to-transparent',
  },
  {
    act: 'staff-boss',
    roman: 'ACT III',
    shortLabel: 'Act III · Big Tech Bosses',
    title: 'Staff-Level Big Tech Bosses',
    progressionBadge: 'Staff / FAANG Interview',
    levelRange: 'YouTube · Meta · WhatsApp · Stripe · Netflix',
    description:
      'Flagship system design interview gauntlets under live chaos events. Balance tail latency, consistency guarantees, and global scale.',
    icon: Crown,
    accentPillClasses: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
    headerAccentText: 'text-amber-300',
    dividerGradient: 'from-amber-400/60 via-fuchsia-500/30 to-transparent',
  },
  {
    act: 'sandbox',
    roman: 'ACT IV',
    shortLabel: 'Act IV · Sandbox',
    title: 'Architect Sandbox',
    progressionBadge: 'Free-Build Simulation Studio',
    levelRange: 'Unlimited Lab',
    description:
      'Design custom topologies from scratch, tune live traffic mixes, inject chaos faults on demand, and compare multi-cloud architectures.',
    icon: Wrench,
    accentPillClasses: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    headerAccentText: 'text-emerald-300',
    dividerGradient: 'from-emerald-500/50 via-teal-500/20 to-transparent',
  },
];

const DEFAULT_BOSS_THEME: CompanyTheme = {
  label: 'Big Tech',
  icon: Flame,
  borderGradient: 'from-amber-400/60 via-orange-500/45 to-fuchsia-500/50',
  hoverBorderGradient: 'group-hover:from-amber-300 group-hover:via-orange-400 group-hover:to-fuchsia-400',
  badgeClasses: 'bg-amber-500/15 text-amber-200 border-amber-400/45',
  glowShadow: 'hover:shadow-[0_0_28px_-6px_rgba(251,191,36,0.38)]',
  accentText: 'text-amber-300',
};

function getCompanyTheme(companyTag?: string): CompanyTheme {
  const key = (companyTag ?? '').trim().toLowerCase();
  if (key.includes('youtube')) {
    return {
      label: companyTag ?? 'YouTube',
      icon: Play,
      borderGradient: 'from-red-500/75 via-rose-500/50 to-orange-400/45',
      hoverBorderGradient: 'group-hover:from-red-400 group-hover:via-rose-400 group-hover:to-orange-300',
      badgeClasses: 'bg-red-500/15 text-red-200 border-red-400/45',
      glowShadow: 'hover:shadow-[0_0_28px_-6px_rgba(239,68,68,0.42)]',
      accentText: 'text-red-300',
    };
  }
  if (key.includes('meta')) {
    return {
      label: companyTag ?? 'Meta',
      icon: Globe,
      borderGradient: 'from-blue-500/75 via-indigo-500/55 to-cyan-400/45',
      hoverBorderGradient: 'group-hover:from-blue-400 group-hover:via-indigo-400 group-hover:to-cyan-300',
      badgeClasses: 'bg-blue-500/15 text-blue-200 border-blue-400/45',
      glowShadow: 'hover:shadow-[0_0_28px_-6px_rgba(59,130,246,0.42)]',
      accentText: 'text-blue-300',
    };
  }
  if (key.includes('whatsapp')) {
    return {
      label: companyTag ?? 'WhatsApp',
      icon: MessageSquare,
      borderGradient: 'from-emerald-500/75 via-green-400/50 to-teal-400/45',
      hoverBorderGradient: 'group-hover:from-emerald-400 group-hover:via-green-300 group-hover:to-teal-300',
      badgeClasses: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/45',
      glowShadow: 'hover:shadow-[0_0_28px_-6px_rgba(16,185,129,0.42)]',
      accentText: 'text-emerald-300',
    };
  }
  if (key.includes('stripe')) {
    return {
      label: companyTag ?? 'Stripe',
      icon: CreditCard,
      borderGradient: 'from-violet-500/80 via-purple-500/55 to-indigo-400/50',
      hoverBorderGradient: 'group-hover:from-violet-400 group-hover:via-purple-400 group-hover:to-indigo-300',
      badgeClasses: 'bg-violet-500/15 text-violet-200 border-violet-400/45',
      glowShadow: 'hover:shadow-[0_0_28px_-6px_rgba(139,92,246,0.45)]',
      accentText: 'text-violet-300',
    };
  }
  if (key.includes('netflix')) {
    return {
      label: companyTag ?? 'Netflix',
      icon: Tv,
      borderGradient: 'from-rose-600/80 via-red-500/55 to-amber-500/45',
      hoverBorderGradient: 'group-hover:from-rose-500 group-hover:via-red-400 group-hover:to-amber-400',
      badgeClasses: 'bg-rose-500/15 text-rose-200 border-rose-400/45',
      glowShadow: 'hover:shadow-[0_0_28px_-6px_rgba(225,29,72,0.42)]',
      accentText: 'text-rose-300',
    };
  }
  return {
    ...DEFAULT_BOSS_THEME,
    label: companyTag ?? DEFAULT_BOSS_THEME.label,
  };
}

function computeReadinessRank(completedCount: number): {
  rank: ReadinessRank;
  rankIndex: number;
  nextRank: ReadinessRank | null;
  progressPct: number;
  remainingForNext: number;
} {
  let rankIndex = 0;
  for (let i = 0; i < READINESS_RANKS.length; i += 1) {
    if (completedCount >= READINESS_RANKS[i].minCompleted) {
      rankIndex = i;
    }
  }
  const rank = READINESS_RANKS[rankIndex];
  const nextRank =
    rankIndex < READINESS_RANKS.length - 1 ? READINESS_RANKS[rankIndex + 1] : null;

  const maxThreshold = READINESS_RANKS[READINESS_RANKS.length - 1].minCompleted;
  const progressPct = Math.min(100, Math.round((completedCount / maxThreshold) * 100));
  const remainingForNext =
    nextRank !== null ? Math.max(0, nextRank.minCompleted - completedCount) : 0;

  return {
    rank,
    rankIndex,
    nextRank,
    progressPct,
    remainingForNext,
  };
}

interface MissionCardProps {
  mission: MissionDefinition;
  isActive: boolean;
  isCompleted: boolean;
  isBoss: boolean;
  onSelect: (missionId: string) => void;
}

const MissionCard: React.FC<MissionCardProps> = ({
  mission,
  isActive,
  isCompleted,
  isBoss,
  onSelect,
}) => {
  const tierStyle = TIER_STYLES[mission.tier];
  const bossTheme = isBoss ? getCompanyTheme(mission.companyTag) : null;
  const BossCompanyIcon = bossTheme?.icon;
  const hasAutoChaos = Boolean(mission.autoChaos && mission.autoChaos.types.length > 0);

  if (isBoss && bossTheme && BossCompanyIcon) {
    return (
      <div
        className={`group relative rounded-2xl p-[1.25px] bg-gradient-to-br transition-all duration-200 ${
          isActive
            ? 'from-cyan-300 via-sky-400 to-amber-300 shadow-[0_0_28px_-4px_rgba(34,211,238,0.45)] animate-pulse-glow'
            : `${bossTheme.borderGradient} ${bossTheme.hoverBorderGradient} ${bossTheme.glowShadow}`
        }`}
      >
        <button
          type="button"
          onClick={() => onSelect(mission.id)}
          className="w-full h-full text-left rounded-[15px] bg-[#080d1b]/95 hover:bg-[#0c1326]/95 p-4 flex flex-col justify-between gap-3.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
        >
          {/* Top row: Code + Company Badge + Status */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono-tech text-[11px] font-semibold tracking-wider px-2 py-0.5 rounded-md bg-slate-900/90 text-slate-300 border border-slate-700/80">
                  {mission.code}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${bossTheme.badgeClasses}`}
                >
                  <BossCompanyIcon className="w-3 h-3 shrink-0" />
                  <span>{bossTheme.label}</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isActive && (
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/50">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-pulse" />
                    Active
                  </span>
                )}
                {isCompleted ? (
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
                    title="Mission Cleared"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Cleared</span>
                  </span>
                ) : (
                  <Circle className="w-4 h-4 text-slate-600 group-hover:text-slate-400 transition-colors" />
                )}
              </div>
            </div>

            {/* Title & Subtitle */}
            <div>
              <h4 className="font-display text-base font-bold text-white group-hover:text-cyan-100 transition-colors leading-snug">
                {mission.title}
              </h4>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed line-clamp-2">
                {mission.subtitle}
              </p>
            </div>

            {/* Tier + Concept + Chaos Chips */}
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span
                className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${tierStyle.pillClasses}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${tierStyle.dotClass}`} />
                {mission.tier}
              </span>
              <span className="text-[11px] text-slate-300/90 bg-slate-800/75 border border-slate-700/60 px-2 py-0.5 rounded-md truncate max-w-[190px]">
                {mission.conceptTitle}
              </span>
              {hasAutoChaos && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/35">
                  <Zap className="w-2.5 h-2.5 shrink-0" />
                  Live Chaos
                </span>
              )}
            </div>
          </div>

          {/* Footer: DDIA tag + launch cue */}
          <div className="pt-2.5 border-t border-slate-800/90 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-mono-tech text-slate-400">
              <BookOpen className={`w-3.5 h-3.5 shrink-0 ${bossTheme.accentText}`} />
              <span className="truncate" title={mission.ddiaReference}>
                {mission.ddiaReference}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 group-hover:text-cyan-300 shrink-0 transition-colors">
              <span>{isActive ? 'Resume' : isCompleted ? 'Replay' : 'Challenge'}</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </span>
          </div>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(mission.id)}
      className={`group relative w-full text-left rounded-xl p-4 flex flex-col justify-between gap-3 border backdrop-blur-md transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer ${
        isActive
          ? 'bg-cyan-950/35 border-cyan-400/70 shadow-[0_0_24px_-6px_rgba(34,211,238,0.45)] animate-pulse-glow'
          : isCompleted
            ? 'bg-slate-900/70 hover:bg-slate-900/95 border-emerald-500/30 hover:border-emerald-400/60 hover:shadow-[0_0_20px_-8px_rgba(16,185,129,0.3)]'
            : 'bg-slate-900/55 hover:bg-slate-900/90 border-slate-800/90 hover:border-cyan-500/45 hover:shadow-[0_0_22px_-8px_rgba(56,189,248,0.28)]'
      }`}
    >
      {/* Top section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono-tech text-[11px] font-semibold tracking-wider px-2 py-0.5 rounded-md bg-slate-950/80 text-slate-300 border border-slate-700/80">
              {mission.code}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${tierStyle.pillClasses}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${tierStyle.dotClass}`} />
              {mission.tier}
            </span>
            {mission.companyTag && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/35">
                {mission.companyTag}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isActive && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/50">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-pulse" />
                Active
              </span>
            )}
            {isCompleted ? (
              <CheckCircle2
                className="w-4 h-4 text-emerald-400 shrink-0"
                aria-label="Completed"
              />
            ) : (
              <Circle
                className="w-4 h-4 text-slate-600 group-hover:text-cyan-400/70 shrink-0 transition-colors"
                aria-label="Open"
              />
            )}
          </div>
        </div>

        <div>
          <h4 className="font-display text-[15px] font-semibold text-slate-100 group-hover:text-white transition-colors leading-snug">
            {mission.title}
          </h4>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed line-clamp-2">
            {mission.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-slate-300/90 bg-slate-800/70 border border-slate-700/60 px-2 py-0.5 rounded-md truncate max-w-[205px]">
            {mission.conceptTitle}
          </span>
          {hasAutoChaos && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-rose-500/12 text-rose-300 border border-rose-500/30">
              <Zap className="w-2.5 h-2.5 shrink-0" />
              Chaos
            </span>
          )}
        </div>
      </div>

      {/* Footer: DDIA reference + launch arrow */}
      <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-mono-tech text-slate-400">
          <BookOpen className="w-3.5 h-3.5 shrink-0 text-cyan-400/80" />
          <span className="truncate" title={mission.ddiaReference}>
            {mission.ddiaReference}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 group-hover:text-cyan-300 shrink-0 transition-colors">
          <span>{isActive ? 'Current' : isCompleted ? 'Replay' : 'Play'}</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
        </span>
      </div>
    </button>
  );
};

interface SandboxCardProps {
  mission: MissionDefinition;
  isActive: boolean;
  isCompleted: boolean;
  onSelect: (missionId: string) => void;
}

const SandboxCard: React.FC<SandboxCardProps> = ({
  mission,
  isActive,
  isCompleted,
  onSelect,
}) => {
  const tierStyle = TIER_STYLES[mission.tier];

  return (
    <div
      className={`group rounded-2xl p-[1.25px] bg-gradient-to-r transition-all duration-200 ${
        isActive
          ? 'from-cyan-400 via-emerald-400 to-teal-300 shadow-[0_0_28px_-4px_rgba(34,211,238,0.45)] animate-pulse-glow'
          : 'from-emerald-500/50 via-cyan-500/40 to-indigo-500/40 hover:from-emerald-400/80 hover:via-cyan-400/75 hover:to-indigo-400/75'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(mission.id)}
        className="w-full text-left rounded-[15px] bg-[#070d1b]/95 hover:bg-[#0b1326]/95 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
      >
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono-tech text-[11px] font-semibold tracking-wider px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
              {mission.code}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${tierStyle.pillClasses}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${tierStyle.dotClass}`} />
              {mission.tier}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tech text-slate-300 bg-slate-900/90 border border-slate-700/70 px-2.5 py-0.5 rounded-full">
              <BookOpen className="w-3 h-3 text-emerald-400" />
              {mission.ddiaReference}
            </span>
            {isActive && (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/50">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-pulse" />
                Active Studio
              </span>
            )}
            {isCompleted && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Visited
              </span>
            )}
          </div>

          <div>
            <h4 className="font-display text-lg font-bold text-white group-hover:text-emerald-200 transition-colors">
              {mission.title}
            </h4>
            <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
              {mission.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center gap-3 shrink-0">
          <div className="flex flex-wrap gap-1.5 max-w-xs">
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-slate-900/80 text-slate-300 border border-slate-800">
              <Radio className="w-3 h-3 text-cyan-400" />
              Custom Traffic Mix
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-slate-900/80 text-slate-300 border border-slate-800">
              <Sparkles className="w-3 h-3 text-emerald-400" />
              {mission.unlockedKinds.length} Node Types
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-slate-900/80 text-slate-300 border border-slate-800">
              <Zap className="w-3 h-3 text-amber-400" />
              Chaos Injector
            </span>
          </div>

          <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 group-hover:bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 font-display text-xs font-semibold tracking-wide transition-colors shrink-0">
            <span>{isActive ? 'Return to Studio' : 'Launch Sandbox'}</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </div>
      </button>
    </div>
  );
};

export const CampaignModal: React.FC<CampaignModalProps> = ({
  missions,
  currentMissionId,
  completedMissionIds,
  onSelectMission,
  onClose,
}) => {
  const sectionRefs = useRef<Record<MissionAct, HTMLElement | null>>({
    foundations: null,
    scale: null,
    'staff-boss': null,
    sandbox: null,
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const completedSet = useMemo(
    () => new Set<string>(completedMissionIds),
    [completedMissionIds],
  );

  const groupedMissions = useMemo<Record<MissionAct, MissionDefinition[]>>(() => {
    const groups: Record<MissionAct, MissionDefinition[]> = {
      foundations: [],
      scale: [],
      'staff-boss': [],
      sandbox: [],
    };
    const sorted = [...missions].sort((a, b) => a.order - b.order);
    for (const mission of sorted) {
      groups[mission.act].push(mission);
    }
    return groups;
  }, [missions]);

  const readiness = useMemo(
    () => computeReadinessRank(completedMissionIds.length),
    [completedMissionIds.length],
  );

  const campaignTotalCount = useMemo(
    () => missions.filter((m) => m.act !== 'sandbox').length || missions.length,
    [missions],
  );

  const handleSelectMission = (missionId: string): void => {
    onSelectMission(missionId);
    onClose();
  };

  const scrollToAct = (act: MissionAct): void => {
    const element = sectionRefs.current[act];
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 lg:p-6 bg-[#02050c]/82 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-modal-title"
      onClick={onClose}
    >
      {/* Full-screen dark glass modal frame */}
      <div
        className="relative w-full max-w-7xl h-[94vh] rounded-2xl border border-slate-700/60 bg-[#060b17]/92 shadow-[0_24px_90px_-16px_rgba(0,0,0,0.9),0_0_60px_-20px_rgba(34,211,238,0.2)] flex flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Subtle top ambient light */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.12),rgba(99,102,241,0.06)_45%,transparent_75%)]"
          aria-hidden="true"
        />

        {/* Sticky Glass Header */}
        <header className="relative z-10 shrink-0 border-b border-slate-800/90 bg-[#070d1c]/90 backdrop-blur-xl px-5 sm:px-7 py-4 sm:py-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            {/* Brand & Curriculum Title */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech font-semibold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/35">
                    <Compass className="w-3 h-3" />
                    STRATA Campaign Roadmap
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300/90 border border-emerald-500/25">
                    Open Curriculum · Jump Anywhere
                  </span>
                </div>
                <h2
                  id="campaign-modal-title"
                  className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white"
                >
                  Beginner to Staff System Design Mastery
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Zero locked levels. Pick any foundation drill, DDIA scaling scenario, or Big Tech Staff interview boss.
                </p>
              </div>

              {/* Mobile close button */}
              <button
                type="button"
                onClick={onClose}
                className="xl:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700/80 transition-colors cursor-pointer shrink-0"
                aria-label="Close campaign roadmap"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Interview Readiness Rank Panel + Desktop Close */}
            <div className="flex items-center gap-3">
              <div className="flex-1 xl:flex-none min-w-0 sm:min-w-[380px] rounded-xl border border-slate-700/70 bg-slate-950/75 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${readiness.rank.badgeClasses}`}
                    >
                      <Trophy className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-tech uppercase tracking-wider text-slate-400">
                        Interview Readiness Rank
                      </div>
                      <div
                        className={`font-display text-base sm:text-lg font-bold bg-gradient-to-r bg-clip-text text-transparent ${readiness.rank.gradientText}`}
                      >
                        {readiness.rank.label}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono-tech text-sm font-bold text-slate-100 tabular-nums">
                      {completedMissionIds.length}
                      <span className="text-slate-500 font-normal">
                        /{campaignTotalCount}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono-tech text-slate-400">
                      {readiness.nextRank
                        ? `${readiness.remainingForNext} to ${readiness.nextRank.shortCode}`
                        : 'Max Rank'}
                    </div>
                  </div>
                </div>

                {/* Progress bar + L3 -> L7 ladder */}
                <div className="mt-2.5 space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ${readiness.rank.barClasses}`}
                      style={{ width: `${Math.max(6, readiness.progressPct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono-tech">
                    {READINESS_RANKS.map((step, idx) => {
                      const reached = idx <= readiness.rankIndex;
                      const current = idx === readiness.rankIndex;
                      return (
                        <span
                          key={step.id}
                          className={`inline-flex items-center gap-1 transition-colors ${
                            current
                              ? 'text-white font-semibold'
                              : reached
                                ? 'text-slate-300'
                                : 'text-slate-600'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              reached ? step.dotClasses : 'bg-slate-700'
                            }`}
                          />
                          {step.shortCode}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Desktop close button */}
              <button
                type="button"
                onClick={onClose}
                className="hidden xl:inline-flex flex-col items-center justify-center w-11 h-11 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700/80 transition-colors cursor-pointer shrink-0"
                aria-label="Close campaign roadmap"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
                <span className="text-[9px] font-mono-tech text-slate-500 mt-0.5">ESC</span>
              </button>
            </div>
          </div>

          {/* Quick-Jump Act Navigation Bar */}
          <nav
            aria-label="Campaign acts"
            className="mt-3.5 pt-3 border-t border-slate-800/70 flex items-center gap-2 overflow-x-auto pb-0.5"
          >
            {ACT_METADATA.map((meta) => {
              const actMissions = groupedMissions[meta.act];
              const actCompletedCount = actMissions.filter((m) =>
                completedSet.has(m.id),
              ).length;
              const hasActiveInAct = actMissions.some(
                (m) => m.id === currentMissionId,
              );
              const Icon = meta.icon;

              return (
                <button
                  key={meta.act}
                  type="button"
                  onClick={() => scrollToAct(meta.act)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                    hasActiveInAct
                      ? 'bg-cyan-500/12 text-cyan-200 border-cyan-400/40'
                      : 'bg-slate-900/70 hover:bg-slate-800/90 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${meta.headerAccentText}`} />
                  <span>{meta.shortLabel}</span>
                  <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-slate-950/80 text-slate-400 tabular-nums">
                    {meta.act === 'sandbox'
                      ? 'Lab'
                      : `${actCompletedCount}/${actMissions.length}`}
                  </span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Scrollable Roadmap Sections */}
        <div className="relative z-10 flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-9">
          {ACT_METADATA.map((meta) => {
            const actMissions = groupedMissions[meta.act];
            if (actMissions.length === 0) {
              return null;
            }
            const actCompletedCount = actMissions.filter((m) =>
              completedSet.has(m.id),
            ).length;
            const Icon = meta.icon;
            const isBossAct = meta.act === 'staff-boss';
            const isScaleAct = meta.act === 'scale';
            const isSandboxAct = meta.act === 'sandbox';

            return (
              <section
                key={meta.act}
                ref={(el) => {
                  sectionRefs.current[meta.act] = el;
                }}
                aria-labelledby={`act-heading-${meta.act}`}
                className={
                  isBossAct
                    ? 'relative rounded-2xl border border-amber-500/25 bg-[radial-gradient(ellipse_at_top_right,rgba(251,191,36,0.08),rgba(139,92,246,0.06)_45%,rgba(8,13,27,0.65)_85%)] p-5 sm:p-6'
                    : 'space-y-4'
                }
              >
                {/* Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 mb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full border ${meta.accentPillClasses}`}
                      >
                        <Icon className="w-3 h-3" />
                        {meta.roman}
                      </span>
                      <span className="font-mono-tech text-[11px] text-slate-300 bg-slate-900/80 border border-slate-800 px-2 py-0.5 rounded-md">
                        {meta.progressionBadge}
                      </span>
                      <span className="font-mono-tech text-[11px] text-slate-500">
                        {meta.levelRange}
                      </span>
                    </div>
                    <h3
                      id={`act-heading-${meta.act}`}
                      className="font-display text-lg sm:text-xl font-bold text-white tracking-tight"
                    >
                      {meta.title}
                    </h3>
                    <p className="text-xs text-slate-400 max-w-3xl">
                      {meta.description}
                    </p>
                  </div>

                  {!isSandboxAct && (
                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-end">
                      <span className="font-mono-tech text-xs text-slate-400 tabular-nums">
                        <span className="text-slate-100 font-semibold">
                          {actCompletedCount}
                        </span>
                        /{actMissions.length} cleared
                      </span>
                      {actCompletedCount === actMissions.length &&
                        actMissions.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                            <CheckCircle2 className="w-3 h-3" />
                            Act Cleared
                          </span>
                        )}
                    </div>
                  )}
                </div>

                {/* Subtle gradient accent rule */}
                <div
                  className={`h-px w-full mb-4 bg-gradient-to-r ${meta.dividerGradient}`}
                  aria-hidden="true"
                />

                {/* Mission Cards Grid */}
                {isSandboxAct ? (
                  <div className="grid grid-cols-1 gap-4">
                    {actMissions.map((mission) => (
                      <SandboxCard
                        key={mission.id}
                        mission={mission}
                        isActive={mission.id === currentMissionId}
                        isCompleted={completedSet.has(mission.id)}
                        onSelect={handleSelectMission}
                      />
                    ))}
                  </div>
                ) : (
                  <div
                    className={
                      isScaleAct
                        ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4'
                        : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
                    }
                  >
                    {actMissions.map((mission) => (
                      <MissionCard
                        key={mission.id}
                        mission={mission}
                        isActive={mission.id === currentMissionId}
                        isCompleted={completedSet.has(mission.id)}
                        isBoss={isBossAct}
                        onSelect={handleSelectMission}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Footer Legend */}
        <footer className="relative z-10 shrink-0 border-t border-slate-800/90 bg-[#050914]/95 px-5 sm:px-7 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Cleared Mission
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              Current Active Level
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-cyan-400/80" />
              DDIA Chapter Alignment
            </span>
          </div>
          <span className="font-mono-tech text-[10px] text-slate-500">
            {readiness.rank.tagline}
          </span>
        </footer>
      </div>
    </div>
  );
};

export default CampaignModal;
