import { sql } from "drizzle-orm";
import { pgTable, text, varchar, boolean, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  isAdmin: boolean("is_admin").default(false).notNull(),
  isBanned: boolean("is_banned").default(false).notNull(),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  lastActive: timestamp("last_active").default(sql`now()`).notNull(),
});

export const sessions = pgTable("sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
});

export const contacts = pgTable("contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  contactId: varchar("contact_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
});

export const groups = pgTable("groups", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  creatorId: varchar("creator_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`now()`).notNull(),
});

export const groupMembers = pgTable("group_members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  groupId: varchar("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  joinedAt: timestamp("joined_at").default(sql`now()`).notNull(),
}, (table) => ({
  uniqueMembership: uniqueIndex("group_members_unique_membership").on(table.groupId, table.userId),
}));

// Registration schema
export const insertUserSchema = createInsertSchema(users, {
  username: z.string().min(5).max(15).regex(/^[a-zA-Z]+$/, "Username must contain only letters"),
  email: z.string().email(),
  password: z.string().min(8),
}).pick({
  username: true,
  email: true,
  password: true,
});

// Login schema
export const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

// Contact schemas
export const insertContactSchema = createInsertSchema(contacts).omit({
  id: true,
  createdAt: true,
});

export const addContactSchema = z.object({
  username: z.string().min(1, "Username is required"),
});

// Group schemas
export const insertGroupSchema = createInsertSchema(groups, {
  name: z.string().min(1, "Group name is required").max(50, "Group name too long"),
}).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertGroupMemberSchema = createInsertSchema(groupMembers).omit({
  id: true,
  joinedAt: true,
});

export const createGroupSchema = z.object({
  name: z.string().min(1, "Group name is required").max(50, "Group name too long"),
  memberUsernames: z.array(z.string()).min(1, "At least one member required").max(9, "Maximum 9 members allowed (excluding creator)"),
});

export const renameGroupSchema = z.object({
  groupId: z.string(),
  name: z.string().min(1, "Group name is required").max(50, "Group name too long"),
});

export const searchUsersSchema = z.object({
  query: z.string().min(1, "Search query is required"),
  limit: z.number().min(1).max(50).optional().default(10),
});

export const addGroupMemberSchema = z.object({
  userId: z.string().min(1, "User ID is required"),
});

export const removeGroupMemberSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
  userId: z.string().min(1, "User ID is required"),
});

export const deleteGroupSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
});

// Encrypted message structure
export const encryptedContentSchema = z.object({
  content: z.string(), // Base64 encoded encrypted content
  iv: z.string(), // Base64 encoded initialization vector
  keyFingerprint: z.string(), // Identifier for the encryption key used
});

// WebSocket Message Types
export const messageSchema = z.object({
  id: z.string(),
  content: z.string().min(1, "Message content is required").max(2000, "Message too long"), // Increased for encrypted content
  senderId: z.string(),
  recipientId: z.string().optional(), // Optional for group messages
  groupId: z.string().optional(), // For group messages
  timestamp: z.number(),
  encrypted: z.boolean().default(false),
  // Optional encrypted message data - present when encrypted = true
  encryptedData: encryptedContentSchema.optional(),
}).refine(
  (data) => !!(data.recipientId || data.groupId),
  {
    message: "Either recipientId or groupId must be provided",
  }
);

// Key exchange message schema for secure key establishment
export const keyExchangeSchema = z.object({
  conversationId: z.string(),
  keyId: z.string(),
  encryptedKey: z.string(), // Key encrypted with recipient's public key
  senderPublicKey: z.string().optional(), // For initial exchange
});

export const wsMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("authenticate"),
    sessionToken: z.string(),
  }),
  z.object({
    type: z.literal("message"),
    data: messageSchema,
  }),
  z.object({
    type: z.literal("typing"),
    recipientId: z.string(),
    isTyping: z.boolean(),
  }),
  z.object({
    type: z.literal("user_status"),
    status: z.enum(["online", "offline"]),
  }),
  z.object({
    type: z.literal("key_exchange_request"),
    recipientId: z.string(),
    data: keyExchangeSchema,
  }),
  z.object({
    type: z.literal("key_exchange_response"),
    recipientId: z.string(),
    data: keyExchangeSchema,
  }),
  z.object({
    type: z.literal("key_exchange_complete"),
    recipientId: z.string(),
    conversationId: z.string(),
  }),
  z.object({
    type: z.literal("create_group"),
    data: createGroupSchema,
  }),
  z.object({
    type: z.literal("rename_group"),
    data: renameGroupSchema,
  }),
  z.object({
    type: z.literal("join_group"),
    groupId: z.string(),
  }),
  z.object({
    type: z.literal("leave_group"),
    groupId: z.string(),
  }),
]);

export type Message = z.infer<typeof messageSchema>;
export type WSMessage = z.infer<typeof wsMessageSchema>;
export type EncryptedContent = z.infer<typeof encryptedContentSchema>;
export type KeyExchange = z.infer<typeof keyExchangeSchema>;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type LoginUser = z.infer<typeof loginSchema>;
export type InsertContact = z.infer<typeof insertContactSchema>;
export type AddContact = z.infer<typeof addContactSchema>;
export type InsertGroup = z.infer<typeof insertGroupSchema>;
export type InsertGroupMember = z.infer<typeof insertGroupMemberSchema>;
export type CreateGroup = z.infer<typeof createGroupSchema>;
export type RenameGroup = z.infer<typeof renameGroupSchema>;
export type SearchUsers = z.infer<typeof searchUsersSchema>;
export type AddGroupMember = z.infer<typeof addGroupMemberSchema>;
export type RemoveGroupMember = z.infer<typeof removeGroupMemberSchema>;
export type DeleteGroup = z.infer<typeof deleteGroupSchema>;
export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Group = typeof groups.$inferSelect;
export type GroupMember = typeof groupMembers.$inferSelect;
