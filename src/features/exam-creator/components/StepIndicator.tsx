import { Stepper } from '@/shared/components/ui/Stepper';
import { Step } from '../types/exam-creator.types';

const steps = ['Exam details', 'Questions'];

export function StepIndicator({ step }: { step: Step }) {
  return <Stepper steps={steps} currentStep={step === 'details' ? 0 : 1} label="Test setup progress" className="mb-6" />;
}
