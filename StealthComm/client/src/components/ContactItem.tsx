import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Lock, Shield, Ban, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ContactItemProps {
  id: string;
  username: string;
  lastMessage?: string;
  timestamp?: string;
  isOnline?: boolean;
  isSelected?: boolean;
  unreadCount?: number;
  isEncrypted?: boolean;
  isBanned?: boolean;
  onClick?: () => void;
  onRemove?: (contactId: string) => void;
}

export function ContactItem({
  id,
  username,
  lastMessage,
  timestamp,
  isOnline = false,
  isSelected = false,
  unreadCount = 0,
  isEncrypted = true,
  isBanned = false,
  onClick,
  onRemove
}: ContactItemProps) {
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <div
      className={cn(
        "group flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors hover-elevate",
        isSelected && "bg-accent",
        isBanned && "opacity-50"
      )}
      onClick={onClick}
      data-testid={`contact-item-${username}`}
    >
      <div className="relative">
        <Avatar className="h-10 w-10">
          <AvatarImage src="" />
          <AvatarFallback className="text-sm font-medium">
            {getInitials(username)}
          </AvatarFallback>
        </Avatar>
        
        {isOnline && !isBanned && (
          <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-status-online border-2 border-background" />
        )}
        
        {isBanned && (
          <div className="absolute -top-1 -right-1">
            <Ban className="h-4 w-4 text-destructive bg-background rounded-full" />
          </div>
        )}
      </div>
      
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-medium text-sm truncate" data-testid={`contact-username-${username}`}>
            {username}
          </h3>
          
          {isEncrypted && (
            <Lock className="h-3 w-3 text-security-encrypted flex-shrink-0" data-testid="contact-encrypted" />
          )}
          
          {isBanned && (
            <Badge variant="destructive" className="text-xs px-1 py-0">
              Banned
            </Badge>
          )}
        </div>
        
        {lastMessage && (
          <p className="text-xs text-muted-foreground truncate" data-testid="contact-last-message">
            {lastMessage}
          </p>
        )}
      </div>
      
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-1">
          {timestamp && (
            <span className="text-xs text-muted-foreground" data-testid="contact-timestamp">
              {timestamp}
            </span>
          )}
          
          {onRemove && (
            <Button 
              size="icon" 
              variant="ghost" 
              className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-destructive hover:text-destructive-foreground"
              onClick={(e) => {
                e.stopPropagation();
                onRemove(id);
              }}
              data-testid={`button-remove-contact-${username}`}
            >
              <X className="h-3 w-3" />
            </Button>
          )}
        </div>
        
        {unreadCount > 0 && (
          <Badge variant="default" className="h-5 min-w-5 text-xs px-1.5 rounded-full" data-testid="contact-unread-count">
            {unreadCount > 99 ? "99+" : unreadCount}
          </Badge>
        )}
      </div>
    </div>
  );
}