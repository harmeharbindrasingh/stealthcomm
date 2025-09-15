import { 
  type User, 
  type InsertUser, 
  type Session, 
  type Contact, 
  type InsertContact,
  type Group,
  type GroupMember,
  type InsertGroup,
  type InsertGroupMember,
  type CreateGroup
} from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // User operations
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<Omit<User, 'id'>>): Promise<User | undefined>;
  searchUsersByUsername(query: string): Promise<User[]>;
  getAllUsers(): Promise<User[]>;
  
  // Session operations
  createSession(userId: string, expiresAt: Date): Promise<Session>;
  getSession(sessionId: string): Promise<Session | undefined>;
  deleteSession(sessionId: string): Promise<void>;
  cleanExpiredSessions(): Promise<void>;
  
  // Contact operations
  addContact(userId: string, contactId: string): Promise<Contact>;
  getContacts(userId: string): Promise<(Contact & { contactUser: { id: string; username: string; isBanned: boolean; lastActive: Date } })[]>;
  removeContact(userId: string, contactId: string): Promise<void>;
  getContactByUsers(userId: string, contactId: string): Promise<Contact | undefined>;
  
  // Group operations
  createGroup(groupData: CreateGroup, creatorId: string): Promise<Group>;
  getUserGroups(userId: string): Promise<(Group & { memberCount: number; members: { id: string; username: string }[] })[]>;
  getGroup(groupId: string): Promise<(Group & { members: { id: string; username: string }[] }) | undefined>;
  renameGroup(groupId: string, name: string, userId: string): Promise<Group | null>;
  isGroupMember(groupId: string, userId: string): Promise<boolean>;
  addGroupMember(groupId: string, userId: string, requestingUserId: string): Promise<boolean>;
  removeGroupMember(groupId: string, userId: string, requestingUserId: string): Promise<boolean>;
  searchUsers(query: string, limit?: number, excludeUserIds?: string[]): Promise<User[]>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private sessions: Map<string, Session>;

  constructor() {
    this.users = new Map();
    this.sessions = new Map();
    
    // Create default admin user for demo
    this.createAdminUser();
  }

  private async createAdminUser() {
    const adminUser: User = {
      id: randomUUID(),
      username: "admin",
      email: "admin@securechat.com",
      password: "$2b$10$rOWGg.XGgCZ9Kp4g6r6fxOZfG.K1Kt6EUgF3B1HrOe2MQHb0Xw.1K", // "adminpass"
      isAdmin: true,
      isBanned: false,
      createdAt: new Date(),
      lastActive: new Date(),
    };
    this.users.set(adminUser.id, adminUser);
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.email === email,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = {
      ...insertUser,
      id,
      isAdmin: false,
      isBanned: false,
      createdAt: new Date(),
      lastActive: new Date(),
    };
    this.users.set(id, user);
    return user;
  }

  async updateUser(id: string, updates: Partial<Omit<User, 'id'>>): Promise<User | undefined> {
    const user = this.users.get(id);
    if (!user) return undefined;
    
    const updatedUser = { ...user, ...updates };
    this.users.set(id, updatedUser);
    return updatedUser;
  }

  async searchUsersByUsername(query: string): Promise<User[]> {
    return Array.from(this.users.values()).filter(
      (user) => user.username.toLowerCase().includes(query.toLowerCase()) && !user.isBanned
    );
  }

  async getAllUsers(): Promise<User[]> {
    return Array.from(this.users.values());
  }

  async createSession(userId: string, expiresAt: Date): Promise<Session> {
    const session: Session = {
      id: randomUUID(),
      userId,
      expiresAt,
      createdAt: new Date(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async getSession(sessionId: string): Promise<Session | undefined> {
    const session = this.sessions.get(sessionId);
    if (session && session.expiresAt > new Date()) {
      return session;
    }
    if (session) {
      this.sessions.delete(sessionId);
    }
    return undefined;
  }

  async deleteSession(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
  }

  async cleanExpiredSessions(): Promise<void> {
    const now = new Date();
    const expiredIds = Array.from(this.sessions.entries())
      .filter(([id, session]) => session.expiresAt <= now)
      .map(([id]) => id);
    
    expiredIds.forEach(id => this.sessions.delete(id));
  }

  async addContact(userId: string, contactId: string): Promise<Contact> {
    throw new Error("MemStorage contact operations not implemented - use PgStorage");
  }

  async getContacts(userId: string): Promise<(Contact & { contactUser: User })[]> {
    throw new Error("MemStorage contact operations not implemented - use PgStorage");
  }

  async removeContact(userId: string, contactId: string): Promise<void> {
    throw new Error("MemStorage contact operations not implemented - use PgStorage");
  }

  async getContactByUsers(userId: string, contactId: string): Promise<Contact | undefined> {
    throw new Error("MemStorage contact operations not implemented - use PgStorage");
  }

  async createGroup(groupData: CreateGroup, creatorId: string): Promise<Group> {
    throw new Error("MemStorage group operations not implemented - use PgStorage");
  }

  async getUserGroups(userId: string): Promise<(Group & { memberCount: number; members: { id: string; username: string }[] })[]> {
    throw new Error("MemStorage group operations not implemented - use PgStorage");
  }

  async getGroup(groupId: string): Promise<(Group & { members: { id: string; username: string }[] }) | undefined> {
    throw new Error("MemStorage group operations not implemented - use PgStorage");
  }

  async renameGroup(groupId: string, name: string, userId: string): Promise<Group | null> {
    throw new Error("MemStorage group operations not implemented - use PgStorage");
  }

  async isGroupMember(groupId: string, userId: string): Promise<boolean> {
    throw new Error("MemStorage group operations not implemented - use PgStorage");
  }

  async addGroupMember(groupId: string, userId: string, requestingUserId: string): Promise<boolean> {
    throw new Error("MemStorage group operations not implemented - use PgStorage");
  }

  async removeGroupMember(groupId: string, userId: string, requestingUserId: string): Promise<boolean> {
    throw new Error("MemStorage group operations not implemented - use PgStorage");
  }

  async searchUsers(query: string, limit?: number, excludeUserIds?: string[]): Promise<User[]> {
    throw new Error("MemStorage group operations not implemented - use PgStorage");
  }
}

import { PgStorage } from "./pgStorage";

export const storage = new PgStorage();
