import { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface ModuleCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  color: "primary" | "secondary" | "accent" | "success";
  onClick: () => void;
}

const colorClasses = {
  primary: "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20",
  secondary: "bg-secondary text-secondary-foreground border-secondary hover:bg-secondary/80",
  accent: "bg-accent/20 text-accent-foreground border-accent/30 hover:bg-accent/30",
  success: "bg-success/10 text-success border-success/20 hover:bg-success/20",
};

const iconBgClasses = {
  primary: "bg-primary text-primary-foreground",
  secondary: "bg-secondary-foreground/20 text-secondary-foreground",
  accent: "bg-accent text-accent-foreground",
  success: "bg-success text-success-foreground",
};

export function ModuleCard({ title, description, icon: Icon, color, onClick }: ModuleCardProps) {
  return (
    <Card
      className={cn(
        "cursor-pointer border-2 transition-all duration-300 hover:scale-[1.02] hover:shadow-warm animate-fade-in",
        colorClasses[color]
      )}
      onClick={onClick}
    >
      <CardContent className="p-6 text-center">
        <div
          className={cn(
            "mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl",
            iconBgClasses[color]
          )}
        >
          <Icon className="h-8 w-8" />
        </div>
        <h3 className="mb-2 text-xl font-bold">{title}</h3>
        <p className="text-sm opacity-80">{description}</p>
      </CardContent>
    </Card>
  );
}
