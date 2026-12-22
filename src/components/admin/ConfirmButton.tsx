"use client";

/** A submit button that asks first (a native confirmation) and cancels the submit when the answer is no. */
export function ConfirmButton({
  message,
  className,
  name,
  value,
  children,
}: {
  message: string;
  className?: string;
  /** Sent with the form, to tell this button from another one in it. */
  name?: string;
  value?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      name={name}
      value={value}
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
