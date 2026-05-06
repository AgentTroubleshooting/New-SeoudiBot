import { useNavigate } from "react-router-dom";

interface QuickNavigationProps {
  currentChat: "chatbot" | "zone" | "magazine" | "daily";
  onBackToSelection?: () => void;
  zoneChatAvailable?: boolean;
  magazineVisible?: boolean;
}

const navItems = [
  {
    key: "chatbot" as const,
    label: "Chatbot",
    emoji: "💬",
    path: "/?view=chat",
    bgClass: "bg-emerald-50 border-emerald-200 hover:bg-emerald-100 text-emerald-700",
  },
  {
    key: "zone" as const,
    label: "Zone Sheet Chat",
    emoji: "📍",
    path: "/branch-chat",
    bgClass: "bg-blue-50 border-blue-200 hover:bg-blue-100 text-blue-700",
  },
  {
    key: "magazine" as const,
    label: "Magazine & Menu",
    emoji: "🍕",
    path: "/magazine",
    bgClass: "bg-orange-50 border-orange-200 hover:bg-orange-100 text-orange-700",
  },
  {
    key: "daily" as const,
    label: "Daily Updates",
    emoji: "📢",
    path: "/branch-availability",
    bgClass: "bg-cyan-50 border-cyan-200 hover:bg-cyan-100 text-cyan-700",
  },
];

export function QuickNavigation({
  currentChat,
  onBackToSelection,
  zoneChatAvailable = true,
  magazineVisible = true,
}: QuickNavigationProps) {
  const navigate = useNavigate();

  return (
    <div className="hidden lg:flex flex-col w-48 flex-shrink-0 gap-2 pt-1 px-1">
      {onBackToSelection && (
        <button
          onClick={onBackToSelection}
          className="flex items-center gap-1 text-muted-foreground hover:text-foreground py-1 transition-colors text-xs"
        >
          <span>← Back</span>
        </button>
      )}
      <p className="text-xs font-semibold text-muted-foreground text-center mt-1">انتقال سريع</p>
      {navItems
        .filter((item) => {
          if (item.key === currentChat) return false;
          if (item.key === "zone" && !zoneChatAvailable) return false;
          if (item.key === "magazine" && !magazineVisible) return false;
          return true;
        })
        .map((item) => (
          <button
            key={item.key}
            onClick={() => navigate(item.path)}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border transition-colors text-xs font-medium ${item.bgClass}`}
          >
            <span className="text-base">{item.emoji}</span>
            <span>{item.label}</span>
          </button>
        ))}
    </div>
  );
}
