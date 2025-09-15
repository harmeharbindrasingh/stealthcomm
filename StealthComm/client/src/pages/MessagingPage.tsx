import { ChatInterface } from "@/components/ChatInterface";
import { User } from "@/lib/auth";

interface MessagingPageProps {
  currentUser: User;
  onLogout: () => void;
}

export function MessagingPage({ currentUser, onLogout }: MessagingPageProps) {
  return (
    <ChatInterface 
      currentUser={currentUser}
      isLoggedIn={true}
    />
  );
}