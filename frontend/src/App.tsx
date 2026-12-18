import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from 'next-themes';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import Index from './pages/Index';
import { Spinner } from '@/components/quiz/StatusScreen';

const Join = lazy(() => import('./pages/Join'));
const Player = lazy(() => import('./pages/AudienceView'));
const CreateQuiz = lazy(() => import('./pages/CreateQuiz'));
const PresenterView = lazy(() => import('./pages/PresenterView'));
const Bank = lazy(() => import('./pages/Bank'));
const History = lazy(() => import('./pages/History'));
const HistoryDetail = lazy(() => import('./pages/HistoryDetail'));
const NotFound = lazy(() => import('./pages/NotFound'));

function PageFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-primary" role="status" aria-label="Loading">
      <Spinner className="h-8 w-8" />
    </div>
  );
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="ql-theme" disableTransitionOnChange>
      <TooltipProvider delayDuration={200}>
        <Toaster position="top-center" richColors closeButton />
        <BrowserRouter>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/join" element={<Join />} />
              <Route path="/join/:sessionCode" element={<Player />} />
              <Route path="/create" element={<CreateQuiz />} />
              <Route path="/presenter/:sessionCode" element={<PresenterView />} />
              <Route path="/bank" element={<Bank />} />
              <Route path="/history" element={<History />} />
              <Route path="/history/:quizId" element={<HistoryDetail />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
);

export default App;
