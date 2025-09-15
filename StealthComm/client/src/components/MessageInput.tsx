import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Lock, Plus } from "lucide-react";

interface MessageInputProps {
  onSendMessage: (message: string) => void;
  isEncrypted?: boolean;
  placeholder?: string;
  disabled?: boolean;
  onMessageSent?: () => void;
}

export function MessageInput({ 
  onSendMessage, 
  isEncrypted = true, 
  placeholder = "Type a secure message...",
  disabled = false,
  onMessageSent
}: MessageInputProps) {
  const [message, setMessage] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim() && !disabled) {
      onSendMessage(message.trim());
      setMessage("");
      // Trigger scroll after sending message
      onMessageSent?.();
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div className="border-t bg-background p-4">
      {isEncrypted && (
        <div className="flex items-center gap-2 mb-2 text-sm text-security-encrypted">
          <Lock className="h-3 w-3" />
          <span>End-to-end encrypted</span>
        </div>
      )}
      
      <form onSubmit={handleSubmit} className="flex gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="flex-shrink-0"
          data-testid="button-attachment"
        >
          <Plus className="h-4 w-4" />
          <span className="sr-only">Add attachment</span>
        </Button>
        
        <Input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder={placeholder}
          className="flex-1"
          disabled={disabled}
          data-testid="input-message"
        />
        
        <Button
          type="submit"
          disabled={!message.trim() || disabled}
          className="flex-shrink-0"
          data-testid="button-send"
        >
          <Send className="h-4 w-4" />
          <span className="sr-only">Send message</span>
        </Button>
      </form>
    </div>
  );
}