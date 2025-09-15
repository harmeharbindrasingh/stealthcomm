/**
 * Message Persistence Service (Zero-logging)
 * 
 * Handles storage and retrieval of messages in localStorage only.
 * No database storage - messages are only relayed via WebSocket.
 * Part of zero-logging architecture.
 */

// Simplified: No encryption services needed
import type { Message } from '@shared/schema';
import { authService } from './auth';

interface PersistedMessage {
  content: string; // Plain text content (zero-logging)
  senderId: string;
  recipientId: string;
  timestamp: number;
  id: string;
  senderUsername: string; // Store username for faster retrieval
}

interface ConversationStorage {
  messages: PersistedMessage[];
  lastUpdated: number;
  version: string; // For future migration compatibility
}

class MessagePersistenceService {
  private readonly storagePrefix = 'app_data_';
  private readonly metaStorageKey = 'app_idx_data';
  private readonly currentVersion = '1.0.0';

  /**
   * Get conversation ID for consistent storage keys (obfuscated)
   */
  private getConversationId(userId1: string, userId2: string): string {
    // Create obfuscated conversation ID to make it harder to discover
    const users = [userId1, userId2].sort();
    return `${users[0]}_${users[1]}`;
  }

  /**
   * Get storage key for a conversation (obfuscated to make harder to find)
   */
  private getStorageKey(conversationId: string): string {
    // Use non-obvious storage key to make messages harder to discover
    const obfuscated = btoa(conversationId).replace(/[=+/]/g, '').slice(0, 12);
    return `app_data_${obfuscated}`;
  }

  /**
   * Save a message to localStorage (zero-logging: no database storage)
   */
  async saveMessage(message: Message & { senderUsername?: string }, currentUserId: string): Promise<boolean> {
    try {
      // Validate input parameters
      if (!message || !currentUserId) {
        console.error('Invalid parameters for saveMessage');
        return false;
      }

      // Determine the conversation participants  
      const peerId = message.senderId === currentUserId ? message.recipientId : message.senderId;
      const conversationId = this.getConversationId(currentUserId, peerId);
      
      // Note: Zero-logging architecture - messages stored locally only, never in database
      // Simplified: Minimal logging (zero-logging architecture)

      // Create persisted message structure (zero-logging)
      const persistedMessage: PersistedMessage = {
        content: message.content,
        senderId: message.senderId,
        recipientId: message.recipientId,
        timestamp: message.timestamp,
        id: message.id,
        senderUsername: message.senderUsername || 'Unknown User'
      };

      // Validate the persisted message before saving
      if (!this.validatePersistedMessage(persistedMessage)) {
        console.error('Persisted message failed validation');
        return false;
      }

      // Load existing conversation or create new one
      const storageKey = this.getStorageKey(conversationId);
      const existingData = this.loadConversationFromStorage(storageKey);
      
      // Check for duplicate message IDs
      const existingMessages = existingData?.messages || [];
      const isDuplicate = existingMessages.some(msg => msg.id === message.id);
      
      if (isDuplicate) {
        // Simplified: Minimal logging (zero-logging architecture)
        return true;
      }
      
      const conversationStorage: ConversationStorage = {
        messages: [...existingMessages, persistedMessage],
        lastUpdated: Date.now(),
        version: this.currentVersion
      };

      // Check storage quota before saving
      const storageData = JSON.stringify(conversationStorage);
      if (this.isStorageQuotaExceeded(storageData)) {
        console.warn('Storage quota would be exceeded, attempting cleanup');
        await this.performEmergencyCleanup(conversationId);
        
        // Try again after cleanup
        const cleanedData = this.loadConversationFromStorage(storageKey);
        conversationStorage.messages = [...(cleanedData?.messages || []), persistedMessage];
      }

      // Store in localStorage
      localStorage.setItem(storageKey, JSON.stringify(conversationStorage));
      
      // Update metadata
      this.updateMetadata(conversationId);
      
      // Simplified: Minimal logging (zero-logging architecture)
      return true;
    } catch (error) {
      console.error('Failed to save message to localStorage:', error);
      
      // Handle quota exceeded error
      if ((error as any)?.name === 'QuotaExceededError' || (error as any)?.message?.includes('quota')) {
        console.warn('Storage quota exceeded, performing emergency cleanup');
        try {
          await this.cleanupStorage();
        } catch (cleanupError: any) {
          console.error('Emergency cleanup failed:', cleanupError);
        }
      }
      
      return false;
    }
  }

  /**
   * Check if storing the data would exceed storage quota
   */
  private isStorageQuotaExceeded(data: string): boolean {
    try {
      // Estimate current storage usage
      let currentSize = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(this.storagePrefix)) {
          currentSize += localStorage.getItem(key)?.length || 0;
        }
      }
      
      // Check if adding this data would exceed a reasonable limit (5MB)
      const newSize = currentSize + data.length;
      return newSize > 5 * 1024 * 1024; // 5MB limit
    } catch {
      return false;
    }
  }

  /**
   * Perform emergency cleanup when storage is full
   */
  private async performEmergencyCleanup(currentConversationId: string): Promise<void> {
    try {
      const metadata = this.getMetadata();
      
      // Sort conversations by last updated time, keeping the current one
      const sortedConversations = metadata.conversations
        .filter(id => id !== currentConversationId)
        .map(id => ({
          id,
          lastUpdated: this.getConversationLastUpdated(id)
        }))
        .sort((a, b) => a.lastUpdated - b.lastUpdated);
      
      // Remove oldest 25% of conversations
      const toRemove = Math.ceil(sortedConversations.length * 0.25);
      
      for (let i = 0; i < toRemove && i < sortedConversations.length; i++) {
        const conversationId = sortedConversations[i].id;
        const storageKey = this.getStorageKey(conversationId);
        localStorage.removeItem(storageKey);
        this.removeFromMetadata(conversationId);
      }
      
      // Simplified: Minimal logging (zero-logging architecture)
    } catch (error) {
      console.error('Emergency cleanup failed:', error);
    }
  }

  /**
   * Get last updated time for a conversation
   */
  private getConversationLastUpdated(conversationId: string): number {
    try {
      const storageKey = this.getStorageKey(conversationId);
      const data = localStorage.getItem(storageKey);
      if (data) {
        const parsed = JSON.parse(data);
        return parsed.lastUpdated || 0;
      }
    } catch {
      // Ignore errors
    }
    return 0;
  }

  /**
   * Load messages for a conversation (zero-logging: from localStorage only)
   */
  async loadMessages(currentUserId: string, peerId: string): Promise<(Message & { senderUsername: string })[]> {
    try {
      const conversationId = this.getConversationId(currentUserId, peerId);
      const storageKey = this.getStorageKey(conversationId);
      
      const conversationData = this.loadConversationFromStorage(storageKey);
      if (!conversationData || !conversationData.messages.length) {
        return [];
      }

      // Simplified: Minimal logging (zero-logging architecture)

      const loadedMessages: (Message & { senderUsername: string })[] = [];
      const corruptedMessageIds: string[] = [];

      for (const persistedMessage of conversationData.messages) {
        try {
          // Validate basic message structure
          if (!persistedMessage.content || !persistedMessage.senderId || !persistedMessage.id) {
            console.warn(`Invalid message structure for ${persistedMessage.id || 'unknown'}, skipping`);
            corruptedMessageIds.push(persistedMessage.id || 'unknown');
            continue;
          }

          // Reconstruct the message object (plain text, no decryption needed)
          const message: Message & { senderUsername: string } = {
            id: persistedMessage.id,
            content: persistedMessage.content, // Already plain text
            senderId: persistedMessage.senderId,
            recipientId: persistedMessage.recipientId,
            timestamp: persistedMessage.timestamp,
            encrypted: false, // Required by schema
            senderUsername: persistedMessage.senderId === currentUserId ? 'You' : (persistedMessage.senderUsername || 'Unknown User')
          };

          loadedMessages.push(message);
        } catch (error: any) {
          console.error(`Failed to load message ${persistedMessage.id}:`, error);
          corruptedMessageIds.push(persistedMessage.id);
        }
      }

      // Clean up corrupted messages from storage
      if (corruptedMessageIds.length > 0) {
        await this.removeCorruptedMessages(storageKey, corruptedMessageIds);
        // Simplified: Minimal logging (zero-logging architecture)
      }

      // Simplified: Minimal logging (zero-logging architecture)
      return loadedMessages.sort((a, b) => a.timestamp - b.timestamp);
    } catch (error: any) {
      console.error('Failed to load messages from localStorage:', error);
      
      // If there's a critical error, try to clean up the conversation
      try {
        const conversationId = this.getConversationId(currentUserId, peerId);
        const storageKey = this.getStorageKey(conversationId);
        const data = localStorage.getItem(storageKey);
        
        if (data && this.isStorageCorrupted(data)) {
          console.warn(`Storage for ${conversationId} appears corrupted, clearing`);
          localStorage.removeItem(storageKey);
          this.removeFromMetadata(conversationId);
        }
      } catch (cleanupError: any) {
        console.error('Failed to clean up corrupted storage:', cleanupError);
      }
      
      return [];
    }
  }

  /**
   * Load all persisted conversations for a user
   */
  async loadAllConversations(currentUserId: string): Promise<Map<string, (Message & { senderUsername: string })[]>> {
    const conversationMap = new Map<string, (Message & { senderUsername: string })[]>();
    
    try {
      const metadata = this.getMetadata();
      
      for (const conversationId of metadata.conversations) {
        // Extract peer ID from conversation ID
        const [userId1, userId2] = conversationId.split('_');
        const peerId = userId1 === currentUserId ? userId2 : userId1;
        
        if (peerId && peerId !== currentUserId) {
          const messages = await this.loadMessages(currentUserId, peerId);
          if (messages.length > 0) {
            conversationMap.set(peerId, messages);
          }
        }
      }
      
      // Simplified: Minimal logging (zero-logging architecture)
    } catch (error) {
      console.error('Failed to load all conversations:', error);
    }
    
    return conversationMap;
  }

  /**
   * Delete all messages for a conversation
   */
  async deleteConversation(currentUserId: string, peerId: string): Promise<boolean> {
    try {
      const conversationId = this.getConversationId(currentUserId, peerId);
      const storageKey = this.getStorageKey(conversationId);
      
      localStorage.removeItem(storageKey);
      this.removeFromMetadata(conversationId);
      
      // Simplified: Minimal logging (zero-logging architecture)
      return true;
    } catch (error) {
      console.error('Failed to delete conversation:', error);
      return false;
    }
  }

  /**
   * Clear all persisted messages (e.g., on logout)
   */
  async clearAllMessages(): Promise<void> {
    try {
      const metadata = this.getMetadata();
      
      // Remove all conversation data
      for (const conversationId of metadata.conversations) {
        const storageKey = this.getStorageKey(conversationId);
        localStorage.removeItem(storageKey);
      }
      
      // Clear metadata
      localStorage.removeItem(this.metaStorageKey);
      
      console.log('Cleared all persisted messages');
    } catch (error) {
      console.error('Failed to clear messages:', error);
    }
  }

  /**
   * Get storage statistics
   */
  getStorageStats(): { conversations: number; totalMessages: number; storageSize: number } {
    const metadata = this.getMetadata();
    let totalMessages = 0;
    let storageSize = 0;

    for (const conversationId of metadata.conversations) {
      const storageKey = this.getStorageKey(conversationId);
      const data = localStorage.getItem(storageKey);
      if (data) {
        storageSize += data.length;
        try {
          const parsed: ConversationStorage = JSON.parse(data);
          totalMessages += parsed.messages.length;
        } catch {
          // Skip corrupted data
        }
      }
    }

    return {
      conversations: metadata.conversations.length,
      totalMessages,
      storageSize
    };
  }

  /**
   * Cleanup corrupted or invalid data
   */
  async cleanupStorage(): Promise<{ removed: number; errors: number }> {
    let removed = 0;
    let errors = 0;
    
    try {
      const metadata = this.getMetadata();
      const validConversations: string[] = [];
      
      for (const conversationId of metadata.conversations) {
        const storageKey = this.getStorageKey(conversationId);
        const data = localStorage.getItem(storageKey);
        
        if (!data) {
          removed++;
          continue;
        }
        
        try {
          const parsed: ConversationStorage = JSON.parse(data);
          
          // Validate structure
          if (!parsed.messages || !Array.isArray(parsed.messages) || !parsed.version) {
            localStorage.removeItem(storageKey);
            removed++;
            continue;
          }
          
          // Validate messages (simplified for plain text)
          const validMessages = parsed.messages.filter(msg => {
            return msg.content && msg.senderId && msg.recipientId && msg.timestamp && msg.id;
          });
          
          if (validMessages.length !== parsed.messages.length) {
            // Save cleaned version
            parsed.messages = validMessages;
            localStorage.setItem(storageKey, JSON.stringify(parsed));
          }
          
          if (validMessages.length > 0) {
            validConversations.push(conversationId);
          } else {
            localStorage.removeItem(storageKey);
            removed++;
          }
        } catch {
          localStorage.removeItem(storageKey);
          removed++;
          errors++;
        }
      }
      
      // Update metadata with valid conversations
      const newMetadata = {
        conversations: validConversations,
        lastCleanup: Date.now(),
        version: this.currentVersion
      };
      localStorage.setItem(this.metaStorageKey, JSON.stringify(newMetadata));
      
      console.log(`Storage cleanup completed: ${removed} removed, ${errors} errors`);
    } catch (error) {
      console.error('Storage cleanup failed:', error);
      errors++;
    }
    
    return { removed, errors };
  }

  /**
   * Load conversation data from storage (internal helper)
   */
  private loadConversationFromStorage(storageKey: string): ConversationStorage | null {
    try {
      const data = localStorage.getItem(storageKey);
      if (!data) return null;
      
      // Check for obviously corrupted data
      if (this.isStorageCorrupted(data)) {
        console.warn(`Corrupted storage data detected for ${storageKey}, removing`);
        localStorage.removeItem(storageKey);
        return null;
      }
      
      const parsed = JSON.parse(data);
      
      // Validate structure
      if (!parsed.messages || !Array.isArray(parsed.messages)) {
        console.warn(`Invalid conversation data structure for ${storageKey}`);
        localStorage.removeItem(storageKey);
        return null;
      }
      
      // Validate version compatibility
      if (parsed.version && this.isVersionIncompatible(parsed.version)) {
        console.warn(`Incompatible version ${parsed.version} for ${storageKey}, removing`);
        localStorage.removeItem(storageKey);
        return null;
      }
      
      return parsed as ConversationStorage;
    } catch (error) {
      console.error(`Failed to load conversation data for ${storageKey}:`, error);
      
      // Remove corrupted data
      try {
        localStorage.removeItem(storageKey);
      } catch (removeError) {
        console.error('Failed to remove corrupted storage:', removeError);
      }
      
      return null;
    }
  }

  /**
   * Validate a persisted message structure (simplified for plain text)
   */
  private validatePersistedMessage(message: any): message is PersistedMessage {
    return (
      message &&
      typeof message.content === 'string' &&
      typeof message.senderId === 'string' &&
      typeof message.recipientId === 'string' &&
      typeof message.timestamp === 'number' &&
      typeof message.id === 'string' &&
      message.content.length > 0 &&
      message.timestamp > 0
    );
  }

  /**
   * Check if storage data appears corrupted
   */
  private isStorageCorrupted(data: string): boolean {
    try {
      // Check for common corruption patterns
      if (data.length === 0 || data === 'null' || data === 'undefined') {
        return true;
      }
      
      // Try to parse as JSON
      const parsed = JSON.parse(data);
      
      // Check for completely invalid structure
      if (typeof parsed !== 'object' || parsed === null) {
        return true;
      }
      
      return false;
    } catch {
      return true;
    }
  }

  /**
   * Check if a version is incompatible with current implementation
   */
  private isVersionIncompatible(version: string): boolean {
    // For now, we only support the current version
    // In the future, we could implement version migration logic
    return version !== this.currentVersion;
  }

  /**
   * Remove corrupted messages from storage
   */
  private async removeCorruptedMessages(storageKey: string, corruptedIds: string[]): Promise<void> {
    try {
      const data = localStorage.getItem(storageKey);
      if (!data) return;
      
      const parsed: ConversationStorage = JSON.parse(data);
      
      // Filter out corrupted messages
      const cleanMessages = parsed.messages.filter(msg => !corruptedIds.includes(msg.id));
      
      if (cleanMessages.length === 0) {
        // If no valid messages remain, remove the entire conversation
        localStorage.removeItem(storageKey);
        const conversationId = storageKey.replace(this.storagePrefix, '');
        this.removeFromMetadata(conversationId);
      } else {
        // Update with clean messages
        parsed.messages = cleanMessages;
        parsed.lastUpdated = Date.now();
        localStorage.setItem(storageKey, JSON.stringify(parsed));
      }
    } catch (error) {
      console.error('Failed to remove corrupted messages:', error);
      // If we can't clean up, remove the entire conversation to prevent further issues
      localStorage.removeItem(storageKey);
    }
  }

  /**
   * Update metadata to track conversations
   */
  private updateMetadata(conversationId: string): void {
    try {
      const metadata = this.getMetadata();
      
      if (!metadata.conversations.includes(conversationId)) {
        metadata.conversations.push(conversationId);
        metadata.lastUpdated = Date.now();
        localStorage.setItem(this.metaStorageKey, JSON.stringify(metadata));
      }
    } catch (error) {
      console.error('Failed to update metadata:', error);
    }
  }

  /**
   * Remove conversation from metadata
   */
  private removeFromMetadata(conversationId: string): void {
    try {
      const metadata = this.getMetadata();
      metadata.conversations = metadata.conversations.filter(id => id !== conversationId);
      metadata.lastUpdated = Date.now();
      localStorage.setItem(this.metaStorageKey, JSON.stringify(metadata));
    } catch (error) {
      console.error('Failed to remove from metadata:', error);
    }
  }

  /**
   * Get or create metadata
   */
  private getMetadata(): { conversations: string[]; lastUpdated: number; lastCleanup?: number; version: string } {
    try {
      const data = localStorage.getItem(this.metaStorageKey);
      if (data) {
        const parsed = JSON.parse(data);
        if (parsed.conversations && Array.isArray(parsed.conversations)) {
          return parsed;
        }
      }
    } catch (error) {
      console.error('Failed to load metadata:', error);
    }
    
    // Return default metadata
    return {
      conversations: [],
      lastUpdated: Date.now(),
      version: this.currentVersion
    };
  }
}

// Export singleton instance
export const messagePersistenceService = new MessagePersistenceService();
export { MessagePersistenceService };