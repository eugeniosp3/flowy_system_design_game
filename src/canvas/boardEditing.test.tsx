import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  BuildDock,
  computeHorizontalWheelDelta,
  getDockColumnCount,
  orderServicesForBuildFlow,
} from '../components/BuildDock';
import { CampaignModal } from '../components/CampaignModal';
import { clampRailWidth, LearningRail, MIN_RAIL_WIDTH } from '../components/LearningRail';
import { computeComposerHeight, LessonTutorChat } from '../components/LessonTutorChat';
import { NodeInspector } from '../components/NodeInspector';
import { TelemetryBar } from '../components/TelemetryBar';
import { ALL_MISSIONS, getMissionById } from '../data/missions';
import {
  createCityNode,
  createInitialSimulationState,
  recalculateLiveMetrics,
} from '../engine/simulation';
import { BoardMenu } from './BoardMenu';
import { IsoCityCanvas } from './IsoCityCanvas';
import { gridToScreen } from './isoMath';
import {
  canMoveBuilding,
  classifyDockDragIntent,
  resolveCanvasDropTile,
} from './movement';

const mission = getMissionById('L1');
const initial = createInitialSimulationState(mission, 'generic', false);
const source = initial.nodes[0];
const app = createCityNode({ id: 'app', kind: 'app_server', gridX: 5, gridY: 2 });
const state = { ...initial, nodes: [source, app], edges: [
  { id: 'link', from: source.id, to: app.id, utilization: 0, activePackets: 0 },
] };
const actions = { onClose: vi.fn(), onStartConnect: vi.fn(), onDeleteNode: vi.fn(),
  onUpgradeNode: vi.fn(), onRepairNode: vi.fn(), onSelectNode: vi.fn(), onDeleteEdge: vi.fn() };

describe('Board editing', () => {
  it('accepts open squares but rejects collisions, no-ops and invalid moves', () => {
    const allowed = (id: string, col: number, row: number) => canMoveBuilding(state.nodes, mission, id, col, row);
    expect(allowed(source.id, 4, 1)).toBe(true);
    expect(allowed(app.id, 4, 1)).toBe(true);
    expect(allowed(source.id, 5, 2)).toBe(false);
    expect(allowed(app.id, 5, 2)).toBe(false);
    expect(allowed('missing', 4, 1)).toBe(false);
    expect(allowed(app.id, -1, 0)).toBe(false);
    expect(allowed(app.id, 0, mission.gridRows)).toBe(false);
    expect(allowed(app.id, 1.5, 2)).toBe(false);
  });

  it('offers actions for the target without allowing traffic source deletion', () => {
    const menu = (nodeId: string | null, edgeId: string | null = null) => renderToStaticMarkup(
      <BoardMenu {...actions} state={state} target={{ nodeId, edgeId, x: 0, y: 0 }} />);
    expect(menu(source.id)).not.toContain('Delete component');
    expect(menu(source.id)).toContain('Wire from here');
    expect(menu(app.id)).toContain('Delete component');
    expect(menu(app.id)).toContain('Upgrade to level 2');
    expect(menu(null, 'link')).toContain('Delete wire');
  });

  it.each(['sql_db', 'sharded_db'] as const)('shows both engines immediately for %s', kind => {
    const node = createCityNode({ id: 'database', kind, gridX: 5, gridY: 2 });
    const markup = renderToStaticMarkup(<NodeInspector {...actions} node={node} preferOverviewDefault
      cloudProvider="generic" onUpdateConfig={vi.fn()} />);
    expect(markup).toContain('B-tree · Frequent lookups');
    expect(markup).toContain('LSM-tree · Frequent writes');
    expect(markup).toContain('Both can support transactions');
    expect(markup).toContain(kind === 'sql_db' ? '35% more' : '25% more');
  });

  it('visibly changes NodeInspector capacity, read/write speed, level, and cost for DB upgrades and B-tree vs LSM-tree', () => {
    const lv1Btree = createCityNode({
      id: 'db',
      kind: 'sql_db',
      gridX: 7,
      gridY: 2,
      tier: 1,
      config: { storageEngine: 'b-tree', replicationMode: 'async' },
    });
    const lv1Lsm = {
      ...lv1Btree,
      config: { ...lv1Btree.config, storageEngine: 'lsm-tree' as const },
    };
    const lv2Lsm = {
      ...lv1Lsm,
      tier: 2 as const,
    };

    const renderInspector = (node: typeof lv1Btree) =>
      renderToStaticMarkup(
        <NodeInspector
          {...actions}
          node={node}
          mission={mission}
          allNodes={[source, app, node]}
          preferOverviewDefault
          cloudProvider="generic"
          onUpdateConfig={vi.fn()}
        />
      );

    const html1b = renderInspector(lv1Btree);
    expect(html1b).toContain('Lv 1');
    expect(html1b).toContain('130 req/s');
    expect(html1b).toContain('32 ms');
    expect(html1b).toContain('$18/hr');

    const html1l = renderInspector(lv1Lsm);
    expect(html1l).toContain('130R / 176W req/s');
    expect(html1l).toContain('37ms R / 24ms W');
    expect(html1l).not.toContain('>32 ms<');

    const html2l = renderInspector(lv2Lsm);
    expect(html2l).toContain('Lv 2');
    expect(html2l).toContain('228R / 307W req/s');
    expect(html2l).toContain('33ms R / 22ms W');
    expect(html2l).toContain('$28.8/hr');
  });

  it('shows live Cost and Speed changes in TelemetryBar after a database upgrade', () => {
    const db = createCityNode({ id: 'db', kind: 'sql_db', gridX: 8, gridY: 2, tier: 1 });
    const wired = recalculateLiveMetrics(
      {
        ...initial,
        running: false,
        nodes: [source, app, db],
        edges: [
          { id: 'e1', from: source.id, to: app.id, utilization: 0, activePackets: 0 },
          { id: 'e2', from: app.id, to: db.id, utilization: 0, activePackets: 0 },
        ],
      },
      mission
    );
    const upgraded = recalculateLiveMetrics(
      {
        ...wired,
        nodes: wired.nodes.map((n) => (n.id === 'db' ? { ...n, tier: 2 as const } : n)),
      },
      mission
    );

    const renderBar = (s: typeof wired) =>
      renderToStaticMarkup(
        <TelemetryBar
          mission={mission}
          state={s}
          soundEnabled={true}
          showTriangleOverlay={false}
          onToggleTriangleOverlay={vi.fn()}
          onChangeCloud={vi.fn()}
          onToggleRunning={vi.fn()}
          onChangeSpeed={vi.fn()}
          onToggleSound={vi.fn()}
          onOpenCampaign={vi.fn()}
          inSolution={false}
          onToggleSolution={vi.fn()}
          canUndo={false}
          onUndo={vi.fn()}
        />
      );

    const barBefore = renderBar(wired);
    const barAfter = renderBar(upgraded);
    expect(barBefore).toContain('Cost');
    expect(barBefore).toContain('$30/$60');
    expect(barBefore).toContain('67 ms');
    expect(barAfter).toContain('$40.8/$60');
    expect(barAfter).toContain('64 ms');
    expect(upgraded.telemetry.p99LatencyMs).toBeLessThan(wired.telemetry.p99LatencyMs);
    expect(barAfter).not.toBe(barBefore);
  });

  it('renders a Reset App State button in the footer of the Lessons drawer', () => {
    const withReset = renderToStaticMarkup(
      <CampaignModal
        missions={ALL_MISSIONS}
        currentMissionId={mission.id}
        completedMissionIds={['L1']}
        onSelectMission={vi.fn()}
        onResetAllAppState={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(withReset).toContain('<footer');
    expect(withReset).toContain('Reset App State');

    const withoutReset = renderToStaticMarkup(
      <CampaignModal
        missions={ALL_MISSIONS}
        currentMissionId={mission.id}
        completedMissionIds={[]}
        onSelectMission={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(withoutReset).not.toContain('Reset App State');
  });

  it('renders a lightbulb on/off theme toggle in TelemetryBar for light and dark modes', () => {
    const renderWithTheme = (theme: 'dark' | 'light') =>
      renderToStaticMarkup(
        <TelemetryBar
          mission={mission}
          state={state}
          soundEnabled={true}
          theme={theme}
          showTriangleOverlay={false}
          onToggleTriangleOverlay={vi.fn()}
          onChangeCloud={vi.fn()}
          onToggleRunning={vi.fn()}
          onChangeSpeed={vi.fn()}
          onToggleSound={vi.fn()}
          onToggleTheme={vi.fn()}
          onOpenCampaign={vi.fn()}
          inSolution={false}
          onToggleSolution={vi.fn()}
          canUndo={false}
          onUndo={vi.fn()}
        />
      );

    const darkHtml = renderWithTheme('dark');
    expect(darkHtml).toContain('data-theme-bulb="off"');
    expect(darkHtml).toContain('data-theme-toggle="off"');
    expect(darkHtml).toContain('lucide-lightbulb-off');
    expect(darkHtml).toContain('Light mode');
    expect(darkHtml).toContain('>Off<');

    const lightHtml = renderWithTheme('light');
    expect(lightHtml).toContain('data-theme-bulb="on"');
    expect(lightHtml).toContain('data-theme-toggle="on"');
    expect(lightHtml).toContain('lucide-lightbulb');
    expect(lightHtml).not.toContain('lucide-lightbulb-off');
    expect(lightHtml).toContain('>On<');
  });

  it('never renders manual Fix Now or Repair buttons and places IaC next to Lessons', () => {
    const downApp = { ...app, status: 'down' as const, health: 0 };
    const inspectorHtml = renderToStaticMarkup(
      <NodeInspector
        {...actions}
        node={downApp}
        cloudProvider="generic"
        onUpdateConfig={vi.fn()}
      />
    );
    expect(inspectorHtml).not.toContain('Fix Now');
    expect(inspectorHtml).not.toContain('Speed Up');

    const menuHtml = renderToStaticMarkup(
      <BoardMenu
        {...actions}
        state={{ ...state, nodes: [source, downApp] }}
        target={{ nodeId: downApp.id, edgeId: null, x: 0, y: 0 }}
      />
    );
    expect(menuHtml).not.toContain('Repair');

    const barHtml = renderToStaticMarkup(
      <TelemetryBar
        mission={mission}
        state={state}
        soundEnabled={true}
        theme="dark"
        showTriangleOverlay={false}
        onToggleTriangleOverlay={vi.fn()}
        onChangeCloud={vi.fn()}
        onToggleRunning={vi.fn()}
        onChangeSpeed={vi.fn()}
        onToggleSound={vi.fn()}
        onToggleTheme={vi.fn()}
        onOpenCampaign={vi.fn()}
        onOpenIac={vi.fn()}
        inSolution={false}
        onToggleSolution={vi.fn()}
        canUndo={false}
        onUndo={vi.fn()}
      />
    );
    const lessonsIdx = barHtml.indexOf('Lessons</button>');
    const iacIdx = barHtml.indexOf('IaC</button>');
    expect(lessonsIdx).toBeGreaterThan(-1);
    expect(iacIdx).toBeGreaterThan(lessonsIdx);

    const railHtml = renderToStaticMarkup(
      <LearningRail
        inSolution={false}
        mission={mission}
        state={initial}
        lessonNumber={1}
        totalLessons={14}
        completedMissionIds={[]}
        showGhostBlueprint={false}
        collapsed={false}
        onToggleCollapse={vi.fn()}
        onToggleGhostBlueprint={vi.fn()}
        onToggleSolution={vi.fn()}
        onToggleRunning={vi.fn()}
        onOpenScaleLab={vi.fn()}
        onResetMission={vi.fn()}
        onPrevMission={vi.fn()}
        hasPrevMission={false}
        onNextMission={vi.fn()}
        hasNextMission={true}
        onOpenCampaignModal={vi.fn()}
      />
    );
    expect(railHtml).toContain('Lab procedure');
    expect(railHtml).toContain('Config settings to think about');
    expect(railHtml).toContain('Ask AI tutor about this lesson');
    expect(railHtml).toContain('Read 3-page study PDF');
    expect(railHtml).toContain('/guides/01-your-first-web-app.pdf');
    expect(railHtml).toContain('Resize lesson panel');
    expect(railHtml).not.toContain('Step 1 of');
    expect(railHtml).not.toContain('Place App Server');

    // Desktop rail resize bounds stay readable and never swallow the diagram
    expect(clampRailWidth(180, 1440)).toBe(MIN_RAIL_WIDTH);
    expect(clampRailWidth(520, 1440)).toBe(520);
    expect(clampRailWidth(1100, 1440)).toBe(820);
    expect(clampRailWidth(700, 1024)).toBe(666);

    // Chat composer grows smoothly from 2 lines (58px) up to 10 lines (218px), then scrolls
    expect(computeComposerHeight(20)).toEqual({ height: 58, overflowY: 'hidden' });
    expect(computeComposerHeight(58)).toEqual({ height: 58, overflowY: 'hidden' });
    expect(computeComposerHeight(124)).toEqual({ height: 124, overflowY: 'hidden' });
    expect(computeComposerHeight(218)).toEqual({ height: 218, overflowY: 'hidden' });
    expect(computeComposerHeight(320)).toEqual({ height: 218, overflowY: 'auto' });

    const tutorHtml = renderToStaticMarkup(
      <LessonTutorChat
        mission={mission}
        state={state}
        inSolution={false}
        messages={[]}
        sessionId="test-session"
        onMessagesChange={vi.fn()}
      />
    );
    expect(tutorHtml).toContain('OpenRouter Key Slot');
    expect(tutorHtml).toContain('cookies only');
    expect(tutorHtml).toContain('Prompt Cache');
    expect(tutorHtml).toContain('Gemini 4 Hydrogen');
    expect(tutorHtml).toContain('Claude Sonnet 5.5');
    expect(tutorHtml).toContain('GPT-6.2 Sol');
    expect(tutorHtml).toContain('Claude Haiku 5.5');
    expect(tutorHtml).toContain('DeepSeek V4.1 Flash');
    expect(tutorHtml).toContain('2 nodes · 1 wires synced');
  });

  it('resolves dock drag-and-drop coordinates to valid grid tiles and distinguishes touch scroll vs drag', () => {
    const canvasRect = { left: 370, top: 57, width: 910, height: 663 };
    const camera = { originX: 85, originY: 63, zoom: 0.61 };
    const targetScreen = gridToScreen(6, 3, 0, camera.originX, camera.originY, camera.zoom);

    // Drop squarely on tile (6, 3)
    expect(
      resolveCanvasDropTile(
        canvasRect.left + targetScreen.x,
        canvasRect.top + targetScreen.y,
        canvasRect,
        camera,
        mission
      )
    ).toEqual({ gx: 6, gy: 3 });

    // Drop over left Lesson panel (outside canvasRect) -> null
    expect(resolveCanvasDropTile(120, 300, canvasRect, camera, mission)).toBeNull();

    // Drop inside canvasRect but off-grid (negative tile) -> null
    expect(resolveCanvasDropTile(canvasRect.left + 5, canvasRect.top + 5, canvasRect, camera, mission)).toBeNull();

    // Mouse drag activates cleanly after >= 6px
    expect(classifyDockDragIntent('mouse', 2, 2, 680, 650)).toBe('pending');
    expect(classifyDockDragIntent('mouse', 7, 1, 680, 650)).toBe('drag');

    // Touch horizontal swipe preserves dock scrolling; upward drag toward map starts drag
    expect(classifyDockDragIntent('touch', 18, -2, 675, 650)).toBe('scroll');
    expect(classifyDockDragIntent('touch', 2, -16, 660, 650)).toBe('drag');
    expect(classifyDockDragIntent('touch', 4, -6, 640, 650)).toBe('drag');

    const dockHtml = renderToStaticMarkup(
      <BuildDock
        mission={mission}
        cloudProvider="generic"
        tool={{ mode: 'select' }}
        chaosOpen={false}
        activeChaosCount={0}
        nodes={state.nodes}
        onSetTool={vi.fn()}
        onToggleChaos={vi.fn()}
        onDockDragChange={vi.fn()}
        onDockDrop={vi.fn()}
      />
    );
    expect(dockHtml).toContain('cursor-grab');
    expect(dockHtml).toContain('Drag onto the grid or click to place');
  });

  it('renders the frontend Grid Size selector button showing current columns x rows', () => {
    const canvasHtml = renderToStaticMarkup(
      <IsoCityCanvas
        state={state}
        mission={mission}
        tool={{ mode: 'select' }}
        selectedNodeId={null}
        showGhostBlueprint={false}
        minGridSize={{ cols: 14, rows: 8 }}
        onChangeGridSize={vi.fn()}
        onSelectNode={vi.fn()}
        onMoveNode={vi.fn()}
        onStartConnect={vi.fn()}
        onUpgradeNode={vi.fn()}
        onPlaceNode={vi.fn()}
        onConnectNodes={vi.fn()}
        onDeleteNode={vi.fn()}
        onDeleteEdge={vi.fn()}
        onCancelTool={vi.fn()}
      />
    );
    expect(canvasHtml).toContain('Change grid size');
    expect(canvasHtml).toContain('50×20');
  });

  it('converts vertical mouse wheel scrolling on the service dock into horizontal scroll deltas', () => {
    // Vertical wheel down/up without Shift -> horizontal scroll right/left
    expect(computeHorizontalWheelDelta(0, 100, 0, 500)).toBe(100);
    expect(computeHorizontalWheelDelta(0, -100, 0, 500)).toBe(-100);
    // Line-mode vertical wheel (Firefox)
    expect(computeHorizontalWheelDelta(0, 3, 1, 500)).toBe(48);
    // Native horizontal swipe or Shift+wheel still respected
    expect(computeHorizontalWheelDelta(64, 4, 0, 500)).toBe(64);
    expect(computeHorizontalWheelDelta(0, 0, 0, 500)).toBe(0);
  });

  it('renders vertical left-attached BuildDock in logical build order with 2 columns for small lessons and 3 columns for larger lessons like L9', () => {
    const l1 = getMissionById('L1');
    const l5 = getMissionById('L5');
    const l9 = getMissionById('L9');

    expect(getDockColumnCount(orderServicesForBuildFlow(l1.unlockedKinds).length)).toBe(2);
    expect(getDockColumnCount(orderServicesForBuildFlow(l5.unlockedKinds).length)).toBe(2);
    expect(getDockColumnCount(orderServicesForBuildFlow(l9.unlockedKinds).length)).toBe(3);

    expect(orderServicesForBuildFlow(l9.unlockedKinds)).toEqual([
      'dns',
      'cdn',
      'gateway',
      'load_balancer',
      'app_server',
      'chunker',
      'queue',
      'transcoder',
      'cache',
      'sql_db',
      'read_replica',
      'shard_router',
      'sharded_db',
      'object_storage',
      'monitor',
    ]);

    const l1Html = renderToStaticMarkup(
      <BuildDock
        mission={l1}
        cloudProvider="generic"
        tool={{ mode: 'select' }}
        chaosOpen={false}
        activeChaosCount={0}
        nodes={createInitialSimulationState(l1, 'generic').nodes}
        onSetTool={vi.fn()}
        onToggleChaos={vi.fn()}
      />
    );
    expect(l1Html).toContain('data-dock-columns="2"');
    expect(l1Html).toContain('md:grid-cols-2');
    expect(l1Html).toContain('md:border-r');

    const l9Html = renderToStaticMarkup(
      <BuildDock
        mission={l9}
        cloudProvider="generic"
        tool={{ mode: 'select' }}
        chaosOpen={false}
        activeChaosCount={0}
        nodes={createInitialSimulationState(l9, 'generic').nodes}
        onSetTool={vi.fn()}
        onToggleChaos={vi.fn()}
      />
    );
    expect(l9Html).toContain('data-dock-columns="3"');
    expect(l9Html).toContain('md:grid-cols-3');
    // Confirm left-to-right build order inside rendered markup
    const dnsIdx = l9Html.indexOf('data-service-kind="dns"');
    const lbIdx = l9Html.indexOf('data-service-kind="load_balancer"');
    const appIdx = l9Html.indexOf('data-service-kind="app_server"');
    const queueIdx = l9Html.indexOf('data-service-kind="queue"');
    const cacheIdx = l9Html.indexOf('data-service-kind="cache"');
    const routerIdx = l9Html.indexOf('data-service-kind="shard_router"');
    const shardIdx = l9Html.indexOf('data-service-kind="sharded_db"');
    const monitorIdx = l9Html.indexOf('data-service-kind="monitor"');
    expect(dnsIdx).toBeGreaterThan(-1);
    expect(dnsIdx).toBeLessThan(lbIdx);
    expect(lbIdx).toBeLessThan(appIdx);
    expect(appIdx).toBeLessThan(queueIdx);
    expect(queueIdx).toBeLessThan(cacheIdx);
    expect(cacheIdx).toBeLessThan(routerIdx);
    expect(routerIdx).toBeLessThan(shardIdx);
    expect(shardIdx).toBeLessThan(monitorIdx);

    // Touch drag intent in vertical sidebar mode: vertical swipe scrolls, rightward swipe drags onto canvas
    expect(classifyDockDragIntent('touch', 2, 18, 220, 60, 'vertical', 200, 280)).toBe('scroll');
    expect(classifyDockDragIntent('touch', 16, 2, 220, 60, 'vertical', 240, 280)).toBe('drag');
    expect(classifyDockDragIntent('touch', 6, 4, 220, 60, 'vertical', 290, 280)).toBe('drag');
  });
});
