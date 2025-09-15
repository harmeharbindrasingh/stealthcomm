import { type WSMessage, type Message } from "@shared/schema";
// Simplified: No separate imports needed for plain text messages

export interface WebSocketCallbacks {
  onMessage: (message: Message & { senderUsername: string }) => void;
  onTyping: (senderId: string, senderUsername: string, isTyping: boolean) => void;
  onUserStatus: (userId: string, username: string, status: 'online' | 'offline') => void;
  onDelivered: (messageId: string) => void;
  onUndelivered: (messageId: string, reason: string) => void;
  onError: (error: string) => void;
  onConnected: () => void;
  onDisconnected: () => void;
}

class WebSocketService {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectInterval = 1000;
  private callbacks: Partial<WebSocketCallbacks> = {};
  private sessionToken: string | null = null;
  private isConnecting = false;
  private currentUserId: string | null = null;

  constructor() {
    // Auto-reconnect on page visibility change
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.sessionToken && !this.isConnected()) {
        this.connect(this.sessionToken);
      }
    });

    // Simplified: No encryption callbacks needed
  }

  setCallbacks(callbacks: Partial<WebSocketCallbacks>) {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  connect(sessionToken: string): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.isConnecting) {
        resolve(false);
        return;
      }

      this.sessionToken = sessionToken;
      this.isConnecting = true;

      try {
        // Close existing connection
        if (this.ws) {
          this.ws.close();
        }

        // Create WebSocket connection
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          console.log('WebSocket connected');
          this.isConnecting = false;
          this.reconnectAttempts = 0;
          
          // Authenticate immediately after connection
          this.send({
            type: 'authenticate',
            sessionToken: sessionToken
          });
        };

        this.ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data);
            this.handleMessage(message);
            
            if (message.type === 'auth_success') {
              // Store current user ID for encryption
              this.currentUserId = message.user?.id;
              this.callbacks.onConnected?.();
              resolve(true);
            } else if (message.type === 'auth_error') {
              this.callbacks.onError?.('Authentication failed');
              resolve(false);
            }
          } catch (error) {
            console.error('WebSocket message parse error:', error);
            this.callbacks.onError?.('Invalid message received');
          }
        };

        this.ws.onclose = () => {
          console.log('WebSocket disconnected');
          this.isConnecting = false;
          this.callbacks.onDisconnected?.();
          
          // Auto-reconnect if we have a session token
          if (this.sessionToken && this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            setTimeout(() => {
              if (this.sessionToken) {
                this.connect(this.sessionToken);
              }
            }, this.reconnectInterval * Math.pow(2, this.reconnectAttempts));
          }
        };

        this.ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          this.isConnecting = false;
          this.callbacks.onError?.('Connection error');
          resolve(false);
        };

        // Timeout for connection
        setTimeout(() => {
          if (this.isConnecting) {
            this.isConnecting = false;
            resolve(false);
          }
        }, 5000);

      } catch (error) {
        console.error('WebSocket creation error:', error);
        this.isConnecting = false;
        this.callbacks.onError?.('Failed to create connection');
        resolve(false);
      }
    });
  }

  private async handleMessage(message: any) {
    switch (message.type) {
      case 'auth_success':
        console.log('WebSocket authenticated');
        break;
        
      case 'new_message':
        await this.handleIncomingMessage(message.data);
        break;
        
      case 'user_typing':
        this.callbacks.onTyping?.(message.senderId, message.senderUsername, message.isTyping);
        break;
        
      case 'user_status_update':
        this.callbacks.onUserStatus?.(message.userId, message.username, message.status);
        break;
        
      case 'message_delivered':
        this.callbacks.onDelivered?.(message.messageId);
        break;
        
      case 'message_undelivered':
        this.callbacks.onUndelivered?.(message.messageId, message.reason);
        break;
        
      // Simplified: No key exchange needed
        
        
      case 'error':
        this.callbacks.onError?.(message.message);
        break;
        
      default:
        console.warn('Unknown WebSocket message type:', message.type);
    }
  }

  private async handleIncomingMessage(messageData: Message & { senderUsername: string }) {
    try {
      // Simplified: Plain text messages (zero-logging architecture)
      // Simplified: Minimal logging (zero-logging architecture)
      this.callbacks.onMessage?.(messageData);
    } catch (error) {
      console.error('Error handling incoming message:', error);
      this.callbacks.onError?.('Failed to process incoming message');
    }
  }

  async sendMessage(recipientId: string, content: string): Promise<string> {
    const messageId = crypto.randomUUID();
    
    try {
      if (!this.currentUserId) {
        this.callbacks.onError?.('Not authenticated');
        return messageId;
      }

      // Send the message immediately (plain text, zero-logging)
      return await this.sendMessageNow(messageId, recipientId, content);
    } catch (error) {
      console.error('Failed to send message:', error);
      this.callbacks.onError?.('Failed to send message');
      return messageId;
    }
  }

  private async sendMessageNow(messageId: string, recipientId: string, content: string): Promise<string> {
    if (!this.currentUserId) {
      throw new Error('Not authenticated');
    }

    const messageData = {
      id: messageId,
      content,
      senderId: '', // Will be set by server
      recipientId,
      timestamp: Date.now(),
      // Simplified: No encryption fields needed
    };

    this.send({
      type: 'message',
      data: messageData
    });

    // Simplified: Minimal logging (zero-logging architecture)
    return messageId;
  }

  // Simplified: No message queuing needed without encryption complexity

  sendTyping(recipientId: string, isTyping: boolean) {
    this.send({
      type: 'typing',
      recipientId,
      isTyping
    });
  }

  setUserStatus(status: 'online' | 'offline') {
    this.send({
      type: 'user_status',
      status
    });
  }

  private send(message: WSMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.warn('WebSocket not connected, message not sent:', message);
      this.callbacks.onError?.('Not connected');
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  // Simplified: No encryption methods needed

  disconnect() {
    this.sessionToken = null;
    this.currentUserId = null;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

// Singleton instance
export const websocketService = new WebSocketService();