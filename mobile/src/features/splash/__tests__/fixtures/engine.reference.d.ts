// Types for the parts of the reference engine the tests use.

type Point = [number, number];

interface EngineTimeline {
  variant: string;
  exit0: number;
  exit1: number;
  settle1: number;
  grow0?: number[];
  dock?: number[];
  ring0?: number;
  ring1?: number;
  lock0?: number;
  lock1?: number;
}

interface EngineGeometry {
  W: number;
  H: number;
  k: number;
  u: number;
  cx: number;
  cy: number;
  cores: { a: number; x: number; y: number; gx: number; gy: number }[];
  strand: (i: number, q: number) => [Point, Point, Point, Point];
  lock: { x: number; y: number };
  hero: { x: number; y: number; w: number; h: number; r: number };
}

interface EngineLayout {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

interface EngineFrame {
  back: string;
  front: string;
  cover: number;
  navy: EngineLayout;
  sheet: { op: number; rise: number };
  hdr: { op: number; rise: number };
  greet: number;
  items: { op: number; rise: number }[];
  hero: number;
}

interface Engine {
  CURVES: Record<string, [number, number, number, number]>;
  geometry: (W: number, H: number) => EngineGeometry;
  timeline: (variant: string, opts?: { os?: number; hold?: number }) => EngineTimeline;
  frame: (
    t: number,
    T: EngineTimeline,
    G: EngineGeometry,
    o?: { dest?: 'login' | 'home'; theme?: 'light' | 'dark'; uid?: string },
  ) => EngineFrame;
}

declare const engine: Engine;
export = engine;
