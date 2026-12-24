import { ALL_COLORS, COLOR_META, type CardColor } from '../engine/types.js';
import { getCardDef, getCardImageUrl } from '../engine/rules.js';

interface ColorPickerModalProps {
  cardId: number;
  onPick: (color: CardColor) => void;
  onCancel: () => void;
}

export function ColorPickerModal({ cardId, onPick, onCancel }: ColorPickerModalProps) {
  const def = getCardDef(cardId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="animate-pop-in w-full max-w-md rounded-3xl border-2 border-[#f9c846]/50 bg-[#2a0c34] p-4 sm:p-6 shadow-2xl">
        <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-5">
          <img
            src={getCardImageUrl(cardId, 'sm')}
            alt={def.name}
            className="w-12 sm:w-16 rounded-lg border-2 border-[#fdf6e7] shadow-md shrink-0"
          />
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fdf6e7]">
              Choose the Next Color
            </h2>
            <p className="text-xs sm:text-sm text-[#fdf6e7]/70">
              {def.type === 'wild_draw4'
                ? 'Next player draws +4 (or stacks) & play continues in:'
                : `Pick which of the ${ALL_COLORS.length} suits is active next:`}
            </p>
          </div>
        </div>

        <div className={`grid gap-2 sm:gap-3 ${ALL_COLORS.length === 4 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {ALL_COLORS.map((color) => {
            const meta = COLOR_META[color];
            return (
              <button
                key={color}
                onClick={() => onPick(color)}
                className="group relative flex flex-col items-center justify-center rounded-2xl py-3 sm:py-4 px-2 sm:px-3 border-2 border-[#fdf6e7]/30 hover:border-[#fdf6e7] transition-all hover:-translate-y-1 active:scale-95 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: meta.hex,
                  boxShadow: `0 8px 24px ${meta.glow}`,
                }}
              >
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-[#fdf6e7]/80 bg-white/20 mb-1.5 group-hover:scale-110 transition-transform" />
                <span className="font-display font-bold text-xs sm:text-base text-[#1b0822] bg-[#fdf6e7]/90 px-2 sm:px-2.5 py-0.5 rounded-full">
                  {meta.label}
                </span>
              </button>
            );
          })}
        </div>

        <button
          onClick={onCancel}
          className="mt-5 w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-[#fdf6e7]/85 transition cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
