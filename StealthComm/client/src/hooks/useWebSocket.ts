import { useEffect, useState, useCallback, useRef } from 'react';
import { websocketService, type WebSocketCallbacks } from '@/lib/websocket';
import { authService } from '@/lib/auth';
import { messagePersistenceService } from '@/lib/messagePersistence';
import { notificationService } from '@/lib/notificationService';
import { type Message } from '@shared/schema';

interface WebSocketState {
  isConnected: boolean;
  messages: Map<string, Message[]>; // recipientId -> messages
  typingUsers: Set<string>;
  onlineUsers: Set<string>;
  connectionError: string | null;
  unreadCounts: Map<string, number>; // recipientId -> unread count
  activeConversation: string | null; // currently selected conversation
}

export function useWebSocket(currentUserId?: string) {
  const [state, setState] = useState<WebSocketState>({
    isConnected: false,
    messages: new Map(),
    typingUsers: new Set(),
    onlineUsers: new Set(),
    connectionError: null,
    unreadCounts: new Map(),
    activeConversation: null,
  });

  // Simplified: No encryption initialization needed

  const typingTimeouts = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const updateState = useCallback((updates: Partial<WebSocketState>) => {
    setState(prev => ({ ...prev, ...updates }));
  }, []);

  const addMessage = useCallback(async (recipientId: string, message: Message & { senderUsername: string }) => {
    // Save message to localStorage (zero-logging: client-side only)
    if (currentUserId) {
      await messagePersistenceService.saveMessage(message, currentUserId);
    }

    setState(prev => {
      // Compute the correct peer ID for message storage
      // For incoming messages: peerId = senderId (the person who sent it)
      // For outgoing messages: peerId = recipientId (the person we sent it to)
      const peerId = currentUserId && message.senderId === currentUserId ? message.recipientId : message.senderId;
      
      const newMessages = new Map(prev.messages);
      const existing = newMessages.get(peerId) || [];
      newMessages.set(peerId, [...existing, message]);
      
      // Update unread count if this is an incoming message and conversation is not active
      const newUnreadCounts = new Map(prev.unreadCounts);
      const isIncomingMessage = currentUserId && message.senderId !== currentUserId;
      const isActiveConversation = prev.activeConversation === peerId;
      
      if (isIncomingMessage && !isActiveConversation) {
        const currentCount = newUnreadCounts.get(peerId) || 0;
        newUnreadCounts.set(peerId, currentCount + 1);
        
        // Show notification for incoming message
        if (document.visibilityState === 'hidden' || !isActiveConversation) {
          notificationService.showMessageNotification(
            message.senderUsername,
            message.content,
            message.senderId
          );
          notificationService.playNotificationSound();
        }
      }
      
      return { ...prev, messages: newMessages, unreadCounts: newUnreadCounts };
    });
  }, [currentUserId]);

  const setTyping = useCallback((senderId: string, isTyping: boolean) => {
    setState(prev => {
      const newTypingUsers = new Set(prev.typingUsers);
      if (isTyping) {
        newTypingUsers.add(senderId);
        
        // Clear existing timeout
        const existingTimeout = typingTimeouts.current.get(senderId);
        if (existingTimeout) {
          clearTimeout(existingTimeout);
        }
        
        // Set new timeout to clear typing status after 3 seconds
        const timeout = setTimeout(() => {
          setState(prev => {
            const updatedTypingUsers = new Set(prev.typingUsers);
            updatedTypingUsers.delete(senderId);
            return { ...prev, typingUsers: updatedTypingUsers };
          });
          typingTimeouts.current.delete(senderId);
        }, 3000);
        
        typingTimeouts.current.set(senderId, timeout);
      } else {
        newTypingUsers.delete(senderId);
        const timeout = typingTimeouts.current.get(senderId);
        if (timeout) {
          clearTimeout(timeout);
          typingTimeouts.current.delete(senderId);
        }
      }
      return { ...prev, typingUsers: newTypingUsers };
    });
  }, []);

  const setUserStatus = useCallback((userId: string, status: 'online' | 'offline') => {
    setState(prev => {
      const newOnlineUsers = new Set(prev.onlineUsers);
      if (status === 'online') {
        newOnlineUsers.add(userId);
      } else {
        newOnlineUsers.delete(userId);
      }
      return { ...prev, onlineUsers: newOnlineUsers };
    });
  }, []);

  // Initialize WebSocket connection
  useEffect(() => {
    const token = authService.getToken();
    if (!token) return;

    const callbacks: WebSocketCallbacks = {
      onMessage: (message) => {
        addMessage(message.senderId, message);
      },
      
      onTyping: (senderId, senderUsername, isTyping) => {
        setTyping(senderId, isTyping);
      },
      
      onUserStatus: (userId, username, status) => {
        setUserStatus(userId, status);
      },
      
      onDelivered: (messageId) => {
        // Simplified: Minimal logging (zero-logging architecture)
      },
      
      onUndelivered: (messageId, reason) => {
        // Simplified: Minimal logging (zero-logging architecture)
      },
      
      onError: (error) => {
        updateState({ connectionError: error });
        console.error('WebSocket error:', error);
      },
      
      onConnected: () => {
        updateState({ isConnected: true, connectionError: null });
        websocketService.setUserStatus('online');
      },
      
      onDisconnected: () => {
        updateState({ isConnected: false });
      },

      // Simplified: No encryption callbacks needed
    };

    websocketService.setCallbacks(callbacks);
    websocketService.connect(token);

    return () => {
      websocketService.disconnect();
    };
  }, [addMessage, setTyping, setUserStatus, updateState]);

  // Send message function (simplified for plain text)
  const sendMessage = useCallback(async (recipientId: string, content: string) => {
    if (!state.isConnected) {
      console.error('Cannot send message: WebSocket not connected');
      return null;
    }
    
    const messageId = await websocketService.sendMessage(recipientId, content);
    
    if (messageId) {
      // Immediately add the outgoing message to the local state for instant UX
      const outgoingMessage = {
        id: messageId,
        content,
        senderId: currentUserId || 'unknown',
        recipientId,
        timestamp: Date.now(),
        encrypted: false, // Zero-logging: no encryption
        senderUsername: 'You'
      };
      
      addMessage(recipientId, outgoingMessage);
    }
    
    return messageId;
  }, [state.isConnected, addMessage]);

  // Send typing indicator
  const sendTyping = useCallback((recipientId: string, isTyping: boolean) => {
    if (state.isConnected) {
      websocketService.sendTyping(recipientId, isTyping);
    }
  }, [state.isConnected]);

  // Get messages for a specific conversation
  const getMessages = useCallback((recipientId: string): Message[] => {
    return state.messages.get(recipientId) || [];
  }, [state.messages]);

  // Check if user is typing
  const isUserTyping = useCallback((userId: string): boolean => {
    return state.typingUsers.has(userId);
  }, [state.typingUsers]);

  // Check if user is online
  const isUserOnline = useCallback((userId: string): boolean => {
    return state.onlineUsers.has(userId);
  }, [state.onlineUsers]);

  // Get unread count for a user
  const getUnreadCount = useCallback((userId: string): number => {
    return state.unreadCounts.get(userId) || 0;
  }, [state.unreadCounts]);

  // Mark conversation as read
  const markAsRead = useCallback((userId: string) => {
    setState(prev => {
      const newUnreadCounts = new Map(prev.unreadCounts);
      newUnreadCounts.set(userId, 0);
      return { ...prev, unreadCounts: newUnreadCounts, activeConversation: userId };
    });
  }, []);

  // Clear connection error
  const clearError = useCallback(() => {
    updateState({ connectionError: null });
  }, [updateState]);

  // Simplified helper methods (no encryption)
  const isEncryptionReady = useCallback((userId: string): boolean => {
    return true; // Always ready since no encryption complexity
  }, []);

  const getKeyExchangeStatus = useCallback((userId: string) => {
    return { status: 'completed' }; // Always completed since no encryption
  }, []);

  const isKeyExchangeInProgress = useCallback((userId: string): boolean => {
    return false; // Never in progress since no encryption
  }, []);

  const initiateEncryption = useCallback(async (userId: string): Promise<boolean> => {
    return true; // Always successful since no encryption needed
  }, []);

  const refreshEncryption = useCallback(async (userId: string): Promise<boolean> => {
    return true; // Always successful since no encryption needed
  }, []);

  // Load persisted messages from localStorage (zero-logging: client-side only)
  const loadPersistedMessages = useCallback(async () => {
    if (!currentUserId) return;
    
    try {
      const conversationMap = await messagePersistenceService.loadAllConversations(currentUserId);
      
      setState(prev => {
        const newMessages = new Map<string, Message[]>();
        
        // Convert persisted messages to the correct format
        for (const [peerId, messages] of Array.from(conversationMap.entries())) {
          // Convert to Message format (preserving senderUsername for display)
          const convertedMessages = messages.map((msg: any) => ({
            id: msg.id,
            content: msg.content,
            senderId: msg.senderId,
            recipientId: msg.recipientId,
            timestamp: msg.timestamp,
            encrypted: false, // Zero-logging: no encryption
            senderUsername: msg.senderUsername || 'Unknown User' // Preserve username for display
          }));
          newMessages.set(peerId, convertedMessages);
        }
        
        return { ...prev, messages: newMessages };
      });
    } catch (error) {
      console.error('Failed to load persisted messages:', error);
    }
  }, [currentUserId]);

  // Simplified: No conversation history loading (zero-logging)
  const loadConversationHistory = useCallback(async (peerId: string) => {
    console.log(`Simplified: No conversation history loaded for ${peerId} (zero-logging)`);
  }, []);

  // Simplified: No persisted messages to clear (zero-logging)
  const clearPersistedMessages = useCallback(async () => {
    console.log('Simplified: No persisted messages to clear (zero-logging)');
  }, []);

  return {
    isConnected: state.isConnected,
    connectionError: state.connectionError,
    sendMessage,
    sendTyping,
    getMessages,
    isUserTyping,
    isUserOnline,
    isEncryptionReady,
    getKeyExchangeStatus,
    isKeyExchangeInProgress,
    initiateEncryption,
    refreshEncryption,
    clearError,
    getUnreadCount,
    markAsRead,
    loadPersistedMessages,
    loadConversationHistory,
    clearPersistedMessages,
  };
}