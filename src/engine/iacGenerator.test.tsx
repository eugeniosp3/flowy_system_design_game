import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { IacModal } from '../components/IacModal';
import { CLOUD_PROVIDER_LIST } from '../data/cloudProviders';
import { getMissionById } from '../data/missions';
import {
  generateIacForSetup,
  getIacStackOptions,
  type IacStackId,
} from './iacGenerator';
import { tokenizeIacLine } from './iacHighlight';
import { createCityNode, createInitialSimulationState } from './simulation';
import type { CloudProviderId } from '../types/game';

const mission = getMissionById('L3');

function makeSampleState(cloud: CloudProviderId) {
  const base = createInitialSimulationState(mission, cloud, false);
  const net = base.nodes[0];
  const lb = createCityNode({
    id: 'lb-1',
    kind: 'load_balancer',
    gridX: 3,
    gridY: 3,
    tier: 1,
    config: { lbMode: 'l4-network' },
  });
  const app = createCityNode({
    id: 'app-1',
    kind: 'app_server',
    gridX: 5,
    gridY: 3,
    tier: 2,
    config: { computeMode: 'serverless' },
  });
  const cache = createCityNode({
    id: 'cache-1',
    kind: 'cache',
    gridX: 7,
    gridY: 2,
    tier: 2,
    config: { cacheStrategy: 'write-through' },
  });
  const db = createCityNode({
    id: 'db-1',
    kind: 'sql_db',
    gridX: 9,
    gridY: 3,
    tier: 2,
    config: { storageEngine: 'lsm-tree', replicationMode: 'sync' },
  });

  return {
    ...base,
    nodes: [net, lb, app, cache, db],
    edges: [
      { id: 'e1', from: net.id, to: lb.id, utilization: 0.4, activePackets: 2 },
      { id: 'e2', from: lb.id, to: app.id, utilization: 0.4, activePackets: 2 },
      { id: 'e3', from: app.id, to: cache.id, utilization: 0.3, activePackets: 1 },
      { id: 'e4', from: cache.id, to: db.id, utilization: 0.2, activePackets: 1 },
    ],
  };
}

describe('Multi-cloud Infrastructure as Code generator', () => {
  const stackIds: IacStackId[] = ['terraform', 'pulumi', 'cloud-native', 'kubernetes'];

  it.each(CLOUD_PROVIDER_LIST.map(p => p.id))(
    'generates all 4 stacks with stack + provider comments for cloud "%s"',
    (cloud) => {
      const state = makeSampleState(cloud);
      const options = getIacStackOptions(cloud);
      expect(options).toHaveLength(4);

      for (const stackId of stackIds) {
        const result = generateIacForSetup(mission, state, stackId);
        expect(result.provider.cloudProvider).toBe(cloud);
        expect(result.resourceCount).toBe(4);
        expect(result.connectionCount).toBe(4);
        expect(result.code.length).toBeGreaterThan(200);
        // Explains what a stack is before the providers section
        if (result.stack.language !== 'json') {
          const stackIdx = result.code.indexOf('WHAT IS A STACK?');
          const providerIdx = result.code.indexOf('PROVIDERS');
          expect(stackIdx).toBeGreaterThan(-1);
          expect(providerIdx).toBeGreaterThan(stackIdx);
        } else {
          expect(result.code).toContain('_stackExplanation');
          expect(result.code).toContain('_providerExplanation');
        }
      }
    },
  );

  it('maps selected cloud providers and live component configs accurately in Terraform', () => {
    const aws = generateIacForSetup(mission, makeSampleState('aws'), 'terraform');
    expect(aws.code).toContain('hashicorp/aws');
    expect(aws.code).toContain('load_balancer_type = "network"');
    expect(aws.code).toContain('resource "aws_lambda_function"');
    expect(aws.code).toContain('multi_az       = true');
    expect(aws.code).toContain('lsm-tree');

    const gcp = generateIacForSetup(mission, makeSampleState('gcp'), 'terraform');
    expect(gcp.code).toContain('hashicorp/google');
    expect(gcp.code).toContain('google_sql_database_instance');
    expect(gcp.code).toContain('availability_type = "REGIONAL"');

    const azure = generateIacForSetup(mission, makeSampleState('azure'), 'terraform');
    expect(azure.code).toContain('hashicorp/azurerm');
    expect(azure.code).toContain('azurerm_postgresql_flexible_server');

    const vsb = generateIacForSetup(mission, makeSampleState('vercel-supabase'), 'terraform');
    expect(vsb.code).toContain('vercel/vercel');
    expect(vsb.code).toContain('supabase/supabase');
    expect(vsb.code).toContain('upstash_redis_database');

    const generic = generateIacForSetup(mission, makeSampleState('generic'), 'terraform');
    expect(generic.code).toContain('kreuzwerker/docker');
    expect(generic.code).toContain('docker_container');
  });

  it('renders IacModal with stack selector, stack/provider explanations, and active cloud code', () => {
    const gcpState = makeSampleState('gcp');
    const html = renderToStaticMarkup(
      <IacModal
        mission={mission}
        state={gcpState}
        onChangeCloud={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain('Infrastructure as Code (IaC)');
    expect(html).toContain('Terraform (HCL)');
    expect(html).toContain('Pulumi (TypeScript)');
    expect(html).toContain('GCP Config Connector');
    expect(html).toContain('Kubernetes (YAML)');
    expect(html).toContain('1. What is a Stack?');
    expect(html).toContain('2. Providers · GCP');
    expect(html).toContain('Google Cloud Provider (hashicorp/google)');
    expect(html).toContain('hashicorp/google');
    expect(html).toContain('data-iac-line="comment"');
    expect(html).toContain('data-iac-line="code"');
    expect(html).toContain('data-token="comment"');
    expect(html).toContain('data-token="keyword"');
    expect(html).toContain('data-token="string"');
  });

  it('tokenizes comments separately from keywords, keys, strings, and literals without breaking URLs in strings', () => {
    const hcl = tokenizeIacLine('  region = var.aws_region # Default: "us-east-1"', 'hcl');
    expect(hcl.some(t => t.kind === 'key' && t.text === 'region')).toBe(true);
    expect(hcl.some(t => t.kind === 'comment' && t.text.startsWith('# Default:'))).toBe(true);

    const tsUrl = tokenizeIacLine('const url = "https://example.com//path"; // live endpoint', 'typescript');
    expect(tsUrl.some(t => t.kind === 'keyword' && t.text === 'const')).toBe(true);
    expect(tsUrl.some(t => t.kind === 'string' && t.text === '"https://example.com//path"')).toBe(true);
    expect(tsUrl.some(t => t.kind === 'comment' && t.text === '// live endpoint')).toBe(true);

    const hclRes = tokenizeIacLine('resource "aws_db_instance" "sql_db" {', 'hcl');
    expect(hclRes[0]).toEqual({ kind: 'keyword', text: 'resource' });
    expect(hclRes.some(t => t.kind === 'string' && t.text === '"aws_db_instance"')).toBe(true);

    const jsonNote = tokenizeIacLine('  "_stackExplanation": "A stack is..."', 'json');
    expect(jsonNote).toEqual([{ kind: 'comment', text: '  "_stackExplanation": "A stack is..."' }]);

    const yamlBool = tokenizeIacLine('  multi_az: true # zero RPO', 'yaml');
    expect(yamlBool.some(t => t.kind === 'key' && t.text === 'multi_az')).toBe(true);
    expect(yamlBool.some(t => t.kind === 'literal' && t.text === 'true')).toBe(true);
    expect(yamlBool.some(t => t.kind === 'comment' && t.text === '# zero RPO')).toBe(true);
  });

  it('emits Shard Router resources across all 4 stacks and 5 cloud providers', () => {
    const l8 = getMissionById('L8');
    for (const cloud of CLOUD_PROVIDER_LIST.map((p) => p.id)) {
      const state = createInitialSimulationState(l8, cloud, true);
      for (const stackId of stackIds) {
        const result = generateIacForSetup(l8, state, stackId);
        expect(result.code).toContain('Shard Router');
        expect(result.code.toLowerCase()).toContain('shard_router'.replace('_', stackId === 'kubernetes' || cloud === 'gcp' || cloud === 'azure' ? '-' : '_').slice(0, 5));
      }
    }
  });
});
