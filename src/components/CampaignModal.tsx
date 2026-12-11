import React, { useEffect, useMemo, useRef, useState } from 'react';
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
type ActFilter = 'all' | MissionAct;

interface ReadinessRank {
  id: 'L3' | 'L4' | 'L5' | 'L6' | 'L7';
  shortCode: string;
  label: string;
  minCompleted: number;
  nextThreshold: number | null;
  tagline: string;
}

interface CompanyTheme {
  label: string;
  icon: IconComponent;
  stripeHex: string;
}

interface TierStyle {
  textColor: string;
  dotColor: string;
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
  accentHex: string;
}

const READINESS_RANKS: readonly ReadinessRank[] = [
  {
    id: 'L3',
    shortCode: 'L3',
    label: 'L3 Junior',
    minCompleted: 0,
    nextThreshold: 3,
    tagline: 'Core HTTP request lifecycles, CDN offload & caching basics',
  },
  {
    id: 'L4',
    shortCode: 'L4',
    label: 'L4 Mid',
    minCompleted: 3,
    nextThreshold: 6,
    tagline: 'Stateless horizontal scaling, queues & read-replica topologies',
  },
  {
    id: 'L5',
    shortCode: 'L5',
    label: 'L5 Senior',
    minCompleted: 6,
    nextThreshold: 10,
    tagline: 'Partitioning, write sharding, rate limiting & fault isolation',
  },
  {
    id: 'L6',
    shortCode: 'L6',
    label: 'L6 Staff',
    minCompleted: 10,
    nextThreshold: 13,
    tagline: 'Planet-scale Big Tech architectures & strict SLA trade-offs',
  },
  {
    id: 'L7',
    shortCode: 'L7',
    label: 'L7 Principal',
    minCompleted: 13,
    nextThreshold: null,
    tagline: 'Mastered FAANG-scale distributed systems & live chaos engineering',
  },
];

const TIER_STYLES: Record<DifficultyTier, TierStyle> = {
  Beginner: {
    textColor: 'text-[#22E584]',
    dotColor: 'bg-[#22E584]',
  },
  'Mid-Level': {
    textColor: 'text-[#00E5FF]',
    dotColor: 'bg-[#00E5FF]',
  },
  Senior: {
    textColor: 'text-[#FF6B1A]',
    dotColor: 'bg-[#FF6B1A]',
  },
  Staff: {
    textColor: 'text-[#FFD000]',
    dotColor: 'bg-[#FFD000]',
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
    accentHex: '#00E5FF',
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
    accentHex: '#FF6B1A',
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
    accentHex: '#FF2E4C',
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
    accentHex: '#22E584',
  },
];

const DEFAULT_BOSS_THEME: CompanyTheme = {
  label: 'Big Tech',
  icon: Flame,
  stripeHex: '#D8FF00',
};

function getCompanyTheme(companyTag?: string): CompanyTheme {
  const key = (companyTag ?? '').trim().toLowerCase();
  if (key.includes('youtube')) {
    return {
      label: companyTag ?? 'YouTube',
      icon: Play,
      stripeHex: '#FF2E4C',
    };
  }
  if (key.includes('meta')) {
    return {
      label: companyTag ?? 'Meta',
      icon: Globe,
      stripeHex: '#00E5FF',
    };
  }
  if (key.includes('whatsapp')) {
    return {
      label: companyTag ?? 'WhatsApp',
      icon: MessageSquare,
      stripeHex: '#22E584',
    };
  }
  if (key.includes('stripe')) {
    return {
      label: companyTag ?? 'Stripe',
      icon: CreditCard,
      stripeHex: '#D8FF00',
    };
  }
  if (key.includes('netflix')) {
    return {
      label: companyTag ?? 'Netflix',
      icon: Tv,
      stripeHex: '#FF6B1A',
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
      <button
        type="button"
        onClick={() => onSelect(mission.id)}
        className={`group relative w-full h-full text-left rounded-[2px] overflow-hidden border flex flex-col justify-between transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8FF00] cursor-pointer ${
          isActive
            ? 'bg-[#181B22] border-[#D8FF00]'
            : 'bg-[#181B22] border-[#282D3A] hover:border-[#F4F6F9]'
        }`}
      >
        {/* Sharp 2px company signal top bar */}
        <div
          className="h-[2px] w-full shrink-0"
          style={{ backgroundColor: bossTheme.stripeHex }}
          aria-hidden="true"
        />

        <div className="p-5 flex-1 flex flex-col justify-between gap-4 w-full">
          {/* Top row: Code + Company Tag + Status */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono-tech text-[11px] font-semibold tracking-[0.08em] px-2 py-0.5 rounded-[2px] bg-[#111318] text-[#F4F6F9] border border-[#282D3A]">
                  {mission.code}
                </span>
                <span
                  className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded-[2px] bg-[#111318] border"
                  style={{
                    borderColor: bossTheme.stripeHex,
                    color: bossTheme.stripeHex,
                  }}
                >
                  <BossCompanyIcon className="w-3 h-3 shrink-0" />
                  <span>{bossTheme.label}</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isActive && (
                  <span className="inline-flex items-center text-[10px] font-mono-tech font-bold uppercase tracking-[0.12em] px-2 py-0.5 rounded-[2px] bg-[#D8FF00] text-[#090A0D]">
                    ACTIVE
                  </span>
                )}
                {isCompleted ? (
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-mono-tech font-semibold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[2px] bg-[#111318] text-[#22E584] border border-[#282D3A]"
                    title="Mission Cleared"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#22E584]" />
                    <span className="hidden sm:inline">Cleared</span>
                  </span>
                ) : (
                  <Circle className="w-4 h-4 text-[#3D4457] group-hover:text-[#F4F6F9] transition-colors" />
                )}
              </div>
            </div>

            {/* Title & Subtitle */}
            <div>
              <h4 className="font-display text-[18px] font-bold uppercase tracking-[-0.01em] text-[#F4F6F9] leading-snug">
                {mission.title}
              </h4>
              <p className="mt-1.5 text-[12.5px] text-[#9BA3B4] leading-relaxed line-clamp-2">
                {mission.subtitle}
              </p>
            </div>

            {/* Tier + Concept + Chaos Chips */}
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span
                className={`inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 rounded-[2px] bg-[#111318] border border-[#282D3A] ${tierStyle.textColor}`}
              >
                <span className={`w-1.5 h-1.5 rounded-[1px] ${tierStyle.dotColor}`} />
                {mission.tier}
              </span>
              <span className="text-[11px] text-[#9BA3B4] bg-[#111318] border border-[#282D3A] px-2 py-0.5 rounded-[2px] truncate max-w-[190px]">
                {mission.conceptTitle}
              </span>
              {hasAutoChaos && (
                <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[2px] bg-[#1F1116] text-[#FF2E4C] border border-[#FF2E4C]/70">
                  <Zap className="w-2.5 h-2.5 shrink-0" />
                  Live Chaos
                </span>
              )}
            </div>
          </div>

          {/* Footer: DDIA tag + launch cue */}
          <div className="pt-3 border-t border-[#282D3A] flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-mono-tech text-[#5E6678]">
              <BookOpen
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: bossTheme.stripeHex }}
              />
              <span className="truncate" title={mission.ddiaReference}>
                {mission.ddiaReference}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-bold uppercase tracking-[0.08em] text-[#F4F6F9] group-hover:text-[#D8FF00] shrink-0 transition-colors">
              <span>{isActive ? 'Resume' : isCompleted ? 'Replay' : 'Challenge'}</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(mission.id)}
      className={`group relative w-full text-left rounded-[2px] p-5 flex flex-col justify-between gap-3.5 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8FF00] cursor-pointer ${
        isActive
          ? 'bg-[#181B22] border-[#D8FF00]'
          : 'bg-[#181B22] border-[#282D3A] hover:border-[#F4F6F9]'
      }`}
    >
      {/* Top section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono-tech text-[11px] font-semibold tracking-[0.08em] px-2 py-0.5 rounded-[2px] bg-[#111318] text-[#F4F6F9] border border-[#282D3A]">
              {mission.code}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 rounded-[2px] bg-[#111318] border border-[#282D3A] ${tierStyle.textColor}`}
            >
              <span className={`w-1.5 h-1.5 rounded-[1px] ${tierStyle.dotColor}`} />
              {mission.tier}
            </span>
            {mission.companyTag && (
              <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 rounded-[2px] bg-[#111318] text-[#00E5FF] border border-[#282D3A]">
                {mission.companyTag}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isActive && (
              <span className="inline-flex items-center text-[10px] font-mono-tech font-bold uppercase tracking-[0.12em] px-2 py-0.5 rounded-[2px] bg-[#D8FF00] text-[#090A0D]">
                ACTIVE
              </span>
            )}
            {isCompleted ? (
              <CheckCircle2
                className="w-4 h-4 text-[#22E584] shrink-0"
                aria-label="Completed"
              />
            ) : (
              <Circle
                className="w-4 h-4 text-[#3D4457] group-hover:text-[#F4F6F9] shrink-0 transition-colors"
                aria-label="Open"
              />
            )}
          </div>
        </div>

        <div>
          <h4 className="font-display text-[17px] font-bold uppercase tracking-[-0.01em] text-[#F4F6F9] leading-snug">
            {mission.title}
          </h4>
          <p className="mt-1.5 text-[12.5px] text-[#9BA3B4] leading-relaxed line-clamp-2">
            {mission.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-[#9BA3B4] bg-[#111318] border border-[#282D3A] px-2 py-0.5 rounded-[2px] truncate max-w-[205px]">
            {mission.conceptTitle}
          </span>
          {hasAutoChaos && (
            <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[2px] bg-[#1F1116] text-[#FF2E4C] border border-[#FF2E4C]/70">
              <Zap className="w-2.5 h-2.5 shrink-0" />
              Chaos
            </span>
          )}
        </div>
      </div>

      {/* Footer: DDIA reference + launch arrow */}
      <div className="pt-3 border-t border-[#282D3A] flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-mono-tech text-[#5E6678]">
          <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#D8FF00]" />
          <span className="truncate" title={mission.ddiaReference}>
            {mission.ddiaReference}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-bold uppercase tracking-[0.08em] text-[#9BA3B4] group-hover:text-[#D8FF00] shrink-0 transition-colors">
          <span>{isActive ? 'Current' : isCompleted ? 'Replay' : 'Play'}</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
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
    <button
      type="button"
      onClick={() => onSelect(mission.id)}
      className={`group w-full text-left rounded-[2px] overflow-hidden border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8FF00] cursor-pointer ${
        isActive
          ? 'bg-[#181B22] border-[#D8FF00]'
          : 'bg-[#181B22] border-[#282D3A] hover:border-[#F4F6F9]'
      }`}
    >
      {/* Sharp 2px top signal bar */}
      <div className="h-[2px] w-full bg-[#22E584]" aria-hidden="true" />

      <div className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono-tech text-[11px] font-semibold tracking-[0.08em] px-2.5 py-0.5 rounded-[2px] bg-[#111318] text-[#22E584] border border-[#282D3A]">
              {mission.code}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 rounded-[2px] bg-[#111318] border border-[#282D3A] ${tierStyle.textColor}`}
            >
              <span className={`w-1.5 h-1.5 rounded-[1px] ${tierStyle.dotColor}`} />
              {mission.tier}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tech text-[#9BA3B4] bg-[#111318] border border-[#282D3A] px-2.5 py-0.5 rounded-[2px]">
              <BookOpen className="w-3 h-3 text-[#22E584]" />
              {mission.ddiaReference}
            </span>
            {isActive && (
              <span className="inline-flex items-center text-[10px] font-mono-tech font-bold uppercase tracking-[0.12em] px-2.5 py-0.5 rounded-[2px] bg-[#D8FF00] text-[#090A0D]">
                ACTIVE
              </span>
            )}
            {isCompleted && (
              <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 rounded-[2px] bg-[#111318] text-[#22E584] border border-[#282D3A]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#22E584]" />
                Visited
              </span>
            )}
          </div>

          <div>
            <h4 className="font-display text-2xl font-bold uppercase tracking-[-0.01em] text-[#F4F6F9]">
              {mission.title}
            </h4>
            <p className="mt-1.5 text-xs sm:text-sm text-[#9BA3B4] leading-relaxed">
              {mission.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center gap-3.5 shrink-0">
          <div className="flex flex-wrap gap-1.5 max-w-xs">
            <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10.5px] px-2.5 py-1 rounded-[2px] bg-[#111318] text-[#9BA3B4] border border-[#282D3A]">
              <Radio className="w-3 h-3 text-[#00E5FF]" />
              Custom Traffic Mix
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10.5px] px-2.5 py-1 rounded-[2px] bg-[#111318] text-[#9BA3B4] border border-[#282D3A]">
              <Sparkles className="w-3 h-3 text-[#22E584]" />
              {mission.unlockedKinds.length} Node Types
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10.5px] px-2.5 py-1 rounded-[2px] bg-[#111318] text-[#9BA3B4] border border-[#282D3A]">
              <Zap className="w-3 h-3 text-[#FFD000]" />
              Chaos Injector
            </span>
          </div>

          <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[2px] bg-[#D8FF00] group-hover:bg-[#E5FF4D] text-[#090A0D] font-display text-sm font-bold uppercase tracking-[0.06em] transition-colors shrink-0">
            <span>{isActive ? 'Return to Studio' : 'Launch Sandbox'}</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </button>
  );
};

export const CampaignModal: React.FC<CampaignModalProps> = ({
  missions,
  currentMissionId,
  completedMissionIds,
  onSelectMission,
  onClose,
}) => {
  const [selectedAct, setSelectedAct] = useState<ActFilter>('all');
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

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

  const visibleActs = useMemo(() => {
    if (selectedAct === 'all') return ACT_METADATA;
    return ACT_METADATA.filter((meta) => meta.act === selectedAct);
  }, [selectedAct]);

  const handleSelectMission = (missionId: string): void => {
    onSelectMission(missionId);
    onClose();
  };

  const handleSelectActFilter = (filter: ActFilter): void => {
    setSelectedAct(filter);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 lg:p-8 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-modal-title"
      onClick={onClose}
    >
      {/* Spacious opaque Marathon Swiss editorial dossier */}
      <div
        className="relative w-full max-w-7xl h-[92vh] rounded-[2px] border border-[#3D4457] bg-[#111318] shadow-[0_24px_64px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Crisp 2px Marathon signal bar */}
        <div className="h-[2px] w-full shrink-0 marathon-signal-bar" aria-hidden="true" />

        {/* Editorial Header */}
        <header className="shrink-0 border-b border-[#282D3A] bg-[#111318] px-6 sm:px-8 pt-6 pb-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
            {/* Brand & Curriculum Title */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech font-semibold uppercase tracking-[0.18em] text-[#5E6678]">
                    <Compass className="w-3 h-3 text-[#D8FF00]" />
                    SYS // CAMPAIGN MATRIX
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#282D3A]" aria-hidden="true">
                    |
                  </span>
                  <span className="inline-flex items-center text-[10px] font-mono-tech uppercase tracking-[0.14em] text-[#5E6678]">
                    Open Curriculum · Jump Anywhere
                  </span>
                </div>
                <h2
                  id="campaign-modal-title"
                  className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold uppercase tracking-[-0.02em] text-[#F4F6F9] leading-[1.05]"
                >
                  Beginner to Staff System Design Mastery
                </h2>
                <p className="text-xs sm:text-[13.5px] text-[#9BA3B4] leading-relaxed">
                  Zero locked levels. Pick any foundation drill, DDIA scaling scenario, or Big Tech Staff interview boss.
                </p>
              </div>

              {/* Mobile close button */}
              <button
                type="button"
                onClick={onClose}
                className="xl:hidden inline-flex items-center justify-center w-9 h-9 rounded-[2px] bg-[#181B22] hover:bg-[#1E222B] text-[#9BA3B4] hover:text-[#F4F6F9] border border-[#282D3A] hover:border-[#F4F6F9] transition-colors cursor-pointer shrink-0"
                aria-label="Close campaign roadmap"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Interview Readiness Rank Card + Desktop Close */}
            <div className="flex items-center gap-3.5">
              <div className="flex-1 xl:flex-none min-w-0 sm:min-w-[400px] rounded-[2px] border border-[#282D3A] bg-[#181B22] px-5 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-[2px] border border-[#282D3A] bg-[#111318] text-[#D8FF00] flex items-center justify-center shrink-0">
                      <Trophy className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[9.5px] font-mono-tech uppercase tracking-[0.16em] text-[#5E6678]">
                        SYS // INTERVIEW READINESS
                      </div>
                      <div className="font-display text-xl font-bold uppercase tracking-[-0.01em] text-[#F4F6F9] leading-tight">
                        {readiness.rank.label}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono-tech text-sm font-bold text-[#F4F6F9] tabular-nums">
                      {completedMissionIds.length}
                      <span className="text-[#5E6678] font-normal">
                        /{campaignTotalCount}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono-tech font-semibold uppercase tracking-[0.08em] text-[#D8FF00]">
                      {readiness.nextRank
                        ? `${readiness.remainingForNext} to ${readiness.nextRank.shortCode}`
                        : 'Max Rank'}
                    </div>
                  </div>
                </div>

                {/* Solid Acid Volt Progress Bar + L3 -> L7 Ladder */}
                <div className="mt-3 space-y-1.5">
                  <div className="h-2 w-full rounded-[2px] bg-[#090A0D] border border-[#282D3A] overflow-hidden">
                    <div
                      className="h-full bg-[#D8FF00] transition-all duration-300"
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
                              ? 'text-[#F4F6F9] font-bold'
                              : reached
                                ? 'text-[#9BA3B4]'
                                : 'text-[#5E6678]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-[1px] ${
                              reached ? 'bg-[#D8FF00]' : 'bg-[#282D3A]'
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
                className="hidden xl:inline-flex flex-col items-center justify-center w-11 h-11 rounded-[2px] bg-[#181B22] hover:bg-[#1E222B] text-[#9BA3B4] hover:text-[#F4F6F9] border border-[#282D3A] hover:border-[#F4F6F9] transition-colors cursor-pointer shrink-0"
                aria-label="Close campaign roadmap"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
                <span className="text-[9px] font-mono-tech text-[#5E6678] mt-0.5">ESC</span>
              </button>
            </div>
          </div>

          {/* Act Filter Tabs */}
          <nav
            aria-label="Campaign act filter"
            className="mt-5 pt-4 border-t border-[#282D3A] flex items-center gap-2 overflow-x-auto pb-0.5"
          >
            <button
              type="button"
              onClick={() => handleSelectActFilter('all')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[2px] font-mono-tech text-[11px] uppercase tracking-[0.08em] border whitespace-nowrap transition-colors cursor-pointer ${
                selectedAct === 'all'
                  ? 'bg-[#D8FF00] text-[#090A0D] border-[#D8FF00] font-bold'
                  : 'bg-[#181B22] text-[#9BA3B4] border-[#282D3A] hover:border-[#F4F6F9] hover:text-[#F4F6F9]'
              }`}
            >
              <span>All Acts</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-[2px] tabular-nums ${
                  selectedAct === 'all'
                    ? 'bg-[#090A0D]/15 text-[#090A0D] font-bold'
                    : 'bg-[#111318] text-[#5E6678]'
                }`}
              >
                {completedMissionIds.length}/{campaignTotalCount}
              </span>
            </button>

            {ACT_METADATA.map((meta) => {
              const actMissions = groupedMissions[meta.act];
              const actCompletedCount = actMissions.filter((m) =>
                completedSet.has(m.id),
              ).length;
              const hasActiveInAct = actMissions.some(
                (m) => m.id === currentMissionId,
              );
              const isTabSelected = selectedAct === meta.act;
              const Icon = meta.icon;

              return (
                <button
                  key={meta.act}
                  type="button"
                  onClick={() => handleSelectActFilter(meta.act)}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[2px] font-mono-tech text-[11px] uppercase tracking-[0.08em] border whitespace-nowrap transition-colors cursor-pointer ${
                    isTabSelected
                      ? 'bg-[#D8FF00] text-[#090A0D] border-[#D8FF00] font-bold'
                      : hasActiveInAct
                        ? 'bg-[#181B22] text-[#F4F6F9] border-[#D8FF00]/75 hover:border-[#D8FF00]'
                        : 'bg-[#181B22] text-[#9BA3B4] border-[#282D3A] hover:border-[#F4F6F9] hover:text-[#F4F6F9]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{meta.shortLabel}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-[2px] tabular-nums ${
                      isTabSelected
                        ? 'bg-[#090A0D]/15 text-[#090A0D] font-bold'
                        : 'bg-[#111318] text-[#5E6678]'
                    }`}
                  >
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
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto px-6 sm:px-8 py-7 space-y-10 bg-[#111318]"
        >
          {visibleActs.map((meta) => {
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
                aria-labelledby={`act-heading-${meta.act}`}
                className={
                  isBossAct
                    ? 'rounded-[2px] border border-[#282D3A] bg-[#0D0F14] p-6 sm:p-7'
                    : 'space-y-4'
                }
              >
                {/* Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.16em] px-2 py-0.5 rounded-[2px] bg-[#181B22] border border-[#282D3A]"
                        style={{ color: meta.accentHex }}
                      >
                        <Icon className="w-3 h-3" />
                        {meta.roman}
                      </span>
                      <span className="font-mono-tech text-[10.5px] uppercase tracking-[0.1em] text-[#9BA3B4] bg-[#181B22] border border-[#282D3A] px-2 py-0.5 rounded-[2px]">
                        {meta.progressionBadge}
                      </span>
                      <span className="font-mono-tech text-[11px] text-[#5E6678]">
                        {meta.levelRange}
                      </span>
                    </div>
                    <h3
                      id={`act-heading-${meta.act}`}
                      className="font-display text-2xl sm:text-[26px] font-bold uppercase tracking-[-0.015em] text-[#F4F6F9] leading-none"
                    >
                      {meta.title}
                    </h3>
                    <p className="text-[13px] text-[#9BA3B4] max-w-3xl leading-relaxed">
                      {meta.description}
                    </p>
                  </div>

                  {!isSandboxAct && (
                    <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-end">
                      <span className="font-mono-tech text-xs text-[#5E6678] tabular-nums">
                        <span className="text-[#F4F6F9] font-bold">
                          {actCompletedCount}
                        </span>
                        /{actMissions.length} cleared
                      </span>
                      {actCompletedCount === actMissions.length &&
                        actMissions.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded-[2px] bg-[#22E584] text-[#090A0D]">
                            <CheckCircle2 className="w-3 h-3" />
                            Act Cleared
                          </span>
                        )}
                    </div>
                  )}
                </div>

                {/* Crisp 1px flat grid rule */}
                <div className="h-px w-full mb-5 bg-[#282D3A]" aria-hidden="true" />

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
        <footer className="shrink-0 border-t border-[#282D3A] bg-[#111318] px-6 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#9BA3B4]">
          <div className="flex items-center gap-5 flex-wrap font-mono-tech text-[10.5px] uppercase tracking-[0.08em]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#22E584]" />
              Cleared Mission
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[1px] bg-[#D8FF00]" />
              Active Level
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#D8FF00]" />
              DDIA Chapter Alignment
            </span>
          </div>
          <span className="font-mono-tech text-[10.5px] text-[#5E6678]">
            {readiness.rank.tagline}
          </span>
        </footer>
      </div>
    </div>
  );
};

export default CampaignModal;
