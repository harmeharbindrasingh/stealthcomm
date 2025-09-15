import { Lock, LockOpen, AlertTriangle, Check, CheckCheck, Shield, Key } from "lucide-react";
import { cn } from "@/lib/utils";

interface MessageBubbleProps {
  content: string;
  timestamp: string;
  isOwn: boolean;
  isEncrypted?: boolean;
  encryptionStatus?: "encrypted" | "unencrypted" | "failed_decryption" | "key_exchange";
  deliveryStatus?: "sent" | "delivered" | "read";
  senderName?: string;
}

export function MessageBubble({
  content,
  timestamp,
  isOwn,
  isEncrypted = true,
  encryptionStatus = "encrypted",
  deliveryStatus = "delivered",
  senderName
}: MessageBubbleProps) {
  
  // Determine encryption icon and styling based on status
  const getEncryptionIcon = () => {
    switch (encryptionStatus) {
      case "encrypted":
        return <Lock className="h-3 w-3 text-green-600 dark:text-green-400" data-testid="icon-encrypted" />;
      case "unencrypted":
        return <LockOpen className="h-3 w-3 text-yellow-600 dark:text-yellow-400" data-testid="icon-unencrypted" />;
      case "failed_decryption":
        return <AlertTriangle className="h-3 w-3 text-red-600 dark:text-red-400" data-testid="icon-failed-decryption" />;
      case "key_exchange":
        return <Key className="h-3 w-3 text-blue-600 dark:text-blue-400" data-testid="icon-key-exchange" />;
      default:
        return null;
    }
  };

  const getEncryptionTooltip = () => {
    switch (encryptionStatus) {
      case "encrypted":
        return "End-to-end encrypted";
      case "unencrypted":
        return "Not encrypted";
      case "failed_decryption":
        return "Decryption failed";
      case "key_exchange":
        return "Setting up encryption";
      default:
        return "";
    }
  };

  // Special styling for different message types
  const getMessageStyling = () => {
    if (encryptionStatus === "failed_decryption") {
      return "bg-red-50 dark:bg-red-950 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800";
    }
    if (encryptionStatus === "key_exchange") {
      return "bg-blue-50 dark:bg-blue-950 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800";
    }
    return isOwn
      ? "bg-primary text-primary-foreground"
      : "bg-muted text-muted-foreground";
  };
  return (
    <div className={cn(
      "flex gap-2 max-w-[80%]",
      isOwn ? "ml-auto flex-row-reverse" : "mr-auto"
    )}>
      <div className={cn(
        "rounded-2xl px-4 py-2 break-words",
        getMessageStyling()
      )}>
        {!isOwn && senderName && (
          <div className="text-xs font-medium mb-1 text-primary">{senderName}</div>
        )}
        
        <div className="text-sm leading-relaxed" data-testid={`message-content-${isOwn ? 'own' : 'other'}`}>
          {content}
        </div>
        
        <div className={cn(
          "flex items-center gap-1 mt-1",
          isOwn ? "justify-end" : "justify-start"
        )}>
          <div className="flex items-center gap-1" title={getEncryptionTooltip()}>
            {getEncryptionIcon()}
          </div>
          
          <span className="text-xs opacity-70" data-testid="message-timestamp">
            {timestamp}
          </span>
          
          {isOwn && (
            <div data-testid={`delivery-status-${deliveryStatus}`}>
              {deliveryStatus === "sent" && (
                <Check className="h-3 w-3 opacity-70" />
              )}
              {deliveryStatus === "delivered" && (
                <CheckCheck className="h-3 w-3 opacity-70" />
              )}
              {deliveryStatus === "read" && (
                <CheckCheck className="h-3 w-3 text-primary" />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}