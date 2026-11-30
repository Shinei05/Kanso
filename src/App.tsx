import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Activity, CheckCircle2, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import "./App.css";

function App() {
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handlePing() {
    setLoading(true);
    setError(null);
    try {
      const response = await invoke<string>("ping");
      setPingResult(response);
    } catch (err) {
      setError(typeof err === "object" && err !== null && "message" in err
        ? String((err as { message: unknown }).message)
        : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-card text-card-foreground p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <Terminal className="size-5 text-muted-foreground" />
          <h1 className="text-lg font-semibold tracking-tight">
            Personal Kanban — Phase 0
          </h1>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed">
          Tauri v2 + React + TypeScript + Tailwind CSS + shadcn/ui foundation is ready.
          Click below to test the IPC round-trip to Rust.
        </p>

        <div className="flex items-center gap-3 pt-1">
          <Button onClick={handlePing} disabled={loading}>
            <Activity className="size-4" />
            {loading ? "Pinging..." : "Send ping to Rust"}
          </Button>
        </div>

        {pingResult && (
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 text-sm">
            <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-mono text-xs">{pingResult}</span>
          </div>
        )}

        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}
      </div>
    </main>
  );
}

export default App;
