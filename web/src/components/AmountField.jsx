import { useState } from 'react';
import { formatAmount, parseAmount } from '../lib/pantry.js';

// The amount between − and +: tap it to type the amount yourself ("250", "1,5 kg",
// "3 stk"). Enter or tapping away saves it; anything that is not an amount keeps the
// old one. onSet gets { amount, unit }, with amount 0 when "0" was typed.
// units: the units the thing can be counted in; text: how the amount is shown.
export function AmountField({ amount, unit, units = [unit], name, text = formatAmount(amount, unit), className = '', onSet }) {
  const [typing, setTyping] = useState(null); // null while not typing
  const commit = () => {
    if (typing == null) return;
    const typed = parseAmount(typing, unit, units);
    setTyping(null);
    if (typed) onSet(typed);
  };
  if (typing == null) {
    return (
      <button
        type="button" className={`amount-field ${className}`} aria-live="polite" aria-label={`${text} – skriv mængden`}
        onClick={() => setTyping(String(amount).replace('.', ','))}
      >
        {text}
      </button>
    );
  }
  return (
    <span className={`amount-field amount-field--edit ${className}`}>
      <input
        autoFocus type="text" inputMode="decimal" enterKeyHint="done" aria-label={`Hvor meget ${name} i ${unit}`}
        value={typing} onChange={(e) => setTyping(e.target.value)} onBlur={commit}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setTyping(null); }
        }}
      />
      <span>{unit}</span>
    </span>
  );
}
