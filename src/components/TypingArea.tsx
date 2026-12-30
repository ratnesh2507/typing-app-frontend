import React from "react";

interface TypingAreaProps {
  typed: string;
  handleTyping: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  disqualified?: boolean;
  finished?: boolean;
}

const TypingArea: React.FC<TypingAreaProps> = ({
  typed,
  handleTyping,
  disqualified = false,
  finished = false,
}) => {
  const locked = disqualified || finished;

  return (
    <textarea
      className="w-full font-mono text-lg p-4 rounded-md bg-[#12121f] text-correct border-2 border-transparent focus:border-accent caret-accent placeholder:text-text disabled:opacity-60 disabled:cursor-not-allowed"
      rows={3}
      value={typed}
      onChange={handleTyping}
      disabled={locked}
      autoFocus
      spellCheck={false}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      aria-label="Type the passage"
      placeholder={
        disqualified ? "You are disqualified from this race"
        : finished ? "Finished"
        : "Type the passage here"
      }
    />
  );
};

export default TypingArea;
