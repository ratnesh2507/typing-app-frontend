import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { socket } from "../socket";
import { useSocket } from "../hooks/useSocket";
import Header from "../components/Header";
import PlayerCard from "../components/PlayerCard";
import TypingArea from "../components/TypingArea";
import { calculateWPM } from "../utils/wpm";
import { toast } from "react-hot-toast";
import {
  SignedIn,
  SignedOut,
  RedirectToSignIn,
  useUser,
} from "@clerk/clerk-react";

interface User {
  username: string;
  progress: number;
  finished: boolean;
  disqualified?: boolean;
  dqReason?: string;
  wpm?: number;
  accuracy?: number;
}

interface RaceState {
  roomId: string;
  clerkId?: string;
  text?: string;
  users?: Record<string, User>;
  username?: string;
}

export default function Race() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useUser();

  const state = location.state as RaceState | null;
  const roomId = state?.roomId;

  /* =======================
     SAFETY GUARD
  ======================= */
  useEffect(() => {
    if (!roomId) navigate("/", { replace: true });
  }, [roomId, navigate]);

  /* =======================
     USER IDENTITY
  ======================= */
  const clerkId = state?.clerkId || user?.id;
  const displayName = user?.username || user?.firstName || "Guest";

  /* =======================
     STATE
  ======================= */
  const [text, setText] = useState("");
  const [typed, setTyped] = useState("");
  const [correctChars, setCorrectChars] = useState(0);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [users, setUsers] = useState<Record<string, User>>({});
  const [disqualified, setDisqualified] = useState(false);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /* =======================
     SYNC RACE ON LOAD
  ======================= */
  useEffect(() => {
    if (!roomId) return;
    socket.emit("sync-race-state", { roomId });
  }, [roomId]);

  useSocket("race-state", ({ status, text, startTime, users, results }) => {
    setLoading(false);
    setUsers(users);
    setText(text);

    if (status === "finished" && results) {
      navigate("/results", {
        state: {
          roomId,
          users: results,
          username: displayName,
          clerkId,
        },
      });
      return;
    }

    if (status === "running" && startTime) {
      setStartTime(startTime);
    }
  });

  /* =======================
     TIMER
  ======================= */
  useEffect(() => {
    if (!startTime || disqualified) return;
    if (timerRef.current) return;

    timerRef.current = setInterval(() => {
      setElapsedTime(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [startTime, disqualified]);

  /* =======================
     SOCKET EVENTS
  ======================= */
  useSocket("progress-update", ({ socketId, progress, wpm, accuracy }) => {
    setUsers((prev) =>
      prev[socketId]
        ? {
            ...prev,
            [socketId]: {
              ...prev[socketId],
              progress,
              wpm,
              accuracy,
            },
          }
        : prev,
    );
  });

  useSocket("user-disqualified", ({ socketId, reason }) => {
    setUsers((prev) => ({
      ...prev,
      [socketId]: {
        ...prev[socketId],
        disqualified: true,
        finished: true,
        dqReason: reason,
      },
    }));

    if (socketId === socket.id) {
      setDisqualified(true);
      toast.error(`Disqualified: ${reason}`);
    }
  });

  useSocket("race-ended", ({ results }) => {
    navigate("/results", {
      state: {
        roomId,
        users: results,
        username: displayName,
        clerkId,
      },
    });
  });

  /* =======================
     TYPING
  ======================= */
  const handleTyping = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (disqualified) return;

    const value = e.target.value;
    setTyped(value);

    // Count correct chars in correct positions
    let correct = 0;
    for (let i = 0; i < Math.min(value.length, text.length); i++) {
      if (value[i] === text[i]) correct++;
    }
    setCorrectChars(correct);

    socket.emit("typing-progress", {
      roomId,
      typedText: value,
      clerkId,
      username: displayName,
    });
  };

  /* =======================
     STATS
  ======================= */
  const stats = useMemo(() => {
    const progress = text.length
      ? Math.min(100, Math.round((correctChars / text.length) * 100))
      : 0;

    const accuracy = typed.length
      ? Math.round((correctChars / typed.length) * 100)
      : 100;

    const wpm = elapsedTime > 0 ? calculateWPM(correctChars, elapsedTime) : 0;

    return { progress, accuracy, wpm };
  }, [correctChars, typed.length, text.length, elapsedTime]);

  /* =======================
     UI
  ======================= */
  return (
    <>
      <SignedIn>
        <div className="min-h-screen flex flex-col bg-background text-text">
          <Header username={displayName} />

          <main className="flex flex-col flex-1 w-full max-w-4xl mx-auto p-6 gap-10">
            {loading || !text ? (
              <p className="text-2xl">{loading ? "Loading race…" : "Waiting for race text…"}</p>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-x-10 gap-y-2" aria-label="Your race stats">
                  <p><strong className="text-5xl text-accent tabular-nums">{stats.wpm}</strong> wpm</p>
                  <p><strong className="text-2xl text-correct tabular-nums">{stats.accuracy}%</strong> accuracy</p>
                  <p><strong className="text-2xl text-correct tabular-nums">{elapsedTime}s</strong> elapsed</p>
                </div>

                <div className="flex flex-col gap-5">
                  {Object.entries(users).map(([id, u]) => (
                    <PlayerCard
                      key={id}
                      username={u.username}
                      progress={u.progress}
                      wpm={u.wpm ?? 0}
                      accuracy={u.accuracy ?? 0}
                      disqualified={u.disqualified}
                      dqReason={u.dqReason}
                      highlight={id === socket.id}
                    />
                  ))}
                </div>

                <p className="passage">
                  {text.split("").map((char, idx) => (
                    <span
                      key={idx}
                      className={
                        idx < typed.length
                          ? typed[idx] === char ? "ok" : "bad"
                          : idx === typed.length ? "caret" : undefined
                      }
                    >
                      {char}
                    </span>
                  ))}
                </p>

                <TypingArea typed={typed} handleTyping={handleTyping} disqualified={disqualified} />
              </>
            )}
          </main>
        </div>
      </SignedIn>

      <SignedOut>
        <RedirectToSignIn />
      </SignedOut>
    </>
  );
}
