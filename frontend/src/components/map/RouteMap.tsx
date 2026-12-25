import React, { useEffect, useMemo } from 'react';
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Tooltip,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import type { GraphEdge, GraphNode } from '../../types';

interface RouteMapProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  center?: { lat: number; lng: number };
  height?: string;
  primaryPath?: string[];
  primaryEdgeIds?: string[];
  alternativePaths?: string[][];
  selectedSource?: string;
  selectedTarget?: string;
  multiStops?: string[];
  visitedNodes?: string[];
  currentNode?: string;
  highlightEdge?: { from: string; to: string } | null;
  showLabels?: boolean;
  showTrafficColors?: boolean;
  onNodeClick?: (node: GraphNode) => void;
  onMapClick?: (lat: number, lng: number) => void;
  onEdgeClick?: (edge: GraphEdge) => void;
}

const FitBounds: React.FC<{ nodes: GraphNode[] }> = ({ nodes }) => {
  const map = useMap();
  useEffect(() => {
    if (nodes.length === 0) return;
    if (nodes.length === 1) {
      map.setView([nodes[0].lat, nodes[0].lng], 13);
      return;
    }
    const lats = nodes.map((n) => n.lat);
    const lngs = nodes.map((n) => n.lng);
    map.fitBounds(
      [
        [Math.min(...lats), Math.min(...lngs)],
        [Math.max(...lats), Math.max(...lngs)],
      ],
      { padding: [36, 36], maxZoom: 14 }
    );
  }, [map, nodes.length, nodes[0]?.id]);
  return null;
};

const MapClickCatcher: React.FC<{ onMapClick?: (lat: number, lng: number) => void }> = ({ onMapClick }) => {
  useMapEvents({
    click(e) {
      if (onMapClick) onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

export const RouteMap: React.FC<RouteMapProps> = ({
  nodes,
  edges,
  center = { lat: 22.7196, lng: 75.8577 },
  height = '480px',
  primaryPath = [],
  primaryEdgeIds = [],
  alternativePaths = [],
  selectedSource,
  selectedTarget,
  multiStops = [],
  visitedNodes = [],
  currentNode,
  highlightEdge = null,
  showLabels = true,
  showTrafficColors = true,
  onNodeClick,
  onMapClick,
  onEdgeClick,
}) => {
  const nodeMap = useMemo(() => {
    const m = new Map<string, GraphNode>();
    for (const n of nodes) m.set(n.id, n);
    return m;
  }, [nodes]);

  const visitedSet = useMemo(() => new Set(visitedNodes), [visitedNodes]);
  const primaryEdgeSet = useMemo(() => new Set(primaryEdgeIds), [primaryEdgeIds]);
  const multiStopSet = useMemo(() => new Set(multiStops), [multiStops]);

  const pathToCoords = (path: string[]): [number, number][] =>
    path
      .map((id) => nodeMap.get(id))
      .filter((n): n is GraphNode => Boolean(n))
      .map((n) => [n.lat, n.lng]);

  const baseEdgeColor = (edge: GraphEdge) => {
    if (edge.blocked) return '#C85A53';
    if (!showTrafficColors) return '#B6BAB2';
    if (edge.trafficLevel === 'heavy') return '#D98263';
    if (edge.trafficLevel === 'moderate') return '#C99B58';
    return '#9DA69C';
  };

  return (
    <div style={{ height }} className="w-full relative rounded-card overflow-hidden border border-borderwarm bg-[#efeee6]">
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={12}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds nodes={nodes} />
        <MapClickCatcher onMapClick={onMapClick} />

        {/* Base road edges */}
        {edges.map((edge) => {
          const a = nodeMap.get(edge.from);
          const b = nodeMap.get(edge.to);
          if (!a || !b) return null;
          const isPrimary = primaryEdgeSet.has(edge.id);
          const isHighlighted =
            highlightEdge &&
            ((highlightEdge.from === edge.from && highlightEdge.to === edge.to) ||
              (highlightEdge.from === edge.to && highlightEdge.to === edge.from));

          return (
            <Polyline
              key={edge.id}
              positions={[
                [a.lat, a.lng],
                [b.lat, b.lng],
              ]}
              pathOptions={{
                color: isHighlighted ? '#D98263' : baseEdgeColor(edge),
                weight: edge.blocked ? 3.5 : isHighlighted ? 5 : isPrimary ? 2 : 2.5,
                opacity: edge.blocked ? 0.9 : isPrimary ? 0.25 : 0.72,
                dashArray: edge.blocked ? '6 7' : undefined,
              }}
              eventHandlers={{
                click: () => onEdgeClick && onEdgeClick(edge),
              }}
            >
              <Popup>
                <div className="text-xs space-y-1 min-w-[160px]">
                  <p className="font-semibold text-ink">{edge.roadName || `${a.name} – ${b.name}`}</p>
                  <p className="text-ink-secondary">
                    {a.name} ↔ {b.name}
                  </p>
                  <div className="pt-1 border-t border-borderwarm grid grid-cols-2 gap-1 tabular-nums">
                    <span className="text-ink-secondary">Distance:</span>
                    <span className="font-medium text-right">{edge.distanceKm.toFixed(2)} km</span>
                    <span className="text-ink-secondary">Est. time:</span>
                    <span className="font-medium text-right">
                      {(edge.baseTimeMin * edge.trafficFactor).toFixed(1)} min
                    </span>
                    <span className="text-ink-secondary">Status:</span>
                    <span className="font-medium text-right capitalize">
                      {edge.blocked ? 'Blocked' : edge.trafficLevel}
                    </span>
                  </div>
                </div>
              </Popup>
            </Polyline>
          );
        })}

        {/* Alternative routes (muted terracotta) */}
        {alternativePaths.map((alt, idx) => {
          const coords = pathToCoords(alt);
          if (coords.length < 2) return null;
          return (
            <Polyline
              key={`alt_${idx}`}
              positions={coords}
              pathOptions={{
                color: '#D98263',
                weight: 4.5,
                opacity: 0.78,
                dashArray: idx === 0 ? '8 6' : '3 7',
              }}
            />
          );
        })}

        {/* Primary optimal route (sage green) */}
        {primaryPath.length >= 2 && (
          <>
            <Polyline
              positions={pathToCoords(primaryPath)}
              pathOptions={{
                color: '#FFFFFF',
                weight: 9,
                opacity: 0.9,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
            <Polyline
              positions={pathToCoords(primaryPath)}
              pathOptions={{
                color: '#425B49',
                weight: 5.5,
                opacity: 0.96,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
          </>
        )}

        {/* Graph vertices */}
        {nodes.map((node) => {
          const isSource = node.id === selectedSource;
          const isTarget = node.id === selectedTarget;
          const isCurrent = node.id === currentNode;
          const isVisited = visitedSet.has(node.id);
          const isStop = multiStopSet.has(node.id);
          const onPrimary = primaryPath.includes(node.id);

          let fillColor = '#FFFFFF';
          let strokeColor = '#425B49';
          let radius = 6.5;

          if (isSource) {
            fillColor = '#425B49';
            strokeColor = '#FFFFFF';
            radius = 9.5;
          } else if (isTarget) {
            fillColor = '#D98263';
            strokeColor = '#FFFFFF';
            radius = 9.5;
          } else if (isCurrent) {
            fillColor = '#D98263';
            strokeColor = '#29332D';
            radius = 9;
          } else if (isStop) {
            fillColor = '#718C70';
            strokeColor = '#FFFFFF';
            radius = 8.5;
          } else if (onPrimary) {
            fillColor = '#718C70';
            strokeColor = '#FFFFFF';
            radius = 7.5;
          } else if (isVisited) {
            fillColor = '#E5EEE5';
            strokeColor = '#718C70';
            radius = 7.5;
          }

          return (
            <CircleMarker
              key={node.id}
              center={[node.lat, node.lng]}
              radius={radius}
              pathOptions={{
                fillColor,
                fillOpacity: 1,
                color: strokeColor,
                weight: isSource || isTarget || isCurrent ? 3 : 2,
              }}
              eventHandlers={{
                click: () => onNodeClick && onNodeClick(node),
              }}
            >
              {showLabels && nodes.length <= 28 && (
                <Tooltip
                  direction="top"
                  offset={[0, -8]}
                  permanent={isSource || isTarget || isCurrent || nodes.length <= 18}
                  className="!bg-transparent !border-0 !shadow-none !p-0"
                >
                  <span className="routex-node-label">{node.name}</span>
                </Tooltip>
              )}
              {!showLabels && (
                <Tooltip direction="top" offset={[0, -8]}>
                  {node.name}
                </Tooltip>
              )}
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
};
