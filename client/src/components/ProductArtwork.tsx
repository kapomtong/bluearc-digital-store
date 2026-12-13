import type { ProductTone } from "@/types/store";

interface ProductArtworkProps {
  productId: string | number;
  tone: ProductTone;
  size?: "card" | "detail" | "thumb";
  imageUrl?: string;
  icon?: string;
}

export function ProductArtwork({ productId, tone, size = "card", imageUrl, icon }: ProductArtworkProps) {
  const renderIllustration = () => {
    switch (productId) {
      case 1:
        return (
          <svg viewBox="0 0 120 120" className="artwork-svg" aria-hidden="true">
            <defs>
              <linearGradient id="ml-gem-a" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#67f3d5" />
                <stop offset="100%" stopColor="#0f8d82" />
              </linearGradient>
              <linearGradient id="ml-gem-b" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0%" stopColor="#0c6e67" />
                <stop offset="100%" stopColor="#b9fff0" />
              </linearGradient>
            </defs>
            <polygon points="60,14 96,44 60,104 24,44" fill="url(#ml-gem-a)" stroke="#ffffff" strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="60,14 96,44 60,54 24,44" fill="#ffffff" fillOpacity="0.35" />
            <polygon points="60,54 96,44 60,104" fill="url(#ml-gem-b)" fillOpacity="0.55" />
            <polygon points="60,14 75,44 60,54 45,44" fill="#ffffff" fillOpacity="0.45" />
            <circle cx="30" cy="24" r="3" fill="#ffffff" fillOpacity="0.9" />
            <circle cx="94" cy="84" r="2.5" fill="#ffffff" fillOpacity="0.8" />
          </svg>
        );
      case 2:
        return (
          <svg viewBox="0 0 120 120" className="artwork-svg" aria-hidden="true">
            <defs>
              <linearGradient id="rp-card" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ff8a73" />
                <stop offset="100%" stopColor="#b82e3b" />
              </linearGradient>
            </defs>
            <rect x="18" y="28" width="84" height="64" rx="14" fill="url(#rp-card)" stroke="#fff" strokeWidth="2.5" />
            <path d="M40 76 L58 38 L76 76 L64 76 L58 61 L52 76 Z" fill="#fff" />
            <circle cx="84" cy="44" r="6" fill="#ffe1d6" fillOpacity="0.85" />
            <path d="M28 42 H42" stroke="#ffd4cb" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );
      case 3:
        return (
          <svg viewBox="0 0 120 120" className="artwork-svg" aria-hidden="true">
            <defs>
              <linearGradient id="ff-flame" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fff7cc" />
                <stop offset="55%" stopColor="#ffb732" />
                <stop offset="100%" stopColor="#e5630d" />
              </linearGradient>
            </defs>
            <path d="M60 14 C78 34 92 48 88 74 C85 92 73 102 60 102 C44 102 32 89 32 71 C32 54 44 43 51 31 C53 40 58 44 62 39 C63 31 60 22 60 14 Z" fill="url(#ff-flame)" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="60,52 72,70 60,90 48,70" fill="#fff8e1" fillOpacity="0.9" />
          </svg>
        );
      case 4:
        return (
          <svg viewBox="0 0 120 120" className="artwork-svg" aria-hidden="true">
            <defs>
              <linearGradient id="steam-bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1b4d89" />
                <stop offset="100%" stopColor="#0a1e3d" />
              </linearGradient>
            </defs>
            <rect x="18" y="26" width="84" height="68" rx="14" fill="url(#steam-bg)" stroke="#fff" strokeWidth="2.5" />
            <circle cx="72" cy="52" r="14" fill="none" stroke="#7cd7ff" strokeWidth="4.5" />
            <circle cx="72" cy="52" r="6" fill="#7cd7ff" />
            <circle cx="44" cy="70" r="10" fill="none" stroke="#bdeaff" strokeWidth="4" />
            <line x1="51" y1="64" x2="64" y2="54" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" />
            <rect x="28" y="36" width="22" height="5" rx="2.5" fill="#7cd7ff" fillOpacity="0.7" />
          </svg>
        );
      case 5:
        return (
          <svg viewBox="0 0 120 120" className="artwork-svg" aria-hidden="true">
            <defs>
              <linearGradient id="rbx-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#a78bfa" />
                <stop offset="100%" stopColor="#5b3fd6" />
              </linearGradient>
            </defs>
            <g transform="rotate(-14 60 60)">
              <rect x="28" y="28" width="64" height="64" rx="14" fill="url(#rbx-grad)" stroke="#fff" strokeWidth="2.8" />
              <rect x="49" y="49" width="22" height="22" rx="4" fill="#fff" />
            </g>
            <circle cx="92" cy="30" r="4" fill="#fff" fillOpacity="0.85" />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 120 120" className="artwork-svg" aria-hidden="true">
            <defs>
              <linearGradient id="pubg-coin" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ffe59d" />
                <stop offset="100%" stopColor="#c47d24" />
              </linearGradient>
            </defs>
            <circle cx="60" cy="60" r="38" fill="url(#pubg-coin)" stroke="#fff" strokeWidth="3" />
            <circle cx="60" cy="60" r="29" fill="none" stroke="#fff6d6" strokeWidth="1.8" strokeDasharray="5 4" />
            <text x="60" y="69" textAnchor="middle" fill="#fff" fontSize="26" fontWeight="900" fontFamily="Inter, sans-serif">UC</text>
          </svg>
        );
    }
  };

  return (
    <div className={`artwork-frame artwork-${size} ${tone}`}>
      <span className="artwork-ring ring-a" />
      <span className="artwork-ring ring-b" />
      <div className="artwork-inner">
        {imageUrl ? <img className="artwork-custom-image" src={imageUrl} alt="" /> : typeof productId === "string" ? <span className="artwork-generic-icon" aria-hidden="true">{icon || "◆"}</span> : renderIllustration()}
      </div>
    </div>
  );
}
