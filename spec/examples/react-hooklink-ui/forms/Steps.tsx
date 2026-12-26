import { useState } from 'react';
import { Steps } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Checkout() {
  const [step, setStep] = useState(0);
  return <Steps label="Checkout" steps={[{ label: 'Cart' }, { label: 'Address' }, { label: 'Payment' }]} current={step} onStepChange={setStep} />;
}
