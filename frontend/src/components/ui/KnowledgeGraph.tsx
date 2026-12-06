import React, { useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { KnowledgeGraphData, KnowledgeGraphNode } from '../../types';
import { IconButton } from './Buttons';

interface KnowledgeGraphProps {
  data: KnowledgeGraphData;
  selectedNodeId?: string | null;
  onSelectNode?: (node: KnowledgeGraphNode) => void;
  heightClass?: string;
}

interface PositionedNode extends KnowledgeGraphNode {
  x: number;
  y: number;
  level: number;
}

const NODE_W = 196;
const NODE_H = 68;

function getStatusColors(status: string, mastery: number) {
  if (status === 'strong') {
    return {
      fill: 'var(--pn-mint)',
      stroke: '#16A36A',
      badge: '#16A36A',
      label: 'Mastered',
    };
  }
  if (status === 'needs_practice') {
    return {
      fill: 'var(--pn-sky)',
      stroke: '#3B82F6',
      badge: '#3B82F6',
      label: 'Developing',
    };
  }
  if (status === 'weak') {
    const isRed = mastery < 0.35;
    return {
      fill: 'var(--pn-peach)',
      stroke: isRed ? '#E45D5D' : '#E5A13B',
      badge: isRed ? '#E45D5D' : '#E5A13B',
      label: 'Needs Attention',
    };
  }
  return {
    fill: 'var(--pn-surface-subtle)',
    stroke: '#94A3B8',
    badge: '#94A3B8',
    label: 'Not Attempted',
  };
}

export const KnowledgeGraph: React.FC<KnowledgeGraphProps> = ({
  data,
  selectedNodeId,
  onSelectNode,
  heightClass = 'h-[520px]',
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 36, y: 36 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [hoveredNode, setHoveredNode] = useState<PositionedNode | null>(null);

  const layout = useMemo(() => {
    const nodes = data.nodes || [];
    const edges = data.edges || [];
    if (nodes.length === 0) {
      return { positioned: [] as PositionedNode[], posMap: new Map<string, PositionedNode>(), width: 800, height: 420 };
    }

    // Compute topological depth (longest prerequisite path)
    const incoming = new Map<string, string[]>();
    nodes.forEach((n) => incoming.set(n.id, []));
    edges.forEach((e) => {
      if (incoming.has(e.target)) {
        incoming.get(e.target)!.push(e.source);
      }
    });

    const depthMemo = new Map<string, number>();
    const visiting = new Set<string>();
    const getDepth = (id: string): number => {
      if (depthMemo.has(id)) return depthMemo.get(id)!;
      if (visiting.has(id)) return 0;
      visiting.add(id);
      const preds = incoming.get(id) || [];
      let d = 0;
      for (const p of preds) {
        d = Math.max(d, getDepth(p) + 1);
      }
      visiting.delete(id);
      depthMemo.set(id, d);
      return d;
    };

    const byLevel = new Map<number, KnowledgeGraphNode[]>();
    let maxLevel = 0;
    nodes.forEach((n) => {
      const lvl = getDepth(n.id);
      maxLevel = Math.max(maxLevel, lvl);
      if (!byLevel.has(lvl)) byLevel.set(lvl, []);
      byLevel.get(lvl)!.push(n);
    });

    const colGap = 270;
    const rowGap = 114;
    let maxRows = 1;
    byLevel.forEach((arr) => {
      maxRows = Math.max(maxRows, arr.length);
    });

    const totalH = Math.max(380, maxRows * rowGap + 40);
    const positioned: PositionedNode[] = [];
    const posMap = new Map<string, PositionedNode>();

    for (let lvl = 0; lvl <= maxLevel; lvl++) {
      const group = byLevel.get(lvl) || [];
      const groupHeight = group.length * NODE_H + (group.length - 1) * (rowGap - NODE_H);
      const startY = Math.max(20, (totalH - groupHeight) / 2);

      group.forEach((n, idx) => {
        const pn: PositionedNode = {
          ...n,
          x: lvl * colGap + 20,
          y: startY + idx * rowGap,
          level: lvl,
        };
        positioned.push(pn);
        posMap.set(n.id, pn);
      });
    }

    const width = Math.max(760, (maxLevel + 1) * colGap + 40);
    return { positioned, posMap, width, height: totalH };
  }, [data]);

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-graph-node="true"]')) return;
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
  };

  const handleMouseUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 36, y: 36 });
  };

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-cream)] dark:bg-[#111A2B] overflow-hidden select-none`}>
      {/* Subtle academic dot-grid background */}
      <div
        className="absolute inset-0 pointer-events-none opacity-45 dark:opacity-25"
        style={{
          backgroundImage: 'radial-gradient(circle, var(--pn-border) 1.25px, transparent 1.25px)',
          backgroundSize: '22px 22px',
        }}
      />

      {/* Top-Left Legend */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--pn-surface)]/90 backdrop-blur-sm border border-[var(--pn-border)] text-[11px] shadow-[var(--pn-shadow-sm)]">
        <span className="inline-flex items-center gap-1.5 text-[var(--pn-text)]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#16A36A]" /> Mastered
        </span>
        <span className="inline-flex items-center gap-1.5 text-[var(--pn-text)]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" /> Developing
        </span>
        <span className="inline-flex items-center gap-1.5 text-[var(--pn-text)]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#E5A13B]" /> Weak
        </span>
        <span className="inline-flex items-center gap-1.5 text-[var(--pn-text)]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8]" /> Not Attempted
        </span>
      </div>

      {/* Top-Right Zoom Controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <IconButton label="Zoom in" onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}>
          <ZoomIn className="w-4 h-4" />
        </IconButton>
        <IconButton label="Zoom out" onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)))}>
          <ZoomOut className="w-4 h-4" />
        </IconButton>
        <IconButton label="Reset graph view" onClick={resetView}>
          <RotateCcw className="w-4 h-4" />
        </IconButton>
      </div>

      {/* Hover Tooltip */}
      {hoveredNode && (
        <div className="absolute bottom-3 left-3 z-10 px-3.5 py-2 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] shadow-[var(--pn-shadow-md)] text-xs pointer-events-none">
          <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">{hoveredNode.name}</div>
          <div className="text-[var(--pn-text-secondary)] tabular-nums mt-0.5">
            Mastery: {Math.round((hoveredNode.mastery > 1 ? hoveredNode.mastery : hoveredNode.mastery * 100))}% ·{' '}
            {getStatusColors(hoveredNode.status, hoveredNode.mastery).label}
          </div>
        </div>
      )}

      <div className="absolute bottom-3 right-3 z-10 text-[11px] text-[var(--pn-text-secondary)] bg-[var(--pn-surface)]/85 px-2.5 py-1 rounded-lg border border-[var(--pn-border)] hidden sm:flex items-center gap-1.5 pointer-events-none">
        <Maximize2 className="w-3 h-3" /> Drag canvas to pan · Click node to inspect
      </div>

      <svg
        className={`w-full h-full ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.08 : -0.08;
          setZoom((z) => Math.max(0.55, Math.min(1.8, +(z + delta).toFixed(2))));
        }}
      >
        <defs>
          <marker
            id="pn-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#64748B" />
          </marker>
          <marker
            id="pn-arrow-active"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#3B82F6" />
          </marker>
        </defs>

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Curved Prerequisite Edges */}
          {data.edges.map((edge) => {
            const src = layout.posMap.get(edge.source);
            const tgt = layout.posMap.get(edge.target);
            if (!src || !tgt) return null;

            const x1 = src.x + NODE_W;
            const y1 = src.y + NODE_H / 2;
            const x2 = tgt.x - 4;
            const y2 = tgt.y + NODE_H / 2;
            const cx = (x1 + x2) / 2;
            const isHighlighted = selectedNodeId === src.id || selectedNodeId === tgt.id;

            return (
              <g key={edge.id}>
                <path
                  d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={isHighlighted ? '#3B82F6' : '#94A3B8'}
                  strokeWidth={isHighlighted ? 2.5 : 1.75}
                  strokeOpacity={isHighlighted ? 0.95 : 0.55}
                  strokeDasharray={edge.is_expert_validated ? undefined : '5 4'}
                  markerEnd={isHighlighted ? 'url(#pn-arrow-active)' : 'url(#pn-arrow)'}
                />
                <text
                  x={cx}
                  y={(y1 + y2) / 2 - 6}
                  textAnchor="middle"
                  className="text-[10px] font-mono fill-[var(--pn-text-secondary)]"
                >
                  w={edge.weight.toFixed(2)}
                </text>
              </g>
            );
          })}

          {/* Concept Nodes */}
          {layout.positioned.map((node) => {
            const colors = getStatusColors(node.status, node.mastery);
            const isSelected = selectedNodeId === node.id;
            const pct = Math.round(node.mastery > 1 ? node.mastery : node.mastery * 100);

            return (
              <g
                key={node.id}
                data-graph-node="true"
                transform={`translate(${node.x}, ${node.y})`}
                onClick={() => onSelectNode?.(node)}
                onMouseEnter={() => setHoveredNode(node)}
                onMouseLeave={() => setHoveredNode(null)}
                className="cursor-pointer"
              >
                {isSelected && (
                  <rect
                    x={-5}
                    y={-5}
                    width={NODE_W + 10}
                    height={NODE_H + 10}
                    rx={19}
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth={2.5}
                    strokeOpacity={0.55}
                  />
                )}
                <rect
                  width={NODE_W}
                  height={NODE_H}
                  rx={15}
                  fill="var(--pn-surface)"
                  stroke={isSelected ? '#3B82F6' : colors.stroke}
                  strokeWidth={isSelected ? 2.2 : 1.6}
                />
                {/* Left status accent strip */}
                <rect
                  x={8}
                  y={12}
                  width={4}
                  height={NODE_H - 24}
                  rx={2}
                  fill={colors.badge}
                />
                <text
                  x={22}
                  y={27}
                  className="text-[12px] font-semibold fill-[var(--pn-navy)] dark:fill-[#F1F5F9]"
                >
                  {node.name.length > 23 ? `${node.name.slice(0, 21)}…` : node.name}
                </text>
                <text
                  x={22}
                  y={48}
                  className="text-[11px] font-medium fill-[var(--pn-text-secondary)] tabular-nums"
                >
                  {node.status === 'not_started' ? 'Not attempted' : `${pct}% mastery · ${colors.label}`}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
};
