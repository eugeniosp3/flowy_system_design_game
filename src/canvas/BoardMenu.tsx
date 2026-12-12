import { useLayoutEffect, useRef } from 'react';
import { ArrowUpCircle, Cable, SlidersHorizontal, Trash2, Wrench } from 'lucide-react';
import { PLAIN_BUILDING_LABELS } from '../data/componentGuides';
import { NODE_CATALOG } from '../data/nodeCatalog';
import type { IsoCityCanvasProps } from './IsoCityCanvas';

export interface BoardTarget {
  x: number;
  y: number;
  nodeId: string | null;
  edgeId: string | null;
}

type MenuProps = Pick<IsoCityCanvasProps, 'state' | 'onSelectNode' | 'onStartConnect' |
  'onUpgradeNode' | 'onRepairNode' | 'onDeleteNode' | 'onDeleteEdge'> & {
  target: BoardTarget;
  onClose: () => void;
};

export function BoardMenu({ target, state, onClose, ...actions }: MenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const node = state.nodes.find(item => item.id === target.nodeId);
  const edge = state.edges.find(item => item.id === target.edgeId);
  const available = Boolean(node || edge);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu || !available) return closeRef.current();
    const close = () => closeRef.current();
    const outside = (event: Event) => {
      if (!menu.contains(event.target as Node)) close();
    };
    menu.querySelector('button')?.focus({ preventScroll: true });
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('wheel', outside, true);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('wheel', outside, true);
      window.removeEventListener('blur', close);
    };
  }, [target, available]);

  const label = node ? PLAIN_BUILDING_LABELS[node.kind] : 'Wire';
  const item = (text: string, Icon: typeof Cable, run: () => void, destructive = false) => (
    <button type="button" onClick={() => { onClose(); run(); }}
      className={`flex w-full items-center gap-3 rounded px-3 py-2 text-sm font-medium cursor-pointer hover:bg-hover focus-visible:bg-hover ${destructive ? 'text-danger' : 'text-ink'}`}>
      <Icon size={16} aria-hidden />{text}
    </button>
  );
  return (
    <div ref={menuRef} role="group" aria-label={`${label} actions`} data-board-menu=""
      className="absolute z-50 w-52 max-w-full max-h-full overflow-auto rounded-lg border border-line-strong bg-panel p-1 shadow-[var(--t-shadow-panel)]"
      style={{ left: `clamp(0px, ${target.x}px, 100% - 13rem)`, top: `clamp(0px, ${target.y}px, 100% - ${edge ? 82 : 244}px)` }}
      onContextMenu={event => event.preventDefault()}
      onKeyDown={event => {
        if (event.key === 'Escape') onClose();
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
        }
      }}>
      <div className="px-3 py-2 text-xs font-semibold text-ink-muted">{label}</div>
      {node && <>
        {item('Inspect', SlidersHorizontal, () => actions.onSelectNode(node.id))}
        {node.kind !== 'monitor' && item('Wire from here', Cable, () => actions.onStartConnect(node.id))}
        {!NODE_CATALOG[node.kind].isSource && node.tier < 3 &&
          item(`Upgrade to level ${node.tier + 1}`, ArrowUpCircle, () => actions.onUpgradeNode(node.id))}
        {(node.status === 'down' || node.status === 'degraded' || node.health < 85) &&
          item('Repair', Wrench, () => actions.onRepairNode(node.id))}
        {!node.locked && item('Delete component', Trash2, () => actions.onDeleteNode(node.id), true)}
      </>}
      {edge && item('Delete wire', Trash2, () => actions.onDeleteEdge(edge.id), true)}
    </div>
  );
}
