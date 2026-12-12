import { Instagram, Facebook, Twitter } from "lucide-react";

// TikTok SVG
function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.83a8.25 8.25 0 004.83 1.55V6.93a4.87 4.87 0 01-1.06-.24z" />
    </svg>
  );
}

// WhatsApp SVG
function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

interface SocialAccount {
  handle: string;
  url: string;
  label?: string;
}

interface SocialPlatform {
  name: string;
  icon: React.ReactNode;
  iconSmall: React.ReactNode;
  color: string;
  bg: string;
  accounts: SocialAccount[];
}

const PLATFORMS: SocialPlatform[] = [
  {
    name: "WhatsApp",
    icon: <WhatsAppIcon className="w-5 h-5" />,
    iconSmall: <WhatsAppIcon className="w-4 h-4" />,
    color: "#25D366",
    bg: "bg-[#25D366]",
    accounts: [
      { handle: "+254 797 648396", url: "https://wa.me/+254797648396" },
    ],
  },
  {
    name: "Instagram",
    icon: <Instagram className="w-5 h-5" />,
    iconSmall: <Instagram className="w-4 h-4" />,
    color: "#E1306C",
    bg: "bg-gradient-to-br from-[#f09433] via-[#e6683c] via-[#dc2743] via-[#cc2366] to-[#bc1888]",
    accounts: [
      { handle: "@affix_furnished.airbnb", url: "https://www.instagram.com/affix_furnished.airbnb?igsh=MWxnOTd3cjdoazNsOA==", label: "Stays & Airbnb" },
      { handle: "@affix.royale.wear", url: "https://www.instagram.com/affix.royale.wear?igsh=a2w0YzlvZHE0eXNl", label: "Royale Wear" },
    ],
  },
  {
    name: "TikTok",
    icon: <TikTokIcon className="w-5 h-5" />,
    iconSmall: <TikTokIcon className="w-4 h-4" />,
    color: "#010101",
    bg: "bg-[#010101]",
    accounts: [
      { handle: "@affix.royale.wear", url: "https://www.tiktok.com/@affix.royal.wear?_r=1&_t=ZS-97BxKop9n0c", label: "Royale Wear" },
      { handle: "@affix_furnished.airbnb", url: "https://www.tiktok.com/@affix_furnished.airbnb?_r=1&_t=ZS-97BxNthp12Q", label: "Stays & Airbnb" },
    ],
  },
  {
    name: "Facebook",
    icon: <Facebook className="w-5 h-5" />,
    iconSmall: <Facebook className="w-4 h-4" />,
    color: "#1877F2",
    bg: "bg-[#1877F2]",
    accounts: [
      { handle: "@Affix.Royale.Wear", url: "https://www.facebook.com/share/1D31AaPjik/?mibextid=wwXIfr", label: "Royale Wear" },
      { handle: "@Affix.Airbnb.Kenya", url: "https://www.facebook.com/share/1EBUZ1cFkG/?mibextid=wwXIfr", label: "Stays & Airbnb" },
    ],
  },
  {
    name: "X (Twitter)",
    icon: <Twitter className="w-5 h-5" />,
    iconSmall: <Twitter className="w-4 h-4" />,
    color: "#000000",
    bg: "bg-[#000000]",
    accounts: [
      { handle: "@affixStayRide", url: "https://x.com/affixstayride?s=11" },
    ],
  },
];

/** Full grid layout — for footer and dedicated social sections */
export function SocialLinksGrid() {
  return (
    <div className="space-y-3">
      {PLATFORMS.map((p) => (
        <div key={p.name} className="flex items-start gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white flex-shrink-0 mt-0.5 ${p.bg}`}>
            {p.iconSmall}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-1">{p.name}</p>
            <div className="space-y-0.5">
              {p.accounts.map((a) => (
                <a
                  key={a.url}
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-sm font-medium hover:text-accent transition-colors group"
                >
                  <span className="truncate">{a.handle}</span>
                  {a.label && (
                    <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full flex-shrink-0 group-hover:bg-accent/10 group-hover:text-accent transition-colors">
                      {a.label}
                    </span>
                  )}
                </a>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Compact icon-only row — for header drawer bottom */
export function SocialLinksCompact() {
  return (
    <div className="space-y-1.5">
      {PLATFORMS.flatMap((p) =>
        p.accounts.map((a) => (
          <a
            key={a.url}
            href={a.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors"
          >
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-white flex-shrink-0 ${p.bg}`}>
              {p.iconSmall}
            </div>
            <span className="flex-1 truncate text-xs">{a.handle}</span>
            {a.label && (
              <span className="text-[10px] text-muted-foreground flex-shrink-0">{a.label}</span>
            )}
          </a>
        ))
      )}
    </div>
  );
}

/** Icon-only row for tight spaces (e.g. footer bottom bar) */
export function SocialIconRow() {
  const first = PLATFORMS.map((p) => ({ ...p, account: p.accounts[0] }));
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {PLATFORMS.flatMap((p) =>
        p.accounts.map((a) => (
          <a
            key={a.url}
            href={a.url}
            target="_blank"
            rel="noopener noreferrer"
            title={`${p.name} ${a.handle}${a.label ? ` (${a.label})` : ""}`}
            className={`w-9 h-9 rounded-xl flex items-center justify-center text-white transition-opacity hover:opacity-80 ${p.bg}`}
          >
            {p.iconSmall}
          </a>
        ))
      )}
    </div>
  );
}
