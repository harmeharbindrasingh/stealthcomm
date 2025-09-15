import { useState, useEffect } from "react";
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthPage } from "@/pages/AuthPage";
import { MessagingPage } from "@/pages/MessagingPage";
import NotFound from "@/pages/not-found";
import { authService, type User } from "@/lib/auth";
import { notificationService } from "@/lib/notificationService";

function Router() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Check for existing session on app start
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const user = await authService.getCurrentUser();
        if (user) {
          setCurrentUser(user);
        }
      } catch (error) {
        console.error('Auth check failed:', error);
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, []);

  const handleLogin = async (userData: User) => {
    console.log('User logged in:', userData);
    setCurrentUser(userData);
    
    // Request notification permission on login for better UX
    setTimeout(async () => {
      if (notificationService.getPermission() === 'default') {
        const granted = await notificationService.requestPermission();
        if (granted) {
          console.log('Notification permission granted');
        }
      }
    }, 2000); // Wait 2 seconds after login to avoid overwhelming the user
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
      setCurrentUser(null);
      console.log('User logged out');
    } catch (error) {
      console.error('Logout failed:', error);
      // Still clear user state locally
      setCurrentUser(null);
    }
  };

  // Show loading spinner while checking authentication
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Show auth page if not logged in
  if (!currentUser) {
    return <AuthPage onLogin={handleLogin} />;
  }

  // Show main messaging interface if logged in
  return (
    <Switch>
      <Route path="/" component={() => 
        <MessagingPage 
          currentUser={currentUser} 
          onLogout={handleLogout} 
        />
      } />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="min-h-screen bg-background text-foreground">
          <Router />
        </div>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
