import { Link } from "react-router-dom";
import { Button } from "../components/ui";

export function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-void px-6 text-center">
      <img src="/assets/brand/emblem.svg" alt="" className="h-12 w-12 opacity-70" />
      <div>
        <p className="text-[10px] uppercase tracking-[0.24em] text-muted">404</p>
        <h1 className="display mt-2 text-[32px]">This page does not exist</h1>
        <p className="mt-2 max-w-[46ch] text-[13px] text-muted">
          The route you followed is not part of the workspace. The analysis tools are still where you left them.
        </p>
      </div>
      <div className="flex gap-2">
        <Link to="/dashboard">
          <Button variant="primary">Open workspace</Button>
        </Link>
        <Link to="/">
          <Button variant="ghost">Back to introduction</Button>
        </Link>
      </div>
    </div>
  );
}
