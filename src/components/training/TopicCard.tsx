import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface TopicCardProps {
  title: string;
  icon?: string;
  emoji?: string;
  description: string;
  onClick: () => void;
}

export function TopicCard({ title, icon, emoji, description, onClick }: TopicCardProps) {
  const displayIcon = icon || emoji;
  return (
    <Card
      onClick={onClick}
      className={cn(
        "cursor-pointer border-2 border-border bg-card transition-all duration-300",
        "hover:border-primary hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-1",
        "active:scale-[0.98]"
      )}
    >
      <CardContent className="p-6 text-center">
        <div className="mb-4 text-6xl">{displayIcon}</div>
        <h3 className="mb-2 text-xl font-bold text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}
