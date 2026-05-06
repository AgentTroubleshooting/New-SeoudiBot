import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BackButtonProps {
  onClick: () => void;
}

export function BackButton({ onClick }: BackButtonProps) {
  return (
    <Button
      variant="ghost"
      onClick={onClick}
      className="mb-4 gap-2 text-muted-foreground hover:text-foreground"
    >
      <ArrowRight className="h-4 w-4" />
      رجوع للصفحة الرئيسية
    </Button>
  );
}
