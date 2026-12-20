type Props = { fundDone: boolean; paidCallDone: boolean; capTested: boolean };

const STEPS = [
  { label: 'Fund the wallet', hint: 'Press the fund button in card 1.' },
  { label: 'Run a paid call', hint: 'Press Run in the first paid call card.' },
  {
    label: 'Test the cap',
    hint: 'Try the 0.80 XLM call: it is over the 0.50 XLM cap and gets blocked.',
  },
  { label: 'Verify on Stellar Expert', hint: 'Open a Stellar Expert link in the ledger.' },
];

export function TryItSteps({ fundDone, paidCallDone, capTested }: Props) {
  // Step 4 has NO reliable signal (we cannot know whether the user opened the
  // explorer link), so it is a hint only and is never ticked.
  const done = [fundDone, paidCallDone, capTested, false];
  const firstOpen = done.slice(0, 3).findIndex((d) => !d);
  const current = firstOpen === -1 ? 3 : firstOpen;

  return (
    <section className="try-steps" aria-labelledby="try-steps-title">
      <h2 id="try-steps-title" className="try-steps-title">
        Try it in 4 steps
      </h2>
      <ol className="try-steps-list" aria-labelledby="try-steps-title">
        {STEPS.map((s, i) => (
          <li
            key={s.label}
            className={`try-step${done[i] ? ' try-step--done' : ''}`}
            aria-current={i === current ? 'step' : undefined}
          >
            <span className="try-step-mark" aria-hidden="true">
              {done[i] ? '✓' : i + 1}
            </span>
            <span className="try-step-text">
              <strong>{s.label}</strong>
              {done[i] && <span className="sr-only">done</span>}
              <span className="try-step-hint">{s.hint}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
