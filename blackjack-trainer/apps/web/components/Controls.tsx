import { DEFAULT_RAMP, type Recommendation } from '@bj/engine';
import { UNIT } from '../lib/table';
import type { TableState } from '../lib/useTable';
import { ACTIONS, ACTION_KEY, ACTION_LABEL, chips, explain } from '../lib/format';

/** The bet ramp's steps, in units (see @bj/engine DEFAULT_RAMP). */
const RAMP_UNITS = DEFAULT_RAMP.map((step) => step.units);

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
          <button type="button" className="btn btn-quiet" disabled={state.lastBet <= 0} onClick={() => state.setBet(state.lastBet)}>
            Rebet{state.lastBet > 0 ? ` ${chips(state.lastBet)}` : ''}
          </button>
          <button type="button" className="btn btn-quiet" disabled={state.bet <= 0} onClick={() => state.setBet(state.bet * 2)}>
            2× bet
          </button>
          <button type="button" className="btn btn-quiet" disabled={state.betChips.length === 0} onClick={state.removeChip}>
            Undo <kbd>⌫</kbd>
          </button>
          <button type="button" className="btn btn-quiet" disabled={state.bet <= 0} onClick={() => state.setBet(0)}>
            Clear
          </button>
          <div className="ramp-shortcuts" role="group" aria-label="Bet ramp shortcuts">
            <span className="ramp-label">Ramp</span>
            {RAMP_UNITS.map((u) => {
              const suggested = mode === 'coach' && u === suggestion.units;
              return (
                <button
                  key={u}
                  type="button"
                  className={`ramp-btn${state.bet === u * UNIT ? ' is-on' : ''}${suggested ? ' is-suggested' : ''}`}
                  onClick={() => state.setBet(u * UNIT)}
                  title={`${u} unit${u === 1 ? '' : 's'}: ${chips(u * UNIT)}`}
                >
                  {u}u
                </button>
              );
            })}
          </div>
          <button type="button" className="btn btn-primary deal-btn" onClick={state.deal} disabled={state.bet <= 0}>
            Deal {state.bet > 0 && chips(state.bet)} <kbd>Enter</kbd>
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
