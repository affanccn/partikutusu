'use client';

import {
  type EyeballChallengeKind,
  type EyeballGamePrivateState,
  type EyeballGamePublicState,
  type EyeballPoint,
} from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Crosshair, Eye, RotateCcw, Send } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { formatClock, formatScore, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface EyeballGameViewProps {
  publicState: EyeballGamePublicState;
  privateState: EyeballGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const STAGE_W = 1000;
const STAGE_H = 600;

const CHALLENGE_TITLES: Record<EyeballChallengeKind, string> = {
  ANGLE: 'Göz Kararı Açı Kur',
  MIDPOINT: 'Tam Orta Noktayı Bul',
  CIRCLE: 'Referans Yarıçapla Daire Çiz',
  COUNT_DOTS: 'Noktaları Hızlıca Say',
  BALL_LANDING: 'Topun Düşeceği Yeri Tahmin Et',
};

function pointsToSvgPath(pts: readonly EyeballPoint[]): string {
  if (pts.length === 0) return '';
  return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

export function EyeballGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: EyeballGameViewProps) {
  const [angleDeg, setAngleDeg] = useState<number>(45);
  const [midpoint, setMidpoint] = useState<EyeballPoint>({ x: 500, y: 300 });
  const [circlePoints, setCirclePoints] = useState<EyeballPoint[]>([]);
  const [isDrawingCircle, setIsDrawingCircle] = useState(false);
  const [countInput, setCountInput] = useState('');
  const [landingX, setLandingX] = useState<number>(650);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setAngleDeg(45);
    setMidpoint({ x: 500, y: 300 });
    setCirclePoints([]);
    setIsDrawingCircle(false);
    setCountInput('');
    setLandingX(650);
  }, [publicState.roundIndex]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Göz Kararı Tamamlandı!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const getStageCoords = (e: ReactPointerEvent<SVGSVGElement>): EyeballPoint | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.round(
        Math.min(STAGE_W, Math.max(0, ((e.clientX - rect.left) / rect.width) * STAGE_W)),
      ),
      y: Math.round(
        Math.min(STAGE_H, Math.max(0, ((e.clientY - rect.top) / rect.height) * STAGE_H)),
      ),
    };
  };

  const { prompt } = publicState;
  const isPlaying = publicState.phase === 'PLAYING';
  const hasSubmitted = Boolean(privateState?.hasSubmitted);

  // COUNT_DOTS görünürlüğü sunucu zamanına göre yerel sayılır
  const dotsVisible =
    prompt.kind === 'COUNT_DOTS'
      ? publicState.phase === 'REVEAL' ||
        (remainingMs !== null &&
          publicState.phaseEndsAt !== null &&
          publicState.phaseEndsAt - remainingMs < prompt.hideDotsAt)
      : true;

  const handleStagePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!isPlaying || hasSubmitted || isActionPending) return;
    const pt = getStageCoords(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);

    if (prompt.kind === 'ANGLE') {
      const vx = 500;
      const vy = 420;
      const rawRad = Math.atan2(vy - pt.y, pt.x - vx);
      const baseRad = (prompt.baseAngleDeg * Math.PI) / 180;
      let relDeg = ((rawRad - baseRad) * 180) / Math.PI;
      while (relDeg < 0) relDeg += 360;
      if (relDeg >= 270) relDeg = 1;
      else if (relDeg > 180) relDeg = 180;
      setAngleDeg(Math.round(Math.max(1, Math.min(180, relDeg))));
    } else if (prompt.kind === 'MIDPOINT') {
      setMidpoint(pt);
    } else if (prompt.kind === 'CIRCLE') {
      setCirclePoints([pt]);
      setIsDrawingCircle(true);
    } else if (prompt.kind === 'BALL_LANDING') {
      setLandingX(pt.x);
    }
  };

  const handleStagePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!isPlaying || hasSubmitted || isActionPending) return;
    if (e.buttons === 0 && e.pressure === 0 && !isDrawingCircle) return;
    const pt = getStageCoords(e);
    if (!pt) return;

    if (prompt.kind === 'ANGLE') {
      const vx = 500;
      const vy = 420;
      const rawRad = Math.atan2(vy - pt.y, pt.x - vx);
      const baseRad = (prompt.baseAngleDeg * Math.PI) / 180;
      let relDeg = ((rawRad - baseRad) * 180) / Math.PI;
      while (relDeg < 0) relDeg += 360;
      if (relDeg >= 270) relDeg = 1;
      else if (relDeg > 180) relDeg = 180;
      setAngleDeg(Math.round(Math.max(1, Math.min(180, relDeg))));
    } else if (prompt.kind === 'MIDPOINT') {
      setMidpoint(pt);
    } else if (prompt.kind === 'CIRCLE' && isDrawingCircle) {
      setCirclePoints((prev) => {
        if (prev.length >= 90) return prev;
        const last = prev[prev.length - 1];
        if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 10) {
          return prev;
        }
        return [...prev, pt];
      });
    } else if (prompt.kind === 'BALL_LANDING') {
      setLandingX(pt.x);
    }
  };

  const handleStagePointerUp = () => {
    setIsDrawingCircle(false);
  };

  const handleCountSubmit = (event: FormEvent) => {
    event.preventDefault();
    const num = Number(countInput.trim());
    if (!Number.isInteger(num) || num < 1 || num > 200) return;
    void onAction({ type: 'SUBMIT_COUNT', count: num });
  };

  const parsedCount = Number(countInput.trim());
  const isCountValid = Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 200;

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-cyan-400/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-cyan-500/20 px-2.5 py-1 text-xs font-bold text-cyan-200">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-indigo-100">
            {CHALLENGE_TITLES[prompt.kind]}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Görev Talimatı */}
      <section className="rounded-2xl border border-indigo-400/25 bg-[#130f32]/95 p-4 text-center shadow-lg">
        {prompt.kind === 'ANGLE' ? (
          <p className="font-display text-lg font-extrabold text-white">
            Tam <span className="text-amber-300">{prompt.targetAngleDeg}°</span> açı oluştur!
          </p>
        ) : null}
        {prompt.kind === 'MIDPOINT' ? (
          <p className="font-display text-lg font-extrabold text-white">
            İki nokta arasındaki <span className="text-amber-300">tam orta noktayı</span> işaretle!
          </p>
        ) : null}
        {prompt.kind === 'CIRCLE' ? (
          <p className="font-display text-lg font-extrabold text-white">
            Üstteki <span className="text-amber-300">yarıçap çubuğu</span> kadar yarıçaplı daire
            çiz!
          </p>
        ) : null}
        {prompt.kind === 'COUNT_DOTS' ? (
          <p className="font-display text-lg font-extrabold text-white">
            {dotsVisible
              ? 'Ekrandaki noktaları hemen say! (5 sn sonra gizlenir)'
              : 'Süre geçti! Kaç nokta vardı?'}
          </p>
        ) : null}
        {prompt.kind === 'BALL_LANDING' ? (
          <p className="font-display text-lg font-extrabold text-white">
            Topun çizgide <span className="text-amber-300">nereye düşeceğini</span> işaretle!
          </p>
        ) : null}
        <p className="mt-1 text-xs text-indigo-200/75">
          {publicState.submittedCount}/{publicState.totalActiveCount} kişi gönderdi
        </p>
      </section>

      {/* Etkileşimli Sahne */}
      <section className="overflow-hidden rounded-2xl border border-cyan-400/30 bg-[#0d2236] shadow-2xl">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          onLostPointerCapture={handleStagePointerUp}
          style={{ touchAction: 'none' }}
          className={`block h-auto w-full select-none ${
            isPlaying && !hasSubmitted && prompt.kind !== 'COUNT_DOTS'
              ? 'cursor-crosshair'
              : 'cursor-default'
          }`}
        >
          <rect width={STAGE_W} height={STAGE_H} fill="#0e2438" />
          {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((gx) => (
            <line
              key={`sx-${gx}`}
              x1={gx}
              y1={0}
              x2={gx}
              y2={STAGE_H}
              stroke="rgba(148,163,184,0.1)"
            />
          ))}
          {[100, 200, 300, 400, 500].map((gy) => (
            <line
              key={`sy-${gy}`}
              x1={0}
              y1={gy}
              x2={STAGE_W}
              y2={gy}
              stroke="rgba(148,163,184,0.1)"
            />
          ))}

          {/* 1. ANGLE */}
          {prompt.kind === 'ANGLE'
            ? (() => {
                const vx = 500;
                const vy = 420;
                const len = 300;
                const baseRad = (prompt.baseAngleDeg * Math.PI) / 180;
                const bx = vx + Math.cos(baseRad) * len;
                const by = vy - Math.sin(baseRad) * len;
                const activeDeg =
                  privateState?.mySubmission?.kind === 'ANGLE'
                    ? privateState.mySubmission.angleDeg
                    : angleDeg;
                const userRad = ((prompt.baseAngleDeg + activeDeg) * Math.PI) / 180;
                const ux = vx + Math.cos(userRad) * len;
                const uy = vy - Math.sin(userRad) * len;
                const solRad =
                  publicState.reveal?.solution.kind === 'ANGLE'
                    ? ((prompt.baseAngleDeg + publicState.reveal.solution.targetAngleDeg) *
                        Math.PI) /
                      180
                    : null;
                return (
                  <g>
                    <line
                      x1={vx}
                      y1={vy}
                      x2={bx}
                      y2={by}
                      stroke="#94a3b8"
                      strokeWidth={6}
                      strokeLinecap="round"
                    />
                    <line
                      x1={vx}
                      y1={vy}
                      x2={ux}
                      y2={uy}
                      stroke="#fb923c"
                      strokeWidth={7}
                      strokeLinecap="round"
                    />
                    <circle
                      cx={ux}
                      cy={uy}
                      r={14}
                      fill="#fb923c"
                      stroke="#0b1528"
                      strokeWidth={3}
                    />
                    <circle cx={vx} cy={vy} r={10} fill="#ffffff" />
                    {solRad !== null ? (
                      <line
                        x1={vx}
                        y1={vy}
                        x2={vx + Math.cos(solRad) * len}
                        y2={vy - Math.sin(solRad) * len}
                        stroke="#34d399"
                        strokeWidth={6}
                        strokeDasharray="10 7"
                        strokeLinecap="round"
                      />
                    ) : null}
                  </g>
                );
              })()
            : null}

          {/* 2. MIDPOINT */}
          {prompt.kind === 'MIDPOINT'
            ? (() => {
                const activePt =
                  privateState?.mySubmission?.kind === 'MIDPOINT'
                    ? { x: privateState.mySubmission.x, y: privateState.mySubmission.y }
                    : midpoint;
                const sol =
                  publicState.reveal?.solution.kind === 'MIDPOINT'
                    ? publicState.reveal.solution
                    : null;
                return (
                  <g>
                    <line
                      x1={prompt.ax}
                      y1={prompt.ay}
                      x2={prompt.bx}
                      y2={prompt.by}
                      stroke="#64748b"
                      strokeWidth={5}
                      strokeDasharray="8 8"
                    />
                    <circle cx={prompt.ax} cy={prompt.ay} r={13} fill="#38bdf8" />
                    <circle cx={prompt.bx} cy={prompt.by} r={13} fill="#38bdf8" />
                    <circle
                      cx={activePt.x}
                      cy={activePt.y}
                      r={14}
                      fill="#fb923c"
                      stroke="#0b1528"
                      strokeWidth={3}
                    />
                    {sol ? (
                      <>
                        <circle
                          cx={sol.mx}
                          cy={sol.my}
                          r={14}
                          fill="#34d399"
                          stroke="#0b1528"
                          strokeWidth={3}
                        />
                        <line
                          x1={activePt.x}
                          y1={activePt.y}
                          x2={sol.mx}
                          y2={sol.my}
                          stroke="#34d399"
                          strokeWidth={3}
                          strokeDasharray="5 4"
                        />
                      </>
                    ) : null}
                  </g>
                );
              })()
            : null}

          {/* 3. CIRCLE */}
          {prompt.kind === 'CIRCLE'
            ? (() => {
                const pts =
                  privateState?.mySubmission?.kind === 'CIRCLE'
                    ? privateState.mySubmission.points
                    : circlePoints;
                const sol =
                  publicState.reveal?.solution.kind === 'CIRCLE'
                    ? publicState.reveal.solution
                    : null;
                return (
                  <g>
                    {/* Referans Yarıçap Çubuğu */}
                    <line
                      x1={80}
                      y1={56}
                      x2={80 + prompt.targetRadius}
                      y2={56}
                      stroke="#facc15"
                      strokeWidth={6}
                      strokeLinecap="round"
                    />
                    <circle cx={80} cy={56} r={5} fill="#facc15" />
                    <circle cx={80 + prompt.targetRadius} cy={56} r={5} fill="#facc15" />
                    <text x={80} y={36} fontSize="16" fontWeight="700" fill="#fde68a">
                      Hedef Yarıçap (r)
                    </text>

                    {/* Merkez Nokta */}
                    <circle cx={prompt.cx} cy={prompt.cy} r={8} fill="#ffffff" />

                    {/* Çizilen Daire */}
                    {pts.length > 1 ? (
                      <path
                        d={pointsToSvgPath(pts)}
                        fill="none"
                        stroke="#fb923c"
                        strokeWidth={6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : null}

                    {/* Doğru Daire */}
                    {sol ? (
                      <circle
                        cx={sol.cx}
                        cy={sol.cy}
                        r={sol.targetRadius}
                        fill="none"
                        stroke="#34d399"
                        strokeWidth={5}
                        strokeDasharray="12 8"
                      />
                    ) : null}
                  </g>
                );
              })()
            : null}

          {/* 4. COUNT_DOTS */}
          {prompt.kind === 'COUNT_DOTS' ? (
            <g>
              {dotsVisible ? (
                prompt.dots.map((dot, idx) => (
                  <circle
                    key={idx}
                    cx={dot.x}
                    cy={dot.y}
                    r={10}
                    fill={idx % 2 === 0 ? '#fb923c' : '#38bdf8'}
                    stroke="#0b1528"
                    strokeWidth={2}
                  />
                ))
              ) : (
                <text
                  x={STAGE_W / 2}
                  y={STAGE_H / 2}
                  textAnchor="middle"
                  fontSize="36"
                  fontWeight="800"
                  fill="#94a3b8"
                >
                  Noktalar Gizlendi! Tahminini Yaz
                </text>
              )}
            </g>
          ) : null}

          {/* 5. BALL_LANDING */}
          {prompt.kind === 'BALL_LANDING'
            ? (() => {
                const activeX =
                  privateState?.mySubmission?.kind === 'BALL_LANDING'
                    ? privateState.mySubmission.x
                    : landingX;
                const sol =
                  publicState.reveal?.solution.kind === 'BALL_LANDING'
                    ? publicState.reveal.solution
                    : null;
                const lastVisible = prompt.visiblePoints[prompt.visiblePoints.length - 1]!;
                return (
                  <g>
                    {/* Zemin Çizgisi */}
                    <line
                      x1={40}
                      y1={prompt.groundY}
                      x2={960}
                      y2={prompt.groundY}
                      stroke="#ffffff"
                      strokeWidth={6}
                      strokeLinecap="round"
                    />
                    {/* Görünür Parabol */}
                    <path
                      d={pointsToSvgPath(prompt.visiblePoints)}
                      fill="none"
                      stroke="#fb923c"
                      strokeWidth={7}
                      strokeLinecap="round"
                    />
                    <circle
                      cx={lastVisible.x}
                      cy={lastVisible.y}
                      r={14}
                      fill="#fb923c"
                      stroke="#0b1528"
                      strokeWidth={3}
                    />
                    <text
                      x={lastVisible.x + 28}
                      y={lastVisible.y - 16}
                      fontSize="34"
                      fontWeight="900"
                      fill="#ffffff"
                    >
                      ?
                    </text>

                    {/* Kullanıcının Düşüş İşareti */}
                    <line
                      x1={activeX}
                      y1={prompt.groundY - 22}
                      x2={activeX}
                      y2={prompt.groundY + 22}
                      stroke="#fb923c"
                      strokeWidth={7}
                      strokeLinecap="round"
                    />

                    {/* REVEAL Tam Parabol ve Doğru Hedef */}
                    {sol ? (
                      <>
                        <path
                          d={pointsToSvgPath(sol.fullPoints)}
                          fill="none"
                          stroke="#34d399"
                          strokeWidth={4}
                          strokeDasharray="8 7"
                        />
                        <line
                          x1={sol.targetX}
                          y1={sol.groundY - 26}
                          x2={sol.targetX}
                          y2={sol.groundY + 26}
                          stroke="#34d399"
                          strokeWidth={8}
                          strokeLinecap="round"
                        />
                      </>
                    ) : null}
                  </g>
                );
              })()
            : null}
        </svg>
      </section>

      {/* PLAYING Kontrolleri */}
      {isPlaying ? (
        hasSubmitted ? (
          <section className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <span>Tahminin gönderildi! Diğer oyuncular bekleniyor...</span>
          </section>
        ) : prompt.kind === 'COUNT_DOTS' ? (
          <form onSubmit={handleCountSubmit} className="flex gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={200}
              value={countInput}
              disabled={isActionPending}
              onChange={(e) => setCountInput(e.target.value)}
              placeholder="Kaç nokta gördün?"
              className="min-h-[52px] min-w-0 flex-1 rounded-2xl border border-cyan-400/35 bg-[#09071a] px-4 font-mono text-lg font-bold text-white outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={isActionPending || !isCountValid}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-6 font-extrabold text-slate-950 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              Gönder
            </button>
          </form>
        ) : (
          <div className="flex gap-2">
            {prompt.kind === 'CIRCLE' ? (
              <button
                type="button"
                disabled={isActionPending || circlePoints.length === 0}
                onClick={() => setCirclePoints([])}
                className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl border border-indigo-300/25 bg-white/5 px-4 text-sm font-bold text-indigo-100 hover:bg-white/10 disabled:opacity-45"
              >
                <RotateCcw className="h-4 w-4" />
                Temizle
              </button>
            ) : null}
            <button
              type="button"
              disabled={isActionPending || (prompt.kind === 'CIRCLE' && circlePoints.length < 12)}
              onClick={() => {
                if (prompt.kind === 'ANGLE') {
                  void onAction({ type: 'SUBMIT_ANGLE', angleDeg });
                } else if (prompt.kind === 'MIDPOINT') {
                  void onAction({ type: 'SUBMIT_MIDPOINT', x: midpoint.x, y: midpoint.y });
                } else if (prompt.kind === 'CIRCLE') {
                  void onAction({ type: 'SUBMIT_CIRCLE', points: circlePoints });
                } else if (prompt.kind === 'BALL_LANDING') {
                  void onAction({ type: 'SUBMIT_LANDING', x: landingX });
                }
              }}
              className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-45"
            >
              <Crosshair className="h-5 w-5" />
              {prompt.kind === 'CIRCLE' && circlePoints.length < 12
                ? 'Merkezin Etrafına Daire Çiz'
                : 'Tahmini Kilitle'}
            </button>
          </div>
        )
      ) : null}

      {/* REVEAL Skor Listesi */}
      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-amber-300">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-4 w-4" />
              Tur Sonuçları
            </span>
            {publicState.reveal.solution.kind === 'COUNT_DOTS' ? (
              <span>Gerçek Sayı: {publicState.reveal.solution.exactCount}</span>
            ) : null}
          </div>

          <ul className="flex flex-col gap-2">
            {publicState.reveal.entries.map((entry) => (
              <li
                key={entry.playerId}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                  entry.isBest
                    ? 'border-amber-400/60 bg-amber-500/15'
                    : 'border-indigo-400/15 bg-[#0b0820]/80'
                }`}
              >
                <span className="font-bold text-white">{entry.nickname}</span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-cyan-200">{entry.errorLabel}</span>
                  <span className="font-mono text-sm font-black text-emerald-300">
                    +{formatScore(entry.pointsAwarded)}p
                  </span>
                </div>
              </li>
            ))}
          </ul>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {publicState.roundIndex + 1 >= publicState.totalRounds
                ? 'Final Skorunu Gör'
                : 'Sonraki Tur'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
