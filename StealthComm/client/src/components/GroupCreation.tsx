import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Search, Users, UserPlus, X, Loader2, Shield } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface GroupCreationProps {
  onGroupCreated: (groupId: string, groupName: string) => void;
  onCancel?: () => void;
}

interface SearchResult {
  id: string;
  username: string;
  isBanned: boolean;
  lastActive: string;
}

interface SelectedMember {
  id: string;
  username: string;
}

export function GroupCreation({ onGroupCreated, onCancel }: GroupCreationProps) {
  const [groupName, setGroupName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<SelectedMember[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const { toast } = useToast();

  // Search for users to add to group
  const handleSearch = async () => {
    if (!searchQuery.trim() || searchQuery.length < 2) {
      setSearchError("Search query must be at least 2 characters");
      return;
    }
    
    setIsSearching(true);
    setSearchError(null);
    setSearchResults([]);
    
    try {
      const excludeIds = selectedMembers.map(m => m.id);
      const queryParams = new URLSearchParams({
        q: searchQuery,
        limit: "10",
        exclude: excludeIds.join(",")
      });
      
      const response = await apiRequest("GET", `/api/users/search?${queryParams}`);
      const data = await response.json();
      setSearchResults(data.users || []);
      
      if (data.users?.length === 0) {
        setSearchError(`No users found for "${searchQuery}"`);
      }
    } catch (error: any) {
      console.error('Search error:', error);
      setSearchError(error.message || "Search failed. Please try again.");
    } finally {
      setIsSearching(false);
    }
  };

  // Add a user to the selected members list
  const handleAddMember = (user: SearchResult) => {
    if (selectedMembers.length >= 9) { // Max 10 people including creator
      toast({ 
        title: "Maximum members reached", 
        description: "Groups can have up to 10 members including yourself.",
        variant: "destructive" 
      });
      return;
    }
    
    setSelectedMembers(prev => [...prev, { id: user.id, username: user.username }]);
    setSearchResults(prev => prev.filter(u => u.id !== user.id));
    setSearchQuery("");
    toast({ title: `Added ${user.username} to group` });
  };

  // Remove a user from the selected members list
  const handleRemoveMember = (userId: string) => {
    setSelectedMembers(prev => prev.filter(m => m.id !== userId));
  };

  // Create the group
  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      toast({ title: "Group name is required", variant: "destructive" });
      return;
    }
    
    if (selectedMembers.length === 0) {
      toast({ title: "Add at least one member to the group", variant: "destructive" });
      return;
    }

    setIsCreating(true);
    
    try {
      const response = await apiRequest("POST", "/api/groups/create", {
        name: groupName.trim(),
        memberUsernames: selectedMembers.map(m => m.username)
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to create group");
      }
      
      const data = await response.json();
      toast({ title: `Group "${groupName}" created successfully!` });
      onGroupCreated(data.group.id, data.group.name);
    } catch (error: any) {
      console.error('Group creation error:', error);
      toast({ 
        title: "Failed to create group", 
        description: error.message,
        variant: "destructive" 
      });
    } finally {
      setIsCreating(false);
    }
  };

  const isUserOnline = (lastActive: string): boolean => {
    const lastActiveDate = new Date(lastActive);
    const now = new Date();
    const diffInMinutes = (now.getTime() - lastActiveDate.getTime()) / (1000 * 60);
    return diffInMinutes < 5; // Consider online if active in last 5 minutes
  };

  const getInitials = (name: string) => {
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          Create Group Chat
        </CardTitle>
        <div className="flex items-center gap-1 text-sm text-green-600 dark:text-green-400">
          <Shield className="h-3 w-3" />
          <span>Zero-logging secure group messaging</span>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-6">
        {/* Group Name Input */}
        <div className="space-y-2">
          <label htmlFor="group-name" className="text-sm font-medium">
            Group Name
          </label>
          <Input
            id="group-name"
            placeholder="Enter group name..."
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            maxLength={50}
            data-testid="input-group-name"
          />
          <p className="text-xs text-muted-foreground">
            {groupName.length}/50 characters
          </p>
        </div>

        {/* Selected Members */}
        {selectedMembers.length > 0 && (
          <div className="space-y-2">
            <label className="text-sm font-medium">
              Selected Members ({selectedMembers.length}/9)
            </label>
            <div className="flex flex-wrap gap-2">
              {selectedMembers.map((member) => (
                <Badge
                  key={member.id}
                  variant="secondary"
                  className="flex items-center gap-1 pr-1 text-sm"
                  data-testid={`member-badge-${member.username}`}
                >
                  {member.username}
                  <button
                    onClick={() => handleRemoveMember(member.id)}
                    className="ml-1 rounded-full hover:bg-destructive hover:text-destructive-foreground"
                    data-testid={`button-remove-${member.username}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* User Search */}
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Add Members</label>
            <div className="flex gap-2">
              <Input
                placeholder="Search by username..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && handleSearch()}
                data-testid="input-member-search"
              />
              <Button 
                onClick={handleSearch}
                disabled={!searchQuery.trim() || isSearching || searchQuery.length < 2}
                data-testid="button-search-members"
              >
                {isSearching ? (
                  <>
                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Search className="h-3 w-3 mr-1" />
                    Search
                  </>
                )}
              </Button>
            </div>
            {selectedMembers.length >= 9 && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Maximum 10 members per group (including yourself)
              </p>
            )}
          </div>
          
          {/* Search Results */}
          {searchResults.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-muted-foreground">Search Results</h4>
              <div className="max-h-48 overflow-y-auto space-y-2">
                {searchResults
                  .filter(user => !user.isBanned) // Filter out banned users
                  .map((user) => {
                    const isOnline = isUserOnline(user.lastActive);
                    return (
                      <div
                        key={user.id}
                        className="flex items-center gap-3 p-2 rounded-lg border hover-elevate"
                        data-testid={`search-result-${user.username}`}
                      >
                        <div className="relative">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="text-xs">
                              {getInitials(user.username)}
                            </AvatarFallback>
                          </Avatar>
                          {isOnline && (
                            <div className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-status-online border border-background" />
                          )}
                        </div>
                        
                        <div className="flex-1">
                          <p className="text-sm font-medium">{user.username}</p>
                          <p className="text-xs text-muted-foreground">
                            {isOnline ? "Online" : "Offline"}
                          </p>
                        </div>
                        
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleAddMember(user)}
                          disabled={selectedMembers.length >= 9}
                          data-testid={`button-add-member-${user.username}`}
                        >
                          <UserPlus className="h-3 w-3 mr-1" />
                          Add
                        </Button>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
          
          {searchError && (
            <p className="text-sm text-muted-foreground text-center py-4">
              {searchError}
            </p>
          )}
          
          {searchQuery.length > 0 && searchQuery.length < 2 && (
            <p className="text-xs text-muted-foreground text-center py-2">
              Enter at least 2 characters to search
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-4">
          <Button
            onClick={handleCreateGroup}
            disabled={!groupName.trim() || selectedMembers.length === 0 || isCreating}
            className="flex-1"
            data-testid="button-create-group"
          >
            {isCreating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating Group...
              </>
            ) : (
              <>
                <Users className="h-4 w-4 mr-2" />
                Create Group ({selectedMembers.length + 1} members)
              </>
            )}
          </Button>
          
          {onCancel && (
            <Button
              variant="outline"
              onClick={onCancel}
              disabled={isCreating}
              data-testid="button-cancel-group"
            >
              Cancel
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}