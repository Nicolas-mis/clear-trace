"use client";

import { useFormStatus } from "react-dom";

// A submit button that shows a pending label while its form's action runs.
export default function SubmitButton({
  children,
  pendingText,
  className,
  title,
}: {
  children: React.ReactNode;
  pendingText: string;
  className: string;
  title?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className} title={title}>
      {pending ? pendingText : children}
    </button>
  );
}
