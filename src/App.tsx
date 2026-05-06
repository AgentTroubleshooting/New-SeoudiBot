import React from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { NotificationBell } from "@/components/NotificationBell";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import UsageStats from "./pages/UsageStats";
import Feedback from "./pages/Feedback";
import AgentManagement from "./pages/AgentManagement";

import UnifiedConversations from "./pages/UnifiedConversations";
import QuestionBank from "./pages/QuestionBank";
import DataExport from "./pages/DataExport";
import HealthCheck from "./pages/HealthCheck";
import AllData from "./pages/AllData";
import MagazineView from "./pages/MagazineView";
import MagazineManagement from "./pages/MagazineManagement";
import MagazinePages from "./pages/MagazinePages";
import DailyUpdatesManagement from "./pages/DailyUpdatesManagement";
import BranchAvailability from "./pages/BranchAvailability";
import BranchChat from "./pages/BranchChat";
import ZoneSheetManagement from "./pages/ZoneSheetManagement";
import AnalyticsDashboard from "./pages/AnalyticsDashboard";
import LeaderDashboard from "./pages/LeaderDashboard";
import QualityQuizResults from "./pages/QualityQuizResults";

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <NotificationBell />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/usage-stats" element={<UsageStats />} />
            <Route path="/feedback" element={<Feedback />} />
            
            <Route path="/agent-management" element={<AgentManagement />} />
            
            <Route path="/conversations" element={<UnifiedConversations />} />
            <Route path="/question-bank" element={<QuestionBank />} />
            
            <Route path="/data-export" element={<DataExport />} />
            <Route path="/health" element={<HealthCheck />} />
            <Route path="/all-data" element={<AllData />} />
            <Route path="/magazine" element={<MagazineView />} />
            <Route path="/magazine-management" element={<MagazineManagement />} />
            <Route path="/magazine-pages" element={<MagazinePages />} />
            
            <Route path="/daily-updates" element={<DailyUpdatesManagement />} />
            <Route path="/branch-availability" element={<BranchAvailability />} />
            <Route path="/branch-chat" element={<BranchChat />} />
            
            <Route path="/zone-sheet" element={<ZoneSheetManagement />} />
            <Route path="/analytics" element={<AnalyticsDashboard />} />
            <Route path="/leader-dashboard" element={<LeaderDashboard />} />
            <Route path="/quality-quiz-results" element={<QualityQuizResults />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
