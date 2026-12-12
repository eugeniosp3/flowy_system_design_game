import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, Circle, X } from 'lucide-react';
import type { MissionAct, MissionDefinition } from '../types/game';

export interface CampaignModalProps {
  missions: MissionDefinition[];
  currentMissionId: string;
  completedMissionIds: string[];
  onSelectMission: (missionId: string) => void;
  onClose: () => void;
}

interface SyllabusSection {
  act: MissionAct;
  label: string;
  rightTag?: string;
}

const SYLLABUS_SECTIONS: readonly SyllabusSection[] = [
  { act: 'foundations', label: '1. The Basics' },
  { act: 'scale', label: '2. Scaling Up' },
  { act: 'staff-boss', label: '3. Real-World Apps' },
  { act: 'sandbox', label: '4. Sandbox', rightTag: 'Free Build' },
];

const CONCISE_TITLES: Record<string, string> = {
  L1: 'Your First Web App',
  L2: 'Handle Traffic Spikes',
  L3: 'Speed Up Slow Reads',
  L4: 'Fast Files Worldwide',
  L5: 'Scale Database Reads',
  L6: 'Handle Huge Uploads',
  L7: 'Block Bad Traffic',
  L8: 'Split a Huge Database',
  L9: 'Survive Server Crashes',
  B1: 'Build YouTube',
  B2: 'Build Meta News Feed',
  B3: 'Build WhatsApp',
  B4: 'Build Stripe',
  B5: 'Build Netflix',
  sandbox: 'Free-Build Sandbox',
};

const TOPIC_LABELS: Record<string, string> = {
  L1: 'Web Basics',
  L2: 'Splitting Traffic',
  L3: 'Fast Caching',
  L4: 'Global Files',
  L5: 'Database Copies',
  L6: 'Big Uploads',
  L7: 'Bot Protection',
  L8: 'DB Sharding',
  L9: 'Crash Recovery',
  B1: 'Video Uploads',
  B2: 'Viral Posts',
  B3: 'Live Chat',
  B4: 'Safe Payments',
  B5: 'Global Stream',
  sandbox: 'Free Build',
};

function getDisplayTitle(mission: MissionDefinition): string {
  return CONCISE_TITLES[mission.id] ?? CONCISE_TITLES[mission.code] ?? mission.title;
}

function getTopicLabel(mission: MissionDefinition): string {
  return TOPIC_LABELS[mission.id] ?? TOPIC_LABELS[mission.code] ?? '';
}

export const CampaignModal: React.FC<CampaignModalProps> = ({
  missions,
  currentMissionId,
  completedMissionIds,
  onSelectMission,
  onClose,
}) => {
  const [collapsedActs, setCollapsedActs] = useState<Record<MissionAct, boolean>>({
    foundations: false,
    scale: false,
    'staff-boss': false,
    sandbox: false,
  });
  const activeRowRef = useRef<HTMLButtonElement | null>(null);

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

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: 'nearest' });
  }, [currentMissionId]);

  const completedSet = useMemo(
    () => new Set<string>(completedMissionIds),
    [completedMissionIds],
  );

  const completedCount = useMemo(
    () => missions.reduce((total, m) => total + (completedSet.has(m.id) ? 1 : 0), 0),
    [missions, completedSet],
  );

  const progressPct =
    missions.length > 0 ? Math.round((completedCount / missions.length) * 100) : 0;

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

  const toggleSection = (act: MissionAct): void => {
    setCollapsedActs((prev) => ({ ...prev, [act]: !prev[act] }));
  };

  const handleSelectMission = (missionId: string): void => {
    onSelectMission(missionId);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="syllabus-drawer-title"
      onClick={onClose}
    >
      <aside
        className="w-[min(360px,90vw)] sm:w-[380px] xl:w-[408px] 2xl:w-[432px] h-full bg-[#111318] border-r border-[#3D4457] flex flex-col shadow-[16px_0_48px_rgba(0,0,0,0.72)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="h-[2px] w-full shrink-0 marathon-signal-bar" aria-hidden="true" />

        <header className="shrink-0 pr-4 pb-3.5 pt-[calc(0.875rem+env(safe-area-inset-top,0px))] pl-[calc(1rem+env(safe-area-inset-left,0px))] border-b border-[#282D3A]">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="syllabus-drawer-title"
              className="font-display text-[15px] font-bold tracking-tight text-[#F4F6F9]"
            >
              All Lessons
            </h2>
            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close lessons"
              className="inline-flex items-center justify-center w-9 h-9 lg:w-8 lg:h-8 rounded-[2px] text-[#9BA3B4] hover:text-[#F4F6F9] hover:bg-[#181B22] border border-transparent hover:border-[#282D3A] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D8FF00]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="font-mono-tech text-[11px] text-[#9BA3B4] tabular-nums">
              {completedCount} of {missions.length} completed
            </span>
            <span
              className={`font-mono-tech text-[11px] tabular-nums ${
                progressPct === 100 ? 'text-[#22E584] font-semibold' : 'text-[#9BA3B4]'
              }`}
            >
              {progressPct}%
            </span>
          </div>

          <div
            className="mt-2 h-[2px] w-full bg-[#1E222B] overflow-hidden"
            role="progressbar"
            aria-valuenow={completedCount}
            aria-valuemin={0}
            aria-valuemax={missions.length}
            aria-label="Course completion progress"
          >
            <div
              className="h-full bg-[#22E584] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </header>

        <nav
          aria-label="All lessons"
          className="flex-1 overflow-y-auto overscroll-contain pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pl-[env(safe-area-inset-left,0px)]"
        >
          {SYLLABUS_SECTIONS.map((section) => {
            const actMissions = groupedMissions[section.act];
            if (actMissions.length === 0) {
              return null;
            }
            const isCollapsed = collapsedActs[section.act];
            const actCompleted = actMissions.filter((m) => completedSet.has(m.id)).length;

            return (
              <section
                key={section.act}
                className="mt-2 pt-2 border-t border-[#282D3A] first:mt-0 first:pt-0 first:border-t-0"
              >
                <button
                  type="button"
                  onClick={() => toggleSection(section.act)}
                  aria-expanded={!isCollapsed}
                  className="w-full px-3 sm:px-4 py-2.5 lg:py-2 flex items-center justify-between gap-2 text-left text-[#9BA3B4] hover:text-[#F4F6F9] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#D8FF00]"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 text-[#5E6678] transition-transform duration-150 ${
                        isCollapsed ? '-rotate-90' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-display text-[12px] font-semibold tracking-tight truncate">
                      {section.label}
                    </span>
                  </span>

                  {section.rightTag ? (
                    <span className="shrink-0 font-mono-tech text-[10px] text-[#5E6678]">
                      {section.rightTag}
                    </span>
                  ) : (
                    <span
                      className={`shrink-0 font-mono-tech text-[11px] tabular-nums ${
                        actCompleted === actMissions.length
                          ? 'text-[#22E584]'
                          : 'text-[#5E6678]'
                      }`}
                    >
                      {actCompleted}/{actMissions.length}
                    </span>
                  )}
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-150 ease-out ${
                    isCollapsed
                      ? 'grid-rows-[0fr] opacity-0 invisible'
                      : 'grid-rows-[1fr] opacity-100 visible'
                  }`}
                >
                  <div className="overflow-hidden">
                    {actMissions.map((mission) => {
                      const isActive = mission.id === currentMissionId;
                      const isCompleted = completedSet.has(mission.id);
                      const displayTitle = getDisplayTitle(mission);
                      const topicLabel = getTopicLabel(mission);

                      return (
                        <button
                          key={mission.id}
                          ref={isActive ? activeRowRef : undefined}
                          type="button"
                          onClick={() => handleSelectMission(mission.id)}
                          aria-current={isActive ? 'page' : undefined}
                          className={`min-h-[44px] lg:min-h-0 lg:h-10 w-full px-3 sm:px-4 py-1.5 lg:py-0 flex items-center gap-2.5 text-left transition-colors cursor-pointer border-l-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#D8FF00] ${
                            isActive
                              ? 'border-l-[#D8FF00] bg-[#181B22]'
                              : 'border-l-transparent hover:bg-[#181B22]/75'
                          }`}
                        >
                          {isCompleted ? (
                            <CheckCircle2
                              className="w-4 h-4 shrink-0 text-[#22E584]"
                              aria-hidden="true"
                            />
                          ) : isActive ? (
                            <span
                              className="w-4 h-4 shrink-0 inline-flex items-center justify-center"
                              aria-hidden="true"
                            >
                              <span className="w-2 h-2 rounded-full bg-[#D8FF00]" />
                            </span>
                          ) : (
                            <Circle
                              className="w-4 h-4 shrink-0 text-[#3D4457]"
                              aria-hidden="true"
                            />
                          )}

                          <span
                            className={`font-mono-tech text-[11px] w-6 shrink-0 tabular-nums ${
                              isActive ? 'text-[#D8FF00] font-bold' : 'text-[#5E6678]'
                            }`}
                          >
                            {mission.code}
                          </span>

                          <span
                            className={`text-[13px] truncate min-w-0 ${
                              isActive
                                ? 'font-semibold text-[#F4F6F9]'
                                : isCompleted
                                  ? 'font-medium text-[#9BA3B4]'
                                  : 'font-medium text-[#E2E6EE]'
                            }`}
                          >
                            {displayTitle}
                          </span>

                          {topicLabel && (
                            <span className="hidden min-[400px]:inline ml-auto shrink-0 font-mono-tech text-[10px] text-[#5E6678]">
                              {topicLabel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            );
          })}
        </nav>
      </aside>
    </div>
  );
};

export const SyllabusDrawer = CampaignModal;

export default CampaignModal;
