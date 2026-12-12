import { describe, expect, it } from 'vitest';
import type { CityEdge, CityNode, NodeKind } from '../types/game';
import { createCityNode } from '../engine/simulation';
import { gridToScreen, TILE_SIZE, type CameraTransform, type ScreenPoint } from './isoMath';
import { computeDnsHandoffSignals, type PolylineLike } from './dnsHandoff';

function makeNode(
  id: string,
  kind: NodeKind,
  gridX: number,
  gridY: number,
  status: CityNode['status'] = 'healthy',
): CityNode {
  return {
    ...createCityNode({ id, kind, gridX, gridY }),
    status,
    health: status === 'down' ? 0 : 100,
    loadRatio: 0.25,
  };
}

function makeEdge(id: string, from: string, to: string): CityEdge {
  return {
    id,
    from,
    to,
    utilization: 0.2,
    activePackets: 1,
    severed: false,
  };
}

function makePolyline(points: ScreenPoint[]): PolylineLike {
  const cumLens: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cumLens.push(total);
  }
  return { points, cumLens, totalLen: total };
}

function buildRoute(a: CityNode, b: CityNode, cam: CameraTransform): PolylineLike {
  const pA = gridToScreen(a.gridX, a.gridY, 0, cam.originX, cam.originY, cam.zoom);
  const pB = gridToScreen(b.gridX, b.gridY, 0, cam.originX, cam.originY, cam.zoom);
  const halfW = 44 * cam.zoom;
  const dirX = b.gridX >= a.gridX ? 1 : -1;
  const start = { x: pA.x + dirX * halfW, y: pA.y };
  const end = { x: pB.x - dirX * halfW, y: pB.y };
  if (a.gridY === b.gridY) {
    return makePolyline([start, end]);
  }
  const midX = cam.originX + ((a.gridX + b.gridX) * 0.5 + 0.5) * TILE_SIZE * cam.zoom;
  return makePolyline([start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]);
}

describe('computeDnsHandoffSignals', () => {
  const cam: CameraTransform = { originX: 0, originY: 0, zoom: 1 };

  it('places an IP lookup cue before DNS and a Client handoff badge after DNS on straight chains', () => {
    const net = makeNode('net', 'internet', 1, 3);
    const dns = makeNode('dns', 'dns', 3, 3);
    const lb = makeNode('lb', 'load_balancer', 5, 3);
    const e1 = makeEdge('e1', 'net', 'dns');
    const e2 = makeEdge('e2', 'dns', 'lb');
    const routes = new Map<string, PolylineLike>([
      ['e1', buildRoute(net, dns, cam)],
      ['e2', buildRoute(dns, lb, cam)],
    ]);

    const { lookupBadges, clientBadges } = computeDnsHandoffSignals(
      [net, dns, lb],
      [e1, e2],
      routes,
      cam,
    );

    expect(lookupBadges).toHaveLength(1);
    expect(lookupBadges[0].edgeId).toBe('e1');
    expect(lookupBadges[0].label).toBe('⇄ IP');
    expect(lookupBadges[0].x).toBeCloseTo(2.5 * TILE_SIZE, 1);

    expect(clientBadges).toHaveLength(1);
    expect(clientBadges[0].dnsNodeId).toBe('dns');
    expect(clientBadges[0].label).toBe('CLIENT → IP');
    expect(clientBadges[0].x).toBeCloseTo(4.5 * TILE_SIZE, 1);
    expect(clientBadges[0].y).toBeCloseTo(3.5 * TILE_SIZE, 1);
    expect(clientBadges[0].anchorX).toBeUndefined();
    expect(clientBadges[0].targetCount).toBe(1);
  });

  it('deduplicates multi-branch DNS outputs to one Client badge right at the shared branch junction', () => {
    const net = makeNode('net', 'internet', 0, 3);
    const dns = makeNode('dns', 'dns', 2, 3);
    const cdn = makeNode('cdn', 'cdn', 4, 1);
    const lb = makeNode('lb', 'load_balancer', 4, 3);
    const e1 = makeEdge('e1', 'net', 'dns');
    const e2 = makeEdge('e2', 'dns', 'cdn');
    const e3 = makeEdge('e3', 'dns', 'lb');
    const routes = new Map<string, PolylineLike>([
      ['e1', buildRoute(net, dns, cam)],
      ['e2', buildRoute(dns, cdn, cam)],
      ['e3', buildRoute(dns, lb, cam)],
    ]);

    const { clientBadges } = computeDnsHandoffSignals(
      [net, dns, cdn, lb],
      [e1, e2, e3],
      routes,
      cam,
    );

    expect(clientBadges).toHaveLength(1);
    expect(clientBadges[0].targetCount).toBe(2);
    // Centered cleanly in empty column 3 where CDN rises and LB continues
    expect(clientBadges[0].x).toBeCloseTo(3.5 * TILE_SIZE, 1);
    expect(clientBadges[0].y).toBeCloseTo(3.5 * TILE_SIZE, 1);
  });

  it('lifts the Client badge cleanly above a tight 1-tile adjacent gap with an anchor stem', () => {
    const dns = makeNode('dns', 'dns', 3, 3);
    const lb = makeNode('lb', 'load_balancer', 4, 3);
    const e1 = makeEdge('e1', 'dns', 'lb');
    const routes = new Map<string, PolylineLike>([['e1', buildRoute(dns, lb, cam)]]);

    const { clientBadges } = computeDnsHandoffSignals([dns, lb], [e1], routes, cam);

    expect(clientBadges).toHaveLength(1);
    expect(clientBadges[0].label).toBe('CLIENT');
    expect(clientBadges[0].anchorX).toBeCloseTo(4 * TILE_SIZE, 1);
    expect(clientBadges[0].anchorY).toBeCloseTo(3.5 * TILE_SIZE, 1);
    expect(clientBadges[0].y).toBeLessThan(3.5 * TILE_SIZE - 42);
  });

  it('skips Client badges when DNS has no outgoing wires or when no DNS exists', () => {
    const net = makeNode('net', 'internet', 1, 3);
    const dns = makeNode('dns', 'dns', 3, 3);
    const app = makeNode('app', 'app_server', 5, 3);
    const eNetDns = makeEdge('e1', 'net', 'dns');
    const eNetApp = makeEdge('e2', 'net', 'app');

    const onlyIncoming = computeDnsHandoffSignals(
      [net, dns],
      [eNetDns],
      new Map([['e1', buildRoute(net, dns, cam)]]),
      cam,
    );
    expect(onlyIncoming.lookupBadges).toHaveLength(1);
    expect(onlyIncoming.clientBadges).toHaveLength(0);

    const noDns = computeDnsHandoffSignals(
      [net, app],
      [eNetApp],
      new Map([['e2', buildRoute(net, app, cam)]]),
      cam,
    );
    expect(noDns.lookupBadges).toHaveLength(0);
    expect(noDns.clientBadges).toHaveLength(0);
  });

  it('hides micro badges when zoomed far out and marks down DNS nodes cleanly', () => {
    const net = makeNode('net', 'internet', 1, 3);
    const dnsDown = makeNode('dns', 'dns', 3, 3, 'down');
    const lb = makeNode('lb', 'load_balancer', 5, 3);
    const e1 = makeEdge('e1', 'net', 'dns');
    const e2 = makeEdge('e2', 'dns', 'lb');

    const farCam: CameraTransform = { originX: 0, originY: 0, zoom: 0.3 };
    const farRoutes = new Map([
      ['e1', buildRoute(net, dnsDown, farCam)],
      ['e2', buildRoute(dnsDown, lb, farCam)],
    ]);
    const far = computeDnsHandoffSignals([net, dnsDown, lb], [e1, e2], farRoutes, farCam);
    expect(far.lookupBadges).toHaveLength(0);
    expect(far.clientBadges).toHaveLength(0);

    const normalRoutes = new Map([
      ['e1', buildRoute(net, dnsDown, cam)],
      ['e2', buildRoute(dnsDown, lb, cam)],
    ]);
    const normal = computeDnsHandoffSignals([net, dnsDown, lb], [e1, e2], normalRoutes, cam);
    expect(normal.clientBadges[0].isDown).toBe(true);
    expect(normal.lookupBadges[0].isDown).toBe(true);
  });
});
