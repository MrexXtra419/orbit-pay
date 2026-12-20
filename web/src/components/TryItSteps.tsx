type Props = { fundDone: boolean; paidCallDone: boolean; capTested: boolean };

export const STEPS = [
  { label: 'Fund the wallet', hint: 'Create a Testnet wallet funded by Friendbot. Testnet money only.' },
  { label: 'Run a paid call', hint: 'Pay for the 0.25 XLM market brief with a real Testnet payment.' },
  {
    label: 'Test the cap',
    hint: 'Try the 0.80 XLM call: it is over the 0.50 XLM cap and gets blocked.',
  },
  { label: 'Verify on Stellar Expert', hint: 'Open a Stellar Expert link in the ledger.' },
];

/** Index (0-3) of the step the user should do next. Step 4 is never "done". */
export function currentStepIndex({ fundDone, paidCallDone, capTested }: Props): number {
  const firstOpen = [fundDone, paidCallDone, capTested].findIndex((d) => !d);
  return firstOpen === -1 ? 3 : firstOpen;
}

export function TryItSteps({ fundDone, paidCallDone, capTested }: Props) {
  // Step 4 has NO reliable signal (we cannot know whether the user opened the
  // explorer link), so it is a hint only and is never ticked.
  const done = [fundDone, paidCallDone, capTested, false];
  const current = currentStepIndex({ fundDone, paidCallDone, capTested });

  return (
    <section className="try-steps" aria-labelledby="try-steps-title">
      <h2 id="try-steps-title" className="sr-only">
        Try it in 4 steps
      </h2>
      <div className="step-bars" aria-hidden="true">
        {STEPS.map((s, i) => (
          <span
            key={s.label}
            className={`step-bar${done[i] ? ' step-bar--done' : ''}${i === current ? ' step-bar--current' : ''}`}
          />
        ))}
      </div>
      <ol className="try-steps-list sr-only" aria-labelledby="try-steps-title">
        {STEPS.map((s, i) => (
          <li
            key={s.label}
            className={`try-step${done[i] ? ' try-step--done' : ''}`}
            aria-current={i === current ? 'step' : undefined}
          >
            <strong>{s.label}</strong>
            {done[i] && <span>done</span>}
            <span className="try-step-hint">{s.hint}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
