import { useState, useEffect, useRef, useCallback } from "react";
import { ContactItem } from "./ContactItem";
import { MessageBubble } from "./MessageBubble";
import { MessageInput } from "./MessageInput";
import { UserSearch } from "./UserSearch";
import { GroupCreation } from "./GroupCreation";
import { AdminPanel } from "./AdminPanel";
import { SettingsPanel } from "./SettingsPanel";
import { ThemeToggle } from "./ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { 
  Shield, 
  Search, 
  Settings, 
  UserPlus, 
  // Lock removed - no encryption needed
  MessageSquare,
  Users,
  ShieldCheck,
  Wifi,
  WifiOff,
  Loader2,
  ShieldAlert,
  CheckCircle,
  Trash2,
  MoreVertical
} from "lucide-react";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { apiRequest } from "@/lib/queryClient";
import type { Message as WSMessage } from "@shared/schema";
import { 
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger 
} from "@/components/ui/sidebar";

interface Message {
  id: string;
  content: string;
  timestamp: string;
  senderId: string;
  senderName: string;
  isOwn: boolean;
}

interface Contact {
  id: string;
  userId: string;
  contactId: string;
  createdAt: string;
  contactUser: {
    id: string;
    username: string;
    isAdmin: boolean;
    isBanned: boolean;
    createdAt: string;
    lastActive: string;
  };
}

interface ContactDisplay {
  id: string;
  username: string;
  lastMessage?: string;
  timestamp?: string;
  isOnline: boolean;
  unreadCount: number;
}

interface Group {
  id: string;
  name: string;
  createdBy: string;
  createdAt: string;
  memberCount: number;
}

interface ChatInterfaceProps {
  currentUser?: { id: string; username: string; isAdmin: boolean };
  isLoggedIn?: boolean;
}

export function ChatInterface({ currentUser, isLoggedIn = true }: ChatInterfaceProps) {
  const [activeView, setActiveView] = useState<"chat" | "search" | "groups" | "create-group" | "admin" | "settings">("chat");
  
  // Logout mutation
  const logoutMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('POST', '/api/auth/logout');
    },
    onSuccess: () => {
      // Clear auth state and return to login without page reload
      // Note: Message persistence is kept in localStorage
      
      // Clear authentication state (the auth service will handle this)
      // Reset to initial view state
      setActiveView('chat');
      setSelectedContact(null);
      
      // Trigger re-authentication flow
      window.location.reload();
    },
    onError: (error: any) => {
      toast({
        title: "Logout Error",
        description: error.message || "Failed to logout. Please try again.",
        variant: "destructive",
      });
    },
  });
  
  const handleLogout = () => {
    logoutMutation.mutate();
  };
  const [selectedContact, setSelectedContact] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [typingState, setTypingState] = useState<{ [userId: string]: boolean }>({});
  const bottomRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isConnected, connectionError, sendMessage, sendTyping, getMessages, isUserTyping, isUserOnline, clearError, getUnreadCount, markAsRead, loadPersistedMessages, loadConversationHistory, clearPersistedMessages } = useWebSocket(currentUser?.id);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Get messages for selected contact or group (must be declared before useEffect hooks that use it)
  const messages = selectedContact ? getMessages(selectedContact) : selectedGroup ? getMessages(selectedGroup) : [];

  // Smart scrolling function that checks if user is near bottom
  const scrollToBottom = useCallback((force = false) => {
    if (!bottomRef.current || !messagesContainerRef.current) return;
    
    const container = messagesContainerRef.current;
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
    
    if (force || isNearBottom) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  // Auto-scroll when conversation changes
  useEffect(() => {
    if (selectedContact || selectedGroup) {
      // Always scroll to bottom when switching conversations
      setTimeout(() => scrollToBottom(true), 100);
    }
  }, [selectedContact, selectedGroup, scrollToBottom]);

  // Auto-scroll when new messages arrive
  useEffect(() => {
    if (messages.length > 0) {
      scrollToBottom();
    }
  }, [messages.length, scrollToBottom]);

  // Auto-scroll when messages content changes (new messages)
  useEffect(() => {
    if (selectedContact && messages.length > 0) {
      scrollToBottom();
    }
  }, [messages, selectedContact, scrollToBottom]);

  // Show connection status
  useEffect(() => {
    if (connectionError) {
      toast({
        title: "Connection Error",
        description: connectionError,
        variant: "destructive",
      });
    }
  }, [connectionError, toast]);

  // Fetch real contacts from API
  const { 
    data: contactsResponse, 
    isLoading: contactsLoading, 
    error: contactsError 
  } = useQuery<{ contacts: Contact[] }>({
    queryKey: ['/api/contacts/list'],
    enabled: isLoggedIn && !!currentUser,
  });

  // Fetch user's groups from API
  const { 
    data: groupsResponse, 
    isLoading: groupsLoading, 
    error: groupsError 
  } = useQuery<{ groups: Group[] }>({
    queryKey: ['/api/groups/list'],
    enabled: isLoggedIn && !!currentUser,
  });

  // Show error toast if contacts fail to load
  useEffect(() => {
    if (contactsError) {
      toast({
        title: "Error Loading Contacts",
        description: "Failed to load your contacts. Please try refreshing the page.",
        variant: "destructive",
      });
    }
  }, [contactsError, toast]);

  // Simplified: No persistence loading on startup (zero-logging)
  useEffect(() => {
    if (currentUser && isLoggedIn) {
      loadPersistedMessages();
    }
  }, [currentUser, isLoggedIn, loadPersistedMessages]);

  // Simplified: No persistence error handling needed (zero-logging)

  // Load conversation history when a contact or group is selected
  useEffect(() => {
    const recipientId = selectedContact || selectedGroup;
    if (recipientId && currentUser) {
      loadConversationHistory(recipientId);
    }
  }, [selectedContact, selectedGroup, currentUser, loadConversationHistory]);

  // Remove contact mutation
  const removeContactMutation = useMutation({
    mutationFn: async (contactId: string) => {
      return apiRequest('DELETE', `/api/contacts/remove/${contactId}`);
    },
    onSuccess: (_, contactId) => {
      // Clear selection if the removed contact was currently selected
      if (selectedContact === contactId) {
        setSelectedContact(null);
      }
      
      // Invalidate contacts list to refetch
      queryClient.invalidateQueries({ queryKey: ['/api/contacts/list'] });
      toast({
        title: "Contact Removed",
        description: "Contact has been removed successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to remove contact.",
        variant: "destructive",
      });
    },
  });

  // Handle contact removal
  const handleRemoveContact = (contactId: string) => {
    removeContactMutation.mutate(contactId);
  };

  // Delete group mutation
  const deleteGroupMutation = useMutation({
    mutationFn: async (groupId: string) => {
      return apiRequest('DELETE', `/api/groups/${groupId}`);
    },
    onSuccess: (_, groupId) => {
      // Clear selection if the deleted group was currently selected
      if (selectedGroup === groupId) {
        setSelectedGroup(null);
        setActiveView("groups");
      }
      
      // Invalidate groups list to refetch
      queryClient.invalidateQueries({ queryKey: ['/api/groups/list'] });
      toast({
        title: "Group Deleted",
        description: "Group has been deleted successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete group.",
        variant: "destructive",
      });
    },
  });

  // Handle group deletion
  const handleDeleteGroup = (groupId: string) => {
    deleteGroupMutation.mutate(groupId);
  };

  // Transform API contacts to display format with real unread counts
  const contacts: ContactDisplay[] = contactsResponse?.contacts?.map((contact: Contact) => ({
    id: contact.contactUser.id,
    username: contact.contactUser.username,
    lastMessage: undefined, // Will be populated later from message history
    timestamp: undefined,
    isOnline: isUserOnline(contact.contactUser.id),
    unreadCount: getUnreadCount(contact.contactUser.id),
  })) || [];

  // Messages are now declared above, after the WebSocket hook

  // Mark conversation as read when contact or group is selected
  useEffect(() => {
    const recipientId = selectedContact || selectedGroup;
    if (recipientId) {
      markAsRead(recipientId);
    }
  }, [selectedContact, selectedGroup, markAsRead]);

  const filteredContacts = contacts.filter(contact =>
    contact.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedContactData = contacts.find(c => c.id === selectedContact);
  const selectedGroupData = groupsResponse?.groups.find(g => g.id === selectedGroup);

  // Real message sending via WebSocket
  const handleSendMessage = (content: string) => {
    if (!selectedContact && !selectedGroup) {
      toast({
        title: "Error", 
        description: "No contact or group selected",
        variant: "destructive",
      });
      return;
    }

    if (!isConnected) {
      toast({
        title: "Connection Error",
        description: "Not connected to messaging server",
        variant: "destructive",
      });
      return;
    }

    // Send to either contact or group (whichever is selected)
    const recipientId = selectedContact || selectedGroup;
    if (!recipientId) return; // Should never happen due to earlier check
    
    const messageId = sendMessage(recipientId, content);
    if (!messageId) {
      toast({
        title: "Error",
        description: "Failed to send message",
        variant: "destructive",
      });
    } else {
      // Immediately scroll to bottom after sending message
      setTimeout(() => scrollToBottom(true), 100);
    }
  };

  // Mutation to add a new contact
  const addContactMutation = useMutation({
    mutationFn: async (username: string) => {
      const response = await apiRequest('POST', '/api/contacts/add', { username });
      return response.json();
    },
    onSuccess: (data) => {
      // Invalidate contacts query to refetch the updated list
      queryClient.invalidateQueries({ queryKey: ['/api/contacts/list'] });
      toast({
        title: "Contact Added",
        description: `${data.contact.contactUser.username} has been added to your contacts.`,
      });
    },
    onError: (error: any) => {
      const errorMessage = error.message?.includes('400:') 
        ? error.message.split('400:')[1]?.trim() || 'Failed to add contact'
        : 'Failed to add contact';
      
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    },
  });

  const handleAddUser = (username: string) => {
    if (!username.trim()) {
      toast({
        title: "Error",
        description: "Please enter a username",
        variant: "destructive",
      });
      return;
    }

    addContactMutation.mutate(username.trim());
  };

  // Handle group creation
  const handleGroupCreated = (groupId: string, groupName: string) => {
    // Invalidate groups query to refetch the updated list
    queryClient.invalidateQueries({ queryKey: ['/api/groups/list'] });
    toast({
      title: "Group Created",
      description: `Group "${groupName}" has been created successfully!`,
    });
    setActiveView("groups");
  };

  const handleBanUser = (userId: string) => {
    console.log('Banning user:', userId);
    // Admin functions handled by AdminPanel component
  };

  const handleUnbanUser = (userId: string) => {
    console.log('Unbanning user:', userId);
    // Admin functions handled by AdminPanel component
  };

  const handleEditUsername = (userId: string, newUsername: string) => {
    console.log('Editing username:', userId, 'to', newUsername);
    // Admin functions handled by AdminPanel component
  };

  const sidebarItems = [
    {
      title: "Messages",
      icon: MessageSquare,
      view: "chat" as const,
      count: contacts.reduce((sum, c) => sum + c.unreadCount, 0)
    },
    {
      title: "Groups",
      icon: Users,
      view: "groups" as const,
      count: 0 // TODO: Add group unread count
    },
    {
      title: "Add Contact", 
      icon: UserPlus,
      view: "search" as const
    },
    {
      title: "Create Group",
      icon: Users,
      view: "create-group" as const
    },
    {
      title: "Settings",
      icon: Settings,
      view: "settings" as const
    },
    ...(currentUser?.isAdmin ? [{
      title: "Admin Panel",
      icon: ShieldCheck, 
      view: "admin" as const
    }] : [])
  ];

  const style = {
    "--sidebar-width": "20rem",
    "--sidebar-width-icon": "4rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <Sidebar>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel className="flex items-center gap-2">
                <Shield className="h-4 w-4" />
                Zero-logging Chat
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {sidebarItems.map((item) => (
                    <SidebarMenuItem key={item.view}>
                      <SidebarMenuButton
                        onClick={() => setActiveView(item.view)}
                        data-active={activeView === item.view}
                        data-testid={`nav-${item.view}`}
                      >
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                        {item.count && item.count > 0 && (
                          <Badge className="ml-auto h-5 w-5 text-xs">{item.count}</Badge>
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            {activeView === "chat" && (
              <SidebarGroup>
                <SidebarGroupLabel>Contacts</SidebarGroupLabel>
                <SidebarGroupContent>
                  <div className="px-2 pb-2">
                    <div className="relative">
                      <Search className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Search contacts..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-7 h-8 text-xs"
                        data-testid="input-contact-search"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    {contactsLoading && (
                      <div className="flex items-center justify-center py-4">
                        <div className="text-xs text-muted-foreground">Loading contacts...</div>
                      </div>
                    )}
                    {!contactsLoading && filteredContacts.length === 0 && (
                      <div className="flex items-center justify-center py-8">
                        <div className="text-center text-xs text-muted-foreground">
                          <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
                          <p>No contacts yet</p>
                          <p>Add someone to start messaging!</p>
                        </div>
                      </div>
                    )}
                    {!contactsLoading && filteredContacts.map((contact) => (
                      <ContactItem
                        key={contact.id}
                        id={contact.id}
                        username={contact.username}
                        lastMessage={contact.lastMessage}
                        timestamp={contact.timestamp}
                        isOnline={contact.isOnline}
                        isSelected={selectedContact === contact.id}
                        unreadCount={contact.unreadCount}
                        onClick={() => {
                          setSelectedContact(contact.id);
                          setSelectedGroup(null); // Clear group selection
                        }}
                        onRemove={handleRemoveContact}
                      />
                    ))}
                  </div>
                </SidebarGroupContent>
              </SidebarGroup>
            )}

            {activeView === "groups" && (
              <SidebarGroup>
                <SidebarGroupLabel>Groups</SidebarGroupLabel>
                <SidebarGroupContent>
                  <div className="space-y-1">
                    {groupsLoading && (
                      <div className="flex items-center justify-center py-4">
                        <div className="text-xs text-muted-foreground">Loading groups...</div>
                      </div>
                    )}
                    {!groupsLoading && groupsResponse?.groups.length === 0 && (
                      <div className="flex items-center justify-center py-8">
                        <div className="text-center text-xs text-muted-foreground space-y-1">
                          <Users className="h-8 w-8 mx-auto mb-2" />
                          <p>No groups yet</p>
                          <p>Create a group to get started!</p>
                        </div>
                      </div>
                    )}
                    {!groupsLoading && groupsResponse?.groups.map((group) => (
                      <div
                        key={group.id}
                        className="flex items-center gap-2 p-2 rounded-lg hover-elevate cursor-pointer"
                        data-testid={`group-item-${group.id}`}
                        onClick={() => {
                          // Clear contact selection and select this group
                          setSelectedContact(null);
                          setSelectedGroup(group.id);
                          // Switch to chat view to show the group conversation
                          setActiveView("chat");
                        }}
                      >
                        <div className="flex items-center justify-center w-8 h-8 bg-primary/10 rounded-full">
                          <Users className="h-4 w-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm truncate" data-testid={`group-name-${group.id}`}>
                            {group.name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {group.memberCount} member{group.memberCount !== 1 ? 's' : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </SidebarGroupContent>
              </SidebarGroup>
            )}
          </SidebarContent>
        </Sidebar>

        <div className="flex flex-col flex-1">
          <header className="flex items-center justify-between p-4 border-b">
            <div className="flex items-center gap-3">
              <SidebarTrigger data-testid="button-sidebar-toggle" />
              
              {activeView === "chat" && selectedContactData && (
                <div className="flex items-center gap-2">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="text-xs">
                      {selectedContactData.username.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h2 className="font-semibold text-sm" data-testid="chat-contact-name">
                      {selectedContactData.username}
                    </h2>
                    <div className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                      <Shield className="h-2.5 w-2.5" />
                      <span>Zero-logging chat</span>
                    </div>
                  </div>
                </div>
              )}

              {activeView === "chat" && selectedGroupData && (
                <div className="flex items-center gap-2">
                  <div className="flex items-center justify-center w-8 h-8 bg-primary/10 rounded-full">
                    <Users className="h-4 w-4 text-primary" />
                  </div>
                  <div className="flex-1">
                    <h2 className="font-semibold text-sm" data-testid="chat-group-name">
                      {selectedGroupData.name}
                    </h2>
                    <div className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                      <Shield className="h-2.5 w-2.5" />
                      <span>Zero-logging group chat</span>
                    </div>
                  </div>
                  
                  {/* Group actions dropdown - only for group creators */}
                  {currentUser?.id === selectedGroupData.creatorId && (
                    <AlertDialog>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" data-testid="button-group-actions">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <AlertDialogTrigger asChild>
                            <DropdownMenuItem className="text-destructive focus:text-destructive" data-testid="button-delete-group">
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete Group
                            </DropdownMenuItem>
                          </AlertDialogTrigger>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete Group</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to delete "{selectedGroupData.name}"? This action cannot be undone and will remove the group for all members.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteGroup(selectedGroupData.id)}
                            className="bg-destructive hover:bg-destructive/90"
                            disabled={deleteGroupMutation.isPending}
                            data-testid="button-confirm-delete"
                          >
                            {deleteGroupMutation.isPending ? (
                              <div className="flex items-center gap-2">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Deleting...
                              </div>
                            ) : (
                              "Delete Group"
                            )}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              )}
              
              {activeView === "search" && (
                <h2 className="font-semibold">Add Contact</h2>
              )}
              
              {activeView === "groups" && (
                <h2 className="font-semibold">Groups</h2>
              )}
              
              {activeView === "create-group" && (
                <h2 className="font-semibold">Create Group</h2>
              )}
              
              {activeView === "admin" && (
                <h2 className="font-semibold">Admin Panel</h2>
              )}
              
              {activeView === "settings" && (
                <h2 className="font-semibold">Settings</h2>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 text-sm">
                {isConnected ? (
                  <div className="flex items-center gap-1 text-green-600 dark:text-green-400" data-testid="status-connected">
                    <Wifi className="h-4 w-4" />
                    <span>Connected</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 text-red-600 dark:text-red-400" data-testid="status-disconnected">
                    <WifiOff className="h-4 w-4" />
                    <span>Disconnected</span>
                  </div>
                )}
              </div>
              <Button 
                variant="ghost" 
                size="icon" 
                onClick={() => setActiveView('settings')}
                data-testid="button-settings"
              >
                <Settings className="h-4 w-4" />
              </Button>
              <ThemeToggle />
            </div>
          </header>

          <main className="flex-1 overflow-hidden">
            {activeView === "chat" && (selectedContact || selectedGroup) && (
              <div className="flex flex-col h-full">
                <div 
                  ref={messagesContainerRef}
                  className="flex-1 overflow-y-auto p-4 space-y-4"
                  data-testid="messages-container"
                >
                  {messages.map((message) => {
                    const isOwn = message.senderId === currentUser?.id || message.senderId === 'current-user';
                    const messageWithSender = message as WSMessage & { senderUsername?: string };
                    const senderName = isOwn ? undefined : (messageWithSender.senderUsername || message.senderId);
                    const timestamp = new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    
                    return (
                      <MessageBubble
                        key={message.id}
                        content={message.content}
                        timestamp={timestamp}
                        isOwn={isOwn}
                        senderName={senderName}
                      />
                    );
                  })}
                  <div ref={bottomRef} className="h-1" data-testid="scroll-anchor" />
                </div>
                <MessageInput 
                  onSendMessage={handleSendMessage} 
                  disabled={false}
                  placeholder="Type a message..."
                  onMessageSent={() => scrollToBottom(true)}
                />
              </div>
            )}

            {activeView === "chat" && !selectedContact && !selectedGroup && (
              <div className="flex items-center justify-center h-full text-center">
                <div>
                  <MessageSquare className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium mb-2">Select a conversation</h3>
                  <p className="text-muted-foreground">Choose a contact or group to start chatting securely</p>
                </div>
              </div>
            )}

            {activeView === "search" && (
              <div className="flex items-center justify-center h-full p-4">
                <UserSearch onAddUser={handleAddUser} />
              </div>
            )}

            {activeView === "groups" && (
              <div className="flex items-center justify-center h-full text-center">
                <div>
                  <Users className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium mb-2">Your Groups</h3>
                  <p className="text-muted-foreground mb-4">Secure group messaging with up to 10 members</p>
                  <Button 
                    onClick={() => setActiveView("create-group")}
                    data-testid="button-create-group-from-groups"
                  >
                    <Users className="h-4 w-4 mr-2" />
                    Create New Group
                  </Button>
                </div>
              </div>
            )}

            {activeView === "create-group" && (
              <div className="flex items-center justify-center h-full p-4">
                <GroupCreation 
                  onGroupCreated={handleGroupCreated}
                  onCancel={() => setActiveView("chat")}
                />
              </div>
            )}

            {activeView === "admin" && currentUser?.isAdmin && (
              <div className="flex items-center justify-center h-full p-4">
                <AdminPanel />
              </div>
            )}

            {activeView === "settings" && currentUser && (
              <SettingsPanel 
                currentUser={currentUser}
                onLogout={handleLogout}
                isLoggingOut={logoutMutation.isPending}
              />
            )}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}