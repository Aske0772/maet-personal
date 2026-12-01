import { Minus, Plus } from './icons.jsx';

// − n + for anything you buy. At its lowest, − takes the item off the list.
// label: what is counted ("agurk").
export function Qty({ n, label, accent = false, onStep }) {
  return (
    <span className={`qty ${accent ? 'is-accent' : ''}`}>
      <button type="button" aria-label={n <= 1 ? `Fjern ${label}` : `Én ${label} mindre`} onClick={() => onStep(-1)}>
        <Minus size={16} />
      </button>
      <span className="qty-n" aria-live="polite">{n}</span>
      <button type="button" aria-label={`Én ${label} mere`} onClick={() => onStep(1)}>
        <Plus size={16} />
      </button>
    </span>
  );
}
