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
    textColor: 'text-[#4FB26B]',
    dotColor: 'bg-[#4FB26B]',
  },
  'Mid-Level': {
    textColor: 'text-[#1FBAC4]',
    dotColor: 'bg-[#1FBAC4]',
  },
  Senior: {
    textColor: 'text-[#E86A24]',
    dotColor: 'bg-[#E86A24]',
  },
  Staff: {
    textColor: 'text-[#F1AA1C]',
    dotColor: 'bg-[#F1AA1C]',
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
    accentHex: '#1FBAC4',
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
    accentHex: '#E86A24',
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
    accentHex: '#DC3C32',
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
    accentHex: '#4FB26B',
  },
];

const DEFAULT_BOSS_THEME: CompanyTheme = {
  label: 'Big Tech',
  icon: Flame,
  stripeHex: '#F1AA1C',
};

function getCompanyTheme(companyTag?: string): CompanyTheme {
  const key = (companyTag ?? '').trim().toLowerCase();
  if (key.includes('youtube')) {
    return {
      label: companyTag ?? 'YouTube',
      icon: Play,
      stripeHex: '#DC3C32',
    };
  }
  if (key.includes('meta')) {
    return {
      label: companyTag ?? 'Meta',
      icon: Globe,
      stripeHex: '#1FBAC4',
    };
  }
  if (key.includes('whatsapp')) {
    return {
      label: companyTag ?? 'WhatsApp',
      icon: MessageSquare,
      stripeHex: '#4FB26B',
    };
  }
  if (key.includes('stripe')) {
    return {
      label: companyTag ?? 'Stripe',
      icon: CreditCard,
      stripeHex: '#F1AA1C',
    };
  }
  if (key.includes('netflix')) {
    return {
      label: companyTag ?? 'Netflix',
      icon: Tv,
      stripeHex: '#E86A24',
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
        className={`group relative w-full h-full text-left rounded-[4px] overflow-hidden border flex flex-col justify-between transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F1AA1C] cursor-pointer ${
          isActive
            ? 'bg-[#1F222B] border-[#F1AA1C]'
            : 'bg-[#1A1D24] border-[#2C303B] hover:border-[#ECE2D0] hover:bg-[#1E222B]'
        }`}
      >
        {/* Sharp 3px solid painted top company stripe */}
        <div
          className="h-[3px] w-full shrink-0"
          style={{ backgroundColor: bossTheme.stripeHex }}
          aria-hidden="true"
        />

        <div className="p-4 flex-1 flex flex-col justify-between gap-3.5 w-full">
          {/* Top row: Code + Company Tag + Status */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono-tech text-[11px] font-semibold tracking-wider px-2 py-0.5 rounded-[2px] bg-[#13151A] text-[#ECE2D0] border border-[#2C303B]">
                  {mission.code}
                </span>
                <span
                  className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em] px-2 py-0.5 rounded-[2px] bg-[#13151A] border"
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
                  <span className="inline-flex items-center text-[10px] font-mono-tech font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded-[2px] bg-[#F1AA1C] text-[#111216]">
                    ACTIVE
                  </span>
                )}
                {isCompleted ? (
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-mono-tech font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] bg-[#13151A] text-[#4FB26B] border border-[#2C303B]"
                    title="Mission Cleared"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#4FB26B]" />
                    <span className="hidden sm:inline">Cleared</span>
                  </span>
                ) : (
                  <Circle className="w-4 h-4 text-[#474D5C] group-hover:text-[#ECE2D0] transition-colors" />
                )}
              </div>
            </div>

            {/* Title & Subtitle */}
            <div>
              <h4 className="font-display text-lg font-bold uppercase tracking-[0.03em] text-[#ECE2D0] leading-tight">
                {mission.title}
              </h4>
              <p className="mt-1 text-xs text-[#9BA1B2] leading-relaxed line-clamp-2">
                {mission.subtitle}
              </p>
            </div>

            {/* Tier + Concept + Chaos Chips */}
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span
                className={`inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#13151A] border border-[#2C303B] ${tierStyle.textColor}`}
              >
                <span className={`w-1.5 h-1.5 rounded-[1px] ${tierStyle.dotColor}`} />
                {mission.tier}
              </span>
              <span className="text-[11px] text-[#B8BECC] bg-[#13151A] border border-[#2C303B] px-2 py-0.5 rounded-[2px] truncate max-w-[190px]">
                {mission.conceptTitle}
              </span>
              {hasAutoChaos && (
                <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] bg-[#261618] text-[#EE7A72] border border-[#DC3C32]">
                  <Zap className="w-2.5 h-2.5 shrink-0" />
                  Live Chaos
                </span>
              )}
            </div>
          </div>

          {/* Footer: DDIA tag + launch cue */}
          <div className="pt-2.5 border-t border-[#2C303B] flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-mono-tech text-[#8C92A3]">
              <BookOpen
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: bossTheme.stripeHex }}
              />
              <span className="truncate" title={mission.ddiaReference}>
                {mission.ddiaReference}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#ECE2D0] group-hover:text-[#F1AA1C] shrink-0 transition-colors">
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
      className={`group relative w-full text-left rounded-[4px] p-4 flex flex-col justify-between gap-3 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F1AA1C] cursor-pointer ${
        isActive
          ? 'bg-[#1F222B] border-[#F1AA1C]'
          : 'bg-[#1A1D24] border-[#2C303B] hover:border-[#ECE2D0] hover:bg-[#1E222B]'
      }`}
    >
      {/* Top section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono-tech text-[11px] font-semibold tracking-wider px-2 py-0.5 rounded-[2px] bg-[#13151A] text-[#ECE2D0] border border-[#2C303B]">
              {mission.code}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#13151A] border border-[#2C303B] ${tierStyle.textColor}`}
            >
              <span className={`w-1.5 h-1.5 rounded-[1px] ${tierStyle.dotColor}`} />
              {mission.tier}
            </span>
            {mission.companyTag && (
              <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#13151A] text-[#1FBAC4] border border-[#2C303B]">
                {mission.companyTag}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isActive && (
              <span className="inline-flex items-center text-[10px] font-mono-tech font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded-[2px] bg-[#F1AA1C] text-[#111216]">
                ACTIVE
              </span>
            )}
            {isCompleted ? (
              <CheckCircle2
                className="w-4 h-4 text-[#4FB26B] shrink-0"
                aria-label="Completed"
              />
            ) : (
              <Circle
                className="w-4 h-4 text-[#474D5C] group-hover:text-[#ECE2D0] shrink-0 transition-colors"
                aria-label="Open"
              />
            )}
          </div>
        </div>

        <div>
          <h4 className="font-display text-[17px] font-bold uppercase tracking-[0.03em] text-[#ECE2D0] leading-tight">
            {mission.title}
          </h4>
          <p className="mt-1 text-xs text-[#9BA1B2] leading-relaxed line-clamp-2">
            {mission.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-[#B8BECC] bg-[#13151A] border border-[#2C303B] px-2 py-0.5 rounded-[2px] truncate max-w-[205px]">
            {mission.conceptTitle}
          </span>
          {hasAutoChaos && (
            <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] bg-[#261618] text-[#EE7A72] border border-[#DC3C32]">
              <Zap className="w-2.5 h-2.5 shrink-0" />
              Chaos
            </span>
          )}
        </div>
      </div>

      {/* Footer: DDIA reference + launch arrow */}
      <div className="pt-2.5 border-t border-[#2C303B] flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-mono-tech text-[#8C92A3]">
          <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#F1AA1C]" />
          <span className="truncate" title={mission.ddiaReference}>
            {mission.ddiaReference}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#9BA1B2] group-hover:text-[#F1AA1C] shrink-0 transition-colors">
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
      className={`group w-full text-left rounded-[4px] overflow-hidden border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F1AA1C] cursor-pointer ${
        isActive
          ? 'bg-[#1F222B] border-[#F1AA1C]'
          : 'bg-[#1A1D24] border-[#2C303B] hover:border-[#ECE2D0] hover:bg-[#1E222B]'
      }`}
    >
      {/* Sharp 3px top accent band */}
      <div className="h-[3px] w-full bg-[#4FB26B]" aria-hidden="true" />

      <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono-tech text-[11px] font-semibold tracking-wider px-2.5 py-0.5 rounded-[2px] bg-[#13151A] text-[#4FB26B] border border-[#2C303B]">
              {mission.code}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#13151A] border border-[#2C303B] ${tierStyle.textColor}`}
            >
              <span className={`w-1.5 h-1.5 rounded-[1px] ${tierStyle.dotColor}`} />
              {mission.tier}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tech text-[#B8BECC] bg-[#13151A] border border-[#2C303B] px-2.5 py-0.5 rounded-[2px]">
              <BookOpen className="w-3 h-3 text-[#4FB26B]" />
              {mission.ddiaReference}
            </span>
            {isActive && (
              <span className="inline-flex items-center text-[10px] font-mono-tech font-bold uppercase tracking-[0.1em] px-2.5 py-0.5 rounded-[2px] bg-[#F1AA1C] text-[#111216]">
                ACTIVE
              </span>
            )}
            {isCompleted && (
              <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#13151A] text-[#4FB26B] border border-[#2C303B]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#4FB26B]" />
                Visited
              </span>
            )}
          </div>

          <div>
            <h4 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-[#ECE2D0]">
              {mission.title}
            </h4>
            <p className="mt-1 text-xs sm:text-sm text-[#9BA1B2] leading-relaxed">
              {mission.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center gap-3 shrink-0">
          <div className="flex flex-wrap gap-1.5 max-w-xs">
            <span className="inline-flex items-center gap-1 font-mono-tech text-[10.5px] px-2.5 py-1 rounded-[2px] bg-[#13151A] text-[#B8BECC] border border-[#2C303B]">
              <Radio className="w-3 h-3 text-[#1FBAC4]" />
              Custom Traffic Mix
            </span>
            <span className="inline-flex items-center gap-1 font-mono-tech text-[10.5px] px-2.5 py-1 rounded-[2px] bg-[#13151A] text-[#B8BECC] border border-[#2C303B]">
              <Sparkles className="w-3 h-3 text-[#4FB26B]" />
              {mission.unlockedKinds.length} Node Types
            </span>
            <span className="inline-flex items-center gap-1 font-mono-tech text-[10.5px] px-2.5 py-1 rounded-[2px] bg-[#13151A] text-[#B8BECC] border border-[#2C303B]">
              <Zap className="w-3 h-3 text-[#F1AA1C]" />
              Chaos Injector
            </span>
          </div>

          <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[3px] bg-[#F1AA1C] group-hover:bg-[#F7BA3E] text-[#111216] font-display text-sm font-bold uppercase tracking-[0.06em] transition-colors shrink-0">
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
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 lg:p-6 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-modal-title"
      onClick={onClose}
    >
      {/* Solid opaque matte ARC Raiders dossier frame */}
      <div
        className="relative w-full max-w-7xl h-[93vh] rounded-[4px] border border-[#323643] bg-[#13151A] shadow-[0_24px_64px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Crisp 3px ARC cassette signal stripe */}
        <div className="h-[3px] w-full shrink-0 arc-stripes" aria-hidden="true" />

        {/* Solid Matte Header */}
        <header className="shrink-0 border-b border-[#2C303B] bg-[#171A21] px-5 sm:px-7 py-4 sm:py-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            {/* Brand & Curriculum Title */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech font-bold uppercase tracking-[0.14em] px-2 py-0.5 rounded-[2px] bg-[#1F222B] text-[#F1AA1C] border border-[#323643]">
                    <Compass className="w-3 h-3" />
                    STRATA Campaign Dossier
                  </span>
                  <span className="inline-flex items-center text-[10px] font-mono-tech uppercase tracking-[0.1em] px-2 py-0.5 rounded-[2px] bg-[#13151A] text-[#9BA1B2] border border-[#2C303B]">
                    Open Curriculum · Jump Anywhere
                  </span>
                </div>
                <h2
                  id="campaign-modal-title"
                  className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[0.04em] text-[#ECE2D0] leading-none"
                >
                  Beginner to Staff System Design Mastery
                </h2>
                <p className="text-xs sm:text-[13px] text-[#9BA1B2]">
                  Zero locked levels. Pick any foundation drill, DDIA scaling scenario, or Big Tech Staff interview boss.
                </p>
              </div>

              {/* Mobile close button */}
              <button
                type="button"
                onClick={onClose}
                className="xl:hidden inline-flex items-center justify-center w-9 h-9 rounded-[3px] bg-[#1B1E26] hover:bg-[#232732] text-[#9BA1B2] hover:text-[#ECE2D0] border border-[#323643] hover:border-[#ECE2D0] transition-colors cursor-pointer shrink-0"
                aria-label="Close campaign roadmap"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Interview Readiness Rank Card + Desktop Close */}
            <div className="flex items-center gap-3">
              <div className="flex-1 xl:flex-none min-w-0 sm:min-w-[390px] rounded-[4px] border border-[#323643] bg-[#1B1E26] px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-[3px] border border-[#323643] bg-[#13151A] text-[#F1AA1C] flex items-center justify-center shrink-0">
                      <Trophy className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-tech uppercase tracking-[0.12em] text-[#8C92A3]">
                        Interview Readiness Rank
                      </div>
                      <div className="font-display text-xl font-bold uppercase tracking-[0.04em] text-[#ECE2D0] leading-tight">
                        {readiness.rank.label}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono-tech text-sm font-bold text-[#ECE2D0] tabular-nums">
                      {completedMissionIds.length}
                      <span className="text-[#6B7182] font-normal">
                        /{campaignTotalCount}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono-tech uppercase tracking-wider text-[#F1AA1C]">
                      {readiness.nextRank
                        ? `${readiness.remainingForNext} to ${readiness.nextRank.shortCode}`
                        : 'Max Rank'}
                    </div>
                  </div>
                </div>

                {/* Flat Solid Gold Progress Bar + L3 -> L7 Ladder */}
                <div className="mt-2.5 space-y-1.5">
                  <div className="h-2 w-full rounded-[2px] bg-[#111318] border border-[#2C303B] overflow-hidden">
                    <div
                      className="h-full bg-[#F1AA1C] transition-all duration-300"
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
                              ? 'text-[#ECE2D0] font-bold'
                              : reached
                                ? 'text-[#9BA1B2]'
                                : 'text-[#555B6B]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-[1px] ${
                              reached ? 'bg-[#F1AA1C]' : 'bg-[#2C303B]'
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
                className="hidden xl:inline-flex flex-col items-center justify-center w-11 h-11 rounded-[3px] bg-[#1B1E26] hover:bg-[#232732] text-[#9BA1B2] hover:text-[#ECE2D0] border border-[#323643] hover:border-[#ECE2D0] transition-colors cursor-pointer shrink-0"
                aria-label="Close campaign roadmap"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
                <span className="text-[9px] font-mono-tech text-[#6B7182] mt-0.5">ESC</span>
              </button>
            </div>
          </div>

          {/* Act Filter Tabs */}
          <nav
            aria-label="Campaign act filter"
            className="mt-4 pt-3 border-t border-[#2C303B] flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            <button
              type="button"
              onClick={() => handleSelectActFilter('all')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[3px] font-mono-tech text-[11px] uppercase tracking-[0.06em] border whitespace-nowrap transition-colors cursor-pointer ${
                selectedAct === 'all'
                  ? 'bg-[#F1AA1C] text-[#111216] border-[#F1AA1C] font-bold'
                  : 'bg-[#1A1D24] text-[#A8AEBD] border-[#2C303B] hover:border-[#ECE2D0] hover:text-[#ECE2D0]'
              }`}
            >
              <span>All Acts</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-[2px] tabular-nums ${
                  selectedAct === 'all'
                    ? 'bg-[#111216]/15 text-[#111216] font-bold'
                    : 'bg-[#13151A] text-[#8C92A3]'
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
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[3px] font-mono-tech text-[11px] uppercase tracking-[0.06em] border whitespace-nowrap transition-colors cursor-pointer ${
                    isTabSelected
                      ? 'bg-[#F1AA1C] text-[#111216] border-[#F1AA1C] font-bold'
                      : hasActiveInAct
                        ? 'bg-[#1F222B] text-[#ECE2D0] border-[#F1AA1C]'
                        : 'bg-[#1A1D24] text-[#A8AEBD] border-[#2C303B] hover:border-[#ECE2D0] hover:text-[#ECE2D0]'
                  }`}
                >
                  <Icon
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  <span>{meta.shortLabel}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-[2px] tabular-nums ${
                      isTabSelected
                        ? 'bg-[#111216]/15 text-[#111216] font-bold'
                        : 'bg-[#13151A] text-[#8C92A3]'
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
          className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-8 bg-[#13151A]"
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
                    ? 'rounded-[4px] border border-[#323643] bg-[#161920] p-5 sm:p-6'
                    : 'space-y-4'
                }
              >
                {/* Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 mb-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] px-2 py-0.5 rounded-[2px] bg-[#1B1E26] border border-[#323643]"
                        style={{ color: meta.accentHex }}
                      >
                        <Icon className="w-3 h-3" />
                        {meta.roman}
                      </span>
                      <span className="font-mono-tech text-[10.5px] uppercase tracking-wider text-[#B8BECC] bg-[#1A1D24] border border-[#2C303B] px-2 py-0.5 rounded-[2px]">
                        {meta.progressionBadge}
                      </span>
                      <span className="font-mono-tech text-[11px] text-[#7D8394]">
                        {meta.levelRange}
                      </span>
                    </div>
                    <h3
                      id={`act-heading-${meta.act}`}
                      className="font-display text-xl sm:text-2xl font-bold uppercase tracking-[0.04em] text-[#ECE2D0] leading-none"
                    >
                      {meta.title}
                    </h3>
                    <p className="text-xs text-[#9BA1B2] max-w-3xl">
                      {meta.description}
                    </p>
                  </div>

                  {!isSandboxAct && (
                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-end">
                      <span className="font-mono-tech text-xs text-[#8C92A3] tabular-nums">
                        <span className="text-[#ECE2D0] font-bold">
                          {actCompletedCount}
                        </span>
                        /{actMissions.length} cleared
                      </span>
                      {actCompletedCount === actMissions.length &&
                        actMissions.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech font-bold uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#4FB26B] text-[#111216]">
                            <CheckCircle2 className="w-3 h-3" />
                            Act Cleared
                          </span>
                        )}
                    </div>
                  )}
                </div>

                {/* Crisp 1px flat grid rule */}
                <div className="h-px w-full mb-4 bg-[#2C303B]" aria-hidden="true" />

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
                        ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5'
                        : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5'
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
        <footer className="shrink-0 border-t border-[#2C303B] bg-[#171A21] px-5 sm:px-7 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#9BA1B2]">
          <div className="flex items-center gap-4 flex-wrap font-mono-tech text-[10.5px] uppercase tracking-wider">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#4FB26B]" />
              Cleared Mission
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[1px] bg-[#F1AA1C]" />
              Active Level
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#F1AA1C]" />
              DDIA Chapter Alignment
            </span>
          </div>
          <span className="font-mono-tech text-[10.5px] text-[#7D8394]">
            {readiness.rank.tagline}
          </span>
        </footer>
      </div>
    </div>
  );
};

export default CampaignModal;
