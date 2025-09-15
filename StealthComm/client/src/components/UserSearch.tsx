import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Search, UserPlus, Shield, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface UserSearchProps {
  onAddUser: (username: string) => void;
}

interface SearchResult {
  id: string;
  username: string;
  isBanned: boolean;
  lastActive: string;
}

export function UserSearch({ onAddUser }: UserSearchProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const { toast } = useToast();

  // Real API search function
  const handleSearch = async () => {
    if (!searchQuery.trim() || searchQuery.length < 2) {
      setSearchError("Search query must be at least 2 characters");
      return;
    }
    
    setIsSearching(true);
    setSearchError(null);
    setSearchResults([]);
    
    try {
      const response = await apiRequest("GET", `/api/users/search?q=${encodeURIComponent(searchQuery)}`);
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

  const handleAddUser = (username: string) => {
    onAddUser(username);
    setSearchResults(searchResults.filter(u => u.username !== username));
    toast({ title: `Added ${username} as a contact` });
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
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Search className="h-5 w-5" />
          Add Contact
        </CardTitle>
        <div className="flex items-center gap-1 text-sm text-green-600 dark:text-green-400">
          <Shield className="h-3 w-3" />
          <span>Zero-logging secure messaging</span>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input
            placeholder="Search by username..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyPress={(e) => e.key === "Enter" && handleSearch()}
            data-testid="input-user-search"
          />
          <Button 
            onClick={handleSearch}
            disabled={!searchQuery.trim() || isSearching || searchQuery.length < 2}
            data-testid="button-search"
          >
            {isSearching ? (
              <>
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                Searching...
              </>
            ) : (
              "Search"
            )}
          </Button>
        </div>
        
        {searchResults.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">Search Results</h4>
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
                      onClick={() => handleAddUser(user.username)}
                      data-testid={`button-add-${user.username}`}
                    >
                      <UserPlus className="h-3 w-3 mr-1" />
                      Add
                    </Button>
                  </div>
                );
              })}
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
      </CardContent>
    </Card>
  );
}