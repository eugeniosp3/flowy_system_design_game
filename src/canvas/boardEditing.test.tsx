import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NodeInspector } from '../components/NodeInspector';
import { getMissionById } from '../data/missions';
import { createCityNode, createInitialSimulationState } from '../engine/simulation';
import { BoardMenu } from './BoardMenu';
import { canMoveBuilding } from './movement';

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
});
