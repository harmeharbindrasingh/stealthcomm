export interface NotificationOptions {
  title: string;
  body: string;
  icon?: string;
  silent?: boolean;
  tag?: string;
}

class NotificationService {
  private permission: NotificationPermission = 'default';
  private enabled: boolean = true;
  private soundEnabled: boolean = true;

  constructor() {
    this.permission = Notification.permission;
    this.loadPreferences();
  }

  async requestPermission(): Promise<boolean> {
    if (!('Notification' in window)) {
      console.warn('Browser does not support notifications');
      return false;
    }

    if (this.permission === 'granted') {
      return true;
    }

    if (this.permission === 'denied') {
      return false;
    }

    try {
      this.permission = await Notification.requestPermission();
      return this.permission === 'granted';
    } catch (error) {
      console.error('Failed to request notification permission:', error);
      return false;
    }
  }

  async showNotification(options: NotificationOptions): Promise<boolean> {
    if (!this.enabled || this.permission !== 'granted') {
      return false;
    }

    try {
      const notification = new Notification(options.title, {
        body: options.body,
        icon: options.icon || '/favicon.ico',
        silent: options.silent || false,
        tag: options.tag,
        requireInteraction: false,
      });

      // Auto-close notification after 5 seconds
      setTimeout(() => {
        notification.close();
      }, 5000);

      // Focus window when notification is clicked
      notification.onclick = () => {
        window.focus();
        notification.close();
      };

      return true;
    } catch (error) {
      console.error('Failed to show notification:', error);
      return false;
    }
  }

  async showMessageNotification(senderUsername: string, messageContent: string, senderId: string): Promise<boolean> {
    // Truncate long messages for notification display
    const displayContent = messageContent.length > 50 
      ? messageContent.substring(0, 50) + '...' 
      : messageContent;

    return this.showNotification({
      title: `New message from ${senderUsername}`,
      body: displayContent,
      tag: `message-${senderId}`, // Replace previous notifications from same sender
    });
  }

  playNotificationSound(): void {
    if (!this.soundEnabled) return;

    try {
      // Create a simple notification sound using Web Audio API
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
      oscillator.frequency.setValueAtTime(600, audioContext.currentTime + 0.1);
      
      gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.3);
    } catch (error) {
      console.warn('Failed to play notification sound:', error);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.savePreferences();
  }

  setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
    this.savePreferences();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  getPermission(): NotificationPermission {
    return this.permission;
  }

  private loadPreferences(): void {
    try {
      const prefs = localStorage.getItem('notification_preferences');
      if (prefs) {
        const parsed = JSON.parse(prefs);
        this.enabled = parsed.enabled ?? true;
        this.soundEnabled = parsed.soundEnabled ?? true;
      }
    } catch (error) {
      console.warn('Failed to load notification preferences:', error);
    }
  }

  private savePreferences(): void {
    try {
      const prefs = {
        enabled: this.enabled,
        soundEnabled: this.soundEnabled,
      };
      localStorage.setItem('notification_preferences', JSON.stringify(prefs));
    } catch (error) {
      console.warn('Failed to save notification preferences:', error);
    }
  }
}

export const notificationService = new NotificationService();