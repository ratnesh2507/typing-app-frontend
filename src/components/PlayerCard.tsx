import React from "react";

interface PlayerCardProps {
  username: string;
  progress: number;
  wpm?: number;
  accuracy?: number;
  disqualified?: boolean;
  dqReason?: string;
  highlight?: boolean;
}

const PlayerCard: React.FC<PlayerCardProps> = ({
  username,
  progress,
  wpm,
  accuracy,
  disqualified,
  dqReason,
  highlight,
}) => {
  return (
    <div>
      <div className="flex flex-wrap justify-between items-baseline gap-x-4 mb-2">
        <span className={`font-semibold text-lg ${highlight ? "text-accent" : "text-correct"}`}>
          {username}{highlight && " (you)"}
        </span>
        {disqualified ? (
          <span className="text-incorrect">Disqualified{dqReason && `: ${dqReason}`}</span>
        ) : (
          <span className="tabular-nums text-sm">
            {wpm !== undefined && `${wpm} wpm`}
            {accuracy !== undefined && `, ${accuracy}% accuracy`}
          </span>
        )}
      </div>
      <div className="lane-track" role="progressbar" aria-label={`${username} progress`} aria-valuenow={progress}>
        <div
          className={`lane-fill ${disqualified ? "bg-incorrect" : highlight ? "bg-accent" : "bg-correct"}`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};

export default PlayerCard;
