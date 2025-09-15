import { eq, ilike, and, sql, desc } from "drizzle-orm";
import { db } from "./db";
import { 
  users, 
  sessions, 
  contacts, 
  groups, 
  groupMembers,
  type User, 
  type InsertUser, 
  type Session, 
  type Contact,
  type Group,
  type GroupMember,
  type InsertGroup,
  type InsertGroupMember,
  type CreateGroup
} from "@shared/schema";
import { randomUUID } from "crypto";
import bcrypt from "bcrypt";
import type { IStorage } from "./storage";

export class PgStorage implements IStorage {
  constructor() {
    // Create default admin user on startup
    this.createAdminUserIfNotExists();
  }

  private async createAdminUserIfNotExists() {
    try {
      // Check if admin user exists
      const existingAdmin = await db
        .select()
        .from(users)
        .where(eq(users.username, "admin"))
        .limit(1);

      if (existingAdmin.length === 0) {
        // Require ADMIN_PASSWORD in production
        if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD) {
          throw new Error('ADMIN_PASSWORD environment variable is required in production');
        }
        
        // Use configured password or generate secure one for development
        const adminPassword = process.env.ADMIN_PASSWORD || this.generateSecurePassword();
        const hashedPassword = await bcrypt.hash(adminPassword, 10);
        
        await db.insert(users).values({
          username: "admin",
          email: "admin@securechat.com",
          password: hashedPassword,
          isAdmin: true,
          isBanned: false,
        });
        
        if (process.env.ADMIN_PASSWORD) {
          console.log("✅ Admin user created with configured password");
        } else {
          console.log("⚠️  Admin user created for development");
          console.log("⚠️  Set ADMIN_PASSWORD environment variable for production");
          // Don't log the actual password - security risk
        }
      } else if (process.env.ADMIN_PASSWORD) {
        // Update existing admin password if ADMIN_PASSWORD is set
        const hashedPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
        await db
          .update(users)
          .set({ password: hashedPassword })
          .where(eq(users.username, "admin"));
        
        console.log("✅ Admin password updated with configured password");
      }
    } catch (error) {
      console.error("Error creating admin user:", error);
    }
  }

  private generateSecurePassword(): string {
    // Use crypto.randomBytes for cryptographically secure password generation
    const crypto = require('crypto');
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    const bytes = crypto.randomBytes(16);
    let password = '';
    
    for (let i = 0; i < 16; i++) {
      password += chars.charAt(bytes[i] % chars.length);
    }
    return password;
  }

  async getUser(id: string): Promise<User | undefined> {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    
    return result[0];
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.username, username))
      .limit(1);
    
    return result[0];
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    
    return result[0];
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const result = await db
      .insert(users)
      .values({
        ...insertUser,
        isAdmin: false,
        isBanned: false,
      })
      .returning();
    
    return result[0];
  }

  async updateUser(id: string, updates: Partial<Omit<User, 'id'>>): Promise<User | undefined> {
    const result = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning();
    
    return result[0];
  }

  async searchUsersByUsername(query: string): Promise<User[]> {
    const result = await db
      .select()
      .from(users)
      .where(
        and(
          ilike(users.username, `%${query}%`),
          eq(users.isBanned, false)
        )
      )
      .limit(10);
    
    return result;
  }

  async getAllUsers(): Promise<User[]> {
    const result = await db
      .select()
      .from(users)
      .orderBy(users.createdAt);
    
    return result;
  }

  async createSession(userId: string, expiresAt: Date): Promise<Session> {
    const result = await db
      .insert(sessions)
      .values({
        userId,
        expiresAt,
      })
      .returning();
    
    return result[0];
  }

  async getSession(sessionId: string): Promise<Session | undefined> {
    // Clean expired sessions first
    await this.cleanExpiredSessions();
    
    const result = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .limit(1);
    
    return result[0];
  }

  async deleteSession(sessionId: string): Promise<void> {
    await db
      .delete(sessions)
      .where(eq(sessions.id, sessionId));
  }

  async cleanExpiredSessions(): Promise<void> {
    await db
      .delete(sessions)
      .where(sql`expires_at <= now()`);
  }

  async addContact(userId: string, contactId: string): Promise<Contact> {
    // Check if contact relationship already exists
    const existing = await this.getContactByUsers(userId, contactId);
    if (existing) {
      throw new Error('Contact relationship already exists');
    }

    // Prevent self-contact
    if (userId === contactId) {
      throw new Error('Cannot add yourself as a contact');
    }

    // Verify contactId exists and is not banned
    const contactUser = await this.getUser(contactId);
    if (!contactUser) {
      throw new Error('Contact user not found');
    }
    
    if (contactUser.isBanned) {
      throw new Error('Cannot add banned user as contact');
    }

    const result = await db
      .insert(contacts)
      .values({
        userId,
        contactId,
      })
      .returning();
    
    return result[0];
  }

  async getContacts(userId: string): Promise<(Contact & { contactUser: { id: string; username: string; isBanned: boolean; lastActive: Date } })[]> {
    const result = await db
      .select({
        id: contacts.id,
        userId: contacts.userId,
        contactId: contacts.contactId,
        createdAt: contacts.createdAt,
        contactUser: {
          id: users.id,
          username: users.username,
          isBanned: users.isBanned,
          lastActive: users.lastActive,
        }
      })
      .from(contacts)
      .innerJoin(users, eq(contacts.contactId, users.id))
      .where(eq(contacts.userId, userId))
      .orderBy(contacts.createdAt);

    return result;
  }

  async removeContact(userId: string, contactId: string): Promise<void> {
    await db
      .delete(contacts)
      .where(
        and(
          eq(contacts.userId, userId),
          eq(contacts.contactId, contactId)
        )
      );
  }

  async getContactByUsers(userId: string, contactId: string): Promise<Contact | undefined> {
    const result = await db
      .select()
      .from(contacts)
      .where(
        and(
          eq(contacts.userId, userId),
          eq(contacts.contactId, contactId)
        )
      )
      .limit(1);
    
    return result[0];
  }

  // Group methods
  async createGroup(groupData: CreateGroup, creatorId: string): Promise<Group> {
    // Validate all usernames first and dedupe
    const uniqueUsernames = Array.from(new Set(groupData.memberUsernames));
    const validUsers: User[] = [];
    const invalidUsernames: string[] = [];
    
    for (const username of uniqueUsernames) {
      // Skip if trying to add creator again
      const user = await this.getUserByUsername(username);
      if (!user) {
        invalidUsernames.push(username);
      } else if (user.isBanned) {
        invalidUsernames.push(username); // Don't expose banned status
      } else if (user.id === creatorId) {
        // Skip creator - they're automatically added
        continue;
      } else {
        validUsers.push(user);
      }
    }

    // Throw error if any invalid usernames (don't expose banned status)
    if (invalidUsernames.length > 0) {
      throw new Error(`Invalid usernames: ${invalidUsernames.join(', ')}`);
    }

    const result = await db.transaction(async (tx) => {
      // Create the group
      const [group] = await tx
        .insert(groups)
        .values({
          name: groupData.name,
          creatorId,
        })
        .returning();

      // Add creator as first member
      await tx.insert(groupMembers).values({
        groupId: group.id,
        userId: creatorId,
      });

      // Add validated members
      for (const user of validUsers) {
        await tx.insert(groupMembers).values({
          groupId: group.id,
          userId: user.id,
        });
      }

      return group;
    });

    return result;
  }

  async getUserGroups(userId: string): Promise<(Group & { memberCount: number; members: { id: string; username: string }[] })[]> {
    const result = await db
      .select({
        id: groups.id,
        name: groups.name,
        creatorId: groups.creatorId,
        createdAt: groups.createdAt,
        updatedAt: groups.updatedAt,
      })
      .from(groups)
      .innerJoin(groupMembers, eq(groups.id, groupMembers.groupId))
      .where(eq(groupMembers.userId, userId))
      .orderBy(desc(groups.updatedAt));

    // Get members for each group
    const groupsWithMembers = await Promise.all(
      result.map(async (group) => {
        const members = await db
          .select({
            id: users.id,
            username: users.username,
          })
          .from(groupMembers)
          .innerJoin(users, eq(groupMembers.userId, users.id))
          .where(eq(groupMembers.groupId, group.id));

        return {
          ...group,
          memberCount: members.length,
          members,
        };
      })
    );

    return groupsWithMembers;
  }

  async getGroup(groupId: string): Promise<(Group & { members: { id: string; username: string }[] }) | undefined> {
    const [group] = await db
      .select()
      .from(groups)
      .where(eq(groups.id, groupId))
      .limit(1);

    if (!group) return undefined;

    const members = await db
      .select({
        id: users.id,
        username: users.username,
      })
      .from(groupMembers)
      .innerJoin(users, eq(groupMembers.userId, users.id))
      .where(eq(groupMembers.groupId, groupId));

    return {
      ...group,
      members,
    };
  }

  async renameGroup(groupId: string, name: string, userId: string): Promise<Group | null> {
    // Check if user is the creator
    const group = await db
      .select()
      .from(groups)
      .where(eq(groups.id, groupId))
      .limit(1);

    if (!group[0] || group[0].creatorId !== userId) {
      return null;
    }

    const [updatedGroup] = await db
      .update(groups)
      .set({ 
        name, 
        updatedAt: sql`now()` 
      })
      .where(eq(groups.id, groupId))
      .returning();

    return updatedGroup;
  }

  async isGroupMember(groupId: string, userId: string): Promise<boolean> {
    const result = await db
      .select()
      .from(groupMembers)
      .where(
        and(
          eq(groupMembers.groupId, groupId),
          eq(groupMembers.userId, userId)
        )
      )
      .limit(1);

    return result.length > 0;
  }

  async addGroupMember(groupId: string, userId: string, requestingUserId: string): Promise<boolean> {
    // Check if requesting user is the group creator
    const group = await db
      .select()
      .from(groups)
      .where(eq(groups.id, groupId))
      .limit(1);

    if (!group[0] || group[0].creatorId !== requestingUserId) {
      return false; // Not authorized
    }

    // Check if user exists and is not banned
    const user = await this.getUser(userId);
    if (!user || user.isBanned) {
      return false;
    }

    try {
      await db.transaction(async (tx) => {
        // Insert member - let database unique constraint catch duplicates
        await tx.insert(groupMembers).values({
          groupId,
          userId,
        });

        // Update group's updatedAt timestamp
        await tx
          .update(groups)
          .set({ updatedAt: sql`now()` })
          .where(eq(groups.id, groupId));
      });

      return true;
    } catch (error: any) {
      console.error('Add group member error:', error);
      // Re-throw unique constraint violations for proper 409 handling
      if (error.code === '23505') {
        throw error;
      }
      return false;
    }
  }

  async removeGroupMember(groupId: string, userId: string, requestingUserId: string): Promise<boolean> {
    // Check if requesting user is the group creator
    const group = await db
      .select()
      .from(groups)
      .where(eq(groups.id, groupId))
      .limit(1);

    if (!group[0] || group[0].creatorId !== requestingUserId) {
      return false; // Not authorized
    }

    // Don't allow removing the creator
    if (userId === group[0].creatorId) {
      return false;
    }

    try {
      await db.transaction(async (tx) => {
        // Remove the member
        await tx
          .delete(groupMembers)
          .where(
            and(
              eq(groupMembers.groupId, groupId),
              eq(groupMembers.userId, userId)
            )
          );

        // Update group's updatedAt timestamp  
        await tx
          .update(groups)
          .set({ updatedAt: sql`now()` })
          .where(eq(groups.id, groupId));
      });

      return true;
    } catch (error) {
      console.error('Remove group member error:', error);
      return false;
    }
  }

  async deleteGroup(groupId: string, requestingUserId: string): Promise<boolean> {
    // Check if requesting user is the group creator
    const group = await db
      .select()
      .from(groups)
      .where(eq(groups.id, groupId))
      .limit(1);

    if (!group[0] || group[0].creatorId !== requestingUserId) {
      return false; // Not authorized
    }

    try {
      await db.transaction(async (tx) => {
        // First delete all group members
        await tx
          .delete(groupMembers)
          .where(eq(groupMembers.groupId, groupId));

        // Then delete the group itself
        await tx
          .delete(groups)
          .where(eq(groups.id, groupId));
      });

      return true;
    } catch (error) {
      console.error('Delete group error:', error);
      return false;
    }
  }

  async searchUsers(query: string, limit: number = 10, excludeUserIds: string[] = []): Promise<User[]> {
    let whereCondition = and(
      ilike(users.username, `%${query}%`),
      eq(users.isBanned, false)
    );

    if (excludeUserIds.length > 0) {
      // Add condition to exclude specified user IDs
      const notInConditions = excludeUserIds.map(id => sql`${users.id} != ${id}`);
      whereCondition = and(whereCondition, ...notInConditions);
    }

    const result = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        password: users.password, // Required by User type but should not be exposed
        isAdmin: users.isAdmin,
        isBanned: users.isBanned,
        createdAt: users.createdAt,
        lastActive: users.lastActive,
      })
      .from(users)
      .where(whereCondition)
      .limit(limit)
      .orderBy(users.username);

    // Remove password before returning for security
    return result.map(user => ({
      ...user,
      password: '[REDACTED]' // Don't expose actual password
    }));
  }
}