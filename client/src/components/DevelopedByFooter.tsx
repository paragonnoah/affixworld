import AffixLogoMark from "@/components/AffixLogoMark";
import { MousePointer2 } from "lucide-react";

const DEVELOPER_URL = "https://developers.affix.world/";

export default function DevelopedByFooter() {
  return (
    <footer className="border-t border-border bg-background px-4 py-4">
      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <span>Developed by</span>
        <a
          href={DEVELOPER_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Developed by Affix — visit Affix Web Advert"
          className="developed-by-logo relative inline-flex items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
        >
          <AffixLogoMark height={24} />
          <MousePointer2
            aria-hidden="true"
            className="developed-by-cursor pointer-events-none absolute h-4 w-4 fill-white text-black"
          />
        </a>
      </div>
    </footer>
  );
}
