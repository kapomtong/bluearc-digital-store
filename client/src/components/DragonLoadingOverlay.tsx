import { useEffect, useState } from "react";
import { useLocation } from "wouter";

export function setPageLoading(active: boolean) {
  window.dispatchEvent(new CustomEvent("bluearc:loading", { detail: active }));
}

export function DragonLoadingOverlay() {
  const [location] = useLocation();
  const [routeLoading, setRouteLoading] = useState(false);
  const [externalLoading, setExternalLoading] = useState(false);

  useEffect(() => {
    setRouteLoading(true);
    const timer = window.setTimeout(() => setRouteLoading(false), 450);
    return () => window.clearTimeout(timer);
  }, [location]);

  useEffect(() => {
    const onLoading = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setExternalLoading(Boolean(detail));
    };
    window.addEventListener("bluearc:loading", onLoading);
    return () => window.removeEventListener("bluearc:loading", onLoading);
  }, []);

  const visible = routeLoading || externalLoading;
  if (!visible) return null;

  return (
    <div className="ba-dragon-loader-scrim" role="status" aria-live="polite" aria-label="กำลังโหลดหน้าเว็บ">
      <div className="ba-dragon-loader-stage">
        <img
          src="/loading-dragon.gif"
          alt="กำลังโหลด..."
          className="ba-dragon-loader-gif"
        />
        <span className="ba-dragon-loader-pill">
          <i className="ba-dragon-dot" /> กำลังโหลด...
        </span>
      </div>
    </div>
  );
}
