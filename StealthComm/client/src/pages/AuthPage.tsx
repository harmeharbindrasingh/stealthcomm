import { useState } from "react";
import { AuthForm } from "@/components/AuthForm";
import { authService, type User } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";

interface AuthPageProps {
  onLogin: (userData: User) => void;
}

export function AuthPage({ onLogin }: AuthPageProps) {
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const handleAuth = async (data: { email?: string; username: string; password: string }) => {
    setIsLoading(true);
    
    try {
      let result;
      
      if (authMode === "login") {
        result = await authService.login({
          username: data.username,
          password: data.password,
        });
      } else {
        if (!data.email) {
          throw new Error("Email is required for registration");
        }
        result = await authService.register({
          username: data.username,
          email: data.email,
          password: data.password,
        });
      }
      
      toast({
        title: "Success!",
        description: authMode === "login" ? "Welcome back!" : "Account created successfully!",
      });
      
      onLogin(result.user);
    } catch (error: any) {
      console.error(`${authMode} error:`, error);
      toast({
        title: "Authentication Failed",
        description: error.message || `${authMode} failed. Please try again.`,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const toggleMode = () => {
    setAuthMode(authMode === "login" ? "signup" : "login");
  };

  return (
    <AuthForm
      mode={authMode}
      onSubmit={handleAuth}
      onModeChange={toggleMode}
      isLoading={isLoading}
    />
  );
}