import { useState } from "react";
import { topics, Topic } from "@/data/topicsData";
import { TopicCard } from "./TopicCard";
import { TopicContent } from "./TopicContent";

interface TopicsGridProps {
  onTopicSelect?: (topic: Topic) => void;
}

export function TopicsGrid({ onTopicSelect }: TopicsGridProps) {
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null);

  if (selectedTopic) {
    return (
      <TopicContent
        topic={selectedTopic}
        onBack={() => setSelectedTopic(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-8" dir="rtl">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <header className="mb-10 text-center">
          <div className="mb-4 text-6xl">📚</div>
          <h1 className="mb-3 text-4xl font-bold text-foreground md:text-5xl">
            Data Base
          </h1>
        </header>

        {/* Topics Grid */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {topics.map((topic) => (
            <TopicCard
              key={topic.id}
              title={topic.title}
              description={topic.description}
              icon={topic.icon}
              onClick={() => {
                if (onTopicSelect) {
                  onTopicSelect(topic);
                } else {
                  setSelectedTopic(topic);
                }
              }}
            />
          ))}
        </div>

        {topics.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <p>لا توجد توبيكات حالياً</p>
          </div>
        )}
      </div>
    </div>
  );
}
