import { Logo } from "./Logo";

export const Loading = ({ className = "" }: { className?: string }) => (
  <span className="flex w-full justify-center">
    <Logo className={`animate-spin ${className}`} />
  </span>
);
