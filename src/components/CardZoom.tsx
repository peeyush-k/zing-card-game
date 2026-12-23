import { getCardDef, getCardImageUrl } from '../engine/rules.js';
import { COLOR_META } from '../engine/types.js';

interface CardBackProps {
  className?: string;
  count?: number;
}

export function CardBack({ className = '', count }: CardBackProps) {
  return (
    <div
      className={`relative rounded-xl border-[3px] border-[#fdf6e7] bg-[#3c0739] shadow-lg overflow-hidden select-none flex items-center justify-center ${className}`}
    >
      <div className="absolute inset-[5px] rounded-lg border border-[#f9c846]/50 bg-gradient-to-br from-[#52104e] via-[#3c0739] to-[#230521]" />
      {/* Mini 6-color wheel accent */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-1">
        <div
          className="w-8 h-8 rounded-full border-2 border-[#fdf6e7] shadow-inner"
          style={{
            background:
              'conic-gradient(#F2631F 0deg 60deg, #F9C846 60deg 120deg, #428765 120deg 180deg, #3682AD 180deg 240deg, #F17488 240deg 300deg, #C43214 300deg 360deg)',
          }}
        />
        <span className="font-display font-bold tracking-wider text-[#fdf6e7] text-xs drop-shadow">
          ZING!
        </span>
      </div>
      {typeof count === 'number' && (
        <span className="absolute -top-1 -right-1 z-20 min-w-[24px] h-[24px] px-1 rounded-full bg-[#f9c846] text-[#1b0822] text-xs font-extrabold flex items-center justify-center border-2 border-[#1b0822] shadow">
          {count}
        </span>
      )}
    </div>
  );
}

interface CardZoomProps {
  cardId: number;
  label?: string;
  myHandNames?: Set<string>;
}

export function CardZoom({ cardId, label, myHandNames }: CardZoomProps) {
  const def = getCardDef(cardId);
  const colorMeta = def.color === 'wild' ? null : COLOR_META[def.color];

  return (
    <div className="w-[244px] max-w-[82vw] rounded-2xl bg-[#270b30]/95 border border-[#f9c846]/40 shadow-2xl p-2.5 backdrop-blur-md pointer-events-none">
      {label && (
        <div className="text-[10px] font-bold uppercase tracking-widest text-[#f9c846] mb-1.5 flex items-center justify-between px-0.5">
          <span>{label}</span>
          {colorMeta && (
            <span className="flex items-center gap-1">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: colorMeta.hex }}
              />
              {colorMeta.label}
            </span>
          )}
          {!colorMeta && <span>WILD</span>}
        </div>
      )}
      <div className="rounded-xl overflow-hidden bg-[#3c0739] border border-[#fdf6e7]/20">
        <img
          src={getCardImageUrl(cardId, 'md')}
          alt={def.name}
          className="w-full h-auto block"
          draggable={false}
        />
      </div>
      <div className="mt-2 px-0.5">
        <div className="font-display font-bold text-sm text-[#fdf6e7] leading-tight">
          {def.name}
        </div>
        {def.type === 'character' && def.counteredBy.length > 0 && (
          <div className="mt-1.5">
            <div className="text-[10px] uppercase tracking-wider text-[#fdf6e7]/60 mb-1">
              Countered by
            </div>
            <div className="flex flex-wrap gap-1">
              {def.counteredBy.map((cName) => {
                const owned = myHandNames?.has(cName);
                return (
                  <span
                    key={cName}
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${
                      owned
                        ? 'bg-[#428765]/35 border-[#6EC299] text-[#d5ffea]'
                        : 'bg-white/8 border-white/15 text-[#fdf6e7]/85'
                    }`}
                  >
                    {owned ? '✓ ' : ''}
                    {cName}
                  </span>
                );
              })}
            </div>
          </div>
        )}
        {def.type !== 'character' && (
          <div className="text-[11px] text-[#f9c846] mt-1 font-semibold uppercase tracking-wide">
            {def.type === 'draw2' && 'Action · Draw +2'}
            {def.type === 'skip' && 'Action · Skip Next Turn'}
            {def.type === 'reverse' && 'Action · Reverse Direction'}
            {def.type === 'wild' && 'Wild · Choose Any Color'}
            {def.type === 'wild_draw4' && 'Wild · Draw +4 & Choose Color'}
          </div>
        )}
      </div>
    </div>
  );
}
