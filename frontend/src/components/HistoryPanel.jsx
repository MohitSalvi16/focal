export default function HistoryPanel({ sessions, onClear }) {
  if (!sessions?.length) {
    return (
      <section className="panel history-empty">
        <h2 className="panel-title">Past sessions</h2>
        <p className="muted">Your last 20 sessions will appear here after you complete one.</p>
      </section>
    );
  }

  return (
    <section className="panel history-panel" aria-label="Past sessions">
      <div className="history-head">
        <h2 className="panel-title">Past sessions</h2>
        <button type="button" onClick={onClear} className="ghost" aria-label="Clear history">Clear</button>
      </div>
      <ol className="history-list">
        {sessions.map((s) => (
          <li key={s.startedAt}>
            <div className="row">
              <time>{new Date(s.startedAt).toLocaleString()}</time>
              <span className={`badge badge-${toneFor(s.avgScore)}`}>{s.avgScore}</span>
            </div>
            <div className="row-sub muted">
              {Math.round(s.sessionTime / 60)} min · {s.lookingAwayCount} look-aways · {s.tabSwitches} tab switches
            </div>
            {s.task && <div className="row-task">“{s.task}”</div>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function toneFor(score) {
  if (score >= 75) return 'good';
  if (score >= 50) return 'warn';
  return 'bad';
}
