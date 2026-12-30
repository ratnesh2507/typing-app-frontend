import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { socket } from "../socket";
import { useUser } from "@clerk/clerk-react";

import Header from "../components/Header";
import HowToPlay from "../components/HowToPlay";
import StatsHeader from "../components/StatsHeader";
import PastResults from "../components/PastResults";
import ReleaseNotesModal from "../components/ReleaseNotesModal";

const API_BASE = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, isLoaded } = useUser();

  const [clerkId, setClerkId] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [stats, setStats] = useState<any>(null);
  const [pastRaces, setPastRaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState("");

  /* ---------------- USER ID + DISPLAY NAME ---------------- */
  useEffect(() => {
    if (!isLoaded || !user) return;

    const id = user.id;
    const name = user.username || user.firstName || user.id;

    setClerkId(id);
    setUsername(name);

    // ---------------- SYNC USER TO BACKEND ----------------
    const syncUser = async () => {
      try {
        await fetch(`${API_BASE}/users/sync`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clerkId: id,
            username: name,
            email: user.emailAddresses?.[0]?.emailAddress || null,
          }),
        });
        console.log("[Dashboard] User synced to backend");
      } catch (err) {
        console.error("[Dashboard] Failed to sync user:", err);
      }
    };

    syncUser();
  }, [isLoaded, user]);

  /* ---------------- SOCKET ACTIONS ---------------- */
  const handleCreateRoom = () => {
    if (!clerkId) return alert("User not authenticated");

    socket.once("room-created", ({ roomId }) => {
      navigate("/lobby", {
        state: { roomId, username, isHost: true },
      });
    });

    socket.emit("create-room", {
      clerkId,
      username,
    });
  };

  const handleJoinRoom = () => {
    if (!clerkId) return alert("User not authenticated");

    const roomId = joinCode.trim();
    if (!roomId) return;

    socket.once("join-confirmed", () => {
      navigate("/lobby", {
        state: { roomId, username, isHost: false },
      });
    });

    socket.emit("join-room", {
      roomId,
      clerkId,
      username,
    });
  };

  /* ---------------- FETCH DASHBOARD DATA ---------------- */
  useEffect(() => {
    if (!clerkId || !username) return;

    async function fetchDashboardData() {
      try {
        setLoading(true);

        // 1️⃣ Try fetching by clerk_id (primary)
        let res = await fetch(`${API_BASE}/races/user/${clerkId}?limit=20`);
        let races = await res.json();

        // 2️⃣ Fallback: legacy username-based data
        if (Array.isArray(races) && races.length === 0) {
          console.warn(
            "[Dashboard] No clerk races found, falling back to username",
          );

          res = await fetch(`${API_BASE}/races/user/${username}?limit=20`);
          races = await res.json();
        }

        /* ---------------- STATS ---------------- */
        const finishedRaces = races.filter(
          (r: any) => r.finished && !r.disqualified,
        );

        const bestWpm =
          finishedRaces.length > 0
            ? Math.max(...finishedRaces.map((r: any) => r.wpm))
            : 0;

        const avgWpm =
          finishedRaces.length > 0
            ? finishedRaces.reduce((s: number, r: any) => s + r.wpm, 0) /
              finishedRaces.length
            : 0;

        const avgAccuracy =
          finishedRaces.length > 0
            ? finishedRaces.reduce((s: number, r: any) => s + r.accuracy, 0) /
              finishedRaces.length
            : 0;

        setStats({
          totalRaces: races.length,
          finishedRaces: finishedRaces.length,
          bestWpm,
          avgWpm,
          avgAccuracy,
        });

        /* ---------------- PAST RACES ---------------- */
        setPastRaces(
          races.slice(0, 5).map((r: any) => ({
            raceId: r.race_id,
            wpm: r.wpm,
            accuracy: r.accuracy,
            finished: r.finished,
            disqualified: r.disqualified,
            finishTime: r.finish_time ?? null,
            cheatFlags: r.cheat_flags ?? [],
          })),
        );
      } catch (err) {
        console.error("Dashboard fetch error:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchDashboardData();
  }, [clerkId, username]);

  /* ---------------- UI ---------------- */
  return (
    <div className="min-h-screen flex flex-col bg-background text-text font-mono">
      <Header username={username} />

      {/* Release Notes Modal */}
      <ReleaseNotesModal version="1.1.0" />

      <main className="flex flex-col items-center flex-1 gap-10 p-6">
        <section className="w-full max-w-3xl flex flex-col items-start gap-6 mt-10">
          <h1 className="text-5xl sm:text-7xl font-extrabold text-accent leading-none">
            Race your friends, word for word.
          </h1>
          <p className="text-lg">Open a room and share its ID, or join with one you were sent.</p>

          <div className="flex flex-wrap gap-4 items-stretch">
            <button
              className="bg-accent text-background px-8 py-3 rounded-md font-semibold hover:brightness-110"
              onClick={handleCreateRoom}
            >
              Create room
            </button>
            <div className="flex">
              <input
                className="w-44 px-3 rounded-l-md bg-[#12121f] text-correct font-mono"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleJoinRoom()}
                placeholder="Room ID"
                aria-label="Room ID"
              />
              <button
                className="bg-[#e94560] text-background px-6 py-3 rounded-r-md font-semibold disabled:opacity-50"
                onClick={handleJoinRoom}
                disabled={!joinCode.trim()}
              >
                Join room
              </button>
            </div>
          </div>
          <HowToPlay />
        </section>

        {!loading && stats && <StatsHeader {...stats} />}

        {!loading && (
          <PastResults
            races={pastRaces}
            onSelectRace={(raceId) => navigate(`/races/${raceId}`)}
          />
        )}
      </main>
    </div>
  );
}
