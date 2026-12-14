import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import TrainingSheet from './TrainingSheet';

const STEPS = [
  {
    art: 'outside-inside', title: 'Pick a drill',
    body: 'Open a drill in the Guide to see the movement. Choose a 30 or 60 second round, then try the Rookie or Pro challenge.',
  },
  {
    art: 'pass-trap', title: 'Train with a coach',
    body: 'Start a session for your next habit or pick one under Today. Finish the rounds to log it automatically. Already practiced? Tap the circle beside the habit.',
  },
  {
    art: 'matchday', title: 'Win the week',
    body: 'Log a habit on four different days this week to reach your goal. Track your best scores and unlock badges under Today.',
  },
];

export default function TrainingWalkthrough({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <TrainingSheet label="How soccer training works" kicker={'How it works · ' + (step + 1) + ' / ' + STEPS.length} onClose={onClose}>
      <div aria-live="polite">
        <div key={step} className="animate-fade-in">
          <img alt="" src={'/training/' + current.art + '.webp'} className="w-full aspect-[2/1] object-cover object-top rounded-2xl" />
          <h2 className="training-type text-3xl mt-5">{current.title}</h2>
          <p className="text-base text-body-text mt-3">{current.body}</p>
        </div>
      </div>
      <div className="flex gap-3 mt-6">
        {step > 0 && <button onClick={() => setStep(step - 1)} className="press rounded-full px-5 bg-sunken flex items-center gap-2"><ArrowLeft size={18} /> Back</button>}
        <button className="training-start press flex-1" onClick={last ? onClose : () => setStep(step + 1)}>
          {last ? 'Got it' : 'Next'} <ArrowRight size={18} />
        </button>
      </div>
    </TrainingSheet>
  );
}
