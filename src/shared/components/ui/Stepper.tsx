import React from 'react';

type StepperProps = {
  steps: string[];
  currentStep: number;
  label?: string;
  className?: string;
};

/** Horizontal progress through a multi-step workflow; `currentStep` is zero-based. */
export function Stepper({ steps, currentStep, label = 'Progress', className = '' }: StepperProps) {
  return (
    <ol className={`ui-stepper ${className}`} aria-label={label}>
      {steps.map((step, index) => (
        <React.Fragment key={`${step}-${index}`}>
          <li
            className="ui-stepper__step"
            aria-current={index === currentStep ? 'step' : undefined}
            data-state={index < currentStep ? 'complete' : index === currentStep ? 'current' : 'upcoming'}
          >
            <span className="ui-stepper__number" aria-hidden="true">{index + 1}</span>
            <span>{step}</span>
          </li>
          {index < steps.length - 1 && <li className="ui-stepper__line" aria-hidden="true" />}
        </React.Fragment>
      ))}
    </ol>
  );
}
