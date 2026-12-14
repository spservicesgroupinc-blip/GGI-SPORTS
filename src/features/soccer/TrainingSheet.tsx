import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { FooterMark } from '../../components/ClubUI';

/** Native modal keeps focus and touch interaction off the app's navigation. */
export default function TrainingSheet({ label, kicker, onClose, children }: {
  label: string;
  kicker: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-label={label} className="training-sheet"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="training-panel" key={label}>
        <div className="sheet-header">
          <p className="training-kicker"><i className="kit-stripes" />{kicker}</p>
          <button type="button" onClick={onClose} className="press" aria-label="Close"><X size={20} /></button>
        </div>
        {children}
        <FooterMark />
      </div>
    </dialog>
  );
}
