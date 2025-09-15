// Authentication service for handling login/logout and session management

interface User {
  id: string;
  username: string;
  email: string;
  isAdmin: boolean;
  isBanned: boolean;
  createdAt: string;
  lastActive: string;
}

interface AuthResponse {
  user: User;
  sessionToken: string;
}

class AuthService {
  private baseUrl = '/api';
  private tokenKey = 'sessionToken';

  getToken(): string | null {
    return localStorage.getItem(this.tokenKey);
  }

  setToken(token: string): void {
    localStorage.setItem(this.tokenKey, token);
  }

  removeToken(): void {
    localStorage.removeItem(this.tokenKey);
  }

  getAuthHeaders(): Record<string, string> {
    const token = this.getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async register(data: { username: string; email: string; password: string }): Promise<AuthResponse> {
    const response = await fetch(`${this.baseUrl}/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Registration failed');
    }

    const result = await response.json();
    this.setToken(result.sessionToken);
    return result;
  }

  async login(data: { username: string; password: string }): Promise<AuthResponse> {
    const response = await fetch(`${this.baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Login failed');
    }

    const result = await response.json();
    this.setToken(result.sessionToken);
    return result;
  }

  async logout(): Promise<void> {
    const response = await fetch(`${this.baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        ...this.getAuthHeaders(),
      },
    });

    this.removeToken();

    if (!response.ok) {
      console.warn('Logout request failed, but token removed locally');
    }
  }

  async getCurrentUser(): Promise<User | null> {
    const token = this.getToken();
    if (!token) return null;

    try {
      const response = await fetch(`${this.baseUrl}/auth/me`, {
        headers: {
          ...this.getAuthHeaders(),
        },
      });

      if (!response.ok) {
        this.removeToken();
        return null;
      }

      const result = await response.json();
      return result.user;
    } catch (error) {
      this.removeToken();
      return null;
    }
  }

  async searchUsers(query: string): Promise<User[]> {
    const response = await fetch(`${this.baseUrl}/users/search?q=${encodeURIComponent(query)}`, {
      headers: {
        ...this.getAuthHeaders(),
      },
    });

    if (!response.ok) {
      throw new Error('Search failed');
    }

    const result = await response.json();
    return result.users;
  }

  // Admin methods
  async getAllUsers(): Promise<User[]> {
    const response = await fetch(`${this.baseUrl}/admin/users`, {
      headers: {
        ...this.getAuthHeaders(),
      },
    });

    if (!response.ok) {
      throw new Error('Failed to fetch users');
    }

    const result = await response.json();
    return result.users;
  }

  async banUser(userId: string): Promise<User> {
    const response = await fetch(`${this.baseUrl}/admin/users/${userId}/ban`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeaders(),
      },
      body: JSON.stringify({ banned: true }),
    });

    if (!response.ok) {
      throw new Error('Failed to ban user');
    }

    const result = await response.json();
    return result.user;
  }

  async unbanUser(userId: string): Promise<User> {
    const response = await fetch(`${this.baseUrl}/admin/users/${userId}/ban`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeaders(),
      },
      body: JSON.stringify({ banned: false }),
    });

    if (!response.ok) {
      throw new Error('Failed to unban user');
    }

    const result = await response.json();
    return result.user;
  }

  async editUsername(userId: string, username: string): Promise<User> {
    const response = await fetch(`${this.baseUrl}/admin/users/${userId}/username`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeaders(),
      },
      body: JSON.stringify({ username }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to edit username');
    }

    const result = await response.json();
    return result.user;
  }
}

export const authService = new AuthService();
export type { User, AuthResponse };