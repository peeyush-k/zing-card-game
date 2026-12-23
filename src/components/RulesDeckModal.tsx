import { useMemo, useState } from 'react';
import { X, Search } from 'lucide-react';
import { CARD_DEFS, getCardImageUrl } from '../engine/rules.js';
import { ALL_COLORS, COLOR_META, type CardSuit } from '../engine/types.js';

interface RulesDeckModalProps {
  onClose: () => void;
}

export function RulesDeckModal({ onClose }: RulesDeckModalProps) {
  const [tab, setTab] = useState<'rules' | 'deck'>('rules');
  const [filterColor, setFilterColor] = useState<'all' | CardSuit>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CARD_DEFS.filter((c) => {
      if (filterColor !== 'all' && c.color !== filterColor) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.counteredBy.some((n) => n.toLowerCase().includes(q)) ||
        String(c.id) === q
      );
    });
  }, [filterColor, query]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="animate-pop-in w-full max-w-4xl max-h-[86vh] flex flex-col rounded-3xl border-2 border-[#f9c846]/40 bg-[#24092d] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-2xl font-bold text-[#f9c846]">ZING! Guide</h2>
            <div className="flex bg-white/10 rounded-xl p-1 gap-1">
              <button
                onClick={() => setTab('rules')}
                className={`px-3 py-1 rounded-lg text-sm font-bold cursor-pointer transition ${
                  tab === 'rules' ? 'bg-[#f9c846] text-[#1b0822]' : 'text-[#fdf6e7]/75 hover:text-white'
                }`}
              >
                How to Play
              </button>
              <button
                onClick={() => setTab('deck')}
                className={`px-3 py-1 rounded-lg text-sm font-bold cursor-pointer transition ${
                  tab === 'deck' ? 'bg-[#f9c846] text-[#1b0822]' : 'text-[#fdf6e7]/75 hover:text-white'
                }`}
              >
                Deck ({CARD_DEFS.length})
              </button>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'rules' ? (
            <div className="grid md:grid-cols-2 gap-5 text-sm leading-relaxed text-[#fdf6e7]/90">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                <h3 className="font-display text-lg font-bold text-[#f9c846] mb-2">
                  How to Match a Card
                </h3>
                <ul className="space-y-2 list-disc list-inside">
                  <li>
                    <strong>Color Match:</strong> Play any card matching the active suit color (6 colors: Orange, Blue, Yellow, Red, Green, Pink).
                  </li>
                  <li>
                    <strong>Counter Match:</strong> Play any card listed in the top card&apos;s{' '}
                    <span className="text-[#6EC299] font-bold">COUNTERED BY</span> panel — even in a different color! (One-way.)
                  </li>
                  <li>
                    <strong>Twin Match:</strong> Play the exact same character name in another color (e.g., Red <em>LAWYER</em> on Blue <em>LAWYER</em>).
                  </li>
                  <li>
                    <strong>Action Match:</strong> Play Skip on Skip, Reverse on Reverse, or +2 on +2.
                  </li>
                  <li>
                    <strong>Wild / Wild +4:</strong> Play anytime, then pick the next active color!
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                <h3 className="font-display text-lg font-bold text-[#f9c846] mb-2">
                  Turn Flow &amp; Special Rules
                </h3>
                <ul className="space-y-2 list-disc list-inside">
                  <li>
                    <strong>7 Cards Each:</strong> First player to empty their hand wins!
                  </li>
                  <li>
                    <strong>Draw 1 Rule:</strong> If you can&apos;t play, draw 1 card. If it&apos;s playable, play it or pass.
                  </li>
                  <li>
                    <strong>Stacking Toggle:</strong> When ON, +2 stacks on +2 and +4 stacks on +2 or +4. When OFF, the next player draws immediately and loses their turn.
                  </li>
                  <li>
                    <strong>2-Player Reverse:</strong> Acts like a Skip — you go again!
                  </li>
                  <li>
                    <strong>ZING! Button:</strong> Press <span className="text-[#f9c846] font-bold">ZING!</span> before playing down to 1 card. Forget and any opponent can click <span className="text-[#ff6b81] font-bold">CATCH!</span> to make you draw +2.
                  </li>
                </ul>
              </div>

              <div className="md:col-span-2 rounded-2xl bg-white/5 border border-white/10 p-4">
                <h3 className="font-display text-lg font-bold text-[#f9c846] mb-3">
                  The 6 Suit Colors
                </h3>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {ALL_COLORS.map((col) => (
                    <div
                      key={col}
                      className="rounded-xl p-2.5 flex flex-col items-center gap-1 border border-white/15"
                      style={{ backgroundColor: `${COLOR_META[col].hex}33` }}
                    >
                      <span
                        className="w-6 h-6 rounded-full border-2 border-[#fdf6e7]"
                        style={{ backgroundColor: COLOR_META[col].hex }}
                      />
                      <span className="font-bold text-xs">{COLOR_META[col].label}</span>
                      <span className="text-[11px] text-[#fdf6e7]/65">
                        {CARD_DEFS.filter((c) => c.color === col).length} cards
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-[#fdf6e7]/60 mt-3">
                  All 6 suit colors now have 2 × Draw +2, 2 × Skip, and 2 × Reverse cards — plus 6 Wild and 6 Wild +4 cards (188 total).
                </p>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search card name, counter, or #id..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/10 border border-white/15 text-sm outline-none focus:border-[#f9c846]"
                  />
                </div>
                {(['all', ...ALL_COLORS, 'wild'] as const).map((c) => (
                  <button
                    key={c}
                    onClick={() => setFilterColor(c)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize border cursor-pointer transition ${
                      filterColor === c
                        ? 'bg-[#f9c846] text-[#1b0822] border-[#f9c846]'
                        : 'bg-white/5 border-white/15 text-[#fdf6e7]/80 hover:bg-white/10'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {filtered.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-xl bg-white/5 border border-white/10 p-2 flex flex-col"
                  >
                    <img
                      src={getCardImageUrl(card.id, 'sm')}
                      alt={card.name}
                      loading="lazy"
                      className="w-full rounded-lg block"
                    />
                    <div className="mt-1.5 text-xs font-bold truncate" title={card.name}>
                      #{card.id} {card.name}
                    </div>
                    {card.counteredBy.length > 0 && (
                      <div className="text-[10px] text-[#fdf6e7]/60 mt-0.5 line-clamp-2">
                        ← {card.counteredBy.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
