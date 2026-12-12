import { CLOUD_PROVIDERS, getNodeDisplayMeta } from '../data/cloudProviders';
import { PLAIN_BUILDING_LABELS } from '../data/componentGuides';
import { NODE_CATALOG } from '../data/nodeCatalog';
import type {
  CityEdge,
  CityNode,
  CloudProviderId,
  MissionDefinition,
  NodeKind,
  SimulationState,
} from '../types/game';

export type IacStackId = 'terraform' | 'pulumi' | 'cloud-native' | 'kubernetes';

export interface IacStackOption {
  id: IacStackId;
  label: string;
  shortLabel: string;
  tagline: string;
  whatIsStack: string;
  stackNotes: string;
  filename: string;
  language: 'hcl' | 'typescript' | 'yaml' | 'bicep' | 'json';
  deployCommand: string;
}

export interface IacProviderSummary {
  cloudProvider: CloudProviderId;
  cloudName: string;
  providerLabel: string;
  whatIsProvider: string;
  providerPackage: string;
}

export interface GeneratedIacResult {
  stack: IacStackOption;
  provider: IacProviderSummary;
  resourceCount: number;
  connectionCount: number;
  code: string;
}

const WHAT_IS_A_STACK_PLAIN =
  'A stack is one complete, deployable instance of your infrastructure (such as dev, staging, or prod) tracked together in a state file so you can preview diffs, deploy safely, or rebuild the whole environment from code.';

const WHAT_IS_A_PROVIDER_PLAIN =
  'A provider is the plugin or SDK that translates your stack definitions into real API calls for your chosen cloud. Swapping the cloud changes the provider and resource types while keeping the same system design.';

const KIND_ORDER: readonly NodeKind[] = [
  'dns',
  'cdn',
  'gateway',
  'load_balancer',
  'app_server',
  'ws_gateway',
  'chunker',
  'queue',
  'transcoder',
  'fanout_worker',
  'cache',
  'sql_db',
  'read_replica',
  'shard_router',
  'sharded_db',
  'object_storage',
  'monitor',
];

interface CloudNativeDescriptor {
  label: string;
  shortLabel: string;
  filename: string;
  language: IacStackOption['language'];
  tagline: string;
  stackNotes: string;
  providerLabel: string;
  providerPackage: string;
  deployCommand: string;
}

const CLOUD_NATIVE_META: Record<CloudProviderId, CloudNativeDescriptor> = {
  generic: {
    label: 'Docker Compose',
    shortLabel: 'Compose',
    filename: 'docker-compose.yml',
    language: 'yaml',
    tagline: 'Vendor-neutral local & self-hosted multi-container stack',
    stackNotes:
      'Docker Compose defines every service, network, and dependency in one portable YAML file so you can run the architecture locally or on any Linux VM without cloud lock-in.',
    providerLabel: 'Docker Engine + Compose Specification (Vendor-Neutral)',
    providerPackage: 'compose-spec v2 (standard OCI container runtime)',
    deployCommand: 'docker compose up -d',
  },
  aws: {
    label: 'AWS CDK (TypeScript)',
    shortLabel: 'AWS CDK',
    filename: 'lib/system-design-stack.ts',
    language: 'typescript',
    tagline: 'AWS-native TypeScript constructs compiled to CloudFormation',
    stackNotes:
      'AWS CDK lets you compose high-level AWS constructs in TypeScript and synthesizes them into a transactional AWS CloudFormation stack with built-in rollback.',
    providerLabel: 'AWS CloudFormation via aws-cdk-lib',
    providerPackage: 'aws-cdk-lib (us-east-1)',
    deployCommand: 'npx cdk diff && npx cdk deploy',
  },
  gcp: {
    label: 'GCP Config Connector',
    shortLabel: 'Config Conn.',
    filename: 'gcp-stack.yaml',
    language: 'yaml',
    tagline: 'Google Cloud declarative KRM resources reconciled continuously',
    stackNotes:
      'Google Cloud Config Connector manages GCP services using Kubernetes-style YAML manifests that continuously reconcile your live Google Cloud project against Git.',
    providerLabel: 'Google Cloud Resource Manager (cnrm.cloud.google.com)',
    providerPackage: 'Config Connector CRDs (us-central1)',
    deployCommand: 'kubectl apply -f gcp-stack.yaml',
  },
  azure: {
    label: 'Azure Bicep',
    shortLabel: 'Bicep',
    filename: 'main.bicep',
    language: 'bicep',
    tagline: 'Azure-native declarative DSL compiled to ARM templates',
    stackNotes:
      'Azure Bicep is Microsoft’s concise native IaC language. It has zero external state file to host because Azure Resource Manager tracks deployments directly inside each resource group.',
    providerLabel: 'Azure Resource Manager (Microsoft.* namespaces)',
    providerPackage: 'Azure Bicep CLI + ARM (eastus)',
    deployCommand: 'az deployment group create --resource-group rg-system-design --template-file main.bicep',
  },
  'vercel-supabase': {
    label: 'Vercel + Supabase Config',
    shortLabel: 'Vercel+SB',
    filename: 'vercel-supabase-stack.json',
    language: 'json',
    tagline: 'Native Vercel routing & edge config paired with Supabase project specs',
    stackNotes:
      'Vercel and Supabase emphasize zero-boilerplate native config: vercel.json configures edge routes, Fluid Compute, and Firewall while Supabase CLI manages Postgres, Storage, and Realtime migrations.',
    providerLabel: 'Vercel CLI + Supabase CLI + Upstash REST',
    providerPackage: 'vercel.json + supabase/config.toml',
    deployCommand: 'supabase db push && vercel --prod',
  },
};

export function getIacStackOptions(cloudProvider: CloudProviderId): IacStackOption[] {
  const nativeMeta = CLOUD_NATIVE_META[cloudProvider];
  return [
    {
      id: 'terraform',
      label: 'Terraform (HCL)',
      shortLabel: 'Terraform',
      tagline: 'Declarative multi-cloud .tf blueprint with plan/apply diffs',
      whatIsStack: WHAT_IS_A_STACK_PLAIN,
      stackNotes:
        'Terraform reads declarative HCL files, compares them against your stack state file, and computes a safe execution plan before changing real cloud resources.',
      filename: 'main.tf',
      language: 'hcl',
      deployCommand: 'terraform init && terraform plan && terraform apply',
    },
    {
      id: 'pulumi',
      label: 'Pulumi (TypeScript)',
      shortLabel: 'Pulumi',
      tagline: 'Real TypeScript code with loops, types, and multi-cloud SDKs',
      whatIsStack: WHAT_IS_A_STACK_PLAIN,
      stackNotes:
        'Pulumi models your stack as a TypeScript program. Each Pulumi stack (dev, staging, prod) keeps isolated config and state while letting you reuse normal functions and types.',
      filename: 'index.ts',
      language: 'typescript',
      deployCommand: 'pulumi preview && pulumi up',
    },
    {
      id: 'cloud-native',
      label: nativeMeta.label,
      shortLabel: nativeMeta.shortLabel,
      tagline: nativeMeta.tagline,
      whatIsStack: WHAT_IS_A_STACK_PLAIN,
      stackNotes: nativeMeta.stackNotes,
      filename: nativeMeta.filename,
      language: nativeMeta.language,
      deployCommand: nativeMeta.deployCommand,
    },
    {
      id: 'kubernetes',
      label: 'Kubernetes (YAML)',
      shortLabel: 'Kubernetes',
      tagline: 'Cloud-portable container manifests with cloud ingress annotations',
      whatIsStack: WHAT_IS_A_STACK_PLAIN,
      stackNotes:
        'A Kubernetes stack groups Deployments, Services, Ingresses, and StatefulSets in one namespace so the same topology runs on EKS (AWS), GKE (GCP), AKS (Azure), or bare metal.',
      filename: 'k8s/system-stack.yaml',
      language: 'yaml',
      deployCommand: 'kubectl apply -f k8s/system-stack.yaml',
    },
  ];
}

export function getIacProviderSummary(
  stackId: IacStackId,
  cloudProvider: CloudProviderId,
): IacProviderSummary {
  const cloud = CLOUD_PROVIDERS[cloudProvider];
  const nativeMeta = CLOUD_NATIVE_META[cloudProvider];

  if (stackId === 'cloud-native') {
    return {
      cloudProvider,
      cloudName: cloud.name,
      providerLabel: nativeMeta.providerLabel,
      whatIsProvider: WHAT_IS_A_PROVIDER_PLAIN,
      providerPackage: nativeMeta.providerPackage,
    };
  }

  if (stackId === 'kubernetes') {
    const k8sProviders: Record<CloudProviderId, { label: string; pkg: string }> = {
      generic: {
        label: 'Standard Kubernetes + NGINX Ingress Controller',
        pkg: 'kubernetes v1.31 + ingress-nginx',
      },
      aws: {
        label: 'Amazon EKS + AWS Load Balancer Controller',
        pkg: 'eks.amazonaws.com + alb.ingress.kubernetes.io',
      },
      gcp: {
        label: 'Google GKE + GCE Ingress / Gateway API',
        pkg: 'container.googleapis.com + gke-l7-global-external-managed',
      },
      azure: {
        label: 'Azure AKS + Application Gateway Ingress (AGIC)',
        pkg: 'Microsoft.ContainerService/managedClusters + azure/application-gateway',
      },
      'vercel-supabase': {
        label: 'Kubernetes Workloads + External Vercel Edge & Supabase Postgres',
        pkg: 'kubernetes v1.31 + ExternalName services (Vercel / Supabase)',
      },
    };
    return {
      cloudProvider,
      cloudName: cloud.name,
      providerLabel: k8sProviders[cloudProvider].label,
      whatIsProvider: WHAT_IS_A_PROVIDER_PLAIN,
      providerPackage: k8sProviders[cloudProvider].pkg,
    };
  }

  if (stackId === 'pulumi') {
    const pulumiProviders: Record<CloudProviderId, { label: string; pkg: string }> = {
      generic: {
        label: 'Pulumi Docker Provider (Vendor-Neutral)',
        pkg: '@pulumi/docker',
      },
      aws: {
        label: 'Pulumi AWS Provider',
        pkg: '@pulumi/aws (region: us-east-1)',
      },
      gcp: {
        label: 'Pulumi Google Cloud Provider',
        pkg: '@pulumi/gcp (region: us-central1)',
      },
      azure: {
        label: 'Pulumi Azure Native Provider',
        pkg: '@pulumi/azure-native (location: eastus)',
      },
      'vercel-supabase': {
        label: 'Pulumi Vercel + Supabase + Upstash Providers',
        pkg: '@pulumiverse/vercel, @supabase/pulumi, @upstash/pulumi',
      },
    };
    return {
      cloudProvider,
      cloudName: cloud.name,
      providerLabel: pulumiProviders[cloudProvider].label,
      whatIsProvider: WHAT_IS_A_PROVIDER_PLAIN,
      providerPackage: pulumiProviders[cloudProvider].pkg,
    };
  }

  // Terraform providers
  const tfProviders: Record<CloudProviderId, { label: string; pkg: string }> = {
    generic: {
      label: 'Docker Provider (kreuzwerker/docker · Vendor-Neutral)',
      pkg: 'kreuzwerker/docker ~> 3.0',
    },
    aws: {
      label: 'AWS Provider (hashicorp/aws)',
      pkg: 'hashicorp/aws ~> 5.80 (region = "us-east-1")',
    },
    gcp: {
      label: 'Google Cloud Provider (hashicorp/google)',
      pkg: 'hashicorp/google ~> 6.15 (region = "us-central1")',
    },
    azure: {
      label: 'AzureRM Provider (hashicorp/azurerm)',
      pkg: 'hashicorp/azurerm ~> 4.15 (location = "eastus")',
    },
    'vercel-supabase': {
      label: 'Vercel + Supabase + Upstash Providers',
      pkg: 'vercel/vercel ~> 2.0, supabase/supabase ~> 1.4, upstash/upstash ~> 1.5',
    },
  };

  return {
    cloudProvider,
    cloudName: cloud.name,
    providerLabel: tfProviders[cloudProvider].label,
    whatIsProvider: WHAT_IS_A_PROVIDER_PLAIN,
    providerPackage: tfProviders[cloudProvider].pkg,
  };
}

interface IndexedNode {
  node: CityNode;
  slug: string;
  camelName: string;
  ordinal: number;
  serviceName: string;
  plainLabel: string;
  upstreamSlugs: string[];
  downstreamSlugs: string[];
  configNotes: string[];
}

function toCamelCase(slug: string): string {
  return slug.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

function describeNodeConfigs(node: CityNode): string[] {
  const notes: string[] = [`Tier Lv ${node.tier}`];
  const c = node.config;
  if (node.kind === 'sql_db' || node.kind === 'sharded_db') {
    const engine = c.storageEngine ?? (node.kind === 'sql_db' ? 'b-tree' : 'lsm-tree');
    notes.push(`Storage engine: ${engine === 'b-tree' ? 'B-Tree (read-optimized)' : 'LSM-Tree (write-optimized)'}`);
  }
  if (node.kind === 'sql_db') {
    const rep = c.replicationMode ?? 'async';
    notes.push(`Replication: ${rep === 'sync' ? 'Synchronous (zero RPO)' : 'Asynchronous (low write latency)'}`);
  }
  if (node.kind === 'shard_router') {
    const mode = c.shardRouterMode ?? 'proxy-router';
    notes.push(`Routing layer: ${mode === 'smart-client' ? 'App-Side Smart Driver (in-process hash ring)' : 'Dedicated Proxy (Vitess VTGate / Citus / ProxySQL)'}`);
  }
  if (node.kind === 'sharded_db') {
    const shard = c.shardMode ?? 'consistent-hash';
    notes.push(`Partitioning: ${shard === 'consistent-hash' ? 'Consistent Hashing' : 'Key-Range'} (${c.shardCount ?? 4} shards)`);
  }
  if (node.kind === 'load_balancer') {
    const mode = c.lbMode ?? 'l7-application';
    notes.push(`Layer: ${mode === 'l7-application' ? 'L7 Application (HTTP/URL)' : 'L4 Network (TCP/UDP)'}`);
  }
  if (node.kind === 'app_server') {
    const mode = c.computeMode ?? 'containers';
    notes.push(`Runtime: ${mode === 'serverless' ? 'On-Demand Serverless' : 'Always-On Containers'}`);
  }
  if (node.kind === 'cache') {
    const mode = c.cacheStrategy ?? 'cache-aside';
    notes.push(`Cache pattern: ${mode}`);
  }
  if (node.kind === 'gateway') {
    const mode = c.gatewayMode ?? 'token-bucket';
    notes.push(`Rate limiter: ${mode} (${c.rateLimitRps ?? 450} req/s)`);
  }
  if (node.kind === 'queue') {
    const mode = c.queueMode ?? 'task-queue';
    notes.push(`Broker style: ${mode === 'event-log' ? 'Replayable Event Log' : 'Job Queue'}`);
  }
  if (node.kind === 'chunker') {
    const mode = c.chunkMode ?? 'multipart-tus';
    notes.push(`Split mode: ${mode === 'gop-video' ? 'GOP Video Segments' : 'Multipart / TUS'}`);
  }
  return notes;
}

function indexArchitecture(
  nodes: readonly CityNode[],
  edges: readonly CityEdge[],
  cloudProvider: CloudProviderId,
): IndexedNode[] {
  const infraNodes = nodes
    .filter(node => !NODE_CATALOG[node.kind].isSource)
    .sort((a, b) => {
      const ka = KIND_ORDER.indexOf(a.kind);
      const kb = KIND_ORDER.indexOf(b.kind);
      if (ka !== kb) return ka - kb;
      if (a.gridX !== b.gridX) return a.gridX - b.gridX;
      return a.gridY - b.gridY;
    });

  const kindTotals = new Map<NodeKind, number>();
  for (const node of infraNodes) {
    kindTotals.set(node.kind, (kindTotals.get(node.kind) ?? 0) + 1);
  }

  const kindCounters = new Map<NodeKind, number>();
  const slugById = new Map<string, string>();
  for (const node of nodes) {
    if (NODE_CATALOG[node.kind].isSource) {
      slugById.set(node.id, node.kind === 'celebrity_source' ? 'viral_traffic' : 'public_internet');
    }
  }

  const baseList = infraNodes.map(node => {
    const ordinal = (kindCounters.get(node.kind) ?? 0) + 1;
    kindCounters.set(node.kind, ordinal);
    const total = kindTotals.get(node.kind) ?? 1;
    const slug = total > 1 ? `${node.kind}_${ordinal}` : node.kind;
    slugById.set(node.id, slug);
    const meta = getNodeDisplayMeta(node.kind, cloudProvider);
    return {
      node,
      slug,
      camelName: toCamelCase(slug),
      ordinal,
      serviceName: meta.serviceName,
      plainLabel: PLAIN_BUILDING_LABELS[node.kind],
      configNotes: describeNodeConfigs(node),
    };
  });

  return baseList.map(item => {
    const upstreamSlugs = edges
      .filter(e => e.to === item.node.id)
      .map(e => slugById.get(e.from))
      .filter((s): s is string => Boolean(s));
    const downstreamSlugs = edges
      .filter(e => e.from === item.node.id)
      .map(e => slugById.get(e.to))
      .filter((s): s is string => Boolean(s));
    return {
      ...item,
      upstreamSlugs,
      downstreamSlugs,
    };
  });
}

function tierSku(cloud: CloudProviderId, tier: 1 | 2 | 3, family: 'compute' | 'db' | 'cache'): string {
  const table: Record<CloudProviderId, Record<'compute' | 'db' | 'cache', [string, string, string]>> = {
    generic: {
      compute: ['0.5 vCPU / 512MB', '1 vCPU / 1GB', '2 vCPU / 2GB'],
      db: ['2 vCPU / 4GB RAM', '4 vCPU / 16GB RAM', '8 vCPU / 32GB RAM'],
      cache: ['1GB RAM', '4GB RAM', '16GB RAM'],
    },
    aws: {
      compute: ['512 CPU / 1024 MiB', '1024 CPU / 2048 MiB', '2048 CPU / 4096 MiB'],
      db: ['db.t4g.medium', 'db.r6g.large', 'db.r6g.2xlarge'],
      cache: ['cache.t4g.small', 'cache.r6g.large', 'cache.r6g.xlarge'],
    },
    gcp: {
      compute: ['1 vCPU / 512Mi', '2 vCPU / 1Gi', '4 vCPU / 2Gi'],
      db: ['db-custom-2-7680', 'db-custom-4-15360', 'db-custom-8-32768'],
      cache: ['1 GB BASIC', '4 GB STANDARD_HA', '16 GB STANDARD_HA'],
    },
    azure: {
      compute: ['0.5 vCPU / 1Gi', '1.0 vCPU / 2Gi', '2.0 vCPU / 4Gi'],
      db: ['Standard_B2ms', 'Standard_D4s_v3', 'Standard_D8s_v3'],
      cache: ['Basic C1', 'Standard C2', 'Premium P2'],
    },
    'vercel-supabase': {
      compute: ['1024 MB Fluid', '2048 MB Fluid', '3008 MB Fluid'],
      db: ['Micro (1GB RAM)', 'Medium (4GB RAM)', 'Large (8GB RAM)'],
      cache: ['Pay-as-you-go', 'Pro 2K', 'Pro 10K'],
    },
  };
  return table[cloud][family][tier - 1];
}

function formatWiringComment(item: IndexedNode): string {
  const parts: string[] = [];
  if (item.upstreamSlugs.length > 0) parts.push(`receives from [${item.upstreamSlugs.join(', ')}]`);
  if (item.downstreamSlugs.length > 0) parts.push(`sends to [${item.downstreamSlugs.join(', ')}]`);
  return parts.length > 0 ? parts.join(' -> ') : 'not wired yet';
}

// ============================================================================
// 1. TERRAFORM (HCL)
// ============================================================================

function terraformProvidersBlock(cloud: CloudProviderId): string[] {
  switch (cloud) {
    case 'aws':
      return [
        'terraform {',
        '  required_version = ">= 1.9.0"',
        '  required_providers {',
        '    aws = {',
        '      source  = "hashicorp/aws"',
        '      version = "~> 5.80"',
        '    }',
        '  }',
        '}',
        '',
        'provider "aws" {',
        '  region = var.aws_region # Default: "us-east-1"',
        '}',
        '',
        'variable "aws_region" { default = "us-east-1" }',
        'variable "environment" { default = "prod" }',
      ];
    case 'gcp':
      return [
        'terraform {',
        '  required_version = ">= 1.9.0"',
        '  required_providers {',
        '    google = {',
        '      source  = "hashicorp/google"',
        '      version = "~> 6.15"',
        '    }',
        '  }',
        '}',
        '',
        'provider "google" {',
        '  project = var.gcp_project_id',
        '  region  = var.gcp_region # Default: "us-central1"',
        '}',
        '',
        'variable "gcp_project_id" { default = "system-design-lab" }',
        'variable "gcp_region" { default = "us-central1" }',
      ];
    case 'azure':
      return [
        'terraform {',
        '  required_version = ">= 1.9.0"',
        '  required_providers {',
        '    azurerm = {',
        '      source  = "hashicorp/azurerm"',
        '      version = "~> 4.15"',
        '    }',
        '  }',
        '}',
        '',
        'provider "azurerm" {',
        '  features {}',
        '}',
        '',
        'resource "azurerm_resource_group" "stack" {',
        '  name     = "rg-system-design-prod"',
        '  location = "eastus"',
        '}',
      ];
    case 'vercel-supabase':
      return [
        'terraform {',
        '  required_version = ">= 1.9.0"',
        '  required_providers {',
        '    vercel   = { source = "vercel/vercel", version = "~> 2.0" }',
        '    supabase = { source = "supabase/supabase", version = "~> 1.4" }',
        '    upstash  = { source = "upstash/upstash", version = "~> 1.5" }',
        '  }',
        '}',
        '',
        'provider "vercel" {}   # Reads VERCEL_API_TOKEN from environment',
        'provider "supabase" {} # Reads SUPABASE_ACCESS_TOKEN from environment',
        'provider "upstash" {}  # Reads UPSTASH_API_KEY from environment',
      ];
    case 'generic':
    default:
      return [
        'terraform {',
        '  required_version = ">= 1.9.0"',
        '  required_providers {',
        '    docker = {',
        '      source  = "kreuzwerker/docker"',
        '      version = "~> 3.0"',
        '    }',
        '  }',
        '}',
        '',
        'provider "docker" {} # Vendor-neutral OCI container runtime',
        '',
        'resource "docker_network" "app_net" {',
        '  name = "system_design_stack_net"',
        '}',
      ];
  }
}

function terraformResourceForNode(item: IndexedNode, cloud: CloudProviderId): string[] {
  const { node, slug, serviceName, plainLabel, configNotes } = item;
  const header = [
    `# ${plainLabel} (${serviceName})`,
    `# Config: ${configNotes.join(' | ')}`,
    `# Wiring: ${formatWiringComment(item)}`,
  ];

  if (cloud === 'aws') {
    switch (node.kind) {
      case 'dns':
        return [...header, `resource "aws_route53_zone" "${slug}" {`, `  name = "app.example.com"`, `}`];
      case 'cdn':
        return [
          ...header,
          `resource "aws_cloudfront_distribution" "${slug}" {`,
          `  enabled     = true`,
          `  price_class = "${node.tier >= 3 ? 'PriceClass_All' : node.tier === 2 ? 'PriceClass_200' : 'PriceClass_100'}"`,
          `  default_cache_behavior { viewer_protocol_policy = "redirect-to-https" }`,
          `}`,
        ];
      case 'gateway':
        return [
          ...header,
          `resource "aws_apigatewayv2_api" "${slug}" {`,
          `  name          = "${slug}"`,
          `  protocol_type = "HTTP"`,
          `}`,
          `resource "aws_wafv2_web_acl" "${slug}_waf" {`,
          `  name  = "${slug}-rate-limit"`,
          `  scope = "REGIONAL" # Rate limiter: ${node.config.gatewayMode ?? 'token-bucket'}`,
          `}`,
        ];
      case 'load_balancer':
        return [
          ...header,
          `resource "aws_lb" "${slug}" {`,
          `  name               = "${slug.replaceAll('_', '-')}"`,
          `  load_balancer_type = "${(node.config.lbMode ?? 'l7-application') === 'l4-network' ? 'network' : 'application'}"`,
          `}`,
        ];
      case 'app_server':
        return (node.config.computeMode ?? 'containers') === 'serverless'
          ? [
              ...header,
              `resource "aws_lambda_function" "${slug}" {`,
              `  function_name = "${slug}"`,
              `  runtime       = "nodejs22.x"`,
              `  memory_size   = ${node.tier === 3 ? 2048 : node.tier === 2 ? 1024 : 512}`,
              `}`,
            ]
          : [
              ...header,
              `resource "aws_ecs_service" "${slug}" {`,
              `  name          = "${slug}"`,
              `  launch_type   = "FARGATE" # Sizing: ${tierSku('aws', node.tier, 'compute')}`,
              `  desired_count = ${node.tier}`,
              `}`,
            ];
      case 'ws_gateway':
        return [
          ...header,
          `resource "aws_apigatewayv2_api" "${slug}" {`,
          `  name          = "${slug}"`,
          `  protocol_type = "WEBSOCKET"`,
          `}`,
        ];
      case 'chunker':
        return [
          ...header,
          `resource "aws_lambda_function" "${slug}" {`,
          `  function_name = "${slug}"`,
          `  environment { variables = { SPLIT_MODE = "${node.config.chunkMode ?? 'multipart-tus'}" } }`,
          `}`,
        ];
      case 'transcoder':
        return [
          ...header,
          `resource "aws_media_convert_queue" "${slug}" {`,
          `  name         = "${slug}"`,
          `  pricing_plan = "${node.tier >= 2 ? 'RESERVED' : 'ON_DEMAND'}"`,
          `}`,
        ];
      case 'fanout_worker':
        return [
          ...header,
          `resource "aws_ecs_service" "${slug}" {`,
          `  name          = "${slug}"`,
          `  desired_count = ${node.tier * 2}`,
          `}`,
        ];
      case 'queue':
        return (node.config.queueMode ?? 'task-queue') === 'event-log'
          ? [
              ...header,
              `resource "aws_msk_cluster" "${slug}" {`,
              `  cluster_name           = "${slug}"`,
              `  number_of_broker_nodes = ${node.tier * 2}`,
              `}`,
            ]
          : [
              ...header,
              `resource "aws_sqs_queue" "${slug}" {`,
              `  name                       = "${slug}.fifo"`,
              `  fifo_queue                 = true`,
              `  visibility_timeout_seconds = 60`,
              `}`,
            ];
      case 'cache':
        return [
          ...header,
          `resource "aws_elasticache_cluster" "${slug}" {`,
          `  cluster_id      = "${slug.replaceAll('_', '-')}"`,
          `  engine          = "valkey"`,
          `  node_type       = "${tierSku('aws', node.tier, 'cache')}"`,
          `  num_cache_nodes = 1 # Pattern: ${node.config.cacheStrategy ?? 'cache-aside'}`,
          `}`,
        ];
      case 'sql_db':
        return [
          ...header,
          `resource "aws_db_instance" "${slug}" {`,
          `  identifier     = "${slug.replaceAll('_', '-')}"`,
          `  engine         = "${(node.config.storageEngine ?? 'b-tree') === 'lsm-tree' ? 'mysql' : 'postgres'}" # Engine: ${node.config.storageEngine ?? 'b-tree'}`,
          `  instance_class = "${tierSku('aws', node.tier, 'db')}"`,
          `  multi_az       = ${(node.config.replicationMode ?? 'async') === 'sync'}`,
          `}`,
        ];
      case 'read_replica':
        return [
          ...header,
          `resource "aws_db_instance" "${slug}" {`,
          `  identifier          = "${slug.replaceAll('_', '-')}"`,
          `  replicate_source_db = aws_db_instance.sql_db.identifier`,
          `  instance_class      = "${tierSku('aws', node.tier, 'db')}"`,
          `}`,
        ];
      case 'shard_router':
        return [
          ...header,
          `resource "aws_ecs_service" "${slug}" {`,
          `  name          = "${slug}"`,
          `  launch_type   = "FARGATE" # ${node.config.shardRouterMode === 'smart-client' ? 'Smart-client sidecar/library config' : 'Vitess VTGate / ProxySQL shard proxy'}`,
          `  desired_count = ${Math.max(2, node.tier)}`,
          `}`,
        ];
      case 'sharded_db':
        return [
          ...header,
          `resource "aws_dynamodb_table" "${slug}" {`,
          `  name         = "${slug}"`,
          `  billing_mode = "PAY_PER_REQUEST" # Strategy: ${node.config.shardMode ?? 'consistent-hash'}, ${node.config.storageEngine ?? 'lsm-tree'}`,
          `  hash_key     = "partition_key"`,
          `}`,
        ];
      case 'object_storage':
        return [
          ...header,
          `resource "aws_s3_bucket" "${slug}" {`,
          `  bucket_prefix = "${slug.replaceAll('_', '-')}-"`,
          `}`,
        ];
      case 'monitor':
        return [
          ...header,
          `resource "aws_cloudwatch_metric_alarm" "${slug}" {`,
          `  alarm_name          = "${slug}-auto-heal"`,
          `  comparison_operator = "GreaterThanThreshold"`,
          `  threshold           = 85`,
          `}`,
        ];
      default:
        return header;
    }
  }

  if (cloud === 'gcp') {
    switch (node.kind) {
      case 'dns':
        return [...header, `resource "google_dns_managed_zone" "${slug}" {`, `  name     = "${slug.replaceAll('_', '-')}"`, `  dns_name = "app.example.com."`, `}`];
      case 'cdn':
        return [...header, `resource "google_compute_backend_bucket" "${slug}" {`, `  name       = "${slug.replaceAll('_', '-')}"`, `  enable_cdn = true`, `}`];
      case 'gateway':
        return [...header, `resource "google_compute_security_policy" "${slug}" {`, `  name = "${slug.replaceAll('_', '-')}" # Cloud Armor · ${node.config.gatewayMode ?? 'token-bucket'}`, `}`];
      case 'load_balancer':
        return [...header, `resource "google_compute_forwarding_rule" "${slug}" {`, `  name                  = "${slug.replaceAll('_', '-')}"`, `  load_balancing_scheme = "${(node.config.lbMode ?? 'l7-application') === 'l4-network' ? 'EXTERNAL' : 'EXTERNAL_MANAGED'}"`, `}`];
      case 'app_server':
      case 'ws_gateway':
      case 'chunker':
      case 'fanout_worker':
        return [
          ...header,
          `resource "google_cloud_run_v2_service" "${slug}" {`,
          `  name     = "${slug.replaceAll('_', '-')}"`,
          `  location = var.gcp_region # Sizing: ${tierSku('gcp', node.tier, 'compute')}`,
          `}`,
        ];
      case 'transcoder':
        return [...header, `resource "google_transcoder_job_template" "${slug}" {`, `  job_template_id = "${slug.replaceAll('_', '-')}"`, `  location        = var.gcp_region`, `}`];
      case 'queue':
        return [...header, `resource "google_pubsub_topic" "${slug}" {`, `  name = "${slug.replaceAll('_', '-')}" # Style: ${node.config.queueMode ?? 'task-queue'}`, `}`];
      case 'cache':
        return [...header, `resource "google_redis_instance" "${slug}" {`, `  name           = "${slug.replaceAll('_', '-')}"`, `  tier           = "${node.tier >= 2 ? 'STANDARD_HA' : 'BASIC'}"`, `  memory_size_gb = ${node.tier === 3 ? 16 : node.tier === 2 ? 4 : 1}`, `}`];
      case 'sql_db':
        return [
          ...header,
          `resource "google_sql_database_instance" "${slug}" {`,
          `  name             = "${slug.replaceAll('_', '-')}"`,
          `  database_version = "POSTGRES_16"`,
          `  settings {`,
          `    tier              = "${tierSku('gcp', node.tier, 'db')}"`,
          `    availability_type = "${(node.config.replicationMode ?? 'async') === 'sync' ? 'REGIONAL' : 'ZONAL'}"`,
          `  }`,
          `}`,
        ];
      case 'read_replica':
        return [
          ...header,
          `resource "google_sql_database_instance" "${slug}" {`,
          `  name                 = "${slug.replaceAll('_', '-')}"`,
          `  master_instance_name = google_sql_database_instance.sql_db.name`,
          `  settings { tier = "${tierSku('gcp', node.tier, 'db')}" }`,
          `}`,
        ];
      case 'shard_router':
        return [
          ...header,
          `resource "google_cloud_run_v2_service" "${slug}" {`,
          `  name     = "${slug.replaceAll('_', '-')}"`,
          `  location = var.gcp_region # Shard proxy (${node.config.shardRouterMode ?? 'proxy-router'})`,
          `}`,
        ];
      case 'sharded_db':
        return [
          ...header,
          `resource "google_spanner_instance" "${slug}" {`,
          `  config           = "regional-us-central1"`,
          `  display_name     = "${slug}"`,
          `  processing_units = ${node.tier * 1000} # ${node.config.shardMode ?? 'consistent-hash'} · ${node.config.storageEngine ?? 'lsm-tree'}`,
          `}`,
        ];
      case 'object_storage':
        return [...header, `resource "google_storage_bucket" "${slug}" {`, `  name     = "${slug.replaceAll('_', '-')}-bucket"`, `  location = "US"`, `}`];
      case 'monitor':
        return [...header, `resource "google_monitoring_alert_policy" "${slug}" {`, `  display_name = "${slug}-auto-heal"`, `  combiner     = "OR"`, `}`];
      default:
        return header;
    }
  }

  if (cloud === 'azure') {
    switch (node.kind) {
      case 'dns':
        return [...header, `resource "azurerm_dns_zone" "${slug}" {`, `  name                = "app.example.com"`, `  resource_group_name = azurerm_resource_group.stack.name`, `}`];
      case 'cdn':
        return [...header, `resource "azurerm_cdn_frontdoor_profile" "${slug}" {`, `  name                = "${slug.replaceAll('_', '-')}"`, `  resource_group_name = azurerm_resource_group.stack.name`, `  sku_name            = "${node.tier >= 2 ? 'Premium_AzureFrontDoor' : 'Standard_AzureFrontDoor'}"`, `}`];
      case 'gateway':
        return [...header, `resource "azurerm_api_management" "${slug}" {`, `  name                = "${slug.replaceAll('_', '-')}"`, `  resource_group_name = azurerm_resource_group.stack.name`, `  location            = azurerm_resource_group.stack.location`, `  sku_name            = "Standard_${node.tier}"`, `}`];
      case 'load_balancer':
        return (node.config.lbMode ?? 'l7-application') === 'l4-network'
          ? [...header, `resource "azurerm_lb" "${slug}" {`, `  name                = "${slug.replaceAll('_', '-')}"`, `  location            = azurerm_resource_group.stack.location`, `  resource_group_name = azurerm_resource_group.stack.name`, `  sku                 = "Standard"`, `}`]
          : [...header, `resource "azurerm_application_gateway" "${slug}" {`, `  name                = "${slug.replaceAll('_', '-')}"`, `  location            = azurerm_resource_group.stack.location`, `  resource_group_name = azurerm_resource_group.stack.name`, `}`];
      case 'app_server':
      case 'ws_gateway':
      case 'chunker':
      case 'transcoder':
      case 'fanout_worker':
        return [...header, `resource "azurerm_container_app" "${slug}" {`, `  name                = "${slug.replaceAll('_', '-')}"`, `  resource_group_name = azurerm_resource_group.stack.name`, `  revision_mode       = "Single" # Sizing: ${tierSku('azure', node.tier, 'compute')}`, `}`];
      case 'queue':
        return (node.config.queueMode ?? 'task-queue') === 'event-log'
          ? [...header, `resource "azurerm_eventhub" "${slug}" {`, `  name                = "${slug.replaceAll('_', '-')}"`, `  resource_group_name = azurerm_resource_group.stack.name`, `  partition_count     = ${node.tier * 4}`, `}`]
          : [...header, `resource "azurerm_servicebus_queue" "${slug}" {`, `  name = "${slug.replaceAll('_', '-')}"`, `}`];
      case 'cache':
        return [...header, `resource "azurerm_redis_cache" "${slug}" {`, `  name                = "${slug.replaceAll('_', '-')}"`, `  location            = azurerm_resource_group.stack.location`, `  resource_group_name = azurerm_resource_group.stack.name`, `  sku_name            = "${node.tier === 3 ? 'Premium' : node.tier === 2 ? 'Standard' : 'Basic'}"`, `}`];
      case 'sql_db':
      case 'read_replica':
        return [
          ...header,
          `resource "azurerm_postgresql_flexible_server" "${slug}" {`,
          `  name                = "${slug.replaceAll('_', '-')}"`,
          `  location            = azurerm_resource_group.stack.location`,
          `  resource_group_name = azurerm_resource_group.stack.name`,
          `  sku_name            = "${tierSku('azure', node.tier, 'db')}"`,
          node.kind === 'read_replica'
            ? `  create_mode         = "Replica"`
            : `  # Replication: ${node.config.replicationMode ?? 'async'} · Engine: ${node.config.storageEngine ?? 'b-tree'}`,
          `}`,
        ];
      case 'shard_router':
        return [
          ...header,
          `resource "azurerm_container_app" "${slug}" {`,
          `  name                = "${slug.replaceAll('_', '-')}"`,
          `  resource_group_name = azurerm_resource_group.stack.name`,
          `  revision_mode       = "Single" # Citus Coordinator / Proxy (${node.config.shardRouterMode ?? 'proxy-router'})`,
          `}`,
        ];
      case 'sharded_db':
        return [...header, `resource "azurerm_cosmosdb_account" "${slug}" {`, `  name                = "${slug.replaceAll('_', '-')}"`, `  location            = azurerm_resource_group.stack.location`, `  resource_group_name = azurerm_resource_group.stack.name`, `  offer_type          = "Standard"`, `}`];
      case 'object_storage':
        return [...header, `resource "azurerm_storage_account" "${slug}" {`, `  name                     = "${slug.replaceAll('_', '')}sa"`, `  resource_group_name      = azurerm_resource_group.stack.name`, `  location                 = azurerm_resource_group.stack.location`, `  account_tier             = "Standard"`, `  account_replication_type = "ZRS"`, `}`];
      case 'monitor':
        return [...header, `resource "azurerm_application_insights" "${slug}" {`, `  name                = "${slug.replaceAll('_', '-')}"`, `  location            = azurerm_resource_group.stack.location`, `  resource_group_name = azurerm_resource_group.stack.name`, `  application_type    = "web"`, `}`];
      default:
        return header;
    }
  }

  if (cloud === 'vercel-supabase') {
    switch (node.kind) {
      case 'dns':
        return [...header, `resource "vercel_dns_record" "${slug}" {`, `  domain = "example.com"`, `  type   = "CNAME"`, `  value  = "cname.vercel-dns.com"`, `}`];
      case 'cdn':
      case 'gateway':
      case 'load_balancer':
      case 'app_server':
        return [
          ...header,
          `resource "vercel_project" "${slug}" {`,
          `  name      = "${slug.replaceAll('_', '-')}"`,
          `  framework = "nextjs" # ${serviceName} (${tierSku('vercel-supabase', node.tier, 'compute')})`,
          `}`,
        ];
      case 'cache':
        return [...header, `resource "upstash_redis_database" "${slug}" {`, `  database_name = "${slug}"`, `  region        = "us-east-1"`, `  tls           = true`, `}`];
      case 'queue':
        return [...header, `resource "upstash_qstash_topic" "${slug}" {`, `  name = "${slug}" # Mode: ${node.config.queueMode ?? 'task-queue'}`, `}`];
      case 'sql_db':
      case 'read_replica':
      case 'sharded_db':
      case 'ws_gateway':
      case 'object_storage':
        return [
          ...header,
          `resource "supabase_project" "${slug}" {`,
          `  name          = "${slug.replaceAll('_', '-')}"`,
          `  region        = "us-east-1"`,
          `  instance_size = "${tierSku('vercel-supabase', node.tier, 'db')}"`,
          `}`,
        ];
      default:
        return [
          ...header,
          `resource "vercel_project_environment_variable" "${slug}_cfg" {`,
          `  key   = "${slug.toUpperCase()}_SERVICE"`,
          `  value = "${serviceName}"`,
          `}`,
        ];
    }
  }

  // Vendor-neutral Docker provider
  const imageByKind: Record<NodeKind, string> = {
    internet: 'alpine:3.20',
    celebrity_source: 'alpine:3.20',
    dns: 'coredns/coredns:1.11',
    cdn: 'varnish:7.6',
    gateway: 'kong:3.8',
    load_balancer: 'envoyproxy/envoy:v1.32',
    app_server: 'node:22-alpine',
    ws_gateway: 'node:22-alpine',
    chunker: 'tusproject/tusd:v2',
    transcoder: 'jrottenberg/ffmpeg:6.1',
    fanout_worker: 'node:22-alpine',
    queue: (node.config.queueMode ?? 'task-queue') === 'event-log' ? 'apache/kafka:3.8' : 'rabbitmq:4-alpine',
    cache: 'valkey/valkey:8-alpine',
    sql_db: 'postgres:17-alpine',
    read_replica: 'postgres:17-alpine',
    shard_router: 'vitess/vtgate:v21',
    sharded_db: 'cockroachdb/cockroach:v24.2',
    object_storage: 'minio/minio:latest',
    monitor: 'prom/prometheus:v3.0',
  };
  return [
    ...header,
    `resource "docker_container" "${slug}" {`,
    `  name  = "${slug}"`,
    `  image = "${imageByKind[node.kind]}"`,
    `  networks_advanced { name = docker_network.app_net.name }`,
    `}`,
  ];
}

function generateTerraform(
  mission: MissionDefinition,
  state: SimulationState,
  cloud: CloudProviderId,
  stack: IacStackOption,
  provider: IacProviderSummary,
  items: IndexedNode[],
): string {
  const lines: string[] = [
    '# ============================================================================',
    `# STACK: ${stack.label} (${stack.filename})`,
    `# Lesson: ${mission.code} · ${mission.title} | Cloud: ${provider.cloudName}`,
    '#',
    '# WHAT IS A STACK?',
    `# ${stack.whatIsStack}`,
    `# ${stack.stackNotes}`,
    '# ============================================================================',
    '',
    '# ----------------------------------------------------------------------------',
    `# PROVIDERS (${provider.providerLabel})`,
    '# WHAT IS A PROVIDER?',
    `# ${provider.whatIsProvider}`,
    '# ----------------------------------------------------------------------------',
    ...terraformProvidersBlock(cloud),
    '',
    '# ----------------------------------------------------------------------------',
    `# ARCHITECTURE RESOURCES (${items.length} components · ${state.edges.length} wires · ~$${state.telemetry.costPerHour.toFixed(1)}/hr model)`,
    '# ----------------------------------------------------------------------------',
  ];

  if (items.length === 0) {
    lines.push(
      '# No infrastructure components placed on the grid yet.',
      '# Place components from the bottom dock and wire them to populate this stack live.',
    );
  } else {
    for (const item of items) {
      lines.push(...terraformResourceForNode(item, cloud), '');
    }
  }

  lines.push(
    '# ----------------------------------------------------------------------------',
    '# DEPLOY WORKFLOW',
    `# Run: ${stack.deployCommand}`,
    '# ----------------------------------------------------------------------------',
  );
  return lines.join('\n');
}

// ============================================================================
// 2. PULUMI (TypeScript)
// ============================================================================

function pulumiProviderHeader(cloud: CloudProviderId): string[] {
  switch (cloud) {
    case 'aws':
      return [
        'import * as pulumi from "@pulumi/pulumi";',
        'import * as aws from "@pulumi/aws";',
        '',
        '// Provider binds this Pulumi stack to AWS (us-east-1)',
        'const awsProvider = new aws.Provider("aws-primary", { region: "us-east-1" });',
        'const providerOpts = { provider: awsProvider };',
      ];
    case 'gcp':
      return [
        'import * as pulumi from "@pulumi/pulumi";',
        'import * as gcp from "@pulumi/gcp";',
        '',
        '// Provider binds this Pulumi stack to Google Cloud (us-central1)',
        'const gcpProvider = new gcp.Provider("gcp-primary", {',
        '  project: "system-design-lab",',
        '  region: "us-central1",',
        '});',
        'const providerOpts = { provider: gcpProvider };',
      ];
    case 'azure':
      return [
        'import * as pulumi from "@pulumi/pulumi";',
        'import * as azure from "@pulumi/azure-native";',
        '',
        '// Provider + Resource Group bind this Pulumi stack to Microsoft Azure',
        'const resourceGroup = new azure.resources.ResourceGroup("rg-system-design", {',
        '  location: "eastus",',
        '});',
      ];
    case 'vercel-supabase':
      return [
        'import * as pulumi from "@pulumi/pulumi";',
        'import * as vercel from "@pulumiverse/vercel";',
        'import * as upstash from "@upstash/pulumi";',
        '',
        '// Multi-provider setup: Vercel Edge + Supabase Postgres + Upstash Redis/QStash',
        'const stackConfig = new pulumi.Config();',
        'const teamId = stackConfig.get("vercelTeamId");',
      ];
    case 'generic':
    default:
      return [
        'import * as pulumi from "@pulumi/pulumi";',
        'import * as docker from "@pulumi/docker";',
        '',
        '// Vendor-neutral Docker provider runs containers anywhere without cloud lock-in',
        'const appNetwork = new docker.Network("system-design-net", {});',
      ];
  }
}

function pulumiResourceLine(item: IndexedNode, cloud: CloudProviderId): string[] {
  const { node, camelName, slug, serviceName, plainLabel, configNotes } = item;
  const header = [
    `// ${plainLabel} (${serviceName})`,
    `// Config: ${configNotes.join(' | ')}`,
    `// Wiring: ${formatWiringComment(item)}`,
  ];

  if (cloud === 'aws') {
    const classMap: Record<NodeKind, string> = {
      internet: '',
      celebrity_source: '',
      dns: `new aws.route53.Zone("${slug}", { name: "app.example.com" }, providerOpts)`,
      cdn: `new aws.cloudfront.Distribution("${slug}", { enabled: true }, providerOpts)`,
      gateway: `new aws.apigatewayv2.Api("${slug}", { protocolType: "HTTP" }, providerOpts)`,
      load_balancer: `new aws.lb.LoadBalancer("${slug}", { loadBalancerType: "${(node.config.lbMode ?? 'l7-application') === 'l4-network' ? 'network' : 'application'}" }, providerOpts)`,
      app_server:
        (node.config.computeMode ?? 'containers') === 'serverless'
          ? `new aws.lambda.Function("${slug}", { runtime: "nodejs22.x", memorySize: ${node.tier === 3 ? 2048 : node.tier === 2 ? 1024 : 512} }, providerOpts)`
          : `new aws.ecs.Service("${slug}", { launchType: "FARGATE", desiredCount: ${node.tier} }, providerOpts)`,
      ws_gateway: `new aws.apigatewayv2.Api("${slug}", { protocolType: "WEBSOCKET" }, providerOpts)`,
      chunker: `new aws.lambda.Function("${slug}", { runtime: "nodejs22.x", environment: { variables: { SPLIT_MODE: "${node.config.chunkMode ?? 'multipart-tus'}" } } }, providerOpts)`,
      transcoder: `new aws.mediaconvert.Queue("${slug}", { pricingPlan: "${node.tier >= 2 ? 'RESERVED' : 'ON_DEMAND'}" }, providerOpts)`,
      fanout_worker: `new aws.ecs.Service("${slug}", { launchType: "FARGATE", desiredCount: ${node.tier * 2} }, providerOpts)`,
      queue:
        (node.config.queueMode ?? 'task-queue') === 'event-log'
          ? `new aws.msk.Cluster("${slug}", { numberOfBrokerNodes: ${node.tier * 2} }, providerOpts)`
          : `new aws.sqs.Queue("${slug}", { fifoQueue: true }, providerOpts)`,
      cache: `new aws.elasticache.Cluster("${slug}", { engine: "valkey", nodeType: "${tierSku('aws', node.tier, 'cache')}" }, providerOpts)`,
      sql_db: `new aws.rds.Instance("${slug}", { engine: "${(node.config.storageEngine ?? 'b-tree') === 'lsm-tree' ? 'mysql' : 'postgres'}", instanceClass: "${tierSku('aws', node.tier, 'db')}", multiAz: ${(node.config.replicationMode ?? 'async') === 'sync'} }, providerOpts)`,
      read_replica: `new aws.rds.Instance("${slug}", { replicateSourceDb: "sql_db", instanceClass: "${tierSku('aws', node.tier, 'db')}" }, providerOpts)`,
      shard_router: `new aws.ecs.Service("${slug}", { launchType: "FARGATE", desiredCount: ${Math.max(2, node.tier)} }, providerOpts) // Vitess VTGate / Shard Proxy`,
      sharded_db: `new aws.dynamodb.Table("${slug}", { billingMode: "PAY_PER_REQUEST", hashKey: "pk" }, providerOpts)`,
      object_storage: `new aws.s3.BucketV2("${slug}", {}, providerOpts)`,
      monitor: `new aws.cloudwatch.MetricAlarm("${slug}", { comparisonOperator: "GreaterThanThreshold", threshold: 85 }, providerOpts)`,
    };
    return [...header, `const ${camelName} = ${classMap[node.kind]};`];
  }

  if (cloud === 'gcp') {
    const classMap: Record<NodeKind, string> = {
      internet: '',
      celebrity_source: '',
      dns: `new gcp.dns.ManagedZone("${slug}", { dnsName: "app.example.com." }, providerOpts)`,
      cdn: `new gcp.compute.BackendBucket("${slug}", { enableCdn: true }, providerOpts)`,
      gateway: `new gcp.compute.SecurityPolicy("${slug}", { description: "${node.config.gatewayMode ?? 'token-bucket'}" }, providerOpts)`,
      load_balancer: `new gcp.compute.GlobalForwardingRule("${slug}", { loadBalancingScheme: "${(node.config.lbMode ?? 'l7-application') === 'l4-network' ? 'EXTERNAL' : 'EXTERNAL_MANAGED'}" }, providerOpts)`,
      app_server: `new gcp.cloudrunv2.Service("${slug}", { location: "us-central1" }, providerOpts)`,
      ws_gateway: `new gcp.cloudrunv2.Service("${slug}", { location: "us-central1" }, providerOpts)`,
      chunker: `new gcp.cloudrunv2.Service("${slug}", { location: "us-central1" }, providerOpts)`,
      transcoder: `new gcp.transcoder.JobTemplate("${slug}", { location: "us-central1" }, providerOpts)`,
      fanout_worker: `new gcp.cloudrunv2.Service("${slug}", { location: "us-central1" }, providerOpts)`,
      queue: `new gcp.pubsub.Topic("${slug}", {}, providerOpts)`,
      cache: `new gcp.redis.Instance("${slug}", { memorySizeGb: ${node.tier === 3 ? 16 : node.tier === 2 ? 4 : 1}, tier: "${node.tier >= 2 ? 'STANDARD_HA' : 'BASIC'}" }, providerOpts)`,
      sql_db: `new gcp.sql.DatabaseInstance("${slug}", { databaseVersion: "POSTGRES_16", settings: { tier: "${tierSku('gcp', node.tier, 'db')}", availabilityType: "${(node.config.replicationMode ?? 'async') === 'sync' ? 'REGIONAL' : 'ZONAL'}" } }, providerOpts)`,
      read_replica: `new gcp.sql.DatabaseInstance("${slug}", { masterInstanceName: "sql-db", settings: { tier: "${tierSku('gcp', node.tier, 'db')}" } }, providerOpts)`,
      shard_router: `new gcp.cloudrunv2.Service("${slug}", { location: "us-central1" }, providerOpts) // Vitess / Spanner Shard Router`,
      sharded_db: `new gcp.spanner.Instance("${slug}", { config: "regional-us-central1", processingUnits: ${node.tier * 1000} }, providerOpts)`,
      object_storage: `new gcp.storage.Bucket("${slug}", { location: "US" }, providerOpts)`,
      monitor: `new gcp.monitoring.AlertPolicy("${slug}", { combiner: "OR", displayName: "${slug}" }, providerOpts)`,
    };
    return [...header, `const ${camelName} = ${classMap[node.kind]};`];
  }

  if (cloud === 'azure') {
    const ctor =
      node.kind === 'sql_db' || node.kind === 'read_replica'
        ? `new azure.dbforpostgresql.Server("${slug}", { resourceGroupName: resourceGroup.name, sku: { name: "${tierSku('azure', node.tier, 'db')}", tier: "GeneralPurpose" } })`
        : node.kind === 'cache'
          ? `new azure.cache.Redis("${slug}", { resourceGroupName: resourceGroup.name, sku: { name: "${node.tier === 3 ? 'Premium' : 'Standard'}", family: "C", capacity: ${node.tier} } })`
          : node.kind === 'object_storage'
            ? `new azure.storage.StorageAccount("${slug}", { resourceGroupName: resourceGroup.name, kind: "StorageV2", sku: { name: "Standard_ZRS" } })`
            : node.kind === 'sharded_db'
              ? `new azure.documentdb.DatabaseAccount("${slug}", { resourceGroupName: resourceGroup.name, databaseAccountOfferType: "Standard" })`
              : `new azure.app.ContainerApp("${slug}", { resourceGroupName: resourceGroup.name }) // ${serviceName}`;
    return [...header, `const ${camelName} = ${ctor};`];
  }

  if (cloud === 'vercel-supabase') {
    const ctor =
      node.kind === 'cache'
        ? `new upstash.RedisDatabase("${slug}", { databaseName: "${slug}", region: "us-east-1", tls: true })`
        : node.kind === 'queue'
          ? `new upstash.QStashTopic("${slug}", { name: "${slug}" })`
          : `new vercel.Project("${slug}", { name: "${slug.replaceAll('_', '-')}", teamId, framework: "nextjs" }) // ${serviceName}`;
    return [...header, `const ${camelName} = ${ctor};`];
  }

  return [
    ...header,
    `const ${camelName} = new docker.Container("${slug}", { name: "${slug}", networksAdvanced: [{ name: appNetwork.name }] });`,
  ];
}

function generatePulumi(
  mission: MissionDefinition,
  state: SimulationState,
  cloud: CloudProviderId,
  stack: IacStackOption,
  provider: IacProviderSummary,
  items: IndexedNode[],
): string {
  const lines: string[] = [
    '// ============================================================================',
    `// STACK: ${stack.label} (${stack.filename})`,
    `// Lesson: ${mission.code} · ${mission.title} | Cloud: ${provider.cloudName}`,
    '//',
    '// WHAT IS A STACK?',
    `// ${stack.whatIsStack}`,
    `// ${stack.stackNotes}`,
    '// ============================================================================',
    '',
    '// ----------------------------------------------------------------------------',
    `// PROVIDERS (${provider.providerLabel})`,
    '// WHAT IS A PROVIDER?',
    `// ${provider.whatIsProvider}`,
    '// ----------------------------------------------------------------------------',
    ...pulumiProviderHeader(cloud),
    '',
    '// ----------------------------------------------------------------------------',
    `// ARCHITECTURE RESOURCES (${items.length} components · ${state.edges.length} wires · ~$${state.telemetry.costPerHour.toFixed(1)}/hr model)`,
    '// ----------------------------------------------------------------------------',
  ];

  if (items.length === 0) {
    lines.push(
      '// No infrastructure components placed yet — add components on the grid to generate resources.',
    );
  } else {
    for (const item of items) {
      lines.push(...pulumiResourceLine(item, cloud), '');
    }
    lines.push(
      'export const deployedResources = {',
      ...items.map(item => `  ${item.camelName}: ${item.camelName}.id,`),
      '};',
    );
  }

  lines.push('', `// Deploy workflow: ${stack.deployCommand}`);
  return lines.join('\n');
}

// ============================================================================
// 3. CLOUD-NATIVE IaC (AWS CDK / GCP Config Connector / Azure Bicep / Vercel+SB / Docker Compose)
// ============================================================================

function generateCloudNative(
  mission: MissionDefinition,
  state: SimulationState,
  cloud: CloudProviderId,
  stack: IacStackOption,
  provider: IacProviderSummary,
  items: IndexedNode[],
): string {
  if (cloud === 'aws') {
    const lines = [
      '// ============================================================================',
      `// STACK: ${stack.label} (${stack.filename})`,
      `// Lesson: ${mission.code} · ${mission.title} | Cloud: ${provider.cloudName}`,
      '// WHAT IS A STACK?',
      `// ${stack.whatIsStack}`,
      `// ${stack.stackNotes}`,
      '// ============================================================================',
      '',
      '// PROVIDERS: AWS CDK synthesizes directly to AWS CloudFormation via aws-cdk-lib',
      `// ${provider.whatIsProvider}`,
      'import * as cdk from "aws-cdk-lib";',
      'import * as ec2 from "aws-cdk-lib/aws-ec2";',
      'import * as ecs from "aws-cdk-lib/aws-ecs";',
      'import * as elbv2 from "aws-cdk-lib/aws-elasticloadbalancingv2";',
      'import * as rds from "aws-cdk-lib/aws-rds";',
      'import * as s3 from "aws-cdk-lib/aws-s3";',
      'import * as sqs from "aws-cdk-lib/aws-sqs";',
      'import { Construct } from "constructs";',
      '',
      'export class SystemDesignStack extends cdk.Stack {',
      '  constructor(scope: Construct, id: string, props?: cdk.StackProps) {',
      '    super(scope, id, { env: { region: "us-east-1" }, ...props });',
      '    const vpc = new ec2.Vpc(this, "AppVpc", { maxAzs: 2 });',
      '',
    ];
    if (items.length === 0) {
      lines.push('    // Place components on the grid to add AWS CDK constructs to this stack.');
    } else {
      for (const item of items) {
        lines.push(
          `    // ${item.plainLabel} (${item.serviceName}) · ${item.configNotes.join(' | ')}`,
          `    // Wiring: ${formatWiringComment(item)}`,
        );
        if (item.node.kind === 'load_balancer') {
          const isL4 = (item.node.config.lbMode ?? 'l7-application') === 'l4-network';
          lines.push(
            `    new ${isL4 ? 'elbv2.NetworkLoadBalancer' : 'elbv2.ApplicationLoadBalancer'}(this, "${item.camelName}", { vpc, internetFacing: true });`,
          );
        } else if (item.node.kind === 'sql_db') {
          lines.push(
            `    new rds.DatabaseInstance(this, "${item.camelName}", { vpc, engine: rds.DatabaseInstanceEngine.POSTGRES, multiAz: ${(item.node.config.replicationMode ?? 'async') === 'sync'} });`,
          );
        } else if (item.node.kind === 'object_storage') {
          lines.push(`    new s3.Bucket(this, "${item.camelName}", { versioned: true });`);
        } else if (item.node.kind === 'queue') {
          lines.push(`    new sqs.Queue(this, "${item.camelName}", { fifo: true });`);
        } else {
          lines.push(
            `    new ecs.Cluster(this, "${item.camelName}", { vpc, clusterName: "${item.slug}" }); // ${item.serviceName}`,
          );
        }
        lines.push('');
      }
    }
    lines.push('  }', '}', '', `// Deploy workflow: ${stack.deployCommand}`);
    return lines.join('\n');
  }

  if (cloud === 'azure') {
    const lines = [
      '// ============================================================================',
      `// STACK: ${stack.label} (${stack.filename})`,
      `// Lesson: ${mission.code} · ${mission.title} | Cloud: ${provider.cloudName}`,
      '// WHAT IS A STACK?',
      `// ${stack.whatIsStack}`,
      `// ${stack.stackNotes}`,
      '// ============================================================================',
      '',
      '// PROVIDERS: Azure Resource Manager native namespaces (no external provider binary)',
      `// ${provider.whatIsProvider}`,
      "targetScope = 'resourceGroup'",
      "param location string = resourceGroup().location",
      "param environment string = 'prod'",
      '',
    ];
    if (items.length === 0) {
      lines.push('// Place components on the grid to generate Azure Bicep resources.');
    } else {
      for (const item of items) {
        const type =
          item.node.kind === 'sql_db' || item.node.kind === 'read_replica'
            ? 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01'
            : item.node.kind === 'cache'
              ? 'Microsoft.Cache/redis@2024-03-01'
              : item.node.kind === 'object_storage'
                ? 'Microsoft.Storage/storageAccounts@2023-05-01'
                : item.node.kind === 'sharded_db'
                  ? 'Microsoft.DocumentDB/databaseAccounts@2024-08-15'
                  : 'Microsoft.App/containerApps@2024-03-01';
        lines.push(
          `// ${item.plainLabel} (${item.serviceName}) · ${item.configNotes.join(' | ')}`,
          `// Wiring: ${formatWiringComment(item)}`,
          `resource ${item.camelName} '${type}' = {`,
          `  name: '${item.slug.replaceAll('_', '-')}-\${environment}'`,
          `  location: location`,
          `}`,
          '',
        );
      }
    }
    lines.push(`// Deploy workflow: ${stack.deployCommand}`);
    return lines.join('\n');
  }

  if (cloud === 'gcp') {
    const lines = [
      '# ============================================================================',
      `# STACK: ${stack.label} (${stack.filename})`,
      `# Lesson: ${mission.code} · ${mission.title} | Cloud: ${provider.cloudName}`,
      '# WHAT IS A STACK?',
      `# ${stack.whatIsStack}`,
      `# ${stack.stackNotes}`,
      '# ============================================================================',
      '',
      '# PROVIDERS: Google Cloud Config Connector (reconciled via Kubernetes CRDs)',
      `# ${provider.whatIsProvider}`,
      'apiVersion: core.cnrm.cloud.google.com/v1beta1',
      'kind: ConfigConnectorContext',
      'metadata:',
      '  name: configconnectorcontext.core.cnrm.cloud.google.com',
      '  namespace: system-design-prod',
      'spec:',
      '  googleServiceAccount: cnrm-deployer@system-design-lab.iam.gserviceaccount.com',
      '',
    ];
    if (items.length === 0) {
      lines.push('# Place components on the grid to emit Config Connector manifests.');
    } else {
      for (const item of items) {
        const gcpKind =
          item.node.kind === 'sql_db' || item.node.kind === 'read_replica'
            ? { api: 'sql.cnrm.cloud.google.com/v1beta1', kind: 'SQLInstance' }
            : item.node.kind === 'cache'
              ? { api: 'redis.cnrm.cloud.google.com/v1beta1', kind: 'RedisInstance' }
              : item.node.kind === 'object_storage'
                ? { api: 'storage.cnrm.cloud.google.com/v1beta1', kind: 'StorageBucket' }
                : item.node.kind === 'queue'
                  ? { api: 'pubsub.cnrm.cloud.google.com/v1beta1', kind: 'PubSubTopic' }
                  : { api: 'run.cnrm.cloud.google.com/v1beta1', kind: 'RunService' };
        lines.push(
          '---',
          `# ${item.plainLabel} (${item.serviceName}) · ${item.configNotes.join(' | ')}`,
          `# Wiring: ${formatWiringComment(item)}`,
          `apiVersion: ${gcpKind.api}`,
          `kind: ${gcpKind.kind}`,
          'metadata:',
          `  name: ${item.slug.replaceAll('_', '-')}`,
          '  namespace: system-design-prod',
          'spec:',
          '  location: us-central1',
          '',
        );
      }
    }
    lines.push(`# Deploy workflow: ${stack.deployCommand}`);
    return lines.join('\n');
  }

  if (cloud === 'vercel-supabase') {
    const spec = {
      _stackExplanation: `${stack.whatIsStack} ${stack.stackNotes}`,
      _providerExplanation: `${provider.whatIsProvider} Active providers: ${provider.providerPackage}`,
      lesson: `${mission.code} · ${mission.title}`,
      cloud: provider.cloudName,
      estimatedModelCostPerHour: Number(state.telemetry.costPerHour.toFixed(1)),
      providers: {
        edgeAndCompute: 'Vercel (Fluid Compute, Smart CDN, Firewall)',
        dataAndRealtime: 'Supabase (Postgres, Read Replicas, Realtime, Storage)',
        cacheAndQueue: 'Upstash (Serverless Redis & QStash)',
      },
      resources: items.map(item => ({
        id: item.slug,
        role: item.plainLabel,
        managedService: item.serviceName,
        tier: `Lv ${item.node.tier}`,
        config: item.configNotes,
        upstream: item.upstreamSlugs,
        downstream: item.downstreamSlugs,
      })),
      deployCommand: stack.deployCommand,
    };
    return JSON.stringify(spec, null, 2);
  }

  // Generic / Standard -> Docker Compose
  const lines = [
    '# ============================================================================',
    `# STACK: ${stack.label} (${stack.filename})`,
    `# Lesson: ${mission.code} · ${mission.title} | Cloud: ${provider.cloudName}`,
    '# WHAT IS A STACK?',
    `# ${stack.whatIsStack}`,
    `# ${stack.stackNotes}`,
    '# ============================================================================',
    '',
    '# PROVIDERS: Standard OCI Container Runtime (runs locally or on any cloud VM)',
    `# ${provider.whatIsProvider}`,
    'name: system-design-stack',
    'services:',
  ];
  if (items.length === 0) {
    lines.push('  # Place components on the grid to add services to docker-compose.yml');
  } else {
    for (const item of items) {
      lines.push(
        `  # ${item.plainLabel} · ${item.configNotes.join(' | ')}`,
        `  # Wiring: ${formatWiringComment(item)}`,
        `  ${item.slug}:`,
        `    image: ${item.node.kind === 'sql_db' || item.node.kind === 'read_replica' ? 'postgres:17-alpine' : item.node.kind === 'shard_router' ? 'vitess/vtgate:v21' : item.node.kind === 'sharded_db' ? 'cockroachdb/cockroach:v24.2' : item.node.kind === 'cache' ? 'valkey/valkey:8-alpine' : item.node.kind === 'object_storage' ? 'minio/minio:latest' : 'node:22-alpine'}`,
        `    restart: unless-stopped`,
        ...(item.downstreamSlugs.length > 0
          ? ['    depends_on:', ...item.downstreamSlugs.map(dep => `      - ${dep}`)]
          : []),
      );
    }
  }
  lines.push('', `# Deploy workflow: ${stack.deployCommand}`);
  return lines.join('\n');
}

// ============================================================================
// 4. KUBERNETES (YAML)
// ============================================================================

function generateKubernetes(
  mission: MissionDefinition,
  state: SimulationState,
  cloud: CloudProviderId,
  stack: IacStackOption,
  provider: IacProviderSummary,
  items: IndexedNode[],
): string {
  const ingressClass: Record<CloudProviderId, string> = {
    generic: 'nginx',
    aws: 'alb',
    gcp: 'gce',
    azure: 'azure-application-gateway',
    'vercel-supabase': 'nginx',
  };

  const lines = [
    '# ============================================================================',
    `# STACK: ${stack.label} (${stack.filename})`,
    `# Lesson: ${mission.code} · ${mission.title} | Cloud: ${provider.cloudName}`,
    '# WHAT IS A STACK?',
    `# ${stack.whatIsStack}`,
    `# ${stack.stackNotes}`,
    '# ============================================================================',
    '',
    '# ----------------------------------------------------------------------------',
    `# PROVIDERS (${provider.providerLabel})`,
    '# WHAT IS A PROVIDER?',
    `# ${provider.whatIsProvider}`,
    `# Target Cluster Binding: ${provider.providerPackage}`,
    '# ----------------------------------------------------------------------------',
    'apiVersion: v1',
    'kind: Namespace',
    'metadata:',
    '  name: system-design',
    '  labels:',
    `    cloud-provider: ${cloud}`,
    `    ingress-class: ${ingressClass[cloud]}`,
    '',
    `# ARCHITECTURE WORKLOADS (${items.length} components · ${state.edges.length} wires)`,
  ];

  if (items.length === 0) {
    lines.push('# Place components on the grid to emit Kubernetes Deployments & StatefulSets.');
  } else {
    for (const item of items) {
      const stateful =
        item.node.kind === 'sql_db' ||
        item.node.kind === 'read_replica' ||
        item.node.kind === 'sharded_db' ||
        item.node.kind === 'object_storage' ||
        item.node.kind === 'queue';
      const k8sName = item.slug.replaceAll('_', '-');
      lines.push(
        '---',
        `# ${item.plainLabel} (${item.serviceName}) · ${item.configNotes.join(' | ')}`,
        `# Wiring: ${formatWiringComment(item)}`,
        'apiVersion: apps/v1',
        `kind: ${stateful ? 'StatefulSet' : 'Deployment'}`,
        'metadata:',
        `  name: ${k8sName}`,
        '  namespace: system-design',
        '  annotations:',
        `    cloud.service: "${item.serviceName}"`,
        'spec:',
        `  replicas: ${item.node.tier}`,
        '  selector:',
        `    matchLabels: { app: ${k8sName} }`,
        '  template:',
        '    metadata:',
        `      labels: { app: ${k8sName} }`,
        '    spec:',
        '      containers:',
        `        - name: ${k8sName}`,
        `          image: registry.example.com/${item.node.kind}:v1`,
        '          resources:',
        `            requests: { cpu: "${item.node.tier * 250}m", memory: "${item.node.tier * 512}Mi" }`,
        '',
      );
    }
  }

  lines.push(`# Deploy workflow: ${stack.deployCommand}`);
  return lines.join('\n');
}

export function generateIacForSetup(
  mission: MissionDefinition,
  state: SimulationState,
  stackId: IacStackId,
  cloudProviderOverride?: CloudProviderId,
): GeneratedIacResult {
  const cloud = cloudProviderOverride ?? state.cloudProvider;
  const options = getIacStackOptions(cloud);
  const stack = options.find(opt => opt.id === stackId) ?? options[0];
  const provider = getIacProviderSummary(stack.id, cloud);
  const items = indexArchitecture(state.nodes, state.edges, cloud);

  let code: string;
  switch (stack.id) {
    case 'pulumi':
      code = generatePulumi(mission, state, cloud, stack, provider, items);
      break;
    case 'cloud-native':
      code = generateCloudNative(mission, state, cloud, stack, provider, items);
      break;
    case 'kubernetes':
      code = generateKubernetes(mission, state, cloud, stack, provider, items);
      break;
    case 'terraform':
    default:
      code = generateTerraform(mission, state, cloud, stack, provider, items);
      break;
  }

  return {
    stack,
    provider,
    resourceCount: items.length,
    connectionCount: state.edges.length,
    code,
  };
}
