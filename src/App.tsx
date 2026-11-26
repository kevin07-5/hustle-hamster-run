import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Play, RotateCcw, Share2, Volume2, VolumeX } from 'lucide-react';

const CONTRACT_ADDRESS = '6DwFDd1uXjykdGbFRmHcEYLbR9MJJJH4xtBWBSA7pump';
const PUMP_FUN_URL = `https://pump.fun/coin/${CONTRACT_ADDRESS}`;
const DEXSCREENER_URL = `https://dexscreener.com/solana/${CONTRACT_ADDRESS}`;
const BEST_SCORE_KEY = 'hustle_hamster_best_score_v1';

type GamePhase = 'START' | 'PLAYING' | 'GAME_OVER';
type ObstacleKind = 'RED_CANDLE' | 'RUG';
type CoinKind = 'SOL' | 'HUSTLE';

interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  width: number;
  height: number;
  wickTop: number;
  passed: boolean;
}

interface Collectible {
  id: number;
  kind: CoinKind;
  x: number;
  y: number;
  radius: number;
  phase: number;
  collected: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
}

interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  alpha: number;
}

interface BgBuilding {
  x: number;
  width: number;
  height: number;
  hue: string;
}

class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.11);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playDoubleJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playCoin(kind: CoinKind): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = kind === 'HUSTLE' ? [659.25, 880, 1174.66] : [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'HUSTLE' ? 'triangle' : 'sine';
      const start = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(kind === 'HUSTLE' ? 0.14 : 0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  public playCrash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Low sawtooth drop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.36);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);

    // Filtered noise burst
    const bufferSize = Math.floor(ctx.sampleRate * 0.22);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.2, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
  }
}

function HamsterBrandIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#18181b" stroke="#f97316" strokeWidth="1.75" />
      {/* Ears */}
      <circle cx="11.5" cy="12" r="4.2" fill="#ea580c" />
      <circle cx="11.5" cy="12" r="2.2" fill="#fda4af" />
      <circle cx="28.5" cy="12" r="4.2" fill="#ea580c" />
      <circle cx="28.5" cy="12" r="2.2" fill="#fda4af" />
      {/* Head */}
      <ellipse cx="20" cy="21" rx="11.5" ry="9.8" fill="#f97316" />
      {/* Cheeks */}
      <ellipse cx="13.5" cy="23.5" rx="4.2" ry="3.3" fill="#ffedd5" />
      <ellipse cx="26.5" cy="23.5" rx="4.2" ry="3.3" fill="#ffedd5" />
      <ellipse cx="20" cy="24.2" rx="4.6" ry="3.4" fill="#ffedd5" />
      {/* Eyes */}
      <circle cx="15.5" cy="18.2" r="2" fill="#09090b" />
      <circle cx="16.1" cy="17.5" r="0.7" fill="#ffffff" />
      <circle cx="24.5" cy="18.2" r="2" fill="#09090b" />
      <circle cx="25.1" cy="17.5" r="0.7" fill="#ffffff" />
      {/* Nose */}
      <ellipse cx="20" cy="21.5" rx="1.6" ry="1.1" fill="#fb7185" />
      {/* Red Scarf */}
      <path d="M9.5 28.5C13 30.8 27 30.8 30.5 28.5L29 32.5C25 34.4 15 34.4 11 32.5L9.5 28.5Z" fill="#ef4444" />
      <path d="M24 30.5L28 36L23.5 36.2L21.5 31.8Z" fill="#dc2626" />
    </svg>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const soundRef = useRef<RetroSoundEngine>(new RetroSoundEngine());

  const [gamePhase, setGamePhase] = useState<GamePhase>('START');
  const [score, setScore] = useState<number>(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(BEST_SCORE_KEY);
      return saved ? parseInt(saved, 10) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [isNewBest, setIsNewBest] = useState<boolean>(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [copiedTop, setCopiedTop] = useState<boolean>(false);
  const [copiedFooter, setCopiedFooter] = useState<boolean>(false);
  const [copiedLinkModal, setCopiedLinkModal] = useState<boolean>(false);
  const [copiedLinkFooter, setCopiedLinkFooter] = useState<boolean>(false);
  const [crashReason, setCrashReason] = useState<ObstacleKind>('RED_CANDLE');

  // Mutable simulation state kept in a ref for 60/120fps requestAnimationFrame loop
  const simRef = useRef({
    phase: 'START' as GamePhase,
    width: 800,
    height: 460,
    groundY: 350,
    baseSpeed: 370,
    speed: 370,
    distance: 0,
    bonusScore: 0,
    totalScore: 0,
    bestScore: 0,
    gridOffset: 0,
    shakeTime: 0,
    crashTimestamp: 0,
    nextObstacleIn: 480,
    nextCoinIn: 240,
    entityId: 1,
    hamster: {
      x: 110,
      y: 350,
      vy: 0,
      radius: 23,
      jumpsUsed: 0,
      maxJumps: 2,
      spinAngle: 0,
      isSpinning: false,
      runCycle: 0,
      squashX: 1,
      squashY: 1,
      scarfWave: 0,
      dustTimer: 0,
    },
    obstacles: [] as Obstacle[],
    coins: [] as Collectible[],
    particles: [] as Particle[],
    popups: [] as FloatingPopup[],
    buildings: [] as BgBuilding[],
  });

  // Sync initial bestScore to simRef
  useEffect(() => {
    simRef.current.bestScore = bestScore;
  }, [bestScore]);

  const writeToClipboard = useCallback(async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      return true;
    } catch {
      return false;
    }
  }, []);

  const copyContractAddress = useCallback(
    async (source: 'top' | 'footer') => {
      const success = await writeToClipboard(CONTRACT_ADDRESS);
      if (success) {
        if (source === 'top') {
          setCopiedTop(true);
          window.setTimeout(() => setCopiedTop(false), 2000);
        } else {
          setCopiedFooter(true);
          window.setTimeout(() => setCopiedFooter(false), 2000);
        }
      }
    },
    [writeToClipboard]
  );

  const copyGameLink = useCallback(
    async (source: 'modal' | 'footer') => {
      const url = typeof window !== 'undefined' ? window.location.href : '';
      if (!url) return;
      const success = await writeToClipboard(url);
      if (success) {
        if (source === 'modal') {
          setCopiedLinkModal(true);
          window.setTimeout(() => setCopiedLinkModal(false), 2000);
        } else {
          setCopiedLinkFooter(true);
          window.setTimeout(() => setCopiedLinkFooter(false), 2000);
        }
      }
    },
    [writeToClipboard]
  );

  const toggleMute = useCallback((e?: React.SyntheticEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setIsMuted((prev) => {
      const next = !prev;
      soundRef.current.muted = next;
      return next;
    });
  }, []);

  const spawnParticles = useCallback(
    (x: number, y: number, count: number, colors: string[], speedScale = 1) => {
      const sim = simRef.current;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (50 + Math.random() * 190) * speedScale;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          size: 2.2 + Math.random() * 3.5,
          alpha: 1,
          decay: 1.4 + Math.random() * 1.4,
          color: colors[Math.floor(Math.random() * colors.length)],
        });
      }
    },
    []
  );

  const resetAndStartGame = useCallback(() => {
    const sim = simRef.current;
    const hY = sim.groundY;
    sim.phase = 'PLAYING';
    sim.baseSpeed = Math.max(350, Math.min(430, sim.width * 0.45));
    sim.speed = sim.baseSpeed;
    sim.distance = 0;
    sim.bonusScore = 0;
    sim.totalScore = 0;
    sim.shakeTime = 0;
    sim.obstacles = [];
    sim.coins = [];
    sim.particles = [];
    sim.popups = [];
    sim.nextObstacleIn = Math.max(380, sim.width * 0.55);
    sim.nextCoinIn = 200;

    sim.hamster.x = Math.max(68, Math.min(130, sim.width * 0.16));
    sim.hamster.y = hY;
    sim.hamster.vy = 0;
    sim.hamster.jumpsUsed = 0;
    sim.hamster.spinAngle = 0;
    sim.hamster.isSpinning = false;
    sim.hamster.squashX = 1;
    sim.hamster.squashY = 1;

    setScore(0);
    setSpeedMultiplier(1);
    setIsNewBest(false);
    setGamePhase('PLAYING');
    soundRef.current.playJump();
  }, []);

  const triggerJump = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'PLAYING') return;

    const h = sim.hamster;
    if (h.jumpsUsed >= h.maxJumps) return;

    const isFirstJump = h.jumpsUsed === 0;
    const jumpImpulse = isFirstJump ? -680 : -610;
    h.vy = jumpImpulse;
    h.jumpsUsed += 1;
    h.squashX = 0.84;
    h.squashY = 1.2;

    if (isFirstJump) {
      soundRef.current.playJump();
      spawnParticles(h.x - 8, sim.groundY - 2, 9, ['#f97316', '#fb923c', '#a1a1aa'], 0.75);
    } else {
      h.isSpinning = true;
      h.spinAngle = 0;
      soundRef.current.playDoubleJump();
      spawnParticles(h.x, h.y - h.radius, 14, ['#9945FF', '#14F195', '#f97316'], 1.05);
    }
  }, [spawnParticles]);

  // Keyboard Controls (Space, ArrowUp, W)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (e.repeat) return;
        const sim = simRef.current;
        if (sim.phase === 'PLAYING') {
          triggerJump();
        } else if (sim.phase === 'START') {
          resetAndStartGame();
        } else if (sim.phase === 'GAME_OVER') {
          if (performance.now() - sim.crashTimestamp > 450) {
            resetAndStartGame();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, { passive: false });
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [resetAndStartGame, triggerJump]);

  // Canvas ResizeObserver + Initial Parallax Skyline
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const initBuildings = (w: number) => {
      const buildings: BgBuilding[] = [];
      let bx = 0;
      while (bx < w + 240) {
        const bw = 28 + Math.random() * 44;
        const bh = 40 + Math.random() * 115;
        buildings.push({
          x: bx,
          width: bw,
          height: bh,
          hue: Math.random() > 0.5 ? 'rgba(153, 69, 255, 0.14)' : 'rgba(249, 115, 22, 0.10)',
        });
        bx += bw + 6 + Math.random() * 16;
      }
      simRef.current.buildings = buildings;
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(260, Math.floor(rect.height));

      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const sim = simRef.current;
      sim.width = w;
      sim.height = h;
      sim.groundY = Math.round(h * 0.77);
      sim.hamster.x = Math.max(64, Math.min(130, w * 0.17));
      if (sim.hamster.y > sim.groundY || sim.phase === 'START') {
        sim.hamster.y = sim.groundY;
      }
      if (sim.buildings.length === 0) {
        initBuildings(w);
      }
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Main Animation & Physics Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let uiScoreCache = -1;
    let uiMultCache = 1;

    const spawnObstaclePattern = () => {
      const sim = simRef.current;
      const isRug = Math.random() < 0.38;
      const speedFactor = (sim.speed - sim.baseSpeed) / 400;

      if (isRug) {
        const w = 56 + Math.random() * 14;
        const h = 48 + Math.random() * 16;
        sim.obstacles.push({
          id: sim.entityId++,
          kind: 'RUG',
          x: sim.width + 40,
          width: w,
          height: h,
          wickTop: 0,
          passed: false,
        });
      } else {
        const h = 52 + Math.random() * Math.min(68, sim.height * 0.19);
        const w = 34 + Math.random() * 10;
        sim.obstacles.push({
          id: sim.entityId++,
          kind: 'RED_CANDLE',
          x: sim.width + 40,
          width: w,
          height: h,
          wickTop: 14 + Math.random() * 16,
          passed: false,
        });
      }

      // Dynamic fair spacing scaled by current velocity
      const minGap = 250 + sim.speed * 0.42;
      const randomExtra = Math.max(80, 210 - speedFactor * 60) * Math.random();
      sim.nextObstacleIn = minGap + randomExtra;
    };

    const spawnCoinCluster = () => {
      const sim = simRef.current;
      const isHustle = Math.random() < 0.34;
      const arcHeight = 52 + Math.random() * 98;
      const count = isHustle ? 1 : Math.random() < 0.55 ? 3 : 2;
      const startX = sim.width + 50;

      for (let i = 0; i < count; i++) {
        sim.coins.push({
          id: sim.entityId++,
          kind: isHustle ? 'HUSTLE' : 'SOL',
          x: startX + i * 44,
          y: sim.groundY - arcHeight - (count === 3 && i === 1 ? 22 : 0),
          radius: isHustle ? 17 : 14,
          phase: Math.random() * Math.PI * 2,
          collected: false,
        });
      }

      sim.nextCoinIn = 230 + Math.random() * 240;
    };

    const drawSolanaLogo = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
      c.save();
      c.translate(x, y);
      c.fillStyle = '#09090b';
      const barW = r * 0.95;
      const barH = r * 0.2;
      const skew = r * 0.22;
      const offsets = [-r * 0.34, 0, r * 0.34];
      offsets.forEach((oy, idx) => {
        c.beginPath();
        const dir = idx === 1 ? -1 : 1;
        c.moveTo(-barW / 2 + dir * skew * 0.5, oy - barH / 2);
        c.lineTo(barW / 2 + dir * skew * 0.5, oy - barH / 2);
        c.lineTo(barW / 2 - dir * skew * 0.5, oy + barH / 2);
        c.lineTo(-barW / 2 - dir * skew * 0.5, oy + barH / 2);
        c.closePath();
        c.fill();
      });
      c.restore();
    };

    const drawHamster = (c: CanvasRenderingContext2D, simObj: typeof simRef.current) => {
      const h = simObj.hamster;
      const onGround = h.y >= simObj.groundY - 0.5;
      const centerX = h.x;
      const centerY = h.y - h.radius * h.squashY;

      c.save();
      c.translate(centerX, centerY);

      // Shadow on floor
      const distFromGround = Math.max(0, simObj.groundY - h.y);
      const shadowScale = Math.max(0.32, 1 - distFromGround / 220);
      c.save();
      c.translate(0, distFromGround + h.radius * h.squashY - 2);
      c.scale(shadowScale, 0.26 * shadowScale);
      c.beginPath();
      c.arc(0, 0, 26, 0, Math.PI * 2);
      c.fillStyle = 'rgba(0, 0, 0, 0.55)';
      c.fill();
      c.restore();

      // Spin on double jump or subtle pitch on velocity
      if (h.isSpinning) {
        c.rotate(h.spinAngle);
      } else if (!onGround) {
        c.rotate(Math.max(-0.28, Math.min(0.28, h.vy * 0.00045)));
      } else {
        c.rotate(Math.sin(h.runCycle * 2) * 0.045);
      }

      c.scale(h.squashX, h.squashY);

      // Double-jump aura ring
      if (h.isSpinning) {
        c.beginPath();
        c.arc(0, 0, 31, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(20, 241, 149, 0.55)';
        c.lineWidth = 2.5;
        c.stroke();
      }

      // Back paws (animated)
      const stride = onGround ? Math.sin(h.runCycle) : 0.6;
      c.fillStyle = '#c2410c';
      c.beginPath();
      c.ellipse(-10 + stride * 7, 18 - Math.max(0, stride) * 4, 6.5, 4, -0.2, 0, Math.PI * 2);
      c.fill();

      // Little round tail
      c.fillStyle = '#fdba74';
      c.beginPath();
      c.arc(-20, 6, 4.5, 0, Math.PI * 2);
      c.fill();

      // Chubby Body
      const bodyGrad = c.createRadialGradient(-2, -4, 4, 0, 2, 24);
      bodyGrad.addColorStop(0, '#fb923c');
      bodyGrad.addColorStop(1, '#ea580c');
      c.fillStyle = bodyGrad;
      c.beginPath();
      c.ellipse(-1, 3, 21, 18.5, 0, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = '#9a3412';
      c.stroke();

      // Cream Belly
      c.fillStyle = '#ffedd5';
      c.beginPath();
      c.ellipse(5, 7, 12, 11.5, 0.15, 0, Math.PI * 2);
      c.fill();

      // Back Ear
      c.fillStyle = '#ea580c';
      c.beginPath();
      c.arc(1, -17, 6.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fda4af';
      c.beginPath();
      c.arc(1.5, -17, 3.2, 0, Math.PI * 2);
      c.fill();

      // Front Ear
      c.fillStyle = '#f97316';
      c.beginPath();
      c.arc(-8, -16, 6.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fda4af';
      c.beginPath();
      c.arc(-7.5, -16, 3.4, 0, Math.PI * 2);
      c.fill();

      // Puffy Cheek
      c.fillStyle = '#ffedd5';
      c.beginPath();
      c.ellipse(12, 1, 7.5, 6, 0, 0, Math.PI * 2);
      c.fill();

      // Eye
      c.fillStyle = '#09090b';
      c.beginPath();
      c.arc(11.5, -6.5, 3.3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(12.6, -7.6, 1.2, 0, Math.PI * 2);
      c.fill();

      // Determined eyebrow
      c.strokeStyle = '#7c2d12';
      c.lineWidth = 2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(8, -11.5);
      c.lineTo(15, -9.8);
      c.stroke();

      // Cute Nose
      c.fillStyle = '#fb7185';
      c.beginPath();
      c.ellipse(19.2, -2.5, 2.5, 1.8, 0, 0, Math.PI * 2);
      c.fill();

      // Whiskers
      c.strokeStyle = 'rgba(255, 237, 213, 0.7)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(15, 0);
      c.lineTo(24, -1.5);
      c.moveTo(15, 2);
      c.lineTo(23.5, 3.2);
      c.stroke();

      // Animated Red Scarf Tails fluttering in wind
      const w1 = Math.sin(h.scarfWave) * 5;
      const w2 = Math.cos(h.scarfWave * 1.25) * 4;
      c.fillStyle = '#dc2626';
      c.beginPath();
      c.moveTo(-9, 2);
      c.quadraticCurveTo(-24, -2 + w1, -36, 4 + w1);
      c.lineTo(-32, 10 + w1);
      c.quadraticCurveTo(-20, 6 + w2, -8, 8);
      c.closePath();
      c.fill();

      c.fillStyle = '#ef4444';
      c.beginPath();
      c.moveTo(-7, 4);
      c.quadraticCurveTo(-20, 9 + w2, -29, 15 + w2);
      c.lineTo(-24, 19 + w2);
      c.quadraticCurveTo(-15, 13 + w1, -6, 9);
      c.closePath();
      c.fill();

      // Scarf collar
      c.fillStyle = '#ef4444';
      c.strokeStyle = '#991b1b';
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect(-10, 1, 23, 6.5, 3.2);
      c.fill();
      c.stroke();

      // Front Paw
      c.fillStyle = '#fdba74';
      c.beginPath();
      c.ellipse(7 - stride * 7, 19 - Math.max(0, -stride) * 4, 6.5, 4, 0.15, 0, Math.PI * 2);
      c.fill();

      c.restore();
    };

    const drawObstacle = (c: CanvasRenderingContext2D, obs: Obstacle, groundY: number) => {
      const topY = groundY - obs.height;

      if (obs.kind === 'RED_CANDLE') {
        const cx = obs.x + obs.width / 2;

        c.save();
        // Outer red neon glow
        c.shadowColor = '#ef4444';
        c.shadowBlur = 14;

        // Upper wick
        c.strokeStyle = '#fca5a5';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(cx, topY - obs.wickTop);
        c.lineTo(cx, topY);
        c.stroke();

        // Candle body
        const grad = c.createLinearGradient(obs.x, topY, obs.x + obs.width, groundY);
        grad.addColorStop(0, '#ef4444');
        grad.addColorStop(1, '#991b1b');
        c.fillStyle = grad;
        c.strokeStyle = '#fecaca';
        c.lineWidth = 1.6;
        c.beginPath();
        c.roundRect(obs.x, topY, obs.width, obs.height, 4);
        c.fill();
        c.stroke();
        c.shadowBlur = 0;

        // Gloss highlight
        c.fillStyle = 'rgba(255,255,255,0.16)';
        c.fillRect(obs.x + 4, topY + 4, 4, obs.height - 8);

        // Label inside/vertical or tag above
        c.fillStyle = '#fef2f2';
        c.font = '700 9px "JetBrains Mono", monospace';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.save();
        c.translate(cx, topY + obs.height / 2);
        c.rotate(-Math.PI / 2);
        c.fillText('RED CANDLE', 0, 0);
        c.restore();

        c.restore();
      } else {
        // Warning Hazard Block ("RUG")
        c.save();
        c.shadowColor = '#ef4444';
        c.shadowBlur = 16;

        c.fillStyle = '#18181b';
        c.strokeStyle = '#ef4444';
        c.lineWidth = 2.5;
        c.beginPath();
        c.roundRect(obs.x, topY, obs.width, obs.height, 6);
        c.fill();
        c.stroke();
        c.shadowBlur = 0;

        // Hazard stripes top & bottom
        c.save();
        c.beginPath();
        c.roundRect(obs.x + 2, topY + 2, obs.width - 4, obs.height - 4, 4);
        c.clip();

        c.fillStyle = 'rgba(239, 68, 68, 0.25)';
        for (let sx = -20; sx < obs.width + 20; sx += 12) {
          c.beginPath();
          c.moveTo(obs.x + sx, topY);
          c.lineTo(obs.x + sx + 6, topY);
          c.lineTo(obs.x + sx - 4, topY + 11);
          c.lineTo(obs.x + sx - 10, topY + 11);
          c.closePath();
          c.fill();

          c.beginPath();
          c.moveTo(obs.x + sx, groundY - 11);
          c.lineTo(obs.x + sx + 6, groundY - 11);
          c.lineTo(obs.x + sx - 4, groundY);
          c.lineTo(obs.x + sx - 10, groundY);
          c.closePath();
          c.fill();
        }
        c.restore();

        // Bold "RUG" text
        c.fillStyle = '#f87171';
        c.font = '800 14px "Outfit", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('RUG', obs.x + obs.width / 2, topY + obs.height / 2 + 1);
        c.restore();
      }
    };

    const drawCoin = (c: CanvasRenderingContext2D, coin: Collectible, timeSec: number) => {
      const bobY = coin.y + Math.sin(timeSec * 5 + coin.phase) * 5;
      c.save();

      if (coin.kind === 'SOL') {
        c.shadowColor = '#14F195';
        c.shadowBlur = 12;
        const grad = c.createLinearGradient(
          coin.x - coin.radius,
          bobY - coin.radius,
          coin.x + coin.radius,
          bobY + coin.radius
        );
        grad.addColorStop(0, '#9945FF');
        grad.addColorStop(1, '#14F195');
        c.fillStyle = grad;
        c.beginPath();
        c.arc(coin.x, bobY, coin.radius, 0, Math.PI * 2);
        c.fill();

        c.lineWidth = 1.6;
        c.strokeStyle = '#ffffff';
        c.stroke();
        c.shadowBlur = 0;

        drawSolanaLogo(c, coin.x, bobY, coin.radius);
      } else {
        // $HUSTLE Coin
        c.shadowColor = '#f97316';
        c.shadowBlur = 18;
        const grad = c.createRadialGradient(
          coin.x - 4,
          bobY - 4,
          2,
          coin.x,
          bobY,
          coin.radius
        );
        grad.addColorStop(0, '#fde047');
        grad.addColorStop(0.55, '#f97316');
        grad.addColorStop(1, '#c2410c');
        c.fillStyle = grad;
        c.beginPath();
        c.arc(coin.x, bobY, coin.radius, 0, Math.PI * 2);
        c.fill();

        c.lineWidth = 2;
        c.strokeStyle = '#ffedd5';
        c.stroke();
        c.shadowBlur = 0;

        c.fillStyle = '#09090b';
        c.font = '900 12px "Outfit", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('$H', coin.x, bobY + 1);
      }

      c.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.045, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const timeSec = now / 1000;
      const sim = simRef.current;

      const dpr = canvas.width / sim.width;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Update simulation
      if (sim.phase === 'PLAYING') {
        // Gradually scale speed up to ~2.2x
        const speedBoost = Math.min(430, sim.distance * 0.018);
        sim.speed = sim.baseSpeed + speedBoost;
        const mult = Number((sim.speed / sim.baseSpeed).toFixed(1));
        if (mult !== uiMultCache) {
          uiMultCache = mult;
          setSpeedMultiplier(mult);
        }

        const dx = sim.speed * dt;
        sim.distance += dx;
        sim.gridOffset = (sim.gridOffset + dx) % 48;

        // Parallax buildings
        for (const b of sim.buildings) {
          b.x -= dx * 0.14;
        }
        if (sim.buildings.length > 0 && sim.buildings[0].x + sim.buildings[0].width < -20) {
          const first = sim.buildings.shift()!;
          const last = sim.buildings[sim.buildings.length - 1];
          first.x = last.x + last.width + 6 + Math.random() * 18;
          sim.buildings.push(first);
        }

        // Hamster Physics
        const h = sim.hamster;
        const gravity = 2050;
        h.vy += gravity * dt;
        h.y += h.vy * dt;

        // Recover squash & stretch smoothly
        h.squashX += (1 - h.squashX) * Math.min(1, dt * 14);
        h.squashY += (1 - h.squashY) * Math.min(1, dt * 14);
        h.scarfWave += dt * 13;

        if (h.isSpinning) {
          h.spinAngle += dt * 15;
          if (h.spinAngle >= Math.PI * 2) {
            h.spinAngle = 0;
            h.isSpinning = false;
          }
        }

        if (h.y >= sim.groundY) {
          const wasInAir = h.jumpsUsed > 0 && h.vy > 140;
          h.y = sim.groundY;
          h.vy = 0;
          h.jumpsUsed = 0;
          h.isSpinning = false;
          h.spinAngle = 0;
          h.runCycle += dt * (sim.speed * 0.042);

          if (wasInAir) {
            h.squashX = 1.18;
            h.squashY = 0.84;
            spawnParticles(h.x, sim.groundY - 2, 7, ['#a1a1aa', '#f97316'], 0.65);
          }

          // Continuous dust trail
          h.dustTimer -= dt;
          if (h.dustTimer <= 0) {
            h.dustTimer = 0.055;
            sim.particles.push({
              x: h.x - 16,
              y: sim.groundY - 3 - Math.random() * 4,
              vx: -sim.speed * 0.35 - Math.random() * 40,
              vy: -15 - Math.random() * 35,
              size: 2 + Math.random() * 2.5,
              alpha: 0.65,
              decay: 2.3,
              color: Math.random() > 0.35 ? '#71717a' : '#f97316',
            });
          }
        }

        // Spawn obstacles
        sim.nextObstacleIn -= dx;
        if (sim.nextObstacleIn <= 0) {
          spawnObstaclePattern();
        }

        // Spawn coins
        sim.nextCoinIn -= dx;
        if (sim.nextCoinIn <= 0) {
          spawnCoinCluster();
        }

        // Update & Check Obstacles (forgiving hitbox)
        const hx = h.x;
        const hy = h.y - h.radius;
        const hitR = h.radius * 0.72;

        for (let i = sim.obstacles.length - 1; i >= 0; i--) {
          const obs = sim.obstacles[i];
          obs.x -= dx;

          const rectLeft = obs.x + 5;
          const rectRight = obs.x + obs.width - 5;
          const rectTop = sim.groundY - obs.height + 5;
          const rectBottom = sim.groundY;

          const closestX = Math.max(rectLeft, Math.min(hx, rectRight));
          const closestY = Math.max(rectTop, Math.min(hy, rectBottom));
          const distX = hx - closestX;
          const distY = hy - closestY;

          if (distX * distX + distY * distY < hitR * hitR) {
            // Crash!
            sim.phase = 'GAME_OVER';
            sim.shakeTime = 0.32;
            sim.crashTimestamp = performance.now();
            soundRef.current.playCrash();
            spawnParticles(hx, hy, 28, ['#ef4444', '#f97316', '#fde047', '#ffffff'], 1.4);

            const finalScore = Math.floor(sim.distance / 18) + sim.bonusScore;
            sim.totalScore = finalScore;
            setScore(finalScore);
            setCrashReason(obs.kind);

            if (finalScore > sim.bestScore) {
              sim.bestScore = finalScore;
              setBestScore(finalScore);
              setIsNewBest(true);
              try {
                localStorage.setItem(BEST_SCORE_KEY, String(finalScore));
              } catch {
                // ignore storage quota errors
              }
            } else {
              setIsNewBest(false);
            }

            setGamePhase('GAME_OVER');
            break;
          }

          if (obs.x + obs.width < -60) {
            sim.obstacles.splice(i, 1);
          }
        }

        // Update & Check Collectibles
        for (let i = sim.coins.length - 1; i >= 0; i--) {
          const coin = sim.coins[i];
          coin.x -= dx;

          if (!coin.collected) {
            const bobY = coin.y + Math.sin(timeSec * 5 + coin.phase) * 5;
            const ddx = hx - coin.x;
            const ddy = hy - bobY;
            const pickupR = h.radius + coin.radius + 4;
            if (ddx * ddx + ddy * ddy < pickupR * pickupR) {
              coin.collected = true;
              const pts = coin.kind === 'HUSTLE' ? 25 : 10;
              sim.bonusScore += pts;
              soundRef.current.playCoin(coin.kind);

              if (coin.kind === 'HUSTLE') {
                spawnParticles(coin.x, bobY, 16, ['#f97316', '#fde047', '#ffffff'], 1.15);
                sim.popups.push({
                  x: coin.x,
                  y: bobY - 12,
                  vy: -58,
                  text: '+25',
                  color: '#fb923c',
                  alpha: 1,
                });
              } else {
                spawnParticles(coin.x, bobY, 13, ['#9945FF', '#14F195', '#ffffff'], 1.0);
                sim.popups.push({
                  x: coin.x,
                  y: bobY - 12,
                  vy: -52,
                  text: '+10',
                  color: '#14F195',
                  alpha: 1,
                });
              }
            }
          }

          if (coin.collected || coin.x < -50) {
            sim.coins.splice(i, 1);
          }
        }

        // Update score display smoothly
        const currentScore = Math.floor(sim.distance / 18) + sim.bonusScore;
        sim.totalScore = currentScore;
        if (currentScore !== uiScoreCache) {
          uiScoreCache = currentScore;
          setScore(currentScore);
        }
      } else if (sim.phase === 'START') {
        // Gentle idle preview animation on start screen
        const idleDx = 150 * dt;
        sim.gridOffset = (sim.gridOffset + idleDx) % 48;
        sim.hamster.runCycle += dt * 9;
        sim.hamster.scarfWave += dt * 10;
        for (const b of sim.buildings) {
          b.x -= idleDx * 0.14;
        }
        if (sim.buildings.length > 0 && sim.buildings[0].x + sim.buildings[0].width < -20) {
          const first = sim.buildings.shift()!;
          const last = sim.buildings[sim.buildings.length - 1];
          first.x = last.x + last.width + 6 + Math.random() * 18;
          sim.buildings.push(first);
        }
      }

      // Particles & Floating Popups continue animating even on Game Over
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        p.alpha -= p.decay * dt;
        if (p.alpha <= 0) {
          sim.particles.splice(i, 1);
        }
      }

      for (let i = sim.popups.length - 1; i >= 0; i--) {
        const pop = sim.popups[i];
        pop.y += pop.vy * dt;
        pop.alpha -= dt * 1.45;
        if (pop.alpha <= 0) {
          sim.popups.splice(i, 1);
        }
      }

      // Screen shake on crash
      if (sim.shakeTime > 0) {
        sim.shakeTime = Math.max(0, sim.shakeTime - dt);
        const mag = (sim.shakeTime / 0.32) * 8;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // ---------------- RENDER ----------------
      // 1. Deep Obsidian Sky + Horizon Glow
      const skyGrad = ctx.createLinearGradient(0, 0, 0, sim.groundY);
      skyGrad.addColorStop(0, '#09090b');
      skyGrad.addColorStop(0.65, '#0f0a1a');
      skyGrad.addColorStop(1, '#1a1026');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, sim.width, sim.groundY);

      // Ambient horizon radial aura
      const auraGrad = ctx.createRadialGradient(
        sim.width * 0.5,
        sim.groundY,
        10,
        sim.width * 0.5,
        sim.groundY,
        sim.width * 0.65
      );
      auraGrad.addColorStop(0, 'rgba(153, 69, 255, 0.22)');
      auraGrad.addColorStop(0.5, 'rgba(249, 115, 22, 0.08)');
      auraGrad.addColorStop(1, 'rgba(9, 9, 11, 0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, 0, sim.width, sim.groundY);

      // 2. Parallax Cyber Skyline
      for (const b of sim.buildings) {
        ctx.fillStyle = 'rgba(24, 24, 27, 0.72)';
        ctx.fillRect(b.x, sim.groundY - b.height, b.width, b.height);
        ctx.strokeStyle = b.hue;
        ctx.lineWidth = 1;
        ctx.strokeRect(b.x, sim.groundY - b.height, b.width, b.height);
      }

      // 3. Scrolling Neon Perspective Grid Floor
      const floorH = sim.height - sim.groundY;
      const floorGrad = ctx.createLinearGradient(0, sim.groundY, 0, sim.height);
      floorGrad.addColorStop(0, '#130b24');
      floorGrad.addColorStop(1, '#09090b');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, sim.groundY, sim.width, floorH);

      // Perspective radiating lines
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, sim.groundY, sim.width, floorH);
      ctx.clip();

      const vanishX = sim.width * 0.5;
      const vanishY = sim.groundY - 40;
      ctx.strokeStyle = 'rgba(153, 69, 255, 0.34)';
      ctx.lineWidth = 1;
      const numRays = 16;
      for (let i = -numRays; i <= numRays; i++) {
        const scrollShift = (sim.gridOffset / 48) * (sim.width / 10);
        const bottomX = vanishX + i * (sim.width / 9) - scrollShift;
        const t = (sim.groundY - vanishY) / (sim.height - vanishY);
        const startX = vanishX + (bottomX - vanishX) * t;
        ctx.beginPath();
        ctx.moveTo(startX, sim.groundY);
        ctx.lineTo(bottomX, sim.height);
        ctx.stroke();
      }

      // Receding horizontal grid lines
      const rows = 6;
      for (let r = 1; r <= rows; r++) {
        const norm = r / rows;
        const yPos = sim.groundY + Math.pow(norm, 1.75) * floorH;
        ctx.strokeStyle = `rgba(249, 115, 22, ${0.14 + norm * 0.18})`;
        ctx.beginPath();
        ctx.moveTo(0, yPos);
        ctx.lineTo(sim.width, yPos);
        ctx.stroke();
      }
      ctx.restore();

      // Bright Neon Horizon Track Line
      ctx.save();
      ctx.shadowColor = '#14F195';
      ctx.shadowBlur = 10;
      const railGrad = ctx.createLinearGradient(0, 0, sim.width, 0);
      railGrad.addColorStop(0, '#9945FF');
      railGrad.addColorStop(0.5, '#14F195');
      railGrad.addColorStop(1, '#f97316');
      ctx.strokeStyle = railGrad;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, sim.groundY);
      ctx.lineTo(sim.width, sim.groundY);
      ctx.stroke();
      ctx.restore();

      // 4. Collectibles
      for (const coin of sim.coins) {
        if (!coin.collected) {
          drawCoin(ctx, coin, timeSec);
        }
      }

      // 5. Obstacles
      for (const obs of sim.obstacles) {
        drawObstacle(ctx, obs, sim.groundY);
      }

      // 6. Player Hamster
      drawHamster(ctx, sim);

      // 7. Particles
      for (const p of sim.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 8. Floating "+10" / "+25" Score Popups
      for (const pop of sim.popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pop.alpha);
        ctx.font = '800 18px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = pop.color;
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 6;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [spawnParticles]);

  const tweetText = encodeURIComponent(
    `I just scored ${score} in Hustle Hamster Run! 🐹🚀 Can you survive the Solana trenches? CA: ${CONTRACT_ADDRESS} #HUSTLE #Solana`
  );
  const twitterShareUrl = `https://twitter.com/intent/tweet?text=${tweetText}`;

  return (
    <div className="h-dvh w-full bg-[#09090b] text-zinc-100 flex flex-col overflow-hidden font-sans">
      {/* Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-13 sm:h-14 shrink-0 border-b border-zinc-800/80 bg-[#09090b]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand Badge */}
          <div className="flex items-center gap-2 min-w-0 shrink">
            <HamsterBrandIcon className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <span className="font-display font-extrabold tracking-tight text-xs sm:text-base text-white whitespace-nowrap truncate">
              HUSTLE HAMSTER <span className="text-[#f97316]">($HUSTLE)</span>
            </span>
          </div>

          {/* Center/Right: Copy CA + Buy CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copyContractAddress('top')}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg border border-zinc-700/80 bg-zinc-900 hover:bg-zinc-800 hover:border-[#9945FF]/60 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9945FF]"
              aria-label="Copy contract address"
            >
              {copiedTop ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#14F195]" />
                  <span className="text-[#14F195]">CA Copied! ✓</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Copy CA</span>
                </>
              )}
            </button>

            <a
              href={PUMP_FUN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-[#14F195] hover:bg-[#10d984] text-[#09090b] font-display font-bold text-xs sm:text-sm shadow-[0_0_18px_rgba(20,241,149,0.38)] hover:shadow-[0_0_24px_rgba(20,241,149,0.55)] transition-all whitespace-nowrap shrink-0 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span>Buy $HUSTLE</span>
              <ExternalLink className="w-3.5 h-3.5 hidden sm:inline" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Game Arena */}
      <main className="flex-1 min-h-0 w-full max-w-6xl mx-auto px-2 sm:px-5 py-2 sm:py-3 flex flex-col">
        <div
          ref={containerRef}
          onPointerDown={() => {
            if (gamePhase === 'PLAYING') {
              triggerJump();
            }
          }}
          className="relative flex-1 min-h-0 w-full rounded-xl overflow-hidden border border-zinc-800 bg-[#09090b] shadow-[0_0_50px_rgba(153,69,255,0.12)] touch-none select-none cursor-pointer"
        >
          <canvas ref={canvasRef} className="block w-full h-full" />

          {/* In-Game HUD */}
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-3 z-10">
            <div className="flex flex-col gap-0.5 bg-[#09090b]/70 backdrop-blur-sm border border-zinc-800/80 rounded-lg px-3 py-2">
              <div className="flex items-baseline gap-2.5">
                <span className="text-[11px] font-medium text-zinc-400">Score</span>
                <span className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums leading-none">
                  {score.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400 tabular-nums">
                <span>Best: {bestScore.toLocaleString()}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#f97316]">{speedMultiplier.toFixed(1)}x</span>
              </div>
            </div>

            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={toggleMute}
              className="pointer-events-auto inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#09090b]/75 backdrop-blur-sm border border-zinc-800/90 hover:border-zinc-600 text-zinc-200 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f97316]"
              aria-label={isMuted ? 'Unmute game audio' : 'Mute game audio'}
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <VolumeX className="w-5 h-5 text-zinc-400" /> : <Volume2 className="w-5 h-5 text-[#14F195]" />}
            </button>
          </div>

          {/* Start Overlay */}
          {gamePhase === 'START' && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#09090b]/60 backdrop-blur-[2px] cursor-default"
            >
              <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#09090b]/92 p-6 sm:p-8 text-center shadow-[0_0_40px_rgba(249,115,22,0.16)]">
                <div className="flex justify-center mb-3">
                  <HamsterBrandIcon className="w-14 h-14" />
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-white">
                  HUSTLE HAMSTER <span className="text-[#f97316]">RUN</span>
                </h1>
                <p className="mt-2 text-sm text-zinc-300">
                  Tap or Space to Jump • Double Jump Enabled
                </p>

                <div className="mt-4 flex items-center justify-center gap-4 text-xs font-mono text-zinc-400">
                  <span className="text-[#14F195]">SOL +10</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#f97316]">$HUSTLE +25</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-red-400">Avoid Candles &amp; Rugs</span>
                </div>

                <button
                  type="button"
                  onClick={resetAndStartGame}
                  className="mt-6 w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#f97316] hover:bg-[#ea580c] active:scale-[0.98] text-[#09090b] font-display font-extrabold text-base tracking-wide shadow-[0_0_24px_rgba(249,115,22,0.45)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>START RUNNING</span>
                </button>
              </div>
            </div>
          )}

          {/* Viral Game Over Modal */}
          {gamePhase === 'GAME_OVER' && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#09090b]/75 backdrop-blur-sm cursor-default"
            >
              <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[#09090b]/95 p-5 sm:p-7 text-center shadow-[0_0_45px_rgba(239,68,68,0.2)]">
                <h2 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-red-500">
                  REKT BY RED CANDLE!
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  {crashReason === 'RUG' ? 'Caught in a sudden rug hazard' : 'Wiped out on a red candle wick'}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                  <div>
                    <div className="text-xs text-zinc-400">Final Score</div>
                    <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
                      {score.toLocaleString()}
                    </div>
                  </div>
                  <div className="border-l border-zinc-800 pl-3">
                    <div className="text-xs text-zinc-400">
                      Best Score{' '}
                      {isNewBest && <span className="text-[#14F195] font-semibold">· New!</span>}
                    </div>
                    <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#f97316] tabular-nums">
                      {bestScore.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={resetAndStartGame}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#f97316] hover:bg-[#ea580c] active:scale-[0.98] text-[#09090b] font-display font-extrabold text-sm sm:text-base transition-all cursor-pointer shadow-[0_0_20px_rgba(249,115,22,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Play Again</span>
                  </button>

                  <a
                    href={twitterShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#9945FF] hover:bg-[#8432eb] text-white font-display font-bold text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share Score on X</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => copyGameLink('modal')}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-zinc-700/90 bg-zinc-900 hover:bg-zinc-800 hover:border-[#14F195]/60 text-zinc-100 font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14F195]"
                  >
                    {copiedLinkModal ? (
                      <>
                        <Check className="w-4 h-4 text-[#14F195]" />
                        <span className="text-[#14F195]">Game Link Copied! ✓</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-4 h-4 text-[#14F195]" />
                        <span>Share Game Link</span>
                      </>
                    )}
                  </button>

                  <a
                    href={DEXSCREENER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-[#14F195] transition-colors whitespace-nowrap"
                  >
                    <span>View Chart on DexScreener</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Compact Bottom Info Strip */}
      <footer className="shrink-0 border-t border-zinc-800/80 bg-[#09090b] px-3 sm:px-5 py-2">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1.5 text-[11px] sm:text-xs text-zinc-400">
          <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto max-w-full min-w-0">
            <span className="text-zinc-500 shrink-0">CA:</span>
            <code className="font-mono text-zinc-300 truncate min-w-0 flex-1 sm:flex-initial select-all">
              {CONTRACT_ADDRESS}
            </code>
            <button
              type="button"
              onClick={() => copyContractAddress('footer')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-zinc-800 bg-zinc-900 hover:border-zinc-600 text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              aria-label="Copy full contract address"
            >
              {copiedFooter ? (
                <>
                  <Check className="w-3 h-3 text-[#14F195]" />
                  <span className="text-[#14F195]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => copyGameLink('footer')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-zinc-800 bg-zinc-900 hover:border-[#14F195]/60 text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              aria-label="Copy game link to clipboard"
            >
              {copiedLinkFooter ? (
                <>
                  <Check className="w-3 h-3 text-[#14F195]" />
                  <span className="text-[#14F195]">Link Copied! ✓</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3 h-3 text-[#14F195]" />
                  <span>Share Game Link</span>
                </>
              )}
            </button>
          </div>

          <p className="text-zinc-500 text-center whitespace-nowrap">
            Community meme coin game • 0% dev pre-mine • Built for fun.
          </p>
        </div>
      </footer>
    </div>
  );
}
