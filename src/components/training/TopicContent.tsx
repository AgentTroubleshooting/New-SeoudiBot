import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Topic } from "@/data/topicsData";

interface TopicContentProps {
  topic: Topic;
  onBack: () => void;
}

export function TopicContent({ topic, onBack }: TopicContentProps) {
  return (
    <div className="min-h-screen bg-background p-4 md:p-8" dir="rtl">
      <div className="mx-auto max-w-4xl">
        {/* Back Button */}
        <Button
          variant="ghost"
          onClick={onBack}
          className="mb-6 gap-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowRight className="h-4 w-4" />
          Back to Main Page
        </Button>

        {/* Header */}
        <header className="mb-10 text-center">
          <div className="mb-4 text-6xl">{topic.icon}</div>
          <h1 className="mb-3 text-4xl font-bold text-foreground md:text-5xl">
            {topic.title}
          </h1>
          <p className="text-lg text-muted-foreground">
            {topic.description}
          </p>
        </header>

        {/* Content */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 md:p-8 shadow-sm">
          <div className="prose prose-lg max-w-none text-right" dir="rtl">
            <div className="markdown-content">
              {topic.content.split('\n').map((line, index) => {
                // Header 1
                if (line.startsWith('# ')) {
                  return (
                    <h1 key={index} className="text-2xl font-bold text-gray-800 mt-8 mb-4 first:mt-0">
                      {line.replace('# ', '')}
                    </h1>
                  );
                }
                // Header 2
                if (line.startsWith('## ')) {
                  return (
                    <h2 key={index} className="text-xl font-bold text-emerald-700 mt-6 mb-3 border-r-4 border-emerald-500 pr-3">
                      {line.replace('## ', '')}
                    </h2>
                  );
                }
                // Header 3
                if (line.startsWith('### ')) {
                  return (
                    <h3 key={index} className="text-lg font-semibold text-gray-700 mt-4 mb-2">
                      {line.replace('### ', '')}
                    </h3>
                  );
                }
                // Bold text (lines starting with **)
                if (line.startsWith('**') && line.endsWith('**')) {
                  return (
                    <p key={index} className="font-bold text-gray-800 mt-3 mb-2">
                      {line.replace(/\*\*/g, '')}
                    </p>
                  );
                }
                // List items
                if (line.startsWith('- ')) {
                  return (
                    <li key={index} className="text-gray-600 mr-4 my-1 list-disc list-inside">
                      {line.replace('- ', '')}
                    </li>
                  );
                }
                // Numbered list
                if (/^\d+\.\s/.test(line)) {
                  return (
                    <li key={index} className="text-gray-600 mr-4 my-1 list-decimal list-inside">
                      {line.replace(/^\d+\.\s/, '')}
                    </li>
                  );
                }
                // Separator
                if (line.startsWith('---')) {
                  return <hr key={index} className="my-6 border-gray-200" />;
                }
                // Regular paragraph
                if (line.trim()) {
                  // Handle inline bold
                  const parts = line.split(/(\*\*[^*]+\*\*)/g);
                  return (
                    <p key={index} className="text-gray-600 my-2 leading-relaxed">
                      {parts.map((part, i) => {
                        if (part.startsWith('**') && part.endsWith('**')) {
                          return <strong key={i} className="text-gray-800">{part.replace(/\*\*/g, '')}</strong>;
                        }
                        return part;
                      })}
                    </p>
                  );
                }
                return null;
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
