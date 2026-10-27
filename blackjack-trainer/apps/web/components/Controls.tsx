import type { Recommendation } from '@bj/engine';
import { UNIT } from '../lib/table';
import type { TableState } from '../lib/useTable';
import { ACTIONS, ACTION_KEY, ACTION_LABEL, chips, explain } from '../lib/format';

const CHIP_VALUES = [10, 25, 50, 100] as const;

/** Betting between rounds, insurance, and the move buttons during a round. */
export function Controls({ state }: { state: TableState }) {
  const { table, dealing, mode } = state;
  if (!table) return null;
  const round = table.round;

  if (!table.inRound) {
    const suggestion = table.betSuggestion();
    const broke = table.bankroll < UNIT;
    return (
      <div className="controls">
        <div className="bet-row">
          <div className="chip-rack" role="group" aria-label="Add chips to your bet">
            {CHIP_VALUES.map((v) => (
              <button key={v} type="button" className={`chip chip-${v}`} onClick={() => state.setBet(state.bet + v)}>
                {v}
              </button>
            ))}
          </div>
          <div className="bet-amount" aria-live="polite">
            <span className="bet-label">Bet</span>
            <span className="bet-value">{chips(state.bet)}</span>
          </div>
          <button type="button" className="btn btn-quiet" onClick={() => state.setBet(0)}>
            Clear
          </button>
          {mode === 'coach' && (
            <button type="button" className="btn btn-quiet" onClick={() => state.setBet(suggestion.amount)}>
              Use suggested ({chips(suggestion.amount)})
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={state.deal} disabled={state.bet <= 0}>
            Deal <kbd>Enter</kbd>
          </button>
        </div>
        {broke && (
          <p className="controls-note">
            Out of chips.{' '}
            <button type="button" className="link-button" onClick={state.rebuy}>
              Rebuy 1,000 play chips
            </button>
          </p>
        )}
      </div>
    );
  }

  if (round?.phase === 'insurance') {
    const advice = table.insuranceAdvice();
    return (
      <div className="controls">
        {mode === 'coach' && !dealing && (
          <Suggestion
            action={advice.take ? 'Take insurance' : 'No insurance'}
            detail={`insurance pays at true count +3 or higher; now ${advice.trueCount.toFixed(1)}`}
            fromCount={advice.take}
          />
        )}
        <div className="action-row">
          <button type="button" className="btn" disabled={dealing} onClick={() => state.insure(true)}>
            Take insurance <kbd>Y</kbd>
          </button>
          <button type="button" className="btn" disabled={dealing} onClick={() => state.insure(false)}>
            No insurance <kbd>N</kbd>
          </button>
        </div>
      </div>
    );
  }

  const available = round?.phase === 'player' ? round.availableActions() : [];
  const rec: Recommendation | null = round?.phase === 'player' && !dealing ? table.recommendation() : null;
  return (
    <div className="controls">
      {mode === 'coach' && rec && (
        <Suggestion action={ACTION_LABEL[rec.action]} detail={explain(rec.reason)} fromCount={rec.source === 'deviation'} />
      )}
      <div className="action-row">
        {ACTIONS.map((action) => {
          const enabled = !dealing && available.includes(action);
          const suggested = mode === 'coach' && rec?.action === action;
          return (
            <button
              key={action}
              type="button"
              className={`btn btn-action${suggested ? ' btn-suggested' : ''}`}
              disabled={!enabled}
              onClick={() => state.act(action)}
            >
              {ACTION_LABEL[action]} <kbd>{ACTION_KEY[action].toUpperCase()}</kbd>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Suggestion({ action, detail, fromCount }: { action: string; detail: string; fromCount: boolean }) {
  return (
    <p className="suggestion">
      <span className="suggestion-label">Suggested</span>
      <strong>{action}</strong>
      <span className="suggestion-detail">{detail}</span>
      <span className={`tag ${fromCount ? 'tag-count' : 'tag-basic'}`}>{fromCount ? 'count deviation' : 'basic strategy'}</span>
    </p>
  );
}
