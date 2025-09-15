import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Shield, Ban, Edit, Search, AlertTriangle, Loader2 } from "lucide-react";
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
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface User {
  id: string;
  username: string;
  email: string;
  isBanned: boolean;
  lastActive: string;
  createdAt: string;
}

interface AdminPanelProps {}

export function AdminPanel({}: AdminPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingUser, setEditingUser] = useState<string | null>(null);
  const [newUsername, setNewUsername] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch users from API
  const { data: usersResponse, isLoading, error } = useQuery<{ users: User[] }>({
    queryKey: ['/api/admin/users'],
    refetchInterval: 5000, // Refresh every 5 seconds
  });
  
  const users: User[] = usersResponse?.users || [];

  // Ban user mutation
  const banUserMutation = useMutation({
    mutationFn: (userId: string) => apiRequest(`/api/admin/users/${userId}/ban`, 'PATCH', { banned: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/users'] });
      toast({ title: "User banned successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to ban user", description: error.message, variant: "destructive" });
    }
  });

  // Unban user mutation
  const unbanUserMutation = useMutation({
    mutationFn: (userId: string) => apiRequest(`/api/admin/users/${userId}/ban`, 'PATCH', { banned: false }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/users'] });
      toast({ title: "User unbanned successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to unban user", description: error.message, variant: "destructive" });
    }
  });

  // Edit username mutation
  const editUsernameMutation = useMutation({
    mutationFn: ({ userId, username }: { userId: string; username: string }) => 
      apiRequest(`/api/admin/users/${userId}/username`, 'PUT', { username }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/users'] });
      toast({ title: "Username updated successfully" });
      setEditingUser(null);
      setNewUsername("");
    },
    onError: (error: any) => {
      toast({ title: "Failed to update username", description: error.message, variant: "destructive" });
    }
  });

  const filteredUsers = users.filter(user =>
    user.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleBanUser = (userId: string) => {
    banUserMutation.mutate(userId);
  };

  const handleUnbanUser = (userId: string) => {
    unbanUserMutation.mutate(userId);
  };

  const handleEditUsername = (userId: string) => {
    if (newUsername.trim()) {
      editUsernameMutation.mutate({ userId, username: newUsername.trim() });
    }
  };

  const formatLastActive = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
    
    if (diffInMinutes < 1) return "now";
    if (diffInMinutes < 60) return `${diffInMinutes} minutes ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)} hours ago`;
    return `${Math.floor(diffInMinutes / 1440)} days ago`;
  };

  const startEdit = (user: User) => {
    setEditingUser(user.id);
    setNewUsername(user.username);
  };

  const getInitials = (name: string) => {
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <Card className="w-full max-w-4xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          Admin Panel
        </CardTitle>
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search users by username or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="max-w-sm"
            data-testid="input-admin-search"
          />
        </div>
      </CardHeader>
      
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="ml-2">Loading users...</span>
          </div>
        ) : error ? (
          <div className="text-center py-8 text-destructive">
            Error loading users: {error.message}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredUsers.map((user: User) => (
            <div
              key={user.id}
              className="flex items-center gap-4 p-4 rounded-lg border hover-elevate"
              data-testid={`admin-user-${user.username}`}
            >
              <Avatar className="h-10 w-10">
                <AvatarFallback>{getInitials(user.username)}</AvatarFallback>
              </Avatar>
              
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  {editingUser === user.id ? (
                    <div className="flex items-center gap-2">
                      <Input
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        className="max-w-32"
                        data-testid={`input-edit-username-${user.id}`}
                      />
                      <Button
                        size="sm"
                        onClick={() => handleEditUsername(user.id)}
                        disabled={editUsernameMutation.isPending}
                        data-testid={`button-save-username-${user.id}`}
                      >
                        {editUsernameMutation.isPending ? "Saving..." : "Save"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingUser(null)}
                        data-testid={`button-cancel-edit-${user.id}`}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <>
                      <h3 className="font-medium text-sm" data-testid={`admin-username-${user.username}`}>
                        {user.username}
                      </h3>
                      <Badge
                        variant={user.isBanned ? "destructive" : "default"}
                        data-testid={`admin-status-${user.username}`}
                      >
                        {user.isBanned ? "banned" : "active"}
                      </Badge>
                    </>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{user.email}</p>
                <p className="text-xs text-muted-foreground">Last active: {formatLastActive(user.lastActive)}</p>
              </div>
              
              <div className="flex items-center gap-2">
                {editingUser !== user.id && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => startEdit(user)}
                    data-testid={`button-edit-${user.username}`}
                  >
                    <Edit className="h-3 w-3 mr-1" />
                    Edit
                  </Button>
                )}
                
                {!user.isBanned ? (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        size="sm"
                        variant="destructive"
                        data-testid={`button-ban-${user.username}`}
                      >
                        <Ban className="h-3 w-3 mr-1" />
                        Ban
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                          <AlertTriangle className="h-5 w-5 text-destructive" />
                          Ban User
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          Are you sure you want to ban user "{user.username}"? This will immediately
                          prevent them from accessing the application and all their conversations
                          will be disabled.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleBanUser(user.id)}
                          disabled={banUserMutation.isPending}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          {banUserMutation.isPending ? "Banning..." : "Ban User"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleUnbanUser(user.id)}
                    disabled={unbanUserMutation.isPending}
                    data-testid={`button-unban-${user.username}`}
                  >
                    {unbanUserMutation.isPending ? "Unbanning..." : "Unban"}
                  </Button>
                )}
              </div>
            </div>
          ))}
          
            {filteredUsers.length === 0 && !isLoading && (
              <p className="text-center text-muted-foreground py-8">
                No users found matching "{searchQuery}"
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}