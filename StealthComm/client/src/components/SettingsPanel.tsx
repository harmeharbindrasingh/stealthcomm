import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { LogOut, User, Shield, MessageSquare, Database, Bell, BellOff, Volume2, VolumeX } from "lucide-react";
import { useState, useEffect } from "react";
import { notificationService } from "@/lib/notificationService";
interface SettingsPanelProps {
  currentUser: {
    id: string;
    username: string;
    isAdmin: boolean;
  };
  onLogout: () => void;
  isLoggingOut?: boolean;
}

export function SettingsPanel({ currentUser, onLogout, isLoggingOut = false }: SettingsPanelProps) {
  const [notificationsEnabled, setNotificationsEnabled] = useState(notificationService.isEnabled());
  const [soundEnabled, setSoundEnabled] = useState(notificationService.isSoundEnabled());
  const [notificationPermission, setNotificationPermission] = useState(notificationService.getPermission());

  useEffect(() => {
    // Update permission status when component mounts
    setNotificationPermission(Notification.permission);
  }, []);

  const handleNotificationToggle = (enabled: boolean) => {
    setNotificationsEnabled(enabled);
    notificationService.setEnabled(enabled);
    
    if (enabled && notificationPermission !== 'granted') {
      handleRequestPermission();
    }
  };

  const handleSoundToggle = (enabled: boolean) => {
    setSoundEnabled(enabled);
    notificationService.setSoundEnabled(enabled);
    
    // Play test sound when enabling
    if (enabled) {
      notificationService.playNotificationSound();
    }
  };

  const handleRequestPermission = async () => {
    const granted = await notificationService.requestPermission();
    setNotificationPermission(granted ? 'granted' : 'denied');
    
    if (granted) {
      // Show test notification
      notificationService.showNotification({
        title: 'Notifications Enabled!',
        body: 'You\'ll now receive notifications for new messages',
      });
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <div className="flex-1 overflow-auto p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold mb-2" data-testid="settings-title">Settings</h1>
          <p className="text-muted-foreground">Manage your account and preferences</p>
        </div>

        {/* User Profile Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Profile
            </CardTitle>
            <CardDescription>Your account information</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarFallback className="text-lg font-medium">
                  {getInitials(currentUser.username)}
                </AvatarFallback>
              </Avatar>
              
              <div className="flex-1">
                <h3 className="font-semibold text-lg" data-testid="profile-username">
                  {currentUser.username}
                </h3>
                
                <div className="flex items-center gap-2 mt-1">
                  {currentUser.isAdmin && (
                    <Badge variant="secondary" className="flex items-center gap-1">
                      <Shield className="h-3 w-3" />
                      Admin
                    </Badge>
                  )}
                  <Badge variant="outline">
                    Active
                  </Badge>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Security & Privacy Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Security & Privacy
            </CardTitle>
            <CardDescription>Your data and privacy settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-medium">Zero-Logging Architecture</h4>
                <p className="text-sm text-muted-foreground">Messages are never stored on servers</p>
              </div>
              <Badge variant="secondary" className="bg-green-50 text-green-700 dark:bg-green-900 dark:text-green-300">
                Active
              </Badge>
            </div>
            
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-medium">Local Message Storage</h4>
                <p className="text-sm text-muted-foreground">Messages saved locally for your convenience</p>
              </div>
              <Badge variant="secondary" className="flex items-center gap-1">
                <Database className="h-3 w-3" />
                Enabled
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Notification Settings Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" />
              Notification Settings
            </CardTitle>
            <CardDescription>Manage how you receive message notifications</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-medium flex items-center gap-2">
                  {notificationsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                  Desktop Notifications
                </h4>
                <p className="text-sm text-muted-foreground">
                  Get notified when you receive new messages
                </p>
              </div>
              <Switch
                checked={notificationsEnabled}
                onCheckedChange={handleNotificationToggle}
                data-testid="switch-notifications"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-medium flex items-center gap-2">
                  {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                  Sound Notifications
                </h4>
                <p className="text-sm text-muted-foreground">
                  Play a sound when receiving messages
                </p>
              </div>
              <Switch
                checked={soundEnabled}
                onCheckedChange={handleSoundToggle}
                data-testid="switch-sound"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-medium">Permission Status</h4>
                <p className="text-sm text-muted-foreground">
                  Browser notification permission
                </p>
              </div>
              <div className="flex items-center gap-2">
                {notificationPermission === 'granted' && (
                  <Badge variant="secondary" className="bg-green-50 text-green-700 dark:bg-green-900 dark:text-green-300">
                    Granted
                  </Badge>
                )}
                {notificationPermission === 'denied' && (
                  <Badge variant="destructive">Denied</Badge>
                )}
                {notificationPermission === 'default' && (
                  <Button
                    size="sm"
                    onClick={handleRequestPermission}
                    data-testid="button-request-permission"
                  >
                    Enable
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* App Information Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              App Information
            </CardTitle>
            <CardDescription>About SecureChat</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-sm space-y-2">
              <p><strong>Version:</strong> 1.0.0</p>
              <p><strong>Features:</strong> Zero-logging messaging, Contact management, Offline delivery</p>
              <p><strong>Data Policy:</strong> Your messages are stored locally and never logged on our servers</p>
            </div>
          </CardContent>
        </Card>

        {/* Logout Section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-destructive">Account Actions</CardTitle>
            <CardDescription>Manage your session</CardDescription>
          </CardHeader>
          <CardContent>
            <Button 
              variant="destructive" 
              onClick={onLogout}
              disabled={isLoggingOut}
              className="flex items-center gap-2"
              data-testid="button-logout"
            >
              <LogOut className="h-4 w-4" />
              {isLoggingOut ? "Logging out..." : "Logout"}
            </Button>
            <p className="text-xs text-muted-foreground mt-2">
              Your messages will be preserved and available when you log back in.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}